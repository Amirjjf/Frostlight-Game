import type { MeshBuffer } from './builder';

/**
 * Soft ambient occlusion from a coarse voxel grid. Ray casting every vertex takes several seconds;
 * sampling a filled grid in a handful of directions costs a few milliseconds per building and is
 * smooth enough for eaves, corners, alleys and wall bases. Screen-space AO adds the fine contact.
 */
export class OcclusionGrid {
  private readonly nx: number;
  private readonly ny: number;
  private readonly nz: number;
  private readonly fill: Float32Array;
  private readonly perCell: number;

  constructor(
    private readonly min: readonly [number, number, number],
    max: readonly [number, number, number],
    private readonly cell = 0.45,
  ) {
    this.perCell = 1 / cell;
    this.nx = Math.ceil((max[0] - min[0]) / cell) + 1;
    this.ny = Math.ceil((max[1] - min[1]) / cell) + 1;
    this.nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    this.fill = new Float32Array(this.nx * this.ny * this.nz);
  }

  /**
   * Marks the cells that triangles pass through, weighted by area so that thin parts count little.
   * With `every` above 1 it is quicker: of the triangles that fit in a cell only each such one counts, for its
   * neighbours as well, and large ones are sampled once per cell.
   */
  add(buffer: MeshBuffer, every = 1): void {
    const { pos, idx, indices } = buffer;
    const { cell, perCell, nx, ny, nz, fill, min } = this;
    const full = cell * cell * 0.8, gap = cell * (every > 1 ? 1 : 0.7), small = gap * gap;
    for (let t = 0; t < indices; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
      const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az;
      const vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
      const longest = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz);
      const n = longest <= small ? 1 : Math.min(24, Math.ceil(Math.sqrt(longest) / gap));
      if (n === 1 && t % (3 * every)) continue;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
      const share = (area * (n === 1 ? every : 1)) / ((n * (n + 1)) / 2) / full;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n - i; j++) {
          const s = (i + 0.33) / n, w = (j + 0.33) / n;
          const x = Math.round((ax + ux * s + vx * w - min[0]) * perCell);
          const y = Math.round((ay + uy * s + vy * w - min[1]) * perCell);
          const z = Math.round((az + uz * s + vz * w - min[2]) * perCell);
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
          const k = (z * ny + y) * nx + x;
          if (fill[k] < 1) fill[k] = Math.min(1, fill[k] + share);
        }
      }
    }
  }

  /** How full the cells around a point are, 0..1. */
  sample(px: number, py: number, pz: number): number {
    const { perCell, nx, ny, nz, fill, min } = this;
    const x = (px - min[0]) * perCell, y = (py - min[1]) * perCell, z = (pz - min[2]) * perCell;
    if (!(x >= 0 && y >= 0 && z >= 0 && x < nx - 1 && y < ny - 1 && z < nz - 1)) return 0;
    const i = x | 0, j = y | 0, k = z | 0;
    const fx = x - i, fy = y - j, fz = z - k;
    const o = (k * ny + j) * nx + i;
    const p = o + nx * ny;
    const c00 = fill[o] + (fill[o + 1] - fill[o]) * fx;
    const c10 = fill[o + nx] + (fill[o + nx + 1] - fill[o + nx]) * fx;
    const c01 = fill[p] + (fill[p + 1] - fill[p]) * fx;
    const c11 = fill[p + nx] + (fill[p + nx + 1] - fill[p + nx]) * fx;
    const c0 = c00 + (c10 - c00) * fy;
    return c0 + (c01 + (c11 - c01) * fy - c0) * fz;
  }

  /** Darkens vertex colours towards deep blue, never towards black. */
  apply(buffer: MeshBuffer, strength = 1): void {
    const { pos, nor, col, vertices } = buffer;
    for (let i = 0; i < vertices; i++) {
      const o = i * 3;
      const x = pos[o], y = pos[o + 1], z = pos[o + 2];
      const nx = nor[o], ny = nor[o + 1], nz = nor[o + 2];
      // Two tangents around the normal; one of them points up on walls, so eaves are found.
      let tx = -nx * ny, ty = 1 - ny * ny, tz = -nz * ny;
      let l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l < 0.05) { tx = 1; ty = 0; tz = 0; l = 1; }
      tx /= l; ty /= l; tz /= l;
      const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
      let sum = 0;
      for (let ring = 0; ring < 2; ring++) {
        const d = ring ? 1.5 : 0.75;
        const w = ring ? 0.55 : 1;
        const a = d * 0.72;
        sum += w * (
          this.sample(x + nx * d, y + ny * d, z + nz * d) * 1.2 +
          this.sample(x + (nx + tx) * a, y + (ny + ty) * a, z + (nz + tz) * a) +
          this.sample(x + (nx - tx) * a, y + (ny - ty) * a, z + (nz - tz) * a) +
          this.sample(x + (nx + sx) * a, y + (ny + sy) * a, z + (nz + sz) * a) +
          this.sample(x + (nx - sx) * a, y + (ny - sy) * a, z + (nz - sz) * a)
        );
      }
      const open = 1 / (1 + sum * 0.62 * strength);
      const closed = 1 - open;
      col[o] *= open + closed * 0.16;
      col[o + 1] *= open + closed * 0.2;
      col[o + 2] *= open + closed * 0.34;
    }
  }
}
