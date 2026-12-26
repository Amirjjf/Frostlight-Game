import { Group, Mesh } from 'three';
import type { MaterialLibrary, Vec3 } from '../../contracts';
import { linearRgb, template, type Builder } from '../kit/builder';
import { blob, egg, melt, rod } from '../kit/blob';
import { resolveMaterial } from '../kit/instances';
import { LightWork } from '../kit/lightwork';
import { clamp, noise2, smoothstep } from '../kit/math';
import { arc, ball, beam, box, curve, hang, lathe, surface, tube, type Point2 } from '../kit/shapes';
import { FIR, SPARK } from '../palette';
import { bow } from '../parts/greenery';
import { starOfLight } from '../parts/lightFigures';
import { good, panel } from './bakehouse';
import { MULBERRY } from './bay';
import { cup } from './cocoabar';
import { treeLights } from './fairyLights';
import { greens } from './hearth';
import { firBoughs } from './joinery';
import { light } from './light';
import type { Room } from './room';
import { COPPER, CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';
import { bauble, foldedStar } from './wares';

/** Walls, lamps, tables and company of the cocoa house. Origins on the floor unless said otherwise. */

// ---------------------------------------------------------------- walls

/** Red panelling to `h` above the floor along X, facing +Z, with golden lines and a honey rail. */
export function panelling(b: Builder, x0: number, x1: number, h: number, skip: readonly (readonly [number, number])[] = []): void {
  let from = x0;
  for (const [a, c] of [...skip, [x1, x1] as const]) {
    const w = a - from, n = Math.max(1, Math.round(w / 0.56)), x = (from + a) / 2;
    if (w > 0.08) {
      b.use('paint', MULBERRY, 0.92);
      box(b, x, h / 2, 0.012, w, h, 0.024, 0.004, Math.ceil(w / 0.25));
      for (let i = 0; i < n; i++) panel(b, from + ((i + 0.5) * w) / n, h / 2 + 0.05, w / n - 0.07, h - 0.26, 0.026, MULBERRY);
      b.use('timber', HONEY.beam);
      beam(b, [from, h + 0.02, 0.035], [a, h + 0.02, 0.035], 0.08, 0.05, { bevel: 0.014, seg: Math.ceil(w / 0.4) });
      beam(b, [from, 0.055, 0.032], [a, 0.055, 0.032], 0.045, 0.12, { bevel: 0.012, seg: Math.ceil(w / 0.4) });
    }
    from = c;
  }
}

/** Painted stripes of cream between fine red lines, from y0 to y1 on a plastered wall facing +Z. Over a gap in `skip` they start at its third number. */
export function stripes(b: Builder, x0: number, x1: number, y0: number, y1: number, skip: readonly (readonly [number, number, number])[] = []): void {
  const n = Math.round((x1 - x0) / 0.36), pitch = (x1 - x0) / n, rows = 9;
  const band = (x: number, w: number, z: number, color: string, y0: number) => {
    b.use('plaster', color);
    surface(b, 2, rows, (i, j, out) => { out[0] = x + (i - 0.5) * w; out[1] = y0 + ((y1 - y0) * j) / (rows - 1); out[2] = z; }, { shade: (_, j) => 0.94 + 0.1 * noise2(x * 5, j * 0.8, 81) });
  };
  for (let i = 0; i < n; i++) {
    const x = x0 + (i + 0.5) * pitch;
    const from = skip.find(([a, c]) => x + 0.11 > a && x - 0.11 < c)?.[2] ?? y0;
    band(x, 0.15, 0.0125, '#f6e3b6', from);
    for (const s of [-1, 1]) band(x + s * 0.092, 0.011, 0.013, '#a8433a', from);
  }
}

/** Hood of beaten copper over a fire, with riveted bands. For `fireplace`. */
export function copperHood(r: Room, y1: number): void {
  const { b } = r, columns = 41, rows = 19, y0 = 1.58;
  const at = (a: number, y: number, off: number): Vec3 => {
    const t = (y - y0) / (y1 - y0), k = (1 - t) ** 2.4, w = 0.4 + 0.76 * k + off, d = 0.42 + 0.4 * k + off, c = Math.cos(a), s = Math.sin(a);
    return [-Math.sign(c) * Math.abs(c) ** 0.6 * w, y, s ** 0.6 * d];
  };
  b.use('glass', '#e59a66', 1.25);
  surface(b, columns, rows, (i, j, out) => {
    const y = y0 + (y1 - y0) * (j / (rows - 1)), p = at((i / (columns - 1)) * Math.PI, y, 0.004 * Math.sin(i * 2.1) * Math.sin(j * 1.9));
    out[0] = p[0];
    out[1] = p[1];
    out[2] = p[2];
  }, { shade: (i, j) => 0.86 + 0.16 * noise2(i * 0.7, j * 0.9, 83) });
  for (const [y, q] of [[y0 + 0.03, 0.022], [2.02, 0.012], [2.62, 0.012], [y1 - 0.13, 0.02]] as const) {
    b.use('glass', GOLD);
    const path = Array.from({ length: 33 }, (_, i) => at((i / 32) * Math.PI, y, 0.008));
    tube(b, path, q, 7);
    for (let i = 2; i < 31; i += 2) { const p = at((i / 32) * Math.PI, y + 0.045, 0.004); ball(b, p[0], p[1], p[2], 0.011, 7, 5, 0.8); }
  }
}

// ---------------------------------------------------------------- lamps

/** Pleated shade of cloth with light in it, `r1` wide at its lower rim and `h` tall. Origin in the middle of that rim. */
export function fabricShade(r: Room, r0: number, r1: number, h: number, hex: string, power: number, trim: string = GOLD): void {
  const { b, lit } = r, small = r1 <= 0.12, pleats = small ? 11 : 20, n = pleats * (small ? 3 : 4), rows = small ? 5 : 7, [lr, lg, lb] = light(hex, power), [wr, wg, wb] = light('#ffc676', power * 1.7);
  lit.use('paint');
  for (const face of [1, -1]) surface(lit, n + 1, rows, (i, j, out) => {
    const a = (face * i * Math.PI * 2) / n, t = j / (rows - 1), q = (r1 + (r0 - r1) * t ** 0.8) * (1 + 0.022 * Math.cos(a * pleats)) - (face < 0 ? 0.004 : 0);
    out[0] = Math.sin(a) * q;
    out[1] = h * t;
    out[2] = Math.cos(a) * q;
  }, {
    wrap: true,
    shade: (i, j) => {
      // Brightest where the bulb stands behind the cloth.
      const t = j / (rows - 1), glow = 0.4 + 0.75 * Math.exp(-(((t - 0.42) / 0.3) ** 2)), fold = 0.84 + 0.16 * Math.cos((i / n) * Math.PI * 2 * pleats);
      if (face > 0) lit.rgb(lr * glow * fold, lg * glow * fold, lb * glow * fold);
      else lit.rgb(wr * glow, wg * glow, wb * glow);
      return 1;
    },
  });
  r.shine('#ffd796', 2.6);
  ball(lit, 0, h * 0.38, 0, r1 * 0.24, 10, 7, 1.2);
  b.use('cloth', trim);
  lathe(b, [[r1 * 1.01, -0.006], [r1 * 1.035, 0.002], [r1 * 1.035, 0.014], [r1 * 1.0, 0.02]], { segments: small ? 22 : 36, crease: 9 });
  lathe(b, [[r0 * 1.0, h - 0.012], [r0 * 1.06, h - 0.006], [r0 * 1.04, h + 0.004], [r0 * 0.96, h + 0.006]], { segments: small ? 16 : 28, crease: 9 });
  // Fringe.
  const strands = Math.round(r1 * 280);
  for (let i = 0; i < strands; i++) {
    const a = (i / strands) * 6.283, s = Math.sin(a), c = Math.cos(a), q = r1 * 1.02;
    const p = b.v(s * q - c * 0.0036, 0.002, c * q + s * 0.0036, s, 0, c, 0, 0), o = b.v(s * q + c * 0.0036, 0.002, c * q - s * 0.0036, s, 0, c, 0.01, 0), tip = b.v(s * q * 1.01, -0.034, c * q * 1.01, s, 0, c, 0, 0.03);
    b.tri(p, tip, o);
    b.tri(o, tip, p);
  }
}

/** Lamp with a cloth shade on a cord. The origin is where it hangs from. */
export function hangingLamp(r: Room, drop: number, hex: string, size = 0.24): void {
  const { b } = r;
  b.use('cloth', '#6d3a26');
  tube(b, [[0, 0, 0], [0.003, -drop * 0.5, 0.002], [0, -drop + size * 0.75, 0]], 0.0065, 6);
  b.use('glass', GOLD);
  lathe(b, [[0.012, -0.055], [0.05, -0.04], [0.06, -0.012]], { segments: 16 });
  b.at({ y: -drop + size * 0.7 }, () => lathe(b, [[size * 0.3, 0], [0.03, 0.02], [0.022, 0.06], [0, 0.07]], { segments: 16, crease: 0.9 }));
  r.at({ y: -drop }, () => fabricShade(r, size * 0.42, size, size * 0.72, hex, 1.05));
}

/** Copper ring on chains with eight small shaded lamps, wound with fir and light. The origin is where it hangs from. */
export function chandelier(r: Room, drop: number): void {
  const { b } = r, q = 0.5;
  b.use('glass', COPPER);
  b.at({ y: -drop }, () => lathe(b, [[q - 0.02, -0.03], [q + 0.012, -0.03], [q + 0.018, 0], [q + 0.012, 0.03], [q - 0.02, 0.03], [q - 0.02, -0.03]], { segments: 64, crease: 0.7 }));
  b.use('glass', GOLD);
  lathe(b, [[0.014, -0.09], [0.075, -0.06], [0.09, -0.012]], { segments: 20, crease: 9 });
  b.at({ y: -drop + 0.36 }, () => lathe(b, [[0, -0.075], [0.03, -0.05], [0.055, 0], [0.03, 0.045], [0.012, 0.06]], { segments: 18, crease: 9 }));
  tube(b, [[0, -0.08, 0], [0, -drop + 0.4, 0]], 0.01, 7);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.39; tube(b, curve([[Math.sin(a) * 0.05, -drop + 0.37, Math.cos(a) * 0.05], [Math.sin(a) * 0.28, -drop + 0.26, Math.cos(a) * 0.28], [Math.sin(a) * q, -drop + 0.03, Math.cos(a) * q]], 5), 0.008, 6); }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    r.at({ x: Math.sin(a) * q, y: -drop, z: Math.cos(a) * q, ry: a }, () => {
      b.use('glass', GOLD);
      lathe(b, [[0.045, 0.034], [0.05, 0.042], [0.014, 0.05], [0.012, 0.115], [0.022, 0.12]], { segments: 14, crease: 9 });
      r.at({ y: 0.112 }, () => fabricShade(r, 0.045, 0.092, 0.1, i % 2 ? '#ffcf86' : '#ff7d5c', 1.0));
    });
  }
  greens(r, [...arc(0, 0, q + 0.01, 0, Math.PI * 2, 26)].map(([x, z]): Vec3 => [x, -drop - 0.03, z]), 0.34);
  r.at({ y: -drop - 0.05 }, () => { b.use('glass', RUBY); ball(b, 0, 0.29, 0, 0.032, 14, 9); });
}

