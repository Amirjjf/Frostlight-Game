import type { Vec3 } from '../../contracts';
import type { Builder } from './builder';

/** Signed distance to a form, negative inside. */
export type Field = (x: number, y: number, z: number) => number;

/** Ellipsoid, good enough as a distance near its surface. */
export const egg = (cx: number, cy: number, cz: number, rx: number, ry = rx, rz = rx): Field => {
  const radius = Math.min(rx, ry, rz);
  return (x, y, z) => {
    const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
    return (Math.sqrt(px * px + py * py + pz * pz) - 1) * radius;
  };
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
  const nx = Math.ceil((max[0] - min[0]) / cell) + 1;
  const ny = Math.ceil((max[1] - min[1]) / cell) + 1;
  const nz = Math.ceil((max[2] - min[2]) / cell) + 1;
  const plane = nx * ny;
  const values = new Float32Array(plane * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx;) {
    const d = field(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    // A distance says how far the surface is at least, so the points before it only need its sign.
    for (let skip = Math.max(1, Math.floor(Math.abs(d) / cell)); skip > 0 && i < nx; skip--) values[k * plane + j * nx + i++] = d;
  }
  const strides = [1, nx, plane];
  const edges = strides.flatMap((stride, axis) => {
    const offsets = [0, 1].flatMap((u) => [0, 1].map((v) => axis === 0 ? [0, u, v] : axis === 1 ? [u, 0, v] : [u, v, 0]));
    return offsets.map(([x, y, z]) => ({ x, y, z, from: x + y * nx + z * plane, stride, axis }));
  });
  const corners = [1, nx, nx + 1, plane, plane + 1, plane + nx, plane + nx + 1];
  const ids = new Int32Array(values.length).fill(-1);
  for (let k = 0; k < nz - 1; k++) {
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const base = k * plane + j * nx + i, inside = values[base] < 0;
        let crossed = false;
        for (const corner of corners) {
          if ((values[base + corner] < 0) !== inside) { crossed = true; break; }
        }
        if (!crossed) continue;
        // Mean of the crossings on the twelve edges of the cell.
        let count = 0, sx = 0, sy = 0, sz = 0;
        for (const edge of edges) {
          const p = values[base + edge.from], q = values[base + edge.from + edge.stride];
          if ((p < 0) === (q < 0)) continue;
          const t = p / (p - q);
          sx += edge.x + (edge.axis === 0 ? t : 0);
          sy += edge.y + (edge.axis === 1 ? t : 0);
          sz += edge.z + (edge.axis === 2 ? t : 0);
          count++;
        }
        const x = min[0] + (i + sx / count) * cell, y = min[1] + (j + sy / count) * cell, z = min[2] + (k + sz / count) * cell;
        const e = cell * 0.5;
        ids[base] = b.v(x, y, z, field(x + e, y, z) - field(x - e, y, z), field(x, y + e, z) - field(x, y - e, z), field(x, y, z + e) - field(x, y, z - e), x + z * 0.5, y + z * 0.5);
      }
    }
  }
  // Every grid edge that crosses the surface joins the four cells around it.
  const sides = [[nx, plane], [plane, 1], [1, nx]];
  for (let k = 1; k < nz - 1; k++) {
    for (let j = 1; j < ny - 1; j++) {
      for (let i = 1; i < nx - 1; i++) {
        const base = k * plane + j * nx + i, here = values[base] < 0;
        for (let axis = 0; axis < 3; axis++) {
          const there = values[base + strides[axis]] < 0;
          if (here === there) continue;
          const [u, v] = sides[axis];
          const p = ids[base], q = ids[base - u], r = ids[base - u - v], s = ids[base - v];
          if (here) b.quad(p, q, r, s);
          else b.quad(s, r, q, p);
        }
      }
    }
  }
}
