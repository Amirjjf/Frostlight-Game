import type { Vec3 } from '../../contracts';
import { CLOSE, FAR, NEAR } from '../kit/builder';
import { ball, bar, beam, box, curve, extrude, hang, lathe, tube, type Point2 } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { MARKET, type StallGoods } from '../layout';
import { IRON, LIGHT, MOODS, PAINT, sparkOf, TIMBER, WOOD } from '../palette';
import type { Site } from '../site';
import { boule, croissant, gugelhupf, loaf, pretzel, tray } from './bakery';
import { bow, garland, wreath } from './greenery';
import { curtain, lightString, sparkString } from './houseLights';
import { heart, lanternBody } from './openings';
import { awning, gift } from './shop';
import { pictogram, type Pictogram } from './signs';

/** The Christmas market on Star Square: small timber stalls with a snowy gable, open to the front above a counter. */

const W = 2.6, D = 1.9, WALL = 2.2, RIDGE = 3.02;
/** Middle of the counter and height of its top. */
const COUNTER = 0.66, TOP = 0.98;
/** Highest point of a stall, where the strings of the square are tied. */
export const STALL_PEAK = 3.5;

const LOOK: Record<StallGoods, { paint: string; cloth: readonly [string, string]; sign: Pictogram | null; mood: number }> = {
  baubles: { paint: PAINT.wine, cloth: [PAINT.red, PAINT.cream], sign: null, mood: 0 },
  bakery: { paint: PAINT.teal, cloth: [PAINT.mustard, PAINT.cream], sign: 'pretzel', mood: 4 },
  toys: { paint: PAINT.blue, cloth: [PAINT.blue, PAINT.cream], sign: 'horse', mood: 0 },
  sweets: { paint: PAINT.red, cloth: [PAINT.red, PAINT.white], sign: 'gingerbread', mood: 3 },
  knits: { paint: PAINT.green, cloth: [PAINT.green, PAINT.cream], sign: 'mitten', mood: 2 },
  candles: { paint: PAINT.pine, cloth: [PAINT.wine, PAINT.gold], sign: null, mood: 5 },
};

export const star = (r: number): Point2[] => Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2, k = i % 2 ? r * 0.44 : r;
  return [-Math.sin(a) * k, Math.cos(a) * k] as const;
});

const GLASS = ['#e2354a', '#f0b63c', '#2f9e62', '#3c78d8', '#e87fa8', '#e9e4da', '#8a5cc8'] as const;

const SHADES: Record<StallGoods, readonly string[]> = {
  baubles: GLASS,
  bakery: ['#b5712f', '#8a4a1c', '#c98238'],
  toys: [PAINT.red, PAINT.gold, PAINT.green, PAINT.cream],
  sweets: ['#c8172b', PAINT.white, GLASS[4], GLASS[2]],
  knits: [PAINT.green, PAINT.cream, PAINT.wine, PAINT.mustard],
  candles: [PAINT.cream, '#c8303a', '#e3b04b'],
};

