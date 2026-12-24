import type { Vec3 } from '../../contracts';
import { FAR, NEAR, type Builder, template } from '../kit/builder';
import { arc, ball, beam, box, curve, hang, lathe, tube } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { BRASS, FIR, IRON, PAINT, STONE, TIMBER, WOOD, type BulbColor } from '../palette';
import type { Site } from '../site';
import { garland, sprig, wreath } from './greenery';
import { lanternBody } from './openings';

/** Street furniture. Origins on the ground, fronts facing +Z. */

/** Cast-iron street lamp, 3.4 m tall, with snow on its hat and a drift at its foot. */
export function streetLamp(site: Site, options: { wreath?: boolean; double?: boolean; intensity?: number; range?: number; alwaysOn?: boolean } = {}): void {
  const { b, dice } = site;
  b.use('metal', IRON);
  lathe(b, [[0.21, 0], [0.21, 0.1], [0.17, 0.14], [0.15, 0.34], [0.17, 0.38], [0.13, 0.44], [0.085, 0.6], [0.07, 0.9]], { segments: 10, crease: 0.7 });
  lathe(b, [[0.052, 0.88], [0.046, 2.55], [0.085, 2.6], [0.085, 2.66], [0.045, 2.7], [0.04, 2.82]], { segments: 8, crease: 0.7 });
  for (const y of [1.05, 1.75]) lathe(b, [[0.05, y - 0.05], [0.078, y - 0.02], [0.078, y + 0.02], [0.05, y + 0.05]], { segments: 8 });
  const heads: Vec3[] = options.double ? [[-0.5, 2.66, 0], [0.5, 2.66, 0]] : [[0, 2.8, 0]];
  if (options.double) {
    b.use('metal', IRON);
    tube(b, curve([[-0.5, 2.62, 0], [-0.44, 2.44, 0], [-0.16, 2.5, 0], [0, 2.62, 0], [0.16, 2.5, 0], [0.44, 2.44, 0], [0.5, 2.62, 0]], 4), 0.02, 6);
    lathe(b, [[0.04, 2.8], [0.07, 2.88], [0, 3.02]], { segments: 8 });
  } else {
    for (const side of [-1, 1]) {
      const scroll = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 11) * Math.PI * 2.4 - 1.4;
        const r = 0.11 * (1 - i / 15);
        return [side * (0.13 + Math.cos(a) * r * 0.9), 2.62 + Math.sin(a) * r, 0] as const;
      });
      tube(b, scroll, 0.012, 5);
    }
  }
  for (const [x, y, z] of heads) {
    b.at({ x, y, z, s: 1.32, ry: dice.range(0, 1) }, () => lanternBody(site));
    site.lamp(x, y + 0.26, z, options.intensity ?? 30, options.range ?? 11, { alwaysOn: options.alwaysOn });
  }
  if (options.wreath) wreath(site, 0, 2.12, 0.1, 0.24);
  b.use('snow', '#eef3fb');
  lathe(b, [[0.225, 0.08], [0.23, 0.13], [0.175, 0.19], [0.14, 0.2]], { segments: 10, crease: 9 });
  snowMound(b, 0.62, 0.55, 0.16, dice.next() * 9, 4, 12);
}

export function bench(site: Site, snowy = true): void {
  const { b, dice } = site;
  const w = 1.7;
  b.use('metal', IRON);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.16);
    tube(b, curve([[x, 0, 0.27], [x, 0.22, 0.2], [x, 0.4, 0.26], [x, 0.43, 0.02], [x, 0.44, -0.18], [x, 0.7, -0.27], [x, 0.98, -0.34]], 3), 0.024, 5);
    tube(b, curve([[x, 0.42, -0.14], [x, 0.2, -0.16], [x, 0, -0.28]], 3), 0.022, 5);
    tube(b, curve([[x, 0.42, 0.24], [x, 0.64, 0.28], [x, 0.7, 0.12], [x, 0.68, -0.24]], 3), 0.02, 5);
  }
  for (let i = 0; i < 4; i++) {
    b.use('planks', WOOD.plank, dice.range(0.8, 1.15));
    box(b, 0, 0.465, 0.22 - i * 0.125, w + dice.spread(0.02), 0.04, 0.11, 0.012, 2);
  }
  for (let i = 0; i < 3; i++) {
    b.use('planks', WOOD.plank, dice.range(0.8, 1.15));
    b.at({ y: 0.64 + i * 0.13, z: -0.245 - i * 0.037, rx: -0.27 }, () => box(b, 0, 0, 0, w, 0.11, 0.035, 0.012, 2));
  }
  if (!snowy) return;
  b.at({ x: -0.2, y: 0.485, z: 0.02 }, () => snowPad(b, w - 0.46, 0.44, 0.11, { step: 0.2, seed: dice.next() * 9, rough: 0.7, drift: (x, z) => Math.max(0, -z) * 0.25 + Math.max(0, -x) * 0.08 }));
  b.at({ y: 0.95, z: -0.33 }, () => snowPad(b, w - 0.05, 0.07, 0.075, { step: 0.25, seed: dice.next() * 9, rough: 0.7 }));
}

