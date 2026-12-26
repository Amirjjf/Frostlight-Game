import { Group, Mesh } from 'three';
import type { MaterialLibrary, Vec3 } from '../../contracts';
import { linearRgb, template, type Builder } from '../kit/builder';
import { blob, egg, melt, rod } from '../kit/blob';
import { clamp, noise2, smoothstep, type Dice } from '../kit/math';
import { ball, beam, box, curve, lathe, surface, tube } from '../kit/shapes';
import { resolveMaterial } from '../kit/instances';
import { FIR } from '../palette';
import { bough, type BoughStyle } from '../parts/fir';
import { bow } from '../parts/greenery';
import { gift } from '../parts/shop';
import { clockFace } from '../parts/signs';
import { treeLights } from './fairyLights';
import { mug } from './hearth';
import type { Room, RoomBulb } from './room';
import { CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';

/** What makes the bakery somebody's home: chair, rug, tree, presents, clock, coats and the cat. */

/** Round rug braided from rags, ring by ring. Lies on the floor and takes the shadows of the lamps. */
export function braidedRug(b: Builder, dice: Dice, radius: number): void {
  const rings = 15, w = radius / rings, colors = [RUBY, CREAM, RUBY, FOREST, '#c9974a', CREAM, FOREST, CREAM, RUBY, '#c9974a', CREAM, FOREST, CREAM, RUBY, '#8c2a30'];
  for (let k = 0; k < rings; k++) {
    const mid = w * (k + 0.5), n = Math.max(16, Math.round((mid * 2 * Math.PI) / 0.045)), twist = Math.round((mid * 2 * Math.PI) / 0.1), start = dice.range(0, 6);
    const [r0, g0, b0] = linearRgb(colors[k]), other = linearRgb(k % 3 === 1 ? '#d9b878' : k % 3 === 2 ? '#7e3a35' : '#e8cf9e');
    b.use('knit');
    surface(b, n + 1, 5, (i, j, out) => {
      const a = (i / n) * Math.PI * 2, t = (j / 4) * 2 - 1, braid = Math.cos(a * twist + start + t * 1.4);
      const q = Math.max(0, mid + t * w * 0.54);
      out[0] = Math.cos(a) * q;
      // The backing under each braid sits above even the ripple crests
      // of the meltwater on the floorboards (10 mm).
      out[1] = 0.016 + 0.017 * Math.sqrt(Math.max(0, 1 - t * t)) * (0.8 + 0.2 * braid);
      out[2] = Math.sin(a) * q;
    }, {
      wrap: true,
      uv: (i, j) => [(i / n) * mid * 6.283, (j / 4) * w],
      shade: (i, j) => {
        const a = (i / n) * Math.PI * 2, t = (j / 4) * 2 - 1, braid = Math.cos(a * twist + start + t * 1.4), k2 = smoothstep(0.55, 0.95, braid) * 0.55;
        b.rgb(r0 + (other[0] - r0) * k2, g0 + (other[1] - g0) * k2, b0 + (other[2] - b0) * k2);
        return (1 - 0.5 * Math.abs(t) ** 3) * (0.86 + 0.16 * braid);
      },
    });
  }
}

/** Stuffed form with full sides and round edges, as cushions and padded furniture have. */
export function stuffed(b: Builder, w: number, h: number, d: number, full = 0.42, seam = 0): void {
  const columns = 33, rows = 17, p = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
  surface(b, columns, rows, (i, j, out) => {
    const a = (-i / (columns - 1)) * Math.PI * 2, e = -Math.PI / 2 + (j / (rows - 1)) * Math.PI, c = p(Math.cos(e), full);
    out[0] = (p(Math.cos(a), full) * c * w) / 2;
    out[1] = (p(Math.sin(e), 0.75) * h) / 2;
    out[2] = (p(Math.sin(a), full) * c * d) / 2;
  }, { wrap: true, shade: (_, j) => 0.86 + 0.14 * Math.sin((j / (rows - 1)) * Math.PI) - (seam && j === rows >> 1 ? seam : 0) });
}

/** Wing chair in velvet with a knitted blanket over its arm. Origin on the floor, facing +Z. */
export function armchair(r: Room, cloth = '#35694f', cushion: string = RUBY): void {
  const { b, dice } = r;
  b.use('timber', '#7a4c2a');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at({ x: sx * 0.31, z: sz * 0.28, rz: sx * 0.12, rx: -sz * 0.12 }, () => lathe(b, [[0.018, 0], [0.028, 0.03], [0.022, 0.07], [0.036, 0.14], [0.03, 0.2]], { segments: 14, crease: 9 }));
  b.use('felt', cloth);
  b.at({ y: 0.28 }, () => stuffed(b, 0.84, 0.24, 0.78, 0.3));
  // Tall back, leaning, with wings that keep the draught off.
  b.at({ y: 0.82, z: -0.31, rx: -0.17 }, () => {
    stuffed(b, 0.76, 0.98, 0.22, 0.36);
    b.use('felt', cloth, 1.12);
    b.at({ z: 0.08, y: -0.02 }, () => stuffed(b, 0.6, 0.82, 0.16, 0.5));
    // Buttons draw the padding in.
    b.use('glass', GOLD);
    for (const [x, y] of [[-0.15, 0.2], [0.15, 0.2], [0, 0.04], [-0.15, -0.12], [0.15, -0.12]]) ball(b, x, y, 0.158, 0.013, 10, 6, 0.8);
  });
  for (const s of [-1, 1]) {
    b.use('felt', cloth);
    b.at({ x: s * 0.36, y: 0.93, z: -0.14, ry: s * -0.2, rx: -0.12 }, () => stuffed(b, 0.13, 0.62, 0.32, 0.6));
    // Rolled arms, their scrolls facing forward.
    b.at({ x: s * 0.38, y: 0.44, z: 0.02 }, () => stuffed(b, 0.17, 0.36, 0.76, 0.36));
    b.use('felt', cloth, 1.06);
    tube(b, [[s * 0.395, 0.62, -0.34], [s * 0.4, 0.62, 0.1], [s * 0.4, 0.61, 0.36], [s * 0.4, 0.608, 0.392]], (t) => (t > 0.97 ? 0.078 : 0.094), 20);
    b.use('glass', GOLD);
    ball(b, s * 0.4, 0.609, 0.4, 0.02, 12, 7, 1);
  }
  b.use('felt', cloth, 1.16);
  b.at({ y: 0.435, z: 0.06 }, () => stuffed(b, 0.6, 0.17, 0.66, 0.38, 0.2));
  // Ruby cushion, turned on its corner.
  b.at({ x: 0.1, y: 0.7, z: -0.09, rx: -0.32, rz: 0.5 }, () => { b.use('knit', cushion); stuffed(b, 0.37, 0.37, 0.15, 0.62); });
  blanket(b, dice);
}

/** Cream blanket with ruby and green bands, thrown over the right arm with a fringe on both ends. */
function blanket(b: Builder, dice: Dice): void {
  const profile = curve([[0.325, 0.6, 0], [0.318, 0.66, 0], [0.36, 0.726, 0], [0.44, 0.72, 0], [0.508, 0.64, 0], [0.525, 0.5, 0], [0.535, 0.34, 0], [0.55, 0.2, 0]], 4);
  const [cr, cg, cb] = linearRgb('#f3e6ca'), [rr, rg, rb] = linearRgb('#b2303a'), [gr, gg, gb] = linearRgb('#3f7a5c');
  const rows = 22, width = 0.52, seed = dice.range(0, 9);
  let length = 0;
  const run = profile.map((p, i) => (length += i ? Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]) : 0));
  const point = (i: number, v: number, out: number[]) => {
    const p = profile[i], q = profile[Math.min(profile.length - 1, i + 1)], o = profile[Math.max(0, i - 1)];
    const nx = -(q[1] - o[1]), ny = q[0] - o[0], l = Math.hypot(nx, ny) || 1;
    // Loose folds run down the outside and are pressed flat on the arm.
    const loose = smoothstep(0.45, 1, run[i] / length) + 0.4 * smoothstep(0.25, 0, run[i] / length);
    const wave = 0.022 * loose * Math.sin(v * 15 + seed + run[i] * 2) + 0.007 * noise2(v * 6 + seed, run[i] * 8, 51);
    out[0] = p[0] + (nx / l) * wave;
    out[1] = p[1] + (ny / l) * wave;
    out[2] = 0.05 + (v - 0.5) * width * (1 + 0.1 * loose) + 0.03 * Math.sin(run[i] * 3);
  };
  b.use('knit');
  for (const face of [1, -1]) {
    surface(b, profile.length, rows, (i, j, out) => {
      const row = face > 0 ? rows - 1 - j : j;
      point(i, row / (rows - 1), out);
      if (face < 0) out[1] -= 0.008;
    }, {
      uv: (i, j) => [(j / (rows - 1)) * width, run[i]],
      shade: (i) => {
        const t = run[i] / length, ruby = (t > 0.8 && t < 0.87) || (t > 0.93 && t < 0.95), green = t > 0.72 && t < 0.76;
        if (ruby) b.rgb(rr, rg, rb);
        else if (green) b.rgb(gr, gg, gb);
        else b.rgb(cr, cg, cb);
        return 1;
      },
    });
  }
  b.use('knit', '#f3e6ca');
  const out = [0, 0, 0];
  for (let k = 0; k < 17; k++) {
    point(profile.length - 1, (k + 0.3) / 17, out);
    const [x, y, z] = out, down = -0.055, away = 0.004;
    tube(b, [[x, y, z], [x + away * 0.5, y + down * 0.6, z + dice.spread(0.006)], [x + away, y + down, z + dice.spread(0.012)]], 0.0055, 4);
  }
}

