import type { Vec3 } from '../../contracts';
import { MID, NEAR, type Builder } from '../kit/builder';
import { arc, ball, beam, box, curve, extrude, hang, lathe, pad, tube, type Point2 } from '../kit/shapes';
import { SNOW, snowDome, snowMound, snowPad } from '../kit/snow';
import { BRASS, IRON, MOODS, PAINT, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, wreath } from './greenery';
import { lanternBody } from './openings';
import { lightString } from './houseLights';
import { gift } from './shop';
import { candyCane, SUGAR } from './sweets';

/** Christmas things that wait to be discovered in the Row and on the square. Origins on the ground, facing +Z. */

const smooth = (points: readonly Point2[], perSpan = 3): Point2[] => curve(points.map(([x, y]) => [x, y, 0] as const), perSpan, true).map(([x, y]) => [x, y] as const);

/** Wooden guard with a candy cane for a halberd, 1.6 m tall with its hat. `side` is the hand that holds the cane. */
export function nutcracker(site: Site, coat: string, side: -1 | 1): void {
  const { b } = site, gold = '#d9a441', skin = '#dba77c';
  const turn = (profile: readonly Point2[], segments = 20, crease = 0.7) => lathe(b, profile, { segments, crease });
  b.use('paint', SUGAR.green, 0.7);
  turn([[0.25, 0], [0.26, 0.02], [0.26, 0.09], [0.24, 0.115], [0, 0.115]], 24);
  b.use('paint', gold);
  turn([[0.262, 0.035], [0.27, 0.05], [0.262, 0.065]], 24, 9);
  for (const x of [-0.085, 0.085]) {
    b.at({ x }, () => {
      b.use('paint', '#1d1c22');
      b.at({ y: 0.115, z: 0.035 }, () => lathe(b, [[0.078, 0], [0.082, 0.03], [0.06, 0.075], [0, 0.09]], { segments: 14, oval: 1.45, crease: 9 }));
      turn([[0.066, 0.14], [0.07, 0.3], [0.08, 0.4], [0.074, 0.41]], 14);
      b.use('paint', gold);
      turn([[0.081, 0.385], [0.088, 0.4], [0.081, 0.415]], 14, 9);
      b.use('paint', PAINT.cream);
      turn([[0.07, 0.41], [0.082, 0.5], [0.09, 0.64]], 14, 9);
    });
  }
  // Coat with a flared skirt, belt, braid and epaulettes.
  b.use('paint', coat);
  turn([[0.1, 0.56], [0.205, 0.57], [0.212, 0.59], [0.176, 0.73], [0.17, 0.8], [0.19, 0.98], [0.186, 1.06], [0.13, 1.115], [0.06, 1.13]], 24, 0.9);
  b.use('paint', PAINT.cream);
  turn([[0.176, 0.735], [0.186, 0.745], [0.182, 0.79], [0.172, 0.8]], 24);
  b.use('paint', gold);
  pad(b, 0, 0.768, 0.085, 0.065, 0.17, 0.2, 0.012);
  turn([[0.206, 0.565], [0.219, 0.58], [0.208, 0.6]], 24, 9);
  for (let i = 0; i < 3; i++) {
    const y = 0.86 + i * 0.075, z = 0.176 + i * 0.006;
    tube(b, curve([[-0.1, y + 0.012, z - 0.035], [0, y - 0.004, z + 0.01], [0.1, y + 0.012, z - 0.035]], 3), 0.009, 5);
    for (const x of [-0.1, 0, 0.1]) b.only(NEAR, () => ball(b, x, y + (x ? 0.012 : -0.004), z + (x ? -0.03 : 0.012), 0.016, 8, 5));
  }
  for (const s of [-1, 1]) {
    const holds = s === side, hand: Vec3 = holds ? [s * 0.29, 0.82, 0.16] : [s * 0.265, 0.68, 0.03], elbow: Vec3 = holds ? [s * 0.3, 0.85, -0.01] : [s * 0.275, 0.87, 0];
    b.use('paint', coat, 0.94);
    tube(b, curve([[s * 0.185, 1.05, 0], elbow, hand], 5), (t) => 0.058 - 0.01 * t, 12);
    b.use('paint', PAINT.cream);
    ball(b, ...hand, 0.056, 12, 7, 0.8);
    b.use('paint', skin);
    ball(b, hand[0], hand[1] - (holds ? 0 : 0.055), hand[2] + (holds ? 0.05 : 0), 0.046, 12, 8);
    b.use('paint', gold);
    b.at({ x: s * 0.2, y: 1.062 }, () => {
      lathe(b, [[0.075, 0], [0.082, 0.012], [0.06, 0.036], [0, 0.044]], { segments: 14, crease: 9 });
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; b.only(NEAR, () => beam(b, [Math.sin(a) * 0.072, 0.006, Math.cos(a) * 0.072], [Math.sin(a) * 0.08, -0.05, Math.cos(a) * 0.08], 0.018, 0.012, { bevel: 0.003 })); }
    });
  }
  b.at({ x: side * 0.29, y: -0.04, z: 0.235, ry: side > 0 ? 0 : Math.PI }, () => candyCane(b, 1.55, 0.027, { hook: 0.14 }));

  // Head: large painted eyes, a moustache, and the jaw that cracks the nuts.
  b.at({ y: 1.12 }, () => {
    b.use('paint', skin);
    turn([[0.08, 0], [0.128, 0.02], [0.138, 0.09], [0.138, 0.24], [0.12, 0.29]], 22, 9);
    b.use('paint', '#eee9df');
    // Hair round the back, beard under the jaw.
    lathe(b, [[0.13, 0.02], [0.158, 0.05], [0.162, 0.2], [0.145, 0.27]], { segments: 14, from: Math.PI * 0.42, to: Math.PI * 1.58, crease: 9 });
    b.at({ y: -0.015, z: 0.125 }, () => extrude(b, smooth([[-0.075, 0.05], [-0.05, -0.04], [0, -0.13], [0.05, -0.04], [0.075, 0.05], [0, 0.03]], 2), 0.05, 0.016));
    for (const s of [-1, 1]) tube(b, curve([[s * 0.008, 0.125, 0.148], [s * 0.05, 0.118, 0.148], [s * 0.092, 0.14, 0.122], [s * 0.106, 0.17, 0.1]], 3), (t) => 0.02 - 0.013 * t, 7);
    b.use('paint', '#3a1512');
    pad(b, 0, 0.075, 0.1, 0.05, 0.12, 0.142, 0.006);
    b.use('paint', '#f3efe6');
    b.only(NEAR, () => { for (let i = 0; i < 4; i++) pad(b, (i - 1.5) * 0.022, 0.088, 0.019, 0.022, 0.135, 0.148, 0.003); });
    b.only(MID, () => pad(b, 0, 0.088, 0.085, 0.022, 0.135, 0.148, 0.003));
    b.use('paint', '#d98a72');
    ball(b, 0, 0.158, 0.146, 0.026, 10, 6);
    for (const s of [-1, 1]) {
      ball(b, s * 0.085, 0.13, 0.107, 0.024, 10, 5, 0.9);
      b.use('paint', '#f3efe6');
      ball(b, s * 0.05, 0.2, 0.122, 0.027, 12, 7);
      b.use('paint', '#17161c');
      ball(b, s * 0.048, 0.199, 0.139, 0.0155, 10, 6);
      tube(b, [[s * 0.022, 0.238, 0.142], [s * 0.055, 0.246, 0.134], [s * 0.084, 0.232, 0.116]], 0.009, 5);
      b.use('paint', '#d98a72');
    }
    // Tall hat with a plume.
    b.use('paint', '#1d1c22');
    turn([[0.15, 0.265], [0.142, 0.29], [0.146, 0.36], [0.166, 0.52], [0.15, 0.535], [0, 0.54]], 24);
    b.at({ y: 0.27, z: 0.1 }, () => box(b, 0, 0, 0.05, 0.22, 0.018, 0.12, 0.008));
    b.use('paint', gold);
    turn([[0.144, 0.29], [0.154, 0.3], [0.148, 0.33]], 24, 9);
    turn([[0.164, 0.5], [0.173, 0.515], [0.162, 0.53]], 24, 9);
    b.at({ y: 0.42, z: 0.158, rx: -0.1 }, () => extrude(b, Array.from({ length: 10 }, (_, i): Point2 => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.024 : 0.054; return [Math.cos(a) * r, Math.sin(a) * r]; }), 0.022, 0.005));
    b.use('paint', coat, 1.15);
    b.at({ y: 0.52, z: 0.12 }, () => lathe(b, [[0.014, 0], [0.036, 0.05], [0.042, 0.1], [0.024, 0.16], [0, 0.18]], { segments: 10, crease: 9 }));
    b.at({ y: 0.535 }, () => snowDome(b, 0.12, 0.05, side, 10, 0));
  });
}

