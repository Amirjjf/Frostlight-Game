import { clamp, fbm2, lerp, noise2, smoothstep } from './kit/math';
import { lakeSnow, WEST_PATH } from './lakePlan';
import { laneRise } from './lanePlan';

/** The lie of Observatory Hill: its terrace, the stairs from the lane, the path from the lake. Pure data and functions, shared by the ground, the buildings and the tests. */

type Point = readonly [number, number];
type Node = readonly [x: number, z: number, y: number];

/** The round terrace on the top. */
export const TERRACE = { x: -70, z: -97, y: 14, radius: 14 } as const;
/** Four by four patches of 36 cells draw its snow, from this corner. */
export const TOP_GRID = { x: TERRACE.x - 14.2, z: TERRACE.z + 14.2, size: 7.1, cell: 7.1 / 36 } as const;
/** The observatory stands behind its middle, so that the front is free for the view. `door` and `slit` are headings. */
export const OBSERVATORY = { x: -73.4, z: -101.6, radius: 5.2, door: -0.72, slit: -0.5 } as const;

/** From the gate of Lantern Lane to the terrace. `flight` says that steps lead on to the next point. */
export const STAIRS: readonly (readonly [x: number, z: number, y: number, flight?: true])[] = [
  [-75.2, -29.6, 4], [-76.9, -34.2, 4], [-78.6, -37.6, 4, true], [-80.9, -41.6, 6], [-86, -49.6, 6.7, true], [-88.3, -53.2, 8.5], [-93.2, -62, 9.2, true], [-94.7, -66.2, 11],
  [-96.6, -76, 11.6], [-95.6, -82.5, 12], [-91.6, -88.2, 12.2], [-87.3, -90.7, 12.2, true], [-83.2, -92.2, 14], [-78.5, -93.6, 14],
];

/** From the west shore of the lake once round the back of the hill to the last landing of the stairs. */
export const LAKE_WAY: readonly Node[] = [
  [...WEST_PATH[0], 0.03], [...WEST_PATH[1], 0.05], [...WEST_PATH[2], 0.4], [-48, -111, 1.9], [-57, -118.5, 3.7], [-68, -122, 5.5], [-79.5, -120.5, 7.3], [-89.5, -114, 9], [-95.5, -104.5, 10.6], [-96.5, -95.5, 11.7], [-91.6, -88.2, 12.2],
];

/** Half of the steps, and of the trodden snow. */
export const HALF = 1.6;

/** Where the hill has its own ground. In the south it takes over from the lane, in the east from the lake. */
export const HILL_FIELD = { x0: -142, x1: -42, z0: -150, z1: -33.8 } as const;
export const onHill = (x: number, z: number) => x < -34 && x > HILL_FIELD.x0 && z < HILL_FIELD.z1 && z > HILL_FIELD.z0;

/** Headings from the middle of the terrace. */
const RAD = Math.PI / 180;
export const rim = (degrees: number, radius: number): Point => [TERRACE.x + Math.sin(degrees * RAD) * radius, TERRACE.z + Math.cos(degrees * RAD) * radius];

/** The four beacons, two on either side of the look over the city. */
export const BEACONS: readonly Point[] = [rim(322, 11.6), rim(80, 11.7), rim(150, 11.7), rim(256, 12.1)];
/** Lee of a wall or of a rock, between one beacon and the next. */
export const SHELTERS: readonly (readonly [x: number, z: number, r: number])[] = [[-66.6, -98.6, 1.5], [...rim(116, 11.2), 1.5], [...rim(196, 12.3), 1.5], [...rim(283, 9.6), 1.5]];
export const LOOKOUT = rim(36, 11.2);
/** The brazier where Pip takes the flame, before the lowest step on the right. */
export const FLAME: Point = [-75.7, -36.5];

const ways: readonly (readonly Node[])[] = [STAIRS.map(([x, z, y]) => [x, z, y] as const), LAKE_WAY];
const nodes = ways.flat();