/** Little round table with something warm to drink, a candle and a book. */
export function sideTable(r: Room): void {
  const { b } = r;
  b.use('timber', '#8a5730');
  lathe(b, [[0.15, 0], [0.16, 0.018], [0.05, 0.05], [0.022, 0.1], [0.036, 0.22], [0.024, 0.34], [0.03, 0.46], [0.06, 0.5]], { segments: 24, crease: 9 });
  b.use('timber', HONEY.top);
  lathe(b, [[0.21, 0.5], [0.24, 0.51], [0.243, 0.527], [0.235, 0.538], [0, 0.538]], { segments: 36, crease: 0.8, grainUp: true });
  b.at({ x: 0.07, y: 0.54, z: 0.1, ry: 2.2 }, () => {
    mug(b, '#f0e4cb');
    b.use('plaster', '#5b3422');
    lathe(b, [[0.036, 0.072], [0, 0.073]], { segments: 16 });
    b.use('paint', '#f8efdd');
    for (const [x, z] of [[-0.01, 0.008], [0.013, -0.006], [0.0, -0.016]]) ball(b, x, 0.077, z, 0.01, 8, 5, 0.8);
  });
  b.at({ x: -0.04, y: 0.54, z: -0.06, ry: 0.5 }, () => {
    b.use('cloth', RUBY);
    box(b, 0, 0.004, 0, 0.17, 0.008, 0.125, 0.003);
    box(b, 0, 0.04, 0, 0.17, 0.008, 0.125, 0.003);
    b.use('paint', '#efe0c0');
    box(b, 0.004, 0.022, 0, 0.158, 0.028, 0.115, 0.002);
    b.use('glass', FOREST);
    b.at({ y: 0.046, ry: 0.35 }, () => box(b, 0, 0.012, 0, 0.14, 0.024, 0.1, 0.004));
  });
  r.candle(-0.12, 0.54, 0.09, 0.15, 0.03);
}