/** Father Christmas has left his sleigh here for a moment. It points to +X. */
export function giftSleigh(site: Site): void {
  const { b, dice } = site, gold = '#d9a441';
  const outline = smooth([
    [-0.95, 0.46], [-0.3, 0.36], [0.45, 0.36], [0.86, 0.46], [1.1, 0.72], [1.16, 1.0], [1.05, 1.13], [0.93, 1.04], [0.97, 0.9], [0.86, 0.78],
    [0.5, 0.72], [0.0, 0.76], [-0.42, 0.95], [-0.72, 1.26], [-0.98, 1.42], [-1.17, 1.34], [-1.16, 1.18], [-1.04, 0.86],
  ]);
  for (const side of [-1, 1]) {
    b.use('paint', PAINT.red);
    b.at({ z: side * 0.44 }, () => extrude(b, outline, 0.06, 0.022));
    b.use('paint', gold);
    // Rim, and a scroll of gold on the outside.
    tube(b, outline.map(([x, y]): Vec3 => [x, y, side * 0.445]), 0.024, 7, true);
    const scroll = Array.from({ length: 22 }, (_, i): Vec3 => { const a = i * 0.5, r = 0.15 * (1 - i / 26); return [-0.62 + Math.cos(a) * r, 0.78 + Math.sin(a) * r, side * 0.485]; });
    tube(b, scroll, 0.014, 5);
    tube(b, curve([[-0.47, 0.76, side * 0.485], [-0.1, 0.52, side * 0.485], [0.35, 0.6, side * 0.485], [0.7, 0.55, side * 0.485], [0.86, 0.62, side * 0.485]], 5), 0.014, 5);
    // Runner that curls up in front.
    tube(b, curve([[-1.2, 0.09, side * 0.38], [-0.6, 0.05, side * 0.38], [0.7, 0.05, side * 0.38], [1.25, 0.14, side * 0.38], [1.52, 0.42, side * 0.38], [1.46, 0.68, side * 0.38], [1.27, 0.68, side * 0.38], [1.26, 0.54, side * 0.38]], 5), 0.032, 8);
    b.use('metal', BRASS);
    for (const x of [-0.7, 0, 0.62]) tube(b, curve([[x - 0.1, 0.06, side * 0.38], [x, 0.2, side * 0.36], [x + 0.03, 0.4, side * 0.42]], 3), 0.02, 6);
  }
  // Floor, front, back rest and a cushion.
  b.use('paint', PAINT.wine);
  box(b, -0.05, 0.43, 0, 1.8, 0.05, 0.84, 0.014);
  beam(b, [0.86, 0.48, 0], [1.06, 1.02, 0], 0.84, 0.05, { up: [1, 0, 0] });
  beam(b, [-1.0, 0.5, 0], [-1.07, 1.3, 0], 0.84, 0.06, { up: [1, 0, 0] });
  b.use('cloth', SUGAR.green, 0.9);
  for (let i = 0; i < 3; i++) b.at({ x: -0.96, y: 0.98, z: (i - 1) * 0.27 }, () => ball(b, 0, 0, 0, 0.15, 14, 8, 1.4));
  // The sack, full to its knot, and presents all round it.
  b.at({ x: -0.55, y: 0.45 }, () => {
    b.use('cloth', '#8a5a34');
    lathe(b, [[0.2, 0], [0.33, 0.06], [0.4, 0.28], [0.36, 0.56], [0.2, 0.78], [0.09, 0.86], [0.12, 0.94], [0.17, 1.03], [0.13, 1.02], [0, 0.95]], { segments: 28, crease: 9, shape: (a, y) => 1 + 0.05 * Math.sin(a * 5 + y * 4) + (y > 0.9 ? 0.24 * Math.sin(a * 7) : 0) });
    b.use('paint', gold);
    b.at({ y: 0.86, rx: 0.06 }, () => lathe(b, [[0.09, -0.02], [0.118, 0], [0.09, 0.02]], { segments: 14, crease: 9 }));
    b.at({ y: 0.86 }, () => bow(b, 0, 0, 0.13, 0.15, PAINT.red));
  });
  for (const [x, y, z, size, wrap] of [
    [0.02, 0.52, -0.2, 0.44, [PAINT.green, PAINT.gold]], [0.05, 0.55, 0.22, 0.38, [PAINT.cream, PAINT.red]], [0.48, 0.52, 0.02, 0.46, [PAINT.blue, PAINT.cream]],
    [0.06, 0.9, -0.03, 0.32, [PAINT.red, PAINT.cream]], [0.47, 0.92, 0.04, 0.27, [PAINT.mustard, PAINT.wine]], [0.8, 0.62, -0.22, 0.24, [PAINT.red, PAINT.gold]], [0.79, 0.62, 0.2, 0.25, [PAINT.green, PAINT.cream]],
  ] as const) gift(site, x, y, z, size, wrap);
  b.at({ x: -0.2, y: 0.95, z: 0.28, rz: -0.3, rx: 0.12 }, () => candyCane(b, 0.6, 0.026));
  b.at({ x: -0.24, y: 0.95, z: -0.26, rz: -0.1, rx: -0.2, ry: 0.6 }, () => candyCane(b, 0.52, 0.024));
  b.at({ x: -1.06, y: 1.32 }, () => snowPad(b, 0.16, 0.8, 0.07, { step: 0.14, seed: dice.next() * 9 }));
  // A lantern swings from the curl of either runner.
  for (const side of [-1, 1]) {
    b.at({ x: 1.43, y: 0.36, z: side * 0.38, s: 0.62 }, () => lanternBody(site));
    lightString(site, curve([[1.08, 0.98, side * 0.5], [0.82, 0.68, side * 0.5], [0.45, 0.64, side * 0.5], [0, 0.68, side * 0.5], [-0.42, 0.87, side * 0.5], [-0.72, 1.17, side * 0.5], [-1.0, 1.32, side * 0.5]], 6), MOODS[2], { every: 0.17, size: 0.026 });
  }
  site.spill(0.9, 1.1, 0.9, [1.43, 0.38], { intensity: 8, range: 5 });
}

