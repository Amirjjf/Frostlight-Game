import { linearRgb, type Builder } from '../kit/builder';
import { ball, box, curve, extrude, lathe, tube, type Point2 } from '../kit/shapes';
import { gift } from '../parts/shop';
import type { Room } from './room';
import { rockingHorse } from './horse';
import { CREAM, FOREST, GOLD, RUBY } from './tones';

/**
 * What the Christmas shop sells. Every kind is modelled once in a single material and drawn as instances, so that a
 * full shelf costs next to nothing. Sizes are metres unless a model says otherwise.
 */

export const GLASS = {
  ruby: '#c21f2e', gold: '#e2ab42', green: '#1d7a4e', blue: '#2b5fc4', pink: '#dc7597', pearl: '#efe3cb', violet: '#7747b4', copper: '#cb6a35',
} as const;
const SKIN = '#e0ab82', WOOD = '#c08d55';

// ---------------------------------------------------------------- glass

const BAUBLES = [
  ['ruby', 'plain'], ['gold', 'plain'], ['green', 'bands'], ['blue', 'plain'], ['ruby', 'bands'], ['pink', 'drop'], ['pearl', 'bands'], ['gold', 'drop'], ['violet', 'plain'], ['blue', 'drop'], ['copper', 'plain'],
] as const;
export const BAUBLE_KINDS = BAUBLES.length;

/** Ball of blown glass with radius 1 around the origin, its cap on top. */
function baubleModel(b: Builder, color: string, style: 'plain' | 'bands' | 'drop'): void {
  b.use('glass', color);
  if (style === 'drop') lathe(b, [[0, -1.75], [0.05, -1.6], [0.16, -1.25], [0.5, -0.84], [0.86, -0.42], [0.98, 0.02], [0.86, 0.48], [0.52, 0.84], [0.2, 0.97]], { segments: 20, crease: 9 });
  else ball(b, 0, 0, 0, 1, 20, 13);
  b.use('glass', color === GLASS.gold ? GLASS.pearl : GLASS.gold);
  if (style === 'bands') {
    for (const e of [-0.36, 0.36]) lathe(b, [-0.055, 0, 0.055].map((d): Point2 => [Math.cos(e + d) * (d ? 1 : 1.035), Math.sin(e + d)]), { segments: 24, crease: 9 });
    for (let i = 0; i < 8; i++) b.at({ ry: (i / 8) * Math.PI * 2 }, () => ball(b, 0, 0, 0.98, 0.14, 7, 5));
  }
  b.use('glass', GLASS.gold);
  lathe(b, [[0.27, 0.9], [0.27, 1.13], [0.2, 1.18], [0, 1.2]], { segments: 10 });
  tube(b, Array.from({ length: 9 }, (_, i) => [Math.sin((i / 9) * 6.283) * 0.13, 1.3 + Math.cos((i / 9) * 6.283) * 0.13, 0] as const), 0.03, 4, true);
}

export function bauble(r: Room, kind: number, x: number, y: number, z: number, radius: number, tilt: { rx?: number; ry?: number; rz?: number } = {}): void {
  const [color, style] = BAUBLES[kind % BAUBLE_KINDS]!;
  r.put(`bauble-${color}-${style}`, (b) => baubleModel(b, GLASS[color], style), { x, y, z, s: radius, ...tilt });
}

/** Snow globe with radius 1 on a turned foot; the origin is under the foot. The glass itself is drawn with the room's. */
export function snowGlobe(r: Room, kind: number, x: number, y: number, z: number, radius: number, ry = 0): void {
  const pick = kind % 3, foot = [RUBY, FOREST, '#8a5a30'][pick]!;
  r.put(`globe-${pick}`, (b) => {
    b.use('paint', foot);
    lathe(b, [[1.0, 0], [1.04, 0.06], [0.98, 0.2], [0.8, 0.34], [0.74, 0.5], [0, 0.5]], { segments: 22, crease: 0.9 });
    b.use('paint', GOLD);
    lathe(b, [[0.8, 0.42], [0.86, 0.47], [0.8, 0.53]], { segments: 22, crease: 9 });
    b.use('paint', '#f4f1ea');
    lathe(b, [[0.74, 0.62], [0.7, 0.78], [0.45, 0.9], [0, 0.94]], { segments: 18, crease: 9 });
    b.at({ y: 0.88 }, () => {
      if (pick === 0) {
        b.use('paint', '#2f7a53');
        for (let k = 0; k < 3; k++) lathe(b, [[0.42 - k * 0.1, 0.08 + k * 0.26], [0.18 - k * 0.05, 0.36 + k * 0.26], [0, 0.5 + k * 0.28]], { segments: 12, crease: 9 });
        b.use('paint', GOLD);
        ball(b, 0, 1.1, 0, 0.07, 8, 5);
        b.use('paint', '#d8323c');
        for (let i = 0; i < 9; i++) { const a = i * 2.4, q = 0.36 - i * 0.03; ball(b, Math.sin(a) * q, 0.14 + i * 0.08, Math.cos(a) * q, 0.045, 6, 4); }
      } else if (pick === 1) cottageBody(b, 0.62, '#c9503c');
      else {
        b.use('paint', '#fbf8f2');
        ball(b, 0, 0.24, 0, 0.3, 14, 9);
        ball(b, 0, 0.66, 0, 0.21, 12, 8);
        b.use('paint', '#1c1a1f');
        lathe(b, [[0.24, 0.82], [0.24, 0.85], [0.15, 0.86], [0.145, 1.08], [0, 1.09]], { segments: 14 });
        for (const s of [-1, 1]) ball(b, s * 0.075, 0.7, 0.19, 0.03, 6, 4);
        b.use('paint', '#e07a28');
        b.at({ y: 0.65, z: 0.19, rx: Math.PI / 2 }, () => lathe(b, [[0.045, 0], [0, 0.2]], { segments: 7 }));
        b.use('paint', '#c8202f');
        lathe(b, [[0.19, 0.47], [0.24, 0.51], [0.19, 0.56]], { segments: 14, crease: 9 });
      }
    });
  }, { x, y, z, s: radius, ry });
  dome(r, x, y + radius * 1.3, z, radius);
}

