import type { Vec3 } from '../../contracts';
import { NEAR, type Builder } from '../kit/builder';
import type { Dice } from '../kit/math';
import { arc, ball, beam, box, curve, lathe, pad, tube } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { BRASS, PAINT, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, garland, swags } from './greenery';
import { lanternBody } from './openings';
import { pictogram } from './signs';

export type ShopKind = 'bakery' | 'candles' | 'toys' | 'clocks' | 'sweets' | 'knits' | 'cocoa';

export interface ShopWindowStyle {
  w: number;
  h: number;
  paint: string;
  kind: ShopKind;
  awning?: readonly [string, string] | null;
  /** Fir swags along the fascia. */
  garland?: boolean;
}

/**
 * Display window: panelled base, glass set back behind a ledge full of goods, small-paned bars in front,
 * pilasters, fascia with cornice and an optional striped awning. Origin at street level, bottom centre.
 */
export function shopWindow(site: Site, s: ShopWindowStyle): void {
  const { b, dice } = site;
  const { w, h, paint } = s;
  const base = 0.62, top = h - 0.42, front = 0.24, deep = -0.34;
  const half = w / 2;

  // Glass at the back, so the goods stand in front of a glowing room.
  b.use('window/4');
  const panels = Math.max(1, Math.round(w / 1.7));
  for (let i = 0; i < panels; i++) {
    const x0 = -half + (w * i) / panels, x1 = -half + (w * (i + 1)) / panels;
    b.quad(b.v(x0, base, deep, 0, 0, 1, 0, 0), b.v(x1, base, deep, 0, 0, 1, 1, 0), b.v(x1, top, deep, 0, 0, 1, 1, 1), b.v(x0, top, deep, 0, 0, 1, 0, 1));
  }
  // Box around the display.
  b.use('paint', paint, 0.8);
  box(b, 0, base - 0.03, (front + deep) / 2, w, 0.06, front - deep, 0.01);
  box(b, 0, top + 0.03, (front + deep) / 2, w, 0.06, front - deep, 0.01);
  for (const side of [-1, 1]) box(b, side * (half - 0.03), (base + top) / 2, (front + deep) / 2, 0.06, top - base, front - deep, 0.01);

  // Panelled base.
  b.use('paint', paint);
  box(b, 0, base / 2, front / 2, w, base, front, 0.016);
  const fields = Math.max(2, Math.round(w / 0.75));
  for (let i = 0; i < fields; i++) {
    const x = -half + (w * (i + 0.5)) / fields, fw = w / fields - 0.14;
    b.use('paint', paint, 1.22);
    pad(b, x, base * 0.52, fw, base * 0.56, front - 0.005, front + 0.028, 0.02);
    b.use('paint', paint, 0.82);
    pad(b, x, base * 0.52, fw - 0.12, base * 0.56 - 0.12, front + 0.025, front + 0.034, 0.012);
  }
  b.use('stone', '#6f6a72');
  box(b, 0, 0.07, front / 2 + 0.03, w + 0.1, 0.16, front + 0.08, 0.025, 4);

  // Pilasters with small capitals.
  for (const side of [-1, 1]) {
    b.use('paint', paint, 1.08);
    box(b, side * (half + 0.07), h / 2, front / 2 + 0.03, 0.2, h, front + 0.06, 0.02);
    b.use('paint', PAINT.gold, 0.8);
    box(b, side * (half + 0.07), h - 0.47, front / 2 + 0.05, 0.25, 0.06, front + 0.1, 0.016);
    box(b, side * (half + 0.07), 0.66, front / 2 + 0.05, 0.24, 0.05, front + 0.09, 0.014);
  }

  // Bars: posts and two rows of small panes at the top.
  const posts = Math.max(2, Math.round(w / 0.62));
  b.use('paint', paint, 1.12);
  for (let i = 0; i <= posts; i++) box(b, -half + (w * i) / posts, (base + top) / 2, front - 0.03, i % 2 ? 0.035 : 0.06, top - base, 0.06, 0.01, 1, 'none');
  box(b, 0, top - 0.46, front - 0.028, w, 0.05, 0.06, 0.01);
  box(b, 0, base + 0.03, front - 0.02, w, 0.07, 0.09, 0.014);
  box(b, 0, top - 0.02, front - 0.02, w, 0.07, 0.09, 0.014);
  b.at({ y: base + 0.06, z: front + 0.015 }, () => snowPad(b, w - 0.05, 0.08, 0.055, { step: 0.3, rough: 0.8, seed: dice.next() * 9, over: 0.03 }));

  goods(site, s.kind, w - 0.2, base + 0.01, -0.06);

  // Fascia and cornice.
  b.use('paint', paint);
  box(b, 0, h - 0.2, front / 2 + 0.02, w + 0.36, 0.42, front + 0.08, 0.02, 3);
  b.use('paint', PAINT.gold, 0.85);
  box(b, 0, h - 0.36, front + 0.07, w + 0.28, 0.025, 0.02, 0.006);
  box(b, 0, h - 0.06, front + 0.07, w + 0.28, 0.025, 0.02, 0.006);
  b.use('paint', paint, 1.15);
  box(b, 0, h + 0.05, front / 2 + 0.09, w + 0.5, 0.1, front + 0.24, 0.028, 3);
  b.at({ y: h + 0.1, z: front / 2 + 0.09 }, () => snowPad(b, w + 0.46, front + 0.2, 0.16, { step: 0.28, seed: dice.next() * 9, over: 0.05 }));

  if (s.awning) awning(site, w + 0.3, h - 0.42, front + 0.06, s.awning);
  else if (s.garland) swags(site, -half, half, h - 0.12, front + 0.13, Math.max(2, Math.round(w / 1.1)), 0.2);
  // Light spilling from the display.
  site.lamp(0, 1.9, front + 0.8, 7, 5.5);
}

