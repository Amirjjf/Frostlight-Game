import { linearRgb, type Builder } from '../kit/builder';
import { noise2, type Dice } from '../kit/math';
import { arc, ball, bar, beam, box, curve, extrude, lathe, pad, surface, tube, type Point2 } from '../kit/shapes';
import { PAINT } from '../palette';
import { basket, boule, breadBoard, croissant, cupcake, gugelhupf, loaf, pretzel, tray } from '../parts/bakery';
import { spray } from '../parts/fir';
import { bow } from '../parts/greenery';
import { PRETZEL } from '../parts/signs';
import { gingerbreadHouse, mug, pillow } from './hearth';
import { light } from './light';
import type { Room } from './room';
import { COPPER, CREAM, FOREST, GOLD, HEARTH, HONEY, RUBY } from './tones';

/** Crumble's side of the room: counter, shelves, the domed oven, the dough table and all that hangs above them. */

export type Good = 'loaf' | 'long' | 'boule' | 'croissant' | 'pretzel' | 'ring' | 'pink' | 'cream' | 'cocoa' | 'mint' | 'star';

/** Turned or placed differently every time, three kinds of each bread are enough. */
export function good(r: Room, kind: Good, x: number, y: number, z: number, ry = 0, s = 1, tilt: { rx?: number; rz?: number } = {}): void {
  const { dice } = r, pick = Math.floor(dice.next() * 3);
  const place = { x, y, z, ry, s, ...tilt };
  switch (kind) {
    case 'loaf': return r.put(`loaf-${pick}`, (b) => loaf(b, dice, 0.29 + pick * 0.02, 0.07), place);
    case 'long': return r.put(`long-${pick % 2}`, (b) => loaf(b, dice, 0.52, 0.045), place);
    case 'boule': return r.put(`boule-${pick}`, (b) => boule(b, dice, 0.125 + pick * 0.012), place);
    case 'croissant': return r.put('croissant', (b) => croissant(b, dice, 0.075), place);
    case 'pretzel': return r.put(`pretzel-${pick % 2}`, (b) => pretzel(b, dice), { ...place, s: s * 0.15 });
    case 'ring': return r.put('gugelhupf', (b) => gugelhupf(b, dice, 0.14), place);
    case 'star': return r.put('star', (b) => gingerStar(b), place);
    default: {
      const icing = { pink: '#ecb0ac', cream: '#f7e9cf', cocoa: '#6a3f2c', mint: '#b9d6bb' }[kind];
      return r.put(`cup-${kind}`, (b) => cupcake(b, dice, icing), place);
    }
  }
}

function gingerStar(b: Builder): void {
  b.use('plaster', '#9a5a2a');
  const star = Array.from({ length: 10 }, (_, i): Point2 => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, q = i % 2 ? 0.032 : 0.062;
    return [Math.cos(a) * q, Math.sin(a) * q];
  });
  b.at({ y: 0.008, rx: -Math.PI / 2 }, () => {
    extrude(b, star, 0.016, 0.005);
    b.use('paint', '#f6ecd8');
    tube(b, star.map(([x, y]) => [x * 0.72, y * 0.72, 0.009] as const), 0.003, 5, true);
  });
}

/** Turned knob facing +Z. */
export const knob = (b: Builder, x: number, y: number, z: number, size = 0.02) => {
  b.use('glass', GOLD);
  ball(b, x, y, z + size * 0.7, size, 12, 8);
};