/** Bauble as large as a snowball, sunk a little into the snow, with a band of dots. */
export function giantBauble(b: Builder, r: number, color: string, band: string, lean: number): void {
  snowMound(b, r * 1.45, r * 1.4, r * 0.34, r * 7);
  b.at({ y: r * 0.86, rz: lean, rx: lean * 0.6 }, () => {
    b.use('paint', color, 1.15);
    lathe(b, Array.from({ length: 19 }, (_, i): Point2 => { const a = (i / 18 - 0.5) * Math.PI; return [Math.max(0, Math.cos(a) * r), Math.sin(a) * r]; }), { segments: 32, crease: 9, grainUp: true });
    const ring = (a: number, wide: number) => {
      const at = (d: number, out: number): Point2 => [Math.cos(a + d) * r * out, Math.sin(a + d) * r * out];
      lathe(b, [at(-wide, 0.998), at(-wide * 0.8, 1.016), at(wide * 0.8, 1.016), at(wide, 0.998)], { segments: 32, crease: 9 });
    };
    b.use('paint', band, 1.1);
    ring(0.3, 0.045);
    ring(-0.3, 0.045);
    const dots = 12;
    for (let i = 0; i < dots; i++) {
      const a = (i / dots) * Math.PI * 2;
      b.at({ ry: a }, () => {
        ball(b, 0, 0, r * 0.985, r * 0.085, 10, 6);
        b.only(NEAR, () => { for (const y of [-0.17, 0.17]) b.at({ ry: Math.PI / dots }, () => ball(b, 0, r * y, r * 0.97, r * 0.036, 7, 4)); });
      });
    }
    b.use('paint', '#d9a441');
    b.at({ y: r * 0.965 }, () => {
      lathe(b, [[r * 0.24, 0], [r * 0.25, r * 0.02], [r * 0.24, r * 0.17], [r * 0.19, r * 0.21], [0, r * 0.22]], { segments: 18, shape: (a) => 1 + 0.035 * Math.sin(a * 9) });
      tube(b, arc(0, r * 0.34, r * 0.13, 0, Math.PI * 2, 14).slice(0, 14).map(([x, y]): Vec3 => [x, y, 0]), r * 0.028, 6, true);
    });
    // The bow lies on the ball, just below the cap.
    b.at({ rx: 0.5 - Math.PI / 2 }, () => bow(b, 0, 0, r * 1.02, r * 0.36, band));
  });
}