/** Hollow glass ball, open where its foot begins. */
export function dome(r: Room, x: number, y: number, z: number, radius: number, segments = 24): void {
  const { glass } = r, rows = Math.round(segments * 0.6);
  glass.use('glass');
  glass.at({ x, y, z }, () => lathe(glass, Array.from({ length: rows + 1 }, (_, i): Point2 => {
    const e = -0.86 + (i / rows) * (Math.PI / 2 + 0.86);
    return [Math.max(0, Math.cos(e)) * radius, Math.sin(e) * radius];
  }), { segments, crease: 9 }));
}

// ---------------------------------------------------------------- painted wood

/** Gabled house `w` wide at the origin, snow on its roof. */
function cottageBody(b: Builder, w: number, color: string): void {
  const h = w * 0.62, peak = w * 1.15, d = w * 0.8;
  b.use('paint', color);
  extrude(b, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, peak], [-w / 2, h]], d, w * 0.02);
  const run = Math.hypot(w / 2, peak - h) + w * 0.12, slope = Math.atan2(peak - h, w / 2);
  b.use('paint', '#f4f1ea');
  for (const s of [-1, 1]) b.at({ x: s * w * 0.27, y: (h + peak) / 2 + w * 0.02, rz: -s * slope }, () => box(b, 0, 0, 0, run, w * 0.1, d + w * 0.14, w * 0.04));
  b.use('paint', '#7a3f2a');
  box(b, w * 0.22, peak - w * 0.02, -d * 0.2, w * 0.13, w * 0.34, w * 0.13, w * 0.02);
  b.use('paint', '#5a3420');
  box(b, 0, w * 0.17, d / 2, w * 0.17, w * 0.34, w * 0.03, w * 0.01);
}

/** Painted wooden house with light in its windows. */
function cottage(r: Room, i: number, x: number, y: number, z: number, w: number, ry: number): void {
  const pick = i % 3, color = ['#c05a45', '#d8a24c', '#4f8266'][pick]!;
  r.put(`cottage-${pick}`, (b) => cottageBody(b, 1, color), { x, y, z, s: w, ry });
  r.shine('#ffb950', 1.7);
  r.lit.at({ x, y, z, ry, s: w }, () => { for (const [px, py] of [[-0.29, 0.36], [0.29, 0.36], [0, 0.72]] as const) box(r.lit, px, py, 0.402, 0.15, 0.17, 0.012, 0.004); });
}

