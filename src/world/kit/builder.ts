import { Box3, BufferAttribute, BufferGeometry, Color, DynamicDrawUsage, Matrix4, Sphere, Vector3, type Mesh } from 'three';
import type { SurfaceId } from '../../contracts';

/** What a triangle is made of. Surfaces carry vertex colours, glows and windows do not. */
export type MatKey = SurfaceId | `glow/${string}` | `window/${number}`;

/**
 * Detail levels, as bits. All share the same vertices and only differ in their index. NEAR is for what stands beside the
 * camera. MID is for the width of a street and may lack only what is smaller than two pixels at ten metres. FAR is for
 * the end of the street and for the shadow map.
 */
export const NEAR = 1;
export const FAR = 2;
export const MID = 4;
/** Everything a player can tell apart from inside a street. */
export const CLOSE = NEAR | MID;

/** Share of the size limit of the FAR version that still counts in the MID version. */
const MID_SHARE = 0.16;

/** Where the triangles of a part begin in a buffer. A part ends where the next one begins. */
export interface Mark {
  part: number;
  vertex: number;
  near: number;
  mid: number;
  far: number;
}

/** Vertices from..to of a buffer that move by themselves after the build, such as the leaf of a door. */
export interface Moving {
  buffer: MeshBuffer;
  from: number;
  to: number;
}

export const isLit = (key: MatKey) => key.startsWith('glow/') || key.startsWith('window/');

/** Only the data needed by passes that bake vertex colour. */
export interface ShadeBuffer {
  pos: Float32Array;
  nor: Float32Array;
  col: Float32Array;
  vertices: number;
}

/** Growable vertex and index storage for one material. */
export class MeshBuffer implements ShadeBuffer {
  pos = new Float32Array(3 * 256);
  nor = new Float32Array(3 * 256);
  col = new Float32Array(3 * 256);
  uv = new Float32Array(2 * 256);
  idx = new Uint32Array(3 * 512);
  /** Coarser index for distant chunks. */
  far = new Uint32Array(3 * 256);
  mid = new Uint32Array(3 * 256);
  vertices = 0;
  indices = 0;
  farIndices = 0;
  midIndices = 0;
  readonly marks: Mark[] = [];

  constructor(part = 0) {
    this.mark(part);
  }

  /** Counts everything from here on to another part. */
  mark(part: number): void {
    const { vertices: vertex, indices: near, midIndices: mid, farIndices: far, marks } = this, last = marks[marks.length - 1];
    if (last && last.vertex === vertex && last.near === near && last.mid === mid && last.far === far) marks.pop();
    if (marks[marks.length - 1]?.part !== part) marks.push({ part, vertex, near, mid, far });
  }

  /** Gives back the methods to a buffer that came from another thread. Copying leaves them behind. */
  static revive(buffer: MeshBuffer): MeshBuffer {
    return buffer instanceof MeshBuffer ? buffer : (Object.setPrototypeOf(buffer, MeshBuffer.prototype) as MeshBuffer);
  }

  /** Drops the spare capacity. */
  trim(): void {
    const { vertices, indices, farIndices, midIndices } = this;
    this.pos = this.pos.slice(0, vertices * 3);
    this.nor = this.nor.slice(0, vertices * 3);
    this.col = this.col.slice(0, vertices * 3);
    this.uv = this.uv.slice(0, vertices * 2);
    this.idx = this.idx.slice(0, indices);
    this.far = this.far.slice(0, farIndices);
    this.mid = this.mid.slice(0, midIndices);
  }

  growVertices(extra: number) {
    const need = this.vertices + extra;
    if (need * 2 <= this.uv.length) return;
    const size = Math.max(need, this.uv.length);
    const grow = (old: Float32Array, items: number) => {
      const next = new Float32Array(size * items);
      next.set(old);
      return next;
    };
    this.pos = grow(this.pos, 3);
    this.nor = grow(this.nor, 3);
    this.col = grow(this.col, 3);
    this.uv = grow(this.uv, 2);
  }