/** One stall. Origin on the ground in the middle, front facing +Z. */
export function stall(site: Site, kind: StallGoods): void {
  const { b, dice } = site;
  const look = LOOK[kind], colors = MOODS[look.mood], wash = new Wash(b);
  const planks = (x0: number, x1: number, y0: number, y1: number, color: string, shade = 1) => {
    const n = Math.max(1, Math.round((y1 - y0) / 0.2));
    for (let i = 0; i < n; i++) {
      b.use('planks', color, dice.range(0.86, 1.16) * shade);
      box(b, (x0 + x1) / 2, y0 + ((y1 - y0) * (i + 0.5)) / n, 0, x1 - x0, (y1 - y0) / n - 0.01, 0.045, 0.01, 2);
    }
  };

  // Floor, walls and the frame.
  b.use('planks', WOOD.old, 0.9);
  box(b, 0, 0.02, 0, W, 0.08, D, 0.01, 2);
  // A dark lining, so that no light falls through the joints.
  b.use('planks', WOOD.old, 0.45);
  box(b, 0, WALL / 2 + 0.03, -D / 2 - 0.012, W, WALL - 0.1, 0.012, 0.002);
  for (const side of [-1, 1]) box(b, side * (W / 2 + 0.012), WALL / 2 + 0.03, 0, 0.012, WALL - 0.1, D, 0.002);
  box(b, 0, TOP / 2 + 0.02, D / 2 - 0.09, W, TOP - 0.12, 0.012, 0.002);
  b.at({ z: -D / 2 }, () => planks(-W / 2, W / 2, 0.08, WALL, WOOD.pale));
  for (const side of [-1, 1]) b.at({ x: (side * W) / 2, ry: Math.PI / 2 }, () => planks(-D / 2, D / 2, 0.08, WALL, WOOD.plank));
  b.at({ z: D / 2 - 0.05 }, () => planks(-W / 2, W / 2, 0.08, TOP - 0.04, look.paint));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.use('timber', TIMBER.brown, dice.range(0.9, 1.1));
      box(b, sx * (W / 2 + 0.01), WALL / 2 + 0.03, sz * (D / 2 + 0.01), 0.12, WALL + 0.06, 0.12, 0.02);
    }
  }
  b.use('planks', WOOD.pale, 1.05);
  box(b, 0, TOP - 0.03, COUNTER, W - 0.05, 0.06, 0.66, 0.016, 3);
  b.use('timber', TIMBER.brown);
  beam(b, [-W / 2, WALL, D / 2], [W / 2, WALL, D / 2], 0.1, 0.12, { bevel: 0.016 });

  // Shelves on the back wall.
  for (const y of [1.18, 1.62]) {
    b.use('planks', WOOD.plank);
    box(b, 0, y, -D / 2 + 0.17, W - 0.24, 0.035, 0.26, 0.008);
  }

  // Gables with a sign, and a roof with a deep cushion of snow.
  for (const side of [-1, 1]) {
    b.at({ z: side * (D / 2 - 0.01), ry: side < 0 ? Math.PI : 0 }, () => {
      const rows = 4, rise = RIDGE - WALL - 0.06;
      for (let i = 0; i < rows; i++) {
        const at = (k: number) => (W / 2) * (1 - k / rows);
        b.use('planks', look.paint, dice.range(0.88, 1.12));
        const y0 = WALL + (rise * i) / rows, y1 = WALL + (rise * (i + 1)) / rows, w0 = at(i), w1 = at(i + 1);
        extrude(b, w1 > 0.01 ? [[-w0, y0], [w0, y0], [w1, y1 - 0.008], [-w1, y1 - 0.008]] : [[-w0, y0], [w0, y0], [0, y1]], 0.05, 0.008);
      }
    });
  }
  const run = W / 2 + 0.28, drop = RIDGE - 2.02, tilt = Math.atan2(drop, run), slope = Math.hypot(run, drop), deep = D + 0.7;
  b.at({ z: 0.1, ry: Math.PI / 2 }, () => {
    for (const side of [-1, 1]) {
      b.at({ y: RIDGE - drop / 2 + 0.03, z: (side * run) / 2, rx: side * tilt }, () => {
        b.use('planks', WOOD.old);
        box(b, 0, 0, 0, deep, 0.05, slope + 0.02, 0.012, 3);
        b.at({ y: 0.025 }, () => snowPad(b, deep - 0.02, slope + 0.02, 0.24, { step: 0.2, seed: side * 2 + look.mood, over: 0.08, rough: 0.6 }));
      });
    }
  });
  const front = 0.1 + deep / 2;
  for (const side of [-1, 1]) {
    b.use('paint', PAINT.cream);
    beam(b, [side * run, RIDGE - drop - 0.06, front], [0, RIDGE - 0.03, front], 0.045, 0.13, { bevel: 0.01, up: [0, 0, 1] });
    site.icicles([side * (run + 0.03), RIDGE - drop - 0.02, -deep / 2 + 0.2], [side * (run + 0.03), RIDGE - drop - 0.02, front - 0.1], 2.4, 0.26);
    const path = [0.04, 0.35, 0.68, 1].map((t): Vec3 => [side * run * t, RIDGE - 0.1 - drop * t, front + 0.05]);
    lightString(site, path, colors, { every: 0.17, size: 0.034, wash, glow: 1.6 });
    // Along the eaves and over the back gable, because people walk all round the stalls.
    const eave = side * (run + 0.02), y = RIDGE - drop - 0.05, back = 0.1 - deep / 2 - 0.04;
    const eaves: Vec3[] = [[eave, y, front - 0.05], [eave, y, back]], sides = path.map(([x, py]): Vec3 => [x, py, back]);
    sparkString(site, eaves, colors.map(sparkOf), { every: 0.09, size: 0.026, wash, glow: 2.2 });
    curtain(site, eaves, 0.55, LIGHT.white, { every: 0.075, size: 0.019 });
    sparkString(site, sides, colors.map(sparkOf), { every: 0.09, size: 0.026, wash, glow: 2.2 });
    b.at({ x: side * (W / 2 + 0.03), ry: (side * Math.PI) / 2 }, () => {
      wreath(site, 0, 1.38, 0.02, 0.24);
      bow(b, 0, 1.16, 0.1, 0.16);
    });
  }
  if (kind === 'candles') heart(b, 0, WALL + 0.33, D / 2 + 0.06, 0.42, PAINT.red);
  else b.at({ y: WALL + 0.31, z: D / 2 + 0.07, s: 0.21 }, () => {
    if (look.sign) pictogram(site, look.sign);
    else {
      b.use('paint', PAINT.gold);
      extrude(b, star(1.2), 0.26, 0.08);
    }
  });
  // Pole for the strings of the square.
  b.use('metal', IRON);
  tube(b, [[0, RIDGE - 0.1, front - 0.12], [0, STALL_PEAK, front - 0.12]], 0.022, 6);
  ball(b, 0, STALL_PEAK, front - 0.12, 0.04, 8, 5);

  awning(site, W, WALL - 0.02, D / 2 + 0.05, look.cloth, 0.58, 0.1);
  garland(site, hang([-W / 2, WALL + 0.03, D / 2 + 0.12], [W / 2, WALL + 0.03, D / 2 + 0.12], 0.05, 8), { radius: 0.075, every: 0.22, bulbs: 'gold' });
  garland(site, hang([-W / 2, TOP - 0.13, D / 2 + 0.1], [0, TOP - 0.13, D / 2 + 0.1], 0.16, 6).concat(hang([0, TOP - 0.13, D / 2 + 0.1], [W / 2, TOP - 0.13, D / 2 + 0.1], 0.16, 6).slice(1)), { radius: 0.06, every: 0.24, bulbs: 'amber' });
  for (const x of [-W / 2, 0, W / 2]) bow(b, x, TOP - 0.12, D / 2 + 0.17, 0.15);

  // Two lanterns under the edge of the cloth. The market is open every evening, so they never go dark.
  for (const side of [-1, 1]) {
    const x = side * (W / 2 - 0.1), z = D / 2 + 0.6;
    b.use('metal', IRON);
    tube(b, [[x, WALL - 0.3, z], [x, 1.68, z]], 0.008, 4);
    b.at({ x, y: 1.3, z, s: 0.78 }, () => lanternBody(site));
    site.lamp(x, 1.45, z, 0.001, 1, { alwaysOn: true });
  }
  site.spill(0, 1.4, D / 2 + 1.7, [W / 2 - 0.1, D / 2 + 0.6], { intensity: 10, range: 7, alwaysOn: true });

  b.only(CLOSE, () => wares(site, kind));
  // From outside the square the goods are a few pixels in their colours.
  b.only(FAR, () => {
    const tones = SHADES[kind];
    for (let i = 0; i < 8; i++) {
      const x = -1.05 + i * 0.3;
      b.use('paint', tones[i % tones.length]);
      bar(b, x, TOP, x, TOP + 0.1 + (i % 3) * 0.05, 0.22, COUNTER - 0.12, COUNTER + 0.14);
      bar(b, x, 1.2 + (i % 2) * 0.44, x, 1.36 + (i % 2) * 0.44, 0.2, -D / 2 + 0.05, -D / 2 + 0.25);
    }
  });
  // Lamplight inside, on the goods, the shelves and the back wall.
  wash.add(b.toWorld(-0.9, 1.75, 0.3), b.toWorld(0.9, 1.75, 0.3), ['#ffc27a'], 3.4);
  // And from the two lanterns on the counter's front and the cloth.
  wash.add(b.toWorld(-1.1, 1.5, D / 2 + 0.75), b.toWorld(1.1, 1.5, D / 2 + 0.75), ['#ffc27a'], 1.3);
  wash.apply();
  // After the shine, so that the drift keeps the colour of the snow around it.
  snowMound(b, 1.85, 1.35, 0.13, look.mood + 3, 6, 20);
}