/** Standing lamp of turned wood, 1.62 m tall. */
export function floorLamp(r: Room, hex: string): void {
  const { b } = r;
  b.use('timber', '#7a4c2a');
  lathe(b, [[0.17, 0], [0.175, 0.02], [0.13, 0.045], [0.045, 0.07], [0.03, 0.12], [0.042, 0.2], [0.024, 0.28], [0.022, 0.62], [0.038, 0.68], [0.022, 0.74], [0.02, 1.2], [0.034, 1.24], [0.016, 1.28]], { segments: 22, crease: 9 });
  b.use('glass', GOLD);
  tube(b, [[0, 1.26, 0], [0, 1.42, 0]], 0.009, 7);
  r.at({ y: 1.34 }, () => fabricShade(r, 0.115, 0.235, 0.25, hex, 1.1));
}

/** Small lamp for a table or a shelf, 0.34 m tall. Origin under its foot. */
export function tableLamp(r: Room, x: number, y: number, z: number, hex: string): void {
  const { b } = r;
  r.at({ x, y, z }, () => {
    b.use('glass', COPPER);
    lathe(b, [[0.055, 0], [0.058, 0.01], [0.03, 0.022], [0.05, 0.06], [0.056, 0.1], [0.03, 0.14], [0.012, 0.16], [0.012, 0.2]], { segments: 22, crease: 9 });
    r.at({ y: 0.185 }, () => fabricShade(r, 0.055, 0.115, 0.13, hex, 1.05));
  });
}

