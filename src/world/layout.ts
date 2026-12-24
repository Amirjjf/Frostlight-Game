import type { ColliderDesc, DistrictId } from '../contracts';
import { clamp, fbm2, lerp, noise2, smoothstep } from './kit/math';
import { PAINT, PLASTER, ROOF, TIMBER } from './palette';
import { anchorsOf, PASSAGE, type HouseSpec } from './parts/house';

/** Where everything stands. Pure data and functions, shared by building, gameplay data and tests. */

export const STREET = { north: 30, south: 95, half: 4.5 } as const;

/** Centre line of Gingerbread Row: a gentle S. */
export const streetX = (z: number) => {
  const t = clamp((z - STREET.north) / (STREET.south - STREET.north), 0, 1);
  return 2.3 * Math.sin(t * Math.PI * 2) * smoothstep(0, 0.12, t) * smoothstep(1, 0.9, t);
};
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
      ...base, id: 'bakery', width: 8.8, depth: 8.6, ground: 3.2, storeys: [2.65, 2.5], pitch: 1.22, plaster: PLASTER.ochre, roofColor: ROOF.red,
      windows: 3, base: 'shopLeft', shop: 'bakery', shopPaint: PAINT.wine, door: PAINT.wine, awning: [PAINT.red, PAINT.cream], sign: 'pretzel', shutters: null,
      trim: PAINT.cream, scallops: true, chimneys: [{ x: 2.3, z: -3.2, h: 1.7, pots: 2 }], garlands: true, flowers: true, pattern: 'cross', dormers: 2,
    },
  },
  {
    side: -1, at: 80.9, setback: 0.05,
    spec: {
      ...base, id: 'clockmaker', width: 6.2, depth: 8.2, ground: 3.0, storeys: [2.6, 2.5, 2.4], jetty: 0.24, pitch: 1.42, plaster: PLASTER.slate, roofColor: ROOF.plum,
      base: 'shopRight', shop: 'clocks', shopPaint: PAINT.pine, door: PAINT.mustard, sign: 'clock', bay: 2, windows: 1, pattern: 'man', timber: TIMBER.ink,
      frame: PAINT.white, chimneys: [{ x: -1.7, z: -4, h: 1.5 }], garlands: true, wreath: true, lean: 0.018,
    },
  },
  {
    side: -1, at: 72.9, setback: 0.7,
    spec: {
      ...base, id: 'toymaker', width: 8.4, depth: 8.4, ground: 3.15, storeys: [2.7], jetty: 0, pitch: 1.3, plaster: PLASTER.rose, roofColor: ROOF.slate, roof: 'stepped',
      base: 'shopCentre', shop: 'toys', shopPaint: PAINT.blue, door: PAINT.red, awning: [PAINT.blue, PAINT.cream], sign: 'horse', timber: null, shutters: PAINT.pine,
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
      base: 'home', door: PAINT.blue, windows: 2, shutters: PAINT.blue, pattern: 'man', chimneys: [{ x: 1.9, z: -3.6, h: 1.8 }], wreath: true, scallops: false, trim: PAINT.wine,
    },
  },
  {
    side: 1, at: 81.6, setback: 0.6,
    spec: {
      ...base, id: 'cocoa', width: 8.4, depth: 8.0, ground: 3.1, storeys: [2.6, 2.45], front: 'eaves', pitch: 1.1, plaster: PLASTER.brick, roofColor: ROOF.slate,
      base: 'shopRight', shop: 'cocoa', shopPaint: PAINT.mustard, door: PAINT.wine, sign: 'mug', bay: 1, windows: 3, pattern: 'grid', timber: TIMBER.ink, frame: PAINT.cream,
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
      base: 'shopCentre', shop: 'knits', shopPaint: PAINT.wine, door: PAINT.cream, sign: 'mitten', timber: null, shutters: PAINT.wine, windows: 3, arched: true,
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

export const LOTS: readonly Lot[] = [...rowLots, gate, ...squareLots];

/** Alley between the cocoa house and the narrow house, opening into a hidden courtyard. */
export const ALLEY = { x0: 4, x1: 15.2, z: 75.35, half: 1.75 } as const;
export const COURT = { x0: 14.6, x1: 25, z0: 68.6, z1: 82.2 } as const;

export const TREE = { ring: 4.6, height: 26 } as const;

export const inCourt = (x: number, z: number) =>
  (x > COURT.x0 && x < COURT.x1 && z > COURT.z0 && z < COURT.z1) || (x > ALLEY.x0 && x <= COURT.x0 && Math.abs(z - ALLEY.z) < ALLEY.half);

/** Distance to the nearest house wall; negative inside. */
export function wallDistance(x: number, z: number): number {
  let best = Infinity;
  for (const lot of LOTS) {
    const dx = x - lot.x, dz = z - lot.z;
    if (dx * dx + dz * dz > 520) continue;
    const c = Math.cos(lot.ry), s = Math.sin(lot.ry);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    // Shop windows stand out from the wall, and snow lies against them and not behind them.
    const front = lot.spec.base.startsWith('shop') ? 0.3 : 0.12;
    const half = (lot.spec.depth + front) / 2;
    const ex = Math.abs(lx) - lot.spec.width / 2, ez = Math.abs(lz - front + half) - half;
    let d = ex > 0 || ez > 0 ? Math.hypot(Math.max(0, ex), Math.max(0, ez)) : Math.max(ex, ez);
    // Through the arch the ground stays open.
    if (lot.spec.base === 'passage' && Math.abs(lx) < PASSAGE.width / 2) d = Math.hypot(PASSAGE.width / 2 - Math.abs(lx), Math.max(0, ez));
    if (d < best) best = d;
  }
  return best;
}

/** Doors and shop fronts keep their snow shovelled. */
const cleared: { x: number; z: number; r: number }[] = LOTS.flatMap((lot) => {
  const a = anchorsOf(lot.spec);
  const at = (x: number, r: number) => {
    const [px, pz] = lotPoint(lot, x, 0.6);
    return { x: px, z: pz, r };
  };
  return lot.spec.base === 'gate' || lot.spec.base === 'passage' ? [at(0, 2.6)] : [at(a.doorX, 1.5), ...(a.shopX === null ? [] : lot.spec.base === 'shopCentre' ? [at(a.shopX, 1.6), at(-a.shopX, 1.6)] : [-1.7, 0, 1.7].map((off) => at(a.shopX! + off, 1.7)))];
});

/** Height of the drift that lies against the walls. */
function bank(x: number, z: number): number {
  const d = wallDistance(x, z);
  if (d > 2) return 0;
  const reach = 0.95 + 0.9 * noise2(x * 0.4, z * 0.4, 61);
  // Level at the wall and rounded at the foot, so that mouldings do not cut a stair into its edge.
  let h = (0.13 + 0.42 * fbm2(x * 0.45, z * 0.45, 62)) * (0.5 + 0.5 * Math.cos(Math.PI * clamp(d / reach, 0, 1)));
  for (const c of cleared) {
    const r = Math.hypot(x - c.x, z - c.z);
    if (r < c.r * 1.5) h *= smoothstep(c.r * 0.35, c.r * 1.5, r) * 0.94 + 0.06;
  }
  return h;
}

const inRow = (z: number) => z > STREET.north - 1 && z < STREET.south + 2;

/** Walks swept clear across the plaza, as unit directions from the tree. The first is the way to the Row. */
export const WALKS = [[0, 1], [1, 0], [-1, 0], [0.482, -0.876], [-0.33, -0.944]] as const;

/** Distance from the edge of the swept walks on the plaza, negative on them. */
export function walkDistance(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let d = Math.abs(r - 10.7) - 2.1;
  for (const [i, [dx, dz]] of WALKS.entries()) {
    // Only the southern walk goes on through the fence to the foot of the tree.
    if (x * dx + z * dz > (i ? 10 : 5)) d = Math.min(d, Math.abs(x * dz - z * dx) - (i || r > 9 ? 1.75 : 1.3));
  }
  return d;
}

const patches = (x: number, z: number, seed: number, from = 0.4, to = 0.55) => smoothstep(from, to, fbm2(x * 0.55, z * 0.42, seed));

/** How far feet and sleds have worn the snow down to the setts, 0..1. Uneven on purpose. */
export function wear(x: number, z: number): number {
  let worn = 0;
  if (Math.hypot(x, z) < 34) worn = smoothstep(0, -0.9, walkDistance(x, z)) * (0.12 + 0.88 * patches(x * 0.7, z * 0.9, 65, 0.46, 0.56));
  if (inRow(z)) {
    worn = Math.max(worn, trackDepth(x, z) * (0.3 + 0.7 * patches(x, z * 0.6, 81)));
    for (const c of cleared) {
      const r = Math.hypot(x - c.x, z - c.z);
      if (r < c.r) worn = Math.max(worn, smoothstep(c.r, c.r * 0.3, r) * patches(x * 1.6, z * 1.6, 82) * 0.85);
    }
  }
  if (inCourt(x, z)) {
    const path = x < COURT.x0 + 1 ? Math.abs(z - ALLEY.z) - 0.5 : Math.min(Math.abs(Math.hypot(x - 20.6, z - 75.6) - 1.75) - 0.35, x < 19 ? Math.abs(z - ALLEY.z) - 0.4 : 9);
    worn = Math.max(worn, smoothstep(0.35, -0.3, path) * patches(x, z, 83));
  }
  return worn;
}

/** Depth of the two cart tracks in the packed snow, 0..1. */
export function trackDepth(x: number, z: number): number {
  if (!inRow(z)) return 0;
  const weave = Math.sin(z * 0.16) * 0.35 + (noise2(z * 0.12, 3, 63) - 0.5) * 0.8;
  const d = x - streetX(z) - weave;
  let depth = 0;
  for (const c of [-0.78, 0.78, 2.35]) depth = Math.max(depth, smoothstep(0.52, 0.16, Math.abs(d - c)) * (c > 2 ? 0.55 : 1));
  return depth * smoothstep(30, 34, z) * smoothstep(96, 92, z);
}

/** Packed snow over the setts; where it is worn below zero their tops come through. */
export const packedHeight = (x: number, z: number) => 0.014 + (fbm2(x * 0.5, z * 0.5, 64) - 0.36) * 0.05 - wear(x, z) * 0.062;

/** Benches on the plaza by angle in degrees. The banks leave room for them. */
export const BENCHES = [40, 75, 122, 218, 240, 285, 320] as const;
export const BENCH_RING = 13.2;

/** Loose snow: banks at walls, shovelled banks and soft islands on the plaza, drifts in the courtyard. */
export function looseHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let h = bank(x, z);
  if (r < 34) {
    const d = walkDistance(x, z);
    const field = 0.045 + 0.1 * fbm2(x * 0.3, z * 0.3, 66);
    // Shovelled ridge along the walks, worn through where people cross and beside the benches.
    let ridge = smoothstep(-0.15, 0.42, d) * smoothstep(1.35, 0.5, d) * (0.11 + 0.2 * noise2(x * 0.8, z * 0.8, 70)) * smoothstep(0.7, 1.7, Math.abs(r - 17)) * smoothstep(30.5, 28, r);
    if (r < 8.6) ridge *= 0.3;
    if (r > 11 && r < 16) {
      const a = (Math.atan2(x, z) * 180) / Math.PI;
      for (const bench of BENCHES) {
        const off = Math.abs(((a - bench + 540) % 360) - 180) * (Math.PI / 180) * BENCH_RING;
        ridge *= smoothstep(0.9, 1.7, off);
      }
    }
    h = Math.max(h, lerp(-0.03, field, smoothstep(-0.3, 0.3, d)) + ridge);
    if (r < 8.4 && d > 0) h = Math.max(h, (0.1 + 0.16 * smoothstep(6.4, 4.4, r)) * (0.7 + 0.6 * noise2(x * 0.8, z * 0.8, 67)) * smoothstep(0, 0.5, d));
  }
  if (inCourt(x, z)) {
    const edge = Math.min(x - ALLEY.x0, COURT.x1 - x, x > COURT.x0 ? Math.min(z - COURT.z0, COURT.z1 - z) : 9);
    const drift = (0.22 + 0.34 * fbm2(x * 0.5, z * 0.5, 84)) * (0.5 + 0.5 * Math.cos(Math.PI * clamp((edge - 0.2) / 1.5, 0, 1))) * smoothstep(6, 8, x);
    h = Math.max(h, 0.035 + 0.05 * fbm2(x * 0.7, z * 0.7, 68) - 0.09 * wear(x, z) + drift);
  }
  // Worn places lose this layer too, otherwise it would cover the setts again.
  return h - 0.012 - wear(x, z) * 0.045;
}

/**
 * Both snow layers share one rounded surface, so a drift flows out of the packed snow without a crease.
 * They only separate by a hair, which lets their materials meet along a soft wandering line.
 */
export function snowSurface(packed: number, loose: number): { packed: number; loose: number } {
  const k = 0.05;
  const mix = clamp(0.5 + (loose - packed) / (2 * k), 0, 1);
  const top = packed + (loose - packed) * mix + k * mix * (1 - mix) * 0.6;
  const lead = clamp((loose - packed) * 0.16, -0.03, 0.012);
  // Bare cobbles keep the sharp edge of the cart track.
  const bare = smoothstep(0.012, -0.012, packed);
  return { packed: top + (packed - top) * bare, loose: top + lead };
}

export const groundLevels = (x: number, z: number) => snowSurface(packedHeight(x, z), looseHeight(x, z));

/** Outside the walkable city the ground is a soft snow field. */
const field = (x: number, z: number) => 0.05 + 0.25 * fbm2(x * 0.08, z * 0.08, 69);

/** Distance from the detailed ground patches, zero inside them. */
export function streetDistance(x: number, z: number): number {
  const box = (x0: number, x1: number, z0: number, z1: number) => Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, z0 - z, z - z1));
  return Math.min(Math.max(0, Math.hypot(x, z) - 34), box(-12, 12, STREET.north, STREET.south + 2), box(COURT.x0 - 4, COURT.x1, COURT.z0, COURT.z1));
}