/** The nearest place on the ways: how far, how high, which way, and whether there are steps. */
export interface Near { d: number; y: number; way: number; at: number; t: number; steps: boolean }
const found: Near = { d: 0, y: 0, way: 0, at: 0, t: 0, steps: false };
export function nearWay(x: number, z: number): Near {
  let best = Infinity;
  for (let w = 0; w < ways.length; w++) {
    const line = ways[w];
    for (let i = 1; i < line.length; i++) {
      const p = line[i - 1], q = line[i], ax = q[0] - p[0], az = q[1] - p[1];
      const t = clamp(((x - p[0]) * ax + (z - p[1]) * az) / (ax * ax + az * az), 0, 1);
      const dx = x - p[0] - ax * t, dz = z - p[1] - az * t, d = dx * dx + dz * dz;
      if (d >= best) continue;
      best = d;
      found.y = p[2] + (q[2] - p[2]) * t;
      found.way = w;
      found.at = i - 1;
      found.t = t;
      found.steps = w === 0 && !!STAIRS[i - 1][3];
    }
  }
  found.d = Math.sqrt(best);
  return found;
}

/** What the ground was before there was a hill: the fields behind the lane, and the shore. */
function before(x: number, z: number): number {
  const lane = laneRise(x, z) * smoothstep(-58, -42, z) + 0.05 + 0.25 * fbm2(x * 0.08, z * 0.08, 69);
  return z > -44 ? lane : lerp(lakeSnow(x, z), lane, smoothstep(-50, -44, z));
}

/** Bare height of the hill beside the ways: a broad cone that comes to meet them. */
function shape(x: number, z: number, near: Near): number {
  const r = Math.hypot(x - TERRACE.x, z - TERRACE.z), out = smoothstep(14, 47, r);
  // Falls quickly at first where the city lies, so that the terrace looks out over its own slope.
  const front = smoothstep(-0.2, 0.9, ((x - TERRACE.x) * 0.72 + (z - TERRACE.z) * 0.69) / (r || 1));
  let h = lerp(11.9, 2.3, lerp(out, smoothstep(13, 38, r), front)) + (fbm2(x * 0.09, z * 0.09, 411) - 0.45) * 2.4 * smoothstep(17, 26, r);
  let sum = 0, weight = 0;
  for (let i = 0; i < nodes.length; i++) {
    const [px, pz, y] = nodes[i], d2 = (x - px) ** 2 + (z - pz) ** 2, w = 1 / ((d2 + 4) * (d2 + 4));
    sum += y * w;
    weight += w;
  }
  const y = lerp(near.y, sum / weight, smoothstep(2, 7, near.d));
  // Beside the last flight the ground stays low, so that the wall of the terrace stands free.
  h = lerp(h, y, smoothstep(12 - 8.2 * smoothstep(12.2, 12.8, near.y), 2.4, near.d));
  return h;
}

/** Height that carries Pip: the ways as ramps, the terrace, and the slopes between them. `outside` is the slope alone, as it runs on below the terrace. */
export function hillRise(x: number, z: number, outside = false): number {
  const r = Math.hypot(x - TERRACE.x, z - TERRACE.z);
  if (!outside && r < TERRACE.radius + 0.2) return TERRACE.y;
  const near = nearWay(x, z), old = before(x, z);
  const k = Math.min(smoothstep(-40.5, -50, x), smoothstep(-33.6, -39, z)), on = smoothstep(2.6, 1.7, near.d);
  return lerp(old + Math.max(0, shape(x, z, near) - old) * k, near.y, on * (near.way ? smoothstep(-41, -44, x) : smoothstep(-33.4, -34.2, z)));
}

/** Radius of the swept walk round the terrace. Behind the observatory it keeps to the wall, and it passes every beacon on the inside. */
const BEHIND = Math.atan2(OBSERVATORY.x - TERRACE.x, OBSERVATORY.z - TERRACE.z);
const stands = BEACONS.map(([x, z]) => [Math.atan2(x - TERRACE.x, z - TERRACE.z), Math.hypot(x - TERRACE.x, z - TERRACE.z) - 1.9] as const);
export function ringRadius(a: number): number {
  let r = 9.3 + 3.1 * smoothstep(0.1, 0.8, Math.cos(a - BEHIND));
  for (const [at, inside] of stands) r -= Math.max(0, r - inside) * smoothstep(0.956, 0.99, Math.cos(a - at));
  return r;
}

