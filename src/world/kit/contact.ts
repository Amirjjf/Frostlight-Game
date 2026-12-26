import type { MeshBuffer, ShadeBuffer } from './builder';

/** Light that still reaches a fully covered place, by channel: snow in shade turns blue and never black. */
const CLOSED = [0.36, 0.45, 0.66] as const;

/**
 * Where things stand on the ground. The occlusion grid has cells of almost half a metre, which is right for eaves
 * and alleys but blind to a table leg. This map looks at the lowest metre only, from above and in cells of a tenth
 * of a metre: a tight dark line around every foot, and a wide soft shade below seats, carts and boughs.
 */
export class ContactMap {
  private readonly nx: number;
  private readonly nz: number;
  private readonly lowest: Float64Array;
  private tight: Float32Array;
  private wide: Float32Array;

  constructor(
    private readonly min: readonly [number, number, number],
    max: readonly [number, number, number],
    private readonly cell = 0.1,
    /** Height of the ground where it is not level. */
    private readonly floor: ((x: number, z: number) => number) | null = null,
  ) {
    this.nx = Math.ceil((max[0] - min[0]) / cell) + 1;
    this.nz = Math.ceil((max[2] - min[2]) / cell) + 1;
    this.tight = new Float32Array(this.nx * this.nz);
    this.wide = new Float32Array(this.nx * this.nz);
    this.lowest = new Float64Array(this.nx * this.nz).fill(Infinity);
  }

  add(buffer: MeshBuffer): void {
    const { pos, idx, indices } = buffer;
    const { nx, nz, lowest, wide, cell, min: [minX, , minZ] } = this;
    const spacing = cell * 0.8;
    for (let t = 0; t < indices; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], az = pos[a + 2], base = this.floor ? this.floor(ax, az) : 0;
      const ay = pos[a + 1] - base, by = pos[b + 1] - base, cy = pos[c + 1] - base;
      if (Math.min(ay, by, cy) > 1) continue;
      const ux = pos[b] - ax, uy = by - ay, uz = pos[b + 2] - az;
      const vx = pos[c] - ax, vy = cy - ay, vz = pos[c + 2] - az;
      const wx = ux - vx, wy = uy - vy, wz = uz - vz;
      const longest = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz));
      const n = Math.min(40, Math.ceil(longest / spacing));
      for (let i = 0; i < n; i++) {
        const s = (i + 0.33) / n;
        const px = ax + ux * s, py = ay + uy * s, pz = az + uz * s;
        for (let j = 0; j < n - i; j++) {
          const w = (j + 0.33) / n;
          const y = py + vy * w;
          if (y > 1) continue;
          const x = Math.round((px + vx * w - minX) / cell), z = Math.round((pz + vz * w - minZ) / cell);
          if (x < 0 || z < 0 || x >= nx || z >= nz) continue;
          const k = z * nx + x;
          const cover = Math.min(1, 1.1 - y);
          if (y < lowest[k]) lowest[k] = y;
          if (cover > wide[k]) wide[k] = cover;
        }
      }
    }
  }

  /** Round shade of a thing that is drawn as an instance and so not part of any buffer. */
  disc(x: number, z: number, radius: number, strength: number): void {
    const { cell, nx, nz, min, wide } = this;
    const reach = Math.ceil(radius / cell), ci = Math.round((x - min[0]) / cell), cj = Math.round((z - min[2]) / cell);
    for (let j = Math.max(0, cj - reach); j <= Math.min(nz - 1, cj + reach); j++) {
      for (let i = Math.max(0, ci - reach); i <= Math.min(nx - 1, ci + reach); i++) {
        const d = Math.hypot(i - ci, j - cj) / reach;
        if (d < 1) wide[j * nx + i] = Math.max(wide[j * nx + i], strength * (1 - d * d * 0.5));
      }
    }
  }

  /** Call once, after everything was added. */
  soften(): void {
    // The strongest contact shade comes from the lowest sample in each cell.
    // Evaluate the falloff once, even when many triangles cross that cell.
    for (let i = 0; i < this.lowest.length; i++) {
      const y = this.lowest[i];
      if (y === Infinity) continue;
      this.tight[i] = y < 0.14 ? 1 : Math.exp((0.14 - y) / 0.09);
    }
    this.tight = this.blur(this.blur(this.tight, 1), 1);
    this.wide = this.blur(this.blur(this.wide, 3), 3);
  }

  private blur(from: Float32Array, radius: number): Float32Array {
    const { nx, nz } = this, across = new Float32Array(from.length), to = new Float32Array(from.length), size = radius * 2 + 1;
    for (let j = 0; j < nz; j++) {
      let sum = 0;
      for (let i = 0; i < nx + radius; i++) {
        if (i < nx) sum += from[j * nx + i];
        if (i >= size) sum -= from[j * nx + i - size];
        if (i >= radius) across[j * nx + i - radius] = sum / size;
      }
    }
    const sums = new Float64Array(nx);
    for (let j = 0; j < nz + radius; j++) {
      const enter = j * nx, leave = (j - size) * nx, out = (j - radius) * nx;
      if (j < nz) for (let i = 0; i < nx; i++) sums[i] += across[enter + i];
      if (j >= size) for (let i = 0; i < nx; i++) sums[i] -= across[leave + i];
      if (j >= radius) for (let i = 0; i < nx; i++) to[out + i] = sums[i] / size;
    }
    return to;
  }

  /** 0 in the open, 1 where nearly no sky is left. */
  at(x: number, z: number): number {
    const { cell, nx, nz, min, tight, wide } = this;
    const u = (x - min[0]) / cell, v = (z - min[2]) / cell, i = Math.floor(u), j = Math.floor(v);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return 0;
    const fu = u - i, fv = v - j, k = j * nx + i;
    const read = (m: Float32Array) => (m[k] * (1 - fu) + m[k + 1] * fu) * (1 - fv) + (m[k + nx] * (1 - fu) + m[k + nx + 1] * fu) * fv;
    return 1 - (1 - Math.min(1, read(tight) * 1.5) * 0.72) * (1 - Math.min(1, read(wide) * 1.25) * 0.62);
  }

  /** Darkens low snow around feet, and the feet themselves towards the snow they stand in. */
  apply(buffer: ShadeBuffer, snow: boolean, from = 0, to = buffer.vertices, mask?: Uint8Array, selected = 1): void {
    const { pos, nor, col } = buffer;
    for (let i = from; i < to; i++) {
      if (mask && mask[i] !== selected) continue;
      const o = i * 3, y = pos[o + 1] - (this.floor ? this.floor(pos[o], pos[o + 2]) : 0);
      if (y > 0.5) continue;
      let shade: number;
      if (snow) {
        if (nor[o + 1] < 0.2) continue;
        // A mound rises out of the shade.
        shade = this.at(pos[o], pos[o + 2]) * Math.min(1, 1.5 - y * 3);
      } else shade = 0.5 * Math.max(0, 1 - Math.max(0, y) / 0.32) ** 2;
      if (shade <= 0.004) continue;
      for (let c = 0; c < 3; c++) col[o + c] *= 1 - shade * (1 - CLOSED[c]);
    }
  }

  /** Multiplies a linear colour by the shade at a place. */
  tint(x: number, z: number, rgb: Float32Array, offset: number): void {
    const shade = this.at(x, z);
    for (let c = 0; c < 3; c++) rgb[offset + c] *= 1 - shade * (1 - CLOSED[c]);
  }
}