const STOCKING = smooth([[-0.088, 0], [-0.092, -0.16], [-0.1, -0.33], [-0.092, -0.43], [-0.01, -0.475], [0.12, -0.48], [0.212, -0.45], [0.225, -0.38], [0.16, -0.325], [0.095, -0.28], [0.088, -0.15], [0.088, 0]], 2);

/** Knitted stocking that hangs from the origin, its toe towards +X, with something in it. */
export function stocking(b: Builder, color: string, trim: string, i: number): void {
  b.use('knit', color);
  extrude(b, STOCKING, 0.12, 0.045);
  b.use('knit', trim, 1.05);
  box(b, 0, 0.0, 0, 0.225, 0.12, 0.165, 0.045);
  ball(b, 0.156, -0.404, 0, 0.0775, 14, 9);
  ball(b, -0.036, -0.402, 0, 0.071, 14, 9);
  if (i % 3 === 0) b.at({ x: -0.02, y: -0.06, rz: -0.12 }, () => candyCane(b, 0.32, 0.016));
  else if (i % 3 === 1) { b.use('paint', PAINT.red); b.at({ x: 0.01, y: 0.09, ry: 0.4 }, () => { box(b, 0, 0, 0, 0.12, 0.12, 0.1, 0.01); b.use('cloth', PAINT.gold); box(b, 0, 0, 0, 0.024, 0.126, 0.106, 0.004); bow(b, 0, 0.075, 0.02, 0.05, PAINT.gold); }); }
  else { b.use('paint', '#c4202e'); ball(b, -0.03, 0.09, 0.01, 0.052, 12, 8); b.use('paint', '#d08a2c'); ball(b, 0.05, 0.085, -0.01, 0.047, 12, 8); }
}