export function crate(site: Site, s: number, content?: 'apples' | 'fir' | 'snow'): void {
  const { b, dice } = site;
  const h = s * 0.78;
  for (const [ry, w] of [[0, s], [Math.PI, s], [Math.PI / 2, s], [-Math.PI / 2, s]] as const) {
    b.at({ ry }, () => {
      for (let i = 0; i < 3; i++) {
        b.use('planks', WOOD.pale, dice.range(0.7, 1.12));
        box(b, 0, h * (i + 0.5) / 3, w / 2 - 0.02, w - 0.03, h / 3 - 0.02, 0.028, 0.008);
      }
      b.use('timber', WOOD.plank, 0.9);
      box(b, w / 2 - 0.035, h / 2, w / 2 - 0.004, 0.07, h, 0.035, 0.01);
      box(b, -w / 2 + 0.035, h / 2, w / 2 - 0.004, 0.07, h, 0.035, 0.01);
    });
  }
  b.use('planks', WOOD.old, 0.5);
  box(b, 0, h * 0.62, 0, s - 0.06, 0.03, s - 0.06, 0.005);
  if (content === 'apples') {
    for (let i = 0; i < 14; i++) {
      b.use('paint', dice.chance(0.75) ? PAINT.red : PAINT.mustard, dice.range(0.8, 1.15));
      ball(b, dice.spread(s * 0.34), h * 0.76 + dice.range(0, 0.06), dice.spread(s * 0.34), 0.055, 7, 5);
    }
  } else if (content === 'fir') {
    for (let i = 0; i < 34; i++) {
      b.use('pine', dice.pick([FIR.mid, FIR.light, FIR.deep]));
      sprig(b, [dice.spread(s * 0.34), h * 0.7, dice.spread(s * 0.34)], [dice.spread(0.8), 1, dice.spread(0.8)], dice.range(0.2, 0.38), 0.04);
    }
  } else b.at({ y: h - 0.02 }, () => snowPad(b, s - 0.02, s - 0.02, 0.13, { step: 0.18, seed: dice.next() * 9 }));
}

export function barrel(site: Site, snowy = true): void {
  const { b, dice } = site;
  const staves = 14;
  const profile = [[0.25, 0], [0.29, 0.16], [0.315, 0.4], [0.31, 0.52], [0.28, 0.74], [0.255, 0.86]] as const;
  for (let i = 0; i < staves; i++) {
    b.use('planks', WOOD.plank, dice.range(0.72, 1.12));
    lathe(b, profile, { segments: 1, from: (i / staves) * Math.PI * 2 + 0.012, to: ((i + 1) / staves) * Math.PI * 2 - 0.012, grainUp: true, crease: 9 });
  }
  b.use('planks', WOOD.old, 0.35);
  lathe(b, profile.map(([r, y]) => [r - 0.008, y] as const), { segments: staves });
  b.use('planks', WOOD.plank, 0.75);
  lathe(b, [[0.25, 0.82], [0, 0.821]], { segments: staves });
  b.use('metal', '#4a4d58');
  for (const [r, y] of [[0.288, 0.12], [0.318, 0.3], [0.315, 0.56], [0.283, 0.75]]) lathe(b, [[r - 0.01, y - 0.03], [r + 0.008, y - 0.025], [r + 0.008, y + 0.025], [r - 0.01, y + 0.03]], { segments: staves });
  if (snowy) b.at({ y: 0.85 }, () => snowDome(b, 0.24, 0.17, dice.next() * 9, 14, 0.045));
}

