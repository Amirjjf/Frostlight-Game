import type { Vec3 } from '../../contracts';
import { CLOSE } from '../kit/builder';
import { seeded } from '../kit/math';
import { box, tube } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { FIR, IRON, LIGHT, SPARK, STONE, type LightMix } from '../palette';
import type { Site } from '../site';
import { bow, wreath } from './greenery';
import { starOfLight } from './lightFigures';

/** Thick arches of fir, full of light, over the ways of the city. */

/** Line that rises from one point to the other like the bow of a bridge. */
export const bowed = (from: Vec3, to: Vec3, rise: number, n = 16): Vec3[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + rise * (1 - (2 * t - 1) ** 2) ** 0.8, from[2] + (to[2] - from[2]) * t];
  });

/** Bolster of fir twigs along a path, `radius` metres thick, with lights all through it and larger ones like baubles. */
export function firBolster(site: Site, path: readonly Vec3[], radius: number, mix: LightMix = LIGHT.classic): void {
  const { b } = site, dice = seeded(Math.round(path[0][0] * 31 + path[0][2] * 17)), size = radius / 0.105, pitch = 0.155 * size;
  b.use('pine', FIR.deep, 0.7);
  tube(b, path, radius * 0.56, 7);
  let toTwig = pitch * 0.4, toSpark = 0, turn = 0, n = 0;
  const every = 1 / (330 * radius * Math.min(1, site.detail + 0.1));
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d);
    const place = { ry: Math.atan2(d[0], d[2]), rx: -Math.asin(d[1] / l) }, at = (t: number) => ({ x: p[0] + d[0] * t, y: p[1] + d[1] * t, z: p[2] + d[2] * t });
    for (; toTwig < l; toTwig += pitch, turn += 1.1) {
      b.at({ ...at(toTwig / l), ...place }, () => {
        // One lies on top with its snow, two hang at the sides below it.
        for (const [a, out] of [[0, 0.42], [2.2, 0.5], [-2.2, 0.5]] as const) site.twig({ x: Math.sin(a) * radius * out, y: Math.cos(a) * radius * out, rz: -a + dice.spread(0.4), ry: dice.chance(0.5) ? Math.PI : 0, s: size * dice.range(0.85, 1.1) });
      });
    }
    toTwig -= l;
    for (; toSpark < l; toSpark += every, n++) {
      b.at({ ...at(toSpark / l), ...place }, () => {
        const a = n * 2.4, r = radius * (0.8 + 0.42 * dice.next()), large = n % 23 === 11;
        site.spark(Math.sin(a) * r, Math.cos(a) * r, 0, large ? [SPARK.ruby, SPARK.gold, SPARK.ruby, SPARK.blue][(n / 23 | 0) % 4] : mix[n % mix.length], large ? 0.036 : 0.018, { awake: 0.62, gain: large ? 1.2 : 1 });
      });
    }
    toSpark -= l;
  }
}

/** Arch between two walls, on a thin iron bow. */
export function wallArch(site: Site, from: Vec3, to: Vec3, rise: number, radius: number, mix?: LightMix): void {
  const { b } = site, path = bowed(from, to, rise), under = bowed([from[0], from[1] - 0.5, from[2]], [to[0], to[1] - 0.5, to[2]], rise - 0.1), ry = Math.atan2(-(to[2] - from[2]), to[0] - from[0]);
  b.use('metal', IRON);
  tube(b, under, 0.022, 5);
  for (let i = 1; i < path.length - 1; i += 2) b.only(CLOSE, () => tube(b, [under[i], path[i]], 0.012, 4));
  firBolster(site, path, radius, mix);
  const top = path[path.length >> 1];
  for (const side of [0, Math.PI]) b.at({ x: top[0], y: top[1] - 0.1, z: top[2], ry: ry + side }, () => bow(b, 0, 0, radius * 1.15, radius * 1.7));
  b.at({ x: top[0], y: top[1] - 0.98, z: top[2], ry }, () => starOfLight(site, 0.42));
}

/** Gate over a way along Z: two stone piers with wreaths, and a deep arch of fir from one to the other. */
export function firGate(site: Site, width: number, height: number, rise: number): void {
  const { b } = site, r = 0.31;
  for (const side of [-1, 1]) {
    b.at({ x: (side * width) / 2 }, () => {
      const rows = Math.round(height / 0.42), h = height / rows;
      for (let i = 0; i < rows; i++) {
        const w = i === 0 ? 0.78 : 0.62;
        b.use('stone', i % 3 === 1 ? STONE.warm : STONE.grey, 0.92 + ((i * 5) % 7) * 0.035);
        box(b, 0, h * (i + 0.5), 0, w, h - 0.012, w, 0.035);
      }
      b.use('stone', STONE.light);
      box(b, 0, height + 0.05, 0, 0.8, 0.13, 0.8, 0.035);
      b.use('stone', STONE.light, 0.92);
      box(b, 0, height + 0.15, 0, 0.68, 0.1, 0.68, 0.03);
      b.at({ y: height + 0.19 }, () => snowPad(b, 0.74, 0.74, 0.1, { step: 0.2, seed: side + 4, over: 0.05 }));
      for (const face of [0, Math.PI]) b.at({ ry: face }, () => wreath(site, 0, height * 0.66, 0.32, 0.3, false));
      // A string of light winds round the pier.
      for (let i = 0, n = 190; i < n; i++) {
        const t = i / n, a = t * 9 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 0.335 / Math.max(Math.abs(c), Math.abs(s));
        site.spark(s * k, 0.5 + t * (height - 0.6), c * k, i % 7 === 3 ? SPARK.gold : SPARK.white, 0.02, { awake: 0.8 });
      }
    });
  }
  const foot = height + 0.42;
  firBolster(site, [[-width / 2 - 0.08, foot - 0.2, 0], ...bowed([-width / 2, foot, 0], [width / 2, foot, 0], rise, 20), [width / 2 + 0.08, foot - 0.2, 0]], r);
  for (const face of [0, Math.PI]) {
    b.at({ ry: face }, () => {
      for (const side of [-1, 1]) bow(b, (side * width) / 2, foot + 0.12, r + 0.08, 0.3);
      for (const side of [-1, 1]) bow(b, side * width * 0.27, foot + rise * 0.76, r + 0.05, 0.22);
    });
  }
  b.at({ y: foot + rise + 0.62 }, () => starOfLight(site, 0.62));
}
