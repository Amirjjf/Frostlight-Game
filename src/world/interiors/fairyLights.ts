import type { Vec3 } from '../../contracts';
import { seeded } from '../kit/math';
import { hang, tube } from '../kit/shapes';
import { SPARK } from '../palette';
import { spike } from '../parts/fir';
import type { Room } from './room';

const merry = [SPARK.white, SPARK.ruby, SPARK.green, SPARK.warm, SPARK.blue, SPARK.white, SPARK.pink, SPARK.white];
const candle = [SPARK.white, SPARK.white, SPARK.ruby, SPARK.white, SPARK.white];

/** Short runs of lights at different depths from the heart of the tree to the skirts. */
export function treeLights(r: Room, bottom: number, top: number, outline: (f: number) => number): void {
  const dice = seeded(1702), colours = r.festive ? merry : candle;
  const count = r.festive ? 1860 : 710;
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count) ** 1.48;
    const a = i * 2.4 + dice.spread(0.33);
    const reach = outline(t) * dice.range(i % 5 ? 0.88 : 0.54, 1.06);
    const y = bottom + (top - bottom) * t + dice.spread(0.038);
    r.spark(Math.sin(a) * reach, y, Math.cos(a) * reach, dice.pick(colours), dice.range(0.009, 0.018));
  }
}

/** Scatter little lamps across both edges of a bough, following its sag. */
export function thread(r: Room, path: readonly Vec3[], size: number): void {
  const dice = seeded(Math.round(path[0][0] * 100)), colours = r.festive ? merry : candle;
  for (let i = 1; i < path.length; i++) {
    const [x, y, z] = path[i - 1], [u, v, w] = path[i];
    const count = Math.ceil(52 * Math.hypot(u - x, v - y, w - z));
    for (let k = 0; k < count; k++) {
      const t = (k + dice.next()) / count;
      const a = k * 2.4 + i * 1.2;
      r.spark(x + (u - x) * t, y + (v - y) * t + Math.sin(a) * size * 0.069,
        z + (w - z) * t + (0.062 + 0.035 * Math.cos(a)) * size, dice.pick(colours), dice.range(0.009, 0.016));
    }
  }
}

/** High swags share the room's pine mesh. Sprays silhouette against the ceiling. */
export function swags(r: Room, width: number, bays: number, sag: number): void {
  const b = r.b, dice = seeded(386 + bays);
  for (let k = 0; k < bays; k++) {
    const x = width * (k / bays - 0.5), n = Math.ceil(width / bays * 16);
    const path = hang([x, 0, 0], [x + width / bays, 0, 0], sag, n);
    b.use('pine', '#164430');
    tube(b, path, 0.076, 6);
    for (const [px, y] of path) {
      for (let j = 0; j < 10; j++) {
        const a = j * 0.628 + dice.spread(0.42);
        b.use('pine', dice.pick(['#307448', '#316744', '#19492f', '#428351']));
        b.at({ x: px, y: y - 0.045 * Math.sin(a), z: 0.045 * Math.cos(a), rx: a, ry: dice.range(0.61, 1.1) },
          () => spike(b, dice.range(0.075, 0.13), 0.024));
      }
    }
    thread(r, path, 1.12);
  }
}

/** Tapered icicles leave open blue night between the curtains. */
export function lightCurtain(r: Room, w: number, h: number): void {
  const dice = seeded(716);
  for (let i = -5; i <= 5; i++) {
    const x = i * (w - 0.22) / 10;
    const n = Math.round((0.3 + 0.023 * i * i + (i % 2 ? 0.16 : 0)) * (h - 0.22) / 0.072);
    for (let j = 0; j < n; j++) {
      const y = h - 0.09 - j * 0.072;
      const tint = r.festive && i % 2 ? SPARK.cool : SPARK.white;
      r.spark(x + dice.spread(0.006), y, -0.105, j === n - 1 && i % 2 ? SPARK.ruby : tint, j === n - 1 ? 0.016 : 0.01);
    }
  }
}