/** Soldier of a nutcracker, one unit tall with his plume, on a round foot. */
export function nutcracker(r: Room, i: number, x: number, y: number, z: number, height: number, ry = 0): void {
  const pick = i % 3, coat = ['#c0232e', '#2c4f9a', '#1f7048'][pick]!, trim = [GOLD, GOLD, '#d8b050'][pick]!;
  r.put(`nutcracker-${pick}`, (b) => {
    const turn = (color: string, profile: readonly Point2[], segments = 14, crease = 0.8) => { b.use('paint', color); lathe(b, profile, { segments, crease }); };
    turn(pick === 1 ? '#8a5a30' : FOREST, [[0.17, 0], [0.175, 0.015], [0.17, 0.055], [0.15, 0.07], [0, 0.07]], 20);
    turn(trim, [[0.172, 0.022], [0.18, 0.032], [0.172, 0.042]], 16, 9);
    for (const s of [-1, 1]) b.at({ x: s * 0.056 }, () => {
      b.use('paint', '#1b1a20');
      b.at({ y: 0.07, z: 0.024 }, () => lathe(b, [[0.05, 0], [0.052, 0.02], [0.038, 0.048], [0, 0.056]], { segments: 12, oval: 1.45, crease: 9 }));
      turn('#1b1a20', [[0.042, 0.09], [0.046, 0.19], [0.052, 0.25], [0.048, 0.256]], 12);
      turn(trim, [[0.052, 0.24], [0.057, 0.25], [0.052, 0.26]], 12, 9);
      turn(CREAM, [[0.046, 0.257], [0.054, 0.32], [0.058, 0.4]], 12, 9);
    });
    turn(coat, [[0.07, 0.352], [0.132, 0.36], [0.137, 0.372], [0.113, 0.455], [0.11, 0.5], [0.123, 0.615], [0.12, 0.662], [0.084, 0.698], [0.04, 0.705]], 16, 0.9);
    turn(CREAM, [[0.114, 0.458], [0.12, 0.465], [0.118, 0.493], [0.111, 0.5]], 16);
    turn(trim, [[0.133, 0.354], [0.142, 0.364], [0.134, 0.376]], 16, 9);
    b.use('paint', trim);
    box(b, 0, 0.48, 0.118, 0.052, 0.04, 0.02, 0.006);
    for (let k = 0; k < 3; k++) {
      const py = 0.54 + k * 0.047, pz = 0.113 + k * 0.003;
      tube(b, [[-0.062, py + 0.006, pz - 0.017], [0, py - 0.002, pz + 0.006], [0.062, py + 0.006, pz - 0.017]], 0.0056, 4);
      for (const px of [-0.062, 0.062]) ball(b, px, py + 0.006, pz - 0.013, 0.0105, 6, 4);
    }
    for (const s of [-1, 1]) {
      b.use('paint', coat, 0.92);
      tube(b, curve([[s * 0.118, 0.655, 0], [s * 0.172, 0.55, 0], [s * 0.164, 0.43, 0.02]], 3), (t) => 0.037 - 0.007 * t, 8);
      b.use('paint', CREAM);
      ball(b, s * 0.164, 0.43, 0.02, 0.035, 9, 6, 0.8);
      b.use('paint', SKIN);
      ball(b, s * 0.163, 0.398, 0.022, 0.028, 9, 6);
      b.use('paint', trim);
      b.at({ x: s * 0.126, y: 0.664 }, () => lathe(b, [[0.05, -0.012], [0.054, 0.006], [0.036, 0.022], [0, 0.027]], { segments: 9, crease: 9 }));
    }
    b.at({ y: 0.7 }, () => {
      turn(SKIN, [[0.05, 0], [0.08, 0.012], [0.087, 0.056], [0.087, 0.15], [0.075, 0.18]], 18, 9);
      b.use('paint', '#f0eadd');
      lathe(b, [[0.082, 0.012], [0.099, 0.03], [0.101, 0.125], [0.09, 0.168]], { segments: 12, from: Math.PI * 0.42, to: Math.PI * 1.58, crease: 9 });
      b.at({ y: -0.004, z: 0.082 }, () => extrude(b, [[0, 0.012], [-0.03, 0.03], [-0.05, 0.028], [-0.036, -0.03], [0, -0.084], [0.036, -0.03], [0.05, 0.028], [0.03, 0.03]], 0.032, 0.01));
      for (const s of [-1, 1]) tube(b, curve([[s * 0.005, 0.078, 0.094], [s * 0.034, 0.074, 0.093], [s * 0.064, 0.09, 0.076]], 3), (t) => 0.013 - 0.008 * t, 6);
      b.use('paint', '#3a1512');
      box(b, 0, 0.05, 0.086, 0.066, 0.026, 0.012, 0.003);
      b.use('paint', '#fbf7ee');
      box(b, 0, 0.055, 0.09, 0.056, 0.012, 0.012, 0.003);
      b.use('paint', '#dc8b74');
      ball(b, 0, 0.1, 0.092, 0.0165, 8, 5);
      for (const s of [-1, 1]) {
        b.use('paint', '#e09a84');
        ball(b, s * 0.054, 0.083, 0.069, 0.015, 8, 5);
        b.use('paint', '#fbf7ee');
        ball(b, s * 0.032, 0.127, 0.078, 0.0165, 9, 6);
        b.use('paint', '#17161c');
        ball(b, s * 0.031, 0.126, 0.089, 0.0095, 7, 5);
        tube(b, [[s * 0.014, 0.15, 0.089], [s * 0.035, 0.155, 0.084], [s * 0.053, 0.147, 0.073]], 0.0056, 4);
      }
      // Tall hat with a plume.
      turn(pick === 0 ? '#1b1a20' : coat, [[0.094, 0.166], [0.09, 0.18], [0.092, 0.22], [0.101, 0.262], [0.09, 0.27], [0, 0.272]], 16);
      b.use('paint', '#1b1a20');
      box(b, 0, 0.17, 0.094, 0.13, 0.011, 0.06, 0.004);
      turn(trim, [[0.09, 0.18], [0.097, 0.187], [0.092, 0.2]], 16, 9);
      turn(trim, [[0.1, 0.25], [0.106, 0.258], [0.098, 0.266]], 16, 9);
      b.at({ y: 0.222, z: 0.098 }, () => foldedStar(b, 0.03, 5, 0.45, 0.3));
      b.use('paint', pick === 0 ? '#e4d9c2' : '#c8202f');
      b.at({ y: 0.256, z: 0.06 }, () => lathe(b, [[0.008, 0], [0.02, 0.014], [0.02, 0.03], [0, 0.046]], { segments: 8, crease: 9 }));
    });
  }, { x, y, z, ry, s: height });
}