/** Curved wooden sledge lying on the snow, or leaning when the caller tilts it. */
export function sledge(site: Site, color: string = PAINT.red, load = false): void {
  const { b, dice } = site;
  for (const side of [-1, 1]) {
    const x = side * 0.24;
    b.use('metal', '#6a6d78');
    tube(b, curve([[x, 0.02, -0.55], [x, 0.015, 0.2], [x, 0.03, 0.5], [x, 0.16, 0.74], [x, 0.34, 0.72], [x, 0.36, 0.6]], 4), 0.016, 5);
    b.use('paint', color);
    tube(b, curve([[x, 0.05, -0.55], [x, 0.045, 0.2], [x, 0.06, 0.5], [x, 0.19, 0.7], [x, 0.33, 0.68]], 4), 0.026, 5);
    for (const z of [-0.42, 0.02, 0.4]) beam(b, [x, 0.04, z], [x * 0.96, 0.25, z - 0.02], 0.035, 0.04);
  }
  for (let i = 0; i < 5; i++) {
    b.use('planks', WOOD.pale, dice.range(0.8, 1.12));
    box(b, (i - 2) * 0.112, 0.265, -0.05, 0.095, 0.026, 1.12, 0.01, 2);
  }
  b.use('paint', color);
  for (const z of [-0.42, 0.02, 0.4]) box(b, 0, 0.24, z, 0.56, 0.034, 0.06, 0.01);
  b.use('cloth', PAINT.cream, 0.8);
  tube(b, curve([[-0.24, 0.35, 0.7], [-0.14, 0.12, 1.0], [0.06, 0.03, 1.16], [0.2, 0.12, 0.98], [0.24, 0.35, 0.7]], 4), 0.011, 4);
  if (!load) b.at({ y: 0.28, z: -0.1 }, () => snowPad(b, 0.5, 0.9, 0.07, { step: 0.2, seed: dice.next() * 9, rough: 0.8 }));
}

export function shovel(b: Builder): void {
  b.use('timber', WOOD.pale);
  beam(b, [0, 0.36, 0], [0, 1.3, 0], 0.034, 0.034, { bevel: 0.012, bend: 0.01, seg: 4 });
  beam(b, [-0.09, 1.3, 0], [0.09, 1.3, 0], 0.036, 0.036, { bevel: 0.014 });
  b.use('planks', PAINT.blue);
  box(b, 0, 0.2, 0.02, 0.36, 0.4, 0.03, 0.012);
  b.use('metal', '#6a6d78');
  box(b, 0, 0.015, 0.02, 0.38, 0.04, 0.034, 0.008);
}

export function broom(b: Builder): void {
  b.use('timber', WOOD.plank);
  beam(b, [0, 0.4, 0], [0, 1.5, 0], 0.03, 0.03, { bevel: 0.012 });
  b.use('timber', '#a07a44');
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    beam(b, [Math.cos(a) * 0.025, 0.52, Math.sin(a) * 0.025], [Math.cos(a) * 0.11, 0, Math.sin(a) * 0.08], 0.02, 0.02, { bevel: 0.004 });
  }
  b.use('cloth', PAINT.red);
  lathe(b, [[0.045, 0.4], [0.055, 0.42], [0.05, 0.47], [0.035, 0.5]], { segments: 7 });
}

/** Tub with a small fir, lights and a red pot band. */
export function pottedFir(site: Site, height = 1.5, lights: BulbColor | null = 'gold'): void {
  const { b, dice } = site;
  b.use('planks', WOOD.plank);
  lathe(b, [[0.2, 0], [0.26, 0.36], [0.23, 0.36], [0.22, 0.3], [0, 0.3]], { segments: 10, facets: true, grainUp: true });
  b.use('paint', PAINT.red);
  lathe(b, [[0.238, 0.2], [0.256, 0.2], [0.262, 0.27], [0.244, 0.27]], { segments: 10, facets: true });
  b.at({ y: 0.3 }, () => snowDome(b, 0.17, 0.08, dice.next() * 9, 10));
  b.at({ y: 0.32, ry: dice.range(0, 6) }, () => firBody(b, dice.next, height, { tiers: 10, snow: 0.55, spread: 0.33, fine: true }));
  if (!lights) return;
  for (let i = 0; i < 26; i++) {
    const t = (i + 0.5) / 26;
    const a = t * Math.PI * 9;
    const r = (1 - t) * height * 0.3 + 0.03;
    site.bulb(Math.sin(a) * r, 0.46 + t * height * 0.86, Math.cos(a) * r, lights, 0.026);
  }
}

