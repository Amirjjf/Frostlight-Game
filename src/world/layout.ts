import type { ColliderDesc, DistrictId } from '../contracts';
import { PAINT, PLASTER, ROOF, TIMBER } from './palette';
import { HALL, hallSide } from './parts/hallway';
import { anchorsOf, DOOR_WIDTH, PASSAGE, raiseOf, type HouseSpec } from './parts/house';
import { FIELD, HOMES } from './marketPlan';
import { LANE_FIELD, LANE_HOMES } from './lanePlan';
import { ROW_LAMPS, STREET, streetX } from './street';

/** Where everything stands. Pure data and functions, shared by building, gameplay data and tests. */

export { ROW_LAMPS, STREET, streetX };
const streetSlope = (z: number) => (streetX(z + 0.2) - streetX(z - 0.2)) / 0.4;

export interface Lot {
  spec: HouseSpec;
  x: number;
  z: number;
  /** Rotation around Y; the front faces (sin ry, cos ry). */
  ry: number;
  district: DistrictId;
  chunk: string;
}

/** World position of a point given in a lot's own frame. */
export function lotPoint(lot: Pick<Lot, 'x' | 'z' | 'ry'>, x: number, z: number): [number, number] {
  const c = Math.cos(lot.ry), s = Math.sin(lot.ry);
  return [lot.x + x * c + z * s, lot.z - x * s + z * c];
}

const base = {
  jetty: 0.28, windows: 2, pattern: 'cross', timber: TIMBER.dark, frame: PAINT.cream, shutters: null, roof: 'gable', front: 'gable',
  trim: TIMBER.brown, door: PAINT.green,
} as const;

type Entry = { side: -1 | 1; at: number; setback: number; spec: Omit<HouseSpec, 'id' | 'seed'> & { id: string } };