/** Stockings on a line between two points, readable from both sides. */
export function stockingLine(site: Site, from: Vec3, to: Vec3, sag: number, count: number): void {
  const { b, dice } = site, along = Math.atan2(-(to[2] - from[2]), to[0] - from[0]);
  b.use('cloth', '#b99a6a');
  const line = hang(from, to, sag, 20);
  tube(b, line, 0.012, 5);
  const colors = [[PAINT.red, PAINT.cream], [PAINT.green, PAINT.cream], [PAINT.cream, PAINT.red], [PAINT.blue, PAINT.cream], [PAINT.mustard, PAINT.wine]] as const;
  for (let i = 0; i < count; i++) {
    const t = (i + 1.2) / (count + 1.1), y = from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t);
    b.at({ x: from[0] + (to[0] - from[0]) * t, y, z: from[2] + (to[2] - from[2]) * t, ry: along }, () => {
      b.use('timber', WOOD.pale);
      for (const x of [-0.075, 0.075]) box(b, x, -0.005, 0, 0.022, 0.085, 0.05, 0.006);
      b.at({ y: -0.09, rx: dice.spread(0.06), rz: dice.spread(0.07), ry: dice.spread(0.16), s: dice.range(0.98, 1.14) }, () => stocking(b, colors[i % 5][0], colors[i % 5][1], i));
    });
  }
  lightString(site, line.map(([x, y, z]): Vec3 => [x, y + 0.03, z]), MOODS[4], { every: 0.3, size: 0.03 });
}

