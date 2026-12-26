import { DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh } from 'three';
import type { MaterialLibrary } from '../../contracts';
import { template, type Builder } from '../kit/builder';
import { resolveMaterial } from '../kit/instances';
import { smoothstep } from '../kit/math';
import { ball, box, curve, lathe, surface, tube, type Point2 } from '../kit/shapes';
import { bow } from '../parts/greenery';
import { knob, panel } from './bakehouse';
import { MULBERRY } from './bay';
import { kettle } from './hearth';
import type { Room } from './room';
import type { Vent } from './steam';
import { COPPER, CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';
import { caneModel, foldedStar } from './wares';
import type { Moving } from './wonders';

/**
 * The round bar of the cocoa house and all that is on it. It bends around a corner of the room, which is the origin:
 * angles run from the back wall (0, along +X) towards the wall on the left (along +Z).
 */

export const BAR = { height: 0.82, inner: 2.2, outer: 2.72, from: 0.02, to: 1.08, pot: 0.74, potAt: 2.58, drum: 0.41 } as const;
const MIDDLE = (BAR.inner + BAR.outer) / 2;

/** A place on the bar, turned so that +Z looks out to the guests. */
export const onBar = (angle: number, radius: number = MIDDLE, y: number = BAR.height) => ({ x: Math.cos(angle) * radius, y, z: Math.sin(angle) * radius, ry: Math.PI / 2 - angle });

// ---------------------------------------------------------------- cups and jars

const COCOA = '#5a3020';
const CUPS = [RUBY, CREAM, FOREST, '#d9a34a', COPPER] as const;
export type CupTop = 'empty' | 'mallows' | 'cream' | 'cane';

/** Round-bellied mug 0.12 m tall with a stripe, the handle towards +X. */
function cupModel(b: Builder, color: string, top: CupTop): void {
  b.use('glass', color);
  lathe(b, [[0.036, 0], [0.05, 0.006], [0.058, 0.03], [0.059, 0.07], [0.053, 0.108], [0.055, 0.118], [0.05, 0.12], [0.047, 0.108], [0.05, 0.05], [0, 0.03]], { segments: 26, crease: 0.9 });
  tube(b, curve([[0.054, 0.095, 0], [0.09, 0.098, 0], [0.098, 0.06, 0], [0.056, 0.032, 0]], 5), 0.0078, 7);
  b.use('paint', color === CREAM ? RUBY : CREAM);
  lathe(b, [[0.0592, 0.044], [0.0605, 0.05], [0.0605, 0.058], [0.0592, 0.064]], { segments: 26, crease: 9 });
  if (top === 'empty') return;
  b.use('plaster', COCOA);
  lathe(b, [[0.048, 0.1], [0, 0.102]], { segments: 20 });
  if (top === 'cream') {
    // A swirl of whipped cream under cinnamon and a star of gingerbread.
    b.use('paint', '#fbf2df');
    lathe(b, [[0.047, 0.1], [0.052, 0.118], [0.04, 0.132], [0.042, 0.142], [0.028, 0.156], [0.029, 0.164], [0.012, 0.178], [0, 0.196]], { segments: 24, crease: 9, shape: (a, y) => 1 + 0.1 * Math.cos(a * 6 + y * 70) });
    b.use('paint', '#9a5a30');
    b.at({ x: 0.028, y: 0.15, z: 0.012, rz: -0.35, rx: 0.15 }, () => lathe(b, [[0.007, 0], [0.007, 0.1], [0.003, 0.1], [0.003, 0.09]], { segments: 8 }));
    for (let i = 0; i < 6; i++) ball(b, Math.sin(i * 2.4) * 0.03, 0.146 - i * 0.002, Math.cos(i * 2.4) * 0.03, 0.0035, 5, 4);
  } else {
    for (let i = 0; i < 6; i++) {
      b.use('paint', i % 3 === 1 ? '#f2bfc0' : '#fbf2e2');
      const a = i * 1.15, q = i ? 0.03 : 0;
      b.at({ x: Math.sin(a) * q, y: 0.1 + (i % 2) * 0.006, z: Math.cos(a) * q, rx: 0.4 * Math.sin(i * 3), rz: 0.5 * Math.cos(i * 5) }, () => mallow(b));
    }
    if (top === 'cane') b.at({ x: -0.022, y: 0.06, z: 0.02, rz: 0.22, ry: 0.4, s: 0.62 }, () => caneModel(b));
  }
}

/** Marshmallow of 2.4 cm. */
function mallow(b: Builder): void {
  lathe(b, [[0.0085, 0], [0.0125, 0.003], [0.013, 0.01], [0.0125, 0.017], [0.0085, 0.02], [0, 0.0205]], { segments: 9, crease: 9 });
}

export function cup(r: Room, kind: number, top: CupTop, x: number, y: number, z: number, ry = 0, s = 1, rx = 0): void {
  const color = CUPS[kind % CUPS.length]!;
  r.put(`cup-${color}-${top}`, (m) => cupModel(m, color, top), { x, y, z, ry, s, rx });
}

export type JarOf = 'mallows' | 'pink' | 'cinnamon' | 'canes' | 'beans' | 'drops';

/** Glass jar with a wooden lid, 0.24 m tall, filled to the shoulder. */
export function jar(r: Room, holds: JarOf, x: number, y: number, z: number, s = 1): void {
  const { b, glass, dice } = r;
  r.at({ x, y, z, s }, () => {
    glass.use('glass');
    lathe(glass, [[0.07, 0.002], [0.08, 0.012], [0.082, 0.15], [0.072, 0.185], [0.06, 0.198], [0.062, 0.21]], { segments: 20, crease: 9 });
    b.use('timber', HONEY.top);
    lathe(b, [[0.066, 0.206], [0.07, 0.214], [0.068, 0.23], [0.02, 0.236], [0.016, 0.245], [0.02, 0.258], [0, 0.265]], { segments: 18, crease: 0.9 });
    if (holds === 'mallows' || holds === 'pink') {
      const color = holds === 'pink' ? '#f0b4b6' : '#fbf1de';
      for (let layer = 0; layer < 6; layer++) for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + layer * 0.4, q = i > 7 ? 0 : 0.056;
        r.put(`mallow-${holds}`, (m) => { m.use('paint', color); mallow(m); }, { x: Math.sin(a) * q, y: 0.008 + layer * 0.027, z: Math.cos(a) * q, rx: dice.spread(1.4), rz: dice.spread(1.4), s: 1.55 });
      }
    } else if (holds === 'cinnamon') {
      for (let i = 0; i < 9; i++) r.put('cinnamon', (m) => {
        m.use('paint', '#a5602f');
        lathe(m, [[0.011, 0], [0.011, 0.2], [0.005, 0.2], [0.005, 0.18]], { segments: 9 });
      }, { x: Math.sin(i * 2.4) * 0.016 * Math.sqrt(i), y: 0.008, z: Math.cos(i * 2.4) * 0.016 * Math.sqrt(i), rx: dice.spread(0.08), rz: dice.spread(0.08), s: dice.range(0.78, 0.95) });
    } else if (holds === 'canes') {
      for (let i = 0; i < 7; i++) r.put('cane', caneModel, { x: Math.sin(i * 0.9) * 0.034, y: 0.008, z: Math.cos(i * 0.9) * 0.034, ry: i * 0.9 - 1.57, s: 0.72 });
    } else {
      // Beans and drops lie so close that their heap can be one bumpy form.
      const beans = holds === 'beans';
      b.use('paint', beans ? '#6b3a22' : '#8a2a30');
      lathe(b, [[0, 0.006], [0.072, 0.01], [0.076, 0.05], [0.075, 0.12], [0.06, 0.146], [0, 0.158]], { segments: 40, crease: 9, shape: (a, py) => 1 + 0.035 * Math.sin(a * 13 + py * 160) * Math.sin(py * 210 + a * 3) });
    }
  });
}