/** Framed panel in a painted front along X, facing +Z. */
export function panel(b: Builder, x: number, y: number, w: number, h: number, z: number, color: string): void {
  b.use('paint', color, 0.84);
  pad(b, x, y, w, h, z - 0.01, z, 0.004);
  b.use('paint', color, 1.12);
  pad(b, x, y, w - 0.12, h - 0.12, z, z + 0.018, 0.03);
  b.use('glass', GOLD, 0.9);
  for (const [x0, y0, x1, y1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) {
    bar(b, x + x0 * (w / 2 - 0.035), y + y0 * (h / 2 - 0.035), x + x1 * (w / 2 - 0.035), y + y1 * (h / 2 - 0.035), 0.014, z, z + 0.01);
  }
}

/** Low enough for a snowman to look over it. */
export const COUNTER_HEIGHT = 0.82;

/** Counter along X with its front to +Z. Origin on the floor in its middle; the glass case stands at its left. */
export function counter(r: Room, w: number, d: number): void {
  const { b, dice } = r, h = COUNTER_HEIGHT - 0.06, front = d / 2 - 0.05;
  b.use('paint', FOREST);
  box(b, 0, h / 2 + 0.04, 0, w - 0.08, h - 0.08, d - 0.1, 0.012, 14);
  b.use('timber', HONEY.beam, 0.8);
  box(b, 0, 0.05, 0.01, w - 0.02, 0.1, d - 0.05, 0.014, 14);
  // Pilasters and panels take turns along the front.
  const bays = 4, pitch = (w - 0.1) / bays;
  for (let i = 0; i <= bays; i++) {
    b.use('timber', HONEY.panel, dice.range(0.92, 1.08));
    box(b, -w / 2 + 0.05 + i * pitch, h / 2 + 0.04, front + 0.01, 0.085, h - 0.08, 0.05, 0.01, 3);
  }
  for (let i = 0; i < bays; i++) panel(b, -w / 2 + 0.05 + (i + 0.5) * pitch, h / 2 + 0.05, pitch - 0.1, h - 0.18, front + 0.006, FOREST);
  // A gilded pretzel marks the middle of the front.
  b.at({ x: pitch / 2, y: h / 2 + 0.05, z: front + 0.036, s: 0.17 }, () => { b.use('glass', GOLD); tube(b, PRETZEL, (t) => 0.09 + 0.06 * Math.sin(t * Math.PI), 10); });
  // The end that customers walk past.
  b.at({ x: w / 2 - 0.045, ry: Math.PI / 2 }, () => panel(b, 0, h / 2 + 0.05, d - 0.14, h - 0.18, 0.012, FOREST));
  // Worn top of three boards.
  for (let i = 0; i < 3; i++) {
    b.use('timber', HONEY.top, dice.range(0.92, 1.12));
    box(b, 0, h + 0.03, -d / 2 + (d * (i + 0.5)) / 3, w + 0.08, 0.06, d / 3 + (i === 1 ? -0.003 : 0.03), 0.016, 16);
  }
  const top = h + 0.06;

  r.at({ x: -w / 2 + 0.72, y: top, z: 0.02 }, () => glassCase(r, 1.3, 0.46, d - 0.16));

  // Beside the case: a board with fresh pretzels, the ring cake under its dome, scales, a bell and a candle.
  r.at({ x: 0.34, y: top, z: 0.04 }, () => {
    b.at({ ry: 0.12 }, () => breadBoard(b, 0.42));
    good(r, 'loaf', -0.08, 0.026, 0.03, 0.5, 1);
    good(r, 'loaf', 0.09, 0.026, -0.03, 0.75, 1);
    good(r, 'loaf', 0.0, 0.125, 0.01, -0.2, 0.92);
  });
  r.at({ x: 0.79, y: top, z: -0.02 }, () => {
    b.use('paint', '#f3ead8');
    lathe(b, [[0.09, 0], [0.085, 0.012], [0.024, 0.035], [0.022, 0.1], [0.185, 0.122], [0.195, 0.138], [0.18, 0.142], [0, 0.138]], { segments: 36, crease: 0.7 });
    good(r, 'ring', 0, 0.14, 0, 0.3, 1.02);
    r.glass.use('glass');
    lathe(r.glass, [[0.172, 0.142], [0.172, 0.24], [0.155, 0.31], [0.1, 0.36], [0, 0.378]], { segments: 40, crease: 9 });
    b.use('glass', GOLD);
    ball(b, 0, 0.392, 0, 0.02, 12, 8);
  });
  r.at({ x: 1.06, y: top, z: 0.08 }, () => {
    b.use('glass', GOLD);
    b.at({ x: -0.06, z: 0.15 }, () => lathe(b, [[0.05, 0], [0.05, 0.008], [0.046, 0.02], [0.03, 0.045], [0.008, 0.055], [0.008, 0.064], [0, 0.068]], { segments: 22, crease: 9 }));
    r.candle(0.1, 0, 0.1, 0.12, 0.034);
    r.candle(0.09, 0, -0.26, 0.17, 0.03, '#d8a866');
    b.use('paint', FOREST);
    b.at({ x: 0.05, z: -0.08 }, () => lathe(b, [[0.05, 0], [0.062, 0.03], [0.06, 0.1], [0.045, 0.13], [0.05, 0.14]], { segments: 24, crease: 9 }));
    for (let i = 0; i < 9; i++) {
      b.use('pine', i % 3 ? '#4d8a5c' : '#3d7757', 1.2);
      b.at({ x: 0.05, y: 0.12, z: -0.08, ry: i * 0.72, rx: -dice.range(0.85, 1.35) }, () => spray(b, dice.range(0.14, 0.22), 0.03, 8));
    }
    b.use('paint', PAINT.red);
    for (let i = 0; i < 6; i++) ball(b, 0.05 + dice.spread(0.06), 0.2 + dice.spread(0.04), -0.08 + dice.spread(0.06), 0.013, 8, 6);
  });
}

/** Display case of glass and brass with two shelves of pastry. Origin at its bottom centre. */
function glassCase(r: Room, w: number, h: number, d: number): void {
  const { b, glass } = r, slope = 0.13;
  b.use('timber', HONEY.beam);
  box(b, 0, 0.018, 0, w, 0.036, d, 0.01, 6);
  b.use('glass', GOLD);
  const f = d / 2 - 0.012, a = w / 2 - 0.012;
  const corners = [[-a, -f], [a, -f], [a, f - slope], [-a, f - slope]] as const;
  for (let i = 0; i < 4; i++) tube(b, [[corners[i][0], h, corners[i][1]], [corners[(i + 1) % 4][0], h, corners[(i + 1) % 4][1]]], 0.009, 7);
  for (const s of [-1, 1]) {
    tube(b, [[s * a, 0.03, -f], [s * a, h, -f]], 0.009, 7);
    tube(b, [[s * a, 0.03, f], [s * a, h * 0.42, f], [s * a, h, f - slope]], 0.009, 7);
  }
  tube(b, [[-a, h * 0.42, f], [a, h * 0.42, f]], 0.007, 7);
  glass.use('glass');
  const sheet = (p: readonly (readonly [number, number, number])[]) => {
    const u = p[1].map((v, k) => v - p[0][k]), v = p[3].map((q, k) => q - p[0][k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]] as const;
    const ids = p.map(([x, y, z]) => glass.v(x, y, z, ...n, 0, 0));
    glass.quad(ids[0], ids[1], ids[2], ids[3]);
  };
  sheet([[-a, 0.036, f], [a, 0.036, f], [a, h * 0.42, f], [-a, h * 0.42, f]]);
  sheet([[-a, h * 0.42, f], [a, h * 0.42, f], [a, h, f - slope], [-a, h, f - slope]]);
  sheet([[-a, h, f - slope], [a, h, f - slope], [a, h, -f], [-a, h, -f]]);
  for (const s of [-1, 1]) sheet([[s * a, 0.036, f], [s * a, 0.036, -f], [s * a, h, -f], [s * a, h, f - slope]]);
  // Upper shelf of glass with a brass lip.
  const y = h * 0.52;
  sheet([[-a, y, f - slope - 0.02], [a, y, f - slope - 0.02], [a, y, -f], [-a, y, -f]]);
  b.use('glass', GOLD, 0.9);
  tube(b, [[-a, y, f - slope - 0.02], [a, y, f - slope - 0.02]], 0.006, 6);

  b.at({ x: -0.36, y: 0.036, z: 0.02 }, () => tray(b, 0.42, 0.28));
  for (const [x, z, t, lift] of [[-0.48, 0.07, 0.3, 0], [-0.35, 0.05, -0.2, 0], [-0.23, 0.08, 0.5, 0], [-0.43, -0.07, -0.4, 0], [-0.29, -0.06, 0.2, 0], [-0.36, 0.0, 1.2, 0.05]] as const) good(r, 'croissant', x, 0.05 + lift, z, t, 1.0);
  const cups = ['cream', 'pink', 'cocoa', 'mint', 'pink', 'cream'] as const;
  cups.forEach((kind, i) => good(r, kind, -0.02 + (i % 3) * 0.17, 0.036, i < 3 ? 0.09 : -0.07, i, 0.56));
  good(r, 'ring', 0.5, 0.036, 0.0, 0.4, 0.82);
  for (let i = 0; i < 5; i++) good(r, 'star', -0.53 + (i % 3) * 0.13 + (i > 2 ? 0.06 : 0), y + 0.004, i > 2 ? -0.11 : 0.0, i * 0.5, 0.95);
  for (let i = 0; i < 4; i++) good(r, 'pretzel', -0.08 + i * 0.145, y + 0.03, -0.06, 0.15 * (i % 2), 0.62, { rx: -1.15 });
  good(r, 'cream', 0.52, y + 0.004, -0.05, 0, 0.5);
}

/** Wall of bread along X, facing +Z: a green cupboard below, three deep boards above. Origin on the floor at the wall. */
export function breadShelves(r: Room, w: number): void {
  const { b, dice } = r, h = 0.84, d = 0.4;
  b.use('paint', FOREST);
  box(b, 0, h / 2, d / 2, w, h, d, 0.014, 8);
  b.use('timber', HONEY.top);
  box(b, 0, h + 0.022, d / 2 + 0.015, w + 0.06, 0.05, d + 0.05, 0.016, 10);
  for (const s of [-1, 1]) {
    panel(b, (s * w) / 4, h / 2 + 0.02, w / 2 - 0.05, h - 0.12, d + 0.006, FOREST);
    knob(b, s * 0.06, h * 0.6, d + 0.02);
  }
  const top = 2.5, deep = 0.3, levels = [1.3, 1.68, 2.06];
  b.use('timber', HONEY.panel, 0.62);
  box(b, 0, (h + top) / 2, 0.02, w - 0.04, top - h, 0.03, 0.004, 6);
  for (const x of [-w / 2 + 0.03, w / 2 - 0.03]) {
    b.use('timber', HONEY.beam);
    beam(b, [x, h, deep / 2], [x, top, deep / 2], 0.05, deep, { bevel: 0.014, seg: 8, up: [0, 0, 1] });
  }
  for (const y of levels) {
    b.use('timber', HONEY.top, dice.range(0.9, 1.08));
    box(b, 0, y - 0.018, deep / 2, w - 0.08, 0.036, deep, 0.01, 10);
  }
  // Cornice with a scalloped board.
  b.use('timber', HONEY.beam, 1.05);
  box(b, 0, top + 0.02, deep / 2 + 0.01, w + 0.1, 0.06, deep + 0.08, 0.018, 8);
  const scallops = 8, lace: Point2[] = [];
  for (let i = 0; i < scallops; i++) for (let k = 0; k < 5; k++) {
    const t = k / 5;
    lace.push([-w / 2 + (w * (i + t)) / scallops, -0.05 - 0.035 * Math.sin(t * Math.PI)]);
  }
  lace.push([w / 2, -0.05], [w / 2, 0.02], [-w / 2, 0.02]);
  b.at({ y: top - 0.005, z: deep + 0.012 }, () => extrude(b, lace, 0.022, 0.005));

  const half = w / 2 - 0.09;
  // Working surface: loaves cooling in a heap, and long ones standing in a basket.
  b.at({ x: -half + 0.1, y: h + 0.047, z: 0.22, s: 0.98 }, () => basket(b, dice));
  for (const [x, z, t, lift] of [[-0.24, 0.24, 0.2, 0], [0.04, 0.26, -0.15, 0], [-0.1, 0.12, 0.1, 0.0], [-0.1, 0.22, 0.5, 0.115]] as const) good(r, 'boule', x, h + 0.047 + lift, z, t, 0.92);
  for (const [x, z, t, lift] of [[0.42, 0.26, 0.2, 0], [0.4, 0.14, 0.1, 0], [0.41, 0.2, -0.1, 0.11]] as const) good(r, 'loaf', x, h + 0.047 + lift, z, t, 1);
  // First board: round loaves on edge, showing their cuts.
  for (let i = 0; i < 5; i++) good(r, 'boule', -half + 0.13 + i * ((2 * half - 0.26) / 4), levels[0] + 0.085, 0.13, dice.spread(0.5), 0.96, { rx: 0.72 + dice.spread(0.08) });
  // Second: pretzels leaning on the wall, cakes between them.
  const row = ['pretzel', 'ring', 'pretzel', 'cream', 'pink', 'pretzel'] as const;
  row.forEach((kind, i) => {
    const x = -half + 0.12 + i * ((2 * half - 0.24) / 5);
    if (kind === 'pretzel') good(r, kind, x, levels[1] + 0.135, 0.12, 0, 1, { rx: -0.24, rz: dice.spread(0.12) });
    else good(r, kind, x, levels[1], 0.16, dice.range(0, 6), kind === 'ring' ? 0.8 : 0.78);
  });
  // Top: long loaves in a stack and stoneware jars.
  for (const [x, z, lift, t] of [[-0.32, 0.2, 0, 0.03], [-0.34, 0.1, 0, -0.04], [-0.33, 0.15, 0.078, 0.02]] as const) good(r, 'long', x, levels[2] + lift, z, t, 1);
  const jars = [['#c9b28c', 0.075, 0.2], [FOREST, 0.062, 0.16], [CREAM, 0.07, 0.18], [COPPER, 0.055, 0.13]] as const;
  jars.forEach(([color, q, tall], i) => b.at({ x: 0.08 + i * 0.16, y: levels[2], z: 0.15 }, () => {
    b.use('glass', color);
    lathe(b, [[q * 0.86, 0], [q, 0.02], [q, tall * 0.72], [q * 0.74, tall * 0.88], [q * 0.76, tall * 0.94]], { segments: 26, crease: 0.9 });
    b.use('timber', '#a9774a');
    lathe(b, [[q * 0.8, tall * 0.92], [q * 0.8, tall], [q * 0.2, tall * 1.04], [q * 0.16, tall * 1.14], [0, tall * 1.16]], { segments: 20, crease: 0.7 });
  }));
}

/** Domed brick oven facing +Z, a fire of coals in its mouth. Origin on the floor under its middle. */
export function oven(r: Room): void {
  const { b, dice, embers } = r, q = 0.76, base = 0.86;
  // Drum of single bricks up to the shelf.
  const rows = 7, around = 15;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < around; i++) {
      const a = ((i + (row % 2) * 0.5) / around) * Math.PI * 2;
      if (Math.cos(a) < -0.35) continue;
      b.use('plaster', dice.pick(['#c98a68', '#b8765a', '#d29a76', '#ad6a52']), dice.range(0.85, 1.15));
      b.at({ x: Math.sin(a) * (q - 0.05), y: (base * (row + 0.5)) / rows, z: Math.cos(a) * (q - 0.05), ry: a + dice.spread(0.02) }, () => pillow(b, (q * 2 * Math.PI) / around - 0.018, base / rows - 0.014, 0.12, 4));
    }
  }
  b.use('plaster', '#8a7560', 0.6);
  lathe(b, [[q - 0.045, 0], [q - 0.045, base]], { segments: 30 });
  b.use('stone', HEARTH.light);
  lathe(b, [[q + 0.02, base - 0.01], [q + 0.05, base + 0.012], [q + 0.05, base + 0.055], [q + 0.02, base + 0.075], [0, base + 0.076]], { segments: 44, crease: 0.7 });
  const y = base + 0.075;
  // The dome, laid in rings of bricks under a thin wash of lime.
  const rings = 7, dome = 0.76;
  for (let k = 0; k < rings; k++) {
    const e = ((k + 0.5) / rings) * (Math.PI / 2) * 0.96, rad = Math.cos(e) * (q - 0.02), n = Math.max(5, Math.round((rad * 2 * Math.PI) / 0.27));
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) * 0.5) / n) * Math.PI * 2;
      if (k < 3 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.42) continue;
      b.use('plaster', dice.pick(['#d6a582', '#c58a6a', '#dcb08c', '#bb7a5e', '#e0c4a2']), dice.range(0.88, 1.12));
      b.at({ y, ry: a }, () => b.at({ y: Math.sin(e) * dome, z: rad, rx: -e }, () => pillow(b, (rad * 2 * Math.PI) / n - 0.012, (dome * Math.PI * 0.5) / rings - 0.008, 0.12, 4)));
    }
  }
  b.use('plaster', '#a98d72', 0.75);
  const shell = Array.from({ length: 10 }, (_, i): Point2 => [Math.cos((i / 9) * Math.PI * 0.5) * (q - 0.05), y + Math.sin((i / 9) * Math.PI * 0.5) * (dome - 0.03)]);
  lathe(b, shell.slice(0, 5), { segments: 32, crease: 9, from: 0.4, to: Math.PI * 2 - 0.4 });
  lathe(b, shell.slice(4), { segments: 36, crease: 9 });

  // Mouth: a porch of wedge bricks around the glow.
  const mw = 0.27, spring = 0.16, rise = 0.21, z = q + 0.08;
  b.use('plaster', '#8a7560', 0.55);
  const inner = arc(0, spring, mw, Math.PI, 0, 12, rise), outer = arc(0, spring, mw + 0.12, 0, Math.PI, 12, rise + 0.12);
  b.at({ y, z: z - 0.17 }, () => extrude(b, [[-mw - 0.12, 0], [-mw, 0], ...inner, [mw, 0], [mw + 0.12, 0], ...outer], 0.32, 0.008));
  for (let i = 0; i < 9; i++) {
    const a = Math.PI - ((i + 0.5) / 9) * Math.PI;
    b.use('plaster', dice.pick(['#c98a68', '#b8765a', '#d6a07c']), i === 4 ? 1.2 : dice.range(0.9, 1.1));
    b.at({ x: Math.cos(a) * (mw + 0.065), y: y + spring + Math.sin(a) * (rise + 0.065), z: z - 0.03, rz: Math.atan2(Math.sin(a) * mw, Math.cos(a) * rise) - Math.PI / 2 }, () => pillow(b, 0.118, 0.135, 0.13, 4));
  }
  for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
    b.use('plaster', dice.pick(['#c98a68', '#b8765a']), dice.range(0.9, 1.1));
    b.at({ x: s * (mw + 0.065), y: y + 0.045 + k * 0.08, z: z - 0.03 }, () => pillow(b, 0.13, 0.076, 0.13, 4));
  }
  // Inside: a vault that glows towards the back.
  const lit = r.lit;
  lit.use('paint');
  const [hr, hg, hb] = light('#ff8a34', 1);
  b.use('coal', '#2a1a12');
  lit.at({ y, z: z - 0.32 }, () => surface(lit, 17, 6, (i, j, out) => {
    const a = Math.PI - (i / 16) * Math.PI, t = j / 5;
    out[0] = Math.cos(a) * mw * 1.02;
    out[1] = t === 0 ? 0 : Math.max(0, (spring + Math.sin(a) * rise) * t);
    out[2] = -0.02;
  }, { shade: (_, j) => { const f = 1.5 * (1 - j / 6) ** 1.5; lit.rgb(hr * f, hg * f * (1 - j * 0.07), hb * f); return 1; } }));
  embers.use('paint');
  for (let i = 0; i < 26; i++) {
    embers.rgb(...light('#ff7a2a', dice.range(1.4, 3)));
    embers.at({ x: dice.spread(mw * 0.8), y: y + 0.02, z: z - 0.24 + dice.range(-0.04, 0.05) }, () => ball(embers, 0, 0, 0, dice.range(0.016, 0.034), 7, 5, 0.75));
  }
  // A low flame at the back of the vault.
  for (const [x, tall, wide] of [[-0.1, 0.2, 0.05], [0.0, 0.26, 0.062], [0.1, 0.19, 0.05], [0.02, 0.15, 0.034]] as const) {
    r.candles.push({ position: b.toWorld(x, y + 0.02, z - 0.26), height: tall, radius: wide, heat: wide < 0.04 ? 0.9 : 0.35, sway: 0.7 });
  }
  // Two loaves on the edge of the heat, and the iron door leaning open.
  good(r, 'boule', -0.1, y + 0.005, z - 0.15, 0.4, 0.62);
  good(r, 'boule', 0.09, y + 0.005, z - 0.13, 1.9, 0.6);
  b.use('coal', '#322b28');
  b.at({ x: mw + 0.13, y, z: z + 0.04, ry: 1.2 }, () => {
    extrude(b, [[0, 0.01], [0.25, 0.01], [0.25, 0.2], [0.2, 0.32], [0.1, 0.36], [0, 0.36]], 0.022, 0.006);
    b.use('glass', GOLD);
    ball(b, 0.2, 0.18, 0.025, 0.018, 10, 7);
  });
  // Flue up through the ceiling.
  for (let k = 0; k < 18; k++) {
    const py = y + dome - 0.06 + k * 0.1175;
    const brick = (x: number, z: number, w: number, ry: number) => {
      b.use('plaster', dice.pick(['#c98a68', '#b8765a', '#d29a76']), dice.range(0.8, 1.05));
      b.at({ x, y: py, z, ry }, () => pillow(b, w, 0.105, 0.08, 4));
    };
    // Bond: one long brick over two short ones.
    if (k % 2) brick(0, 0.04, 0.39, 0);
    else for (const s of [-1, 1]) brick(s * 0.1, 0.04, 0.19, 0);
    for (const s of [-1, 1]) brick(s * 0.205, -0.13, 0.32, (s * Math.PI) / 2);
  }
  b.use('plaster', '#8a7560', 0.6);
  box(b, 0, y + dome + 0.95, -0.15, 0.4, 2.3, 0.36, 0.01, 6);
  // Peels: long wooden shovels leaning beside the dome.
  for (const [x, lean] of [[0.96, 0.08], [1.08, 0.02]] as const) {
    b.at({ x, y: 0.02, z: 0.02, rz: lean, rx: -0.1 }, () => {
      b.use('timber', '#c79a62');
      beam(b, [0, 0, 0], [0, 1.45, 0], 0.03, 0.03, { bevel: 0.01, seg: 6 });
      b.at({ y: 1.62 }, () => extrude(b, [[-0.03, -0.22], [0.03, -0.22], [0.13, -0.1], [0.14, 0.12], [0.1, 0.2], [-0.1, 0.2], [-0.14, 0.12], [-0.13, -0.1]], 0.02, 0.006));
    });
  }
}

