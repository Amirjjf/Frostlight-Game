import { smoothstep } from './kit/math';
import { PAINT, PLASTER, ROOF, TIMBER } from './palette';
import type { HouseSpec } from './parts/house';

/** Where everything stands in Merry Market. Pure data and functions, shared by the ground, the buildings and the tests. */

/** The ground sheet of the market, from the arch to the houses in the east. */
export const FIELD = { x0: 34.7, x1: 98.7, z0: -22, z1: 24.2 } as const;

/** Middle of the carousel, the radius of its lowest step, and the walk around it. */
export const CAROUSEL = { x: 75.4, z: 0.2, base: 4.95, ring: 7.0 } as const;

/** The way from the arch to the carousel, in a lazy S. */
export const WAY: readonly (readonly [number, number])[] = [
  [33.5, -0.3], [37, -0.45], [41, -0.4], [44.5, -0.1], [47.5, 0.45], [50.5, 0.95], [53.5, 1.0], [56.5, 0.5], [59.5, -0.3], [62.5, -0.75], [65.5, -0.5], [68.2, 0.1],
];

/** Smaller ways: to Bram and on towards the lake, and to the snowball range. */
export const BRANCHES: readonly (readonly (readonly [number, number])[])[] = [
  [[79.6, -5.0], [81.6, -7.6], [82.6, -10.6], [83.8, -13.6], [85.0, -16.4], [85.2, -19.0], [85, -22]],
  [[79.8, 5.4], [81.6, 8.0], [83.4, 11.2], [84.2, 13.6]],
];

/** Level clearings for the two games. */
export const GAMES = {
  puzzle: { x0: 83.6, x1: 94.0, z0: -14.4, z1: -4.0 },
  range: { x0: 83.2, x1: 94.4, z0: 8.0, z1: 18.6 },
} as const;

export type Goods = 'toys' | 'gingerbread' | 'candles' | 'wreaths' | 'cocoa' | 'oranges' | 'knits' | 'baubles' | 'sweets';

export interface Stall {
  x: number;
  z: number;
  /** The counter faces (sin ry, cos ry). */
  ry: number;
  goods: Goods;
  /** Width and depth of the hut. */
  w: number;
  d: number;
}

/** Four huts on the left and five on the right. They open towards the arch like the sides of a funnel. */
export const STALLS: readonly Stall[] = [
  { x: 53.6, z: -6.2, ry: -0.5, goods: 'toys', w: 3.5, d: 2.5 },
  { x: 59.1, z: -7.4, ry: -0.42, goods: 'gingerbread', w: 3.1, d: 2.3 },
  { x: 64.7, z: -9.4, ry: -0.3, goods: 'candles', w: 2.9, d: 2.3 },
  { x: 73.0, z: -11.2, ry: -0.06, goods: 'wreaths', w: 3.0, d: 2.2 },
  { x: 53.4, z: 6.5, ry: Math.PI + 0.5, goods: 'cocoa', w: 3.6, d: 2.5 },
  { x: 59.0, z: 7.6, ry: Math.PI + 0.42, goods: 'oranges', w: 3.0, d: 2.3 },
  { x: 64.8, z: 9.7, ry: Math.PI + 0.3, goods: 'knits', w: 3.2, d: 2.3 },
  { x: 74.2, z: 11.6, ry: Math.PI + 0.06, goods: 'baubles', w: 2.9, d: 2.2 },
  { x: 79.4, z: 11.9, ry: Math.PI - 0.16, goods: 'sweets', w: 3.0, d: 2.2 },
];

const house = {
  jetty: 0.24, windows: 3, pattern: 'cross', timber: TIMBER.dark, frame: PAINT.cream, shutters: null, roof: 'gable', front: 'gable', trim: PAINT.cream, door: PAINT.green, base: 'home',
  depth: 7.6, ground: 3.1, storeys: [2.65], pitch: 1.35, garlands: true, wreath: true,
} as const;