/** Painted tin with a golden label. */
function tin(b: Builder, x: number, y: number, z: number, h: number, q: number, color: string): void {
  b.at({ x, y, z }, () => {
    b.use('paint', color);
    lathe(b, [[q, 0], [q * 1.02, 0.004], [q * 1.02, h - 0.03], [q, h - 0.026]], { segments: 22, crease: 0.8 });
    b.use('glass', GOLD);
    lathe(b, [[q * 1.05, h - 0.034], [q * 1.06, h - 0.008], [q * 0.96, h], [q * 0.2, h + 0.004], [0.012, h + 0.012], [0, h + 0.022]], { segments: 22, crease: 0.8 });
    b.at({ y: h * 0.45, z: q * 1.02 }, () => foldedStar(b, q * 0.46, 8, 0.46, 0.1));
  });
}

// ---------------------------------------------------------------- the bar

export function roundBar(r: Room): void {
  const { b, dice } = r, { height: top, inner, outer, from, to } = BAR, h = top - 0.06, bays = 9, step = (to - from) / bays, deep = outer - inner - 0.1;
  const chord = 2 * (MIDDLE + deep / 2) * Math.sin(step / 2);
  for (let i = 0; i < bays; i++) {
    const a = from + (i + 0.5) * step;
    r.at(onBar(a, MIDDLE, 0), () => {
      b.use('paint', MULBERRY);
      box(b, 0, h / 2, 0, chord + 0.02, h, deep, 0.01, 2);
      panel(b, 0, h / 2 + 0.04, chord - 0.07, h - 0.2, deep / 2 + 0.004, MULBERRY);
      b.use('glass', GOLD);
      b.at({ y: h / 2 + 0.04, z: deep / 2 + 0.024 }, () => foldedStar(b, 0.06, 6, 0.4, 0.14));
      b.use('timber', HONEY.beam, 0.85);
      box(b, 0, 0.05, 0.02, chord + 0.03, 0.1, deep, 0.012, 2);
    });
  }
  for (let i = 0; i <= bays; i++) r.at(onBar(from + i * step, outer - 0.035, 0), () => {
    b.use('timber', HONEY.panel, dice.range(0.92, 1.1));
    lathe(b, [[0.034, 0.1], [0.038, 0.13], [0.024, 0.17], [0.032, 0.32], [0.026, 0.55], [0.022, 0.63], [0.036, 0.66], [0.038, h]], { segments: 14, crease: 9 });
  });
  // The drum under the pot, staved like a barrel, with copper hoops.
  b.at(onBar(BAR.pot, BAR.potAt, 0), () => {
    const q = BAR.drum - 0.03;
    b.use('timber', HONEY.panel);
    lathe(b, [[q - 0.02, 0], [q, 0.05], [q + 0.012, h * 0.5], [q, h]], { segments: 72, crease: 0.9, grainUp: true, shape: (a) => 1 - 0.012 * Math.abs(Math.sin(a * 11)) ** 0.3 });
    b.use('glass', COPPER);
    for (const y of [0.1, h * 0.38, h - 0.09]) lathe(b, [[q + 0.008, y - 0.024], [q + 0.02, y - 0.02], [q + 0.022, y + 0.02], [q + 0.008, y + 0.024]], { segments: 60, crease: 0.9 });
  });

  // One thick top along the bend, and a round one for the pot.
  const columns = 45, profile: readonly Point2[] = [[inner - 0.03, h], [inner - 0.045, h + 0.014], [inner - 0.045, top - 0.014], [inner - 0.03, top], [inner + 0.11, top], [MIDDLE, top], [outer - 0.08, top], [outer + 0.03, top], [outer + 0.045, top - 0.014], [outer + 0.045, h + 0.014], [outer + 0.03, h]];
  b.use('timber', HONEY.top, 1.05);
  surface(b, profile.length, columns, (i, j, out) => {
    const a = to + 0.012 - ((to - from + 0.024) * j) / (columns - 1), [q, y] = profile[i]!;
    out[0] = Math.cos(a) * q;
    out[1] = y;
    out[2] = Math.sin(a) * q;
  }, { uv: (i, j) => [((to - from) * MIDDLE * j) / (columns - 1), profile[i]![0] + profile[i]![1]], shade: (i, j) => (i > 3 && i < 8 ? 0.92 + 0.14 * Math.sin(i * 2.1 + Math.floor(j / 6) * 1.7) : 0.95) });
  r.at(onBar(to, MIDDLE, 0), () => {
    // The end where the host comes out.
    b.use('timber', HONEY.top);
    box(b, -0.03, h + 0.03, 0, 0.05, 0.062, outer - inner + 0.08, 0.014, 3);
  });
  b.at(onBar(BAR.pot, BAR.potAt, 0), () => {
    b.use('timber', HONEY.top, 1.12);
    lathe(b, [[BAR.drum, h], [BAR.drum + 0.014, h + 0.016], [BAR.drum + 0.014, top - 0.01], [BAR.drum, top + 0.006], [0, top + 0.006]], { segments: 60, crease: 0.8 });
  });
  // Foot rail of brass.
  b.use('glass', GOLD);
  for (const [a0, a1] of [[from + 0.02, BAR.pot - 0.17], [BAR.pot + 0.17, to]] as const) {
    tube(b, Array.from({ length: 13 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 12; return [Math.cos(a) * (outer + 0.1), 0.17, Math.sin(a) * (outer + 0.1)] as const; }), 0.017, 8);
    for (const t of [0.08, 0.92]) { const a = a0 + (a1 - a0) * t; tube(b, [[Math.cos(a) * outer * 0.98, 0.17, Math.sin(a) * outer * 0.98], [Math.cos(a) * (outer + 0.1), 0.17, Math.sin(a) * (outer + 0.1)]], 0.012, 6); }
  }
  dressBar(r);
}

