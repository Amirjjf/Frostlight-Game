import type { Builder } from '../kit/builder';
import type { Dice } from '../kit/math';
import { beam, type Hole } from '../kit/shapes';
import { TIMBER } from '../palette';

export type TimberPattern = 'cross' | 'diagonal' | 'man' | 'grid' | 'lattice';

const PROUD = 0.035;

/** Hewn beam lying on a wall in the XY plane. */
export function stud(b: Builder, dice: Dice, x0: number, y0: number, x1: number, y1: number, width: number, color: string = TIMBER.dark, bend = 0, sunk = true): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const w = width * dice.range(0.9, 1.12);
  const z = PROUD - dice.range(0, 0.012);
  b.use('timber', color, dice.range(0.85, 1.2));
  beam(b, [x0, y0, z], [x1, y1, z + dice.spread(0.006)], 0.1, w, {
    bevel: 0.018,
    // Only horizontal plates show their ends, at the house corners.
    ends: y0 === y1 ? 'flat' : 'none',
    seg: bend ? 5 : Math.max(1, Math.round(length / 1.2)),
    bend: bend || dice.spread(0.012),
    // `up` lies in the wall so that the bow stays flat on it.
    up: Math.abs(x1 - x0) > Math.abs(y1 - y0) ? [0, 1, 0] : [1, 0, 0],
    grain: dice.range(0, 20),
    sunk,
  });
}

/** Timber framing of one storey: plates, posts beside openings, and a pattern in the free bays. */
export function timberStorey(b: Builder, dice: Dice, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[], pattern: TimberPattern, color: string): void {
  const w = 0.17;
  stud(b, dice, x0, y0 + 0.09, x1, y0 + 0.09, 0.2, color);
  stud(b, dice, x0, y1 - 0.07, x1, y1 - 0.07, 0.18, color);
  const posts = [x0 + w / 2, x1 - w / 2];
  for (const h of holes) posts.push(h.x0 - 0.16, h.x1 + 0.16);
  posts.sort((p, q) => p - q);
  const kept: number[] = [];
  for (const p of posts) {
    if (kept.length && p - kept[kept.length - 1] < 0.24) continue;
    if (p < x0 + 0.05 || p > x1 - 0.05) continue;
    kept.push(p);
  }
  const lo = y0 + 0.18, hi = y1 - 0.15;
  for (const p of kept) stud(b, dice, p, lo, p, hi, w, color);
  const between = (y: number, a: number, c: number) => stud(b, dice, a + w / 2, y, c - w / 2, y, 0.12, color);
  for (let i = 0; i < kept.length - 1; i++) {
    const a = kept[i], c = kept[i + 1];
    const mid = (a + c) / 2, span = c - a;
    const hole = holes.find((h) => mid > h.x0 && mid < h.x1);
    if (hole) {
      if (hole.y1 < hi - 0.25) between(hole.y1 + 0.16, a, c);
      const under = hole.y0 - 0.15;
      if (under - lo < 0.35) continue;
      between(under, a, c);
      const l = a + w * 0.6, r = c - w * 0.6;
      if (pattern === 'cross' || pattern === 'lattice') {
        stud(b, dice, l, lo, r, under - 0.05, 0.11, color, 0.05);
        stud(b, dice, r, lo, l, under - 0.05, 0.11, color, 0.05);
      } else if (pattern !== 'grid') stud(b, dice, mid, lo, mid, under - 0.05, 0.12, color);
      continue;
    }
    if (span < 0.55) continue;
    const l = a + w * 0.6, r = c - w * 0.6, h = hi - lo;
    const out = mid < (x0 + x1) / 2 ? -1 : 1;
    if (pattern === 'diagonal') {
      if (out < 0) stud(b, dice, l, lo, r, hi, 0.14, color, 0.06);
      else stud(b, dice, r, lo, l, hi, 0.14, color, -0.06);
    } else if (pattern === 'man') {
      // The "wild man": a post with raised arms and spread legs.
      stud(b, dice, mid, lo, mid, hi, 0.14, color);
      stud(b, dice, l, lo, mid - 0.05, lo + h * 0.55, 0.12, color, 0.05);
      stud(b, dice, r, lo, mid + 0.05, lo + h * 0.55, 0.12, color, -0.05);
      stud(b, dice, l, hi, mid - 0.05, lo + h * 0.62, 0.1, color);
      stud(b, dice, r, hi, mid + 0.05, lo + h * 0.62, 0.1, color);
    } else if (pattern === 'cross') {
      between(lo + h * 0.5, a, c);
      stud(b, dice, l, lo, r, lo + h * 0.46, 0.12, color);
      stud(b, dice, r, lo, l, lo + h * 0.46, 0.12, color);
    } else if (pattern === 'lattice') {
      between(lo + h * 0.5, a, c);
      for (const y of [lo, lo + h * 0.52]) {
        stud(b, dice, l, y + h * 0.23, mid, y + h * 0.44, 0.1, color);
        stud(b, dice, mid, y + h * 0.44, r, y + h * 0.23, 0.1, color);
        stud(b, dice, l, y + h * 0.23, mid, y + 0.03, 0.1, color);
        stud(b, dice, mid, y + 0.03, r, y + h * 0.23, 0.1, color);
      }
    } else {
      between(lo + h * 0.36, a, c);
      between(lo + h * 0.7, a, c);
    }
  }
}

/** Framing inside a gable: follows the slopes, with a collar beam, posts and braces. */
export function timberGable(b: Builder, dice: Dice, half: number, y0: number, top: (x: number) => number, hole: Hole | null, color: string): void {
  const rise = top(0) - y0;
  stud(b, dice, -half, y0 + 0.09, half, y0 + 0.09, 0.2, color);
  // Largest half width that still lies below the slope at a height.
  const reach = (y: number) => {
    let x = half;
    while (x > 0 && top(x) < y + 0.16) x -= 0.05;
    return x;
  };
  const collar = hole ? hole.y1 + 0.16 : y0 + rise * 0.5;
  if (reach(collar) > 0.3) stud(b, dice, -reach(collar), collar, reach(collar), collar, 0.16, color);
  const inner = hole ? hole.x1 + 0.16 : 0;
  for (const side of [-1, 1]) {
    if (hole || side > 0) stud(b, dice, side * inner, y0 + 0.18, side * inner, Math.min(collar, top(inner) - 0.1), 0.15, color);
    for (let x = inner + 0.95; x < half - 0.55; x += 0.95) stud(b, dice, side * x, y0 + 0.18, side * x, top(x) - 0.12, 0.13, color);
    const foot = Math.min(half - 0.3, inner + 1.7);
    if (foot - inner > 0.7) stud(b, dice, side * foot, y0 + 0.18, side * (inner + 0.08), Math.min(collar - 0.1, top(inner) - 0.3), 0.12, color, side * 0.08);
  }
  if (top(0) - collar > 0.6) stud(b, dice, 0, collar + 0.08, 0, top(0) - 0.15, 0.13, color);
}