/** Striped cloth awning sagging between its ribs, scalloped, with snow lying on it. */
export function awning(site: Site, w: number, y: number, z: number, colors: readonly [string, string]): void {
  const { b, dice } = site;
  const reach = 1.05, drop = 0.52;
  const stripes = Math.max(6, Math.round(w / 0.3));
  const sw = w / stripes;
  const at = (t: number, x: number): Vec3 => [x, y - drop * t - 0.05 * Math.sin(t * Math.PI), z + reach * t];
  for (let i = 0; i < stripes; i++) {
    const x0 = -w / 2 + sw * i, x1 = x0 + sw;
    b.use('cloth', colors[i % 2]);
    const rows = [0, 0.25, 0.5, 0.75, 1];
    for (const under of [false, true]) {
      const ids = rows.map((t) => [x0, x1].map((x) => {
        const p = at(t, x);
        return b.v(p[0], p[1] - (under ? 0.012 : 0), p[2], 0, under ? -0.9 : 0.9, under ? -0.4 : 0.45, x, t * 1.2, under ? 0.55 : 1);
      }));
      for (let r = 0; r < 4; r++) {
        if (under) b.quad(ids[r][0], ids[r][1], ids[r + 1][1], ids[r + 1][0]);
        else b.quad(ids[r + 1][0], ids[r + 1][1], ids[r][1], ids[r][0]);
      }
    }
    // Valance: a round scallop that hangs in a soft fold, hemmed with a lighter cord.
    const [, ey, ez] = at(1, 0);
    const n = 12;
    const hem = Array.from({ length: n + 1 }, (_, k) => {
      const a = Math.PI * (1 - k / n);
      return [0.5 + Math.cos(a) * 0.5, -0.1 - Math.sin(a) ** 0.8 * 0.135, Math.sin(a) * 0.028] as const;
    });
    for (const face of [1, -1]) {
      const rows = [0, 0.55, 1].map((t) => hem.map(([u, v, out]) =>
        b.v(x0 + sw * u, ey + v * t, ez + out * t + face * 0.005, (0.5 - u) * -0.5 * face, 0.1, face, x0 + sw * u, v * t, (face > 0 ? 1 : 0.6) * (t === 1 ? 0.86 : 1))));
      for (let r = 0; r < 2; r++) {
        for (let k = 0; k < n; k++) {
          if (face > 0) b.quad(rows[r + 1][k], rows[r + 1][k + 1], rows[r][k + 1], rows[r][k]);
          else b.quad(rows[r][k], rows[r][k + 1], rows[r + 1][k + 1], rows[r + 1][k]);
        }
      }
    }
    b.use('cloth', PAINT.gold, 0.8);
    b.only(NEAR, () => tube(b, hem.map(([u, v, out]) => [x0 + sw * u, ey + v, ez + out] as const), 0.009, 5));
  }
  b.use('metal', '#4a4d58');
  for (const side of [-1, 1]) {
    tube(b, [[side * w / 2, y - drop, z + reach], [side * w / 2, y - drop - 0.12, z + 0.02]], 0.016, 5);
    tube(b, [[side * w / 2, y, z], at(0.5, side * w / 2), at(1, side * w / 2)], 0.016, 5);
  }
  tube(b, [[-w / 2, y - drop, z + reach], [w / 2, y - drop, z + reach]], 0.018, 5);
  // Snow slid towards the lower half.
  const tilt = Math.atan2(drop, reach);
  b.at({ y: y - drop * 0.3 - 0.04, z: z + reach * 0.3, rx: tilt }, () => snowPad(b, w - 0.12, reach * 0.56, 0.15, { step: 0.22, seed: dice.next() * 9, over: 0.045, rough: 0.6 }));
  site.icicles([-w / 2 + 0.1, y - drop + 0.01, z + reach], [w / 2 - 0.1, y - drop + 0.01, z + reach], 1.6, 0.2);
}