/**
 * Small conifer: whorls of drooping sprays around a trunk, each spray a ridged blade with a serrated edge.
 * Used for potted firs and for garden trees up to about 6 m.
 */
export function firBody(b: Builder, next: () => number, height: number, options: { tiers?: number; snow?: number; spread?: number; teeth?: number; fine?: boolean } = {}): void {
  const { tiers = 9, snow = 0.8, spread = 0.36, teeth = 5, fine = false } = options;
  b.use('bark', '#4b382c');
  lathe(b, [[height * 0.03, -0.1], [height * 0.022, height * 0.3], [0.008, height * 0.96]], { segments: 6, grainUp: true });
  b.use('pine', FIR.deep, 0.75);
  lathe(b, [[height * spread * 0.32, height * 0.14], [height * spread * 0.26, height * 0.35], [0, height * 0.9]], { segments: 7 });
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 0.4);
    const y = height * (0.12 + 0.82 * f);
    const reach = height * spread * (1 - f) ** 0.85 + height * 0.05;
    const count = Math.max(6, Math.round(11 - f * 4));
    const offset = next() * 6;
    for (let i = 0; i < count; i++) {
      const a = offset + (i / count) * Math.PI * 2 + (next() - 0.5) * 0.25;
      const l = reach * (0.86 + next() * 0.28);
      b.at({ y: y + (next() - 0.5) * height * 0.03, ry: a, rx: 0.38 - f * 0.75 + (next() - 0.5) * 0.12 }, () => {
        b.use('pine', next() < 0.35 ? FIR.light : FIR.mid, 0.85 + next() * 0.3);
        b.only(NEAR, () => {
          if (!fine) return spray(b, l, l * 0.42 + height * 0.012, teeth);
          // Seen from two metres: a leading twig and two side twigs instead of one broad blade.
          spray(b, l, l * 0.17 + 0.012, 4);
          for (const side of [-1, 1]) b.at({ z: l * (0.14 + next() * 0.16), ry: side * (0.55 + next() * 0.25), rz: -side * 0.15 }, () => spray(b, l * (0.55 + next() * 0.15), l * 0.13 + 0.01, 3));
        });
        b.only(FAR, () => spray(b, l, l * 0.42 + height * 0.012, 2));
        if (next() < snow) {
          b.use('snow', '#eef3fb');
          sprayCap(b, l * (0.68 + next() * 0.2), l * 0.17 + height * 0.004, height * 0.012);
        }
      });
    }
  }
  b.use('pine', FIR.light);
  sprig(b, [0, height * 0.9, 0], [0, 1, 0], height * 0.13, height * 0.018);
}

/** Drooping needle blade along +Z: ridge in the middle, saw-tooth edge, closed below. */
export function spray(b: Builder, length: number, width: number, teeth: number): void {
  const droop = (t: number) => -length * 0.2 * t * t + length * 0.05 * t;
  const spine: number[] = [], under: number[] = [];
  for (let i = 0; i <= teeth; i++) {
    const t = i / teeth;
    spine.push(b.v(0, droop(t) + width * 0.16 * (1 - t), t * length, 0, 1, 0.2, t * length, 0, 0.65 + t * 0.5));
    under.push(b.v(0, droop(t) - width * 0.08, t * length, 0, -1, 0, t * length, 0, 0.55));
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < teeth; i++) {
      const t0 = i / teeth, t = Math.min(1, (i + 1.25) / teeth);
      const w = width * (1 - t0 * 0.66) * (i === 0 ? 0.78 : 1);
      const x = side * w, y = droop(t) - w * 0.2, z = t * length;
      const tip = b.v(x, y, z, side * 0.5, 0.85, 0.15, z, x, 0.95 + t * 0.35);
      const low = b.v(x, y, z, 0, -1, 0, z, x, 0.5);
      if (side > 0) {
        b.tri(spine[i], spine[i + 1], tip);
        b.tri(under[i], low, under[i + 1]);
      } else {
        b.tri(spine[i], tip, spine[i + 1]);
        b.tri(under[i], under[i + 1], low);
      }
    }
  }
}

