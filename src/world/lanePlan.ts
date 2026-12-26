import { smoothstep } from './kit/math';
import { PAINT, PLASTER, ROOF, TIMBER } from './palette';
import type { HouseSpec } from './parts/house';

/** Where everything stands in Lantern Lane, and how high. Pure data and functions, shared by the ground, the buildings and the tests. */

type Point = readonly [number, number];

/** The ground sheet of the lane, from the arch to the wood in the west. */
export const LANE_FIELD = { x0: -104.1, x1: -35, z0: -33.8, z1: 18 } as const;

/** Half of the trodden way. */
export const LANE_HALF = 1.75;

/** The lane from the arch to the foot of the hill stairs: right, left, and then round to the north. `y` is its height. */
export const LANE: readonly (readonly [x: number, z: number, y: number])[] = [
  [-33.4, 0, 0], [-37, 0, 0], [-41, 0.05, 0], [-45, 0.2, 0.1], [-49, 0, 0.36], [-53, -0.75, 0.68], [-57, -2.0, 1.0], [-61, -3.3, 1.32], [-65, -4.15, 1.62], [-69, -4.3, 1.9], [-73, -3.8, 2.17],
  [-77, -3.2, 2.42], [-81, -3.2, 2.66], [-84.6, -4.5, 2.88], [-87.3, -7.3, 3.1], [-88.4, -11, 3.32], [-87.6, -15, 3.54], [-85.2, -18.6, 3.74], [-82.2, -21.8, 3.9], [-79.2, -25, 4], [-76.6, -28.4, 4], [-75.2, -31.6, 4],
];

/** Distance to the middle of the lane and its height there. */
const found = { d: 0, y: 0 };
function nearest(x: number, z: number): typeof found {
  let best = Infinity;
  for (let i = 1; i < LANE.length; i++) {
    const p = LANE[i - 1], q = LANE[i], ax = q[0] - p[0], az = q[1] - p[1];
    const t = Math.min(1, Math.max(0, ((x - p[0]) * ax + (z - p[1]) * az) / (ax * ax + az * az)));
    const dx = x - p[0] - ax * t, dz = z - p[1] - az * t, d = dx * dx + dz * dz;
    if (d < best) {
      best = d;
      found.y = p[2] + (q[2] - p[2]) * t;
    }
  }
  found.d = Math.sqrt(best);
  return found;
}

/** Distance from the edge of the trodden lane, negative on it. */
export const laneWalk = (x: number, z: number) => nearest(x, z).d - LANE_HALF;

/** The lie of the land without any gardens: the heights of the lane, flowing into each other away from it. */
export function slope(x: number, z: number): number {
  let sum = 0, weight = 0;
  for (let i = 0; i < LANE.length; i++) {
    const [px, pz, y] = LANE[i], d2 = (x - px) * (x - px) + (z - pz) * (z - pz), w = 1 / ((d2 + 4) * (d2 + 4) * (d2 + 4));
    sum += y * w;
    weight += w;
  }
  const near = nearest(x, z), k = smoothstep(2.2, 7, near.d);
  return near.y + (sum / weight - near.y) * k;
}

const house = {
  jetty: 0.2, windows: 3, pattern: 'cross', timber: TIMBER.dark, frame: PAINT.cream, shutters: null, roof: 'gable', front: 'gable', trim: TIMBER.brown, door: PAINT.green, base: 'home',
  depth: 7.6, ground: 2.75, storeys: [2.5], pitch: 1.35, garlands: false, wreath: true, porch: true, snowed: true,
} as const;

