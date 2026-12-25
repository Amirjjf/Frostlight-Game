/**
 * Makes a townsperson cheap to draw. The character module builds each body from four skinned meshes that share
 * one material and one skeleton, so they can be drawn as one. Further off, that one mesh is drawn with fewer
 * triangles: the same vertices, joined up more coarsely, so bones, colours and finishes all still work.
 */
import { BufferGeometry, Matrix4, type Object3D, SkinnedMesh, Sphere, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Vertices closer than this, in model metres, become one, beyond each of the distances below in turn. */
const CELLS = [0.042, 0.092, 0.17] as const;
/** Eyes, mouth, buttons, nose and brass are small and tell the most, so they are joined up much less. */
const FINE = 0.36;
/** Finishes up to this number are the snow and the wool, which make up the broad shapes. */
const BROAD = 1;
/** Metres from the camera at which the coarser shapes take over. */
export const DETAIL_AT = [7, 15, 29] as const;
/** How far back the camera has to come before the finer shape returns, so that nothing flickers at the edge. */
const HYSTERESIS = 1;
/** Further off than this they are lost in the dark between houses, and are not drawn at all. */
const UNDRAWN = 66;
/** The Row meets the square here, through a gap this far to either side of the street's middle. */
const MOUTH_Z = 31;
const MOUTH_HALF = 6.5;
/** A camera lower than this cannot see over the houses of the Row. */
const EAVES = 6;

/** False for what is too far to make out, or on the square behind the Row's houses as seen from down the street. */
export function inSight(x: number, z: number, eye: { x: number; y: number; z: number }): boolean {
  if (Math.hypot(x - eye.x, z - eye.z) >= UNDRAWN) return false;
  if (eye.z <= MOUTH_Z + 3 || eye.y > EAVES || z >= MOUTH_Z - 3) return true;
  // Where the line of sight passes the end of the Row.
  return Math.abs(eye.x + ((x - eye.x) * (eye.z - MOUTH_Z)) / (eye.z - z)) < MOUTH_HALF;
}

export interface Detail {
  /** 0 is the whole model; each level after it has fewer triangles. */
  readonly level: number;
  /** The shape at each level. */
  readonly shapes: readonly BufferGeometry[];
  setDistance(metres: number): void;
  /** Leaves out everything of theirs that is drawn, what they carry included. */
  setSeen(seen: boolean): void;
  dispose(): void;
}

/** The same surface with the vertices of each small cell drawn as one. The vertex buffers are shared. */
export function coarsen(source: BufferGeometry, cell: number): BufferGeometry {
  const position = source.getAttribute('position');
  const normal = source.getAttribute('normal');
  const colour = source.getAttribute('color');
  const finish = source.getAttribute('finish');
  const joint = source.getAttribute('skinIndex');
  const index = source.index!;
  const first = new Map<string, number>();
  const to = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const nx = normal.getX(i);
    const ny = normal.getY(i);
    const nz = normal.getZ(i);
    const ax = Math.abs(nx);
    const ay = Math.abs(ny);
    const az = Math.abs(nz);
    // The way it faces keeps the two sides of a thin cuff or brim apart.
    const side = ax > ay && ax > az ? (nx < 0 ? 0 : 1) : ay > az ? (ny < 0 ? 2 : 3) : nz < 0 ? 4 : 5;
    const size = finish.getX(i) > BROAD ? cell * FINE : cell;
    // Nothing is joined across parts that move or look different.
    const key = [
      Math.floor(position.getX(i) / size), Math.floor(position.getY(i) / size), Math.floor(position.getZ(i) / size),
      side, joint.getX(i), joint.getY(i), finish.getX(i),
      Math.round(colour.getX(i) * 4), Math.round(colour.getY(i) * 4), Math.round(colour.getZ(i) * 4),
    ].join();
    const found = first.get(key);
    if (found === undefined) first.set(key, i);
    to[i] = found ?? i;
  }

  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const a = to[index.getX(i)]!;
    const b = to[index.getX(i + 1)]!;
    const c = to[index.getX(i + 2)]!;
    if (a !== b && b !== c && a !== c) kept.push(a, b, c);
  }
  const coarse = new BufferGeometry();
  for (const [name, attribute] of Object.entries(source.attributes)) coarse.setAttribute(name, attribute);
  coarse.setIndex(kept);
  return coarse;
}

/** The body as it is, should it not be built the way this expects. */
const AS_BUILT: Detail = { level: 0, shapes: [], setDistance() {}, setSeen() {}, dispose() {} };

export function simplify(root: Object3D): Detail {
  const parts: SkinnedMesh[] = [];
  root.traverse((part) => {
    if (part instanceof SkinnedMesh) parts.push(part);
  });
  const [one] = parts;
  if (!one || parts.some((p) => p.material !== one.material || p.skeleton !== one.skeleton || p.parent !== one.parent)) return AS_BUILT;
  const whole = mergeGeometries(parts.map((p) => p.geometry as BufferGeometry));
  if (!whole) return AS_BUILT;

  const shapes = [whole, ...CELLS.map((cell) => coarsen(whole, cell))];
  const mesh = new SkinnedMesh(whole, one.material);
  mesh.name = 'townsperson';
  mesh.receiveShadow = one.receiveShadow;
  mesh.bind(one.skeleton, new Matrix4());
  mesh.boundingSphere = one.boundingSphere?.clone() ?? new Sphere(new Vector3(0, 0.7, 0), 1.53);
  // The model's own group, one below the root: the root's visibility belongs to going indoors.
  const model = one.parent!;
  model.add(mesh);
  for (const part of parts) part.removeFromParent();

  let level = 0;
  return {
    get level() {
      return level;
    },
    shapes,
    setDistance(metres) {
      mesh.visible = metres < UNDRAWN;
      let next = 0;
      for (let i = 0; i < DETAIL_AT.length; i++) {
        if (metres > DETAIL_AT[i]! - (level > i ? HYSTERESIS : 0)) next = i + 1;
      }
      if (next === level) return;
      level = next;
      mesh.geometry = shapes[level]!;
    },
    setSeen(seen) {
      model.visible = seen;
    },
    dispose() {
      mesh.removeFromParent();
      for (const shape of shapes) shape.dispose();
    },
  };
}