/** Snow lying along a spray. */
export function sprayCap(b: Builder, length: number, width: number, thick: number): void {
  const droop = (t: number) => -length * 0.2 * t * t + length * 0.05 * t;
  const rows = [0.18, 0.4, 0.66, 0.9];
  const ids = rows.map((t, i) => {
    const w = width * [0.5, 1, 0.8, 0.12][i], h = thick * [0.6, 1.3, 1.1, 0.5][i] + width * 0.1;
    const y = droop(t), z = t * length;
    return [b.v(-w, y - w * 0.18, z, -0.8, 0.5, 0, z, 0), b.v(0, y + h + width * 0.1, z, 0, 1, 0.1, z, w), b.v(w, y - w * 0.18, z, 0.8, 0.5, 0, z, 2 * w)];
  });
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 2; k++) b.quad(ids[i + 1][k], ids[i + 1][k + 1], ids[i][k + 1], ids[i][k]);
  }
}

export const gardenFir = (next: () => number, backdrop = false) =>
  template((b) => {
    b.backdrop = backdrop;
    firBody(b, next, 1, { tiers: 10, snow: 0.85, spread: 0.3, teeth: 4 });
  });

/** Wishing well with a small shingled roof and a bucket. */
export function well(site: Site): void {
  const { b, dice } = site;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2;
      b.use('stone', dice.chance(0.3) ? STONE.warm : STONE.grey, dice.range(0.8, 1.2));
      b.at({ x: Math.sin(a) * 0.78, y: 0.1 + row * 0.2, z: Math.cos(a) * 0.78, ry: a }, () => box(b, 0, 0, 0, 0.4, 0.19, 0.27 + dice.spread(0.02), 0.035));
    }
  }
  b.use('coal', '#1a2036');
  lathe(b, [[0.72, 0.5], [0, 0.501]], { segments: 14 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.use('stone', STONE.light, dice.range(0.9, 1.1));
    b.at({ x: Math.sin(a) * 0.8, y: 0.85, z: Math.cos(a) * 0.8, ry: a }, () => {
      box(b, 0, 0, 0, 0.55, 0.12, 0.36, 0.03);
      b.at({ y: 0.055, z: 0.04 }, () => snowPad(b, 0.52, 0.28, 0.1, { step: 0.2, seed: i }));
    });
  }
  for (const side of [-1, 1]) {
    b.use('timber', TIMBER.brown);
    beam(b, [side * 0.82, 0.8, 0], [side * 0.8, 2.25, 0], 0.13, 0.13, { bevel: 0.02, up: [0, 0, 1], seg: 3 });
    beam(b, [side * 0.8, 1.7, 0], [side * 0.8, 2.12, 0.45], 0.07, 0.07);
    beam(b, [side * 0.8, 1.7, 0], [side * 0.8, 2.12, -0.45], 0.07, 0.07);
  }
  b.use('timber', WOOD.plank);
  beam(b, [-0.95, 1.55, 0], [1.05, 1.55, 0], 0.13, 0.13, { bevel: 0.05 });
  b.use('metal', IRON);
  tube(b, [[1.05, 1.55, 0], [1.12, 1.55, 0], [1.12, 1.32, 0], [1.26, 1.32, 0]], 0.018, 5);
  b.use('cloth', '#b09a72');
  tube(b, [[0.1, 1.5, 0.06], [0.1, 1.12, 0.06]], 0.014, 5);
  b.use('planks', WOOD.pale);
  b.at({ x: 0.1, y: 0.88, z: 0.06 }, () => lathe(b, [[0, 0], [0.1, 0], [0.13, 0.22], [0.115, 0.22], [0.1, 0.06]], { segments: 10, facets: true, grainUp: true }));
  for (const side of [-1, 1]) {
    b.at({ y: 2.5, z: side * 0.38, rx: side * 0.72 }, () => {
      b.use('planks', WOOD.old);
      box(b, 0, 0, 0, 2.2, 0.05, 1.05, 0.012);
      b.at({ y: 0.02 }, () => snowPad(b, 2.2, 1.05, 0.17, { step: 0.24, seed: side * 3, over: 0.07 }));
    });
  }
  site.icicles([-1, 2.08, 0.82], [1, 2.08, 0.82], 4);
  b.at({ x: 0, y: 1.58, z: 0.42, s: 0.62 }, () => lanternBody(site));
}