export interface LaneHome {
  id: string;
  x: number;
  z: number;
  ry: number;
  /** Height of its garden, level with the lane at the gate. */
  y: number;
  chunk: string;
  spec: HouseSpec;
  /** Low wall round the front garden, from one end to the other, with the gate between the points `gate` and `gate + 1`. */
  wall: readonly Point[];
  gate: number;
}
const home = (id: string, x: number, z: number, ry: number, seed: number, wall: readonly Point[], gate: number, spec: Partial<HouseSpec> & Pick<HouseSpec, 'width' | 'plaster' | 'roofColor'>): LaneHome => ({
  id, x, z, ry, wall, gate, y: slope((wall[gate][0] + wall[gate + 1][0]) / 2, (wall[gate][1] + wall[gate + 1][1]) / 2) + 0.02, chunk: x > -70 ? (z < 0 ? 'lane-right' : 'lane-left') : z > -8.5 && x < -76 ? 'lane-far' : z < 0 && x > -76 ? 'lane-right' : 'lane-top',
  spec: { ...house, id: `lane-${id}`, seed, ...spec } as HouseSpec,
});

/**
 * Nine houses, no two alike. The first four frame the look from the arch: the cat's cottage on the left with the house of the
 * bell behind it, the post office on the right with the holly house behind it, and the candle house where the lane turns away.
 */
