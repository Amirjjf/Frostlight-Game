import type { Vec3 } from '../../contracts';
import { rockingHorse } from '../interiors/horse';
import { blob, egg, melt, rod } from '../kit/blob';
import { linearRgb, MID, NEAR, template, type Builder } from '../kit/builder';
import { clamp, noise2, smoothstep } from '../kit/math';
import { ball, beam, box, curve, extrude, lathe, tube, type Point2 } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { thin } from '../kit/thin';
import { Wash } from '../kit/wash';
import { SPARK } from '../palette';
import type { Site } from '../site';
import { star } from './market';

/**
 * The carousel of Merry Market, nine and a half metres wide. The steps stand still. Floor, middle and roof turn as one
 * body with its own local coordinates, and the animals on their brass poles are instances that only change their height.
 */

const GOLD = '#d9a441', IVORY = '#f1e4c8', WINE = '#8c1f2b', RED = '#c22a35';
const PANELS = 16;
/** Radius of the turning floor, its height, and the height of the ceiling. */
export const DECK = { radius: 4.55, floor: 0.62, ceiling: 3.95 } as const;
const RIM = 4.72;

export type Mount = 'horse' | 'deer' | 'sleigh';
export interface Seat {
  kind: Mount;
  /** Angle on the deck and distance from its middle. */
  angle: number;
  radius: number;
  scale: number;
  /** Where in its rise and fall it starts, 0..1, and how far it goes. */
  phase: number;
  travel: number;
}

/** Ten in the outer circle, six smaller ones inside. The first horse is Pip's. */
export const SEATS: readonly Seat[] = [
  ...(['horse', 'deer', 'horse', 'sleigh', 'deer', 'horse', 'deer', 'horse', 'sleigh', 'deer'] as const).map((kind, i): Seat => ({
    kind, angle: (i / 10) * Math.PI * 2, radius: kind === 'sleigh' ? 3.62 : 3.72, scale: kind === 'horse' ? 1.42 : kind === 'deer' ? 1.3 : 0.98, phase: (i * 0.37) % 1, travel: kind === 'sleigh' ? 0 : 0.17,
  })),
  ...(['deer', 'horse', 'horse', 'deer', 'horse', 'horse'] as const).map((kind, i): Seat => ({ kind, angle: ((i + 0.35) / 6) * Math.PI * 2, radius: 2.25, scale: kind === 'horse' ? 1.12 : 1.02, phase: (i * 0.41 + 0.2) % 1, travel: 0.14 })),
];
/** Height of a saddle above the floor at scale one, and of the bench in the sleigh. */
export const SADDLE: Record<Mount, number> = { horse: 0.77, deer: 0.86, sleigh: 0.5 };

const ring = (r: number, y: number, n: number, from = 0, to = Math.PI * 2): Vec3[] => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [Math.sin(a) * r, y, Math.cos(a) * r]; });

/** Evenly spaced lamps on a path. They never go out: the carousel is what draws people to the market. */
function lamps(site: Site, path: readonly Vec3[], every: number, size: number, color: string | ((i: number) => string) = SPARK.white, gain = 1): void {
  let next = every * 0.5, n = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    for (; next < l; next += every, n++) {
      const t = next / l;
      site.spark(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, typeof color === 'string' ? color : color(n), size, { gain });
    }
    next -= l;
  }
}

