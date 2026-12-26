import type { Vec3 } from '../../contracts';
import { linearRgb, type Builder, type MatKey } from './builder';

/** Only broad surfaces show the shine. Windows and bulbs glow by themselves. */
const WASHED: readonly MatKey[] = ['plaster', 'stone', 'timber', 'snow', 'paint', 'roofTile', 'planks', 'brick', 'cloth'];

/** Numbers in a batch of 32 vertices. */
const BATCH = 32 * 3;

/**
 * Soft shine of small bulbs on what they hang on. The renderer has only a few real lights, and those belong to the
 * lanterns in the street, so the walls next to a string get the tint of its colours in their vertices.
 */
export class Wash {
  /** Two ends and a linear colour each. */
  private readonly segments: number[] = [];
  private readonly from = new Map<MatKey, number>();

  /**
   * The shine reaches `reach` metres. Everything drawn into `b` from now on is what the strings shine on, or with
   * `whole` all that is there already as well.
   */
  constructor(private readonly b: Builder, private readonly reach = 1.7, whole = false, private readonly keys = WASHED) {
    for (const key of keys) this.from.set(key, whole ? 0 : b.buffers.get(key)?.vertices ?? 0);
  }

  /** A string between two world points in the average of `colors`. */
  add(p: Vec3, q: Vec3, colors: readonly string[], strength: number): void {
    const rgb = [0, 0, 0];
    for (const color of colors) linearRgb(color).forEach((v, i) => { rgb[i] += v; });
    const k = strength / Math.max(...rgb);
    this.segments.push(...p, q[0] - p[0], q[1] - p[1], q[2] - p[2], rgb[0] * k, rgb[1] * k, rgb[2] * k);
  }

  /** Indices of the strings that come within reach of the box around the vertices i..end. */
  private near(pos: ArrayLike<number>, i: number, end: number, out: number[]): number {
    const { segments, reach } = this;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (; i < end; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    let n = 0;
    for (let s = 0; s < segments.length; s += 9) {
      const px = segments[s], py = segments[s + 1], pz = segments[s + 2], qx = px + segments[s + 3], qy = py + segments[s + 4], qz = pz + segments[s + 5];
      if (Math.min(py, qy) - reach > y1 || Math.max(py, qy) + reach < y0 || Math.min(px, qx) - reach > x1 || Math.max(px, qx) + reach < x0 || Math.min(pz, qz) - reach > z1 || Math.max(pz, qz) + reach < z0) continue;
      out[n++] = s;
    }
    return n;
  }

  /** The shine on level ground at one place, for what is not drawn into the builder. */
  on(x: number, y: number, z: number): readonly [number, number, number] {
    const { segments, reach } = this, out: [number, number, number] = [0, 0, 0];
    for (let s = 0; s < segments.length; s += 9) {
      const dx = segments[s] + segments[s + 3] / 2 - x, dy = segments[s + 1] + segments[s + 4] / 2 - y, dz = segments[s + 2] + segments[s + 5] / 2 - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > reach * reach) continue;
      const near = 1 - d2 / (reach * reach), w = near * near * Math.max(0, 0.45 + (0.55 * dy) / Math.sqrt(d2 + 0.02));
      for (const c of [0, 1, 2] as const) out[c] = Math.max(out[c], w * segments[s + 6 + c]);
    }
    return out;
  }

  apply(): void {
    const { segments, b } = this, far = this.reach ** 2;
    if (!segments.length) return;
    const close: number[] = [];
    for (const key of this.keys) {
      const buffer = b.buffers.get(key);
      if (!buffer) continue;
      const { pos, nor, col, vertices } = buffer;
      // Vertices that were drawn one after the other lie close together, so a batch shares its few strings.
      let count = 0, until = -1;
      for (let i = this.from.get(key)! * 3; i < vertices * 3; i += 3) {
        if (i >= until) {
          until = Math.min(vertices * 3, i + BATCH);
          count = this.near(pos, i, until, close);
        }
        if (!count) {
          i = until - 3;
          continue;
        }
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        let r = 0, g = 0, l = 0;
        for (let k = 0; k < count; k++) {
          const s = close[k], px = x - segments[s], py = y - segments[s + 1], pz = z - segments[s + 2];
          const ax = segments[s + 3], ay = segments[s + 4], az = segments[s + 5];
          const t = Math.min(1, Math.max(0, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az || 1)));
          const dx = ax * t - px, dy = ay * t - py, dz = az * t - pz, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > far) continue;
          const near = 1 - d2 / far;
          // Faces turned away from the string stay dark, those that it only grazes catch a little.
          const facing = (nor[i] * dx + nor[i + 1] * dy + nor[i + 2] * dz) / Math.sqrt(d2 + 0.02);
          const w = near * near * Math.max(0, 0.45 + 0.55 * facing);
          r = Math.max(r, w * segments[s + 6]);
          g = Math.max(g, w * segments[s + 7]);
          l = Math.max(l, w * segments[s + 8]);
        }
        col[i] *= 1 + r;
        col[i + 1] *= 1 + g;
        col[i + 2] *= 1 + l;
      }
    }
  }
}