/** Gingerbread Row from the gate (south) to the square (north). `at` is the z of the middle of the front. */
const ROW: readonly Entry[] = [
  // ---- west side
  {
    side: -1, at: 89.3, setback: 0.5,
    spec: {
      ...base, id: 'bakery', width: 8.8, depth: 8.6, ground: 3.2, storeys: [2.65, 2.5], pitch: 1.22, plaster: PLASTER.ochre, roofColor: ROOF.red, opens: true,
      windows: 3, base: 'shopLeft', shop: 'bakery', shopPaint: PAINT.wine, door: PAINT.wine, awning: [PAINT.red, PAINT.cream], sign: 'pretzel', shutters: null,
      trim: PAINT.cream, scallops: true, chimneys: [{ x: 2.3, z: -3.2, h: 1.7, pots: 2 }], garlands: true, flowers: true, pattern: 'cross', dormers: 2,
    },
  },
  {
    side: -1, at: 80.9, setback: 0.05,
    spec: {
      ...base, id: 'clockmaker', width: 6.2, depth: 8.2, ground: 3.0, storeys: [2.6, 2.5, 2.4], jetty: 0.24, pitch: 1.42, plaster: PLASTER.slate, roofColor: ROOF.plum,
      base: 'shopRight', opens: true, shop: 'clocks', shopPaint: PAINT.pine, door: PAINT.mustard, sign: 'clock', bay: 2, windows: 1, pattern: 'man', timber: TIMBER.ink,
      frame: PAINT.white, chimneys: [{ x: -1.7, z: -4, h: 1.5 }], garlands: true, wreath: true, lean: 0.018,
    },
  },
  {
    side: -1, at: 72.9, setback: 0.7,
    spec: {
      ...base, id: 'toymaker', width: 8.4, depth: 8.4, ground: 3.15, storeys: [2.7], jetty: 0, pitch: 1.3, plaster: PLASTER.rose, roofColor: ROOF.slate, roof: 'stepped',
      base: 'shopCentre', opens: true, shop: 'toys', shopPaint: PAINT.blue, door: PAINT.red, awning: [PAINT.blue, PAINT.cream], sign: 'horse', timber: null, shutters: PAINT.pine,
      windows: 3, arched: true, chimneys: [{ x: -2.4, z: -4.6, h: 1.9 }], garlands: false, trim: PAINT.cream,
    },
  },
  {
    side: -1, at: 63.5, setback: 0.25,
    spec: {
      ...base, id: 'three-sisters', width: 9.4, depth: 8.0, ground: 2.95, storeys: [2.6], front: 'eaves', pitch: 1.18, plaster: PLASTER.cream, roofColor: ROOF.brown,
      base: 'home', door: PAINT.red, windows: 4, shutters: PAINT.green, dormers: 3, pattern: 'diagonal', timber: TIMBER.brown, flowers: true,
      chimneys: [{ x: 3.4, z: -3.2, h: 1.5, pots: 2 }, { x: -3.5, z: -4.6, h: 1.3 }], wreath: true, trim: PAINT.cream,
    },
  },
  {
    side: -1, at: 54.8, setback: 0.1,
    spec: {
      ...base, id: 'chandler', width: 6.9, depth: 8.6, ground: 3.05, storeys: [2.55, 2.5], pitch: 1.36, plaster: PLASTER.honey, roofColor: ROOF.moss, roof: 'halfHip',
      base: 'shopRight', shop: 'candles', shopPaint: PAINT.teal, door: PAINT.teal, awning: [PAINT.mustard, PAINT.cream], sign: 'candle', windows: 2, pattern: 'lattice',
      timber: TIMBER.warm, chimneys: [{ x: 1.7, z: -4.4, h: 1.7 }], garlands: true, lean: 0.016, dormers: 1,
    },
  },
  {
    side: -1, at: 46.0, setback: 0.55,
    spec: {
      ...base, id: 'corner-west', width: 8.8, depth: 8.4, ground: 3.1, storeys: [2.7, 2.5], jetty: 0.12, front: 'eaves', roof: 'mansard', pitch: 0.95, plaster: PLASTER.sage, roofColor: ROOF.slate,
      base: 'shopLeft', shop: 'sweets', shopPaint: PAINT.red, door: PAINT.pine, awning: [PAINT.red, PAINT.white], sign: 'gingerbread', timber: null, shutters: PAINT.cream, windows: 3,
      turret: { side: 1, radius: 1.35, top: 1.9 }, dormers: 2, chimneys: [{ x: -3.2, z: -5.2, h: 1.8, pots: 2 }], garlands: true, trim: PAINT.cream, openSides: [1],
    },
  },
  // ---- east side
  {
    side: 1, at: 90.0, setback: 0.15,
    spec: {
      ...base, id: 'lamplighter', width: 7.4, depth: 8.2, ground: 2.95, storeys: [2.55], jetty: 0.34, pitch: 1.5, plaster: PLASTER.sand, roofColor: ROOF.brown,
      base: 'home', door: PAINT.blue, windows: 2, shutters: PAINT.blue, pattern: 'man', chimneys: [{ x: 1.9, z: -3.6, h: 1.8 }], wreath: true, scallops: false, trim: PAINT.wine, garlands: true,
    },
  },
  {
    side: 1, at: 81.6, setback: 0.6,
    spec: {
      ...base, id: 'cocoa', width: 8.4, depth: 8.0, ground: 3.1, storeys: [2.6, 2.45], front: 'eaves', pitch: 1.1, plaster: PLASTER.brick, roofColor: ROOF.slate,
      base: 'shopRight', opens: true, shop: 'cocoa', shopPaint: PAINT.mustard, door: PAINT.wine, sign: 'mug', bay: 1, windows: 3, pattern: 'grid', timber: TIMBER.ink, frame: PAINT.cream,
      dormers: 2, chimneys: [{ x: -2.7, z: -3.4, h: 1.7, pots: 2 }], garlands: true, trim: PAINT.cream, openSides: [-1],
    },
  },
  // the alley lies here, z 73.6 .. 77.2
  {
    side: 1, at: 69.9, setback: 0.0,
    spec: {
      ...base, id: 'narrow', width: 6.2, depth: 8.2, ground: 2.9, storeys: [2.5, 2.45, 2.35], jetty: 0.3, pitch: 1.5, plaster: PLASTER.mint, roofColor: ROOF.red, roof: 'halfHip',
      base: 'home', door: PAINT.mustard, windows: 2, pattern: 'diagonal', timber: TIMBER.dark, chimneys: [{ x: -1.6, z: -3.8, h: 1.5 }], garlands: false, wreath: true,
      trim: PAINT.wine, lean: 0.02, openSides: [1], openBack: true,
    },
  },
  {
    side: 1, at: 61.3, setback: 0.65,
    spec: {
      ...base, id: 'guild', width: 9.2, depth: 8.6, ground: 3.2, storeys: [2.8, 2.6], jetty: 0, pitch: 1.24, plaster: PLASTER.dusk, roofColor: ROOF.plum, roof: 'stepped',
      base: 'shopCentre', opens: true, shop: 'knits', shopPaint: PAINT.wine, door: PAINT.cream, sign: 'mitten', timber: null, shutters: PAINT.wine, windows: 3, arched: true,
      chimneys: [{ x: 2.6, z: -5, h: 2 }], garlands: true, wreath: true, trim: PAINT.white,
    },
  },
  {
    side: 1, at: 52.7, setback: 0.2,
    spec: {
      ...base, id: 'gingerbread', width: 6.8, depth: 8.4, ground: 3.05, storeys: [2.6], jetty: 0.36, pitch: 1.55, plaster: '#a9683c', roofColor: ROOF.brown,
      base: 'shopLeft', shop: 'bakery', shopPaint: PAINT.green, door: PAINT.red, awning: [PAINT.green, PAINT.cream], sign: 'bread', windows: 2, pattern: 'lattice', timber: PAINT.cream,
      frame: PAINT.white, shutters: null, trim: PAINT.white, scallops: true, chimneys: [{ x: -1.9, z: -3.4, h: 1.8 }], garlands: true, flowers: true, dormers: 2,
    },
  },
  {
    side: 1, at: 44.9, setback: 0.4,
    spec: {
      ...base, id: 'corner-east', width: 7.8, depth: 8.4, ground: 3.0, storeys: [2.65, 2.5], pitch: 1.3, plaster: PLASTER.ochre, roofColor: ROOF.red,
      base: 'home', door: PAINT.pine, windows: 3, shutters: PAINT.wine, pattern: 'man', timber: TIMBER.dark, chimneys: [{ x: 2, z: -3.6, h: 1.8, pots: 2 }], wreath: true, garlands: true,
      trim: PAINT.cream, openSides: [-1], arched: false, bay: 2,
    },
  },
];

