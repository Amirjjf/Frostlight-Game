import { Box3, Frustum, Group, LOD, Matrix4, Mesh, MeshBasicMaterial, Points, Vector3, type BufferGeometry, type Camera, type Object3D } from 'three';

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
  private readonly huts: readonly Object3D[];
  private readonly gate: Box3;
  /** The two ends of the passage. */
  private readonly near: Box3;
  private readonly back: Box3;
  /** Towards the district. */
  private readonly out: number;

  constructor(private readonly way: Passage, readonly root: Object3D, city: readonly Object3D[], pieces: readonly Object3D[], private readonly boxOf: (object: Object3D) => Box3) {
    const { z0, z1, crown, city: inner, far } = way, slab = (a: number, b: number) => new Box3(new Vector3(Math.min(a, b), 0, z0), new Vector3(Math.max(a, b), crown, z1));
    this.out = Math.sign(far - inner);
    this.gate = slab(inner, far);
    this.near = slab(far - 0.1 * this.out, far);
    this.back = slab(inner, inner + 0.1 * this.out);
    this.city = this.itemsOf(city, true);
    // Nothing of a district rises over the roofs around the square.
    this.items = this.itemsOf(pieces, false);
    this.huts = pieces.filter(({ name }) => /^(sparks-)?market-left$/.test(name));
  }

  /** Another district has joined. From here it lies behind the arch, like the city. */
  neighbour(root: Object3D): void {
    this.city.push(...this.itemsOf([root], true));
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

  /** Without the row of huts on the left of the market. */
  leaveHuts(): void {
    for (let i = 0; i < this.huts.length; i++) this.huts[i].visible = false;
  }

  reveal(): void {
    this.root.visible = true;
    for (let i = 0; i < this.city.length; i++) this.city[i].object.visible = true;
    for (let i = 0; i < this.items.length; i++) this.items[i].object.visible = true;
  }
}

/** The path behind Bram turns twice. From the rink only the Great Tree and the distant hills
 * rise above the lake's own north-facing facades. The arches cannot see around the bend. */
class LakeWing {
  private readonly mouth = new Box3(new Vector3(80, 0, -26), new Vector3(91, 13, -17));
  private readonly hidden: Object3D[];
  private readonly rink: Object3D[];
  /** The far side of the city, and the huts behind the carver's house: from the way to the lake nobody sees them. */
  private readonly south: Object3D[];

  constructor(private readonly root: Object3D, city: readonly Object3D[]) {
    this.hidden = city.filter(o => !OWN.test(o.name) && !/^(outer|square-tree|bough-|sparks-great-tree)/.test(o.name));
    this.rink = root.children.filter(o => /^(sparks-)?lake-(rink|shore|hut|hall)/.test(o.name));
    this.south = city.filter(o => /^skyline-(south|end)$/.test(o.name));
  }

  narrow(wings: readonly Wing[]): boolean {
    const beyond = (eye.z < -28 && eye.x > 54) || (eye.z < -48 && eye.x > -42);
    this.root.visible = beyond || (eye.x > 61 && (eye.z < -17 || (eye.z < -5 && frustum.intersectsBox(this.mouth))));
    if (eye.z > -43) for (let i = 0; i < this.rink.length; i++) this.rink[i].visible = false;
    if (eye.z < -21 && eye.x > 61 && eye.y < 8) {
      for (let i = 0; i < this.south.length; i++) this.south[i].visible = false;
      for (let i = 0; i < wings.length; i++) wings[i].leaveHuts();
    }
    if (!beyond) return false;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = false;
    for (let i = 0; i < wings.length; i++) wings[i].root.visible = eye.z > -46 && wings[i].root.name === 'market';
    return true;
  }

  reveal(): void {
    this.root.visible = true;
    for (let i = 0; i < this.hidden.length; i++) this.hidden[i].visible = true;
    for (let i = 0; i < this.rink.length; i++) this.rink[i].visible = true;
    for (let i = 0; i < this.south.length; i++) this.south[i].visible = true;
  }
}

/**
 * Observatory Hill looks down on everything at once. From up there the houses of the city are the light copies that belong to the
 * hill (`farTown` in `districts/hill.ts`), and the real ones, their streets and the market are left out. Of the real city stay the
 * things that are light: the Great Tree, the strings over the square, the figures.
 */
class HillWing {
  private readonly far: Object3D[];
  private readonly streets: Object3D[];
  private readonly shoreHouses: Object3D[];
  /** Too small to be seen from the lake, or behind the hill. */
  private readonly tiny: Object3D[];
  /** Ropes, coals and timber, which nobody makes out from the ice. Their detail levels own `visible`, so these change their layer. */
  private readonly fine: Object3D[];
  /** Lamp posts, bowls and piers. From the far shore they are too small as well. */
  private readonly posts: Object3D[];
  /** The floor of the terrace, which its wall hides from the shores of the lake. */
  private readonly top?: Object3D;

  constructor(private readonly root: Object3D, city: readonly Object3D[], private readonly lake?: Object3D) {
    this.far = root.children.filter(({ name }) => /^(sparks-|bulb-|dial-|lantern-)?far-|^(bulb|dial|lantern)-(square|row)/.test(name));
    this.tiny = root.children.filter(({ name }) => /^(twig|icicle|lantern|bulb)-hill|^hill-brazier/.test(name));
    const works = root.children.filter(({ name }) => name === 'hill-works').flatMap(({ children }) => children);
    this.fine = works.filter(({ name }) => /:(cloth|coal|ice|timber|planks|pine|glow\/.*)$/.test(name));
    this.posts = works.filter(({ name }) => /:(metal|stone)$/.test(name));
    this.top = root.children.find(({ name }) => name === 'hill-top-ground');
    this.streets = city.filter(({ name }) => !OWN.test(name) && !/^(outer|skyline-(south|end)|square-(tree|props)|bough-|sparks-(great-tree|plaza))/.test(name));
    this.shoreHouses = lake?.children.filter(({ name }) => /^(sparks-)?lake-hall/.test(name)) ?? [];
  }