function dressBar(r: Room): void {
  const { b } = r;
  // From the back wall: sweets in jars, then cups that are ready to be carried away, the pot, the kettle, more spice.
  for (const [a, q, holds, s] of [[0.075, 2.36, 'canes', 1.15], [0.14, 2.52, 'mallows', 1.05], [0.2, 2.34, 'pink', 0.92], [1.02, 2.36, 'cinnamon', 1.05], [0.955, 2.5, 'mallows', 0.88]] as const) {
    const { x, z } = onBar(a, q);
    jar(r, holds, x, BAR.height, z, s);
  }
  r.at(onBar(0.36, 2.5), () => {
    b.use('timber', HONEY.beam, 1.1);
    box(b, 0, 0.012, 0, 0.5, 0.024, 0.27, 0.01, 4);
    b.use('glass', GOLD);
    for (const s of [-1, 1]) tube(b, curve([[s * 0.25, 0.02, -0.07], [s * 0.29, 0.05, -0.04], [s * 0.29, 0.05, 0.04], [s * 0.25, 0.02, 0.07]], 4), 0.008, 6);
    for (const [x, z, kind, top] of [[-0.16, 0.03, 0, 'cream'], [0, -0.04, 1, 'mallows'], [0.15, 0.04, 3, 'cane'], [-0.08, 0.09, 2, 'cream'], [0.07, 0.09, 0, 'mallows']] as const) cup(r, kind, top, x, 0.024, z, -0.5 + kind * 0.6);
  });
  r.at(onBar(0.265, 2.6), () => r.candle(0, 0, 0, 0.13, 0.032));
  r.at(onBar(0.29, 2.68), () => r.candle(0, 0, 0, 0.07, 0.034, '#c4303a'));
  // The kettle sings on a little spirit stove.
  b.at({ ...onBar(0.99, 2.62), s: 0.92, ry: 0.9 }, () => b.at({ x: 0, y: 0 }, () => {
    b.use('coal', '#38302c');
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; tube(b, [[Math.sin(a) * 0.13, 0, Math.cos(a) * 0.13], [Math.sin(a) * 0.1, 0.1, Math.cos(a) * 0.1]], 0.008, 5); }
    lathe(b, [[0.112, 0.1], [0.12, 0.106], [0.112, 0.112], [0.09, 0.106]], { segments: 26, crease: 9 });
    b.use('glass', GOLD);
    lathe(b, [[0.05, 0.004], [0.055, 0.03], [0.02, 0.05], [0.014, 0.06]], { segments: 16, crease: 9 });
    b.at({ y: 0.114 }, () => kettle(b));
  }));
  // A counter bell, spoons in a cup, and a plate of gingerbread stars.
  b.at(onBar(0.52, 2.66), () => {
    b.use('glass', GOLD);
    lathe(b, [[0.048, 0], [0.048, 0.008], [0.044, 0.02], [0.03, 0.044], [0.008, 0.055], [0.008, 0.064], [0, 0.068]], { segments: 20, crease: 9 });
  });
  r.at(onBar(0.87, 2.34), () => {
    cup(r, 1, 'empty', 0, 0, 0, 0.5);
    b.use('glass', GOLD);
    for (let i = 0; i < 5; i++) b.at({ rx: 0.16 * Math.cos(i * 1.3), rz: 0.16 * Math.sin(i * 1.3), y: 0.03 }, () => { tube(b, [[0, 0, 0], [0, 0.15, 0]], 0.0035, 5); ball(b, 0, 0.165, 0, 0.015, 8, 6, 1.4); });
  });
}