/** Two round steps with painted scallops, gold edges and a collar of snow. */
export function carouselSteps(site: Site, radius: number): void {
  const { b } = site, r1 = radius, r2 = radius - 0.36;
  const wash = new Wash(b, 1.6);
  const round = { segments: 72, crease: 0.6 } as const;
  b.use('paint', WINE);
  lathe(b, [[r1 - 0.03, 0], [r1 - 0.03, 0.24]], round);
  lathe(b, [[r2 - 0.03, 0.28], [r2 - 0.03, 0.52]], round);
  b.use('planks', '#8a5a3c');
  lathe(b, [[r1 + 0.02, 0.25], [r1 + 0.02, 0.29], [r2 - 0.05, 0.29]], round);
  lathe(b, [[r2 + 0.02, 0.53], [r2 + 0.02, 0.57], [DECK.radius - 0.3, 0.57]], round);
  b.use('paint', GOLD);
  for (const [r, y] of [[r1 + 0.03, 0.245], [r2 + 0.03, 0.525]] as const) lathe(b, [[r - 0.02, y - 0.03], [r + 0.012, y - 0.02], [r + 0.012, y + 0.01], [r - 0.02, y + 0.02]], round);
  // Golden arches with a drop between them.
  for (const [r, y, n] of [[r1 - 0.02, 0.03, 48], [r2 - 0.02, 0.31, 44]] as const) for (let i = 0; i < n; i++) b.at({ ry: (i / n) * Math.PI * 2 }, () => {
    const w = (Math.PI * 2 * r) / n;
    b.only(NEAR | MID, () => tube(b, Array.from({ length: 7 }, (_, k): Vec3 => { const a = (k / 6) * Math.PI; return [-Math.cos(a) * w * 0.42, y + 0.16 - Math.sin(a) * 0.12, r]; }), 0.011, 4));
    b.only(NEAR, () => ball(b, w / 2, y + 0.07, r, 0.02, 6, 4));
  });
  for (const [r, y] of [[r1 + 0.05, 0.2], [r2 + 0.05, 0.48]] as const) {
    lamps(site, ring(r, y, 96), 0.2, 0.03, SPARK.white, 1.1);
    for (let i = 0; i < 24; i++) { const p = ring(r + 0.1, y, 24); wash.add(b.toWorld(...p[i]), b.toWorld(...p[i + 1]), [SPARK.white], 3.4); }
  }
  wash.apply();
  b.use('snow', '#eef3fb');
  lathe(b, [[r1 + 0.62, -0.02], [r1 + 0.4, 0.05], [r1 + 0.14, 0.1], [r1 - 0.05, 0.11]], { segments: 72, crease: 9, shape: (a, y) => 1 + (noise2(Math.sin(a) * 5 + 3, Math.cos(a) * 5, 41) - 0.5) * 0.09 * (y < 0.07 ? 1 : 0.3) });
}