/** Heavy table along X, floured from work, with dough, pin, bowl and cutters. Origin on the floor. */
export function doughTable(r: Room, w: number, d: number): void {
  const { b, dice } = r, h = 0.8;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.use('timber', HONEY.beam, dice.range(0.9, 1.05));
    b.at({ x: sx * (w / 2 - 0.09), z: sz * (d / 2 - 0.09) }, () => lathe(b, [[0.035, 0], [0.045, 0.02], [0.03, 0.06], [0.05, 0.2], [0.055, 0.32], [0.032, 0.42], [0.05, 0.46], [0.05, h - 0.17]], { segments: 18, crease: 9, grainUp: true }));
    box(b, sx * (w / 2 - 0.09), h - 0.12, sz * (d / 2 - 0.09), 0.1, 0.15, 0.1, 0.012);
  }
  b.use('timber', HONEY.panel, 0.9);
  for (const s of [-1, 1]) {
    box(b, 0, h - 0.12, s * (d / 2 - 0.09), w - 0.24, 0.12, 0.03, 0.008, 6);
    box(b, s * (w / 2 - 0.09), h - 0.12, 0, 0.03, 0.12, d - 0.24, 0.008, 4);
  }
  box(b, 0, 0.2, 0, w - 0.2, 0.03, d - 0.24, 0.008, 6);
  for (let i = 0; i < 4; i++) {
    b.use('timber', HONEY.top, dice.range(0.9, 1.12));
    box(b, dice.spread(0.008), h - 0.022, -d / 2 + (d * (i + 0.5)) / 4, w, 0.052, d / 4 - 0.003, 0.012, 9);
  }
  const top = h + 0.004;
  // Flour, thick in the middle and thrown to one side.
  const [fr, fg, fb] = linearRgb('#f7efdf');
  for (const [x, z, q] of [[-0.02, 0.04, 0.3], [0.36, 0.14, 0.13], [-0.4, -0.12, 0.12]] as const) {
    b.use('plaster');
    surface(b, 31, 5, (i, j, out) => {
      const a = (i / 30) * Math.PI * 2, t = 1 - j / 4, k = 0.62 + 0.72 * noise2(Math.cos(a) * 2.4 + x * 9, Math.sin(a) * 2.4 + z * 7, 41);
      out[0] = x + Math.cos(a) * q * t * k;
      out[1] = top + 0.0015 + 0.0045 * (1 - t);
      out[2] = z - Math.sin(a) * q * t * k * 0.8;
    }, { wrap: true, shade: () => { b.rgb(fr, fg, fb); return 1; } });
  }
  // Dough: one piece under the pin, three balls resting.
  b.use('plaster', '#f0d9ae');
  surface(b, 27, 6, (i, j, out) => {
    const a = (i / 26) * Math.PI * 2, t = 1 - j / 5, k = 1 + 0.07 * Math.sin(a * 3 + 1);
    out[0] = -0.06 + Math.cos(a) * 0.22 * t * k;
    out[1] = top + 0.004 + 0.026 * Math.cos((Math.PI / 2) * t ** 4);
    out[2] = 0.07 - Math.sin(a) * 0.15 * t * k;
  }, { wrap: true });
  for (const [x, z, s] of [[0.32, -0.14, 0.075], [0.47, -0.04, 0.066], [0.42, -0.2, 0.06]] as const) ball(b, x, top + s * 0.62, z, s, 20, 12, 0.72);
  b.at({ x: -0.03, y: top + 0.068, z: 0.1, ry: 0.5, rz: Math.PI / 2 }, () => {
    b.use('timber', '#cfa06a');
    lathe(b, [[0.03, -0.17], [0.037, -0.155], [0.037, 0.155], [0.03, 0.17]], { segments: 22, crease: 0.9, grainUp: true });
    for (const s of [-1, 1]) {
      b.use('timber', '#a4703c');
      b.at({ rz: s > 0 ? 0 : Math.PI, y: s * 0.17 }, () => lathe(b, [[0.012, 0], [0.012, 0.015], [0.02, 0.035], [0.019, 0.075], [0.01, 0.092], [0, 0.095]], { segments: 14, crease: 9 }));
    }
  });
  // Mixing bowl with a spoon, a copper scoop, cutters and a tray of stars.
  b.at({ x: -0.5, y: top, z: 0.14 }, () => {
    b.use('glass', '#efe4cc');
    lathe(b, [[0.07, 0], [0.075, 0.012], [0.13, 0.08], [0.158, 0.14], [0.166, 0.146], [0.16, 0.15], [0.15, 0.142], [0.12, 0.08], [0.06, 0.03], [0, 0.026]], { segments: 36, crease: 0.9 });
    b.use('glass', '#3c6b8f');
    lathe(b, [[0.146, 0.108], [0.151, 0.113], [0.156, 0.126], [0.152, 0.128]], { segments: 36, crease: 9 });
    b.use('plaster', '#f0d9ae');
    ball(b, 0, 0.085, 0, 0.118, 22, 12, 0.6);
    b.use('timber', '#b9854c');
    beam(b, [0.03, 0.09, 0.02], [0.15, 0.31, 0.08], 0.018, 0.018, { bevel: 0.006 });
  });
  b.at({ x: 0.52, y: top, z: 0.18 }, () => tray(b, 0.3, 0.24));
  for (let i = 0; i < 6; i++) good(r, 'star', 0.42 + (i % 3) * 0.1, top + 0.016, 0.13 + (i > 2 ? 0.1 : 0), i * 0.7, 0.72);
  b.use('glass', COPPER);
  for (const [x, z, n] of [[0.2, 0.26, 5], [0.12, -0.2, 6]] as const) {
    tube(b, Array.from({ length: n * 6 }, (_, i) => {
      const a = (i / (n * 6)) * Math.PI * 2, q = 0.036 * (1 + 0.24 * Math.cos(a * n));
      return [x + Math.cos(a) * q, top + 0.014, z + Math.sin(a) * q] as const;
    }), 0.0035, 5, true);
  }
  // Below: pans and a crock on the lower board.
  b.at({ x: -0.35, y: 0.215 }, () => { b.use('glass', '#a8744a'); lathe(b, [[0.1, 0], [0.135, 0.04], [0.14, 0.2], [0.11, 0.25], [0.12, 0.27], [0.1, 0.27], [0, 0.26]], { segments: 28, crease: 0.9 }); });
  b.at({ x: 0.28, y: 0.215 }, () => { b.use('glass', COPPER, 0.9); for (let i = 0; i < 3; i++) b.at({ y: i * 0.05 }, () => lathe(b, [[0.13 - i * 0.016, 0], [0.15 - i * 0.016, 0.07], [0.143 - i * 0.016, 0.07], [0, 0.01]], { segments: 28, crease: 0.9 })); });
}