/** Wooden arch of candles as in the windows of the mountains, three metres wide, with a small winter town cut from boards under it. */
export function candleArch(site: Site): void {
  const { b } = site, r = 1.5, base = 0.36;
  b.use('timber', WOOD.plank);
  box(b, 0, 0.17, 0, r * 2 + 0.5, 0.3, 0.56, 0.03);
  b.use('timber', WOOD.pale);
  box(b, 0, base - 0.02, 0, r * 2 + 0.36, 0.06, 0.48, 0.02);
  b.at({ y: base }, () => {
    b.use('timber', WOOD.pale, 1.05);
    const n = 26;
    extrude(b, [...arc(0, 0, r, 0, Math.PI, n), ...arc(0, 0, r - 0.17, Math.PI, 0, n)], 0.2, 0.024);
    b.use('timber', WOOD.plank);
    extrude(b, [...arc(0, 0, r - 0.17, 0, Math.PI, n), ...arc(0, 0, r - 0.21, Math.PI, 0, n)], 0.12, 0.012);
    for (let i = 0; i < 9; i++) {
      const a = (Math.PI * (i + 0.5)) / 9, x = Math.cos(a) * (r + 0.01), y = Math.sin(a) * (r + 0.01) - 0.02;
      b.use('metal', BRASS);
      b.at({ x, y }, () => lathe(b, [[0.03, -0.02], [0.075, 0.03], [0.085, 0.045], [0.05, 0.05], [0.045, 0.085], [0.034, 0.085]], { segments: 14 }));
      b.use('paint', i % 2 ? '#c4202e' : '#efe6d2');
      b.at({ x, y: y + 0.05 }, () => lathe(b, [[0.034, 0], [0.032, 0.25], [0.02, 0.262], [0, 0.255]], { segments: 12 }));
      site.bulb(x, y + 0.345, 0, i % 2 ? 'gold' : 'amber', 0.042);
    }
    // Two layers of cut boards: firs behind, a chapel, houses and carollers in front.
    const fir = (x: number, z: number, h: number, color: string) => {
      b.use('timber', color);
      const w = h * 0.28;
      b.at({ x, z }, () => extrude(b, [[-w * 0.16, 0], [w * 0.16, 0], [w * 0.16, h * 0.14], [w, h * 0.14], [w * 0.5, h * 0.42], [w * 0.74, h * 0.42], [w * 0.34, h * 0.7], [w * 0.5, h * 0.7], [0, h], [-w * 0.5, h * 0.7], [-w * 0.34, h * 0.7], [-w * 0.74, h * 0.42], [-w * 0.5, h * 0.42], [-w, h * 0.14], [-w * 0.16, h * 0.14]], 0.045, 0.01));
    };
    for (const [x, h] of [[-0.98, 0.62], [-0.6, 0.86], [0.62, 0.9], [1.0, 0.6]] as const) fir(x, -0.1, h, '#3f7a55');
    const home = (x: number, w: number, h: number, peak: number, color: string) => {
      b.use('timber', color);
      b.at({ x, z: 0 }, () => {
        extrude(b, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [w / 2 + 0.04, h], [0, peak], [-w / 2 - 0.04, h], [-w / 2, h]], 0.05, 0.01);
        b.use('paint', '#ffd890', 1.2);
        for (const s of [-1, 1]) pad(b, s * w * 0.22, h * 0.6, w * 0.2, h * 0.3, 0.02, 0.03, 0.004);
      });
    };
    home(-0.3, 0.44, 0.36, 0.62, WOOD.pale);
    home(0.36, 0.4, 0.42, 0.72, '#b98a5c');
    home(0.02, 0.2, 0.68, 1.02, '#c39a6c');
    for (const [x, s] of [[-0.8, 1], [-0.62, 0.8], [0.76, 0.95], [0.95, 0.75]] as const) {
      // Snowfolk who sing.
      b.at({ x, z: 0.14, s }, () => {
        b.use('paint', '#eef0f2');
        ball(b, 0, 0.09, 0, 0.1, 14, 8);
        ball(b, 0, 0.23, 0, 0.068, 12, 7);
        b.use('cloth', PAINT.red);
        lathe(b, [[0.05, 0.165], [0.068, 0.175], [0.055, 0.195]], { segments: 12, crease: 9 });
        b.use('paint', '#1d1c22');
        lathe(b, [[0.075, 0.275], [0.075, 0.287], [0.046, 0.29], [0.044, 0.36], [0, 0.362]], { segments: 12 });
      });
    }
    site.paperStar({ y: 1.17, s: 0.2 });
    b.use('metal', IRON);
    tube(b, [[0, 1.3, 0], [0, 1.36, 0]], 0.006, 4);
    site.spill(0, 0.75, 0.75, [0, 0], { intensity: 8, range: 6 });
  });
  for (const s of [-1, 1]) b.at({ x: s * (r + 0.1), y: 0.32 }, () => snowPad(b, 0.3, 0.52, 0.08, { step: 0.12, seed: s + 3 }));
  bow(b, 0, 0.2, 0.31, 0.19);
}