const chunkOf = (z: number) => (z > 76.5 ? 'row-south' : z > 57 ? 'row-mid' : 'row-north');

const rowLots: Lot[] = ROW.map(({ side, at, setback, spec }, i) => {
  const slope = streetSlope(at);
  const n = Math.hypot(1, slope);
  const d = STREET.half + setback;
  // Unit normal of the street, pointing towards this side.
  return {
    spec: { ...spec, seed: i * 7 + 3 },
    x: streetX(at) + (side * d) / n,
    z: at - (side * slope * d) / n,
    ry: Math.atan2(-side, side * slope),
    district: 'row' as const,
    chunk: chunkOf(at),
  };
});

const grand = {
  jetty: 0, timber: null, pattern: 'grid', grand: true, frame: PAINT.cream, windows: 4, arched: true, front: 'gable', roof: 'gable', trim: PAINT.cream, door: PAINT.green, shutters: null, garlands: true,
} as const;

const towardsCentre = (x: number, z: number) => Math.atan2(-x, -z);

/** The gate that closes the south end of the street. */
const gate: Lot = {
  x: streetX(95), z: 96.4, ry: Math.PI, district: 'row', chunk: 'row-south',
  spec: {
    ...base, id: 'gate', width: 12.6, depth: 6, ground: 4.9, storeys: [2.9, 2.6], jetty: 0.25, front: 'eaves', pitch: 1.35, plaster: PLASTER.cream, roofColor: ROOF.slate,
    base: 'gate', windows: 5, pattern: 'cross', timber: TIMBER.dark, trim: PAINT.wine, dormers: 3, chimneys: [{ x: 4.2, z: -3, h: 1.8, pots: 2 }], seed: 91, blank: { half: 0.6, storey: 1 }, turret: { side: -1, radius: 1.5, top: 2.4 },
  },
};

