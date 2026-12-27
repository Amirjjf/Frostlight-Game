import { Box3, BufferAttribute, BufferGeometry, DynamicDrawUsage, LOD, Mesh, Vector3, type Camera, type Material } from 'three';
import type { Builder, MeshBuffer } from './builder';
import { fadeOver, joinFade, leaveFade, partMaterials } from './fade';

/** Fine, middle and coarse. */
export type LevelIndex = 0 | 1 | 2;

/** One house, one lamp or one string of bulbs: something that changes its level by itself. */
export interface Part {
  box: Box3;
  level: LevelIndex;
  /** The level that it is just leaving. */
  from?: LevelIndex | null;
  /** Lies wholly behind the camera, where nobody sees it change. */
  behind?: boolean;
}

/** Piece of the index that belongs to one part, as from and count for each level. */
interface Run {
  part: Part;
  from: readonly [number, number, number];
  count: readonly [number, number, number];
}

type Indices = Uint16Array | Uint32Array;

/**
 * Index of one material in a chunk. The coarse triangles of every part come first and never change, because the shadow
 * map is drawn from them. The chosen triangles of every part follow, so that a whole chunk stays one draw call.
 */
export class PartSheet {
  private readonly levels: readonly [Indices, Indices, Indices];
  private start = 0;
  private count = 0;
  /** The chosen triangles were left out while everything was coarse and have to be written as a whole. */
  private fresh = true;
  /** Set for materials whose parts are only a few pixels large far away. */
  hiddenFar = false;
  /** What comes and what goes, for the parts that are changing. They share the vertices of the mesh. */
  readonly twins: readonly [Mesh, Mesh];
  private readonly own = new Map<Part, Run[]>();
  /** How many indices are in use in both. */
  private readonly used = [0, 0];

