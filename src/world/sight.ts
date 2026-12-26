import { Box3, BufferGeometry, Frustum, LOD, Matrix4, Mesh, MeshBasicMaterial, Points, Vector3, type Camera, type Object3D } from 'three';

/**
 * Star Square and the districts beside it only see each other through an arch, which is as good as a window in a wall. What
 * lies behind that wall is left out as long as the window does not show it, so each side costs nothing on the other. The choice
 * is made for every picture from the eye of its camera, before anything is drawn, so nothing can appear late.
 */

/** A way through the houses around the square, along x. */
export interface Passage {
  /** Where it opens on the square, and where on the district. */
  city: number;
  far: number;
  /** Its walls and the crown of its vault, all a little wide. */
  z0: number;
  z1: number;
  crown: number;
  /** Parts of the city that rise over the roofs around the arch or show in the gaps beside it, and stay visible from the district. */
  tall: RegExp;
  /** Seen from high up the passage shows little more than snow, and these. */
  low: RegExp;
  highUp: number;
}

export const EAST_ARCH: Passage = {
  city: 33.7, far: 40.3, z0: -2.75, z1: 1.95, crown: 4.25, highUp: 6,
  tall: /^(outer|skyline|fir-skyline|square-(east|north|4\d-ground)|sparks-(plaza|great-tree|square-east|square-north))/, low: /^sparks-market-(left|lights)/,
};

/** The lane climbs four metres, so from its upper end more of the city shows over the roofs. */
export const WEST_ARCH: Passage = {
  city: -33.5, far: -40.3, z0: -2.35, z1: 2.35, crown: 4.25, highUp: 9,
  tall: /^(outer|skyline|fir-|tree-|square-(west|north|mouth|tree|0\d-ground|1\d-ground)|sparks-(plaza|great-tree|square-west|square-north))/, low: /^$/,
};

/** Firs stand all over the place. Their common box reaches into the passage, but none of them does. */
const STREWN = /^fir-/;

/** From farther away the floor of the passage is no more than a line. */
const FLOOR_SEEN = 45;

/** Halls behind the doors of the Row, which the doors show and hide, and the helpers in this file. */
const OWN = /^(hall-|upload$|after-sight$)/;

interface Item {
  object: Object3D;
  box: Box3;
  tall: boolean;
  low: boolean;
  /** Reaches into the passage, so whoever stands in it sees it. */
  here: boolean;
}

const eye = new Vector3(), matrix = new Matrix4(), frustum = new Frustum();

/** What the eye can see behind the far end of the passage: a slot from `z0` to `z1` up to `top`, at the plane `x`. */
const slot = { x: 0, z0: 0, z1: 0, top: 0 };

/** Whether any line runs from the eye through both ends. Fills `slot`. */
function through({ z0, z1, crown }: Passage, first: number, second: number): boolean {
  const k = (second - eye.x) / (first - eye.x);
  const a = eye.z + (z0 - eye.z) * k, b = eye.z + (z1 - eye.z) * k;
  slot.x = second;
  slot.z0 = Math.max(z0, a);
  slot.z1 = Math.min(z1, b);
  slot.top = Math.min(crown, eye.y + (crown - eye.y) * k);
  return slot.z1 > slot.z0 && slot.top > 0;
}

/** Whether part of a box lies in the pyramid from the eye through the slot. */
function inSlot({ min, max }: Box3): boolean {
  const { x, z0, z1, top } = slot, reach = x - eye.x;
  // What lies in front of the far end is no matter of the slot.
  if (reach > 0 ? max.x <= x : min.x >= x) return true;
  let left = false, right = false, below = false;
  for (let i = 0; i < 4; i++) {
    // Only the part of a box that lies beyond the far end is seen through it.
    const k = Math.max(1, ((i & 1 ? max.x : min.x) - eye.x) / reach), z = i & 2 ? max.z : min.z;
    if (z > eye.z + (z0 - eye.z) * k) left = true;
    if (z < eye.z + (z1 - eye.z) * k) right = true;
    if (min.y < eye.y + (top - eye.y) * k) below = true;
  }
  return left && right && below;
}

/** For things without a box of their own. */
const EVERYWHERE = new Box3(new Vector3(-1e4, -1e4, -1e4), new Vector3(1e4, 1e4, 1e4));

/** One district behind its arch. It only ever hides things, so that several of them can work on the same picture. */
class Wing {
  private readonly city: Item[];
  private readonly items: Item[];
  private readonly gate: Box3;
  /** The two ends of the passage. */
  private readonly near: Box3;
  private readonly back: Box3;
  /** Towards the district. */
  private readonly out: number;

  constructor(private readonly way: Passage, private readonly root: Object3D, city: readonly Object3D[], private readonly boxOf: (object: Object3D) => Box3) {
    const { z0, z1, crown, city: inner, far } = way, slab = (a: number, b: number) => new Box3(new Vector3(Math.min(a, b), 0, z0), new Vector3(Math.max(a, b), crown, z1));
    this.out = Math.sign(far - inner);
    this.gate = slab(inner, far);
    this.near = slab(far - 0.1 * this.out, far);
    this.back = slab(inner, inner + 0.1 * this.out);
    root.updateMatrixWorld(true);
    this.city = this.itemsOf(city, true);
    // Nothing of a district rises over the roofs around the square.
    this.items = this.itemsOf(root.children, false);
  }