/** Low table on which a toy train winds through a landscape of cotton snow. */
export function trainTable(site: Site, w = 1.8): void {
  const { b, dice } = site, top = 0.72, d = 0.56;
  b.use('timber', '#5d3d2a');
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, x * (w / 2 - 0.1), top / 2, z * (d / 2 - 0.07), 0.07, top, 0.07, 0.012);
  b.use('paint', PAINT.pine);
  box(b, 0, top - 0.06, 0, w, 0.12, d, 0.016);
  b.use('paint', '#d9a441');
  for (const z of [-1, 1]) box(b, 0, top - 0.115, z * (d / 2 + 0.004), w + 0.01, 0.018, 0.012, 0.004);
  b.at({ y: top }, () => {
    snowPad(b, w - 0.02, d - 0.02, 0.035, { step: 0.16, seed: 8, over: 0.03 });
    // Track with sleepers along the front.
    const rail = 0.04, z0 = 0.09;
    b.use('timber', WOOD.plank);
    for (let x = -w / 2 + 0.07; x < w / 2 - 0.04; x += 0.075) box(b, x, rail + 0.004, z0, 0.026, 0.014, 0.17, 0.003);
    b.use('metal', '#8d909b');
    for (const z of [-0.048, 0.048]) box(b, 0, rail + 0.018, z0 + z, w - 0.08, 0.014, 0.01, 0.002);
    // Small hills with firs behind it.
    for (const [x, h] of [[-0.72, 0.3], [-0.5, 0.22], [0.1, 0.26], [0.34, 0.36], [0.74, 0.27]] as const) {
      b.at({ x, y: 0.03, z: -0.17 }, () => {
        b.use('paint', '#2a6147');
        for (let k = 0; k < 3; k++) lathe(b, [[h * (0.3 - k * 0.07), h * (0.12 + k * 0.24)], [h * (0.12 - k * 0.03), h * (0.4 + k * 0.24)], [0, h * (0.52 + k * 0.24)]], { segments: 10 });
        b.use('timber', WOOD.plank);
        lathe(b, [[h * 0.05, 0], [h * 0.05, h * 0.14]], { segments: 6 });
      });
    }
    // A tunnel through a snowy hill at the far end.
    b.at({ x: -0.2, z: -0.17, y: 0.02 }, () => snowMound(b, 0.17, 0.09, 0.12, 3));
    const y = rail + 0.026;
    const wheels = (xs: readonly number[], r: number) => {
      for (const x of xs) for (const s of [-1, 1]) {
        b.at({ x, y: y + r, z: z0 + s * 0.058, rx: (s * Math.PI) / 2 }, () => {
          b.use('paint', '#c4202e');
          lathe(b, [[r, -0.008], [r, 0.008], [r * 0.7, 0.011], [0, 0.006]], { segments: 14 });
          b.use('paint', '#d9a441');
          b.only(NEAR, () => ball(b, 0, 0.012, 0, r * 0.26, 7, 4));
        });
      }
    };
    b.at({ x: 0.5 }, () => {
      wheels([-0.12, -0.03, 0.06], 0.034);
      wheels([0.14], 0.024);
      b.at({ y: y + 0.05, z: z0 }, () => {
        b.use('paint', '#1d1c22');
        box(b, 0.01, 0, 0, 0.36, 0.026, 0.1, 0.005);
        b.use('paint', SUGAR.green);
        b.at({ x: -0.08, y: 0.065, rz: -Math.PI / 2 }, () => lathe(b, [[0.052, 0], [0.052, 0.22], [0.045, 0.234], [0, 0.236]], { segments: 18 }));
        b.use('paint', '#d9a441');
        for (const x of [-0.02, 0.06, 0.13]) b.at({ x, y: 0.065, rz: -Math.PI / 2 }, () => lathe(b, [[0.052, -0.006], [0.056, 0], [0.052, 0.006]], { segments: 18, crease: 9 }));
        b.at({ x: 0.1, y: 0.11 }, () => lathe(b, [[0.018, 0], [0.016, 0.04], [0.032, 0.075], [0.032, 0.085], [0, 0.08]], { segments: 14 }));
        b.at({ x: 0.02, y: 0.112 }, () => ball(b, 0, 0.006, 0, 0.022, 10, 6));
        ball(b, 0.165, 0.065, 0, 0.017, 9, 6);
        b.use('paint', '#c4202e');
        for (const z of [-0.055, 0.055]) box(b, -0.125, 0.045, z, 0.1, 0.075, 0.01, 0.003);
        for (const x of [-0.17, -0.08]) for (const z of [-0.055, 0.055]) box(b, x, 0.115, z, 0.012, 0.075, 0.012, 0.003);
        box(b, -0.125, 0.165, 0, 0.15, 0.018, 0.15, 0.008);
        // Snow plough, painted like the canes.
        b.at({ x: 0.2, y: -0.012, rz: 0.5 }, () => box(b, 0, 0, 0, 0.014, 0.07, 0.12, 0.004));
      });
      site.bulb(0.18, y + 0.125, z0, 'gold', 0.013);
    });
    for (const [i, x] of [0.14, -0.2, -0.54].entries()) {
      b.at({ x }, () => {
        wheels([-0.08, 0.08], 0.026);
        b.use('paint', ['#c4202e', PAINT.blue, PAINT.mustard][i]);
        b.at({ y: y + 0.062, z: z0 }, () => {
          box(b, 0, 0, 0, 0.27, 0.05, 0.115, 0.01);
          b.use('paint', '#d9a441');
          box(b, 0, 0.027, 0, 0.28, 0.01, 0.125, 0.003);
          beam(b, [0.13, -0.02, 0], [0.2, -0.02, 0], 0.012, 0.01, { bevel: 0.002 });
          if (i === 0) for (const [gx, s] of [[-0.07, 0.11], [0.06, 0.125]] as const) gift({ b, dice }, gx, 0.03, 0, s);
          else if (i === 1) for (let k = 0; k < 7; k++) { b.use('paint', [PAINT.red, PAINT.gold, SUGAR.green, '#d9658f'][k % 4], 1.1); ball(b, -0.09 + (k % 4) * 0.06 + (k > 3 ? 0.03 : 0), 0.05 + (k > 3 ? 0.045 : 0), k % 2 ? 0.02 : -0.02, 0.034, 10, 6); }
          else for (const cz of [-0.03, 0.005, 0.04]) b.at({ x: -0.12, y: 0.045 + (cz === 0.005 ? 0.02 : 0), z: cz, rz: -Math.PI / 2 }, () => candyCane(b, 0.24, 0.013, { turn: 0 }));
        });
      });
    }
  });
  lightString(site, hang([-w / 2, top - 0.02, d / 2 + 0.03], [w / 2, top - 0.02, d / 2 + 0.03], 0.09, 10), MOODS[0], { every: 0.15, size: 0.024 });
  bow(b, 0, top - 0.09, d / 2 + 0.03, 0.12);
}