const soft = (profile: readonly Point2[]): Point2[] => curve(profile.map(([q, y]) => [q, y, 0] as const), 3).map(([q, y]): Point2 => [Math.max(0, q), y]);

/** Linen sack of flour, open and rolled down or tied with cord. */
export function sack(b: Builder, dice: Dice, size: number, open: boolean): void {
  const seed = dice.range(0, 9), fold = (a: number, y: number) => 1 + 0.045 * Math.sin(a * 7 + seed + y * 9) * Math.min(1, y * 3) + 0.05 * Math.sin(a * 2 + seed * 2);
  b.at({ s: size }, () => {
    b.use('cloth', dice.pick(['#d9c39a', '#cdb48a', '#e0cda6']));
    if (open) {
      lathe(b, soft([[0.19, 0], [0.255, 0.04], [0.27, 0.16], [0.255, 0.32], [0.235, 0.42], [0.262, 0.46], [0.272, 0.5], [0.25, 0.525], [0.22, 0.515], [0.205, 0.47]]), { segments: 40, crease: 9, shape: fold });
      b.use('plaster', '#f6eddb');
      surface(b, 25, 6, (i, j, out) => {
        const a = (i / 24) * Math.PI * 2, t = 1 - j / 5;
        out[0] = Math.cos(a) * 0.225 * t;
        out[1] = 0.465 + 0.07 * (1 - t * t) + 0.012 * Math.sin(a * 3 + seed) * t;
        out[2] = -Math.sin(a) * 0.225 * t;
      }, { wrap: true });
      b.use('timber', '#b9854c');
      beam(b, [0.04, 0.5, 0.02], [0.17, 0.72, 0.09], 0.026, 0.026, { bevel: 0.009 });
      return;
    }
    lathe(b, soft([[0.19, 0], [0.26, 0.05], [0.275, 0.2], [0.25, 0.38], [0.16, 0.52], [0.07, 0.575], [0.055, 0.6], [0.1, 0.66], [0.13, 0.7], [0.09, 0.69], [0, 0.65]]), { segments: 40, crease: 9, shape: fold });
    b.use('cloth', RUBY);
    tube(b, Array.from({ length: 16 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * 0.066, 0.592, Math.sin((i / 16) * Math.PI * 2) * 0.066] as const), 0.013, 6, true);
    bow(b, 0, 0.59, 0.075, 0.07, RUBY);
  });
}