/** Shelves of cups, jars and tins along X on a wall facing +Z, over a low cupboard. Origin on the floor at the wall. */
export function pantry(r: Room, w: number, start = 0): void {
  const { b, dice } = r, deep = 0.27, long = Math.ceil(w / 0.35), levels = [0.84, 1.24, 1.62] as const;
  b.use('paint', MULBERRY, 0.9);
  box(b, 0, 0.41, deep / 2, w, 0.82, deep, 0.012, long);
  const doors = Math.max(1, Math.round(w / 0.5));
  for (let i = 0; i < doors; i++) {
    const x = -w / 2 + ((i + 0.5) * w) / doors;
    panel(b, x, 0.44, w / doors - 0.05, 0.62, deep + 0.004, MULBERRY);
    knob(b, x + (i % 2 ? -1 : 1) * (w / doors / 2 - 0.09), 0.5, deep + 0.03, 0.016);
  }
  b.use('timber', '#7c2f2a', 0.8);
  box(b, 0, 1.36, 0.015, w - 0.03, 1.08, 0.02, 0.004, long);
  for (const s of [-1, 1]) {
    b.use('timber', HONEY.panel);
    box(b, s * (w / 2 - 0.02), 1.37, deep / 2 - 0.02, 0.04, 1.1, deep - 0.05, 0.01, 5);
  }
  for (const [level, y] of levels.entries()) {
    b.use('timber', HONEY.top, dice.range(0.94, 1.08));
    box(b, 0, y - 0.018, deep / 2 + (level ? -0.01 : 0.01), w, 0.036, deep + (level ? -0.03 : 0.03), 0.009, long);
  }
  // A crown with a row of cut-out scallops, fir and lights on top.
  b.use('timber', HONEY.beam);
  box(b, 0, 1.94, deep / 2, w + 0.06, 0.06, deep + 0.05, 0.014, long);
  b.use('cloth', '#a3303a', 1.1);
  const n = Math.round(w / 0.13);
  for (let i = 0; i < n; i++) b.at({ x: -w / 2 + ((i + 0.5) * w) / n, y: 1.905, z: deep + 0.004, rx: Math.PI / 2 }, () => lathe(b, [[0.062, -0.008], [0.064, 0], [0.058, 0.008], [0, 0.009]], { segments: 12, crease: 0.9 }));

  const jars: readonly JarOf[] = ['mallows', 'beans', 'canes', 'pink', 'cinnamon', 'drops'], tins = [RUBY, '#d9a34a', FOREST, CREAM, '#8c2a30'] as const;
  let k = start;
  for (const [level, y] of levels.entries()) {
    for (let x = -w / 2 + 0.13; x < w / 2 - 0.09; k++) {
      const what = (k * 3 + level * 2) % 7;
      if (what === 0 || what === 3) { jar(r, jars[(k + level) % jars.length]!, x, y, 0.13, 0.94); x += 0.19; }
      else if (what === 1) { tin(b, x, y, 0.13, 0.17 + 0.05 * (k % 2), 0.06, tins[k % tins.length]!); x += 0.16; }
      else if (what === 5) { r.candle(x - 0.02, y, 0.16, 0.1 + 0.03 * (k % 3), 0.028); x += 0.12; }
      else {
        // Cups two deep, some of them stacked.
        for (const [dx, dz, up] of [[0, 0.17, 0], [0.14, 0.17, 0], [0.07, 0.08, 0], [0.07, 0.165, 0.118]] as const) if (x + dx < w / 2 - 0.115 && (up === 0 || k % 2)) cup(r, k + (up ? 2 : 0) + (dx ? 1 : 0), 'empty', x + dx, y + up, dz, 0.5 + dice.spread(0.5), 0.96);
        x += 0.29;
      }
    }
  }
}