/** Goods on a ledge along X. */
function goods(site: Site, kind: ShopKind, w: number, y: number, z: number): void {
  const { b, dice } = site;
  const along = (every: number, draw: (x: number, i: number) => void) => {
    const n = Math.max(1, Math.floor(w / every));
    for (let i = 0; i < n; i++) draw(-w / 2 + (w * (i + 0.5)) / n + dice.spread(0.02), i);
  };
  const shelf = (sy: number) => {
    b.use('planks', WOOD.pale);
    box(b, 0, sy, z - 0.12, w, 0.035, 0.24, 0.008);
  };
  switch (kind) {
    case 'bakery':
      shelf(y + 0.52);
      along(0.34, (x, i) => {
        if (i % 3 === 0) bun(b, dice, x, y, z, 0.15);
        else b.at({ x, y, z, ry: dice.range(0.05, 0.45) }, () => loaf(b, dice, 0.34, 0.085));
      });
      along(0.42, (x, i) => {
        if (i % 2) b.at({ x, y: y + 0.72, z: z - 0.1, s: 0.17 }, () => pictogram(site, 'pretzel', '#a8642e'));
        else {
          b.at({ x, y: y + 0.54, z: z - 0.1 }, () => cupcake(b, i % 4 ? '#e8c9c0' : PAINT.cream));
        }
      });
      break;
    case 'candles':
      along(0.2, (x, i) => {
        const tall = [0.42, 0.26, 0.56, 0.32][i % 4] * dice.range(0.9, 1.1);
        b.use('paint', [PAINT.cream, PAINT.red, PAINT.cream, PAINT.green][i % 4]);
        const zz = z + (i % 2 ? 0.08 : -0.08);
        b.at({ x, y, z: zz }, () => lathe(b, [[0, 0], [0.07, 0], [0.062, 0.02], [0.058, tall], [0.05, tall + 0.014], [0.03, tall + 0.006], [0, tall]], { segments: 16 }));
        b.use('glow/#ffd58a');
        b.at({ x, y: y + tall + 0.01, z: zz }, () => lathe(b, [[0, 0], [0.013, 0.015], [0.018, 0.035], [0.012, 0.07], [0, 0.11]], { segments: 9, crease: 9 }));
      });
      break;
    case 'toys':
      along(0.62, (x, i) => {
        if (i % 2 === 0) b.at({ x, y: y + 0.27, z, s: 0.3, ry: dice.spread(0.3) }, () => pictogram(site, 'horse', i % 4 ? PAINT.cream : PAINT.gold));
        else {
          for (let k = 0; k < 5; k++) {
            b.use('paint', [PAINT.red, PAINT.gold, PAINT.green, PAINT.cream, PAINT.blue][k]);
            const row = k < 3 ? 0 : 1;
            b.at({ x: x + (k < 3 ? (k - 1) * 0.15 : (k - 3.5) * 0.15), y: y + 0.07 + row * 0.14, z, ry: dice.spread(0.4) }, () => box(b, 0, 0, 0, 0.13, 0.13, 0.13, 0.018));
          }
          ball(b, x + 0.02, y + 0.37, z, 0.09, 18, 12);
        }
      });
      break;
    case 'clocks':
      along(0.5, (x, i) => {
        const s = i % 2 ? 0.2 : 0.27;
        b.use('paint', i % 2 ? '#6d4730' : '#8a5a34');
        box(b, x, y + s * 0.6, z - 0.03, s * 1.7, s * 1.2, 0.14, 0.03);
        b.at({ x, y: y + s * 1.15, z, s }, () => pictogram(site, 'clock'));
      });
      break;
    case 'sweets':
      along(0.3, (x, i) => {
        b.use('paint', [PAINT.red, PAINT.cream, PAINT.green, PAINT.gold][i % 4]);
        if (i % 3 === 0) b.at({ x, y: y + 0.24, z, s: 0.26 }, () => pictogram(site, 'gingerbread'));
        else {
          // Candy cane with stripes.
          const cane = curve([[x, y, z], [x, y + 0.3, z], [x + 0.03, y + 0.4, z], [x + 0.11, y + 0.42, z], [x + 0.15, y + 0.34, z]], 2);
          for (let k = 0; k < cane.length - 1; k++) {
            b.use('paint', k % 2 ? PAINT.red : PAINT.white);
            tube(b, [cane[k], cane[k + 1]], 0.026, 10);
          }
        }
      });
      break;
    case 'knits':
      along(0.44, (x, i) => {
        if (i % 2) b.at({ x, y: y + 0.27, z, s: 0.27, ry: 0.2 }, () => pictogram(site, 'mitten'));
        else {
          for (let k = 0; k < 3; k++) {
            b.use('knit', [PAINT.green, PAINT.cream, PAINT.wine, PAINT.blue][(i + k) % 4]);
            box(b, x, y + 0.06 + k * 0.11, z, 0.32 - k * 0.02, 0.1, 0.24, 0.04);
          }
          ball(b, x, y + 0.42, z, 0.08, 16, 10);
        }
      });
      break;
    case 'cocoa':
      along(0.42, (x, i) => {
        if (i % 2) b.at({ x, y: y + 0.13, z, s: 0.2, ry: dice.spread(0.5) }, () => pictogram(site, 'mug', [PAINT.red, PAINT.teal, PAINT.cream][i % 3]));
        else {
          b.use('metal', '#b0713e');
          b.at({ x, y, z }, () => lathe(b, [[0, 0], [0.12, 0], [0.13, 0.05], [0.09, 0.2], [0.07, 0.34], [0.09, 0.38], [0.05, 0.42], [0, 0.46]], { segments: 20 }));
        }
      });
      break;
  }
  // Fir and a bow in the corners of every display.
  garland(site, [[-w / 2, y + 1.18, z + 0.2], [-w / 4, y + 1.08, z + 0.2], [0, y + 1.16, z + 0.2], [w / 4, y + 1.08, z + 0.2], [w / 2, y + 1.18, z + 0.2]], { radius: 0.066, bulbs: 'gold', every: 0.24 });
  bow(b, 0, y + 1.17, z + 0.29, 0.15);
}