const DRY: BoughStyle = { pairs: 5, teeth: 8, snow: 'none', reach: 0.52, lead: { width: 0.09, teeth: 15 }, slim: 0.24 };

/** Small fir brought in from the wood, `h` metres tall in its basket, with bulbs, baubles and a straw star. */
export function indoorTree(r: Room, h: number, spread: number): void {
  const { b, dice, lit } = r;
  for (let k = 0; k < 5; k++) {
    b.use('timber', k % 2 ? '#b88552' : '#99693c');
    lathe(b, [[0.16 + k * 0.012, k * 0.055], [0.182 + k * 0.012, k * 0.055 + 0.0275], [0.168 + k * 0.012, k * 0.055 + 0.055]], { segments: 36, crease: 9, shape: (a) => 1 + 0.03 * Math.cos(a * 18 + (k % 2) * Math.PI) });
  }
  b.use('cloth', RUBY);
  lathe(b, [[0.222, 0.2], [0.23, 0.215], [0.232, 0.245], [0.222, 0.26]], { segments: 36, crease: 9 });
  bow(b, 0, 0.23, 0.235, 0.12, RUBY);
  b.use('bark', '#6a4a35');
  lathe(b, [[0.21, 0.26], [0, 0.275]], { segments: 18 });
  lathe(b, [[0.034, 0.2], [0.022, h * 0.6], [0.006, h * 0.97]], { segments: 9, crease: 9 });
  b.use('pine', FIR.deep, 0.55);
  lathe(b, [[0.03, 0.36], [spread * 0.2, 0.46], [spread * 0.14, h * 0.5], [spread * 0.06, h * 0.75], [0, h * 0.92]], { segments: 14, crease: 9 });
  const tiers = 19, y0 = 0.36;
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 0.4), y = y0 + (h - y0 - 0.05) * f ** 0.95, reach = spread * (1 - f) ** 0.84 + 0.05, count = Math.max(5, Math.round(11 - f * 6));
    for (let i = 0; i < count; i++) {
      const a = k * 2.4 + ((i + dice.spread(0.22)) / count) * Math.PI * 2, kind = Math.floor(dice.next() * 3);
      r.put(`bough-${kind}`, (m) => bough(m, dice, DRY, 1.75), { y: y + dice.spread(0.012), ry: a, rx: 0.24 - f * 0.85 + dice.spread(0.08), rz: dice.spread(0.16), s: reach * (k % 2 ? 0.84 : 1) * dice.range(0.88, 1.12) });
    }
  }
  const outline = (f: number) => (spread * (1 - f) ** 0.84 + 0.05) * 0.93;
  treeLights(r, y0, h - 0.06, outline);
  const bulbs: readonly RoomBulb[] = ['gold', 'gold', 'ruby', 'gold'];
  for (let i = 0; i < 54; i++) {
    const f = ((i + 0.5) / 54) ** 1.15, a = i * 2.399, q = outline(f) * dice.range(0.88, 1.0);
    r.bulb(Math.sin(a) * q, y0 + (h - y0 - 0.06) * f - 0.02, Math.cos(a) * q, bulbs[i % bulbs.length], 0.0175);
  }
  // Baubles and little gingerbread hearts hang below the boughs.
  for (let i = 0; i < 26; i++) {
    const f = ((i + 0.5) / 26) ** 1.25 * 0.9, a = i * 2.399 + 1.1, q = outline(f) * 1.0, x = Math.sin(a) * q, y = y0 + (h - y0) * f - 0.07, z = Math.cos(a) * q, s = 0.034 - f * 0.01;
    b.use('glass', [RUBY, GOLD, '#c0303c', '#e9dcc0', GOLD][i % 5]);
    ball(b, x, y, z, s, 16, 11);
    b.use('glass', GOLD);
    b.at({ x, y: y + s * 0.95, z }, () => lathe(b, [[s * 0.3, 0], [s * 0.3, s * 0.3], [0, s * 0.34]], { segments: 8 }));
  }
  // A string of wooden beads winds down the tree.
  b.use('paint', '#c8323c');
  for (let i = 0; i < 88; i++) {
    const f = i / 88, a = f * Math.PI * 9, q = outline(f) * (0.94 + 0.03 * Math.sin(i * 0.9));
    ball(b, Math.sin(a) * q, y0 + (h - y0 - 0.08) * f + 0.018 * Math.sin(i * 0.63), Math.cos(a) * q, 0.0085, 6, 4);
  }
  // Star.
  r.shine('#ffd27a', 2.1);
  const c = h + 0.05;
  for (const face of [1, -1]) {
    const heart = lit.v(0, c, 0.03 * face, 0, 0, face, 0, 0);
    const point = (i: number) => {
      const a = (i / 10) * Math.PI * 2, q = i % 2 ? 0.042 : 0.105;
      return lit.v(Math.sin(a) * q, c + Math.cos(a) * q, 0, Math.sin(a) * 0.5, Math.cos(a) * 0.5, face, 0, 0);
    };
    for (let i = 0; i < 10; i++) {
      const p = point(i), q = point(i + 1);
      if (face > 0) lit.tri(heart, q, p);
      else lit.tri(heart, p, q);
    }
  }
}