/** Houses are grouped so that each group is close to the camera as a whole or not at all. */
const squareChunk = (x: number, z: number) => (z > 18 ? 'square-mouth' : z < -15 ? 'square-north' : x < 0 ? 'square-west' : 'square-east');

const square = (id: string, x: number, z: number, seed: number, ry: number, spec: Partial<HouseSpec> & Pick<HouseSpec, 'width' | 'plaster' | 'roofColor'>): Lot => ({
  x, z, ry, district: 'square', chunk: squareChunk(x, z),
  spec: { ...grand, id, depth: 9, ground: 4.1, storeys: [3.4, 3.0], pitch: 1.15, base: 'arcade', seed, ...spec } as HouseSpec,
});

/** Houses of ordinary townspeople between the grand facades, and two that bridge the roads to Market and Lane. */
const towns = { ...base, garlands: true, wreath: true } as const;
const town = (id: string, x: number, z: number, seed: number, ry: number, spec: Partial<HouseSpec> & Pick<HouseSpec, 'width' | 'plaster' | 'roofColor' | 'base'>): Lot => ({
  x, z, ry, district: 'square', chunk: squareChunk(x, z),
  spec: { ...towns, id, depth: 7.4, ground: 3.4, storeys: [2.8, 2.6], pitch: 1.35, seed, ...spec } as HouseSpec,
});