  growIndices(extra: number) {
    const need = this.indices + extra;
    if (need <= this.idx.length) return;
    const next = new Uint32Array(Math.max(need, this.idx.length * 2));
    next.set(this.idx);
    this.idx = next;
  }

  pushFar(a: number, b: number, c: number) {
    if (this.farIndices + 3 > this.far.length) {
      const next = new Uint32Array(this.far.length * 2);
      next.set(this.far);
      this.far = next;
    }
    this.far[this.farIndices++] = a;
    this.far[this.farIndices++] = b;
    this.far[this.farIndices++] = c;
  }

  pushMid(a: number, b: number, c: number) {
    if (this.midIndices + 3 > this.mid.length) {
      const next = new Uint32Array(this.mid.length * 2);
      next.set(this.mid);
      this.mid = next;
    }
    this.mid[this.midIndices++] = a;
    this.mid[this.midIndices++] = b;
    this.mid[this.midIndices++] = c;
  }

  /** Distant version of a geometry made by `toGeometry`: same vertex data on the GPU, fewer triangles. */
  toFarGeometry(near: BufferGeometry): BufferGeometry {
    const geometry = new BufferGeometry();
    for (const name of Object.keys(near.attributes)) geometry.setAttribute(name, near.getAttribute(name));
    const index = this.far.subarray(0, this.farIndices);
    geometry.setIndex(new BufferAttribute(this.vertices < 65536 ? new Uint16Array(index) : index.slice(), 1));
    geometry.boundingSphere = near.boundingSphere!.clone();
    return geometry;
  }

  /** `room` asks for an index of that length, which the caller fills with the parts it wants to show. */
  toGeometry(withColor: boolean, withCoarse = false, room = 0): BufferGeometry {
    const geometry = new BufferGeometry();
    const n = this.vertices;
    const position = new BufferAttribute(this.pos.slice(0, n * 3), 3);
    geometry.setAttribute('position', position);
    geometry.setAttribute('normal', new BufferAttribute(this.nor.slice(0, n * 3), 3));
    geometry.setAttribute('uv', new BufferAttribute(this.uv.slice(0, n * 2), 2));
    if (withColor) geometry.setAttribute('color', new BufferAttribute(this.col.slice(0, n * 3), 3));
    // Allocate the final index width directly, including the coarse shadow range when needed.
    const Index = n < 65536 ? Uint16Array : Uint32Array;
    const index = new Index(room || this.indices + (withCoarse ? this.farIndices : 0));
    if (room) index.set(this.far.subarray(0, this.farIndices));
    else index.set(this.idx.subarray(0, this.indices));
    if (withCoarse) index.set(this.far.subarray(0, this.farIndices), this.indices);
    geometry.setIndex(new BufferAttribute(index, 1));
    if (room) geometry.index!.setUsage(DynamicDrawUsage);
    if (withCoarse) geometry.setDrawRange(0, this.indices);
    const bounds = new Box3().setFromBufferAttribute(position);
    const center = bounds.getCenter(new Vector3());
    const { x, y, z } = center;
    let radiusSq = 0;
    for (let i = 0; i < n * 3; i += 3) {
      const dx = x - this.pos[i], dy = y - this.pos[i + 1], dz = z - this.pos[i + 2];
      radiusSq = Math.max(radiusSq, dx * dx + dy * dy + dz * dz);
    }
    geometry.boundingBox = bounds;
    geometry.boundingSphere = new Sphere(center, Math.sqrt(radiusSq));
    return geometry;
  }
}

/**
 * Lets a mesh cast the shadow of its coarse version. A shadow map cannot show bevels and needles anyway, and
 * the shadow pass would otherwise draw every fine triangle a second time. Needs `toGeometry(…, true)`.
 */
export function castCoarseShadow(mesh: Mesh, buffer: MeshBuffer): void {
  const { indices, farIndices } = buffer;
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(indices, farIndices);
  mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, indices);
}