export const LANE_HOMES: readonly LaneHome[] = [
  // ---- on the left, from the arch
  home('cat', -54.9, 8.1, 2.5, 311, [[-46.4, 9.4], [-46.9, 6.2], [-48.2, 3.9], [-50.0, 2.75], [-51.6, 2.35], [-54.2, 1.75], [-56.8, 0.95], [-59.0, 0.35], [-60.9, 0.7], [-61.9, 2.2], [-61.7, 4.1]], 3, {
    width: 10.4, front: 'eaves', pitch: 1.22, windows: 3, dormers: 2, gablets: true, plaster: PLASTER.cream, roofColor: ROOF.brown, timber: TIMBER.brown, pattern: 'cross', frame: PAINT.pine, door: TIMBER.warm,
    storeys: [2.45], chimneys: [{ x: 1.2, z: -4.2, h: 1.9, pots: 2 }], openSides: [-1, 1], trim: TIMBER.brown,
  }),
  home('bell', -68.4, 3.4, 2.42, 319, [[-63.6, 5.6], [-63.3, 3.0], [-64.0, 0.4], [-65.2, -0.95], [-66.8, -1.55], [-68.4, -1.7], [-70.6, -1.6], [-72.4, -0.9]], 4, {
    width: 7.8, pitch: 1.5, storeys: [2.6], jetty: 0.28, windows: 3, dormers: 2, plaster: PLASTER.sand, roofColor: ROOF.slate, timber: TIMBER.dark, pattern: 'man', shutters: PAINT.pine, flowers: true, door: PAINT.pine,
    chimneys: [{ x: 1.9, z: -4.4, h: 1.8, pots: 2 }], openSides: [-1, 1],
  }),
  home('baker', -80.6, 4.0, 2.92, 323, [[-76.4, 4.6], [-75.7, 1.6], [-76.8, 0.0], [-79.4, -0.55], [-81.1, -0.5], [-83.6, -0.85], [-85.6, -0.2], [-86.0, 2.2]], 3, {
    width: 8.6, front: 'eaves', pitch: 1.3, windows: 3, dormers: 1, plaster: PLASTER.rose, roofColor: ROOF.red, timber: null, shutters: PAINT.cream, arched: true, door: PAINT.teal, trim: PAINT.cream,
    chimneys: [{ x: -2.8, z: -4, h: 1.7 }], openSides: [-1, 1],
  }),
  // ---- where the lane turns away
  home('candle', -97.2, -4.6, 1.5, 329, [[-93.6, 1.6], [-91.0, 0.4], [-90.2, -2.6], [-90.5, -5.4], [-91.0, -7.0], [-91.2, -8.8], [-92.6, -10.6]], 3, {
    width: 7.6, pitch: 1.42, storeys: [2.5], windows: 3, plaster: PLASTER.honey, roofColor: ROOF.plum, timber: TIMBER.dark, pattern: 'lattice', scallops: true, door: PAINT.blue, trim: PAINT.cream,
    chimneys: [{ x: -1.9, z: -4, h: 1.7, pots: 2 }], openSides: [-1, 1],
  }),
  home('painter', -98.6, -17.4, 1.42, 337, [[-94.0, -12.4], [-91.4, -13.0], [-90.9, -15.2], [-90.7, -16.8], [-89.6, -20.2], [-91.6, -22.6], [-94.2, -22.8]], 2, {
    width: 9.0, front: 'eaves', roof: 'mansard', pitch: 1.02, windows: 3, dormers: 2, plaster: PLASTER.sage, roofColor: ROOF.moss, timber: null, shutters: PAINT.wine, door: PAINT.mustard, trim: PAINT.cream,
    chimneys: [{ x: 2.8, z: -4, h: 1.6 }], openSides: [1],
  }),
  home('sexton', -88.4, -28.2, 0.72, 341, [[-92.4, -25.0], [-90.4, -22.8], [-87.6, -21.9], [-85.9, -22.6], [-83.2, -25.2], [-82.4, -28.8]], 3, {
    width: 7.4, pitch: 1.58, storeys: [2.45], windows: 2, roof: 'halfHip', plaster: PLASTER.slate, roofColor: ROOF.brown, timber: TIMBER.ink, pattern: 'diagonal', door: PAINT.red,
    chimneys: [{ x: 1.8, z: -3.8, h: 1.7 }], openSides: [1],
  }),
  // ---- on the right, from the arch
  home('post', -58.8, -10.8, 0.62, 314, [[-45.6, -8.8], [-46.3, -5.8], [-48.6, -4.35], [-51.0, -3.75], [-52.6, -3.75], [-55.2, -4.6], [-58.4, -5.75], [-61.4, -6.6], [-63.0, -8.0]], 3, {
    width: 10.0, front: 'eaves', pitch: 1.35, windows: 3, dormers: 1, plaster: PLASTER.honey, roofColor: ROOF.slate, timber: TIMBER.dark, pattern: 'grid', frame: PAINT.pine, shutters: PAINT.red, door: PAINT.red, stone: true, flowers: true,
    storeys: [2.55], chimneys: [{ x: -1.4, z: -4.2, h: 2.0, pots: 2 }], openSides: [1, -1],
  }),
  home('holly', -74.6, -9.0, 0.6, 331, [[-69.4, -11.6], [-68.6, -9.2], [-69.2, -7.3], [-71.2, -6.85], [-72.8, -6.6], [-75.6, -5.9], [-78.0, -5.8], [-79.2, -7.0]], 3, {
    width: 8.0, pitch: 1.55, storeys: [2.55], jetty: 0.32, windows: 3, plaster: PLASTER.cream, roofColor: ROOF.brown, timber: TIMBER.ink, pattern: 'diagonal', garlands: true, door: PAINT.wine, trim: PAINT.cream,
    chimneys: [{ x: -2.0, z: -4.4, h: 1.7 }], openSides: [-1, 1],
  }),
  home('fiddler', -72.6, -22.4, -1.0, 347, [[-77.8, -15.6], [-80.4, -17.0], [-80.6, -18.8], [-79.6, -20.4], [-78.4, -21.8], [-76.0, -24.6], [-74.0, -27.2], [-71.6, -27.8]], 3, {
    width: 8.2, front: 'eaves', pitch: 1.4, windows: 3, dormers: 2, storeys: [2.4], plaster: PLASTER.ochre, roofColor: ROOF.plum, timber: TIMBER.warm, pattern: 'man', door: PAINT.green, shutters: null,
    chimneys: [{ x: 2.4, z: -4, h: 1.7 }], openSides: [-1, 1],
  }),
];

const corner = ({ x, z, ry }: LaneHome, across: number, along: number): Point => [x + across * Math.cos(ry) + along * Math.sin(ry), z - across * Math.sin(ry) + along * Math.cos(ry)];