/** Oval loaf along X, floured, with three slanting cuts. */
function loaf(b: Builder, dice: Dice, length: number, r: number): void {
  const h = length / 2;
  b.use('plaster', dice.pick(['#c98d4e', '#b9783c', '#d09a58']), dice.range(0.95, 1.2));
  b.at({ y: r * 0.82 }, () => tube(b, Array.from({ length: 11 }, (_, i) => [-h + (length * i) / 10, 0.01 * Math.sin((i / 10) * Math.PI), 0] as const), (t) => r * Math.max(0.12, Math.sin((0.04 + t * 0.92) * Math.PI)) ** 0.55, 12));
  b.use('paint', '#ecd3a2');
  for (const k of [-1, 0, 1]) {
    const x = k * length * 0.2;
    tube(b, curve([[x - 0.035, r * 1.55, r * 0.62], [x, r * 1.84, 0.01], [x + 0.03, r * 1.6, -r * 0.55]], 2), (t) => 0.004 + 0.009 * Math.sin(t * Math.PI), 4);
  }
}

/** Round country loaf with a cross cut. */
function bun(b: Builder, dice: Dice, x: number, y: number, z: number, r: number): void {
  b.use('plaster', dice.pick(['#b9783c', '#c58646']), dice.range(0.95, 1.2));
  ball(b, x, y + r * 0.7, z, r, 20, 12, 0.72);
  b.use('paint', '#ecd3a2');
  const top = (t: number): number => y + r * 0.7 + Math.sqrt(Math.max(0, 1 - t * t * 0.42)) * r * 0.72;
  for (const turn of [0.5, 0.5 + Math.PI / 2]) {
    const c = Math.cos(turn), s = Math.sin(turn);
    tube(b, [-1, -0.6, 0, 0.6, 1].map((t) => [x + c * t * r * 0.65, top(t), z + s * t * r * 0.65] as const), (t) => 0.003 + 0.009 * Math.sin(t * Math.PI), 6);
  }
}