/** Row-major 3x4 affine transform. */
type Affine = readonly number[];
const IDENTITY: Affine = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function multiply(a: Affine, b: Affine): Affine {
  const out = new Array<number>(12);
  for (let r = 0; r < 3; r++) {
    const i = r * 4;
    const x = a[i]!, y = a[i + 1]!, z = a[i + 2]!;
    out[i] = x * b[0]! + y * b[4]! + z * b[8]!;
    out[i + 1] = x * b[1]! + y * b[5]! + z * b[9]!;
    out[i + 2] = x * b[2]! + y * b[6]! + z * b[10]!;
    out[i + 3] = x * b[3]! + y * b[7]! + z * b[11]! + a[i + 3]!;
  }
  return out;
}

export interface Place {
  x?: number;
  y?: number;
  z?: number;
  /** Rotations in radians, applied as Y * X * Z. */
  ry?: number;
  rx?: number;
  rz?: number;
  /** Uniform scale. */
  s?: number;
}

function affine(p: Place): Affine {
  const { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1 } = p;
  const cy = Math.cos(ry), sy = Math.sin(ry), cx = Math.cos(rx), sx = Math.sin(rx), cz = Math.cos(rz), sz = Math.sin(rz);
  return [
    (cy * cz + sy * sx * sz) * s, (-cy * sz + sy * sx * cz) * s, sy * cx * s, x,
    cx * sz * s, cx * cz * s, -sx * s, y,
    (-sy * cz + cy * sx * sz) * s, (sy * sz + cy * sx * cz) * s, cy * cx * s, z,
  ];
}

/** Moves a point in place. Lets a whole house lean and sag after it was modelled straight. */
export type Warp = (p: { x: number; y: number; z: number }) => void;

const linear = new Map<string, readonly [number, number, number]>();
const scratch = new Color();
export function linearRgb(hex: string): readonly [number, number, number] {
  let found = linear.get(hex);
  if (!found) {
    scratch.set(hex);
    found = [scratch.r, scratch.g, scratch.b];
    linear.set(hex, found);
  }
  return found;
}

/**
 * Collects triangles per material. Shapes write vertices in local space; the builder applies
 * local transform, then the optional warp, then the outer transform.
 */
export class Builder {
  readonly buffers = new Map<MatKey, MeshBuffer>();
  private current: MeshBuffer | null = null;
  private local: Affine = IDENTITY;
  private outer: Affine = IDENTITY;
  private warp: Warp | null = null;
  private readonly point = { x: 0, y: 0, z: 0 };
  private r = 1;
  private g = 1;
  private b = 1;
  private levels = NEAR | MID | FAR;
  private size = 1;
  private readonly names = new Map<string, number>();
  private inside = 0;
  /** Draws only the coarse version of everything, for scenery that is never seen up close. */
  backdrop = false;

  /** Size of one unit here in metres. */
  get scale(): number {
    return this.size;
  }

  /** Everything drawn by `draw` belongs to one thing that changes its detail level by itself. */
  part(name: string, draw: () => void): void {
    const outer = this.inside;
    let id = this.names.get(name);
    if (id === undefined) this.names.set(name, (id = this.names.size + 1));
    this.enter(id);
    draw();
    this.enter(outer);
  }

  /** Tells which vertices `draw` made. They stay in the buffers of the chunk and cost no draw call of their own. */
  moving(draw: () => void): Moving[] {
    const before = new Map([...this.buffers.values()].map((buffer) => [buffer, buffer.vertices]));
    draw();
    return [...this.buffers.values()].map((buffer) => ({ buffer, from: before.get(buffer) ?? 0, to: buffer.vertices })).filter(({ from, to }) => to > from);
  }

  private enter(part: number): void {
    this.inside = part;
    for (const buffer of this.buffers.values()) buffer.mark(part);
  }