// ---------------------------------------------------------------- the pot

const MUGS = 8, TURN = (Math.PI * 2) / MUGS, RING = 0.325, FOOT = 0.03, GROWN = 1.08, TAP = 0.265, PACE = 7.4;

/** The great cocoa pot of beaten copper, 0.95 m tall, on the bar at the origin, its tap towards +Z. Its mugs are a part of their own. */
export function cocoaPot(r: Room): void {
  const { b, lit } = r;
  b.use('glass', COPPER);
  lathe(b, [[0.14, 0.03], [0.146, 0.05], [0.086, 0.085], [0.074, 0.125], [0.115, 0.17], [0.2, 0.235], [0.24, 0.32], [0.242, 0.4], [0.215, 0.49], [0.16, 0.565], [0.124, 0.62], [0.12, 0.66], [0.142, 0.7]], { segments: 72, crease: 9, shape: (a, y) => 1 + 0.009 * Math.sin(a * 24 + Math.floor(y * 30)) * Math.sin(y * 95) });
  lathe(b, [[0.146, 0.716], [0.138, 0.732], [0.1, 0.752], [0.082, 0.775], [0.06, 0.8], [0.026, 0.812]], { segments: 48, crease: 9 });
  b.use('glass', GOLD);
  for (const [q, y, t] of [[0.24, 0.36, 0.013], [0.142, 0.708, 0.013], [0.13, 0.605, 0.009], [0.09, 0.09, 0.012], [0.148, 0.04, 0.014]] as const) lathe(b, [[q - 0.004, y - t], [q + 0.007, y - t * 0.5], [q + 0.007, y + t * 0.5], [q - 0.004, y + t]], { segments: 60, crease: 9 });
  lathe(b, [[0.026, 0.808], [0.014, 0.822], [0.034, 0.852], [0.034, 0.868], [0.012, 0.896], [0, 0.9]], { segments: 18, crease: 9 });
  for (const s of [-1, 1]) {
    tube(b, curve([[s * 0.125, 0.64, 0], [s * 0.25, 0.675, 0], [s * 0.315, 0.55, 0], [s * 0.222, 0.44, 0]], 6), 0.013, 9);
    b.use('timber', '#6b4527');
    b.at({ x: s * 0.302, y: 0.56, rz: s * -0.12 }, () => lathe(b, [[0.013, -0.055], [0.021, -0.04], [0.023, 0], [0.021, 0.04], [0.013, 0.055]], { segments: 14, crease: 9 }));
    b.use('glass', GOLD);
  }
  // A ring of stars round the belly, a ruby in each.
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    b.at({ x: Math.sin(a) * 0.233, y: 0.445, z: Math.cos(a) * 0.233, ry: a, rx: -0.34 }, () => { b.use('glass', GOLD); foldedStar(b, 0.03, 8, 0.46, 0.2); b.use('glass', '#d02a38'); ball(b, 0, 0, 0.008, 0.009, 8, 6); });
  }
  // The tap: barrel, spout and a crossbar with a porcelain knob.
  b.use('glass', GOLD);
  b.at({ y: 0.31, z: 0.19, rx: Math.PI / 2 }, () => lathe(b, [[0.034, 0], [0.034, 0.02], [0.02, 0.026], [0.02, 0.09], [0.028, 0.1], [0.028, 0.15], [0.018, 0.158], [0, 0.16]], { segments: 18, crease: 0.9 }));
  b.at({ y: TAP, z: RING }, () => lathe(b, [[0.012, 0], [0.016, 0.004], [0.017, 0.04]], { segments: 14 }));
  tube(b, [[0, 0.33, RING], [0, 0.375, RING]], 0.007, 7);
  tube(b, [[-0.04, 0.378, RING], [0.04, 0.378, RING]], 0.0075, 7);
  b.use('paint', CREAM);
  ball(b, 0, 0.392, RING, 0.016, 12, 8);
  // A spirit flame keeps it hot, seen through the foot.
  lit.use('paint');
  r.shine('#ff9a3c', 1.4);
  lathe(lit, [[0.06, 0.028], [0, 0.03]], { segments: 14 });
  b.at({ y: 0.585, z: 0.168, rx: -0.52 }, () => bow(b, 0, 0, 0, 0.115, RUBY));
}

