import type { Vec3 } from '../contracts';
import { fbm2, noise2, smoothstep } from './kit/math';
import { curve } from './kit/shapes';
import { along } from './marketPlan';

export const LAKE = { x: 10, z: -95, radius: 34 };
/** The face of the cocoa hatch, looking out along the pier. */
export const HUT = { x: -23.1, z: -90.3, ry: 1.92 };
export const DECK = 0.16;
/**
 * The way from the market: a point, and the room from there to the foot of the snowbank on the left and on the right of whoever
 * walks to the lake. It is never less than five and a half metres wide, has a clearing at every bend, and opens like a fan to the ice.
 */
const EAST_WAY = [
  // Under the sign, still on the ground of the market.
  [85.2, -17.6, 2.35, 2.35],
  [85, -22, 2.9, 2.9], [83.4, -25, 2.9, 3], [79.8, -28.1, 3, 3.2], [74.6, -31.3, 3.4, 3], [70.6, -35.4, 4.8, 3],
  [68.9, -42, 3.2, 3.1], [69.6, -50, 3, 3.6], [70.2, -56, 3, 3.6], [69.2, -62, 3, 5], [66, -68.2, 3, 4], [62.8, -74, 3.2, 3.2],
  // Round the last firs, so that the boathouse and the town come into view together, straight ahead.
  [59.6, -79.8, 4.2, 4.4], [55.6, -84.8, 6.4, 5], [50.6, -88.8, 9, 7], [45.6, -92, 11, 10], [41, -94.6, 12, 12],
] as const;
export const EAST_PATH = EAST_WAY.slice(1).map(([x, z]) => [x, z] as const);

/** The same way without corners: place, room on both sides, and how far it is from the edge of the market. */
const LINE = curve(EAST_WAY.map(([x, z]): Vec3 => [x, 0, z]), 4).map(([x, , z], i) => {
  const k = Math.min(EAST_WAY.length - 2, i >> 2), t = i / 4 - k, a = EAST_WAY[k], b = EAST_WAY[k + 1];
  return { x, z, left: a[2] + (b[2] - a[2]) * t, right: a[3] + (b[3] - a[3]) * t, s: 0 };
});
for (let i = 1; i < LINE.length; i++) LINE[i].s = LINE[i - 1].s + Math.hypot(LINE[i].x - LINE[i - 1].x, LINE[i].z - LINE[i - 1].z);
/** From the sign to the edge of the market, where the count begins. */
export const EAST_START = -LINE[4].s;
for (const p of LINE) p.s += EAST_START;
export const EAST_LENGTH = LINE[LINE.length - 1].s;

const near = { d: 99, out: 99, s: 0 };
let lastX = NaN, lastZ = NaN;
/** Distance to the middle of the way, distance beyond the foot of its bank (below zero on the way itself), and the place along it. Read it at once. */
export function eastWay(x: number, z: number): Readonly<typeof near> {
  // The height and the kind of the ground ask for the same place several times.
  if (x === lastX && z === lastZ) return near;
  lastX = x;
  lastZ = z;
  near.d = near.out = 99;
  near.s = 0;
  if (x <= 38) return near;
  let best = Infinity;
  for (let i = 1; i < LINE.length; i++) {
    const p = LINE[i - 1], q = LINE[i], ux = q.x - p.x, uz = q.z - p.z, vx = x - p.x, vz = z - p.z;
    const t = Math.min(1, Math.max(0, (vx * ux + vz * uz) / (ux * ux + uz * uz))), dx = vx - ux * t, dz = vz - uz * t, d = dx * dx + dz * dz;
    if (d >= best) continue;
    best = d;
    const room = ux * vz - uz * vx < 0 ? p.left + (q.left - p.left) * t : p.right + (q.right - p.right) * t;
    near.d = Math.sqrt(d);
    near.out = near.d - room;
    near.s = p.s + (q.s - p.s) * t;
  }
  return near;
}

/** The middle of the way, `s` metres from the market, and where it leads. */
export function middleEast(s: number): { x: number; z: number; dx: number; dz: number; left: number; right: number } {
  let i = 1;
  while (i < LINE.length - 1 && LINE[i].s < s) i++;
  const p = LINE[i - 1], q = LINE[i], l = q.s - p.s, t = (s - p.s) / l, dx = (q.x - p.x) / l, dz = (q.z - p.z) / l;
  return { x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t, dx, dz, left: p.left + (q.left - p.left) * t, right: p.right + (q.right - p.right) * t };
}