export const onStreets = (x: number, z: number) => Math.hypot(x, z) < 34 || (inRow(z) && Math.abs(x - streetX(z)) < 9) || inCourt(x, z);

export function groundHeight(x: number, z: number): number {
  if (!onStreets(x, z)) return field(x, z);
  const { packed, loose } = groundLevels(x, z);
  // Setts end just above zero where the snow is worn away.
  return Math.max(packed, loose, -0.004);
}

export function groundKind(x: number, z: number): 'snow' | 'cobble' {
  if (!onStreets(x, z)) return 'snow';
  return Math.max(packedHeight(x, z), looseHeight(x, z)) < -0.012 ? 'cobble' : 'snow';
}

export function districtAt(x: number, z: number): DistrictId {
  if (Math.hypot(x, z) < 31) return 'square';
  if (z >= 28 && Math.abs(x) < 34) return 'row';
  if (Math.hypot(x - 10, z + 95) < 44) return 'lake';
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
    const [x, z] = lotPoint(lot, 0, (front - depth) / 2);
    const isAlleyHouse = lot.spec.id === 'cocoa' || lot.spec.id === 'narrow';
    return [{ shape: 'box', position: [x, 6, z], halfSize: [width / 2 + (isAlleyHouse ? 0.05 : 0.45), 6.5, (depth + front) / 2], rotationY: lot.ry }];
  });
}