export interface Home {
  x: number;
  z: number;
  ry: number;
  chunk: string;
  spec: HouseSpec;
}
const home = (id: string, x: number, z: number, ry: number, seed: number, spec: Partial<HouseSpec> & Pick<HouseSpec, 'width' | 'plaster' | 'roofColor'>): Home => ({
  x, z, ry, chunk: x > 90 ? 'market-east' : z < 0 ? 'market-north' : 'market-south', spec: { ...house, id: `market-${id}`, seed, ...spec } as HouseSpec,
});

/** The houses around the market. No two are alike, and the mint one, the ochre one and the red gable are full of light. */
export const HOMES: readonly Home[] = [
  // ---- on the left, from the arch
  home('cooper', 48.0, -11.9, -0.1, 203, { width: 10.6, front: 'eaves', pitch: 1.3, dormers: 3, windows: 4, plaster: PLASTER.ochre, roofColor: ROOF.plum, shutters: PAINT.red, timber: null, flowers: true, door: PAINT.red, storeys: [2.75], chimneys: [{ x: 3.4, z: -4, h: 1.9, pots: 2 }], openSides: [1] }),
  home('weaver', 57.9, -10.5, -0.12, 209, { width: 7.8, storeys: [2.7, 2.4], jetty: 0.3, pitch: 1.55, plaster: PLASTER.cream, roofColor: ROOF.slate, shutters: PAINT.pine, timber: TIMBER.dark, pattern: 'man', windows: 3, scallops: true, chimneys: [{ x: 1.9, z: -4, h: 1.7 }], door: PAINT.pine, openSides: [-1] }),
  home('confectioner', 66.9, -12.9, -0.04, 215, { width: 9.4, front: 'eaves', pitch: 1.25, dormers: 2, windows: 4, plaster: PLASTER.mint, roofColor: ROOF.red, shutters: PAINT.wine, timber: null, storeys: [2.7, 2.4], arched: true, flowers: true, door: PAINT.wine, chimneys: [{ x: -3, z: -4, h: 1.8, pots: 2 }], base: 'shopLeft', shop: 'sweets', shopPaint: PAINT.wine, awning: [PAINT.red, PAINT.cream] }),
  home('carver', 76.4, -14.7, 0.08, 221, { width: 7.6, pitch: 1.5, plaster: PLASTER.sand, roofColor: ROOF.moss, timber: TIMBER.ink, pattern: 'diagonal', windows: 2, storeys: [2.6], roof: 'halfHip', chimneys: [{ x: -1.8, z: -3.6, h: 1.6 }], door: PAINT.blue, openSides: [1] }),
  // ---- in the east, behind the carousel
  home('glover', 97.2, -8.8, -Math.PI / 2 + 0.05, 227, { width: 9.0, front: 'eaves', pitch: 1.3, dormers: 2, windows: 3, plaster: PLASTER.dusk, roofColor: ROOF.brown, timber: TIMBER.dark, pattern: 'lattice', storeys: [2.6], door: PAINT.mustard, chimneys: [{ x: 2.6, z: -4, h: 1.8 }] }),
  home('miller', 97.6, 1.6, -Math.PI / 2, 233, { width: 8.4, pitch: 1.5, storeys: [2.65, 2.4], plaster: PLASTER.honey, roofColor: ROOF.slate, timber: TIMBER.brown, pattern: 'cross', windows: 3, shutters: PAINT.pine, chimneys: [{ x: -2.1, z: -4, h: 1.7 }], door: PAINT.green }),
  home('potter', 97.0, 12.0, -Math.PI / 2 - 0.06, 239, { width: 8.8, front: 'eaves', roof: 'mansard', pitch: 1.0, dormers: 2, windows: 3, plaster: PLASTER.rose, roofColor: ROOF.moss, timber: null, storeys: [2.7], shutters: PAINT.cream, door: PAINT.teal, chimneys: [{ x: 2.8, z: -4, h: 1.7, pots: 2 }] }),
  // ---- on the right, from the arch
  home('cobbler', 48.6, 12.4, Math.PI + 0.1, 205, { width: 8.8, storeys: [2.8, 2.5], jetty: 0.32, pitch: 1.45, plaster: PLASTER.sand, roofColor: ROOF.brown, timber: TIMBER.brown, pattern: 'lattice', windows: 3, flowers: true, door: PAINT.wine, chimneys: [{ x: -2.2, z: -4.2, h: 1.8 }], openSides: [-1] }),
  home('smith', 58.2, 11.0, Math.PI + 0.12, 211, { width: 8.2, storeys: [2.75], jetty: 0.3, pitch: 1.6, plaster: '#a03f38', roofColor: ROOF.slate, timber: TIMBER.ink, pattern: 'diagonal', windows: 3, shutters: PAINT.pine, door: PAINT.cream, chimneys: [{ x: 2.2, z: -4, h: 1.7 }], openSides: [1] }),
  home('candymaker', 67.9, 13.7, Math.PI + 0.03, 217, { width: 10.2, front: 'eaves', roof: 'mansard', pitch: 1.05, dormers: 3, windows: 4, plaster: PLASTER.ochre, roofColor: ROOF.red, timber: null, storeys: [2.8, 2.5], arched: true, door: PAINT.pine, chimneys: [{ x: 3.4, z: -4, h: 1.8, pots: 2 }], base: 'shopCentre', shop: 'bakery', shopPaint: PAINT.pine }),
  home('fiddler', 78.4, 15.2, Math.PI - 0.06, 223, { width: 8.0, pitch: 1.45, storeys: [2.6, 2.3], jetty: 0.26, plaster: PLASTER.slate, roofColor: ROOF.plum, timber: TIMBER.dark, pattern: 'man', windows: 2, door: PAINT.mustard, chimneys: [{ x: -1.9, z: -4, h: 1.6 }] }),
];