/** Everything that turns, except the animals. Origin in the middle on the ground. */
export function carouselBody(site: Site): void {
  const { b } = site, { radius, floor, ceiling } = DECK, wash = new Wash(b, 2.4);
  const round = { segments: 64, crease: 0.6 } as const, eight = { segments: PANELS, facets: true } as const;

  // ---- the floor: boards in rings, a golden edge
  b.use('planks', '#4b2e1f');
  lathe(b, [[radius - 0.01, floor - 0.004], [1, floor - 0.004]], round);
  for (const [i, r] of [radius, 3.9, 3.2, 2.5, 1.9].entries()) {
    b.use('planks', ['#9a6a44', '#8a5d3d', '#a5734b', '#8f6040', '#9a6a44'][i], 1.05);
    const next = [3.9, 3.2, 2.5, 1.9, 1.0][i];
    lathe(b, [[r - 0.012, floor], [next, floor]], round);
  }
  b.use('paint', RED);
  lathe(b, [[radius, floor - 0.1], [radius, floor - 0.015], [radius - 0.012, floor]], round);
  b.use('paint', GOLD);
  lathe(b, [[radius + 0.012, floor - 0.035], [radius + 0.03, floor - 0.018], [radius + 0.012, floor]], round);

  // ---- the middle: a flared pillar with mirrors and painted fields
  const pillar: Point2[] = [[1.32, floor], [1.32, floor + 0.2], [1.18, floor + 0.28], [1.06, floor + 0.34], [1.0, 2.3], [1.12, 2.75], [1.42, 3.25], [1.95, 3.7], [2.1, ceiling]];
  b.use('paint', IVORY);
  lathe(b, pillar, eight);
  b.use('paint', RED);
  lathe(b, [[1.345, floor + 0.02], [1.345, floor + 0.17]], eight);
  b.use('paint', GOLD);
  for (const [r, y] of [[1.35, floor + 0.2], [1.09, floor + 0.36], [1.03, 2.3], [1.45, 3.25], [2.1, ceiling - 0.06]] as const) lathe(b, [[r - 0.03, y - 0.035], [r + 0.03, y - 0.02], [r + 0.03, y + 0.02], [r - 0.03, y + 0.035]], eight);
  for (let i = 0; i < PANELS; i++) b.at({ ry: ((i + 0.5) / PANELS) * Math.PI * 2 }, () => {
    const z = 1.02;
    b.use('paint', i % 2 ? '#2f7a63' : WINE);
    b.at({ z }, () => extrude(b, oval(0.125, 0.47, 1.58, 18), 0.02, 0.005));
    b.use('paint', i % 2 ? '#e8d3a0' : '#f2dfb0');
    if (i % 2) b.at({ z: z + 0.01, y: 1.58 }, () => b.at({ s: 0.085 }, () => extrude(b, star(1), 0.2, 0.05)));
    b.use('paint', GOLD);
    b.at({ z: z + 0.015 }, () => tube(b, oval(0.135, 0.49, 1.58, 18).map(([x, y]): Vec3 => [x, y, 0]), 0.018, 5, true));
    // Ribs over the flare.
    const rib = curve([[0, 2.3, 1.03], [0, 2.75, 1.14], [0, 3.25, 1.45], [0, 3.72, 2.0]], 4);
    b.at({ ry: Math.PI / PANELS }, () => { tube(b, rib, 0.026, 5); lamps(site, rib.map(([x, y, zz]): Vec3 => [x, y, zz + 0.05]), 0.14, 0.026); });
    if (i % 2 === 0) lamps(site, oval(0.16, 0.53, 1.58, 18).map(([x, y]): Vec3 => [x, y, z + 0.05]), 0.12, 0.021, SPARK.white, 0.85);
  });

  // ---- the ceiling and the rim: gold frames around little winter pictures, with a scalloped edge below and above
  b.use('paint', '#f3dcae');
  lathe(b, [2.05, 2.7, 3.35, 4.0, RIM - 0.04].map((r) => [r, ceiling + 0.02] as const), round);
  for (let i = 0; i < PANELS; i++) {
    const a = (i / PANELS) * Math.PI * 2;
    b.at({ ry: a }, () => {
      b.use('paint', GOLD);
      beam(b, [0, ceiling, 2.0], [0, ceiling, RIM - 0.06], 0.07, 0.06, { bevel: 0.012 });
      lamps(site, [[0, ceiling - 0.05, 2.1], [0, ceiling - 0.05, RIM - 0.1]], 0.27, 0.027);
    });
  }
  const wide = 2 * RIM * Math.tan(Math.PI / PANELS), depth = 0.07;
  for (let i = 0; i < PANELS; i++) b.at({ ry: ((i + 0.5) / PANELS) * Math.PI * 2 }, () => b.at({ z: RIM * 0.995, y: ceiling }, () => {
    const h = wide / 2, n = 12;
    const upper: Point2[] = Array.from({ length: n + 1 }, (_, k) => { const x = h - (wide * k) / n; return [x, 0.86 + 0.2 * Math.cos((x / h) * Math.PI * 0.5) ** 0.8] as const; });
    const lower: Point2[] = Array.from({ length: n + 1 }, (_, k) => { const x = -h + (wide * k) / n; return [x, 0.02 - 0.2 * Math.abs(Math.cos((x / h) * Math.PI)) ** 0.7 * (Math.abs(x) < h / 2 ? 1 : 0.65)] as const; });
    b.use('paint', i % 2 ? RED : '#1f6b4d');
    extrude(b, [...lower, ...upper], depth, 0.012);
    b.use('paint', GOLD);
    tube(b, upper.map(([x, y]): Vec3 => [x, y, depth / 2]), 0.045, 6);
    tube(b, lower.map(([x, y]): Vec3 => [x, y, depth / 2]), 0.028, 6);
    // Shell at the top of every field and a boss where two fields meet.
    b.at({ y: 1.05, z: depth / 2 }, () => { for (const k of [-2, -1, 0, 1, 2]) b.at({ rz: k * -0.42 }, () => ball(b, 0, 0.09, 0.02, 0.045, 8, 5, 1.7)); ball(b, 0, 0.02, 0.05, 0.05, 9, 6); });
    b.at({ x: h, y: 0.46, z: depth / 2, ry: Math.PI / PANELS }, () => { box(b, 0, 0, 0, 0.09, 0.92, 0.06, 0.02); ball(b, 0, 0.3, 0.05, 0.05, 8, 5); ball(b, 0, -0.3, 0.05, 0.05, 8, 5); });
    b.at({ y: 0.49, z: depth / 2 + 0.005 }, () => picture(b, i, h * 0.74, 0.3));
    const out = depth / 2 + 0.075;
    lamps(site, upper.map(([x, y]): Vec3 => [x, y + 0.02, out]), 0.118, 0.034, SPARK.white, 1.25);
    lamps(site, lower.map(([x, y]): Vec3 => [x, y, out]), 0.118, 0.031, SPARK.white, 1.15);
    lamps(site, oval(h * 0.82, 0.355, 0.49, 26).map(([x, y]): Vec3 => [x, y, out - 0.02]), 0.13, 0.02, SPARK.warm, 0.8);
    const [p, q] = [upper[n], upper[0]];
    wash.add(b.toWorld(p[0], 0.95, out + 0.14), b.toWorld(q[0], 0.95, out + 0.14), [SPARK.white], 3.2);
    wash.add(b.toWorld(p[0], -0.02, out + 0.14), b.toWorld(q[0], -0.02, out + 0.14), [SPARK.white], 2.8);
  }));

  // ---- the roof: sixteen sails in red and white under a thin cover of snow
  const foot = ceiling + 0.88, rise = (t: number) => foot + 2.55 * (t * 0.72 + 0.28 * t * t), at = (t: number) => (RIM - 0.02) * (1 - t) + 0.34 * t;
  const rows = 9;
  for (let i = 0; i < PANELS; i++) {
    const a0 = (i / PANELS) * Math.PI * 2, a1 = ((i + 1) / PANELS) * Math.PI * 2, n = 4;
    b.use('paint', i % 2 ? '#e9e4dc' : RED, i % 2 ? 0.95 : 1.05);
    const grid = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, k) => {
      const t = j / rows, a = a0 + ((a1 - a0) * k) / n;
      // The cloth sinks a little between its ribs.
      const sink = 0.13 * Math.sin((k / n) * Math.PI) * Math.sin(Math.min(1, t * 1.2) * Math.PI * 0.8) * (1 - t);
      const r = at(t), s = Math.sin(a), c = Math.cos(a);
      return b.v(s * r, rise(t) - sink, c * r, s * 0.5, 0.86, c * 0.5, k, t);
    }));
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) b.quad(grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]);
    b.at({ ry: a0 }, () => {
      const seam = Array.from({ length: 7 }, (_, j): Vec3 => [0, rise(j / 6) + 0.012, at(j / 6)]);
      b.use('paint', GOLD);
      tube(b, seam, 0.028, 5);
      lamps(site, seam.map(([x, y, z]): Vec3 => [x, y + 0.05, z]), 0.24, 0.028);
    });
    if (i % 2 === 0) continue;
    // Snow has stayed on the white sails, thick at their foot.
    b.at({ ry: (a0 + a1) / 2 }, () => b.at({ y: rise(0.13) - 0.03, z: at(0.13), rx: 0.52 }, () => snowPad(b, 1.35 + 0.1 * Math.sin(i), 0.95, 0.1, { step: 0.16, seed: i * 3.7, over: 0.03, rough: 0.9 })));
  }
  // Crown, ball and star.
  b.use('paint', GOLD);
  const peak = rise(1);
  lathe(b, [[0.42, peak - 0.14], [0.5, peak - 0.08], [0.46, peak + 0.02], [0.3, peak + 0.08], [0.26, peak + 0.42], [0.36, peak + 0.5], [0.33, peak + 0.56], [0.1, peak + 0.82], [0.07, peak + 0.9], [0.13, peak + 0.98], [0.13, peak + 1.05], [0.05, peak + 1.13], [0.03, peak + 1.3], [0, peak + 1.32]], { segments: 20, crease: 0.7 });
  b.at({ y: peak + 1.5 }, () => { b.use('paint', '#ffd479', 1.2); extrude(b, star(0.24), 0.07, 0.03); });
  lamps(site, ring(0.52, peak - 0.04, 20), 0.16, 0.03);
  lamps(site, ring(0.39, peak + 0.52, 16), 0.13, 0.026);
  for (const r of [0.02, 0.12, 0.2]) lamps(site, ring(r, 0, 10).map(([x, , z]): Vec3 => [x, peak + 1.5 + z, 0.06]), 0.09, 0.03, SPARK.gold, 1.4);
  // Hundreds of lamps under the ceiling: it, the pillar and the floor shine back warmly.
  for (const [r, y, power] of [[3.5, 3.0, 17], [2.4, 3.0, 17], [1.9, 2.0, 11], [3.0, 1.7, 15], [4.1, 1.7, 14]] as const) for (let i = 0; i < 12; i++) { const p = ring(r, y, 12); wash.add(p[i], p[i + 1], [SPARK.white, SPARK.warm, SPARK.gold], power); }
  wash.apply();

  // ---- twisted brass from floor to ceiling
  for (const { angle, radius: r, kind, scale } of SEATS) b.at({ ry: angle }, () => {
    const places: [number, number][] = kind === 'sleigh' ? [[-0.95, r + 0.45], [0.95, r + 0.45]] : [[-0.02 * scale, r]];
    for (const [x, z] of places) b.at({ x, z }, () => {
      b.use('metal', '#e0b054', 2.4);
      lathe(b, [[0.034, floor], [0.034, ceiling]], { segments: 10 });
      const twist = (n: number, sides: number) => tube(b, Array.from({ length: n + 1 }, (_, i): Vec3 => { const a = (i / n) * Math.PI * 2 * 14; return [Math.sin(a) * 0.03, floor + ((ceiling - floor) * i) / n, Math.cos(a) * 0.03]; }), 0.016, sides);
      b.only(NEAR, () => twist(170, 4));
      b.only(MID, () => twist(84, 3));
      lathe(b, [[0.034, ceiling - 0.16], [0.085, ceiling - 0.1], [0.085, ceiling - 0.03]], { segments: 10 });
      lathe(b, [[0.08, floor], [0.08, floor + 0.03], [0.034, floor + 0.07]], { segments: 10 });
    });
  });
}

