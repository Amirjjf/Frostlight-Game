import { Box3, LOD, Vector3, type Camera, type Mesh } from 'three';
import type { Builder, MeshBuffer } from './builder';

/** Fine, middle and coarse. */
export type LevelIndex = 0 | 1 | 2;

/** One house, one lamp or one string of bulbs: something that changes its level by itself. */
export interface Part {
  box: Box3;
  level: LevelIndex;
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

  constructor(readonly mesh: Mesh, buffer: MeshBuffer, private readonly runs: readonly Run[]) {
    const pick = (source: Uint32Array, count: number): Indices => (buffer.vertices < 65536 ? Uint16Array.from(source.subarray(0, count)) : source.slice(0, count));
    this.levels = [pick(buffer.idx, buffer.indices), pick(buffer.mid, buffer.midIndices), pick(buffer.far, buffer.farIndices)];
    const coarse = buffer.farIndices;
    mesh.castShadow &&= coarse > 0;
    mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, coarse);
    mesh.onAfterShadow = () => mesh.geometry.setDrawRange(this.start, this.count);
    this.compose(null);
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
    if (runs.some((run) => run.part.level !== 2 && run.count[run.part.level] !== 0)) {
      const index = mesh.geometry.index!, to = index.array as Indices;
      let at = coarse, dirty = changed && !this.fresh ? -1 : at;
      for (const { part, from, count } of runs) {
        const { level } = part, n = count[level];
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
    mesh.visible = this.count > 0;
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
 */
export class PartLevels extends LOD {
  private readonly last = new Vector3(Infinity, Infinity, Infinity);
  private readonly facing = new Vector3();
  private readonly changed = new Set<Part>();
  private pending = false;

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
    for (const sheet of sheets) this.add(sheet.mesh);
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (this.centre) eye.sub(this.centre);
    const m = camera.matrixWorld.elements;
    ahead.set(-m[8], -m[9], -m[10]).normalize();
    const moved = eye.distanceToSquared(this.last), turned = ahead.dot(this.facing) < 0.995;
    if (moved < 0.01 && !turned && !this.pending) return;
    // After a jump everything is set at once. Otherwise what turns finer does so right away, because it may be about to come
    // into the picture, and what turns coarser takes one part per frame to keep the frames even.
    const jump = moved > 9 || !Number.isFinite(moved);
    this.last.copy(eye);
    this.facing.copy(ahead);
    this.pending = false;
    this.changed.clear();
    for (const part of this.parts) {
      const distance = part.box.distanceToPoint(eye), { level } = part;
      // A part turns finer a little later than it turned coarser, so that nothing flickers at the border.
      const behind = lead(part.box, eye, ahead) < (level > 1 ? -0.4 : -1.2);
      const next = behind ? 2 : levelAt(distance, this.reach * (level > 0 ? 0.95 : 1), this.middle * (level > 1 ? 0.95 : 1));
      if (next === level) continue;
      if (!jump && next > level && this.changed.size) {
        this.pending = true;
        continue;
      }
      part.level = next;
      this.changed.add(part);
    }
    if (this.changed.size) for (const sheet of this.sheets) sheet.compose(this.changed);
    const small = this.bounds.distanceToPoint(eye) < this.minor;
    for (const sheet of this.sheets) if (sheet.hiddenFar && sheet.mesh.geometry.drawRange.count) sheet.mesh.visible = small;
  }
}