/** Star folded from stiff paper in the XY plane, both sides raised to the middle. */
export function foldedStar(b: Builder, radius: number, points = 5, inner = 0.42, deep = 0.22): void {
  const n = points * 2, at = (i: number): Point2 => {
    const a = (i / n) * Math.PI * 2, q = i % 2 ? radius * inner : radius;
    return [Math.sin(a) * q, Math.cos(a) * q];
  };
  for (const face of [1, -1]) for (let i = 0; i < n; i++) {
    const p = at(i), q = at(i + 1), c = radius * deep * face;
    // Flat triangles on purpose: the folds are what makes it a star.
    let nx = p[1] * -c - -c * q[1], ny = -c * q[0] - p[0] * -c, nz = p[0] * q[1] - p[1] * q[0];
    if (nz * face < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const shade = i % 2 ? 0.84 : 1.1;
    const o = b.v(0, 0, c, nx, ny, nz, 0, 0, shade), u = b.v(p[0], p[1], 0, nx, ny, nz, p[0], p[1], shade), v = b.v(q[0], q[1], 0, nx, ny, nz, q[0], q[1], shade);
    if (face > 0) b.tri(o, v, u);
    else b.tri(o, u, v);
  }
}

export function paperStar(r: Room, i: number, x: number, y: number, z: number, radius: number, tilt: { rx?: number; ry?: number; rz?: number } = {}): void {
  const pick = i % 3;
  r.put(`star-${pick}`, (b) => { b.use('paint', [CREAM, '#c8202f', GOLD][pick]!, 1.05); foldedStar(b, 1, [8, 5, 6][pick], [0.5, 0.42, 0.4][pick]); }, { x, y, z, s: radius, ...tilt });
}

/** Angel of turned wood with gilded wings, one unit tall. */
function angel(b: Builder): void {
  b.use('paint', '#f3ead6');
  lathe(b, [[0.27, 0], [0.28, 0.02], [0.2, 0.25], [0.12, 0.5], [0.1, 0.62], [0.05, 0.68]], { segments: 18, crease: 9 });
  b.use('paint', GOLD);
  lathe(b, [[0.274, 0.03], [0.284, 0.05], [0.262, 0.075]], { segments: 18, crease: 9 });
  for (const s of [-1, 1]) b.at({ x: s * 0.06, y: 0.52, z: -0.1, ry: s * 0.35 }, () => b.at({ rz: -s * 0.3 }, () => extrude(b, s > 0
    ? [[0, -0.12], [0.16, -0.16], [0.25, -0.02], [0.3, 0.2], [0.2, 0.26], [0.06, 0.12]] : [[0, -0.12], [-0.06, 0.12], [-0.2, 0.26], [-0.3, 0.2], [-0.25, -0.02], [-0.16, -0.16]], 0.035, 0.01)));
  b.use('paint', '#f3ead6');
  for (const s of [-1, 1]) tube(b, [[s * 0.1, 0.6, 0], [s * 0.13, 0.48, 0.09], [s * 0.02, 0.49, 0.17]], 0.034, 7);
  b.use('paint', '#c8202f');
  box(b, 0, 0.5, 0.19, 0.17, 0.12, 0.02, 0.005);
  b.use('paint', SKIN);
  ball(b, 0, 0.79, 0, 0.125, 14, 9);
  b.use('paint', '#c98a3c');
  b.at({ y: 0.815, z: -0.022 }, () => ball(b, 0, 0, 0, 0.13, 14, 8));
  b.use('paint', '#1c1a1f');
  for (const s of [-1, 1]) ball(b, s * 0.045, 0.78, 0.118, 0.014, 5, 4);
  b.use('paint', GOLD);
  tube(b, Array.from({ length: 14 }, (_, i) => [Math.sin((i / 14) * 6.283) * 0.12, 0.985, Math.cos((i / 14) * 6.283) * 0.12] as const), 0.015, 5, true);
}

/** Nesting doll, one unit tall. */
function nestingDoll(b: Builder, shawl: string, dress: string): void {
  const body: readonly Point2[] = [[0.25, 0], [0.3, 0.05], [0.335, 0.2], [0.33, 0.34], [0.27, 0.5], [0.215, 0.58], [0.215, 0.66], [0.235, 0.76], [0.21, 0.88], [0.12, 0.97], [0, 1]];
  b.use('paint', dress);
  lathe(b, body.slice(0, 5), { segments: 20, crease: 9 });
  b.use('paint', shawl);
  lathe(b, body.slice(4), { segments: 20, crease: 9 });
  b.use('paint', GOLD);
  lathe(b, [[0.33, 0.22], [0.343, 0.245], [0.335, 0.27]], { segments: 20, crease: 9 });
  b.use('paint', '#f4d9bb');
  b.at({ y: 0.755, z: 0.085 }, () => ball(b, 0, 0, 0, 0.165, 14, 9));
  b.use('paint', '#1c1a1f');
  for (const s of [-1, 1]) ball(b, s * 0.055, 0.775, 0.238, 0.018, 6, 4);
  b.use('paint', '#d0303c');
  ball(b, 0, 0.7, 0.236, 0.02, 6, 4, 0.7);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; ball(b, Math.sin(a) * 0.062, 0.37 + Math.cos(a) * 0.062, 0.315, 0.034, 7, 5); }
  b.use('paint', '#f0c050');
  ball(b, 0, 0.37, 0.325, 0.03, 7, 5);
}