  constructor(readonly mesh: Mesh, buffer: MeshBuffer, private readonly runs: readonly Run[]) {
    const pick = (source: Uint32Array, count: number): Indices => (buffer.vertices < 65536 ? Uint16Array.from(source.subarray(0, count)) : source.slice(0, count));
    this.levels = [pick(buffer.idx, buffer.indices), pick(buffer.mid, buffer.midIndices), pick(buffer.far, buffer.farIndices)];
    const coarse = buffer.farIndices;
    mesh.castShadow &&= coarse > 0;
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, coarse);
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(this.start, this.count);
    for (const run of runs) {
      const known = this.own.get(run.part);
      if (known) known.push(run);
      else this.own.set(run.part, [run]);
    }
    // Room for the largest part and some small ones. More of them go one after the other.
    let largest = 0, total = 0;
    for (const list of this.own.values()) {
      const most = Math.max(...([0, 1, 2] as const).map((level) => list.reduce((sum, { count }) => sum + count[level], 0)));
      largest = Math.max(largest, most);
      total += most;
    }
    const room = Math.min(total, Math.ceil(largest * 1.5)), { geometry } = mesh;
    this.twins = partMaterials(mesh.material as Material).map((material, k) => {
      const shape = new BufferGeometry();
      for (const name of Object.keys(geometry.attributes)) shape.setAttribute(name, geometry.getAttribute(name));
      shape.setIndex(new BufferAttribute(buffer.vertices < 65536 ? new Uint16Array(room) : new Uint32Array(room), 1).setUsage(DynamicDrawUsage));
      shape.boundingSphere = geometry.boundingSphere;
      shape.boundingBox = geometry.boundingBox;
      const twin = new Mesh(shape, material);
      twin.name = `${mesh.name}:${k ? 'goes' : 'comes'}`;
      twin.receiveShadow = mesh.receiveShadow;
      return twin;
    }) as unknown as [Mesh, Mesh];
    this.showTwins(false);
    this.compose(null);
  }

  /** Whether a part that changes to another level still has room beside the others. */
  fits(part: Part, to: LevelIndex): boolean {
    let comes = this.used[0], goes = this.used[1];
    for (const { count } of this.own.get(part) ?? []) {
      comes += count[to];
      goes += count[part.level];
    }
    const { count } = this.twins[0].geometry.index!;
    return comes <= count && goes <= count;
  }

  /** Puts the old and the new triangles of a part into the twins, before `compose` leaves it out. */
  lend(part: Part): void {
    for (const run of this.own.get(part) ?? []) for (const k of [0, 1] as const) {
      const level = k ? part.from! : part.level, n = run.count[level];
      if (!n) continue;
      const index = this.twins[k].geometry.index!;
      (index.array as Indices).set(this.levels[level].subarray(run.from[level], run.from[level] + n), this.used[k]);
      index.addUpdateRange(this.used[k], n);
      index.needsUpdate = true;
      this.used[k] += n;
    }
  }

  /** Shows what the twins have been lent, or takes everything back. */
  showTwins(show: boolean): void {
    for (const k of [0, 1] as const) {
      if (!show) this.used[k] = 0;
      this.twins[k].visible = this.used[k] > 0;
      this.twins[k].geometry.setDrawRange(0, this.used[k]);
    }
  }

  /** Room for the coarse triangles and for the largest choice of all parts. */
  static capacity(buffer: MeshBuffer, runs: readonly Run[]): number {
    return runs.reduce((sum, run) => sum + Math.max(...run.count), buffer.farIndices);
  }

  /** Writes the triangles again from the first changed part on. */
  compose(changed: ReadonlySet<Part> | null): void {
    const { runs, levels, mesh } = this, coarse = levels[2].length;
    this.start = 0;
    this.count = coarse;
    if (runs.some(({ part, count }) => (part.from ?? null) !== null || (part.level !== 2 && count[part.level] !== 0))) {
      const index = mesh.geometry.index!, to = index.array as Indices;
      let at = coarse, dirty = changed && !this.fresh ? -1 : at;
      for (const { part, from, count } of runs) {
        const { level } = part, n = (part.from ?? null) === null ? count[level] : 0;
        if (dirty < 0 && changed!.has(part)) dirty = at;
        if (dirty >= 0) to.set(levels[level].subarray(from[level], from[level] + n), at);
        at += n;
      }
      this.fresh = false;
      this.start = coarse;
      this.count = at - coarse;
      if (dirty >= 0 && at > dirty) {
        index.addUpdateRange(dirty, at - dirty);
        index.needsUpdate = true;
      }
    } else this.fresh = true;
    mesh.geometry.setDrawRange(this.start, this.count);
    // Empty while everything in it is changing, but it still casts the shadow.
    mesh.visible = this.count > 0 || this.used[0] + this.used[1] > 0;
  }
}

/** Runs of every part in one material, from the marks that the builder left. */
export function runsOf(buffer: MeshBuffer, parts: ReadonlyMap<number, Part>): Run[] {
  return buffer.marks.map((mark, i) => {
    const next = buffer.marks[i + 1], from = [mark.near, mark.mid, mark.far] as const;
    const end = next ? [next.near, next.mid, next.far] : [buffer.indices, buffer.midIndices, buffer.farIndices];
    return { part: parts.get(mark.part)!, from, count: [end[0]! - from[0], end[1]! - from[1], end[2]! - from[2]] as const };
  });
}

/** The parts of a chunk with the boxes around what was drawn into each. */
export function partsOf(builder: Builder): Map<number, Part> {
  const parts = new Map<number, Part>();
  const p = new Vector3();
  for (const buffer of builder.buffers.values()) {
    buffer.marks.forEach((mark, i) => {
      let part = parts.get(mark.part);
      if (!part) parts.set(mark.part, (part = { box: new Box3(), level: 2 }));
      const end = buffer.marks[i + 1]?.vertex ?? buffer.vertices;
      for (let v = mark.vertex; v < end; v++) part.box.expandByPoint(p.fromArray(buffer.pos, v * 3));
    });
  }
  return parts;
}

/** Level at a distance from the box of a part. */
export const levelAt = (distance: number, reach: number, middle: number): LevelIndex => (distance <= reach ? 0 : distance <= middle ? 1 : 2);

const eye = new Vector3(), ahead = new Vector3();

/** How far in metres the foremost corner of a box lies before the plane through the eye. Negative is behind the camera. */
export function lead({ min, max }: Box3, from: Vector3, way: Vector3): number {
  return (way.x > 0 ? max.x - from.x : min.x - from.x) * way.x + (way.y > 0 ? max.y - from.y : min.y - from.y) * way.y + (way.z > 0 ? max.z - from.z : min.z - from.z) * way.z;
}