/** Mugs that ride round the pot on a brass ring: each stops under the tap, fills, gets its marshmallows, and moves on. They are emptied behind the pot. */
export function mugRing(materials: MaterialLibrary, place: { x: number; y: number; z: number; ry: number }): Moving {
  const surfaceOf = (key: string) => resolveMaterial(materials, key as Parameters<typeof resolveMaterial>[1], 'row');
  const root = new Group(), wheel = new Group();
  root.name = 'cocoa ring';
  root.position.set(place.x, place.y, place.z);
  root.rotation.y = place.ry;
  const ring = template((b) => {
    b.use('glass', GOLD);
    lathe(b, [[BAR.drum - 0.02, 0.006], [BAR.drum - 0.012, 0.012], [BAR.drum - 0.02, 0.026], [0.24, FOOT - 0.002], [0.17, 0.02]], { segments: 72, crease: 0.9 });
    for (let i = 0; i < MUGS; i++) {
      const a = i * TURN;
      b.at({ x: Math.sin(a) * RING, y: FOOT, z: Math.cos(a) * RING, ry: a - 0.9, s: GROWN }, () => cupModel(b, [RUBY, CREAM, '#d9a34a', CREAM][i % 4]!, 'empty'));
    }
  });
  const add = (parent: Group, model: Builder) => { for (const [key, buffer] of model.buffers) if (buffer.indices) parent.add(new Mesh(buffer.toGeometry(true), surfaceOf(key))); };
  add(wheel, ring);
  const jet = new Group();
  add(jet, template((b) => { b.use('glass', COCOA); lathe(b, [[0.0075, 0], [0.0062, 0.5], [0.0085, 1]], { segments: 9, crease: 9 }); }));
  jet.position.z = RING;
  root.add(wheel, jet);

  const many = (model: Builder, count: number, key: string) => {
    const mesh = new InstancedMesh(model.buffers.get(key as 'paint')!.toGeometry(true), surfaceOf(key), 0), matrices = new InstancedBufferAttribute(new Float32Array(count * 16), 16);
    matrices.setUsage(DynamicDrawUsage);
    mesh.instanceMatrix = matrices;
    mesh.count = count;
    mesh.frustumCulled = false;
    wheel.add(mesh);
    return matrices;
  };
  const cocoa = many(template((b) => { b.use('plaster', COCOA); lathe(b, [[0.0485, 0], [0, 0.0015]], { segments: 20 }); }), MUGS, 'plaster');
  const sweets = many(template((b) => { b.use('paint', '#fbf1de'); mallow(b); }), MUGS * 4, 'paint');
  const matrix = new Matrix4(), turn = new Matrix4();

  const update = (time: number) => {
    const round = Math.floor(time / PACE), f = time - round * PACE, slide = Math.min(1, f / 1.3), ease = slide * slide * (3 - 2 * slide);
    wheel.rotation.y = (round + ease) * TURN;
    const flows = smoothstep(1.5, 1.7, f) * (1 - smoothstep(5.0, 5.15, f)), filled = smoothstep(1.6, 5.1, f);
    jet.visible = flows > 0;
    const surfaceAt = FOOT + (0.032 + 0.07 * filled) * GROWN;
    jet.position.y = surfaceAt;
    jet.scale.set(flows * (1 + 0.08 * Math.sin(time * 31)), TAP - surfaceAt, flows);
    for (let i = 0; i < MUGS; i++) {
      // Stations are counted from the tap in the direction of travel.
      let station = (((i + round) % MUGS) + MUGS) % MUGS;
      const rests = ease >= 1;
      if (rests) station = (station + 1) % MUGS;
      const s = rests ? station : station + ease, behind = 1 - smoothstep(4.0, 4.9, s), empty = !rests && station === MUGS - 1;
      const pours = rests && station === 0, level = pours ? filled : empty ? 0 : behind;
      const a = i * TURN, x = Math.sin(a) * RING, z = Math.cos(a) * RING;
      const wide = level > 0.002 ? GROWN * (0.86 + 0.14 * level) : 0;
      matrix.makeScale(wide, wide, wide).setPosition(x, FOOT + (0.032 + 0.07 * level) * GROWN, z);
      matrix.toArray(cocoa.array, i * 16);
      for (let k = 0; k < 4; k++) {
        const lands = pours ? smoothstep(5.4 + k * 0.22, 5.75 + k * 0.22, f) : level > 0.6 ? 1 : 0, b = k * 1.7 + i, q = k ? 0.026 : 0.004;
        const size = lands > 0 ? 1.1 : 0, bob = 0.002 * Math.sin(time * 1.7 + k * 2 + i);
        turn.makeRotationY(b * 2);
        matrix.makeRotationX(0.5 * Math.sin(b * 3)).multiply(turn);
        const e = matrix.elements;
        for (let c = 0; c < 11; c++) e[c]! *= size;
        matrix.setPosition(x + Math.sin(b) * q, FOOT + 0.096 * GROWN * (level > 0.6 ? 1 : 0.6) + bob + (1 - lands * lands) * 0.13, z + Math.cos(b) * q);
        matrix.toArray(sweets.array, (i * 4 + k) * 16);
      }
    }
    cocoa.needsUpdate = sweets.needsUpdate = true;
  };
  return { parts: [root], update };
}

/** Where the pot, the kettle and the full cups steam, in the coordinates of the bar. */
export function barVents(): Vent[] {
  const at = (angle: number, radius: number, y: number) => { const p = onBar(angle, radius, BAR.height + y); return [p.x, p.y, p.z] as const; };
  const pot = onBar(BAR.pot, BAR.potAt), out = (d: number, side: number) => [pot.x + Math.cos(BAR.pot) * d + Math.sin(BAR.pot) * side, BAR.height + 0.15, pot.z + Math.sin(BAR.pot) * d - Math.cos(BAR.pot) * side] as const;
  return [
    { position: [pot.x, BAR.height + 0.8, pot.z], rise: 0.95, width: 0.3, strength: 1.25 },
    { position: out(RING, 0), rise: 0.4, width: 0.11, strength: 0.8 }, { position: out(RING * 0.7, RING * 0.7), rise: 0.42, width: 0.11, strength: 0.8 },
    { position: at(0.99, 2.62, 0.36), rise: 0.62, width: 0.2 },
    { position: at(0.36, 2.55, 0.19), rise: 0.45, width: 0.16, strength: 0.8 },
  ];
}
