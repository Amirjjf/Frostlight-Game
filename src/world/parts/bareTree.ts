import type { Vec3 } from '../../contracts';
import { CLOSE, FAR } from '../kit/builder';
import { seeded, type Dice } from '../kit/math';
import { curve, tube } from '../kit/shapes';
import { snowMound } from '../kit/snow';
import type { LightMix } from '../palette';
import type { Site } from '../site';

/**
 * Tree without leaves, wound with lights from its foot to the finest twig. `height` in metres. Without a `mix` snow lies on its
 * boughs instead, and `hooks` collects the places below them where something can hang.
 */
export function bareTree(site: Site, x: number, z: number, height: number, mix: LightMix | null, seed: number, hooks?: Vec3[]): void {
  const { b } = site;
  let lights = 0;
  const grow = (from: Vec3, heading: Vec3, length: number, radius: number, depth: number, dice: Dice) => {
    // Every branch bends towards the sky, the finest a little less than the thick ones.
    const lift = depth === 0 ? 0 : 0.34, bend = 0.16 * length;
    const l = Math.hypot(...heading), d: Vec3 = [heading[0] / l, heading[1] / l, heading[2] / l];
    const mid: Vec3 = [from[0] + d[0] * length * 0.5 + dice.spread(bend), from[1] + d[1] * length * 0.5, from[2] + d[2] * length * 0.5 + dice.spread(bend)];
    const end: Vec3 = [from[0] + d[0] * length, from[1] + (d[1] + lift * 0.5) * length, from[2] + d[2] * length];
    const path = curve([from, mid, end], depth < 2 ? 4 : 3), thin = radius * (depth === 0 ? 0.62 : 0.5);
    // Timber instead of bark: every chunk has it already, so the tree costs no draw call of its own.
    b.use('timber', '#5a4a44');
    b.only(depth < 3 ? CLOSE | FAR : CLOSE, () => tube(b, path, (t) => radius + (thin - radius) * t, depth === 0 ? 9 : depth < 3 ? 5 : 3));
    // Turns of the string lie close together on every branch, whatever its thickness.
    const step = depth === 0 ? 0.02 : depth === 1 ? 0.034 : depth === 2 ? 0.055 : 0.085;
    const start = dice.next() * step;
    if (!mix) {
      if (depth > 0 && depth < 4) {
        const up = radius * 0.55;
        b.use('snow');
        b.only(depth < 3 ? CLOSE | FAR : CLOSE, () => tube(b, path.map(([px, py, pz]): Vec3 => [px, py + up, pz]), (t) => (radius + (thin - radius) * t) * 0.86 * (1 - 0.5 * t) + 0.006, 5));
      }
      if (hooks && (depth === 2 || depth === 3)) hooks.push(b.toWorld(end[0], end[1] - thin, end[2]));
    } else for (let s = start; s < length; s += step, lights++) {
      const f = (s / length) * (path.length - 1), k = Math.min(path.length - 2, Math.floor(f)), t = f - k, p = path[k], q = path[k + 1];
      const r = radius + (thin - radius) * (s / length) + 0.012, a = lights * 0.9;
      site.spark(p[0] + (q[0] - p[0]) * t + Math.sin(a) * r, p[1] + (q[1] - p[1]) * t + (depth ? Math.cos(a) * r * 0.7 : 0), p[2] + (q[2] - p[2]) * t + Math.cos(a) * r, mix[lights % mix.length], 0.013 + height * 0.0011, { awake: 0.6 });
    }
    if (depth >= 4) return;
    const forks = depth === 0 ? 6 : 3, turn = dice.next() * 6;
    for (let i = 0; i < forks; i++) {
      const a = turn + (i / forks) * Math.PI * 2 + dice.spread(0.4), wide = i === 0 ? 0.18 : depth === 0 ? dice.range(0.75, 1.2) : dice.range(0.55, 1);
      // The first one leads on towards the sky. The others start below it at different heights, which rounds the crown.
      const at = i === 0 ? path[path.length - 1] : path[Math.max(1, path.length - 1 - (i % 3))];
      grow(at, [d[0] + Math.sin(a) * wide, d[1] * 0.75 + 0.3, d[2] + Math.cos(a) * wide], length * dice.range(0.62, 0.8) * (depth === 0 ? 0.82 : 1), thin * (i === 0 ? 0.95 : 0.78), depth + 1, dice);
    }
  };
  b.at({ x, z }, () => {
    grow([0, -0.05, 0], [0.03, 1, 0.02], height * 0.3, height * 0.034, 0, seeded(seed));
    snowMound(b, height * 0.17, height * 0.16, 0.2, seed);
  });
  site.assembly.shade(x, z, height * 0.12, 0.6);
}