/** Cupcake in a pleated paper cup with swirled icing and a cherry, about 0.3 m tall: big, so that it reads from the street. */
function cupcake(b: Builder, icing: string): void {
  b.use('paint', '#8a4a2c');
  lathe(b, [[0, 0], [0.088, 0], [0.122, 0.115]], { segments: 36, shape: (a) => 1 + 0.035 * Math.cos(a * 18) });
  b.use('paint', icing);
  const swirl: [number, number][] = [[0.118, 0.105], [0.142, 0.125], [0.144, 0.15], [0.122, 0.172], [0.112, 0.18], [0.12, 0.196], [0.112, 0.222], [0.086, 0.238], [0.08, 0.246], [0.084, 0.262], [0.066, 0.288], [0.03, 0.305], [0, 0.31]];
  lathe(b, swirl, { segments: 18, crease: 9, shape: (a, y) => 1 + 0.05 * Math.sin(a * 6 + y * 34) });
  b.use('paint', PAINT.red);
  ball(b, 0.008, 0.325, 0, 0.03, 14, 9);
}

/** Trestle table with goods in front of a shop. Origin on the ground, facing +Z. */
export function streetTable(site: Site, w: number, kind: 'bread' | 'gifts'): void {
  const { b, dice } = site;
  b.use('planks', WOOD.plank);
  for (let i = 0; i < 4; i++) {
    b.use('planks', WOOD.plank, dice.range(0.85, 1.15));
    box(b, 0, 0.78, -0.24 + i * 0.16, w, 0.045, 0.15, 0.01);
  }
  b.use('timber', '#5d3d2a');
  for (const side of [-1, 1]) {
    for (const s of [-1, 1]) beam(b, [side * (w / 2 - 0.18), 0, s * 0.27], [side * (w / 2 - 0.18), 0.76, s * -0.05], 0.06, 0.06);
  }
  if (kind === 'bread') {
    for (let i = 0; i < 9; i++) {
      const x = -w / 2 + 0.2 + ((w - 0.4) * i) / 8, z = (i % 2 ? 0.13 : -0.13) + dice.spread(0.04);
      if (i % 3) b.at({ x, y: 0.8, z, ry: dice.range(0.2, 0.9) }, () => loaf(b, dice, 0.3, 0.075));
      else bun(b, dice, x, 0.8, z, 0.11);
    }
  } else {
    for (let i = 0; i < 5; i++) gift(site, -w / 2 + 0.25 + ((w - 0.5) * i) / 4, 0.8, dice.spread(0.08), dice.range(0.16, 0.26));
  }
}

