import type { Vec3 } from '../../contracts';
import type { Builder } from './builder';

/** Signed distance to a form, negative inside. */
export type Field = (x: number, y: number, z: number) => number;

/** Ellipsoid, good enough as a distance near its surface. */
export const egg = (cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx): Field => (x, y, z) => {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  return (Math.sqrt(px * px + py * py + pz * pz) - 1) * Math.min(rx, ry, rz);
};

/** Rod with round ends between two points, for ears, arms and legs. */
export const rod = (a: Vec3, c: Vec3, r: number): Field => {
  const [dx, dy, dz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], l = dx * dx + dy * dy + dz * dz;
  return (x, y, z) => {
    const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / l));
    const px = x - a[0] - dx * t, py = y - a[1] - dy * t, pz = z - a[2] - dz * t;
    return Math.sqrt(px * px + py * py + pz * pz) - r;
  };
};

/** Joins forms with a soft fillet of width `k`, the way packed snow does. */
export const melt = (k: number, ...parts: readonly Field[]): Field => (x, y, z) => {
  let d = parts[0](x, y, z);
  for (let i = 1; i < parts.length; i++) {
    const e = parts[i](x, y, z), h = Math.max(k - Math.abs(d - e), 0) / k;
    d = Math.min(d, e) - h * h * k * 0.25;
  }
  return d;
};

/** Smooth mesh around a field: one vertex per cell the surface passes through, joined across cell edges. */
export function blob(b: Builder, field: Field, min: Vec3, max: Vec3, cell: number): void {
  const n = [0, 1, 2].map((k) => Math.ceil((max[k] - min[k]) / cell) + 1) as [number, number, number];
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const values = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) {
    for (let j = 0; j < n[1]; j++) {
      for (let i = 0; i < n[0];) {
        const d = field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
        // A distance says how far the surface is at least, so the points before it only need its sign.
        for (let skip = Math.max(1, Math.floor(Math.abs(d) / cell)); skip > 0 && i < n[0]; skip--) values[at(i++, j, k)] = d;
      }
    }
  }
  const ids = new Int32Array(values.length).fill(-1);
  for (let k = 0; k < n[2] - 1; k++) {
    for (let j = 0; j < n[1] - 1; j++) {
      for (let i = 0; i < n[0] - 1; i++) {
        // Most cells lie wholly inside or outside.
        const o = at(i, j, k), up = o + n[0], back = o + n[0] * n[1], both = back + n[0], inside = values[o] < 0;
        if (values[o + 1] < 0 === inside && values[up] < 0 === inside && values[up + 1] < 0 === inside && values[back] < 0 === inside
          && values[back + 1] < 0 === inside && values[both] < 0 === inside && values[both + 1] < 0 === inside) continue;
        // Mean of the crossings on the twelve edges of the cell.
        let count = 0, sx = 0, sy = 0, sz = 0;
        for (let axis = 0; axis < 3; axis++) {
          for (let u = 0; u < 2; u++) {
            for (let v = 0; v < 2; v++) {
              const o = axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0];
              const p = values[at(i + o[0], j + o[1], k + o[2])];
              const q = values[at(i + o[0] + (axis === 0 ? 1 : 0), j + o[1] + (axis === 1 ? 1 : 0), k + o[2] + (axis === 2 ? 1 : 0))];
              if (p < 0 === q < 0) continue;
              const t = p / (p - q);
              sx += o[0] + (axis === 0 ? t : 0);
              sy += o[1] + (axis === 1 ? t : 0);
              sz += o[2] + (axis === 2 ? t : 0);
              count++;
            }
          }
        }
        if (!count) continue;
        const x = min[0] + (i + sx / count) * cell, y = min[1] + (j + sy / count) * cell, z = min[2] + (k + sz / count) * cell;
        const e = cell * 0.5;
        ids[at(i, j, k)] = b.v(x, y, z, field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e), x + z * 0.5, y + z * 0.5);
      }
    }
  }
  // Every grid edge that crosses the surface joins the four cells around it.
  for (let k = 1; k < n[2] - 1; k++) {
    for (let j = 1; j < n[1] - 1; j++) {
      for (let i = 1; i < n[0] - 1; i++) {
        const here = values[at(i, j, k)] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const there = values[at(i + (axis === 0 ? 1 : 0), j + (axis === 1 ? 1 : 0), k + (axis === 2 ? 1 : 0))] < 0;
          if (here === there) continue;
          const cellAt = (u: number, v: number) => ids[axis === 0 ? at(i, j - u, k - v) : axis === 1 ? at(i - v, j, k - u) : at(i - u, j - v, k)];
          const [p, q, r, s] = [cellAt(0, 0), cellAt(1, 0), cellAt(1, 1), cellAt(0, 1)];
          if (here) b.quad(p, q, r, s);
          else b.quad(s, r, q, p);
        }
      }
    }
  }
}