/** Rail on two chains along X with copper pans, ladles and bundles of dried herbs. Origin where it hangs. */
export function potRail(r: Room, w: number, drop: number): void {
  const { b, dice } = r;
  b.use('coal', '#3a302a');
  for (const s of [-1, 1]) tube(b, [[s * w * 0.42, drop, 0], [s * w * 0.42, 0, 0]], 0.007, 5);
  b.use('timber', HONEY.beam);
  beam(b, [-w / 2, 0, 0], [w / 2, 0, 0], 0.06, 0.06, { bevel: 0.018, seg: 8 });
  const hook = (x: number, draw: () => void) => b.at({ x, z: 0.0 }, () => {
    b.use('coal', '#3a302a');
    tube(b, curve([[0, 0.04, 0], [0, 0.04, 0.036], [0, -0.05, 0.036], [0, -0.075, 0.02], [0, -0.06, 0.0]], 3), 0.0045, 5);
    b.at({ y: -0.07, z: 0.03, ry: dice.spread(0.5), rz: dice.spread(0.06) }, draw);
  });
  const pan = (q: number, deep: number, color: string) => {
    b.use('coal', '#4a3a30');
    beam(b, [0, 0.0, 0], [0, -0.17, 0], 0.02, 0.01, { bevel: 0.003 });
    b.use('glass', color);
    b.at({ y: -0.17 - q, rx: Math.PI / 2 }, () => {
      lathe(b, [[0, -deep / 2], [q * 0.86, -deep / 2], [q * 0.96, -deep * 0.3], [q, deep / 2], [q * 0.95, deep / 2], [q * 0.88, -deep * 0.25]], { segments: 36, crease: 0.9 });
      // The bottom is dished and has darkened over the fire, ring by ring.
      for (const [from, to, tone] of [[0.88, 0.62, 0.62], [0.62, 0.34, 0.5], [0.34, 0, 0.42]] as const) {
        b.use('glass', color, tone);
        lathe(b, [[q * from, -deep * (0.25 + (0.88 - from) * 0.14)], [q * to, -deep * (0.25 + (0.88 - to) * 0.14)]], { segments: 36, crease: 9 });
      }
    });
  };
  const herbs = (tone: string, bloom: string | null) => {
    b.use('cloth', RUBY);
    lathe(b, [[0.016, -0.03], [0.02, -0.02], [0.016, -0.005]], { segments: 10, crease: 9 });
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, lean = dice.range(0.02, 0.3);
      b.use('pine', tone, dice.range(0.9, 1.5));
      b.at({ y: -0.01, ry: a, rx: Math.PI / 2 - lean }, () => spray(b, dice.range(0.2, 0.31), 0.034, 7));
      if (!bloom) continue;
      b.use('paint', bloom, dice.range(0.9, 1.2));
      const l = dice.range(0.22, 0.3);
      ball(b, Math.sin(a) * Math.sin(lean) * l, -Math.cos(lean) * l, Math.cos(a) * Math.sin(lean) * l, 0.013, 7, 5, 1.4);
    }
  };
  const garlic = () => {
    for (let i = 0; i < 9; i++) {
      b.use('plaster', '#e2d2b4', dice.range(0.88, 1.05));
      const a = i * 2.1;
      b.at({ x: Math.sin(a) * 0.036, y: -0.06 - i * 0.034, z: Math.cos(a) * 0.036 }, () => lathe(b, [[0, -0.024], [0.026, -0.012], [0.03, 0.004], [0.014, 0.022], [0.004, 0.034]], { segments: 12, crease: 9, shape: (t) => 1 + 0.06 * Math.cos(t * 6) }));
    }
  };
  const items: (() => void)[] = [
    garlic, () => herbs('#6f7f3f', null), () => pan(0.105, 0.09, '#d07a42'), () => herbs('#75804e', '#8f78b0'), () => pan(0.085, 0.07, COPPER), () => pan(0.13, 0.06, COPPER),
    () => herbs('#8a7a3c', '#d6a441'), () => pan(0.12, 0.05, '#b85f30'),
  ];
  items.forEach((draw, i) => hook(-w * 0.44 + (w * 0.88 * i) / (items.length - 1), draw));
}