/** Inner measures of a stall that decide where its goods lie. */
export interface Counter {
  W: number;
  D: number;
  WALL: number;
  /** Middle of the counter and height of its top. */
  COUNTER: number;
  TOP: number;
}

/** Ways to lay out goods, shared by the stalls of the square and the huts of Merry Market. */
export function display(site: Site, { W, D, WALL, COUNTER, TOP }: Counter) {
  const { b, dice } = site;
  const row = (n: number, w: number, draw: (x: number, i: number) => void) => {
    for (let i = 0; i < n; i++) draw(-w / 2 + (w * (i + 0.5)) / n + dice.spread(0.015), i);
  };
  const shelf = (draw: (x: number, y: number, z: number, i: number) => void, n = 7) => {
    for (const [k, y] of [1.2, 1.64].entries()) row(n, W - 0.4, (x, i) => draw(x, y, -D / 2 + 0.18, i + k * 3));
  };
  /** Goods on ribbons from the front beam, below the hem of the cloth. The middle stays free for the seller's face. */
  const wing = W / 2 - 0.74;
  const hanging = (n: number, draw: (i: number) => void, drop = 0) => row(n, 1, (_, i) => {
    const half = n / 2, k = i % half, x = (i < half ? -1 : 1) * (0.56 + (wing * (k + 0.2)) / half), y = WALL - 0.51 - drop - ((i * 5) % 3) * 0.05;
    b.use('cloth', PAINT.red);
    b.only(NEAR, () => tube(b, [[x, WALL - 0.03, D / 2 - 0.04], [x, y, D / 2 - 0.04]], 0.005, 3));
    b.at({ x, y, z: D / 2 - 0.04, ry: dice.spread(0.35) }, () => draw(i));
  });
  /** Shallow box that leans towards the buyer. */
  const showcase = (x: number, w: number, draw: () => void) => b.at({ x, y: TOP + 0.05, z: COUNTER + 0.02, rx: 0.2 }, () => {
    b.use('planks', WOOD.plank, dice.range(0.9, 1.1));
    box(b, 0, 0, 0, w, 0.02, 0.46, 0.005);
    for (const s of [-1, 1]) {
      box(b, 0, 0.03, s * 0.23, w, 0.075, 0.018, 0.005);
      box(b, (s * w) / 2, 0.03, 0, 0.018, 0.075, 0.46, 0.005);
    }
    draw();
  });
  return { row, shelf, hanging, showcase };
}