/** Facades around the plaza, clockwise from the mouth of the Row. */
const squareLots: Lot[] = [
  town('square-east-arch', 33.7, -0.4, 131, -Math.PI / 2, {
    width: 11.4, depth: 6.6, ground: 5.0, storeys: [2.8], front: 'eaves', pitch: 1.25, plaster: PLASTER.honey, roofColor: ROOF.brown, base: 'passage', windows: 5, dormers: 3, pattern: 'lattice', timber: TIMBER.dark,
    trim: PAINT.cream, shutters: null, flowers: true, openBack: true, chimneys: [{ x: 4.2, z: -3, h: 1.7, pots: 2 }],
  }),
  town('square-west-arch', -33.6, 0, 137, Math.PI / 2, {
    width: 10.8, depth: 6.6, ground: 5.0, storeys: [2.9], front: 'eaves', roof: 'mansard', pitch: 1.05, plaster: PLASTER.cream, roofColor: ROOF.moss, base: 'passage', windows: 4, dormers: 2, pattern: 'cross', timber: TIMBER.brown,
    trim: PAINT.wine, shutters: PAINT.pine, openBack: true, chimneys: [{ x: -4, z: -3, h: 1.8, pots: 2 }],
  }),
  town('square-chandlery', -32.6, -9.4, 139, Math.atan2(0.96, 0.28), {
    width: 7.3, ground: 3.6, storeys: [2.9, 2.7, 2.4], jetty: 0.24, pitch: 1.5, plaster: PLASTER.sand, roofColor: ROOF.red, base: 'shopRight', shop: 'candles', shopPaint: PAINT.teal, door: PAINT.teal, awning: [PAINT.teal, PAINT.cream], sign: 'candle',
    windows: 2, pattern: 'man', timber: TIMBER.ink, chimneys: [{ x: -1.9, z: -4, h: 1.7 }], scallops: true, flowers: true,
  }),
  town('square-apothecary', 23.9, -23.4, 143, towardsCentre(23.9, -23.4), {
    width: 9, ground: 3.7, storeys: [2.9, 2.6], jetty: 0.2, roof: 'halfHip', pitch: 1.4, plaster: PLASTER.mint, roofColor: ROOF.plum, base: 'shopLeft', shop: 'sweets', shopPaint: PAINT.wine, door: PAINT.wine, awning: [PAINT.red, PAINT.cream], sign: 'mug',
    windows: 3, pattern: 'diagonal', timber: TIMBER.dark, bay: 1, chimneys: [{ x: 2.4, z: -4, h: 1.9, pots: 2 }], dormers: 2,
  }),
  town('square-potter', -19.2, -26.6, 149, towardsCentre(-19.2, -26.6), {
    width: 8.6, ground: 3.6, storeys: [2.9, 2.6], jetty: 0.26, pitch: 1.45, plaster: PLASTER.rose, roofColor: ROOF.slate, base: 'home', door: PAINT.pine, windows: 3, shutters: PAINT.pine, pattern: 'cross', timber: TIMBER.dark,
    chimneys: [{ x: 2.2, z: -4, h: 1.8 }], flowers: true, sign: 'bread', trim: PAINT.cream, dormers: 1,
  }),
  square('square-post', 11.3, 30.6, 101, Math.PI, { width: 12, plaster: PLASTER.honey, roofColor: ROOF.slate, front: 'eaves', roof: 'mansard', pitch: 0.95, dormers: 3, windows: 4, turret: { side: 1, radius: 1.5, top: 2.2 }, openSides: [1], chimneys: [{ x: 3, z: -5, h: 2, pots: 3 }] }),
  square('square-weavers', 24.2, 24.6, 103, towardsCentre(24.2, 24.6), { width: 12, plaster: PLASTER.rose, roofColor: ROOF.red, roof: 'stepped', pitch: 1.2, windows: 4, chimneys: [{ x: 4, z: -5, h: 2 }] }),
  square('square-inn', 32, 11.8, 107, towardsCentre(32, 9), { width: 13, plaster: PLASTER.sage, roofColor: ROOF.plum, front: 'eaves', pitch: 1.1, dormers: 4, windows: 5, shutters: PAINT.wine, chimneys: [{ x: 4.5, z: -4, h: 2, pots: 2 }, { x: -4.5, z: -4, h: 2, pots: 2 }] }),
  square('square-library', 31, -12, 109, towardsCentre(31, -12), { width: 12, plaster: PLASTER.slate, roofColor: ROOF.slate, roof: 'stepped', pitch: 1.25, windows: 4, chimneys: [{ x: -4, z: -5, h: 2 }] }),
  square('town-hall', 1.8, -30.6, 113, 0, { width: 18, depth: 7, ground: 4.4, storeys: [3.8, 3.2], plaster: PLASTER.cream, roofColor: ROOF.moss, front: 'eaves', roof: 'mansard', pitch: 1.35, dormers: 5, windows: 7, blank: { half: 2.9, storey: 2, dormers: true } }),
  square('square-music', -27.4, -18.6, 117, towardsCentre(-27.4, -18.6), { width: 13, plaster: PLASTER.ochre, roofColor: ROOF.brown, front: 'eaves', roof: 'mansard', pitch: 1.0, dormers: 3, windows: 5, turret: { side: -1, radius: 1.5, top: 2.4 }, chimneys: [{ x: 3, z: -5, h: 2, pots: 2 }] }),
  square('square-bank', -32, 11.8, 119, towardsCentre(-32, 9), { width: 13, plaster: PLASTER.dusk, roofColor: ROOF.slate, roof: 'gable', pitch: 1.05, windows: 5, chimneys: [{ x: 4, z: -5, h: 2, pots: 2 }] }),
  square('square-glass', -24.2, 24.6, 123, towardsCentre(-24.2, 24.6), { width: 12, plaster: PLASTER.brick, roofColor: ROOF.plum, front: 'eaves', pitch: 1.2, dormers: 3, windows: 4, shutters: PAINT.pine, chimneys: [{ x: 3.6, z: -4, h: 2 }] }),
  square('square-tea', -11.5, 30.6, 127, Math.PI, { width: 12, plaster: PLASTER.mint, roofColor: ROOF.red, roof: 'stepped', pitch: 1.2, windows: 4, openSides: [-1], chimneys: [{ x: 3.4, z: -5, h: 2 }] }),
];

