import type { Vec3 } from '../../contracts';
import { arc, tube } from '../kit/shapes';
import type { Wash } from '../kit/wash';
import { BULB, FESTIVE, IRON, MOODS, type BulbColor } from '../palette';
import type { Site } from '../site';
import type { HouseAnchors, HouseSpec } from './house';
import type { RoofShape } from './roof';

/** Christmas lights that the people of a house have hung along its roof, its floors and its windows. */

const hex = (color: BulbColor) => (color in FESTIVE ? FESTIVE[color as keyof typeof FESTIVE] : BULB[color as keyof typeof BULB]);

/** The colours of a house. Neighbours have different seeds and so different moods. */
export const moodOf = (s: HouseSpec): readonly BulbColor[] => MOODS[(s.seed * 5 + (s.seed >> 3)) % MOODS.length];

/** Bulbs at even distances along a path, on a wire that dips a little between its hooks. */
export function lightString(site: Site, path: readonly Vec3[], colors: readonly BulbColor[], options: { every?: number; size?: number; wash?: Wash; glow?: number } = {}): void {
  const { b } = site;
  const { every = 0.34, size = 0.048, wash, glow = 1 } = options;
  const step = every / Math.min(1, site.detail + 0.2);
  b.use('metal', IRON);
  tube(b, path, 0.009, 3);
  let next = step * 0.5, n = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (l < 1e-4) continue;
    for (; next < l; next += step, n++) {
      const t = next / l, dip = 0.022 * Math.abs(Math.sin(n * 0.9));
      site.bulb(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - size - dip, p[2] + (q[2] - p[2]) * t, colors[n % colors.length], size);
    }
    next -= l;
    wash?.add(b.toWorld(...p), b.toWorld(...q), colors.map(hex), glow);
  }
}

/** Bulbs round a window: up one side, over the top and down the other. Origin at the middle of its sill. */
export function windowLights(site: Site, w: number, h: number, rise: number, out: number, colors: readonly BulbColor[], wash?: Wash): void {
  const a = w / 2 + 0.05, z = 0.13 + out;
  const top = rise ? arc(0, h - rise, a, 0, Math.PI, 6, rise + 0.06).map(([x, y]): Vec3 => [x, y, z]) : [[a, h + 0.05, z], [-a, h + 0.05, z]] as Vec3[];
  lightString(site, [[a, 0.12, z], ...top, [-a, 0.12, z]], colors, { every: 0.2, size: 0.032, wash, glow: 1.1 });
}

/** Everything above the ground floor except the windows. Runs in the frame of the house, after its roof is known. */
export function houseLights(site: Site, s: HouseSpec, a: HouseAnchors, shape: RoofShape, steps: readonly { x0: number; x1: number; y: number }[] | null, wash: Wash): void {
  const colors = moodOf(s), half = s.width / 2;
  // The Row is narrow and well lit from below; the facades of the square stand far off in the dark.
  const far = site.district === 'square';
  const roofline = { every: far ? 0.36 : 0.32, size: far ? 0.056 : 0.044, wash, glow: far ? 6.5 : 1.7 };

  if (steps) {
    // Up and in along the steps of the gable, just below their coping.
    for (const side of [-1, 1]) {
      const path: Vec3[] = [];
      let y = a.eaves + 0.25;
      for (const step of steps) {
        const x = side * (step.x1 - 0.09), top = a.eaves + step.y - 0.09;
        path.push([x, y, a.front + 0.07], [x, top, a.front + 0.07]);
        y = top;
      }
      path.push([0, y, a.front + 0.07]);
      lightString(site, path, colors, roofline);
    }
  } else if (s.front === 'gable') {
    // From the ridge down both barge boards. On a half hip the string runs level below the cut first.
    for (const side of [-1, 1]) {
      const path = [0.12, 0.3, 0.45, 0.6, 0.8, 1].map((t): Vec3 => {
        const [x, y, z] = shape.on(side, shape.slope * t - (t === 1 ? 0.08 : 0), shape.zFront, -0.2);
        return [x, a.eaves + y, z + 0.07];
      });
      lightString(site, path, colors, roofline);
    }
  } else {
    const mid = (a.front - s.depth) / 2, spec = shape.spec;
    // Along the eaves, and on a mansard also below the snow of the upper slope. A tower interrupts both.
    const rows = [[spec.over + 0.1, shape.at(-spec.over) - 0.16], ...(s.roof === 'mansard' ? [[-spec.half * 0.31 + 0.12, shape.at(spec.half * 0.31) - 0.02]] : [])];
    const gap = s.blank?.dormers ? s.blank.half - 0.5 : 0, end = half + 0.16;
    for (const [out, y] of rows) {
      const line = (x0: number, x1: number) => lightString(site, [x0, (x0 + x1) / 2, x1].map((x): Vec3 => [x, a.eaves + y, mid + spec.half + out]), colors, roofline);
      if (gap) {
        line(-end, -gap);
        line(gap, end);
      } else line(-end, end);
    }
  }

  // Low swags from pier to pier below the second floor of the grand houses.
  if (s.grand && s.storeys.length > 1) {
    const y = s.ground + s.storeys[0] - 0.13, n = s.windows, warm: BulbColor[] = ['gold', 'amber', colors[0], 'amber'];
    const path: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      for (let k = i ? 1 : 0; k <= 6; k++) path.push([-half + 0.1 + ((s.width - 0.2) * (i + k / 6)) / n, y - 0.17 * Math.sin((k / 6) * Math.PI), 0.3]);
    }
    const from = s.blank?.storey === 2 ? s.blank.half : 0;
    for (const part of from ? [path.filter(([x]) => x < -from), path.filter(([x]) => x > from)] : [path]) if (part.length > 1) lightString(site, part, warm, { every: 0.34, size: 0.042, wash, glow: far ? 4 : 1.8 });
  }

  if (s.turret) {
    const { side, radius, top } = s.turret, r = radius + 0.27, y = a.eaves + top - 0.06;
    const path = Array.from({ length: 13 }, (_, i): Vec3 => {
      const angle = side * 0.4 - Math.PI * 0.72 + (i / 12) * Math.PI * 1.44;
      return [side * (half - 0.25) + Math.sin(angle) * r, y, a.front - 0.25 + Math.cos(angle) * r];
    });
    lightString(site, path, colors, roofline);
  }
}