/** 1 where the terrace is swept to its stones, 0 in the untouched snow. */
export function swept(x: number, z: number): number {
  const dx = x - TERRACE.x, dz = z - TERRACE.z, a = Math.atan2(dx, dz), r = Math.hypot(dx, dz);
  const ring = Math.abs(r - ringRadius(a)) - 0.95;
  const ox = x - OBSERVATORY.x, oz = z - OBSERVATORY.z, s = Math.sin(OBSERVATORY.door), c = Math.cos(OBSERVATORY.door), along = ox * s + oz * c, across = ox * c - oz * s;
  const door = along > 5 ? Math.max(Math.abs(across) - 1.3, along - 12.5) : 9;
  const look = Math.hypot(x - LOOKOUT[0], z - LOOKOUT[1]) - 2.1, gate = nearWay(x, z), way = gate.way ? 9 : gate.d - 1.35;
  return smoothstep(0.55, -0.45, Math.min(ring, door, look, way) + (fbm2(x * 0.8, z * 0.8, 421) - 0.46) * 1.5);
}

/** Thickness of the snow on the flags at a place on the terrace; below zero they lie bare. */
export function terraceSnow(x: number, z: number): number {
  const k = swept(x, z), r = Math.hypot(x - TERRACE.x, z - TERRACE.z), house = Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) - OBSERVATORY.radius;
  const deep = 0.12 + 0.2 * fbm2(x * 0.42, z * 0.42, 422) + 0.24 * smoothstep(12, 13.6, r) + 0.24 * smoothstep(2, 0.3, house);
  const worn = (fbm2(x * 0.9, z * 0.9, 423) - 0.5) * 0.17 + (noise2(x * 3.1, z * 3.1, 424) - 0.5) * 0.035;
  return lerp(deep, worn, k);
}

/** Snow as it is drawn. On flights and swept places it lies below the stones. */
export function hillSnow(x: number, z: number, outside = false): number {
  const r = Math.hypot(x - TERRACE.x, z - TERRACE.z);
  if (!outside && r < TERRACE.radius - 0.1) return TERRACE.y + terraceSnow(x, z);
  const near = nearWay(x, z), { d, way, steps, t } = near, base = hillRise(x, z, outside);
  const fresh = 0.1 + 0.26 * fbm2(x * 0.3, z * 0.3, 431) + 0.05 * noise2(x * 1.3, z * 1.3, 432);
  // Shovelled banks along both sides, and the hollow that many feet have trodden between them.
  const edge = d + (noise2(x * 0.7, z * 0.7, 433) - 0.5) * 0.5, bank = smoothstep(1.55, 2.5, edge) * smoothstep(4.6, 2.9, edge) * (0.45 + 0.6 * noise2(x * 0.55, z * 0.55, 434));
  const trodden = 0.03 + (fbm2(x * 1.2, z * 1.2, 435) - 0.48) * 0.11 - 0.04 * smoothstep(1.1, 0.2, d);
  // Flights have walls instead of banks.
  const walled = steps ? smoothstep(0, 0.12, t) * smoothstep(1, 0.88, t) : 0;
  const own = (way ? smoothstep(-40, -45, x) : smoothstep(-34, -36, z)) * (1 - walled);
  let snow = base + lerp(trodden, fresh + bank * own, smoothstep(1.2, 2.2, edge)) * (way ? smoothstep(-41, -44, x) : 1);
  if (steps) snow -= 0.34 * smoothstep(1.75, 1.45, d) * smoothstep(0, 0.06, t) * smoothstep(1, 0.94, t);
  return snow;
}

export function hillFloor(x: number, z: number): number {
  const r = Math.hypot(x - TERRACE.x, z - TERRACE.z);
  if (r < TERRACE.radius) return TERRACE.y + Math.max(0.01, terraceSnow(x, z));
  const near = nearWay(x, z);
  return near.steps && near.d < HALF ? near.y : hillSnow(x, z);
}

export function hillKind(x: number, z: number): 'snow' | 'cobble' {
  if (Math.hypot(x - TERRACE.x, z - TERRACE.z) < TERRACE.radius) return terraceSnow(x, z) < 0.015 ? 'cobble' : 'snow';
  const near = nearWay(x, z);
  return near.steps && near.d < HALF ? 'cobble' : 'snow';
}