/** Bear sewn from honey-coloured plush, one unit tall, sitting. */
export function teddy(b: Builder): void {
  const fur = '#c98d4c', pale = '#e8c592';
  b.use('felt', fur);
  ball(b, 0, 0.3, 0, 0.27, 16, 10, 1.08);
  ball(b, 0, 0.72, 0.03, 0.235, 16, 10, 0.94);
  for (const s of [-1, 1]) {
    ball(b, s * 0.17, 0.91, 0.0, 0.085, 10, 6);
    tube(b, curve([[s * 0.2, 0.47, 0.02], [s * 0.33, 0.36, 0.09], [s * 0.33, 0.24, 0.18]], 3), (t) => 0.088 - 0.012 * t, 8);
    ball(b, s * 0.33, 0.23, 0.185, 0.078, 8, 5);
    tube(b, [[s * 0.14, 0.1, 0.1], [s * 0.2, 0.1, 0.27], [s * 0.23, 0.12, 0.38]], 0.1, 8);
    b.use('felt', pale);
    b.at({ x: s * 0.232, y: 0.125, z: 0.4, rx: Math.PI / 2 - 0.1, ry: s * 0.12 }, () => ball(b, 0, 0, 0, 0.1, 12, 6, 0.45));
    ball(b, s * 0.17, 0.915, 0.05, 0.052, 9, 6);
    b.use('felt', fur);
  }
  b.use('felt', pale);
  ball(b, 0, 0.67, 0.215, 0.1, 12, 8, 0.82);
  b.use('felt', '#2a1a14', 0.6);
  ball(b, 0, 0.71, 0.305, 0.034, 8, 6, 0.75);
  for (const s of [-1, 1]) ball(b, s * 0.09, 0.79, 0.222, 0.026, 8, 6);
  b.use('felt', RUBY, 1.2);
  for (const s of [-1, 1]) b.at({ x: s * 0.075, y: 0.5, z: 0.235, rz: s * 0.25 }, () => ball(b, 0, 0, 0, 0.066, 10, 6, 0.72));
  ball(b, 0, 0.5, 0.25, 0.034, 8, 6);
}

const wheels = (b: Builder, xs: readonly number[], half: number, radius: number, color: string) => {
  for (const z of xs) for (const s of [-1, 1]) b.at({ x: s * half, y: radius, z, rz: (-s * Math.PI) / 2 }, () => {
    b.use('paint', color);
    lathe(b, [[radius, -0.01], [radius, 0.012], [radius * 0.7, 0.016], [0, 0.01]], { segments: 14 });
    b.use('paint', GOLD);
    ball(b, 0, 0.014, 0, radius * 0.26, 7, 4);
  });
};