/** The market and then the lane come last. `wallDistance` counts on it. */
export const LOTS: readonly Lot[] = [
  ...rowLots, gate, ...squareLots, ...HOMES.map((home): Lot => ({ ...home, district: 'market' })),
  ...LANE_HOMES.map(({ x, z, ry, chunk, spec }): Lot => ({ x, z, ry, chunk, spec, district: 'lane' })),
];

/** The fir in the Row that two helpers decorate. The errands in `src/npc` hang their baubles on its boughs. */
export const TRIMMED_FIR = { x: -3.27, z: 65.45, tub: 1.2, height: 2.25, turn: 0.7 } as const;

/** Alley between the cocoa house and the narrow house, opening into a hidden courtyard. */
export const ALLEY = { x0: 4, x1: 15.2, z: 75.35, half: 1.75 } as const;
export const COURT = { x0: 14.6, x1: 25, z0: 68.6, z1: 82.2 } as const;

export const TREE = { ring: 4.6, height: 26 } as const;

export const inCourt = (x: number, z: number) =>
  (x > COURT.x0 && x < COURT.x1 && z > COURT.z0 && z < COURT.z1) || (x > ALLEY.x0 && x <= COURT.x0 && Math.abs(z - ALLEY.z) < ALLEY.half);

const WALL_REACH_SQ = 520;
/** Where the houses of the lane begin, and before them those of the market. */
const LANE_LOTS = LOTS.length - LANE_HOMES.length, CITY = LANE_LOTS - HOMES.length;
const walls = LOTS.map(({ x, z, ry, spec }) => {
  // Shop windows stand out from the wall, and snow lies against them and not behind them.
  const front = spec.base.startsWith('shop') ? 0.3 : 0.12;
  return { x, z, c: Math.cos(ry), s: Math.sin(ry), front, halfWidth: spec.width / 2,
    halfDepth: (spec.depth + front) / 2, passage: spec.base === 'passage' };
});

/** Distance to the nearest house wall; negative inside. */
export function wallDistance(x: number, z: number): number {
  let best = Infinity;
  const count = x > 20 ? LANE_LOTS : x < -28 ? walls.length : CITY;
  for (let i = 0; i < count; i++) {
    // In the west the market is far away.
    if (i === CITY && x < 0) i = LANE_LOTS;
    const { x: wx, z: wz, c, s, front, halfWidth, halfDepth, passage } = walls[i];
    const dx = x - wx, dz = z - wz;
    if (dx * dx + dz * dz > WALL_REACH_SQ) continue;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const ex = Math.abs(lx) - halfWidth, ez = Math.abs(lz - front + halfDepth) - halfDepth;
    const edge = Math.max(ex, ez);
    if (edge >= best) continue;
    // Through the arch the ground stays open.
    const d = passage && Math.abs(lx) < PASSAGE.width / 2
      ? Math.hypot(PASSAGE.width / 2 - Math.abs(lx), Math.max(0, ez))
      : edge > 0 ? Math.hypot(Math.max(0, ex), Math.max(0, ez)) : edge;
    if (d < best) best = d;
  }
  return best;
}

/** Doors and shop fronts keep their snow shovelled. */
const cleared = (lot: Lot): { x: number; z: number; r: number; core: number }[] => {
  const a = anchorsOf(lot.spec);
  // Steps are shovelled free over their whole width, shop windows only roughly.
  const at = (x: number, r: number, core = 0.35) => {
    const [px, pz] = lotPoint(lot, x, 0.6);
    return { x: px, z: pz, r, core };
  };
  return lot.spec.base === 'gate' || lot.spec.base === 'passage' ? [at(0, 2.6)] : [at(a.doorX, 1.6, 0.7), ...(a.shopX === null ? [] : lot.spec.base === 'shopCentre' ? [at(a.shopX, 1.6), at(-a.shopX, 1.6)] : [-1.7, 0, 1.7].map((off) => at(a.shopX! + off, 1.7)))];
};
export const CLEARED = LOTS.slice(0, CITY).flatMap(cleared);
/** The same for the houses of the market. */
export const MARKET_CLEARED = LOTS.slice(CITY, LANE_LOTS).flatMap(cleared);
/** And for those of the lane. */
export const LANE_CLEARED = LOTS.slice(LANE_LOTS).flatMap(cleared);