/** Tall dresser with plates standing in it, along X, facing +Z. */
export function dresser(r: Room, w: number): void {
  const { b, dice } = r, h = 0.86, d = 0.42;
  b.use('paint', FOREST);
  box(b, 0, h / 2 + 0.03, d / 2, w, h - 0.06, d, 0.014, 8);
  b.use('timber', HONEY.top);
  box(b, 0, h + 0.022, d / 2 + 0.012, w + 0.05, 0.048, d + 0.05, 0.015, 8);
  for (const s of [-1, 1]) {
    panel(b, (s * w) / 4, h * 0.36, w / 2 - 0.05, h * 0.56, d + 0.006, FOREST);
    panel(b, (s * w) / 4, h * 0.82, w / 2 - 0.05, h * 0.26, d + 0.006, FOREST);
    knob(b, s * 0.05, h * 0.4, d + 0.02, 0.016);
    knob(b, (s * w) / 4, h * 0.82, d + 0.026, 0.016);
  }
  const top = 2.02, deep = 0.24;
  b.use('timber', HONEY.panel, 0.6);
  box(b, 0, (h + top) / 2, 0.02, w - 0.05, top - h, 0.03, 0.004, 5);
  b.use('timber', HONEY.beam);
  for (const s of [-1, 1]) beam(b, [s * (w / 2 - 0.03), h, deep / 2], [s * (w / 2 - 0.03), top, deep / 2], 0.045, deep, { bevel: 0.012, seg: 6, up: [0, 0, 1] });
  box(b, 0, top + 0.02, deep / 2 + 0.01, w + 0.08, 0.055, deep + 0.07, 0.016, 6);
  for (const y of [1.28, 1.66]) {
    b.use('timber', HONEY.top, dice.range(0.9, 1.05));
    box(b, 0, y - 0.015, deep / 2, w - 0.08, 0.03, deep, 0.008, 6);
    // Plates lean on the back board behind a thin rail.
    b.use('glass', GOLD, 0.9);
    tube(b, [[-w / 2 + 0.05, y + 0.05, deep - 0.02], [w / 2 - 0.05, y + 0.05, deep - 0.02]], 0.005, 5);
    const n = 5;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.16 + (i * (w - 0.32)) / (n - 1), color = (i + (y > 1.5 ? 1 : 0)) % 2 ? '#3f6d8c' : RUBY;
      if (y > 1.5 && i % 2) { b.at({ x, y, z: 0.13, ry: 0.6 + i }, () => mug(b, i === 1 ? '#efe4cc' : FOREST)); continue; }
      b.at({ x, y: y + 0.115, z: 0.085, rx: Math.PI / 2 - 0.22 }, () => {
        b.use('glass', '#f0e6d0');
        lathe(b, [[0, 0], [0.06, 0.003], [0.075, 0.01], [0.112, 0.018], [0.114, 0.014], [0.06, -0.006], [0, -0.006]].reverse() as [number, number][], { segments: 30, crease: 0.9 });
        b.use('glass', color);
        lathe(b, [[0.106, 0.0185], [0.094, 0.0165]], { segments: 30 });
        lathe(b, [[0.03, 0.0035], [0.022, 0.0035]], { segments: 18 });
      });
    }
  }
  r.at({ x: 0.22, y: h + 0.047, z: 0.2 }, () => gingerbreadHouse(r));
  b.at({ x: -w / 2 + 0.2, y: h + 0.047, z: 0.2 }, () => { b.use('glass', '#efe4cc'); lathe(b, [[0.05, 0], [0.068, 0.02], [0.081, 0.045], [0.086, 0.075], [0.083, 0.105], [0.072, 0.135], [0.055, 0.158], [0.046, 0.175], [0.048, 0.19], [0.057, 0.203]], { segments: 30, crease: 9 }); });
  r.candle(-w / 2 + 0.42, h + 0.047, 0.2, 0.14, 0.032);
}