export function woodpile(site: Site, w: number, rows: number): void {
  const { b, dice } = site;
  const r = 0.09;
  for (let row = 0; row < rows; row++) {
    const count = Math.floor(w / (r * 2)) - (row % 2);
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + r + (row % 2) * r + i * r * 2, y = r + row * r * 1.74;
      const rr = r * dice.range(0.86, 1.03);
      b.use('bark', '#5a4334', dice.range(0.75, 1.2));
      tube(b, [[x, y, -0.32], [x, y, 0.3 + dice.spread(0.03)]], rr, 7);
      b.use('timber', '#b58a5c', dice.range(0.85, 1.12));
      const z = 0.337;
      const c = b.v(x, y, z, 0, 0, 1, 0, 0);
      const rim = arc(x, y, rr * 0.88, 0, Math.PI * 2, 7).map(([px, py]) => b.v(px, py, z, 0, 0, 1, px - x, py - y, 0.85));
      for (let k = 0; k < 7; k++) b.tri(c, rim[k], rim[k + 1]);
    }
  }
  b.at({ y: rows * r * 1.74 + 0.03 }, () => snowPad(b, w - 0.05, 0.62, 0.2, { step: 0.22, seed: w, over: 0.05, rough: 0.7 }));
}

/** Rough garden wall with coping and snow, along X. */
export function stoneWall(site: Site, length: number, height: number): void {
  const { b, dice } = site;
  const rows = Math.max(2, Math.round(height / 0.34));
  const h = height / rows;
  for (let row = 0; row < rows; row++) {
    for (let x = -length / 2; x < length / 2 - 0.02; ) {
      const w = Math.min(dice.range(0.4, 0.85), length / 2 - x);
      b.use('stone', dice.chance(0.25) ? STONE.warm : STONE.grey, dice.range(0.78, 1.18));
      box(b, x + w / 2, h * (row + 0.5), dice.spread(0.02), w - 0.014, h - 0.014, 0.42, 0.04);
      x += w;
    }
  }
  b.use('stone', STONE.dark, 0.6);
  box(b, 0, height / 2, 0, length - 0.05, height - 0.05, 0.3);
  b.use('stone', STONE.light);
  box(b, 0, height + 0.05, 0, length + 0.08, 0.11, 0.56, 0.03, Math.ceil(length / 1.5));
  b.at({ y: height + 0.1 }, () => snowPad(b, length + 0.05, 0.54, 0.24, { step: 0.36, seed: length, over: 0.06, rough: 0.6 }));
}

/** Two-wheeled handcart loaded with parcels or firs. */
export function handcart(site: Site, draw: () => void): void {
  const { b, dice } = site;
  for (const side of [-1, 1]) {
    const x = side * 0.52;
    b.use('timber', PAINT.wine);
    const rim = arc(0, 0.42, 0.4, 0, Math.PI * 2, 18).slice(0, 18).map(([z, y]) => [x, y, z] as const);
    tube(b, rim, 0.032, 6, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      beam(b, [x, 0.42, 0], [x, 0.42 + Math.sin(a) * 0.39, Math.cos(a) * 0.39], 0.028, 0.034, { bevel: 0.008 });
    }
    b.use('metal', BRASS);
    ball(b, x + side * 0.03, 0.42, 0, 0.055, 7, 5);
    b.use('timber', WOOD.plank);
    beam(b, [side * 0.38, 0.52, -0.6], [side * 0.34, 0.66, 1.35], 0.05, 0.06, { bevel: 0.012 });
    beam(b, [side * 0.4, 0, -0.5], [side * 0.4, 0.5, -0.5], 0.05, 0.05);
  }
  b.use('timber', WOOD.plank);
  beam(b, [-0.36, 0.66, 1.28], [0.36, 0.66, 1.28], 0.04, 0.04);
  for (let i = 0; i < 6; i++) {
    b.use('planks', WOOD.pale, dice.range(0.75, 1.1));
    box(b, -0.35 + i * 0.14, 0.6, 0, 0.13, 0.035, 1.25, 0.01);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      b.use('planks', WOOD.pale, dice.range(0.75, 1.1));
      box(b, side * 0.43, 0.7 + i * 0.13, 0, 0.03, 0.115, 1.25, 0.01);
      box(b, 0, 0.7 + i * 0.13, side * 0.61, 0.84, 0.115, 0.03, 0.01);
    }
  }
  b.at({ y: 0.62 }, draw);
}