/** Red letterbox for letters to Father Christmas, on a post of sugar, with one letter that did not quite fit. */
export function wishBox(site: Site): void {
  const { b } = site, w = 0.56, h = 0.62, d = 0.4, y0 = 0.72;
  candyCane(b, y0 + 0.02, 0.07, { turn: 0 });
  snowMound(b, 0.5, 0.48, 0.08, 6);
  b.at({ y: y0 }, () => {
    const shell: Point2[] = [[-w / 2, 0], [w / 2, 0], [w / 2, h - w / 2 + 0.1], ...arc(0, h - w / 2 + 0.1, w / 2, 0, Math.PI, 14, w / 2 - 0.1).slice(1, -1), [-w / 2, h - w / 2 + 0.1]];
    b.use('paint', PAINT.red, 1.35);
    extrude(b, shell, d, 0.03);
    b.use('paint', '#d9a441');
    box(b, 0, 0.005, 0, w + 0.05, 0.04, d + 0.05, 0.014);
    // Gold line round the front, the slot under its hood, and a door for the elves.
    tube(b, shell.map(([x, y]): Vec3 => [x * 0.86, 0.045 + y * 0.86, d / 2 + 0.002]), 0.008, 5, true);
    b.use('paint', '#1d1c22');
    pad(b, 0, 0.4, 0.34, 0.05, d / 2 - 0.004, d / 2 + 0.006, 0.004);
    b.use('paint', PAINT.red);
    b.at({ y: 0.45, z: d / 2 + 0.03, rx: 0.5 }, () => box(b, 0, 0, 0, 0.4, 0.016, 0.1, 0.006));
    b.at({ x: 0.03, y: 0.395, z: d / 2 + 0.06, rx: 0.32, rz: 0.06 }, () => {
      b.use('paint', '#efe6d2');
      box(b, 0, 0, 0, 0.25, 0.012, 0.17, 0.003);
      b.use('paint', '#c4202e');
      ball(b, 0, 0.007, 0.02, 0.022, 10, 5, 0.4);
    });
    b.use('paint', PAINT.wine);
    pad(b, 0, 0.17, 0.32, 0.22, d / 2 - 0.004, d / 2 + 0.014, 0.012);
    site.paperStar({ y: 0.17, z: d / 2 + 0.03, s: 0.085 });
    for (const side of [-1, 1]) b.at({ x: side * (w / 2 + 0.005), y: 0.27, ry: (side * Math.PI) / 2 }, () => wreath(site, 0, 0, 0, 0.13, false));
    // Snow lies on the round top like a thick blanket.
    b.use('snow', SNOW);
    const rise = h - w / 2 + 0.1, top = arc(0, rise, w / 2 + 0.05, 0.24, Math.PI - 0.24, 16, w / 2 + 0.02), under = arc(0, rise, w / 2 - 0.01, Math.PI - 0.3, 0.3, 16, w / 2 - 0.11);
    extrude(b, [...top, ...under], d + 0.07, 0.045);
  });
  bow(b, 0, y0 - 0.09, 0.09, 0.17, SUGAR.green);
}
