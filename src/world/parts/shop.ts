import type { Vec3 } from '../../contracts';
import { ball, beam, box, curve, lathe, pad, tube } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { PAINT, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, garland, swags } from './greenery';
import { pictogram } from './signs';

export type ShopKind = 'bakery' | 'candles' | 'toys' | 'clocks' | 'sweets' | 'knits' | 'cocoa';

export interface ShopWindowStyle {
  w: number;
  h: number;
  paint: string;
  kind: ShopKind;
  variant: number;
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
  b.use(`window/${s.variant % 4}`);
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
    // Valance scallop, two-sided.
    const [, ey, ez] = at(1, 0);
    for (const face of [1, -1]) {
      const ring = [[0, 0], [0, -0.13], [0.2, -0.2], [0.5, -0.235], [0.8, -0.2], [1, -0.13], [1, 0]].map(([u, v]) =>
        b.v(x0 + sw * u, ey + v, ez + face * 0.006, 0, 0.1, face, x0 + sw * u, v, face > 0 ? 1 : 0.6));
      for (let k = 1; k < 6; k++) face > 0 ? b.tri(ring[0], ring[k], ring[k + 1]) : b.tri(ring[0], ring[k + 1], ring[k]);
    }
  }
  b.use('metal', '#4a4d58');
  for (const side of [-1, 1]) {
    tube(b, [[side * w / 2, y - drop, z + reach], [side * w / 2, y - drop - 0.12, z + 0.02]], 0.016, 5);
    tube(b, [[side * w / 2, y, z], at(0.5, side * w / 2), at(1, side * w / 2)], 0.016, 5);
  }
  tube(b, [[-w / 2, y - drop, z + reach], [w / 2, y - drop, z + reach]], 0.018, 5);
  // Snow slid towards the lower half.
  const tilt = Math.atan2(drop, reach);
  b.at({ y: y - drop * 0.3 - 0.04, z: z + reach * 0.3, rx: tilt }, () => snowPad(b, w - 0.12, reach * 0.56, 0.13, { step: 0.26, seed: dice.next() * 9, over: 0.03, rough: 0.6 }));
  site.icicles([-w / 2 + 0.1, y - drop + 0.01, z + reach], [w / 2 - 0.1, y - drop + 0.01, z + reach], 1.6);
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
        b.use('paint', i % 2 ? '#b9783c' : '#c98a48', dice.range(0.85, 1.1));
        if (i % 3 === 0) ball(b, x, y + 0.11, z, 0.15, 9, 5, 0.72);
        else tube(b, curve([[x - 0.14, y + 0.07, z + 0.04], [x, y + 0.1, z], [x + 0.14, y + 0.07, z - 0.04]], 3), (t) => 0.035 + 0.055 * Math.sin(t * Math.PI), 7);
      });
      along(0.42, (x, i) => {
        if (i % 2) b.at({ x, y: y + 0.72, z: z - 0.1, s: 0.17 }, () => pictogram(site, 'pretzel', '#a8642e'));
        else {
          b.use('paint', '#7a4526');
          b.at({ x, y: y + 0.54, z: z - 0.1 }, () => lathe(b, [[0, 0], [0.11, 0], [0.13, 0.12], [0.1, 0.17], [0, 0.18]], { segments: 10 }));
          b.use('paint', PAINT.cream);
          ball(b, x, y + 0.71, z - 0.1, 0.095, 8, 4, 0.5);
          b.use('paint', PAINT.red);
          ball(b, x, y + 0.77, z - 0.1, 0.03, 6, 4);
        }
      });
      break;
    case 'candles':
      along(0.2, (x, i) => {
        const tall = [0.42, 0.26, 0.56, 0.32][i % 4] * dice.range(0.9, 1.1);
        b.use('paint', [PAINT.cream, PAINT.red, PAINT.cream, PAINT.green][i % 4]);
        const zz = z + (i % 2 ? 0.08 : -0.08);
        b.at({ x, y, z: zz }, () => lathe(b, [[0, 0], [0.06, 0], [0.056, tall], [0.03, tall + 0.015], [0, tall]], { segments: 8 }));
        b.use('glow/#ffd58a');
        b.at({ x, y: y + tall + 0.01, z: zz }, () => lathe(b, [[0, 0], [0.016, 0.03], [0.012, 0.06], [0, 0.1]], { segments: 5, crease: 9 }));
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
          ball(b, x + 0.02, y + 0.37, z, 0.09, 9, 6);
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
            tube(b, [cane[k], cane[k + 1]], 0.026, 6);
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
          ball(b, x, y + 0.42, z, 0.08, 8, 5);
        }
      });
      break;
    case 'cocoa':
      along(0.42, (x, i) => {
        if (i % 2) b.at({ x, y: y + 0.13, z, s: 0.2, ry: dice.spread(0.5) }, () => pictogram(site, 'mug', [PAINT.red, PAINT.teal, PAINT.cream][i % 3]));
        else {
          b.use('metal', '#b0713e');
          b.at({ x, y, z }, () => lathe(b, [[0, 0], [0.12, 0], [0.13, 0.05], [0.09, 0.2], [0.07, 0.34], [0.09, 0.38], [0.05, 0.42], [0, 0.46]], { segments: 10 }));
        }
      });
      break;
  }
  // Fir and a bow in the corners of every display.
  garland(site, [[-w / 2, y + 1.18, z + 0.2], [-w / 4, y + 1.08, z + 0.2], [0, y + 1.16, z + 0.2], [w / 4, y + 1.08, z + 0.2], [w / 2, y + 1.18, z + 0.2]], { radius: 0.03, bulbs: 'gold', every: 0.24 });
  bow(b, 0, y + 1.16, z + 0.26, 0.12);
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
      b.use('paint', dice.pick(['#b9783c', '#c98a48', '#a8642e']));
      ball(b, -w / 2 + 0.2 + ((w - 0.4) * i) / 8, 0.86 + dice.range(0, 0.02), dice.spread(0.15), dice.range(0.08, 0.12), 8, 5, 0.75);
    }
  } else {
    for (let i = 0; i < 5; i++) gift(site, -w / 2 + 0.25 + ((w - 0.5) * i) / 4, 0.8, dice.spread(0.08), dice.range(0.16, 0.26));
  }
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
