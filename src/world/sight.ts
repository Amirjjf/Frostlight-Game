import { Box3, BufferGeometry, Frustum, LOD, Matrix4, Mesh, MeshBasicMaterial, Points, Vector3, type Camera, type Object3D } from 'three';

/**
 * Star Square and Merry Market only see each other through the arch, which is as good as a window in a wall. What lies
 * behind that wall is left out as long as the window does not show it, so each side costs nothing on the other. The choice is
 * made for every picture from the eye of its camera, before anything is drawn, so nothing can appear late.
 */

/** The passage: its two ends, its walls and the crown of its vault, all a little wide. */
const WEST = 33.7, EAST = 40.3, LEFT = -2.75, RIGHT = 1.95, CROWN = 4.25;

/** Parts of the city that rise over the roofs around the arch or show in the gaps beside it, and stay visible from the market. */
const TALL = /^(outer|skyline|fir-skyline|square-(east|north|4\d-ground)|sparks-(plaza|great-tree|square-east|square-north))/;

/** Seen from high up the passage shows little more than snow, and the glitter over it. */
const LOW = /^sparks-market-(left|lights)/, HIGH_UP = 6;

/** Firs stand all over the place. Their common box reaches into the passage, but none of them does. */
const STREWN = /^fir-/;

/** From farther away the floor of the passage is no more than a line. */
const FLOOR_SEEN = 45;

/** Halls behind the doors of the Row. The doors themselves show and hide them. */
const OWN = /^hall-/;

interface Item {
  object: Object3D;
  box: Box3;
  tall: boolean;
  low: boolean;
  /** Reaches into the passage, so whoever stands in it sees it. */
  here: boolean;
}

const eye = new Vector3(), matrix = new Matrix4(), frustum = new Frustum();
const mouth = new Box3(new Vector3(80, 0, -26), new Vector3(91, 13, -17));
const lakeSkyline = /^(outer|square-tree|bough-|sparks-great-tree)/;
const gate = new Box3(new Vector3(WEST, 0, LEFT), new Vector3(EAST, CROWN, RIGHT));
const near = new Box3(new Vector3(EAST - 0.1, 0, LEFT), new Vector3(EAST, CROWN, RIGHT));
const back = new Box3(new Vector3(WEST, 0, LEFT), new Vector3(WEST + 0.1, CROWN, RIGHT));

/** What the eye can see behind the far end of the passage: a slot from `z0` to `z1` up to `top`, at the plane `x`. */
const slot = { x: 0, z0: 0, z1: 0, top: 0 };

/** Whether any line runs from the eye through both ends. Fills `slot`. */
function through(first: number, second: number): boolean {
  const k = (second - eye.x) / (first - eye.x);
  const a = eye.z + (LEFT - eye.z) * k, b = eye.z + (RIGHT - eye.z) * k;
  slot.x = second;
  slot.z0 = Math.max(LEFT, a);
  slot.z1 = Math.min(RIGHT, b);
  slot.top = Math.min(CROWN, eye.y + (CROWN - eye.y) * k);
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

const itemsOf = (root: Object3D): Item[] => root.children.filter(({ name }) => !OWN.test(name))
  .map((object) => ({ object, box: new Box3().setFromObject(object), tall: TALL.test(object.name), low: LOW.test(object.name), here: false }));

/** Must be drawn before everything it decides about. */
export class Sight extends LOD {
  private readonly city: Item[];
  private readonly market: Item[];

  constructor(city: Object3D, private readonly marketRoot: Object3D, private readonly lakeRoot: Object3D) {
    super();
    this.name = 'sight';
    city.updateMatrixWorld(true);
    marketRoot.updateMatrixWorld(true);
    this.city = itemsOf(city);
    this.market = itemsOf(marketRoot);
    // Nothing of the market rises over the roofs around the square.
    for (const item of this.market) item.tall = false;
    for (const item of [...this.city, ...this.market]) item.here = !STREWN.test(item.object.name) && item.box.intersectsBox(gate);
    for (const { box } of [...this.city, ...this.market]) if (box.isEmpty()) box.set(new Vector3(-1e4, -1e4, -1e4), new Vector3(1e4, 1e4, 1e4));
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // The snowy bend behind Bram hides the rink, and the roofs hide the road from the square.
    this.lakeRoot.visible = eye.z < -32 || (eye.x > 62 && eye.z < -5 && frustum.intersectsBox(mouth));
    if (eye.z < -27) {
      this.marketRoot.visible = eye.z > -46;
      for (let i = 0; i < this.city.length; i++) {
        const { object } = this.city[i];
        object.visible = lakeSkyline.test(object.name);
      }
      return;
    }
    const inside = eye.x >= WEST && eye.x <= EAST && eye.y < CROWN + 1 && eye.z > LEFT - 1 && eye.z < RIGHT + 1;
    if (inside) {
      // Under the vault every end is a window of its own.
      this.show(this.city, eye.x < WEST + 0.3 || frustum.intersectsBox(back), false);
      this.show(this.market, eye.x > EAST - 0.3 || frustum.intersectsBox(near), false);
      this.marketRoot.visible = true;
      return;
    }
    const east = eye.x > (WEST + EAST) / 2;
    // Over the roofs lies the whole square.
    if (east && eye.y > HIGH_UP) {
      this.reveal();
      return;
    }
    const ahead = frustum.intersectsBox(gate), open = ahead && (east ? through(EAST, WEST) : through(WEST, EAST));
    // Even where no line runs through, the floor of the passage may show.
    const floor = ahead && gate.distanceToPoint(eye) < FLOOR_SEEN;
    this.show(this.city, !east || open, east, floor);
    this.show(this.market, east || open, !east, floor);
    this.marketRoot.visible = east || open || floor;
  }

  /** With `slotted` only what the slot shows, what lies in the passage `ahead`, and what rises over the roofs. */
  private show(items: readonly Item[], open: boolean, slotted: boolean, ahead = true): void {
    for (let i = 0; i < items.length; i++) {
      const { object, box, tall, low, here } = items[i];
      object.visible = slotted ? tall || ((low || eye.y < HIGH_UP) && ((ahead && here) || (open && inSlot(box)))) : open || here;
    }
  }

  /** Everything again, for whoever is not bound to the eye of the camera. */
  reveal(): void {
    this.lakeRoot.visible = true;
    this.marketRoot.visible = true;
    for (let i = 0; i < this.city.length; i++) this.city[i].object.visible = true;
    for (let i = 0; i < this.market.length; i++) this.market[i].object.visible = true;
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