/** A place beside the way, `s` metres from the market and `out` metres beyond the foot of the bank on its left (-1) or right (1). */
export function besideEast(s: number, side: -1 | 1, out: number): { x: number; z: number; dx: number; dz: number } {
  const { x, z, dx, dz, left, right } = middleEast(s), off = side * ((side < 0 ? left : right) + out);
  return { x: x - dz * off, z: z + dx * off, dx, dz };
}

/** How far feet have worn the snow off the old setts, 0..1: all of it behind the market, then less and less towards the lake. */
export function worn(x: number, z: number): number {
  const { d, s } = eastWay(x, z);
  if (d > 1.9 || s > 74) return 0;
  const patchy = fbm2(x * 0.42, z * 0.42, 249) - 0.2 - 0.36 * smoothstep(3, 74, s);
  return smoothstep(0, 0.14, patchy + 0.3 * smoothstep(9, 2, s)) * smoothstep(1.75, 1.25, d + (noise2(x * 1.9, z * 1.9, 250) - 0.5) * 0.7);
}

/** From the west shore towards the back of Observatory Hill, which goes on with it. */
export const WEST_PATH = [[-26.5, -94.6], [-34, -98], [-42, -103]] as const;

export const shore = (degrees: number, radius: number) => {
  const a = degrees * Math.PI / 180;
  return [LAKE.x + Math.sin(a) * radius, LAKE.z + Math.cos(a) * radius] as const;
};

const c = Math.cos(HUT.ry), s = Math.sin(HUT.ry);
export const pier = (x: number, z: number) => [HUT.x + c * x + s * z, HUT.z - s * x + c * z] as const;
function onPier(x: number, z: number) {
  const dx = x - HUT.x, dz = z - HUT.z;
  const u = Math.abs(dx * c - dz * s), v = dx * s + dz * c;
  return (u < 5 && v >= -0.8 && v <= 3.2) || (u < 1.65 && v >= 3.2 && v <= 11);
}

export function lakeKind(x: number, z: number) {
  if (onPier(x, z)) return 'wood';
  if (Math.hypot(x - LAKE.x, z - LAKE.z) <= LAKE.radius) return 'ice';
  return worn(x, z) > 0.5 ? 'cobble' : 'snow';
}

export function lakeSnow(x: number, z: number) {
  const r = Math.hypot(x - LAKE.x, z - LAKE.z);
  const bank = r - LAKE.radius;
  if (bank < -0.75) return -0.24;
  const east = x > 38, way = eastWay(x, z).d, out = near.out, path = east ? way : x < -20 ? along(WEST_PATH, x, z) : 99;
  const woods = Math.min(r - 40, east ? 99 : path - 3.6);
  const wave = fbm2(x * 0.28, z * 0.28, 248);
  const edge = bank + (wave - 0.5) * 1.05;
  const clearing = smoothstep(4, 9, Math.hypot(x - HUT.x, z - HUT.z));
  // The way from the market is trodden from bank to bank, with a little loose snow at the foot of them.
  const track = east ? smoothstep(-1.3, 0.1, out + (wave - 0.5) * 1.6) : smoothstep(1, 2.3, path + wave * 0.65);
  const swell = 0.74 + fbm2(x * 0.11, z * 0.11, 142) * 2.3;
  let hummock = smoothstep(-1, 3.8, woods) * swell;
  if (east) hummock = Math.min(hummock, smoothstep(-0.15, 1.5, out) * (0.45 + 0.75 * fbm2(x * 0.5, z * 0.5, 251)) + smoothstep(0.8, 5, out) * (swell - 0.5));
  let snow = 0.026 + 0.03 * noise2(x * 1.7, z * 1.7, 152) + clearing * (
    track * (0.03 + wave * 0.23 + (east ? 0 : 0.17 * smoothstep(2.8, 1.7, path)))
    + 0.02 * Math.sin(path * 8) * smoothstep(1.7, 0.9, path) + hummock);
  // Between bare setts the snow lies just below their crowns.
  if (path < 1.9) { const bare = worn(x, z); snow += (-0.022 - snow) * bare; }
  return -0.16 + (snow + 0.16) * smoothstep(-0.45, 0.78, edge);
}

export function lakeFloor(x: number, z: number) {
  const kind = lakeKind(x, z);
  return kind === 'wood' ? DECK : kind === 'ice' ? 0 : Math.max(0, lakeSnow(x, z));
}
