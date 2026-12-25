/** Small numeric helpers and seeded variation for world building. */

export const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Readable wrapper around a seeded generator. */
export class Dice {
  constructor(readonly next: () => number) {}
  range(lo: number, hi: number) {
    return lo + (hi - lo) * this.next();
  }
  /** Symmetric around zero. */
  spread(amount: number) {
    return (this.next() * 2 - 1) * amount;
  }
  int(lo: number, hi: number) {
    return Math.floor(this.range(lo, hi + 1));
  }
  chance(p: number) {
    return this.next() < p;
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length)]!;
  }
}

/** Generator for one part of a model: the same numbers for the same seed, whatever was rolled before. */
export function seeded(seed: number): Dice {
  let s = Math.imul(seed + 1, 0x9e3779b1);
  return new Dice(() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

/** Picks `count` of `total` things in even steps. A smaller count keeps things in places where they already were. */
export const kept = (i: number, count: number, total: number, shift = 0) =>
  count >= total || Math.floor(((i + 1) * count) / total + shift) > Math.floor((i * count) / total + shift);

function hash(x: number, y: number, z: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Value noise in 0..1. `seed` separates independent fields. */
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi, seed);
  const b = hash(xi + 1, yi, seed);
  const c = hash(xi, yi + 1, seed);
  const d = hash(xi + 1, yi + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Two octaves, 0..1. Enough for snow and ground shapes. */
export const fbm2 = (x: number, y: number, seed = 0) => noise2(x, y, seed) * 0.68 + noise2(x * 2.3 + 7.1, y * 2.3 - 3.7, seed + 1) * 0.32;

/** Evenly spaced values including both ends, with cells no longer than `step`. */
export function steps(from: number, to: number, step: number): number[] {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
}