// ---------------------------------------------------------------- greenery and light

/** Fir in a copper cauldron, `h` metres tall and warm with light from its heart to its tips, under a star of light. */
export function goldenTree(r: Room, h: number, spread: number): void {
  const { b, dice } = r, y0 = 0.46;
  b.use('glass', COPPER);
  lathe(b, [[0.12, 0.05], [0.24, 0.08], [0.29, 0.18], [0.28, 0.3], [0.25, 0.35], [0.275, 0.375], [0.265, 0.385], [0.23, 0.36]], { segments: 48, crease: 9 });
  b.use('coal', '#38302c');
  for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; tube(b, [[Math.sin(a) * 0.2, 0.09, Math.cos(a) * 0.2], [Math.sin(a) * 0.23, 0, Math.cos(a) * 0.23]], 0.018, 7); }
  bow(b, 0, 0.27, 0.29, 0.17, RUBY);
  b.use('bark', '#6a4a35');
  lathe(b, [[0.25, 0.34], [0, 0.36]], { segments: 18 });
  lathe(b, [[0.05, 0.3], [0.033, h * 0.6], [0.008, h * 0.97]], { segments: 10, crease: 9 });
  b.use('pine', FIR.deep, 0.5);
  lathe(b, [[0.05, y0], [spread * 0.34, y0 + 0.12], [spread * 0.24, h * 0.48], [spread * 0.11, h * 0.75], [0, h * 0.94]], { segments: 18, crease: 9 });
  const { outline, at } = firBoughs(r, h, spread, y0);
  treeLights(r, y0, h - 0.06, outline);
  // And as many again, finer and golden, from the heart outwards.
  const fine = 900;
  for (let i = 0; i < fine; i++) {
    const f = ((i + 0.5) / fine) ** 1.3 * 0.99, a = i * 2.399 + 0.8, q = outline(f) * (0.5 + 0.54 * dice.next() ** 0.6);
    r.spark(Math.sin(a) * q, at(f) - 0.05 * (q / spread) + dice.spread(0.03), Math.cos(a) * q, i % 3 ? SPARK.gold : SPARK.warm, dice.range(0.006, 0.009));
  }
  const glass = 46;
  for (let i = 0; i < glass; i++) {
    const f = ((i + 0.5) / glass) ** 1.25 * 0.93, a = i * 2.399 + 1.1, q = outline(f) * 0.98, s = (0.05 - f * 0.02) * dice.range(0.86, 1.12), x = Math.sin(a) * q, y = at(f), z = Math.cos(a) * q;
    if (i % 6 === 2) good(r, 'star', x, y - 0.09, z, a, 0.62, { rx: Math.PI / 2 });
    else if (i % 6 === 5) cup(r, i, 'empty', x, y - 0.13, z, a, 0.6);
    else bauble(r, [0, 1, 4][i % 3]!, x, y - 0.03 - s * 1.3, z, s, { ry: a });
  }
  // Ribbon of ruby velvet that winds down between the boughs.
  b.use('cloth', RUBY);
  const n = 130;
  surface(b, n, 2, (i, j, out) => {
    const f = 0.03 + (i / (n - 1)) * 0.9, a = f * Math.PI * 9 + 0.6, q = outline(f) * (0.9 + 0.06 * Math.sin(i * 0.52));
    out[0] = Math.sin(a) * q;
    out[1] = at(f) - 0.02 + (j - 0.5) * 0.042 - 0.03 * Math.abs(Math.sin(i * 0.26));
    out[2] = Math.cos(a) * q;
  });
  r.at({ y: h + 0.13, s: 0.95 }, () => starOfLight(r, 0.19));
}

/** Tent of light: strings from a point under the ceiling out to the walls. `ends` are where they are tied. */
export function canopy(r: Room, hub: Vec3, ends: readonly Vec3[]): void {
  const { b } = r;
  ends.forEach((end, k) => {
    const from: Vec3 = [hub[0] + (end[0] - hub[0]) * 0.02, hub[1], hub[2] + (end[2] - hub[2]) * 0.02], l = Math.hypot(end[0] - hub[0], end[2] - hub[2]);
    const path = hang(from, end, 0.05 * l, 14);
    b.use('cloth', '#9c7a48');
    tube(b, path, 0.0022, 3);
    const n = Math.round(l / 0.085);
    for (let i = 1; i < n; i++) {
      const t = (i / n) * 14, j = Math.min(13, Math.floor(t)), p = path[j]!, q = path[j + 1]!, u = t - j;
      r.spark(p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u - 0.012, p[2] + (q[2] - p[2]) * u, (i + k) % 8 === 3 ? SPARK.gold : SPARK.white, 0.0088);
    }
  });
  b.use('glass', GOLD);
  ball(b, ...hub, 0.035, 12, 8);
}