/**
 * Shows every part of a chunk as finely as its own distance from the camera needs. What
 * lies wholly behind the camera is coarse. It has to turn by far more than a frame before that comes into the picture.
 * What changes in sight fades from one level to the other. The shadow map always has the coarse one.
 */
export class PartLevels extends LOD {
  private readonly last = new Vector3(Infinity, Infinity, Infinity);
  private readonly facing = new Vector3();
  private readonly changed = new Set<Part>();
  private pending = false;
  /** Parts that are changing, and the round of the common clock they are in. */
  private readonly fading: Part[] = [];
  private joined = 0;

  constructor(
    private readonly parts: readonly Part[],
    private readonly sheets: readonly PartSheet[],
    private readonly bounds: Box3,
    private readonly reach: number,
    private readonly middle: number,
    /** Beyond this distance from the chunk its smallest things are left out. */
    private readonly minor: number,
    /** Where the boxes are counted from, for something round that turns on its place. */
    private readonly centre: Vector3 | null = null,
  ) {
    super();
    for (const sheet of sheets) this.add(sheet.mesh, ...sheet.twins);
  }

  /** The new level alone from now on. */
  private settle(): void {
    if (!this.fading.length) return;
    this.changed.clear();
    for (const part of this.fading) {
      part.from = null;
      this.changed.add(part);
    }
    this.fading.length = 0;
    leaveFade(this.joined);
    for (const sheet of this.sheets) {
      sheet.showTwins(false);
      sheet.compose(this.changed);
    }
  }

  /** Lets a part change in sight, if there is time and room for it. */
  private fade(part: Part, to: LevelIndex, now: number): boolean {
    for (const sheet of this.sheets) if (!sheet.fits(part, to)) return false;
    const joined = joinFade(now, this.fading.length ? this.joined : 0);
    if (!joined) return false;
    this.joined = joined;
    part.from = part.level;
    part.level = to;
    this.fading.push(part);
    for (const sheet of this.sheets) sheet.lend(part);
    return true;
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (this.centre) eye.sub(this.centre);
    const now = performance.now();
    if (this.fading.length && fadeOver(this.joined, now)) this.settle();
    const m = camera.matrixWorld.elements;
    ahead.set(-m[8], -m[9], -m[10]).normalize();
    const moved = eye.distanceToSquared(this.last), turned = ahead.dot(this.facing) < 0.995;
    if (moved < 0.01 && !turned && !this.pending) return;
    // After a jump everything is set at once. Otherwise what turns finer does so right away, because it may be about to come
    // into the picture, and what turns coarser takes one part per frame to keep the frames even.
    const jump = moved > 9 || !Number.isFinite(moved);
    if (jump) this.settle();
    this.last.copy(eye);
    this.facing.copy(ahead);
    this.pending = false;
    this.changed.clear();
    for (const part of this.parts) {
      const distance = part.box.distanceToPoint(eye), { level } = part;
      // A part turns finer a little later than it turned coarser, so that nothing flickers at the border.
      const behind = lead(part.box, eye, ahead) < (level > 1 ? -0.4 : -1.2);
      const next = behind ? 2 : levelAt(distance, this.reach * (level > 0 ? 0.95 : 1), this.middle * (level > 1 ? 0.95 : 1));
      const unseen = jump || behind || part.behind;
      part.behind = behind;
      if (next === level) continue;
      if ((part.from ?? null) !== null || (unseen ? !jump && next > level && this.changed.size : !this.fade(part, next, now))) {
        this.pending = true;
        continue;
      }
      part.level = next;
      this.changed.add(part);
    }
    if (this.changed.size) for (const sheet of this.sheets) {
      if (this.fading.length) sheet.showTwins(true);
      sheet.compose(this.changed);
    }
    const small = this.bounds.distanceToPoint(eye) < this.minor;
    for (const sheet of this.sheets) if (sheet.hiddenFar && sheet.mesh.geometry.drawRange.count) sheet.mesh.visible = small;
  }
}