/** Shovelled places: in front of the counters, inside the huts and at the doors. `core` is the share of `r` that is bare of loose snow. */
export const SWEPT: readonly { x: number; z: number; r: number; core: number }[] = [
  ...STALLS.flatMap(({ x, z, ry, w, d }) => [
    { x, z, r: d * 0.72, core: 0.7 },
    ...[-0.32, 0.32].map((k) => ({ x: x + Math.sin(ry) * (d / 2 + 0.95) + Math.cos(ry) * w * k, z: z + Math.cos(ry) * (d / 2 + 0.95) - Math.sin(ry) * w * k, r: 1.35, core: 0.45 })),
  ]),
  // In front of two benches that stand in deeper snow.
  { x: 78.9, z: -8.8, r: 1.1, core: 0.7 }, { x: 71.0, z: 7.95, r: 1.1, core: 0.7 },
];

export function along(points: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const px = points[i - 1][0], pz = points[i - 1][1], ax = points[i][0] - px, az = points[i][1] - pz;
    const t = Math.min(1, Math.max(0, ((x - px) * ax + (z - pz) * az) / (ax * ax + az * az)));
    const dx = x - px - ax * t, dz = z - pz - az * t, d = dx * dx + dz * dz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Distance from the edge of the nearest walk, negative on it. */
export function marketWalk(x: number, z: number): number {
  let d = Math.abs(Math.hypot(x - CAROUSEL.x, z - CAROUSEL.z) - CAROUSEL.ring) - 1.45;
  if (x < 70) d = Math.min(d, along(WAY, x, z) - 1.4);
  if (x > 77) for (const branch of BRANCHES) d = Math.min(d, along(branch, x, z) - 0.85);
  return d;
}

/** 1 in the clearings of the two games, fading out over a metre. */
export function levelled(x: number, z: number): number {
  let k = 0;
  for (const { x0, x1, z0, z1 } of [GAMES.puzzle, GAMES.range]) k = Math.max(k, smoothstep(-0.2, 1, Math.min(x - x0, x1 - x, z - z0, z1 - z)));
  return k;
}

/** With the last row of its sheet, where the way to the lake goes on. */
export const inField = (x: number, z: number) => x > 33.6 && x < FIELD.x1 && z > FIELD.z0 - 1e-6 && z < FIELD.z1 && x * x + z * z >= 34 * 34;