/** The sign of the house, made of light: a steaming cup, 1 m wide and 1.25 m tall, on a wall facing +Z. Its middle is the origin. */
export function cupOfLight(r: Room): void {
  const w = new LightWork(r, 0.02), side = (s: number): Vec3[] => curve([[s * 0.3, 0.12, 0], [s * 0.305, -0.1, 0], [s * 0.27, -0.33, 0], [s * 0.16, -0.46, 0]], 5);
  const body: Point2[] = [...side(1).map(([x, y]): Point2 => [x, y]), ...side(-1).reverse().map(([x, y]): Point2 => [x, y])];
  w.net(body.map(([x, y]): Point2 => [x * 0.9, y * 0.94 - 0.03]), 0.015, SPARK.ruby, { every: 0.052, size: 0.017 });
  w.line([...side(1), ...side(-1).reverse()], SPARK.ruby, { every: 0.03, closed: true, gain: 1.2 });
  // Rim, a white zigzag round the belly, the handle, the saucer.
  w.line(arc(0, 0.12, 0.3, 0, Math.PI * 2, 30, 0.062).slice(0, 30).map(([x, y]): Vec3 => [x, y, 0.03]), SPARK.gold, { every: 0.03, closed: true, gain: 1.2 });
  w.line(Array.from({ length: 11 }, (_, i): Vec3 => [-0.27 + i * 0.054, i % 2 ? -0.12 : -0.19, 0.035]), SPARK.white, { every: 0.03, gain: 1.2 });
  w.line(curve([[0.3, 0.04, 0], [0.46, 0.05, 0], [0.5, -0.12, 0], [0.4, -0.25, 0], [0.285, -0.24, 0]], 6), SPARK.gold, { every: 0.03, gain: 1.2 });
  w.line(arc(0, -0.5, 0.42, 0, Math.PI * 2, 36, 0.055).slice(0, 36).map(([x, y]): Vec3 => [x, y, 0.02]), SPARK.gold, { every: 0.036, closed: true });
  // Marshmallows on top, then the steam.
  for (const [x, y] of [[-0.15, 0.17], [0, 0.2], [0.15, 0.17]] as const) w.line([[-0.055, -0.04], [0.055, -0.04], [0.055, 0.045], [-0.055, 0.045]].map(([dx, dy]): Vec3 => [x + dx!, y + dy!, 0.04]), SPARK.pink, { every: 0.03, closed: true });
  for (const [x, long, s] of [[-0.17, 0.36, 1], [0.0, 0.46, -1], [0.17, 0.36, 1]] as const) {
    w.line(curve([[x, 0.31, 0], [x + s * 0.055, 0.31 + long * 0.3, 0], [x - s * 0.055, 0.31 + long * 0.68, 0], [x + s * 0.03, 0.31 + long, 0]], 6), SPARK.cool, { every: 0.03, gain: 1.1 });
  }
}

// ---------------------------------------------------------------- tables, stools, books

/** Round table with a scalloped cloth of cream lace over its red one. */
export const ROUND = { height: 0.62, radius: 0.4 } as const;

export function roundTable(r: Room, laid: number): void {
  const { b } = r, h = ROUND.height, q = ROUND.radius;
  b.use('timber', '#7d4d29');
  lathe(b, [[0.24, 0], [0.25, 0.02], [0.08, 0.06], [0.04, 0.12], [0.055, 0.28], [0.036, 0.42], [0.07, 0.54]], { segments: 26, crease: 9 });
  b.use('cloth', '#a5262f');
  lathe(b, [[q * 1.1, h - 0.27], [q * 1.07, h - 0.16], [q * 1.02, h - 0.04], [q, h - 0.006], [q * 0.97, h], [0, h]], { segments: 72, crease: 9, shape: (a, y) => 1 + 0.045 * Math.sin(a * 11) * smoothstep(h - 0.02, h - 0.24, y) });
  b.use('cloth', '#f6ead0');
  lathe(b, [[q * 1.055, h - 0.085], [q * 1.035, h - 0.04], [q * 1.0, h + 0.002], [q * 0.97, h + 0.005], [0, h + 0.005]], { segments: 80, crease: 9, shape: (a, y) => 1 + 0.012 * Math.sin(a * 11) * smoothstep(h, h - 0.08, y) });
  b.use('cloth', GOLD);
  for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.283; ball(b, Math.sin(a) * q * 1.06, h - 0.09, Math.cos(a) * q * 1.06, 0.011, 6, 4); }
  r.at({ y: h + 0.005 }, () => {
    // Candles in a wreath of fir with a few small lights, cups, and something sweet.
    r.candle(-0.035, 0, -0.03, 0.15, 0.03);
    r.candle(0.045, 0, -0.01, 0.1, 0.032, '#c4303a');
    r.candle(-0.005, 0, 0.05, 0.065, 0.033, '#d8a866');
    greens(r, arc(0, 0, 0.125, 0, Math.PI * 2, 12).map(([x, z]): Vec3 => [x, 0.022, z]), 0.3);
    cup(r, laid, 'cream', 0.05, 0, 0.27, 0.6);
    cup(r, laid + 1, laid % 2 ? 'cane' : 'mallows', -0.12, 0, -0.25, 2.8);
    b.use('paint', '#f3ead6');
    b.at({ x: -0.24, z: 0.11 }, () => lathe(b, [[0.05, 0], [0.06, 0.006], [0.092, 0.013], [0.094, 0.017], [0.06, 0.011], [0, 0.01]], { segments: 26, crease: 9 }));
    for (const [x, z, t, y] of [[-0.27, 0.1, 0.3, 0.014], [-0.205, 0.13, 1.1, 0.014], [-0.24, 0.115, 2.0, 0.03]] as const) good(r, 'star', x, y, z, t, 0.62);
  });
}