/** Toys of about 0.24 m, all looking along +Z. */
const TOYS: Readonly<Record<string, (b: Builder) => void>> = {
  drum(b) {
    b.use('paint', '#c0232e');
    lathe(b, [[0.1, 0.01], [0.1, 0.13]], { segments: 24 });
    b.use('paint', '#f3ead6');
    lathe(b, [[0.1, 0.14], [0.09, 0.148], [0, 0.148]], { segments: 24 });
    b.use('paint', GOLD);
    for (const y of [0.012, 0.135]) lathe(b, [[0.1, y - 0.012], [0.109, y - 0.006], [0.109, y + 0.006], [0.1, y + 0.012]], { segments: 24, crease: 9 });
    tube(b, Array.from({ length: 16 }, (_, i) => [Math.sin((i / 16) * 6.283) * 0.106, i % 2 ? 0.122 : 0.026, Math.cos((i / 16) * 6.283) * 0.106] as const), 0.0032, 4, true);
    b.use('paint', WOOD);
    for (const [ry, dy] of [[0.7, 0], [-0.5, 0.012]] as const) b.at({ y: 0.156 + dy, ry }, () => { tube(b, [[-0.09, 0, 0], [0.08, 0, 0]], 0.0055, 6); ball(b, 0.086, 0, 0, 0.0115, 8, 5); });
  },
  top(b) {
    b.at({ x: 0, y: 0.004, rz: -0.32 }, () => {
      for (const [color, profile] of [['#c0232e', [[0.004, 0], [0.012, 0.02], [0.062, 0.07]]], [GOLD, [[0.062, 0.07], [0.094, 0.098]]], ['#2b5fc4', [[0.094, 0.098], [0.098, 0.11], [0.08, 0.128]]], ['#f3ead6', [[0.08, 0.128], [0.03, 0.15]]], ['#1f7048', [[0.03, 0.15], [0.012, 0.16], [0.01, 0.2], [0.018, 0.21], [0, 0.222]]]] as const) { b.use('paint', color); lathe(b, profile, { segments: 24, crease: 9 }); }
    });
  },
  blocks(b) {
    const colors = ['#c0232e', GOLD, '#2b5fc4', '#1f7048', CREAM, '#c0232e'];
    colors.forEach((color, k) => {
      const level = k < 3 ? 0 : k < 5 ? 1 : 2, at = [-1, 0, 1, -0.5, 0.5, 0][k]!;
      b.use('paint', color);
      b.at({ x: at * 0.083, y: 0.0375 + level * 0.0755, ry: Math.sin(k * 4) * 0.2 }, () => {
        box(b, 0, 0, 0, 0.075, 0.075, 0.075, 0.007);
        b.use('paint', k === 4 ? '#c0232e' : CREAM);
        b.at({ z: 0.037 }, () => foldedStar(b, 0.024, 5, 0.45, 0.12));
      });
    });
  },
  boat(b) {
    b.use('paint', '#2b5fc4');
    b.at({ y: 0.045 }, () => extrude(b, [[-0.085, -0.03], [0.07, -0.03], [0.125, 0.03], [-0.11, 0.03]], 0.07, 0.015));
    b.use('paint', WOOD);
    box(b, 0, 0.078, 0, 0.22, 0.01, 0.075, 0.004);
    tube(b, [[0.01, 0.07, 0], [0.01, 0.29, 0]], 0.005, 6);
    b.use('paint', '#f3ead6');
    b.at({ x: 0.018, y: 0.1 }, () => extrude(b, [[0, 0], [0.095, 0], [0, 0.17]], 0.007, 0.002));
    b.use('paint', '#c0232e');
    b.at({ x: 0.002, y: 0.1 }, () => extrude(b, [[0, 0], [0, 0.14], [-0.08, 0]], 0.007, 0.002));
    b.use('paint', GOLD);
    ball(b, 0.01, 0.293, 0, 0.009, 7, 5);
  },
  duck(b) {
    wheels(b, [-0.055, 0.055], 0.05, 0.027, '#c0232e');
    b.use('paint', '#1f7048');
    box(b, 0, 0.044, 0, 0.08, 0.016, 0.19, 0.006);
    b.use('paint', '#e8b23c');
    b.at({ y: 0.1 }, () => b.at({ rx: 0.12 }, () => lathe(b, [[0, -0.052], [0.05, -0.034], [0.062, 0], [0.046, 0.034], [0, 0.05]], { segments: 16, crease: 9, oval: 1.45 })));
    ball(b, 0, 0.178, 0.055, 0.042, 14, 9);
    ball(b, 0, 0.128, -0.088, 0.024, 8, 6);
    b.use('paint', '#e07a28');
    b.at({ y: 0.172, z: 0.1 }, () => ball(b, 0, 0, 0, 0.021, 9, 5, 0.42));
    b.use('paint', '#1c1a1f');
    for (const s of [-1, 1]) ball(b, s * 0.026, 0.188, 0.087, 0.006, 6, 4);
  },
  engine(b) {
    wheels(b, [-0.06, 0.0, 0.06], 0.046, 0.027, '#c0232e');
    b.use('paint', '#1f7048');
    box(b, 0, 0.046, 0, 0.075, 0.018, 0.23, 0.005);
    b.at({ y: 0.09, z: -0.02, rx: Math.PI / 2 }, () => lathe(b, [[0.036, 0], [0.036, 0.12], [0.03, 0.13], [0, 0.131]], { segments: 18 }));
    b.use('paint', '#c0232e');
    box(b, 0, 0.105, -0.065, 0.078, 0.1, 0.075, 0.006);
    b.use('paint', GOLD);
    box(b, 0, 0.162, -0.065, 0.1, 0.014, 0.1, 0.005);
    b.at({ y: 0.12, z: 0.07 }, () => lathe(b, [[0.012, 0], [0.011, 0.03], [0.021, 0.05], [0.021, 0.056], [0, 0.053]], { segments: 12 }));
    ball(b, 0, 0.13, 0.02, 0.015, 8, 5);
  },
  carousel(b) {
    b.use('paint', '#c0232e');
    lathe(b, [[0.115, 0], [0.12, 0.008], [0.115, 0.026], [0, 0.026]], { segments: 24 });
    b.use('paint', GOLD);
    tube(b, [[0, 0.02, 0], [0, 0.19, 0]], 0.012, 8);
    for (let i = 0; i < 6; i++) b.at({ ry: (i / 6) * 6.283 }, () => {
      b.use('paint', GOLD);
      tube(b, [[0, 0.02, 0.086], [0, 0.17, 0.086]], 0.0032, 5);
      b.use('paint', i % 2 ? '#f3ead6' : ['#2b5fc4', '#1f7048', '#dc7597'][i >> 1]!);
      const y = 0.075 + (i % 2) * 0.022;
      b.at({ y, z: 0.086 }, () => {
        b.at({ rz: Math.PI / 2 }, () => ball(b, 0, 0, 0, 0.016, 8, 6, 1.7));
        tube(b, [[0.018, 0.006, 0], [0.034, 0.034, 0], [0.05, 0.03, 0]], 0.0085, 6);
        for (const x of [-0.018, 0.016]) tube(b, [[x, -0.008, 0], [x * 1.5, -0.034, 0]], 0.004, 4);
      });
    });
    for (let i = 0; i < 12; i++) {
      b.use('paint', i % 2 ? '#f3ead6' : '#c0232e');
      lathe(b, [[0.118, 0.152], [0.122, 0.172], [0.06, 0.214], [0.008, 0.246]], { segments: 2, from: (i / 12) * 6.283, to: ((i + 1) / 12) * 6.283, crease: 0.4 });
    }
    b.use('paint', GOLD);
    ball(b, 0, 0.254, 0, 0.013, 8, 6);
  },
  horse: (b) => b.at({ s: 0.3 }, () => rockingHorse(b)),
};
const TOY_NAMES = Object.keys(TOYS);