/** Cocoa cart with a copper urn, mugs and a striped parasol under snow. Origin on the ground, facing +Z. */
export function cocoaCart(site: Site): void {
  const { b, dice } = site;
  const w = 1.15, d = 0.54;
  b.use('paint', PAINT.wine);
  box(b, 0, 0.62, 0, w, 0.5, d, 0.03);
  for (const face of [0, Math.PI]) {
    b.at({ ry: face }, () => {
      for (const x of [-0.36, 0, 0.36]) {
        b.use('paint', PAINT.cream);
        pad(b, x, 0.62, 0.3, 0.36, d / 2 - 0.01, d / 2 + 0.02, 0.016);
      }
    });
  }
  b.use('planks', WOOD.pale);
  box(b, 0, 0.9, 0, w + 0.18, 0.05, d + 0.18, 0.016, 3);
  b.at({ x: 0.43, y: 0.92, z: -0.14 }, () => snowPad(b, 0.34, 0.36, 0.06, { step: 0.12, seed: 3, rough: 0.7 }));
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + 0.05);
    b.use('timber', PAINT.mustard);
    tube(b, arc(0, 0.32, 0.3, 0, Math.PI * 2, 20).slice(0, 20).map(([z, y]) => [x, y, z] as const), 0.026, 6, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      beam(b, [x, 0.32, 0], [x, 0.32 + Math.sin(a) * 0.29, Math.cos(a) * 0.29], 0.022, 0.028, { bevel: 0.006 });
    }
    b.use('metal', BRASS);
    ball(b, x + side * 0.025, 0.32, 0, 0.045, 12, 8);
  }
  // Copper urn with a brass band, a tap and a lid.
  b.at({ x: -0.28, y: 0.925 }, () => {
    b.use('metal', '#b0713e');
    lathe(b, [[0.12, 0], [0.13, 0.025], [0.09, 0.05], [0.14, 0.12], [0.17, 0.26], [0.155, 0.42]], { segments: 24, crease: 0.8 });
    b.use('metal', BRASS);
    lathe(b, [[0.155, 0.42], [0.172, 0.43], [0.172, 0.455], [0.15, 0.47], [0.1, 0.53], [0.03, 0.56], [0.03, 0.58], [0.042, 0.605], [0.03, 0.63], [0, 0.638]], { segments: 24, crease: 0.8 });
    tube(b, [[0, 0.14, 0.13], [0, 0.14, 0.22], [0, 0.11, 0.235]], 0.014, 7);
    tube(b, [[-0.03, 0.17, 0.195], [0.03, 0.17, 0.195]], 0.008, 6);
    for (const side of [-1, 1]) tube(b, curve([[side * 0.15, 0.36, 0], [side * 0.22, 0.36, 0], [side * 0.22, 0.24, 0], [side * 0.165, 0.22, 0]], 3), 0.011, 6);
  });
  for (const [i, [x, z]] of ([[0.0, 0.16], [0.14, 0.06], [0.17, 0.22], [0.02, -0.06]] as const).entries()) {
    b.use('paint', [PAINT.red, PAINT.cream, PAINT.teal, PAINT.cream][i]);
    b.at({ x, y: 0.925, z, ry: dice.range(0, 3) }, () => {
      lathe(b, [[0.034, 0], [0.042, 0.008], [0.046, 0.09], [0.04, 0.09], [0.036, 0.074]], { segments: 16, crease: 0.8 });
      tube(b, curve([[0.043, 0.075, 0], [0.074, 0.068, 0], [0.07, 0.03, 0], [0.043, 0.022, 0]], 3), 0.007, 5);
      b.use('paint', '#4a2718');
      lathe(b, [[0.038, 0.074], [0, 0.076]], { segments: 14 });
    });
  }
  b.at({ x: 0.42, y: 0.925, z: 0.16, s: 0.62 }, () => lanternBody(site));
  site.lamp(0.42, 1.1, 0.2, 9, 6);
  // Parasol: eight gores with a hanging edge, and the snow it has collected.
  b.use('timber', WOOD.pale);
  b.at({ z: -0.12 }, () => {
    lathe(b, [[0.026, 0.9], [0.022, 2.3]], { segments: 10, grainUp: true });
    for (let i = 0; i < 8; i++) {
      const turn = { segments: 4, from: (i / 8) * Math.PI * 2, to: ((i + 1) / 8) * Math.PI * 2, crease: 9 };
      b.use('cloth', i % 2 ? PAINT.cream : PAINT.wine);
      lathe(b, [[0.86, 1.79], [0.865, 1.93], [0.6, 2.09], [0.3, 2.24], [0, 2.32]], turn);
      b.use('cloth', i % 2 ? PAINT.cream : PAINT.wine, 0.6);
      lathe(b, [[0, 2.3], [0.3, 2.22], [0.6, 2.07], [0.85, 1.92], [0.85, 1.79]], turn);
    }
    b.use('snow', '#eef3fb');
    lathe(b, [[0.7, 2.02], [0.755, 2.05], [0.72, 2.12], [0.5, 2.24], [0.24, 2.36], [0, 2.41]], { segments: 26, crease: 9, shape: (a, y) => 1 + Math.sin(a * 3 + 1) * 0.07 * (2.5 - y) + Math.sin(a * 7) * 0.02 });
    b.use('paint', PAINT.gold);
    ball(b, 0, 2.44, 0, 0.045, 14, 9);
  });
}

/** Wrapped present with ribbon and bow. Origin at its bottom centre. */
export function gift(site: Site, x: number, y: number, z: number, size: number): void {
  const { b, dice } = site;
  const [paper, ribbon] = dice.pick([[PAINT.red, PAINT.cream], [PAINT.green, PAINT.gold], [PAINT.cream, PAINT.red], [PAINT.blue, PAINT.cream], [PAINT.mustard, PAINT.wine]] as const);
  const h = size * dice.range(0.6, 1);
  b.at({ x, y, z, ry: dice.range(0, 3) }, () => {
    b.use('paint', paper);
    box(b, 0, h / 2, 0, size, h, size * 0.86, 0.014);
    b.use('cloth', ribbon);
    box(b, 0, h / 2, 0, size * 0.16, h + 0.012, size * 0.86 + 0.012, 0.004);
    box(b, 0, h / 2, 0, size + 0.012, h + 0.012, size * 0.15, 0.004);
    b.at({ y: h + size * 0.08, rx: -Math.PI / 2 }, () => bow(b, 0, 0, 0, size * 0.36, ribbon));
  });
}