export const inRow = (z: number) => z > STREET.north - 1 && z < STREET.south + 2;

/** Walks swept clear across the plaza, as unit directions from the tree. The first is the way to the Row. */
export const WALKS = [[0, 1], [1, 0], [-1, 0], [0.482, -0.876], [-0.33, -0.944]] as const;

/** Benches on the plaza by angle in degrees. The banks leave room for them. */
export const BENCHES = [40, 75, 122, 218, 240, 285, 320] as const;
export const BENCH_RING = 13.2;

export type StallGoods = 'baubles' | 'bakery' | 'toys' | 'sweets' | 'knits' | 'candles';

/**
 * Stalls of the Christmas market, all facing the tree: three beside the eastern part of the round walk, two in the west,
 * and one behind the tree. The inner ring belongs to the benches and to the people who walk there.
 */
export const MARKET: readonly { x: number; z: number; ry: number; goods: StallGoods }[] = ([
  [34, 20.7, 'baubles'], [45.8, 20.7, 'bakery'], [70, 20.6, 'toys'], [318, 20.7, 'sweets'], [290, 20.6, 'knits'], [123.5, 20.7, 'candles'],
] as const).map(([deg, r, goods]) => {
  const a = (deg * Math.PI) / 180, x = Math.sin(a) * r, z = Math.cos(a) * r, front = r - 1.8;
  // Shovelled inside, and in front of the counter.
  CLEARED.push({ x, z, r: 1.5, core: 0.6 }, { x: Math.sin(a) * front, z: Math.cos(a) * front, r: 1.5, core: 0.4 });
  return { x, z, ry: a + Math.PI, goods };
});

/** Distance from the detailed ground patches, zero inside them. */
export function streetDistance(x: number, z: number): number {
  const box = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));
  return Math.min(Math.max(0, Math.hypot(x, z) - 34), box(-12, 12, STREET.north, STREET.south + 2), box(COURT.x0 - 4, COURT.x1, COURT.z0, COURT.z1), box(FIELD.x0 + 1, FIELD.x1, FIELD.z0, FIELD.z1),
    box(LANE_FIELD.x0, LANE_FIELD.x1 - 1, LANE_FIELD.z0, LANE_FIELD.z1));
}

export function districtAt(x: number, z: number): DistrictId {
  if (Math.hypot(x, z) < 31) return 'square';
  if (z >= 28 && Math.abs(x) < 34) return 'row';
  if (Math.hypot(x - 10, z + 95) < 44) return 'lake';
  if (x > 38 && z < -27) return 'lake';
  if (x > 38) return 'market';
  if (z < -52) return x < -28 ? 'hill' : 'lake';
  if (x < -38) return 'lane';
  return z > 20 ? 'row' : 'square';
}

/** Houses as solid boxes, a little wider than the walls so that nobody gets stuck between two of them. */
export function houseColliders(): ColliderDesc[] {
  return LOTS.flatMap((lot): ColliderDesc[] => {
    const { width, depth, base: kind } = lot.spec;
    if (kind === 'passage') {
      // Two piers and the rooms above the arch.
      const pier = (width - PASSAGE.width) / 2, reach = depth / 2 + 0.1;
      const block = (lx: number, y: number, halfWidth: number, halfHeight: number): ColliderDesc => {
        const [x, z] = lotPoint(lot, lx, -depth / 2);
        return { shape: 'box', position: [x, y, z], halfSize: [halfWidth, halfHeight, reach], rotationY: lot.ry };
      };
      const off = (PASSAGE.width + pier) / 2;
      return [block(-off, 6, pier / 2, 6.5), block(off, 6, pier / 2, 6.5), block(0, PASSAGE.height + 4, PASSAGE.width / 2, 4)];
    }
    const front = kind.startsWith('shop') ? 0.34 : 0.12;
    const isAlleyHouse = lot.spec.id === 'cocoa' || lot.spec.id === 'narrow', reach = width / 2 + (isAlleyHouse ? 0.05 : 0.45);
    if (lot.spec.opens) return hallColliders(lot, reach, front);
    return [block(lot, -reach, reach, -0.5, 12.5, -depth, front)];
  });
}