const oval = (w: number, h: number, y: number, n: number): Point2[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * w, y + Math.sin(a) * h] as const; });

/** Little winter landscapes: a night or an evening sky, hills, firs, a cottage or a church, a moon. No two next to each other are the same. */
function picture(b: Builder, i: number, w: number, h: number): void {
  const sky = ['#27507e', '#3f6f97', '#5a4d86', '#2d6a78'][i % 4];
  const clip = (x: number) => h * Math.sqrt(Math.max(0, 1 - (x / w) ** 2));
  b.use('paint', sky, 1.15);
  extrude(b, oval(w, h, 0, 26), 0.012, 0.002);
  const layer = (z: number, color: string, top: (x: number) => number) => {
    b.use('paint', color);
    const n = 14, xs = Array.from({ length: n + 1 }, (_, k) => -w * 0.985 + (2 * w * 0.985 * k) / n);
    b.at({ z }, () => { for (let k = 0; k < n; k++) { const [x0, x1] = [xs[k], xs[k + 1]], y = (x: number) => Math.min(clip(x), Math.max(-clip(x), top(x))); b.quad(b.v(x0, -clip(x0), 0, 0, 0, 1, x0, 0), b.v(x1, -clip(x1), 0, 0, 0, 1, x1, 0), b.v(x1, y(x1), 0, 0, 0, 1, x1, 1), b.v(x0, y(x0), 0, 0, 0, 1, x0, 1)); } });
  };
  layer(0.009, '#a9c0da', (x) => 0.02 + 0.09 * Math.sin(x * 7 + i * 1.9));
  layer(0.012, '#e9eff7', (x) => -0.1 + 0.05 * Math.sin(x * 9 + i * 2.7));
  b.use('paint', '#ffe9b0', 1.2);
  ball(b, (i % 2 ? 0.45 : -0.45) * w, h * 0.5, 0.01, 0.042, 10, 6, 1);
  const flat = (points: readonly Point2[], color: string, z: number) => { b.use('paint', color); b.at({ z }, () => { const v = points.map(([x, y]) => b.v(x, y, 0, 0, 0, 1, x, y)); for (let k = 1; k < v.length - 1; k++) b.tri(v[0], v[k], v[k + 1]); }); };
  for (const [x, s] of [[-0.62, 1], [-0.42, 0.75], [0.58, 0.9], [0.74, 0.65]] as const) for (let k = 0; k < 3; k++) {
    const q = 0.075 * s * (1 - k * 0.24), y = -0.09 + k * 0.055 * s + 0.02 * Math.sin(i + x * 5);
    flat([[x * w - q, y], [x * w + q, y], [x * w, y + 0.1 * s]], k % 2 ? '#2f7458' : '#25604a', 0.014 + k * 0.001);
  }
  const x = 0.06 * w * (i % 3 - 1), cottage = i % 3 !== 1;
  flat([[x - 0.09, -0.13], [x + 0.09, -0.13], [x + 0.09, 0.0], [x - 0.09, 0.0]], cottage ? '#a85a3c' : '#d8c49a', 0.018);
  flat(cottage ? [[x - 0.13, -0.01], [x + 0.13, -0.01], [x, 0.12]] : [[x - 0.05, 0.0], [x + 0.05, 0.0], [x, 0.22]], '#f7f9fd', 0.02);
  flat([[x - 0.03, -0.09], [x + 0.03, -0.09], [x + 0.03, -0.035], [x - 0.03, -0.035]], '#ffd36b', 0.022);
}