export function toy(r: Room, i: number, x: number, y: number, z: number, ry: number, s = 1): void {
  const name = TOY_NAMES[i % TOY_NAMES.length]!;
  r.put(`toy-${name}`, TOYS[name]!, { x, y, z, ry, s });
}

export function bear(r: Room, x: number, y: number, z: number, height: number, ry: number): void {
  r.put('teddy', teddy, { x, y, z, ry, s: height });
}

/** Ribbon on a wooden reel whose axis runs along X. */
export function reel(b: Builder, x: number, y: number, z: number, radius: number, width: number, color: string): void {
  b.at({ x: x - width / 2, y, z, rz: -Math.PI / 2 }, () => {
    b.use('cloth', color);
    lathe(b, [[radius * 0.86, 0.006], [radius * 0.92, width * 0.3], [radius * 0.92, width * 0.7], [radius * 0.86, width - 0.006]], { segments: 18, crease: 9 });
    b.use('timber', WOOD);
    lathe(b, [[0, 0], [radius, 0], [radius, 0.006], [0, 0.007]].reverse().map(([q, h]): Point2 => [q!, 0.007 - h!]), { segments: 18 });
    lathe(b, [[radius * 0.3, width - 0.007], [radius, width - 0.006], [radius, width], [0, width + 0.001]], { segments: 18 });
  });
}

// ---------------------------------------------------------------- full shelves

export type Theme = 'baubles' | 'globes' | 'soldiers' | 'angels' | 'dolls' | 'toys' | 'bears' | 'candles' | 'gifts' | 'stars' | 'village' | 'canes';

const PAPERS = [['#b8262f', CREAM], ['#2f6d4c', '#dcb055'], [CREAM, '#b8262f'], ['#2c4f8a', '#dcb055'], ['#dcb055', '#8c2a30']] as const;