const YARNS = { ruby: [RUBY, CREAM], cream: [CREAM, RUBY], forest: [FOREST, CREAM], honey: ['#d9a34a', '#8c2a30'] } as const;

/** Three-legged stool with a plump knitted cushion. */
export function stool(r: Room, x: number, z: number, yarn: keyof typeof YARNS, h = 0.4, ry = 0): void {
  r.put(`stool-${yarn}-${h}`, (b) => {
    b.use('timber', '#8a5730');
    lathe(b, [[0.165, h - 0.045], [0.175, h - 0.035], [0.17, h - 0.01], [0, h - 0.005]], { segments: 26, crease: 0.8 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.785, s = Math.sin(a), c = Math.cos(a);
      tube(b, [[s * 0.115, h - 0.03, c * 0.115], [s * 0.14, h * 0.5, c * 0.14], [s * 0.172, 0, c * 0.172]], (t) => 0.021 - 0.006 * Math.abs(t - 0.45), 9);
      const e = a + 1.571;
      tube(b, [[s * 0.15, h * 0.32, c * 0.15], [Math.sin(e) * 0.15, h * 0.32, Math.cos(e) * 0.15]], 0.01, 6);
    }
    const [yarnColor, band] = YARNS[yarn];
    b.use('knit', yarnColor);
    // The stitches run straight across the cushion and down its sides.
    const line = [[0.13, -0.008, 0.29], [0.178, 0.008, 0.24], [0.195, 0.04, 0.205], [0.18, 0.072, 0.17], [0.12, 0.09, 0.11], [0.04, 0.084, 0.04], [0, 0.074, 0]] as const;
    surface(b, 41, line.length, (i, j, out) => {
      const a = (i / 40) * Math.PI * 2, q = line[j]![0] * (1 + 0.012 * Math.cos(a * 8));
      out[0] = Math.sin(a) * q;
      out[1] = h + line[j]![1];
      out[2] = Math.cos(a) * q;
    }, { wrap: true, uv: (i, j) => [Math.sin((i / 40) * Math.PI * 2) * line[j]![2], Math.cos((i / 40) * Math.PI * 2) * line[j]![2]] });
    b.use('knit', band);
    lathe(b, [[0.192, h + 0.026], [0.2, h + 0.04], [0.192, h + 0.054]], { segments: 40, crease: 9 });
    b.use('glass', GOLD);
    ball(b, 0, h + 0.078, 0, 0.017, 10, 6, 0.6);
  }, { x, z, ry });
}

const SPINES = ['#8c2a30', '#33684f', '#c08a3c', '#35506e', '#e4d2a8', '#6b3a2a', '#a3483a'] as const;

/** Tall shelf of books along X on a wall facing +Z, with a lamp and small things between them. */
export function bookcase(r: Room, w: number): void {
  const { b, dice } = r, deep = 0.3, top = 2.12, levels = [0.12, 0.52, 0.92, 1.32, 1.7] as const, long = Math.ceil(w / 0.35);
  b.use('timber', '#7c4a2a', 0.8);
  box(b, 0, top / 2, 0.015, w - 0.03, top - 0.06, 0.02, 0.004, long);
  b.use('timber', HONEY.beam);
  for (const s of [-1, 0, 1]) box(b, s * (w / 2 - 0.025), top / 2, deep / 2, 0.05, top, deep - (s ? 0 : 0.03), 0.012, 8);
  box(b, 0, top + 0.02, deep / 2 + 0.01, w + 0.08, 0.06, deep + 0.05, 0.016, long);
  for (const y of levels) {
    b.use('timber', HONEY.top, dice.range(0.92, 1.08));
    box(b, 0, y - 0.018, deep / 2, w - 0.04, 0.034, deep - 0.02, 0.008, long);
  }
  const book = (i: number, place: { x: number; y: number; z: number; ry?: number; rz?: number; rx?: number; s: number }) => r.put(`book-${i}`, (m) => {
    const thick = 0.026 + 0.006 * (i % 3), tall = 0.21 + 0.018 * ((i * 3) % 4);
    m.use('cloth', SPINES[i]!);
    box(m, 0, tall / 2, 0, thick, tall, 0.16, 0.006);
    m.use('glass', GOLD);
    for (const t of [0.16, 0.8]) box(m, 0, tall * t, 0.079, thick * 0.9, 0.006, 0.005, 0.001);
    if (i % 2) ball(m, 0, tall * 0.55, 0.08, 0.007, 6, 4, 1.3);
    m.use('paint', '#eadcb8');
    box(m, 0, tall - 0.002, -0.004, thick * 0.7, 0.008, 0.145, 0.001);
  }, place);
  for (const [level, y] of levels.entries()) for (const s of [-1, 1]) {
    const from = s < 0 ? -w / 2 + 0.07 : 0.045, to = s < 0 ? -0.045 : w / 2 - 0.07, gap = (level * 2 + (s > 0 ? 1 : 0)) % 4;
    let x = from;
    const end = gap === 1 ? to - 0.24 : to - 0.03;
    for (let k = Math.floor(dice.range(0, 7)); x < end; k++) {
      const i = (k * 3 + (k >> 2)) % 7, lean = dice.chance(0.08) ? 0.12 : 0;
      book(i, { x: x + 0.016, y, z: 0.17 + dice.spread(0.012), rz: -lean, s: dice.range(0.92, 1.12) });
      x += 0.036 + 0.006 * (i % 3) + lean * 0.12;
    }
    if (gap === 1) {
      // Some lie flat, with something on them.
      for (let k = 0; k < 3; k++) book((k * 2 + level) % 7, { x: to - 0.005 - k * 0.006, y: y + 0.016 + k * 0.034, z: 0.16, rz: Math.PI / 2, s: 0.96 });
      if (level % 2) cup(r, level, 'mallows', to - 0.11, y + 0.118, 0.17, 0.8, 0.9);
      else r.candle(to - 0.11, y + 0.118, 0.17, 0.08, 0.026);
    }
  }
  r.at({ y: top + 0.05, z: 0.16 }, () => {
    tableLamp(r, w * 0.3, 0, 0, '#ffb36a');
    greens(r, [[-w / 2 + 0.05, 0.02, 0.06], [-w * 0.1, 0.04, 0.02], [w * 0.16, 0.02, 0.06]], 0.6);
  });
}

/** Rug knitted in the northern way, cream stars on ruby, `w` by `l`, its middle at the origin. Takes the shadows of the lamps. */
export function starRug(b: Builder, w: number, l: number): void {
  const cell = 0.0235, columns = Math.round(w / cell) + 1, rows = Math.round(l / cell) + 1, ruby = linearRgb('#a3252f'), cream = linearRgb('#f3e3c0'), gold = linearRgb('#d8a548'), green = linearRgb('#2f6249');
  const nx = Math.max(1, Math.round((columns - 16) / 22)), nz = Math.max(1, Math.round((rows - 16) / 22));
  const tone = (i: number, j: number) => {
    const edge = Math.min(i, j, columns - 1 - i, rows - 1 - j), along = i === edge || i === columns - 1 - edge ? j : i;
    if (edge < 1) return gold;
    if (edge < 3) return green;
    if (edge < 7) return Math.abs(((along + 40) % 8) - 4) + Math.abs(edge - 4.5) < 2.6 ? cream : green;
    if (edge < 8) return gold;
    // Eight-petalled stars, with a small cross between every four of them.
    const px = (columns - 16) / nx, pz = (rows - 16) / nz, x = Math.abs((((i - 8) % px) + px) % px - px / 2), z = Math.abs((((j - 8) % pz) + pz) % pz - pz / 2), m = Math.min(x, z), q = Math.max(x, z);
    if (q <= 9.4 && m >= 0.7 && q - m >= 1.7 && m + q <= 11.4 && q > 1.9) return cream;
    if (px / 2 - x + pz / 2 - z < 3.4) return gold;
    return ruby;
  };
  b.use('knit');
  surface(b, columns, rows, (i, j, out) => {
    const edge = Math.min(i, j, columns - 1 - i, rows - 1 - j);
    out[0] = -w / 2 + (w * i) / (columns - 1);
    out[1] = edge ? 0.019 + 0.0022 * Math.sin(i * 1.7 + j * 0.9) : 0.004;
    out[2] = l / 2 - (l * j) / (rows - 1);
  }, { shade: (i, j) => { const c = tone(i, j); b.rgb(c[0], c[1], c[2]); return i && j && i < columns - 1 && j < rows - 1 ? 0.95 + 0.07 * Math.sin(i * 2.4 + j * 3.1) : 0.7; } });
  b.use('knit', '#f3e3c0');
  for (const s of [-1, 1]) for (let k = 0; k < Math.round(l / 0.04); k++) {
    const z = -l / 2 + 0.02 + k * 0.04;
    tube(b, [[(s * w) / 2, 0.012, z], [s * (w / 2 + 0.035), 0.009, z + 0.004 * Math.sin(k * 3)], [s * (w / 2 + 0.065), 0.005, z + 0.01 * Math.sin(k * 5)]], 0.0065, 4);
  }
}

// ---------------------------------------------------------------- the dog

const SNOUT: Vec3 = [-0.415, 0.092, 0.235], SKULL: Vec3 = [-0.345, 0.135, 0.145], NECK = [[-0.15, 0.155, 0.015], [-0.3, 0.138, 0.11]] as const;

/** Big old dog asleep on its side of the rug, chin on its paws. Drawn alone, so that it can breathe. */
export function sleepingDog(materials: MaterialLibrary): Group {
  const model = template((b) => {
    b.use('felt');
    const trunk = melt(0.07,
      egg(-0.07, 0.14, -0.02, 0.17, 0.142, 0.15), egg(0.08, 0.118, -0.03, 0.19, 0.112, 0.135), egg(0.215, 0.128, 0.02, 0.145, 0.138, 0.158), rod(...NECK, 0.074));
    const legs = melt(0.03, rod([-0.2, 0.045, 0.11], [-0.44, 0.036, 0.2], 0.042), rod([-0.12, 0.045, 0.13], [-0.33, 0.036, 0.3], 0.041), rod([0.24, 0.05, 0.13], [0.03, 0.036, 0.2], 0.044));
    const head = melt(0.035, rod(...NECK, 0.07), egg(...SKULL, 0.092, 0.08, 0.092), egg(-0.385, 0.1, 0.2, 0.05, 0.042, 0.06), egg(...SNOUT, 0.038, 0.034, 0.034), rod([-0.24, 0.085, 0.16], [-0.352, 0.066, 0.25], 0.046));
    const tail = melt(0.03, rod([0.34, 0.07, -0.04], [0.42, 0.045, 0.08], 0.034), rod([0.42, 0.045, 0.08], [0.37, 0.04, 0.2], 0.034), rod([0.37, 0.04, 0.2], [0.27, 0.036, 0.25], 0.026));
    blob(b, melt(0.026, melt(0.024, trunk, legs, tail), head), [-0.52, -0.02, -0.24], [0.5, 0.32, 0.4], 0.028);
    const coat = linearRgb('#c4813f'), saddle = linearRgb('#7d451f'), white = linearRgb('#f8ecd6'), buffer = b.buffers.get('felt')!;
    for (let i = 0; i < buffer.vertices; i++) {
      const x = buffer.pos[i * 3]!, y = buffer.pos[i * 3 + 1]!, z = buffer.pos[i * 3 + 2]!, rough = noise2(x * 11, z * 11 + y * 7, 91);
      const face = Math.hypot(x - SKULL[0], (y - SKULL[1]) * 0.8, z - SKULL[2]), back = smoothstep(0.15, 0.23, y + 0.05 * rough) * smoothstep(-0.26, -0.16, x);
      // White: the blaze and the muzzle, the chest, paws, belly and the tip of the tail.
      const side = (x - SKULL[0]) * 0.8 + (z - SKULL[2]) * 0.6, blaze = face < 0.18 ? smoothstep(0.03, 0.012, Math.abs(side)) : 0, muzzle = smoothstep(0.075, 0.05, Math.hypot(x - SNOUT[0] - 0.01, (y - SNOUT[1]) * 0.9, z - SNOUT[2] + 0.015));
      const pale = clamp(Math.max(blaze, muzzle, smoothstep(0.075, 0.05, y + 0.03 * rough), smoothstep(-0.21, -0.26, x) * smoothstep(0.02, 0.06, z) * smoothstep(0.17, 0.13, y) * (face > 0.11 ? 1 : 0), smoothstep(0.31, 0.29, x) * smoothstep(0.23, 0.25, z) * smoothstep(0.2, 0.25, x)), 0, 1);
      const low = 0.55 + 0.45 * smoothstep(0, 0.07, y), fur = 0.9 + 0.2 * noise2(x * 46, z * 46 + y * 30, 92);
      for (const c of [0, 1, 2] as const) buffer.col[i * 3 + c] = ((coat[c] + (saddle[c] - coat[c]) * back) * (1 - pale) + white[c] * pale) * low * fur;
    }
    // Soft ears that hang down, closed eyes, the nose.
    b.use('felt', '#6f3b1b');
    for (const [x, z, ry, rz] of [[-0.262, 0.168, 0.55, 0.3], [-0.43, 0.118, -2.2, 0.25]] as const) b.at({ x, y: 0.135, z, ry, rz }, () => blob(b, melt(0.02, egg(0, 0.03, 0, 0.022, 0.04, 0.034), egg(0.012, -0.022, 0.004, 0.018, 0.05, 0.042)), [-0.05, -0.09, -0.06], [0.06, 0.09, 0.07], 0.016));
    b.use('coal', '#2a1a14');
    b.at({ x: SKULL[0], y: SKULL[1], z: SKULL[2], ry: -0.64 }, () => {
      for (const s of [-1, 1]) tube(b, curve([[s * 0.022, 0.03, 0.09], [s * 0.038, 0.021, 0.0885], [s * 0.055, 0.027, 0.08]], 3), 0.0042, 5);
      ball(b, 0, -0.022, 0.151, 0.018, 12, 8, 0.75);
      tube(b, curve([[-0.026, -0.066, 0.128], [0, -0.056, 0.144], [0.026, -0.066, 0.128]], 3), 0.0028, 4);
    });
    // Collar with a bell.
    b.use('cloth', RUBY);
    b.at({ x: -0.236, y: 0.146, z: 0.07, ry: -1.0, rx: Math.PI / 2 + 0.1 }, () => lathe(b, [[0.082, -0.02], [0.094, -0.014], [0.094, 0.014], [0.082, 0.02]], { segments: 30, crease: 9 }));
    b.use('glass', GOLD);
    ball(b, -0.19, 0.105, 0.155, 0.02, 12, 8);
  });
  const root = new Group();
  root.name = 'dog';
  for (const [key, buffer] of model.buffers) root.add(new Mesh(buffer.toGeometry(true), resolveMaterial(materials, key, 'row')));
  return root;
}

/** Open sack of cocoa beans with its rim rolled down, 0.5 m tall. */
export function sack(r: Room, x: number, z: number, ry: number, s = 1): void {
  r.put('sack', (b) => {
    const folds = (a: number, y: number) => 1 + 0.035 * Math.sin(a * 5 + y * 9) + 0.02 * Math.sin(a * 11 - y * 20);
    b.use('cloth', '#c39a63');
    lathe(b, [[0.19, 0], [0.225, 0.04], [0.235, 0.16], [0.215, 0.32], [0.19, 0.42], [0.2, 0.46]], { segments: 40, crease: 9, shape: folds });
    lathe(b, [[0.196, 0.4], [0.232, 0.415], [0.24, 0.45], [0.216, 0.482], [0.186, 0.47], [0.178, 0.44]], { segments: 40, crease: 9, shape: folds });
    b.use('cloth', RUBY);
    lathe(b, [[0.234, 0.2], [0.24, 0.215], [0.236, 0.23]], { segments: 40, crease: 9, shape: folds });
    b.use('timber', '#5a3020');
    lathe(b, [[0.185, 0.445], [0.12, 0.485], [0, 0.505]], { segments: 24, crease: 9 });
    for (let i = 0; i < 46; i++) { const a = i * 2.4, q = 0.17 * Math.sqrt((i + 0.5) / 46); b.at({ x: Math.sin(a) * q, y: 0.508 - q * q * 1.9, z: Math.cos(a) * q, ry: a * 3, rz: 0.4 * Math.sin(i) }, () => ball(b, 0, 0, 0, 0.02, 7, 5, 0.62)); }
  }, { x, z, ry, s });
}

const PICTURES = [[0.62, 0.46], [0.36, 0.46], [0.36, 0.36]] as const;
export type Picture = 'village' | 'tree' | 'cup';

/** Small painting in a gilded frame, facing +Z, its middle at the origin. The windows in it are lit. */
export function painting(r: Room, what: Picture): void {
  const { b, lit } = r, [w, h] = PICTURES[what === 'village' ? 0 : what === 'tree' ? 1 : 2], x1 = w / 2, y1 = h / 2;
  let z = 0.014;
  /** Flat colour between two lines across the picture. */
  const patch = (color: string, points: readonly (readonly [x: number, low: number, high: number])[], shade = 0) => {
    b.use('plaster', color);
    z += 0.0008;
    surface(b, points.length, 2, (i, j, out) => { const p = points[i]!; out[0] = p[0]; out[1] = p[1 + j]!; out[2] = z; }, { shade: (_, j) => 1 + shade * (j - 0.5) });
  };
  const hill = (color: string, y: number, rise: number, phase: number) => patch(color, Array.from({ length: 13 }, (_, i) => { const x = -x1 + (w * i) / 12; return [x, -y1, y + rise * Math.sin(x * 7 + phase)] as const; }), 0.3);
  const dot = (color: string, x: number, y: number, q: number) => { b.use('plaster', color, 1.3); b.at({ x, y, z: z + 0.001, rx: Math.PI / 2 }, () => lathe(b, [[q, 0], [0, 0.001]], { segments: 14 })); };
  const pane = (x: number, y: number) => { lit.use('paint'); r.shine('#ffc061', 1.5); r.at({ x, y, z: z + 0.001 }, () => box(lit, 0, 0, 0, 0.018, 0.024, 0.002, 0)); };
  if (what === 'cup') {
    patch('#2f6d4c', [[-x1, -y1, y1], [x1, -y1, y1]], 0.3);
    patch('#d9a34a', [[-x1, -y1, -0.09], [x1, -y1, -0.09]], 0.3);
    patch('#c03a40', [[-0.08, -0.05, 0.05], [-0.06, -0.1, 0.05], [0.06, -0.1, 0.05], [0.08, -0.05, 0.05]], 0.3);
    patch(CREAM, [[-0.08, 0.035, 0.06], [-0.04, 0.035, 0.085], [0, 0.035, 0.1], [0.04, 0.035, 0.085], [0.08, 0.035, 0.06]]);
    b.use('plaster', '#c03a40');
    tube(b, curve([[0.075, 0.025, z], [0.12, 0.01, z], [0.115, -0.045, z], [0.065, -0.055, z]], 4), 0.008, 5);
  } else {
    patch('#2c3f78', [[-x1, -y1, y1], [x1, -y1, y1]], -0.5);
    for (let i = 0; i < 11; i++) dot('#fff2cf', x1 * 0.9 * Math.sin(i * 2.4), y1 * (0.32 + 0.6 * ((i * 0.618) % 1)), 0.0032);
    if (what === 'village') {
      dot('#ffe9b0', 0.2, 0.14, 0.032);
      hill('#7f95c9', -0.02, 0.025, 1);
      for (const [x, y, s, wall] of [[-0.21, -0.07, 1, '#a34b3c'], [-0.09, -0.05, 0.8, '#c99449'], [0.06, -0.075, 1.1, '#7a3f35'], [0.2, -0.055, 0.85, '#b8703f']] as const) {
        patch(wall, [[x - 0.045 * s, y - 0.05, y + 0.05 * s], [x, y - 0.05, y + 0.1 * s], [x + 0.045 * s, y - 0.05, y + 0.05 * s]]);
        patch('#eef2ff', [[x - 0.056 * s, y + 0.035 * s, y + 0.055 * s], [x, y + 0.095 * s, y + 0.118 * s], [x + 0.056 * s, y + 0.035 * s, y + 0.055 * s]]);
        for (const side of [-1, 1]) pane(x + side * 0.019 * s, y + 0.018 * s);
      }
      hill('#dfe7fb', -0.115, 0.018, 0);
    } else {
      hill('#c3d0f0', -0.1, 0.02, 2);
      for (const [y, q, tall] of [[-0.13, 0.12, 0.13], [-0.055, 0.095, 0.12], [0.015, 0.068, 0.1]] as const) {
        patch('#2f6b4a', [[-q, y, y + 0.012], [0, y - 0.012, y + tall], [q, y, y + 0.012]], 0.4);
        for (const side of [-0.62, -0.2, 0.25, 0.66]) dot(side < 0 ? '#ffd27a' : '#e2505a', q * side, y + 0.018, 0.006);
      }
      r.at({ y: 0.125, z: z + 0.004 }, () => { b.use('glass', GOLD); foldedStar(b, 0.026, 5, 0.42, 0.2); });
    }
  }
  b.use('glass', GOLD, 0.95);
  for (const s of [-1, 1]) {
    beam(b, [-x1 - 0.028, s * (y1 + 0.012), 0.02], [x1 + 0.028, s * (y1 + 0.012), 0.02], 0.036, 0.04, { bevel: 0.011, seg: 1 });
    beam(b, [s * (x1 + 0.012), -y1, 0.02], [s * (x1 + 0.012), y1, 0.02], 0.036, 0.04, { bevel: 0.011, seg: 1 });
  }
}

/** Shelf of hanging cups for the wall of the door, `w` wide, facing +Z. Its board is the origin. */
export function cupRack(r: Room, w: number): void {
  const { b, dice } = r;
  b.use('timber', HONEY.beam);
  box(b, 0, 0, 0.1, w, 0.035, 0.2, 0.01, 5);
  box(b, 0, -0.1, 0.018, w, 0.17, 0.03, 0.01, 5);
  const n = Math.floor(w / 0.19);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / n;
    b.use('glass', GOLD);
    tube(b, curve([[x, -0.11, 0.03], [x, -0.12, 0.075], [x, -0.09, 0.085]], 3), 0.005, 6);
    b.at({ x, y: -0.205, z: 0.08, ry: 0.35 + dice.spread(0.3) }, () => cup(r, i, 'empty', 0.05, 0, 0, Math.PI / 2 + 0.2));
    if (i % 3 === 1) r.candle(x, 0.018, 0.1, 0.1 + 0.03 * (i % 2), 0.03, i % 2 ? '#c4303a' : undefined);
    else cup(r, i + 2, i % 2 ? 'mallows' : 'empty', x, 0.018, 0.1, 0.5);
  }
  b.use('glass', GOLD);
  b.at({ y: -0.1, z: 0.036 }, () => foldedStar(b, 0.05, 8, 0.46, 0.14));
}