export function presents(r: Room, list: readonly (readonly [x: number, z: number, size: number, wrap: readonly [string, string], y?: number])[]): void {
  for (const [x, z, size, wrap, y = 0] of list) gift(r, x, y, z, size, wrap);
}

/** Wall clock in a carved case, facing +Z. The pendulum below it is a part of its own. */
export function wallClock(b: Builder): void {
  b.use('timber', '#7d4d29');
  box(b, 0, -0.02, 0.05, 0.36, 0.42, 0.1, 0.016, 3);
  b.use('timber', '#8f5a31');
  for (const s of [-1, 1]) {
    // Pitched roof with carved ends.
    b.at({ x: s * 0.115, y: 0.255, z: 0.06, rz: -s * 0.62 }, () => box(b, 0, 0, 0, 0.32, 0.03, 0.17, 0.008, 3));
    b.use('timber', HONEY.beam);
    b.at({ x: s * 0.19, y: 0.02, z: 0.1 }, () => lathe(b, [[0.014, -0.2], [0.02, -0.18], [0.012, -0.1], [0.018, 0], [0.012, 0.1], [0.02, 0.16]], { segments: 12, crease: 9 }));
  }
  b.use('timber', '#7d4d29');
  box(b, 0, -0.27, 0.05, 0.3, 0.06, 0.09, 0.014);
  b.use('glass', GOLD);
  b.at({ y: 0.01, z: 0.1, rx: Math.PI / 2 }, () => lathe(b, [[0.15, 0], [0.15, 0.014], [0.137, 0.02], [0.128, 0.012]], { segments: 40, crease: 0.9 }));
  b.at({ y: 0.01 }, () => clockFace({ b }, 0.134, 0.106, 4, 52));
  b.use('pine', '#4d8a5c', 1.2);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.at({ x: s * 0.02, y: 0.36 - i * 0.004, z: 0.15, ry: s * (1.1 + i * 0.22), rx: 0.25 }, () => { ball(b, 0, 0, 0.03 + i * 0.022, 0.014, 6, 4); });
  b.use('glass', '#c0303c');
  for (const x of [-0.016, 0.016, 0]) ball(b, x, 0.36 + (x ? 0 : 0.02), 0.155, 0.014, 9, 6);
}