/** A solid box given in the frame of a lot by its edges. */
function block(lot: Lot, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): ColliderDesc {
  const [x, z] = lotPoint(lot, (x0 + x1) / 2, (z0 + z1) / 2);
  return { shape: 'box', position: [x, (y0 + y1) / 2, z], halfSize: [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rotationY: lot.ry };
}

/** The same solid house with a hallway cut out of it. Together with the closed door (`doorCollider`) it is as solid as the others. */
function hallColliders(lot: Lot, reach: number, front: number): ColliderDesc[] {
  const { spec } = lot, { doorX } = anchorsOf(spec), raise = raiseOf(spec), side = hallSide(doorX);
  const half = DOOR_WIDTH[spec.base]! / 2, end = half + HALL.length;
  /** Edges given from the middle of the door towards the side where the hallway goes on. */
  const part = (a: number, c: number, y0: number, y1: number, z0: number, z1: number) =>
    block(lot, doorX + Math.min(a * side, c * side), doorX + Math.max(a * side, c * side), y0, y1, z0, z1);
  const far = reach - doorX * side, near = -(reach + doorX * side);
  return [
    part(near, far, -0.5, 12.5, -spec.depth, -HALL.depth),
    part(near, -half, -0.5, 12.5, -HALL.depth, front),
    part(half, far, -0.5, 12.5, -HALL.corner, front),
    part(end, far, -0.5, 12.5, -HALL.depth, -HALL.corner),
    // Above the door, and the floor with its step.
    part(-half, half, raise + DOOR_HEIGHT, 12.5, -HALL.depth, front),
    part(half, end, raise + HALL.height, 12.5, -HALL.depth, -HALL.corner),
    part(-half, half, -0.5, raise, -HALL.depth, STEP),
    part(half, end, -0.5, raise, -HALL.depth, -HALL.corner),
  ];
}

/** Height of the doors that open, and how far their step reaches out. */
export const DOOR_HEIGHT = 2.12;
const STEP = 0.28;

/** Fills the way through a door as long as it is shut. */
export function doorCollider(lot: Lot): ColliderDesc {
  const { doorX } = anchorsOf(lot.spec), half = DOOR_WIDTH[lot.spec.base]! / 2;
  // Deep, so that it counts as part of the house and not as something standing in the snow.
  return block(lot, doorX - half, doorX + half, -0.5, raiseOf(lot.spec) + DOOR_HEIGHT, -HALL.corner - 0.3, 0.34);
}

const halls = LOTS.filter((lot) => lot.spec.opens).map((lot) => ({
  lot, c: Math.cos(lot.ry), s: Math.sin(lot.ry), doorX: anchorsOf(lot.spec).doorX, side: hallSide(anchorsOf(lot.spec).doorX), half: DOOR_WIDTH[lot.spec.base]! / 2, raise: raiseOf(lot.spec),
}));

/** Height of the floor behind a door that opens, with its step as a short ramp; `ground` everywhere else. */
export function hallFloor(x: number, z: number, ground: number): number {
  for (let i = 0; i < halls.length; i++) {
    const { lot, c, s, doorX, side, half, raise } = halls[i], dx = x - lot.x, dz = z - lot.z;
    if (dx * dx + dz * dz > 40) continue;
    const u = (dx * c - dz * s - doorX) * side, v = dx * s + dz * c;
    if (v > STEP + 0.14 || v < -HALL.depth || u < -half - 0.1 || u > (v < -HALL.corner ? half + HALL.length : half + 0.1)) continue;
    return ground + (raise - ground) * Math.min(1, (STEP + 0.14 - v) / 0.28);
  }
  return ground;
}

/** Whether a point is on the boards of a hallway. */
export const inHall = (x: number, z: number) => hallFloor(x, z, -9) > 0.05;