/** What the stall sells: on the counter, on the shelves behind the seller, and hanging under the cloth. */
export function wares(site: Site, kind: StallGoods, counter: Counter = { W, D, WALL, COUNTER, TOP }): void {
  const { b, dice } = site, { W: width, COUNTER: middle, TOP: top } = counter;
  const { row, shelf, hanging, showcase } = display(site, counter);
  const bauble = (r: number, color: string) => {
    b.use('paint', color, 1.15);
    ball(b, 0, 0, 0, r, 10, 6);
    b.use('metal', PAINT.gold);
    b.at({ y: r * 0.96 }, () => lathe(b, [[r * 0.26, 0], [r * 0.26, r * 0.22], [0, r * 0.26]], { segments: 5 }));
  };

  switch (kind) {
    case 'baubles':
      hanging(8, (i) => bauble(0.062 + (i % 3) * 0.012, GLASS[i % 7]), 0.06);
      row(3, width - 0.2, (x, k) => showcase(x, 0.72, () => {
        for (let i = 0; i < 12; i++) b.at({ x: -0.255 + (i % 4) * 0.17, y: 0.075, z: -0.15 + Math.floor(i / 4) * 0.15 }, () => bauble(0.066, GLASS[(i * (k + 1) + k * 2) % 7]));
      }));
      shelf((x, y, z, i) => b.at({ x, y: y + 0.1, z }, () => {
        if (i % 2) bauble(0.1, GLASS[i % 7]);
        else {
          b.use('paint', PAINT.gold);
          b.at({ y: 0.03, rx: -0.12 }, () => extrude(b, star(0.14), 0.04, 0.012));
        }
      }));
      break;
    case 'bakery':
      hanging(6, (i) => {
        if (i % 2) b.at({ y: -0.09, s: 0.13 }, () => pretzel(b, dice));
        else heart(b, 0, -0.08, 0, 0.19, '#a5602c');
      });
      b.at({ y: top, z: middle }, () => {
        for (const [x, lift, z] of [[-1.05, 0, 0.09], [-0.75, 0, 0.1], [-0.92, 0, -0.1], [-0.9, 0.11, 0.02]] as const) b.at({ x, y: lift, z, ry: dice.spread(0.35) }, () => loaf(b, dice, 0.3, 0.07));
        b.at({ x: -0.38 }, () => boule(b, dice, 0.14));
        b.at({ x: 0.0, z: 0.02 }, () => gugelhupf(b, dice, 0.15));
        b.at({ x: 0.62 }, () => {
          tray(b, 0.72, 0.4);
          for (let i = 0; i < 8; i++) b.at({ x: -0.26 + (i % 4) * 0.175, y: 0.014, z: i < 4 ? -0.09 : 0.1, ry: dice.spread(0.5) }, () => croissant(b, dice, 0.078));
        });
        b.at({ x: 1.12, z: -0.02 }, () => gugelhupf(b, dice, 0.11));
      });
      // Plain round loaves in the back, dusted with flour.
      shelf((x, y, z, i) => {
        b.use('paint', ['#b06a2c', '#96521f', '#c17c38'][i % 3]);
        ball(b, x, y + 0.055, z, 0.115, 12, 7, 0.62);
        b.use('paint', '#e6c793');
        ball(b, x, y + 0.075, z, 0.085, 10, 5, 0.68);
      }, 6);
      break;
    case 'toys':
      hanging(6, (i) => {
        b.use('paint', [PAINT.gold, PAINT.red, PAINT.white, PAINT.green][i % 4]);
        b.at({ y: -0.08 }, () => extrude(b, star(0.1), 0.03, 0.008));
      });
      b.at({ y: top, z: middle }, () => {
        for (const [x, color] of [[-0.98, PAINT.red], [-0.1, PAINT.gold], [0.82, PAINT.cream]] as const) b.at({ x, y: 0.25, s: 0.27, ry: dice.spread(0.3) }, () => pictogram(site, 'horse', color));
        for (const x of [-0.55, 0.36]) {
          for (let k = 0; k < 6; k++) {
            const level = k < 3 ? 0 : k < 5 ? 1 : 2, at = [-1, 0, 1, -0.5, 0.5, 0][k];
            b.use('paint', [PAINT.red, PAINT.gold, PAINT.green, PAINT.cream, PAINT.blue, PAINT.red][k]);
            b.at({ x: x + at * 0.125, y: 0.06 + level * 0.118, z: 0.05, ry: dice.spread(0.3) }, () => box(b, 0, 0, 0, 0.115, 0.115, 0.115, 0.014));
          }
        }
        b.use('paint', PAINT.red);
        ball(b, 1.14, 0.1, 0.06, 0.1, 14, 10);
      });
      shelf((x, y, z) => gift(site, x, y, z, dice.range(0.16, 0.24)), 6);
      break;
    case 'sweets': {
      const cane = curve([[0, -0.3, 0], [0, 0, 0], [0.025, 0.07, 0], [0.085, 0.08, 0], [0.12, 0.02, 0]], 3);
      hanging(8, (i) => {
        if (i % 2) b.at({ y: -0.09, s: 0.13 }, () => pictogram(site, 'gingerbread', '#a5602c'));
        else {
          for (let k = 0; k < cane.length - 1; k++) {
            b.use('paint', k % 2 ? PAINT.red : PAINT.white);
            tube(b, [cane[k], cane[k + 1]], 0.02, 6);
          }
        }
      });
      // Apples in red sugar, and lollipops standing in a board.
      showcase(-0.75, 0.86, () => {
        for (let i = 0; i < 15; i++) b.at({ x: -0.34 + (i % 5) * 0.17, y: 0.07, z: -0.15 + Math.floor(i / 5) * 0.15 }, () => {
          b.use('paint', '#c8172b', 1.2);
          ball(b, 0, 0, 0, 0.063, 9, 6);
          b.use('timber', WOOD.pale);
          b.only(NEAR, () => tube(b, [[0, 0.05, 0], [0.01, 0.15, 0]], 0.007, 4));
        });
      });
      for (let i = 0; i < 9; i++) b.at({ x: -0.12 + i * 0.105, y: top + 0.22 + (i % 2) * 0.09, z: middle + (i % 2 ? -0.08 : 0.08), ry: dice.spread(0.4) }, () => {
        b.use('timber', WOOD.pale);
        tube(b, [[0, -0.24 - (i % 2) * 0.09, 0], [0, 0, 0]], 0.007, 4);
        b.at({ rx: Math.PI / 2 }, () => {
          for (const [r, h, color] of [[0.075, 0.011, GLASS[i % 7]], [0.05, 0.015, PAINT.white], [0.026, 0.019, GLASS[i % 7]]] as const) {
            b.use('paint', color);
            lathe(b, [[0, -h], [r, -h * 0.7], [r, h * 0.7], [0, h]], { segments: 11, crease: 9 });
          }
        });
      });
      jars(site, [0.98, 1.15], top, middle);
      shelf((x, y, z, i) => jars(site, [x], y, z, i), 8);
      break;
    }
    case 'knits':
      hanging(6, (i) => {
        if (i % 2) b.at({ y: -0.13, s: 0.17 }, () => pictogram(site, 'mitten', [PAINT.red, PAINT.teal, PAINT.mustard][i >> 1]));
        else {
          // Striped scarves with a fringe.
          for (let k = 0; k < 6; k++) {
            b.use('cloth', k % 2 ? PAINT.cream : [PAINT.red, PAINT.green, PAINT.blue][i >> 1]);
            box(b, 0, -0.05 - k * 0.07, 0, 0.15, 0.07, 0.03, 0.008);
          }
        }
      });
      row(6, width - 0.25, (x, i) => {
        for (let k = 0; k < 3; k++) {
          b.use('cloth', [PAINT.green, PAINT.cream, PAINT.wine, PAINT.blue, PAINT.mustard][(i * 2 + k) % 5], 1.1);
          b.at({ x, y: top + 0.05 + k * 0.09, z: middle, ry: dice.spread(0.12) }, () => box(b, 0, 0, 0, 0.32 - k * 0.015, 0.085, 0.34, 0.032));
        }
      });
      // Woolly hats on the shelves, each with a bobble.
      shelf((x, y, z, i) => {
        b.use('cloth', [PAINT.red, PAINT.teal, PAINT.mustard, PAINT.green, PAINT.wine][i % 5], 1.1);
        b.at({ x, y, z }, () => {
          lathe(b, [[0.115, 0], [0.125, 0.02], [0.125, 0.06], [0.11, 0.07], [0.105, 0.12], [0.07, 0.18], [0, 0.2]], { segments: 14, crease: 0.8 });
          b.use('cloth', PAINT.cream);
          ball(b, 0, 0.21, 0, 0.042, 9, 6);
        });
      });
      break;
    case 'candles': {
      const candle = (x: number, y: number, z: number, tall: number, r: number, color: string) => {
        b.use('paint', color, 1.1);
        b.at({ x, y, z }, () => lathe(b, [[r, 0], [r * 0.96, tall], [r * 0.7, tall + 0.008], [0, tall - 0.004]], { segments: 12, crease: 0.8 }));
        site.bulb(x, y + tall + 0.03, z, 'amber', 0.02);
      };
      const wax = [PAINT.cream, '#c8303a', '#e3b04b', PAINT.green, PAINT.white];
      row(11, width - 0.3, (x, i) => candle(x, top, middle + (i % 2 ? 0.12 : -0.1), [0.3, 0.15, 0.24, 0.11][i % 4], 0.045 + (i % 3) * 0.008, wax[i % 5]));
      shelf((x, y, z, i) => candle(x, y, z, [0.26, 0.17, 0.3, 0.13][i % 4], 0.045, wax[(i * 2) % 5]), 8);
      hanging(6, (i) => {
        // Dipped candles are sold in pairs on their wick.
        for (const s of [-1, 1]) {
          b.use('paint', wax[(i * 3) % 5], 1.1);
          b.at({ x: s * 0.03, y: -0.24 }, () => lathe(b, [[0, 0], [0.018, 0.008], [0.013, 0.24], [0, 0.26]], { segments: 7, crease: 0.9 }));
        }
      });
      break;
    }
  }
}