/** Pegs with a scarf, a coat and Crumble's spare hat, along X, facing +Z. */
export function pegs(r: Room): void {
  const { b, dice } = r;
  b.use('timber', HONEY.beam);
  box(b, 0, 0, 0.02, 1.15, 0.12, 0.035, 0.012, 5);
  for (let i = 0; i < 4; i++) {
    b.use('timber', '#7d4d29');
    b.at({ x: -0.42 + i * 0.28, y: 0, z: 0.035, rx: Math.PI / 2 - 0.25 }, () => lathe(b, [[0.014, 0], [0.011, 0.07], [0.024, 0.085], [0.02, 0.105], [0, 0.112]], { segments: 14, crease: 9 }));
  }
  const drape = (x: number, w: number, drop: number, color: string, stripe: string | null, fabric: 'knit' | 'felt') => {
    const c = linearRgb(color), s = linearRgb(stripe ?? color), seed = dice.range(0, 6);
    b.use(fabric);
    surface(b, 25, 19, (i, j, out) => {
      const u = (i / 24) * 2 - 1, t = 1 - j / 18, open = w * (0.35 + 0.65 * Math.min(1, t * 2.2) ** 0.7);
      out[0] = x + u * open * 0.5;
      out[1] = 0.045 - drop * t - 0.05 * u * u * (1 - t);
      out[2] = 0.05 + 0.085 * Math.sqrt(Math.max(0, 1 - u * u)) * (0.6 + 0.6 * t) + 0.018 * Math.sin(u * 7 + seed) * t;
    }, { shade: (i, j) => {
      const t = 1 - j / 18, on = stripe !== null && Math.floor(t * 13) % 3 === 1;
      b.rgb(...(on ? s : c));
      return 0.8 + 0.2 * Math.cos(((i / 24) * 2 - 1) * 7 + seed);
    } });
  };
  drape(-0.42, 0.24, 0.9, RUBY, CREAM, 'knit');
  drape(0.0, 0.46, 1.05, '#3d6a8a', null, 'felt');
  b.use('cloth', '#f4ead6');
  b.at({ x: 0.42, y: 0.03, z: 0.13, rx: 0.35 }, () => {
    lathe(b, [[0.1, -0.1], [0.105, -0.02], [0.1, 0.0], [0.14, 0.05], [0.145, 0.1], [0.1, 0.15], [0, 0.165]], { segments: 34, crease: 9, shape: (a, y) => 1 + 0.05 * Math.cos(a * 8) * smoothstep(-0.02, 0.08, y) });
  });
}

