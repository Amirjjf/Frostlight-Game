import type { Vec3 } from '../../contracts';
import { NEAR, type Builder } from '../kit/builder';
import { type Dice, noise2 } from '../kit/math';
import { ball, curve, hang, tube } from '../kit/shapes';
import { FIR, PAINT, type BulbColor } from '../palette';
import type { Site } from '../site';

/** One needle tuft: a thin three-sided cone. */
export function sprig(b: Builder, p: Vec3, d: Vec3, length: number, radius: number): void {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const [x, y, z] = [d[0] / l, d[1] / l, d[2] / l];
  // Any vector that is not parallel gives a usable side direction.
  const ref: Vec3 = Math.abs(y) > 0.8 ? [1, 0, 0] : [0, 1, 0];
  let sx = ref[1] * z - ref[2] * y, sy = ref[2] * x - ref[0] * z, sz = ref[0] * y - ref[1] * x;
  const sl = Math.hypot(sx, sy, sz) || 1;
  sx /= sl; sy /= sl; sz /= sl;
  const ux = y * sz - z * sy, uy = z * sx - x * sz, uz = x * sy - y * sx;
  const base: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const nx = sx * c + ux * s, ny = sy * c + uy * s, nz = sz * c + uz * s;
    base.push(b.v(p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius, nx, ny, nz, 0, k * radius, 0.7));
  }
  const tip = b.v(p[0] + x * length, p[1] + y * length, p[2] + z * length, x, y, z, length, 0, 1.25);
  b.only(NEAR, () => {
    for (let k = 0; k < 3; k++) b.tri(base[k], base[(k + 1) % 3], tip);
  });
}

/** Red ribbon bow facing +Z. */
export function bow(b: Builder, x: number, y: number, z: number, size: number, color: string = PAINT.red): void {
  b.use('cloth', color);
  b.sized(size, 0.2, () => bowShape(b, x, y, z, size));
}

function bowShape(b: Builder, x: number, y: number, z: number, size: number): void {
  for (const side of [-1, 1]) {
    const loop: Vec3[] = [
      [x, y, z], [x + side * size * 0.55, y + size * 0.42, z + size * 0.12], [x + side * size * 0.95, y + size * 0.1, z + size * 0.1], [x + side * size * 0.5, y - size * 0.16, z + size * 0.06], [x, y, z],
    ];
    // Large bows are seen closely and get rounder loops.
    tube(b, size > 0.25 ? curve(loop, 3) : loop, (t) => size * (0.08 + 0.12 * Math.sin(t * Math.PI)), size > 0.25 ? 6 : 4);
    tube(b, [[x, y, z], [x + side * size * 0.3, y - size * 0.5, z + size * 0.06], [x + side * size * 0.45, y - size * 1.1, z]], (t) => size * (0.07 + 0.06 * t), 3);
  }
  ball(b, x, y, z + size * 0.08, size * 0.17, 5, 3);
}

/** Round fir wreath in the XY plane, facing +Z. */
export function wreath(site: Site, x: number, y: number, z: number, radius: number, withBulbs = true): void {
  const { b, dice } = site;
  const thick = radius * 0.24;
  const ring: Vec3[] = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2;
    return [x + Math.cos(a) * radius, y + Math.sin(a) * radius, z];
  });
  b.use('pine', FIR.mid);
  tube(b, ring, thick, 5, true);
  const tufts = Math.round(44 * Math.min(1, site.detail));
  for (let i = 0; i < tufts; i++) {
    const a = (i / tufts) * Math.PI * 2;
    const out = dice.range(-1, 1);
    const px = x + Math.cos(a) * (radius + out * thick * 0.5), py = y + Math.sin(a) * (radius + out * thick * 0.5);
    b.use('pine', dice.chance(0.4) ? FIR.light : FIR.mid);
    sprig(b, [px, py, z + thick * 0.4], [Math.cos(a) * out - Math.sin(a) * 0.8, Math.sin(a) * out + Math.cos(a) * 0.8, dice.range(0.2, 0.9)], radius * dice.range(0.36, 0.5), radius * 0.075);
  }
  b.use('paint', PAINT.red);
  for (let i = 0; i < 6; i++) {
    const a = 0.4 + (i / 6) * Math.PI * 2;
    ball(b, x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + thick * 0.95, radius * 0.085, 6, 4);
  }
  if (withBulbs) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      site.bulb(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + thick * 1.1, 'gold', radius * 0.06);
    }
  }
  bow(b, x, y - radius * 0.95, z + thick * 0.9, radius * 0.5);
}

/** Fir garland along a path, with tufts, warm bulbs and a dusting of snow. */
export function garland(site: Site, path: readonly Vec3[], options: { radius?: number; bulbs?: BulbColor | null; every?: number } = {}): void {
  const { b, dice } = site;
  const { radius = 0.065, bulbs = 'amber', every = 0.3 } = options;
  b.use('pine', FIR.mid, 0.85);
  tube(b, path, (t) => radius * (0.8 + 0.4 * noise2(t * 23, 1.7)), 5);
  let toBulb = every * 0.5;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i];
    const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    const tufts = Math.max(2, Math.round(l * 26 * Math.min(1, site.detail)));
    for (let k = 0; k < tufts; k++) {
      const t = (k + dice.next()) / tufts;
      const a = dice.range(0, Math.PI * 2);
      const at: Vec3 = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
      b.use('pine', dice.chance(0.4) ? FIR.light : FIR.mid);
      sprig(b, at, [d[0] / l * 0.7 + Math.cos(a) * 0.5, d[1] / l * 0.7 + Math.sin(a), d[2] / l * 0.7 + Math.abs(Math.cos(a)) * 0.9], radius * dice.range(1.7, 2.5), radius * 0.36);
    }
    if (!bulbs) continue;
    for (; toBulb < l; toBulb += every) {
      const t = toBulb / l;
      site.bulb(p[0] + d[0] * t, p[1] + d[1] * t - radius * 0.7, p[2] + d[2] * t + radius * 1.1, bulbs, 0.03);
    }
    toBulb -= l;
  }
}

/** Garland in even swags along a straight line, with a bow at each hanging point. */
export function swags(site: Site, x0: number, x1: number, y: number, z: number, count: number, drop = 0.28): void {
  const path: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const a = x0 + ((x1 - x0) * i) / count, c = x0 + ((x1 - x0) * (i + 1)) / count;
    const swag = hang([a, y, z], [c, y, z], drop, 6);
    path.push(...(i ? swag.slice(1) : swag));
  }
  garland(site, path);
  for (let i = 0; i <= count; i++) bow(site.b, x0 + ((x1 - x0) * i) / count, y, z + 0.09, 0.15);
}

/** Loose fir twigs with berries for window boxes and planters, filling a strip along X. */
export function planting(b: Builder, dice: Dice, width: number, y: number, z: number, height = 0.2): void {
  const count = Math.round(width * 15);
  for (let i = 0; i < count; i++) {
    const x = -width / 2 + (width * (i + dice.next())) / count;
    b.use('pine', dice.pick([FIR.mid, FIR.light, FIR.deep]));
    sprig(b, [x, y, z + dice.spread(0.04)], [dice.spread(0.6), 1, dice.range(-0.1, 0.8)], height * dice.range(0.7, 1.25), height * 0.17);
  }
  b.use('paint', PAINT.red);
  for (let i = 0; i < width * 5; i++) ball(b, dice.spread(width / 2 - 0.05), y + height * dice.range(0.3, 0.7), z + dice.range(0.05, 0.1), 0.02, 5, 3);
}
