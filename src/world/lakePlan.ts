import { fbm2, noise2, smoothstep } from './kit/math';
import { along } from './marketPlan';

export const LAKE = { x: 10, z: -95, radius: 34 };
/** The face of the cocoa hatch, looking out along the pier. */
export const HUT = { x: -23.1, z: -90.3, ry: 1.92 };
export const DECK = 0.16;
export const EAST_PATH = [
  [85, -22], [83.7, -24.7], [79.8, -27.6], [73.5, -31], [70.2, -35],
  [68.7, -42], [70, -54.8], [68.8, -61.4], [65.3, -68], [59, -74.4],
  // Curl round the last stand of firs to frame the town and the landing together.
  [55.6, -80], [54.5, -88], [55, -96], [53.3, -101], [50, -101.4], [45, -97.5], [41, -96],
] as const;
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
  return Math.hypot(x - LAKE.x, z - LAKE.z) <= LAKE.radius ? 'ice' : 'snow';
}

export function lakeSnow(x: number, z: number) {
  const r = Math.hypot(x - LAKE.x, z - LAKE.z);
  const bank = r - LAKE.radius;
  if (bank < -0.75) return -0.24;
  const path = x > 38 ? along(EAST_PATH, x, z) : x < -20 ? along(WEST_PATH, x, z) : 99;
  const woods = Math.min(r - 40, path - 3.6);
  const wave = fbm2(x * 0.28, z * 0.28, 248);
  const edge = bank + (wave - 0.5) * 1.05;
  const clearing = smoothstep(4, 9, Math.hypot(x - HUT.x, z - HUT.z));
  const track = smoothstep(1, 2.3, path + wave * 0.65);
  const hummock = smoothstep(-1, 3.8, woods) * (0.74 + fbm2(x * 0.11, z * 0.11, 142) * 2.3);
  const snow = 0.026 + 0.03 * noise2(x * 1.7, z * 1.7, 152) + clearing * (
    track * (0.03 + wave * 0.23 + 0.17 * smoothstep(2.8, 1.7, path))
    + 0.02 * Math.sin(path * 8) * smoothstep(1.7, 0.9, path) + hummock);
  return -0.16 + (snow + 0.16) * smoothstep(-0.45, 0.78, edge);
}

export function lakeFloor(x: number, z: number) {
  const kind = lakeKind(x, z);
  return kind === 'wood' ? DECK : kind === 'ice' ? 0 : Math.max(0, lakeSnow(x, z));
}