/** Red sled with curled runners, hung on the wall by its cord. Its middle is the origin, facing +Z. */
export function sled(b: Builder): void {
  for (const s of [-1, 1]) {
    b.use('timber', HONEY.beam);
    tube(b, curve([[s * 0.17, -0.52, 0.1], [s * 0.17, -0.1, 0.1], [s * 0.17, 0.32, 0.1], [s * 0.17, 0.5, 0.13], [s * 0.17, 0.57, 0.2], [s * 0.17, 0.52, 0.26]], 5), 0.02, 8);
    b.use('timber', '#7d4d29');
    for (const y of [-0.34, 0.02, 0.32]) box(b, s * 0.17, y, 0.14, 0.03, 0.045, 0.1, 0.008);
  }
  for (let i = 0; i < 3; i++) {
    b.use('paint', '#b8323a', i === 1 ? 1.08 : 0.94);
    box(b, (i - 1) * 0.13, -0.03, 0.2, 0.118, 0.94, 0.024, 0.009, 4);
  }
  b.use('timber', HONEY.top);
  for (const y of [-0.34, 0.32]) box(b, 0, y, 0.182, 0.42, 0.06, 0.022, 0.008);
  b.use('cloth', CREAM);
  tube(b, curve([[-0.17, 0.52, 0.25], [-0.08, 0.72, 0.1], [0, 0.8, 0.04], [0.08, 0.72, 0.1], [0.17, 0.52, 0.25]], 5), 0.008, 6);
  b.use('coal', '#3a302a');
  ball(b, 0, 0.81, 0.03, 0.018, 8, 6);
}