  /** Runs `draw` for some detail levels only, given as bits. */
  only(level: number, draw: () => void): void {
    if (this.backdrop) {
      if (level & FAR) draw();
      return;
    }
    const saved = this.levels;
    this.levels = saved & level;
    if (this.levels) draw();
    this.levels = saved;
  }

  /** Leaves a part out of the coarser versions when its extent in metres would shrink to a few pixels. */
  sized(extent: number, limit: number, draw: () => void): void {
    const metres = extent * this.size;
    if (metres < limit) this.only(metres < limit * MID_SHARE ? NEAR : CLOSE, draw);
    else draw();
  }

  /** Selects the material and its tint. `shade` multiplies the tint. */
  use(key: MatKey, hex = '#ffffff', shade = 1): this {
    let buffer = this.buffers.get(key);
    if (!buffer) this.buffers.set(key, (buffer = new MeshBuffer(this.inside)));
    this.current = buffer;
    const [r, g, b] = linearRgb(hex);
    this.r = r * shade;
    this.g = g * shade;
    this.b = b * shade;
    return this;
  }

  /** Sets the tint as a linear colour, for surfaces that change it from vertex to vertex. */
  rgb(r: number, g: number, b: number): void {
    this.r = r;
    this.g = g;
    this.b = b;
  }

  /** Runs `draw` in a child coordinate system. */
  at(place: Place, draw: () => void): void {
    const { local, size } = this;
    this.local = multiply(local, affine(place));
    this.size = size * (place.s ?? 1);
    draw();
    this.local = local;
    this.size = size;
  }

  /** Runs `draw` as a warped object placed in the world. */
  object(place: Place, warp: Warp | null, draw: () => void): void {
    const { local, outer, warp: savedWarp } = this;
    this.outer = multiply(multiply(outer, local), affine(place));
    this.local = IDENTITY;
    this.warp = warp;
    draw();
    this.local = local;
    this.outer = outer;
    this.warp = savedWarp;
  }

  /** World position of a local point, including warp. */
  toWorld(x: number, y: number, z: number): [number, number, number] {
    const m = this.local;
    const p = this.point;
    p.x = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
    p.y = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
    p.z = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
    if (this.warp) this.warp(p);
    const w = this.outer;
    return [
      w[0]! * p.x + w[1]! * p.y + w[2]! * p.z + w[3]!,
      w[4]! * p.x + w[5]! * p.y + w[6]! * p.z + w[7]!,
      w[8]! * p.x + w[9]! * p.y + w[10]! * p.z + w[11]!,
    ];
  }

  /** World matrix of a child place, including lean and sag, for instanced parts on a warped house. */
  toMatrix(place: Place): Matrix4 {
    const h = 0.05;
    const matrix = new Matrix4();
    this.at(place, () => {
      const o = this.toWorld(0, 0, 0), x = this.toWorld(h, 0, 0), y = this.toWorld(0, h, 0), z = this.toWorld(0, 0, h);
      const d = (p: readonly number[], i: number) => (p[i]! - o[i]!) / h;
      matrix.set(d(x, 0), d(y, 0), d(z, 0), o[0], d(x, 1), d(y, 1), d(z, 1), o[1], d(x, 2), d(y, 2), d(z, 2), o[2], 0, 0, 0, 1);
    });
    return matrix;
  }