/** Glass-green lids on jars filled with sweets of one colour. */
export function jars(site: Site, xs: readonly number[], y: number, z: number, from = 0): void {
  const { b } = site;
  xs.forEach((x, i) => b.at({ x, y, z }, () => {
    b.use('paint', GLASS[(i + from) % 7], 1.05);
    lathe(b, [[0.07, 0], [0.078, 0.02], [0.078, 0.14], [0.055, 0.18]], { segments: 12, crease: 0.9 });
    b.use('paint', PAINT.cream);
    lathe(b, [[0.062, 0.18], [0.062, 0.21], [0.02, 0.225], [0.02, 0.245], [0, 0.25]], { segments: 10, crease: 0.7 });
  }));
}

/** All stalls with their colliders and the places of seller and buyers. */
export function market(site: Site): void {
  const { b, data } = site;
  MARKET.forEach(({ x, z, ry, goods }, i) => {
    b.at({ x, z, ry }, () => {
      stall(site, goods);
      const solid = (lx: number, lz: number, hx: number, hz: number) => {
        const [px, , pz] = b.toWorld(lx, 0, lz);
        data.colliders.push({ shape: 'box', position: [px, 1.2, pz], halfSize: [hx, 1.2, hz], rotationY: ry });
      };
      solid(0, 0.72, W / 2 + 0.06, 0.29);
      solid(0, -D / 2, W / 2 + 0.06, 0.08);
      for (const side of [-1, 1]) solid((side * W) / 2, 0, 0.08, D / 2);
      const place = (name: string, lx: number, lz: number, facing: number) => {
        const [px, , pz] = b.toWorld(lx, 0, lz);
        data.spot(`square-stall-${i + 1}-${name}`, px, pz, facing, 'square');
      };
      place('seller', 0, -0.22, ry);
      place('buyer', -0.35, 1.85, ry + Math.PI);
      place('buyer-2', 0.75, 2.0, ry + Math.PI + 0.25);
    });
  });
}

/** Slim pole with a snowy knob, for strings that must pass above everybody's head. */
export function stringPole(site: Site, height: number): void {
  const { b } = site;
  b.use('metal', IRON);
  lathe(b, [[0.05, 0], [0.045, 0.7], [0.028, 0.75], [0.024, height]], { segments: 8, crease: 0.8 });
  b.at({ y: height - 0.01 }, () => snowDome(b, 0.05, 0.06, height, 8, 0.012));
}