/** Lantern of brass and warm glass on an iron arm, on a wall facing +Z. The room adds the real light. */
export function wallLantern(r: Room): void {
  const { b } = r;
  b.use('coal', '#3a302a');
  b.at({ z: 0.01, rx: Math.PI / 2 }, () => lathe(b, [[0.045, 0], [0.045, 0.01], [0.03, 0.018], [0, 0.02]], { segments: 18 }));
  tube(b, curve([[0, 0, 0.02], [0, 0.05, 0.08], [0, 0.07, 0.15], [0, 0.03, 0.2], [0, -0.03, 0.2]], 4), 0.009, 7);
  r.at({ y: -0.24, z: 0.2 }, () => {
    b.use('glass', GOLD);
    lathe(b, [[0.07, 0], [0.078, 0.008], [0.07, 0.022], [0.05, 0.026]], { segments: 6, facets: true });
    lathe(b, [[0.082, 0.16], [0.03, 0.2], [0.018, 0.205], [0.014, 0.225], [0, 0.228]], { segments: 6, facets: true });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      tube(b, [[Math.sin(a) * 0.062, 0.02, Math.cos(a) * 0.062], [Math.sin(a) * 0.07, 0.165, Math.cos(a) * 0.07]], 0.0045, 5);
    }
    r.shine('#ffb14e', 1.5);
    lathe(r.lit, [[0.05, 0.026], [0.06, 0.16]], { segments: 6, facets: true });
    r.candle(0, 0.022, 0, 0.06, 0.02);
  });
}

/** Doormat of twisted straw. */
export function doormat(b: Builder, w: number, d: number): void {
  const rows = 11;
  for (let i = 0; i < rows; i++) {
    b.use('knit', i % 3 === 1 ? '#8f6a3c' : '#c09a5c');
    const z = -d / 2 + (d * (i + 0.5)) / rows;
    surface(b, 41, 4, (k, j, out) => {
      const t = (j / 3) * 2 - 1, u = k / 40;
      out[0] = -w / 2 + w * u;
      out[1] = 0.004 + 0.018 * Math.sqrt(1 - t * t) * (0.85 + 0.15 * Math.cos(u * 90 + i * 2));
      out[2] = z - (t * d) / rows / 1.9;
    });
  }
}

/** Where the sleeping head lies, on the front paws. */
const HEAD = [-0.135, 0.108, 0.085] as const;