  /** Adds a vertex and returns its index. `shade` darkens this vertex only. */
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, shade = 1): number {
    const buffer = this.current!;
    if ((buffer.vertices + 1) * 2 > buffer.uv.length) buffer.growVertices(1);
    const m = this.local;
    const p = this.point;
    p.x = m[0]! * x + m[1]! * y + m[2]! * z + m[3]!;
    p.y = m[4]! * x + m[5]! * y + m[6]! * z + m[7]!;
    p.z = m[8]! * x + m[9]! * y + m[10]! * z + m[11]!;
    if (this.warp) this.warp(p);
    const w = this.outer;
    const i = buffer.vertices++;
    const i3 = i * 3;
    buffer.pos[i3] = w[0]! * p.x + w[1]! * p.y + w[2]! * p.z + w[3]!;
    buffer.pos[i3 + 1] = w[4]! * p.x + w[5]! * p.y + w[6]! * p.z + w[7]!;
    buffer.pos[i3 + 2] = w[8]! * p.x + w[9]! * p.y + w[10]! * p.z + w[11]!;
    const ax = m[0]! * nx + m[1]! * ny + m[2]! * nz;
    const ay = m[4]! * nx + m[5]! * ny + m[6]! * nz;
    const az = m[8]! * nx + m[9]! * ny + m[10]! * nz;
    const bx = w[0]! * ax + w[1]! * ay + w[2]! * az;
    const by = w[4]! * ax + w[5]! * ay + w[6]! * az;
    const bz = w[8]! * ax + w[9]! * ay + w[10]! * az;
    const len = Math.sqrt(bx * bx + by * by + bz * bz) || 1;
    buffer.nor[i3] = bx / len;
    buffer.nor[i3 + 1] = by / len;
    buffer.nor[i3 + 2] = bz / len;
    buffer.col[i3] = this.r * shade;
    buffer.col[i3 + 1] = this.g * shade;
    buffer.col[i3 + 2] = this.b * shade;
    buffer.uv[i * 2] = u;
    buffer.uv[i * 2 + 1] = v;
    return i;
  }

  tri(a: number, b: number, c: number): void {
    const buffer = this.current!;
    if (this.levels & FAR) buffer.pushFar(a, b, c);
    if (this.levels & MID) buffer.pushMid(a, b, c);
    if (!(this.levels & NEAR)) return;
    if (buffer.indices + 3 > buffer.idx.length) buffer.growIndices(3);
    buffer.idx[buffer.indices++] = a;
    buffer.idx[buffer.indices++] = b;
    buffer.idx[buffer.indices++] = c;
  }

  /** Counter-clockwise seen from the front. */
  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** Copies a prebuilt template here, keeping its materials and colours. Inside `only`, its finest version for those levels. */
  stamp(source: Builder, place: Place = {}, shade = 1): void {
    this.at(place, () => {
      for (const [key, from] of source.buffers) {
        this.use(key, '#ffffff', shade);
        const to = this.current!;
        const base = to.vertices, every = this.levels === (NEAR | MID | FAR);
        to.growVertices(from.vertices);
        to.growIndices(from.indices);
        for (let i = 0; i < from.vertices; i++) {
          const i3 = i * 3;
          this.r = from.col[i3]! * shade;
          this.g = from.col[i3 + 1]! * shade;
          this.b = from.col[i3 + 2]! * shade;
          this.v(
            from.pos[i3]!, from.pos[i3 + 1]!, from.pos[i3 + 2]!,
            from.nor[i3]!, from.nor[i3 + 1]!, from.nor[i3 + 2]!,
            from.uv[i * 2]!, from.uv[i * 2 + 1]!,
          );
        }
        if (!every) {
          for (let i = 0; i < from.indices; i += 3) this.tri(from.idx[i]! + base, from.idx[i + 1]! + base, from.idx[i + 2]! + base);
          continue;
        }
        for (let i = 0; i < from.indices; i++) to.idx[to.indices++] = from.idx[i]! + base;
        for (let i = 0; i < from.farIndices; i += 3) to.pushFar(from.far[i]! + base, from.far[i + 1]! + base, from.far[i + 2]! + base);
        for (let i = 0; i < from.midIndices; i += 3) to.pushMid(from.mid[i]! + base, from.mid[i + 1]! + base, from.mid[i + 2]! + base);
      }
    });
  }

  get triangles(): number {
    let total = 0;
    for (const buffer of this.buffers.values()) total += buffer.indices / 3;
    return total;
  }
}

/** Models something once so that it can be stamped or instanced. */
export function template(draw: (b: Builder) => void): Builder {
  const b = new Builder();
  draw(b);
  return b;
}