/** Fills the board at height y between x0 and x1, up to 0.36 m high, with its front at z = deep. */
export function fill(r: Room, theme: Theme, x0: number, x1: number, y: number, deep: number): void {
  const { b, dice } = r, w = x1 - x0, start = Math.floor(dice.next() * 11);
  const row = (pitch: number, draw: (x: number, i: number) => void) => {
    const n = Math.max(1, Math.floor(w / pitch));
    for (let i = 0; i < n; i++) draw(x0 + (w * (i + 0.5)) / n + dice.spread(0.008), i + start);
  };
  const mid = deep * 0.52;
  switch (theme) {
    case 'baubles':
      // A step at the back lifts the second row over the first.
      b.use('paint', '#7d2430');
      box(b, (x0 + x1) / 2, y + 0.045, deep * 0.3, w - 0.03, 0.09, deep * 0.4, 0.008);
      row(0.145, (x, i) => bauble(r, i, x, y + 0.155, deep * 0.3, 0.066, { ry: dice.range(0, 6), rx: dice.spread(0.3) }));
      row(0.122, (x, i) => bauble(r, i + 4, x, y + 0.052, deep * 0.74, 0.052, { ry: dice.range(0, 6), rx: dice.range(0.2, 0.9) }));
      break;
    case 'globes': row(0.2, (x, i) => snowGlobe(r, i, x, y, mid, 0.078 + (i % 2) * 0.012, dice.spread(0.3))); break;
    case 'soldiers': row(0.135, (x, i) => nutcracker(r, i, x, y, mid + (i % 2 ? 0.03 : -0.03), i % 2 ? 0.28 : 0.335, dice.spread(0.12))); break;
    case 'angels': row(0.15, (x, i) => r.put('angel', angel, { x, y, z: mid + (i % 2 ? 0.035 : -0.035), ry: dice.spread(0.3), s: i % 2 ? 0.2 : 0.27 })); break;
    case 'dolls': {
      let x = x0 + 0.02;
      for (let i = start; ; i++) {
        const s = [0.3, 0.24, 0.19, 0.145, 0.11][i % 5]!, wide = s * 0.7;
        if (x + wide > x1) break;
        const pick = Math.floor(i / 5) % 2;
        r.put(`doll-${pick}`, (m) => nestingDoll(m, pick ? '#1f7048' : '#c0232e', pick ? '#d8a24c' : '#2c4f9a'), { x: x + wide / 2, y, z: mid, ry: dice.spread(0.2), s });
        x += wide + 0.008;
      }
      break;
    }
    case 'toys': row(0.27, (x, i) => toy(r, i, x, y, mid, i % TOY_NAMES.length > 3 ? dice.range(0.5, 1.1) : dice.spread(0.25))); break;
    case 'bears': row(0.24, (x) => bear(r, x, y, deep * 0.42, dice.range(0.26, 0.32), dice.spread(0.35))); break;
    case 'candles':
      row(0.082, (x, i) => {
        const tall = [0.21, 0.1, 0.16, 0.26, 0.08][i % 5]!, color = ['#c4303a', '#f3e2bd', '#2f7a55', '#dba544', '#f3e2bd'][(i * 2) % 5]!, z = i % 2 ? deep * 0.34 : deep * 0.72;
        if (i % 6 === 0) return r.candle(x, y, deep * 0.6, 0.12, 0.03, color);
        b.use('paint', color);
        b.at({ x, y, z }, () => lathe(b, [[0.03, 0], [0.028, tall], [0.02, tall + 0.004], [0, tall]], { segments: 12, crease: 0.8 }));
      });
      break;
    case 'gifts':
      row(0.24, (x, i) => {
        const s = dice.range(0.15, 0.2);
        gift(r, x, y, mid, s, PAPERS[i % 5]!);
      });
      break;
    case 'stars': row(0.21, (x, i) => paperStar(r, i, x, y + 0.115, 0.1 + (i % 2) * 0.05, 0.118, { rx: -0.16, rz: dice.spread(0.15) })); break;
    case 'village': row(0.2, (x, i) => cottage(r, i, x, y, mid + (i % 2 ? 0.03 : -0.02), dice.range(0.125, 0.16), dice.spread(0.3))); break;
    case 'canes':
      row(0.17, (x, i) => {
        for (let k = 0; k < 5; k++) r.put('cane', caneModel, { x: x + Math.sin(k * 1.3) * 0.02, y: y + 0.02, z: mid + Math.cos(k * 1.3) * 0.02, ry: k * 1.3 + 0.4, rz: -0.12, s: 0.9 + 0.1 * (k % 3) });
        b.use('glass', i % 2 ? FOREST : '#e6d4ae');
        b.at({ x, y, z: mid }, () => lathe(b, [[0.05, 0], [0.06, 0.02], [0.056, 0.1], [0.05, 0.11], [0.045, 0.1], [0.045, 0.03], [0, 0.03]], { segments: 18, crease: 0.9 }));
      });
  }
}

/** Candy cane 0.27 m tall. */
export function caneModel(b: Builder): void {
  const path = curve([[0, 0, 0], [0.004, 0.13, 0], [0.008, 0.21, 0], [0.028, 0.247, 0], [0.056, 0.236, 0], [0.062, 0.2, 0]], 4);
  for (let i = 0; i < path.length - 1; i++) {
    const [r, g, c] = linearRgb(i % 4 < 2 ? '#f3ead8' : '#c4202e');
    b.use('paint');
    b.rgb(r, g, c);
    tube(b, [path[i]!, path[i + 1]!], 0.009, 6);
  }
}

/** A few sticks tied together, for baskets of rolled wrapping paper. */
export function paperRoll(b: Builder, x: number, y: number, z: number, lean: number, ry: number, length: number, color: string): void {
  b.at({ x, y, z, ry, rx: lean }, () => {
    b.use('paint', color);
    lathe(b, [[0.026, 0], [0.027, 0.01], [0.027, length], [0.02, length + 0.001], [0.012, length - 0.03]], { segments: 14, crease: 0.9 });
    b.use('paint', GOLD);
    for (const t of [0.3, 0.7]) lathe(b, [[0.0275, length * t - 0.008], [0.0285, length * t], [0.0275, length * t + 0.008]], { segments: 14, crease: 9 });
  });
}