/** Cat asleep in a ring, nose under its tail. Drawn alone, so that it can breathe. */
export function sleepingCat(materials: MaterialLibrary, shade: number): Group {
  const model = template((b) => {
    b.use('felt');
    const body: Vec3[] = [[-0.13, 0.085, -0.06], [0.0, 0.1, -0.12], [0.13, 0.095, -0.07], [0.17, 0.085, 0.03]];
    const trunk = melt(0.05,
      egg(-0.05, 0.09, -0.06, 0.155, 0.1, 0.125), egg(0.08, 0.095, -0.05, 0.15, 0.108, 0.13), rod(body[2], body[3], 0.07),
      // Haunch, folded paws and the head resting on them.
      egg(0.155, 0.075, 0.04, 0.085, 0.078, 0.09), rod([-0.2, 0.035, 0.05], [-0.06, 0.03, 0.14], 0.032));
    const head = melt(0.022, egg(HEAD[0], HEAD[1], HEAD[2], 0.088, 0.074, 0.076), egg(HEAD[0] + 0.004, HEAD[1] - 0.026, HEAD[2] + 0.062, 0.036, 0.026, 0.028));
    const tail = melt(0.03, rod([0.2, 0.045, 0.07], [0.13, 0.036, 0.15], 0.032), rod([0.13, 0.036, 0.15], [0.02, 0.034, 0.175], 0.031), rod([0.02, 0.034, 0.175], [-0.07, 0.032, 0.165], 0.026));
    blob(b, melt(0.014, trunk, head, tail), [-0.3, -0.02, -0.26], [0.3, 0.26, 0.28], 0.019);
    // Ginger coat with darker rings and a cream front.
    const buffer = b.buffers.get('felt')!, coat = linearRgb('#dc9a52'), dark = linearRgb('#a8622a'), cream = linearRgb('#f7ead2');
    for (let i = 0; i < buffer.vertices; i++) {
      const x = buffer.pos[i * 3], y = buffer.pos[i * 3 + 1], z = buffer.pos[i * 3 + 2];
      const face = Math.hypot(x - HEAD[0], z - HEAD[2]) < 0.095 && y > 0.05, along = face ? (x - HEAD[0]) * 62 : Math.atan2(z - 0.03, x) * 7;
      const band = smoothstep(0.35, 0.8, Math.sin(along + 0.8 * noise2(x * 20, z * 20, 61))) * smoothstep(0.07, 0.12, y) * 0.75;
      const muzzle = smoothstep(0.058, 0.03, Math.hypot(x - HEAD[0] - 0.004, (y - HEAD[1] + 0.03) * 1.1, z - HEAD[2] - 0.06));
      const pale = clamp(muzzle + smoothstep(0.075, 0.045, y) * 0.85 + smoothstep(0.03, -0.03, x) * smoothstep(0.12, 0.15, z), 0, 1);
      const low = 0.55 + 0.45 * smoothstep(0.0, 0.07, y);
      for (const c of [0, 1, 2] as const) buffer.col[i * 3 + c] = ((coat[c] + (dark[c] - coat[c]) * band) * (1 - pale) + cream[c] * pale) * low * shade;
    }
    // Ears, closed eyes, nose.
    for (const s of [-1, 1]) {
      const ex = HEAD[0] + s * 0.05, ey = HEAD[1] + 0.056, ez = HEAD[2] - 0.006;
      b.use('felt', '#c07a38', shade);
      b.at({ x: ex, y: ey, z: ez, rz: -s * 0.3, rx: -0.08, ry: s * 0.12 }, () => lathe(b, [[0.034, -0.016], [0.026, 0.018], [0.012, 0.045], [0.0, 0.056]], { segments: 10, crease: 9, oval: 0.55 }));
      b.use('felt', '#e2a596', shade);
      b.at({ x: ex, y: ey - 0.001, z: ez + 0.0085, rz: -s * 0.3, rx: -0.08, ry: s * 0.12 }, () => lathe(b, [[0.022, -0.008], [0.015, 0.018], [0.0, 0.041]], { segments: 8, crease: 9, oval: 0.55 }));
      b.use('coal', '#2a1a14');
      const x0 = HEAD[0] + s * 0.037, y0 = HEAD[1] + 0.002, z0 = HEAD[2] + 0.0705;
      tube(b, [[x0 - 0.016, y0 + 0.006, z0 + s * 0.004], [x0 - 0.006, y0 - 0.002, z0 + 0.001], [x0 + 0.006, y0 - 0.002, z0 + 0.001], [x0 + 0.016, y0 + 0.006, z0 - s * 0.004]], 0.0032, 5);
    }
    b.use('felt', '#c9786c', shade);
    ball(b, HEAD[0] + 0.004, HEAD[1] - 0.012, HEAD[2] + 0.089, 0.0095, 8, 6, 0.8);
  });
  const root = new Group();
  root.name = 'cat';
  for (const [key, buffer] of model.buffers) root.add(new Mesh(buffer.toGeometry(true), resolveMaterial(materials, key, 'row')));
  return root;
}

/** Brass bob on a rod, hanging from its origin. */
export function pendulum(materials: MaterialLibrary): Group {
  const model = template((b) => {
    b.use('glass', GOLD);
    beam(b, [0, 0, 0], [0, -0.13, 0], 0.01, 0.006, { bevel: 0.002 });
    b.at({ y: -0.145, rx: Math.PI / 2 }, () => lathe(b, [[0, -0.01], [0.038, -0.006], [0.045, 0], [0.038, 0.008], [0, 0.013]], { segments: 26, crease: 9 }));
  });
  const root = new Group();
  root.name = 'pendulum';
  for (const [key, buffer] of model.buffers) root.add(new Mesh(buffer.toGeometry(true), resolveMaterial(materials, key, 'row')));
  return root;
}
