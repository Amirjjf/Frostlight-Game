import type { LampDesc, Vec3 } from '../../contracts';
import type { MeshBuffer } from '../kit/builder';
import { OcclusionGrid } from '../kit/occlusion';

/** Light that still reaches a covered place, by channel: indoors the shade is a deep amber. */
const CLOSED = [0.24, 0.145, 0.11] as const;
const REACH = [0.17, 0.4, 0.85] as const;
const WEIGHT = [0.95, 0.7, 0.45] as const;
/** The same for small things, in fewer steps. */
const NEAR_REACH = [0.19, 0.58] as const;
const NEAR_WEIGHT = [1.1, 1.0] as const;
/** First step of a ray towards a lamp, and how much longer each next one is. */
const STEP = 0.23;
const STRIDE = 1.16;
/** Cells per metre and size of the table in which corners share their shade. */
const SHARE = 20;
const SLOTS = 1 << 17;

/**
 * Shade for a room, baked into vertex colours. The real lamps cast no shadows, so walls, floor and rug also remember
 * how much of each lamp the furniture keeps from them. That is what puts a chair on the floor and a mantel on its wall.
 */
export class RoomBake {
  private readonly grid: OcclusionGrid;
  private readonly tags = new Float64Array(SLOTS);
  private readonly shades = new Float32Array(SLOTS);
  private readonly lit = new Float32Array(SLOTS);

  /** `share` is how many cells per metre small things use to share their shade; fewer is quicker. */
  constructor(min: Vec3, max: Vec3, private readonly share = SHARE) {
    // Walls lie on cell centres, a metre being ten cells, so that a flat wall never shades itself in bands.
    this.grid = new OcclusionGrid([min[0] - 0.4, min[1] - 0.4, min[2] - 0.4], [max[0] + 0.4, max[1] + 0.4, max[2] + 0.4], 0.1);
  }

  add(buffer: MeshBuffer): void {
    this.grid.add(buffer, 4);
  }

  /** Share of open air just above a point, 0..1, for things drawn as instances. */
  above(x: number, y: number, z: number): number {
    const { grid } = this;
    let sum = 0;
    for (const d of [0.16, 0.34]) {
      sum += grid.sample(x, y + d, z) + grid.sample(x + d, y + 0.08, z) + grid.sample(x - d, y + 0.08, z) + grid.sample(x, y + 0.08, z + d) + grid.sample(x, y + 0.08, z - d);
    }
    return 1 / (1 + sum * 0.2);
  }

  /**
   * There are far more corners than the air around them has detail, so those within a few centimetres that face the
   * same way share their shade. `small` things take fewer steps.
   */
  shade(buffer: MeshBuffer, lamps: readonly LampDesc[] = [], small = false): void {
    const { tags, shades, lit } = this;
    const { pos, nor, col, vertices } = buffer, share = small ? this.share : SHARE;
    for (let i = 0; i < vertices; i++) {
      const o = i * 3;
      const x = pos[o], y = pos[o + 1], z = pos[o + 2], nx = nor[o], ny = nor[o + 1], nz = nor[o + 2];
      const a = Math.round(x * share) + 512, c = Math.round(y * share) + 64, e = Math.round(z * share) + 512;
      const facing = (Math.round(nx * 2) + 2) * 25 + (Math.round(ny * 2) + 2) * 5 + Math.round(nz * 2) + (small ? 130 : 2);
      const tag = ((a * 1024 + e) * 256 + c) * 256 + facing + 1;
      const slot = (Math.imul(a, 73856093) ^ Math.imul(c, 19349663) ^ Math.imul(e, 83492791) ^ Math.imul(facing, 2654435)) & (SLOTS - 1);
      if (tags[slot] !== tag) {
        tags[slot] = tag;
        shades[slot] = this.open(x, y, z, nx, ny, nz, small);
        lit[slot] = lamps.length ? this.kept(x, y, z, nx, ny, nz, lamps) : 1;
      }
      const open = shades[slot], kept = lit[slot];
      for (let k = 0; k < 3; k++) col[o + k] *= (open + (1 - open) * CLOSED[k]) * (kept + (1 - kept) * CLOSED[k]);
    }
  }

  /** How open the air in front of a surface is, 0..1. */
  private open(x: number, y: number, z: number, nx: number, ny: number, nz: number, small: boolean): number {
    const { grid } = this;
    const reach = small ? NEAR_REACH : REACH, weight = small ? NEAR_WEIGHT : WEIGHT;
    let tx = -nx * ny, ty = 1 - ny * ny, tz = -nz * ny, l = Math.sqrt(tx * tx + ty * ty + tz * tz);
    if (l < 0.05) { tx = 1; ty = 0; tz = 0; l = 1; }
    tx /= l; ty /= l; tz /= l;
    const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
    let sum = 0;
    for (let ring = 0; ring < reach.length; ring++) {
      const d = reach[ring]!, a = d * 0.72;
      sum += weight[ring]! * (
        grid.sample(x + nx * d, y + ny * d, z + nz * d) * 1.2 +
        grid.sample(x + (nx + tx) * a, y + (ny + ty) * a, z + (nz + tz) * a) +
        grid.sample(x + (nx - tx) * a, y + (ny - ty) * a, z + (nz - tz) * a) +
        grid.sample(x + (nx + sx) * a, y + (ny + sy) * a, z + (nz + sz) * a) +
        grid.sample(x + (nx - sx) * a, y + (ny - sy) * a, z + (nz - sz) * a)
      );
    }
    return 1 / (1 + sum * 0.4);
  }

  /** How much of the lamplight a surface would get still arrives past the furniture. */
  private kept(x: number, y: number, z: number, nx: number, ny: number, nz: number, lamps: readonly LampDesc[]): number {
    const { grid } = this;
    let all = 0.35, through = 0.35;
    for (const { position, intensity, range } of lamps) {
      const dx = position[0] - x, dy = position[1] - y, dz = position[2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= range) continue;
      const facing = (dx * nx + dy * ny + dz * nz) / d;
      if (facing <= 0) continue;
      const light = (intensity * facing) / Math.max(0.2, d * d);
      let clear = 1;
      for (let s = 0.26, step = STEP; s < d - 0.35 && clear > 0.04; s += step, step *= STRIDE) {
        const k = s / d;
        clear *= 1 - Math.min(0.9, 2.5 * step) * grid.sample(x + dx * k + nx * 0.08, y + dy * k + ny * 0.08, z + dz * k + nz * 0.08);
      }
      all += light;
      through += light * clear;
    }
    return through / all;
  }
}
