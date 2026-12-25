import { clamp } from './math';

/**
 * Lights wake up one by one while a district is restored, in an order that the renderer takes from the place of each
 * light: every square metre has its own turn. A lantern and the light it throws may lie in different square metres.
 * The functions here find a place for the light that does not wake before its lantern.
 */

/** Turn of a square metre, 0..1. The same small hash as `lampSeed` in the renderer; a test keeps the two equal. */
export function turnOf(x: number, z: number): number {
  const key = Math.floor(x + 0.5) * 73 + Math.floor(z + 0.5) * 151 + 47;
  const n = key - 251 * Math.floor(key / 251);
  return ((n * (n + 59) + 17) % 251) / 251;
}

/** Restoration at which a lamp in this place begins to glow. Zero for those that never went out. */
export const wakesAt = (x: number, z: number) => Math.max(0, turnOf(x, z) - 0.35);

/** The same for a shop display, whose panes share one turn along a facade with this outward normal. */
export function displayWakesAt(x: number, z: number, nx: number, nz: number): number {
  const k = Math.floor((x * nx + z * nz) * 4 + 0.5) * 0.381;
  return (Math.max(0, k - Math.floor(k) - 0.28) * 0.65) / 0.72;
}

/**
 * Place for a light near `target` that wakes together with its fixture or as soon as possible after it. Stays on the
 * target's side of the fixture, so that the light never ends up inside the wall.
 */
export function lightPlace(target: readonly [number, number], fixture: readonly [number, number], start: number, reach = 1): [number, number] {
  const ax = target[0] - fixture[0], az = target[1] - fixture[1], ahead = ax * ax + az * az;
  let best: [number, number] = [fixture[0], fixture[1]], cost = Infinity;
  const n = Math.round(reach / 0.2);
  for (let i = -n; i <= n; i++) {
    for (let j = -n; j <= n; j++) {
      const x = target[0] + i * 0.2, z = target[1] + j * 0.2, away = Math.hypot(i, j) * 0.2;
      if (away > reach || (x - fixture[0]) * ax + (z - fixture[1]) * az < ahead * 0.45) continue;
      const late = wakesAt(x, z) - start;
      if (late < 0) continue;
      const c = away * 0.35 + clamp(late, 0, 1) * 4;
      if (c < cost) {
        cost = c;
        best = [x, z];
      }
    }
  }
  return best;
}