/** Bulbs on a wire between two world points, optionally with fir and a hanging star or lantern. */
export function festoon(site: Site, from: Vec3, to: Vec3, sag: number, colors: readonly BulbColor[], options: { fir?: boolean; every?: number; size?: number; lantern?: boolean } = {}): void {
  const { b } = site;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const path = hang(from, to, sag, 14);
  if (options.fir) garland(site, path, { radius: 0.075, bulbs: null });
  else {
    b.use('metal', IRON);
    tube(b, path, 0.012, 4);
  }
  const count = Math.round(length / (options.every ?? 0.42));
  for (let i = 1; i < count; i++) {
    const t = i / count;
    const p = [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t] as const;
    site.bulb(p[0], p[1] - (options.size ?? 0.062) - (options.fir ? 0.06 : 0), p[2], colors[i % colors.length], options.size ?? 0.062);
  }
  if (options.lantern) {
    const mid: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sag, (from[2] + to[2]) / 2];
    b.use('metal', IRON);
    tube(b, [mid, [mid[0], mid[1] - 0.2, mid[2]]], 0.01, 4);
    b.at({ x: mid[0], y: mid[1] - 0.85, z: mid[2], s: 1.3 }, () => lanternBody(site));
  }
}

/** Small robin, a bit of life on signs, crates and lamp arms. */
export function robin(b: Builder): void {
  b.use('felt', '#6b5140');
  ball(b, 0, 0.09, -0.01, 0.062, 9, 6, 1.05);
  ball(b, 0, 0.165, 0.03, 0.042, 8, 5);
  beam(b, [0, 0.09, -0.05], [0, 0.07, -0.16], 0.035, 0.014, { bevel: 0.005 });
  for (const side of [-1, 1]) b.at({ x: side * 0.054, y: 0.095, z: -0.02, rz: side * 0.2 }, () => ball(b, 0, 0, 0, 0.038, 6, 4, 1.2));
  b.use('felt', '#c4502e');
  ball(b, 0, 0.105, 0.028, 0.05, 8, 5, 1.05);
  b.use('coal', '#15151c');
  for (const side of [-1, 1]) ball(b, side * 0.026, 0.175, 0.06, 0.008, 5, 3);
  b.use('carrot', '#d08a3a');
  sprig(b, [0, 0.162, 0.066], [0, -0.1, 1], 0.03, 0.009);
  b.use('metal', '#7a5a3a');
  for (const side of [-1, 1]) beam(b, [side * 0.02, 0, 0.01], [side * 0.02, 0.045, 0], 0.006, 0.006, { bevel: 0.001 });
}

/** Cat curled up or sitting upright. Origin between its paws, facing +Z. */
export function cat(b: Builder, color = '#3a3440'): void {
  b.use('felt', color);
  b.at({ s: 1 }, () => {
    lathe(b, [[0, 0], [0.13, 0.01], [0.15, 0.08], [0.125, 0.2], [0.085, 0.3], [0.06, 0.36], [0, 0.38]], { segments: 12, crease: 9, oval: 1.12 });
    ball(b, 0, 0.42, 0.045, 0.088, 11, 7, 0.92);
    for (const side of [-1, 1]) {
      sprig(b, [side * 0.052, 0.475, 0.035], [side * 0.25, 1, 0], 0.075, 0.036);
      tube(b, [[side * 0.05, 0.22, 0.1], [side * 0.05, 0.02, 0.145]], (t) => 0.032 - t * 0.008, 6);
    }
    tube(b, curve([[0.05, 0.04, -0.14], [0.2, 0.03, -0.1], [0.23, 0.03, 0.08], [0.12, 0.03, 0.19]], 5), (t) => 0.03 - t * 0.012, 6);
  });
  b.use('glow/#ffd58a');
  for (const side of [-1, 1]) ball(b, side * 0.034, 0.43, 0.123, 0.0125, 6, 4);
  b.use('felt', '#d9c7b0');
  ball(b, 0, 0.395, 0.122, 0.026, 7, 4, 0.8);
}