/** Reindeer carved from wood, a head taller than the horse, looking along +Z. */
function carvedDeer(b: Builder): void {
  const body = (m: Builder) => {
    m.use('paint');
    const legs = ([[0.08, 0.52, 0.2, 0.13, 0.33, 0.34, 0.13, 0.12, 0.27], [0.08, 0.52, -0.22, 0.12, 0.33, -0.21, 0.13, 0.1, -0.4]] as const).flatMap(([x, y, z, kx, ky, kz, fx, fy, fz]) => [-1, 1].flatMap((s) => [
      rod([s * x, y, z], [s * kx, ky, kz + (s > 0 ? 0.05 : 0)], 0.04), rod([s * kx, ky, kz + (s > 0 ? 0.05 : 0)], [s * fx, fy, fz + (s > 0 ? 0.04 : 0)], 0.025),
    ]));
    const trunk = melt(0.09, egg(0, 0.62, 0, 0.13, 0.15, 0.31), egg(0, 0.65, 0.19, 0.125, 0.155, 0.14), egg(0, 0.63, -0.22, 0.125, 0.14, 0.13), rod([0, 0.74, 0.24], [0, 1.02, 0.36], 0.072), egg(0, 0.7, -0.36, 0.04, 0.06, 0.05));
    const head = melt(0.05, egg(0, 1.09, 0.4, 0.075, 0.075, 0.09), rod([0, 1.08, 0.42], [0, 1.01, 0.55], 0.045));
    blob(m, melt(0.05, trunk, melt(0.03, ...legs), head), [-0.22, 0.04, -0.52], [0.22, 1.24, 0.66], 0.03);
    const buffer = m.buffers.get('paint')!, coat = linearRgb('#a9713f'), belly = linearRgb('#e8cfa4'), hoof = linearRgb('#3c281f');
    for (let i = 0; i < buffer.vertices; i++) {
      const y = buffer.pos[i * 3 + 1]!, z = buffer.pos[i * 3 + 2]!, low = smoothstep(0.17, 0.14, y);
      const pale = clamp(smoothstep(-0.2, -0.75, buffer.nor[i * 3 + 1]!) * smoothstep(0.35, 0.5, y) + smoothstep(0.3, 0.42, z) * smoothstep(0.98, 0.8, y) * smoothstep(0.55, 0.7, y) + smoothstep(-0.36, -0.4, z) * smoothstep(0.6, 0.66, y), 0, 1);
      for (const c of [0, 1, 2] as const) buffer.col[i * 3 + c] = (coat[c] + (belly[c] - coat[c]) * pale) * (1 - low) + hoof[c] * low;
    }
  };
  b.stamp(template(body));
  b.use('paint', '#c22a35', 1.2);
  ball(b, 0, 1.03, 0.605, 0.028, 10, 7);
  for (const s of [-1, 1]) {
    b.use('paint', '#17161c');
    ball(b, s * 0.062, 1.115, 0.46, 0.015, 9, 6);
    b.use('paint', '#a9713f');
    b.at({ x: s * 0.085, y: 1.13, z: 0.36, rz: s * -1.15 }, () => ball(b, 0, 0.05, 0, 0.03, 9, 6, 2.1));
    // Gilded antlers with three tines.
    b.use('paint', GOLD);
    const horn = curve([[s * 0.04, 1.15, 0.37], [s * 0.1, 1.27, 0.31], [s * 0.19, 1.4, 0.28], [s * 0.2, 1.54, 0.33], [s * 0.15, 1.63, 0.39]], 4);
    tube(b, horn, (t) => 0.02 - 0.009 * t, 7);
    for (const [k, dx, dy, dz] of [[4, 0.0, 0.09, 0.13], [8, 0.1, 0.08, 0.06], [12, 0.11, 0.09, -0.02]] as const) {
      const p = horn[k];
      tube(b, [p, [p[0] + s * dx * 0.6, p[1] + dy * 0.45, p[2] + dz * 0.7], [p[0] + s * dx, p[1] + dy, p[2] + dz]], (t) => 0.014 - 0.008 * t, 6);
    }
  }
  // Saddle cloth, saddle and a collar with bells.
  const cloth = (lift: number, half: number, color: string) => {
    b.use('paint', color);
    const arcs = 10;
    for (let i = 0; i < arcs; i++) {
      const id = (k: number, z: number) => { const a = (((i + k) / arcs) * 2 - 1) * 1.35; return b.v(Math.sin(a) * (0.138 + lift), 0.625 + Math.cos(a) * (0.158 + lift), z, Math.sin(a), Math.cos(a), 0, a, z); };
      b.quad(id(0, half - 0.02), id(1, half - 0.02), id(1, -half - 0.02), id(0, -half - 0.02));
    }
  };
  cloth(0.01, 0.15, GOLD);
  cloth(0.014, 0.135, '#1f7048');
  b.use('paint', '#7a4426');
  b.at({ y: 0.8, z: -0.02 }, () => { b.at({ rx: -0.06 }, () => ball(b, 0, 0, 0, 0.09, 14, 8, 0.32)); b.at({ z: -0.09, y: 0.02, rx: -0.5 }, () => ball(b, 0, 0, 0, 0.07, 12, 8, 0.5)); });
  b.use('paint', RED);
  b.at({ y: 0.87, z: 0.3, rx: 0.42 }, () => lathe(b, [[0.082, -0.03], [0.098, -0.015], [0.098, 0.015], [0.08, 0.03]], { segments: 18, crease: 0.9 }));
  b.use('paint', '#ffd479', 1.1);
  for (let i = 0; i < 7; i++) { const a = -1.3 + (i / 6) * 2.6; ball(b, Math.sin(a) * 0.104, 0.85 - Math.cos(a) * 0.045, 0.3 + Math.cos(a) * 0.1, 0.018, 8, 5); }
}

