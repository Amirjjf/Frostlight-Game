import type { MeshBuffer, ShadeBuffer } from './builder';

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
  /** Trilinear cells with at least one nonzero corner. */
  private readonly occupied: Uint8Array;

  constructor(
    private readonly min: readonly [number, number, number],
    max: readonly [number, number, number],
    private readonly cell = 0.45,
  ) {
    this.nx = Math.ceil((max[0] - min[0]) / cell) + 1;
    this.ny = Math.ceil((max[1] - min[1]) / cell) + 1;
    this.nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    this.fill = new Float32Array(this.nx * this.ny * this.nz);
    this.occupied = new Uint8Array(this.fill.length);
  }

  /**
   * Marks the cells that triangles pass through, weighted by area so that thin parts count little.
   * With `every` above 1 it is quicker: of the triangles that fit in a cell only each such one counts, for its
   * neighbours as well, and large ones are sampled once per cell.
   */
  add(buffer: MeshBuffer, every = 1): void {
    const { pos, idx, indices } = buffer;
    const { cell, nx, ny, nz, fill, occupied, min } = this;
    const [minX, minY, minZ] = min;
    const plane = nx * ny;
    const full = cell * cell * 0.8;
    const spacing = cell * (every > 1 ? 1 : 0.7);
    for (let t = 0; t < indices; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], ay = pos[a + 1], az = pos[a + 2];
      const ux = pos[b] - ax, uy = pos[b + 1] - ay, uz = pos[b + 2] - az;
      const vx = pos[c] - ax, vy = pos[c + 1] - ay, vz = pos[c + 2] - az;
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      const area = Math.sqrt(cx * cx + cy * cy + cz * cz) / 2;
      if (area === 0) continue;
      const longest = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz));
      const n = Math.min(24, Math.ceil(longest / spacing));
      if (n === 1 && t % (3 * every)) continue;
      const share = (area * (n === 1 ? every : 1)) / ((n * (n + 1)) / 2) / full;
      for (let i = 0; i < n; i++) {
        const s = (i + 0.33) / n;
        const px = ax + ux * s, py = ay + uy * s, pz = az + uz * s;
        for (let j = 0; j < n - i; j++) {
          const w = (j + 0.33) / n;
          const x = Math.round((px + vx * w - minX) / cell);
          const y = Math.round((py + vy * w - minY) / cell);
          const z = Math.round((pz + vz * w - minZ) / cell);
          if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) continue;
          const k = (z * ny + y) * nx + x;
          const previous = fill[k];
          if (previous >= 1) continue;
          if (previous === 0) {
            // A corner belongs to the eight cells around it. Padding into adjacent rows
            // at grid edges can only cause extra interpolation, never skip an occupied cell.
            occupied[k] = occupied[k - 1] = occupied[k - nx] = occupied[k - nx - 1] = 1;
            const below = k - plane;
            occupied[below] = occupied[below - 1] = occupied[below - nx] = occupied[below - nx - 1] = 1;
          }
          fill[k] = Math.min(1, previous + share);
        }
      }
    }
  }

  /** How full the cells around a point are, 0..1. */
  sample(px: number, py: number, pz: number): number {
    const { cell, min } = this;
    return this.read((px - min[0]) / cell, (py - min[1]) / cell, (pz - min[2]) / cell);
  }

  /** The same for a point counted in cells from the corner of the grid. */
  private read(x: number, y: number, z: number): number {
    const { nx, ny, nz, fill, occupied } = this;
    if (x < 0 || y < 0 || z < 0 || x >= nx - 1 || y >= ny - 1 || z >= nz - 1) return 0;
    const i = x | 0, j = y | 0, k = z | 0;
    const o = (k * ny + j) * nx + i;
    if (!occupied[o]) return 0;
    const fx = x - i, fy = y - j, fz = z - k;
    const p = o + nx * ny;
    const c00 = fill[o] + (fill[o + 1] - fill[o]) * fx;
    const c10 = fill[o + nx] + (fill[o + nx + 1] - fill[o + nx]) * fx;
    const c01 = fill[p] + (fill[p + 1] - fill[p]) * fx;
    const c11 = fill[p + nx] + (fill[p + nx + 1] - fill[p + nx]) * fx;
    const c0 = c00 + (c10 - c00) * fy;
    return c0 + (c01 + (c11 - c01) * fy - c0) * fz;
  }

  /** Darkens vertex colours towards deep blue, never towards black. */
  apply(buffer: ShadeBuffer, strength = 1, from = 0, to = buffer.vertices, mask?: Uint8Array, selected = 1): void {
    const { pos, nor, col } = buffer;
    const { cell, min } = this;
    const r0 = 0.75 / cell, r1 = 1.5 / cell;
    const a0 = (0.75 * 0.72) / cell, a1 = (1.5 * 0.72) / cell;
    for (let i = from; i < to; i++) {
      if (mask && mask[i] !== selected) continue;
      const o = i * 3;
      const x = (pos[o] - min[0]) / cell, y = (pos[o + 1] - min[1]) / cell, z = (pos[o + 2] - min[2]) / cell;
      const nx = nor[o], ny = nor[o + 1], nz = nor[o + 2];
      // Two tangents around the normal; one of them points up on walls, so eaves are found.
      let tx = -nx * ny, ty = 1 - ny * ny, tz = -nz * ny;
      let l = Math.sqrt(tx * tx + ty * ty + tz * tz);
      if (l < 0.05) { tx = 1; ty = 0; tz = 0; l = 1; }
      tx /= l; ty /= l; tz /= l;
      const sx = ny * tz - nz * ty, sy = nz * tx - nx * tz, sz = nx * ty - ny * tx;
      let sum = 0;
      for (let ring = 0; ring < 2; ring++) {
        const d = ring ? r1 : r0;
        const w = ring ? 0.55 : 1;
        const a = ring ? a1 : a0;
        sum += w * (
          this.read(x + nx * d, y + ny * d, z + nz * d) * 1.2 +
          this.read(x + (nx + tx) * a, y + (ny + ty) * a, z + (nz + tz) * a) +
          this.read(x + (nx - tx) * a, y + (ny - ty) * a, z + (nz - tz) * a) +
          this.read(x + (nx + sx) * a, y + (ny + sy) * a, z + (nz + sz) * a) +
          this.read(x + (nx - sx) * a, y + (ny - sy) * a, z + (nz - sz) * a)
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