  private itemsOf(objects: readonly Object3D[], tall: boolean): Item[] {
    return objects.filter(({ name }) => !OWN.test(name)).map((object) => {
      const box = this.boxOf(object), here = !STREWN.test(object.name) && box.intersectsBox(this.gate);
      return { object, box: box.isEmpty() ? EVERYWHERE : box, here, tall: tall && this.way.tall.test(object.name), low: this.way.low.test(object.name) };
    });
  }

  narrow(): void {
    const { way, gate, out } = this, { city, far, z0, z1, crown, highUp } = way;
    const deep = (eye.x - city) * out, length = (far - city) * out;
    if (deep >= 0 && deep <= length && eye.y < crown + 1 && eye.z > z0 - 1 && eye.z < z1 + 1) {
      // Under the vault every end is a window of its own.
      this.show(this.city, deep < 0.3 || frustum.intersectsBox(this.back), false);
      this.show(this.items, deep > length - 0.3 || frustum.intersectsBox(this.near), false);
      return;
    }
    const beyond = deep > length / 2;
    // Over the roofs lies the whole square.
    if (beyond && eye.y > highUp) return;
    const ahead = frustum.intersectsBox(gate), open = ahead && (beyond ? through(way, far, city) : through(way, city, far));
    // Even where no line runs through, the floor of the passage may show.
    const floor = ahead && gate.distanceToPoint(eye) < FLOOR_SEEN;
    this.show(this.city, !beyond || open, beyond, floor);
    this.show(this.items, beyond || open, !beyond, floor);
    this.root.visible &&= beyond || open || floor;
  }

  /** With `slotted` only what the slot shows, what lies in the passage `ahead`, and what rises over the roofs. */
  private show(items: readonly Item[], open: boolean, slotted: boolean, ahead = true): void {
    for (let i = 0; i < items.length; i++) {
      const { object, box, tall, low, here } = items[i];
      object.visible &&= slotted ? tall || ((low || eye.y < this.way.highUp) && ((ahead && here) || (open && inSlot(box)))) : open || here;
    }
  }

  reveal(): void {
    this.root.visible = true;
    for (let i = 0; i < this.city.length; i++) this.city[i].object.visible = true;
    for (let i = 0; i < this.items.length; i++) this.items[i].object.visible = true;
  }
}

/** Must be drawn before everything it decides about. For every district, the others belong to the city behind the arch. */
export class Sight extends LOD {
  private readonly wings: Wing[];

  constructor(city: Object3D, districts: readonly { root: Object3D; passage: Passage }[]) {
    super();
    this.name = 'sight';
    city.updateMatrixWorld(true);
    // Every wing asks for the same boxes of the city.
    const boxes = new Map<Object3D, Box3>(), boxOf = (object: Object3D) => {
      let box = boxes.get(object);
      if (!box) boxes.set(object, box = new Box3().setFromObject(object));
      return box;
    };
    this.wings = districts.map(({ root, passage }) => new Wing(passage, root, [...city.children, ...districts.flatMap((other) => (other.root === root ? [] : [other.root]))], boxOf));
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.reveal();
    for (let i = 0; i < this.wings.length; i++) this.wings[i].narrow();
  }

  /** Everything again, for whoever is not bound to the eye of the camera. */
  reveal(): void {
    for (let i = 0; i < this.wings.length; i++) this.wings[i].reveal();
  }
}

/**
 * Comes last. The list of things to draw is complete by then, and the shadow map, which is drawn next and kept while the
 * camera turns, gets the houses behind the wall as well.
 */
export class AfterSight extends LOD {
  constructor(private readonly sight: Sight) {
    super();
    this.name = 'after-sight';
  }
  override update(): void {
    this.sight.reveal();
  }
}

/**
 * Hands the geometry of something that is still out of sight to the graphics card with the very first picture, behind the
 * loading screen. Otherwise all of it would have to cross over in the one moment in which the arch comes into view.
 */
export class Upload extends LOD {
  private done = false;

  constructor(root: Object3D) {
    super();
    this.name = 'upload';
    const pieces = new Set<BufferGeometry>();
    root.traverse((o) => { if (o instanceof Mesh || o instanceof Points) pieces.add(o.geometry as BufferGeometry); });
    // Meshes of no size: they are on the list of things to draw but leave no trace.
    const material = new MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false });
    for (const piece of pieces) {
      const carrier = new Mesh(piece, material);
      carrier.name = 'upload';
      carrier.scale.setScalar(0);
      carrier.frustumCulled = false;
      this.add(carrier);
    }
  }

  override update(): void {
    if (this.done) {
      this.clear();
      this.visible = false;
    }
    this.done = true;
  }
}