/** Sleigh for two on golden runners, looking along +Z. */
function carvedSleigh(b: Builder): void {
  const side = curve(([[-0.92, 0.4], [-0.3, 0.3], [0.4, 0.3], [0.82, 0.38], [1.06, 0.62], [1.14, 0.92], [1.02, 1.05], [0.9, 0.95], [0.86, 0.76], [0.5, 0.64], [0, 0.66], [-0.4, 0.86], [-0.7, 1.16], [-0.98, 1.3], [-1.14, 1.2], [-1.05, 0.82]] as const).map(([x, y]): Vec3 => [x, y, 0]), 3, true);
  b.at({ ry: -Math.PI / 2 }, () => {
    for (const s of [-1, 1]) {
      b.use('paint', RED);
      b.at({ z: s * 0.42 }, () => extrude(b, side.map(([x, y]) => [x, y] as const), 0.06, 0.02));
      b.use('paint', GOLD);
      tube(b, side.map(([x, y]): Vec3 => [x, y, s * 0.445]), 0.026, 6, true);
      tube(b, curve([[-1.2, 0.09, s * 0.36], [-0.6, 0.04, s * 0.36], [0.7, 0.04, s * 0.36], [1.24, 0.12, s * 0.36], [1.46, 0.4, s * 0.36], [1.34, 0.62, s * 0.36], [1.2, 0.5, s * 0.36]], 4), 0.034, 7);
      for (const x of [-0.7, 0, 0.62]) tube(b, [[x, 0.05, s * 0.36], [x + 0.03, 0.36, s * 0.4]], 0.022, 6);
      const scroll = Array.from({ length: 20 }, (_, i): Vec3 => { const a = i * 0.5, r = 0.14 * (1 - i / 24); return [-0.62 + Math.cos(a) * r, 0.7 + Math.sin(a) * r, s * 0.462]; });
      tube(b, scroll, 0.014, 5);
      tube(b, curve([[-0.46, 0.68, s * 0.462], [-0.1, 0.46, s * 0.462], [0.35, 0.52, s * 0.462], [0.84, 0.56, s * 0.462]], 4), 0.014, 5);
    }
    b.use('paint', WINE);
    box(b, -0.05, 0.38, 0, 1.75, 0.05, 0.82, 0.014);
    beam(b, [0.82, 0.4, 0], [1.02, 0.96, 0], 0.82, 0.05, { up: [1, 0, 0] });
    beam(b, [-0.98, 0.44, 0], [-1.05, 1.2, 0], 0.82, 0.06, { up: [1, 0, 0] });
    // Two green benches facing the way.
    b.use('paint', '#1f7048');
    for (const x of [-0.68, 0.22]) { box(b, x, 0.55, 0, 0.42, 0.1, 0.8, 0.04); if (x > 0) box(b, x - 0.24, 0.72, 0, 0.07, 0.36, 0.8, 0.03); }
    for (let i = 0; i < 3; i++) b.at({ x: -0.92, y: 0.86, z: (i - 1) * 0.26 }, () => ball(b, 0, 0, 0, 0.13, 12, 8, 1.4));
  });
}

/** What the lamps under the ceiling throw on the animals, stronger from above. */
function lit(b: Builder): Builder {
  for (const { col, nor, vertices } of b.buffers.values()) for (let i = 0; i < vertices; i++) {
    const k = 1.15 + 0.75 * (0.5 + 0.5 * nor[i * 3 + 1]!);
    col[i * 3] *= 1 + 3.3 * k;
    col[i * 3 + 1] *= 1 + 2.5 * k;
    col[i * 3 + 2] *= 1 + 1.5 * k;
  }
  return b;
}

/** The animals, finely carved and lighter for the distance. */
export function mounts(): Record<Mount, { near: Builder; far: Builder }> {
  const both = (draw: (b: Builder) => void, cell: number) => {
    const near = lit(template(draw));
    return { near, far: thin(near, cell) };
  };
  return { horse: both(rockingHorse, 0.05), deer: both(carvedDeer, 0.055), sleigh: both(carvedSleigh, 0.07) };
}