/** Outline of the ground of each home: its wall, and the back corners of the house. */
const plots = LANE_HOMES.map((lot) => {
  const half = lot.spec.width / 2 + 0.5, back = -lot.spec.depth - 0.5, first = lot.wall[0], last = lot.wall[lot.wall.length - 1];
  // The wall runs either way round, so take the back corner that is closer to its end.
  const [p, q] = [corner(lot, -half, back), corner(lot, half, back)], swap = Math.hypot(p[0] - last[0], p[1] - last[1]) > Math.hypot(q[0] - last[0], q[1] - last[1]);
  const outline: Point[] = [...lot.wall, ...(swap ? [q, p] : [p, q])];
  const xs = outline.map(([x]) => x), zs = outline.map(([, z]) => z);
  return { outline, y: lot.y, x0: Math.min(...xs) - 1, x1: Math.max(...xs) + 1, z0: Math.min(...zs) - 1, z1: Math.max(...zs) + 1, first };
});

/** Distance from the outline of a plot, positive inside. */
function within(outline: readonly Point[], x: number, z: number): number {
  let inside = false, best = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, zi] = outline[i], [xj, zj] = outline[j], ax = xj - xi, az = zj - zi;
    if (zi > z !== zj > z && x < (ax * (z - zi)) / az + xi) inside = !inside;
    const t = Math.min(1, Math.max(0, ((x - xi) * ax + (z - zi) * az) / (ax * ax + az * az))), dx = x - xi - ax * t, dz = z - zi - az * t;
    best = Math.min(best, dx * dx + dz * dz);
  }
  return inside ? Math.sqrt(best) : -Math.sqrt(best);
}

/** 1 on the level ground of a home, 0 outside; the step between them hides below the garden wall. */
export function gardenAt(x: number, z: number): { share: number; y: number; depth: number } {
  let share = 0, y = 0, depth = -9;
  for (const plot of plots) {
    if (x < plot.x0 || x > plot.x1 || z < plot.z0 || z > plot.z1) continue;
    const d = within(plot.outline, x, z), k = smoothstep(-0.2, 0.2, d);
    if (d > depth) depth = d;
    if (k > share) { share = k; y = plot.y; }
  }
  return { share, y, depth };
}

/** Height of the bare ground, without the snow on it. Zero everywhere east of the arch. */
export function laneRise(x: number, z: number): number {
  if (x > -40.5) return 0;
  const base = slope(x, z), garden = x > LANE_FIELD.x0 && z > LANE_FIELD.z0 && z < LANE_FIELD.z1 ? gardenAt(x, z) : null;
  const height = garden && garden.share ? base + (garden.y - base) * garden.share : base;
  return height * smoothstep(-40.5, -44, x);
}

export const inLane = (x: number, z: number) => x < -33.6 && x > LANE_FIELD.x0 && z > LANE_FIELD.z0 && z < LANE_FIELD.z1 && x * x + z * z >= 34 * 34;

/** Middle of the gate of a home, and the way from there to its door step. */
export function gateOf(lot: LaneHome): { x: number; z: number; ry: number; width: number } {
  const [ax, az] = lot.wall[lot.gate], [bx, bz] = lot.wall[lot.gate + 1];
  return { x: (ax + bx) / 2, z: (az + bz) / 2, ry: Math.atan2(-(bz - az), bx - ax), width: Math.hypot(bx - ax, bz - az) };
}

/** Middle of the door of a home, and how far across its front that is. */
export const doorX = ({ spec }: LaneHome) => (spec.seed % 2 ? 1 : -1) * spec.width * 0.24;
/** Place in front of the door of a home, `out` metres from the wall. */
export const doorOf = (lot: LaneHome, out: number): Point => corner(lot, doorX(lot), out);
/** World place of a point in the frame of a home. */
export const homePoint = corner;

/** The clearing between the post office and the holly house, where the lost sledge lies. */
export const YARD: readonly Point[] = [[-65.6, -5.6], [-66.2, -7.6], [-67.0, -9.6], [-68.4, -11.8], [-70.2, -14.0]];

/** Sheltered corner of the lane where the music box hums, under the bare tree by the bend. */
export const HUM = { x: -84.6, z: -9.2 } as const;