  /** Whether the eye is on the hill, so that no other wing has a say. */
  narrow(wings: readonly Wing[]): boolean {
    const up = eye.x < -40 && eye.z < -44, near = eye.x < -40 && eye.z < -12;
    this.root.visible = up || near || eye.z < -48;
    for (let i = 0; i < this.far.length; i++) this.far[i].visible = up;
    for (let i = 0; i < this.tiny.length; i++) this.tiny[i].visible = up || near;
    if (this.top) this.top.visible = up || near || eye.y > 13;
    for (let i = 0; i < this.fine.length; i++) this.fine[i].layers.mask = eye.x > -12 ? 0 : 1;
    for (let i = 0; i < this.posts.length; i++) this.posts[i].layers.mask = eye.x > 40 ? 0 : 1;
    if (!up) return false;
    if (this.lake) this.lake.visible = true;
    for (let i = 0; i < this.streets.length; i++) this.streets[i].visible = false;
    for (let i = 0; i < this.shoreHouses.length; i++) this.shoreHouses[i].visible = false;
    for (let i = 0; i < wings.length; i++) wings[i].root.visible = wings[i].root.name === 'lane';
    return true;
  }

  reveal(): void {
    this.root.visible = true;
    // The copies stand where the real houses stand, so the shadow map never gets both.
    for (let i = 0; i < this.far.length; i++) this.far[i].visible = false;
    for (let i = 0; i < this.tiny.length; i++) this.tiny[i].visible = true;
    for (let i = 0; i < this.fine.length; i++) this.fine[i].layers.mask = 1;
    for (let i = 0; i < this.posts.length; i++) this.posts[i].layers.mask = 1;
    if (this.top) this.top.visible = true;
    for (let i = 0; i < this.streets.length; i++) this.streets[i].visible = true;
    for (let i = 0; i < this.shoreHouses.length; i++) this.shoreHouses[i].visible = true;
  }
}

/** Must be drawn before everything it decides about. For every district, the others behind an arch belong to the city. */
export class Sight extends LOD {
  private readonly wings: Wing[] = [];
  private lake?: LakeWing;
  private hill?: HillWing;
  /** Roots of the districts without an arch. The hill needs the lake, whichever of them comes first. */
  private readonly outside = new Map<string, Object3D>();
  private readonly city: readonly Object3D[];
  private readonly boxes = new Map<Object3D, Box3>();
  private readonly boxOf = (object: Object3D) => {
    let box = this.boxes.get(object);
    if (!box) this.boxes.set(object, box = new Box3().setFromObject(object));
    return box;
  };

  /** The city as it stands now. Its boxes cannot wait: later its instances are sorted, and a mesh no longer holds all of them. */
  constructor(city: Object3D) {
    super();
    this.name = 'sight';
    this.city = [...city.children];
    city.updateMatrixWorld(true);
    for (const object of this.city) if (!OWN.test(object.name)) this.boxOf(object);
  }

  /** Lets a district join that will consist of these pieces, with a pause after each. Finish it in the frame in which they appear. */
  *open(passage: Passage | 'lake-path' | 'hill-ways', root: Object3D, pieces: readonly Object3D[]): Generator<void, () => void> {
    if (passage === 'lake-path' || passage === 'hill-ways') return () => {
      this.outside.set(passage, root);
      const lake = this.outside.get('lake-path'), hill = this.outside.get('hill-ways');
      if (passage === 'lake-path') this.lake = new LakeWing(root, this.city);
      if (hill) this.hill = new HillWing(hill, this.city, lake);
    };
    const box = new Box3();
    for (const piece of pieces) {
      piece.updateMatrixWorld(true);
      box.union(this.boxOf(piece));
      yield;
    }
    this.boxes.set(root, box);
    return () => {
      for (const wing of this.wings) wing.neighbour(root);
      this.wings.push(new Wing(passage, root, [...this.city, ...this.wings.map((wing) => wing.root)], pieces, this.boxOf));
    };
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.reveal();
    if (this.hill?.narrow(this.wings)) return;
    if (this.lake?.narrow(this.wings)) return;
    for (let i = 0; i < this.wings.length; i++) this.wings[i].narrow();
  }

  /** Everything again, for whoever is not bound to the eye of the camera. */
  reveal(): void {
    this.lake?.reveal();
    this.hill?.reveal();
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
 * Hands the geometry of something that is still out of sight to the graphics card, a few pieces with each picture. Otherwise all
 * of it would have to cross over in the one moment in which the arch comes into view.
 */
export class Upload extends Group {
  private readonly carriers: Mesh[] = [];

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
      this.carriers.push(carrier);
    }
    // One of them shows from the start which shader they need.
    if (this.carriers.length) this.add(this.carriers[0]);
  }

  /** Puts the next pieces of about this many bytes together into the picture. False when all have been in one. */
  next(bytes: number): boolean {
    this.clear();
    for (let sum = 0; sum < bytes && this.carriers.length;) {
      const carrier = this.carriers.pop()!, { attributes, index } = carrier.geometry;
      for (const attribute of Object.values(attributes)) sum += attribute.array.byteLength;
      sum += index?.array.byteLength ?? 0;
      this.add(carrier);
    }
    return this.children.length > 0;
  }
}
