import type { Vec3 } from '../../contracts';
import { CLOSE } from '../kit/builder';
import { arc, tube, type Point2 } from '../kit/shapes';
import type { Wash } from '../kit/wash';
import { BULB, FESTIVE, IRON, LIGHT, MOODS, sparkOf, type BulbColor, type LightMix } from '../palette';
import type { Site } from '../site';
import type { HouseAnchors, HouseSpec } from './house';
import { GABLET, type RoofShape } from './roof';

/** Christmas lights that the people of a house have hung along its roof, its floors and its windows. */

const hex = (color: BulbColor) => (color in FESTIVE ? FESTIVE[color as keyof typeof FESTIVE] : BULB[color as keyof typeof BULB]);

/** The colours of a house. Neighbours have different seeds and so different moods. */
export const moodOf = (s: HouseSpec): readonly BulbColor[] => MOODS[(s.seed * 5 + (s.seed >> 3)) % MOODS.length];

/** How much a house shows: 2 overflows with light, 1 is dressed in its colours, 0 has little more than its roofline. */
export interface LightShow {
  level: 0 | 1 | 2;
  /** Outlines of roof and windows. */
  line: LightMix;
  /** Curtains that fall from the roof and between the windows. */
  fall: LightMix;
}

/** The houses that everybody comes to see, and the quiet ones beside them that let them shine. */
const SHOWS: Record<string, LightShow> = {
  toymaker: { level: 2, line: LIGHT.classic, fall: LIGHT.white },
  'three-sisters': { level: 2, line: LIGHT.party, fall: LIGHT.party },
  gingerbread: { level: 2, line: LIGHT.ruby, fall: LIGHT.white },
  cocoa: { level: 1, line: LIGHT.gold, fall: LIGHT.gold },
  lamplighter: { level: 1, line: LIGHT.blue, fall: LIGHT.ice },
  bakery: { level: 1, line: LIGHT.white, fall: LIGHT.white },
  'corner-west': { level: 1, line: LIGHT.ruby, fall: LIGHT.ruby },
  chandler: { level: 1, line: LIGHT.green, fall: LIGHT.white },
  clockmaker: { level: 0, line: LIGHT.gold, fall: LIGHT.gold },
  narrow: { level: 1, line: LIGHT.ice, fall: LIGHT.ice },
  guild: { level: 0, line: LIGHT.rose, fall: LIGHT.rose },
  'corner-east': { level: 0, line: LIGHT.white, fall: LIGHT.white },
  gate: { level: 1, line: LIGHT.classic, fall: LIGHT.white },
  'square-music': { level: 2, line: LIGHT.gold, fall: LIGHT.white },
  'square-library': { level: 2, line: LIGHT.ice, fall: LIGHT.ice },
  'square-weavers': { level: 2, line: LIGHT.classic, fall: LIGHT.party },
  'square-tea': { level: 1, line: LIGHT.green, fall: LIGHT.white },
  'square-post': { level: 1, line: LIGHT.blue, fall: LIGHT.ice },
  'town-hall': { level: 1, line: LIGHT.white, fall: LIGHT.white },
  'square-inn': { level: 1, line: LIGHT.ruby, fall: LIGHT.white },
  'square-potter': { level: 1, line: LIGHT.classic, fall: LIGHT.white },
  'square-glass': { level: 1, line: LIGHT.party, fall: LIGHT.white },
  'square-east-arch': { level: 1, line: LIGHT.party, fall: LIGHT.white },
  'square-west-arch': { level: 1, line: LIGHT.rose, fall: LIGHT.white },
  'square-bank': { level: 0, line: LIGHT.white, fall: LIGHT.white },
  'square-chandlery': { level: 0, line: LIGHT.gold, fall: LIGHT.gold },
  'square-apothecary': { level: 0, line: LIGHT.rose, fall: LIGHT.rose },
  'market-cooper': { level: 1, line: LIGHT.party, fall: LIGHT.white },
  'market-weaver': { level: 1, line: LIGHT.classic, fall: LIGHT.white },
  'market-confectioner': { level: 2, line: LIGHT.ruby, fall: LIGHT.white },
  'market-carver': { level: 0, line: LIGHT.gold, fall: LIGHT.gold },
  'market-glover': { level: 0, line: LIGHT.white, fall: LIGHT.white },
  'market-miller': { level: 1, line: LIGHT.gold, fall: LIGHT.white },
  'market-potter': { level: 0, line: LIGHT.rose, fall: LIGHT.rose },
  'market-cobbler': { level: 1, line: LIGHT.classic, fall: LIGHT.white },
  'market-smith': { level: 2, line: LIGHT.party, fall: LIGHT.gold },
  'market-candymaker': { level: 2, line: LIGHT.white, fall: LIGHT.white },
  'market-fiddler': { level: 0, line: LIGHT.ice, fall: LIGHT.ice },
  'lane-cat': { level: 1, line: LIGHT.white, fall: LIGHT.gold },
  'lane-bell': { level: 1, line: LIGHT.gold, fall: LIGHT.white },
  'lane-post': { level: 1, line: LIGHT.classic, fall: LIGHT.white },
  'lane-holly': { level: 2, line: LIGHT.ruby, fall: LIGHT.white },
  'lane-candle': { level: 1, line: LIGHT.white, fall: LIGHT.gold },
  'lane-baker': { level: 1, line: LIGHT.rose, fall: LIGHT.white },
  'lane-painter': { level: 2, line: LIGHT.party, fall: LIGHT.white },
  'lane-sexton': { level: 0, line: LIGHT.gold, fall: LIGHT.gold },
  'lane-fiddler': { level: 1, line: LIGHT.ice, fall: LIGHT.ice },
};
export const showOf = (s: HouseSpec): LightShow => SHOWS[s.id] ?? { level: 1, line: moodOf(s).map(sparkOf), fall: LIGHT.white };

/** Bulbs at even distances along a path, on a wire that dips a little between its hooks. For strings within arm's reach. */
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

export interface SparkLine {
  every?: number;
  size?: number;
  awake?: number;
  gain?: number;
  wash?: Wash;
  glow?: number;
}

/** The same with small lights close together, for everything higher than a hat. */
export function sparkString(site: Site, path: readonly Vec3[], colors: LightMix, { every = 0.1, size = 0.026, awake = 0.5, gain, wash, glow = 1 }: SparkLine = {}): void {
  const { b } = site, step = every / Math.min(1, site.detail + 0.1);
  b.use('metal', IRON);
  b.only(CLOSE, () => tube(b, path, 0.008, 3));
  let next = step * 0.5, n = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    if (l < 1e-4) continue;
    for (; next < l; next += step, n++) {
      const t = next / l;
      site.spark(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t - 0.02 - 0.03 * ((n * 3) % 4) / 4, p[2] + (q[2] - p[2]) * t, colors[n % colors.length], size, { awake, gain });
    }
    next -= l;
    wash?.add(b.toWorld(...p), b.toWorld(...q), colors, glow);
  }
}

/** Lengths of neighbouring strands, so that the hem of a curtain is uneven like icicles. */
const HEM = [0.55, 0.9, 0.4, 1, 0.65, 0.35, 0.8, 0.5];

/** Curtain of light that falls from a path. `drop` is the length of its longest strand. */
export function curtain(site: Site, path: readonly Vec3[], drop: number, colors: LightMix, { every = 0.1, size = 0.024, awake = 0.4, gain }: SparkLine = {}): void {
  const apart = 0.17 / Math.min(1, site.detail + 0.1);
  let next = apart * 0.5, k = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], l = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (l < 1e-4) continue;
    for (; next < l; next += apart, k++) {
      const t = next / l, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, z = p[2] + (q[2] - p[2]) * t;
      const n = Math.max(2, Math.round((drop * HEM[k % HEM.length]) / every));
      // One colour for a strand reads as a line, mixed ones would dissolve it.
      for (let j = 1; j <= n; j++) site.spark(x, y - j * every, z, colors[(k + (colors.length > 6 ? j : 0)) % colors.length], size * (j === n ? 1.35 : 1), { awake, gain });
    }
    next -= l;
  }
}

const frameOf = (w: number, h: number, rise: number, z: number): Vec3[] => {
  const a = w / 2 + 0.05;
  const top = rise ? arc(0, h - rise, a, 0, Math.PI, 8, rise + 0.06).map(([x, y]): Vec3 => [x, y, z]) : [[a, h + 0.05, z], [-a, h + 0.05, z]] as Vec3[];
  return [[a, 0.12, z], ...top, [-a, 0.12, z]];
};

/** Bulbs round a window or a door: up one side, over the top and down the other. Origin at the middle of its sill. */
export function windowLights(site: Site, w: number, h: number, rise: number, out: number, colors: readonly BulbColor[], wash?: Wash): void {
  lightString(site, frameOf(w, h, rise, 0.13 + out), colors, { every: 0.2, size: 0.032, wash, glow: 1.1 });
}

/** Lights round an upper window. A show house also has a garland of light below the sill. */
export function windowGlow(site: Site, w: number, h: number, rise: number, out: number, show: LightShow, wash?: Wash): void {
  const z = 0.13 + out, far = site.district !== 'row', a = w / 2 + 0.05;
  sparkString(site, frameOf(w, h, rise, z), show.line, { every: far ? 0.095 : 0.085, size: far ? 0.029 : 0.023, wash, glow: far ? 2.6 : 1.3 });
  if (show.level < 2) return;
  for (let k = 0; k < 2; k++) sparkString(site, Array.from({ length: 7 }, (_, i): Vec3 => [-a + (a * 2 * i) / 6, 0.02 - k * 0.07 - (0.13 + k * 0.05) * Math.sin((i / 6) * Math.PI), z + 0.12]), show.fall, { every: 0.07, size: far ? 0.027 : 0.022 });
}

/** Strands from floor to floor on the wall between the windows of a show house. `taken` are the edges of what is in the way. */
export function pierLights(site: Site, width: number, y0: number, y1: number, taken: readonly Point2[], show: LightShow, wash: Wash): void {
  const { b } = site, far = site.district !== 'row', edges = [...taken].sort((p, q) => p[0] - q[0]);
  let from = -width / 2 + 0.16;
  for (const [x0, x1] of [...edges, [width / 2 - 0.16, 0]] as const) {
    const room = x0 - from, count = Math.min(4, Math.floor(room / 0.19) + 1);
    if (room > 0.02) {
      const gap = count > 1 ? Math.min(0.24, room / (count - 1)) : 0, mid = (from + x0) / 2;
      for (let k = 0; k < count; k++) {
        const x = mid + (k - (count - 1) / 2) * gap, top = y1 - 0.12, low = y0 + 0.3 + (k % 2) * 0.22;
        for (let y = top, j = 0; y > low; y -= 0.115, j++) site.spark(x + 0.012 * Math.sin(j * 2.1), y, 0.14, show.fall[(k * 3 + (show.fall.length > 6 ? j : k)) % show.fall.length], far ? 0.028 : 0.022, { awake: 0.4 });
      }
      wash.add(b.toWorld(mid, y0 + 0.4, 0.2), b.toWorld(mid, y1 - 0.2, 0.2), show.fall, far ? 2.6 : 1.1);
    }
    from = x1;
  }
}

/** Everything above the ground floor except the windows. Runs in the frame of the house, after its roof is known. */
export function houseLights(site: Site, s: HouseSpec, a: HouseAnchors, shape: RoofShape, steps: readonly { x0: number; x1: number; y: number }[] | null, wash: Wash): void {
  const show = showOf(s), half = s.width / 2, full = show.level === 2;
  // The Row is narrow and well lit from below; the facades of the square stand far off in the dark.
  const far = site.district !== 'row';
  const roofline: SparkLine = { every: [0.2, 0.11, 0.075][show.level] * (far ? 1.15 : 1), size: far ? 0.038 : 0.028, wash, glow: (far ? 6.5 : 1.7) * [0.6, 1, 1.25][show.level] };
  const hem: SparkLine = { every: far ? 0.12 : 0.1, size: far ? 0.032 : 0.024 };
  /** One edge of the roof. A show house has a second line below the first and a curtain under both. */
  const edge = (path: readonly Vec3[], drop = 1.15) => {
    sparkString(site, path, show.line, roofline);
    if (!full) {
      if (show.level === 1) curtain(site, path, drop * 0.38, show.fall, hem);
      return;
    }
    curtain(site, path, drop, show.fall, hem);
  };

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
      edge(path, 1.0);
    }
    if (full) edge([[-half, a.eaves - 0.12, a.front + 0.3], [half, a.eaves - 0.12, a.front + 0.3]], 0.6);
  } else if (s.front === 'gable') {
    // From the ridge down both barge boards. On a half hip the string runs level below the cut first.
    for (const side of [-1, 1]) {
      const path = [0.12, 0.3, 0.45, 0.6, 0.8, 1].map((t): Vec3 => {
        const [x, y, z] = shape.on(side, shape.slope * t - (t === 1 ? 0.08 : 0), shape.zFront, -0.2);
        return [x, a.eaves + y, z + 0.07];
      });
      edge(path);
    }
  } else {
    const mid = (a.front - s.depth) / 2, spec = shape.spec;
    // Along the eaves, and on a mansard also below the snow of the upper slope. A tower interrupts both.
    const rows = [[spec.over + 0.1, shape.at(-spec.over) - 0.16], ...(s.roof === 'mansard' ? [[-spec.half * 0.31 + 0.12, shape.at(spec.half * 0.31) - 0.02]] : [])];
    const gap = s.blank?.dormers ? s.blank.half - 0.5 : 0, end = half + 0.16;
    for (const [i, [out, y]] of rows.entries()) {
      const line = (x0: number, x1: number) => edge([x0, (x0 + x1) / 2, x1].map((x): Vec3 => [x, a.eaves + y, mid + spec.half + out]), i ? 0.4 : 0.95);
      if (gap) {
        line(-end, -gap);
        line(gap, end);
      } else line(-end, end);
    }
    // Along the gables of the dormers as well. They sit where `eavesRoof` puts them.
    if (s.gablets && s.dormers) {
      const w = GABLET.w / 2 + 0.16 + 0.2, foot = a.eaves + GABLET.y + GABLET.h + 0.1 - 0.13;
      for (let i = 0; i < s.dormers; i++) {
        const x = -half + (s.width * (i + 0.5)) / s.dormers, z = a.front + GABLET.out + 0.3;
        sparkString(site, [[x - w, foot, z], [x, foot + w * 1.05 + 0.06, z], [x + w, foot, z]], show.line, { ...roofline, every: 0.13, size: 0.034 });
      }
    }
  }

  // Low swags from pier to pier below the second floor of the grand houses.
  if (s.grand && s.storeys.length > 1 && show.level) {
    const y = s.ground + s.storeys[0] - 0.13, n = s.windows;
    const path: Vec3[] = [];
    for (let i = 0; i < n; i++) {
      for (let k = i ? 1 : 0; k <= 6; k++) path.push([-half + 0.1 + ((s.width - 0.2) * (i + k / 6)) / n, y - 0.17 * Math.sin((k / 6) * Math.PI), 0.3]);
    }
    const from = s.blank?.storey === 2 ? s.blank.half : 0;
    for (const part of from ? [path.filter(([x]) => x < -from), path.filter(([x]) => x > from)] : [path]) if (part.length > 1) sparkString(site, part, full ? show.line : LIGHT.white, { every: 0.12, size: far ? 0.031 : 0.026, wash, glow: far ? 4 : 1.8 });
  }

  // Corners from the ground floor to the roof.
  if (full) for (const x of [-half - 0.02, half + 0.02]) sparkString(site, [[x, s.ground + 0.2, s.jetty + 0.12], [x, a.eaves - 0.2, a.front + 0.12]], show.line, { ...roofline, glow: far ? 3 : 1.2 });

  if (s.turret) {
    const { side, radius, top } = s.turret, r = radius + 0.27, y = a.eaves + top - 0.06;
    const path = Array.from({ length: 13 }, (_, i): Vec3 => {
      const angle = side * 0.4 - Math.PI * 0.72 + (i / 12) * Math.PI * 1.44;
      return [side * (half - 0.25) + Math.sin(angle) * r, y, a.front - 0.25 + Math.cos(angle) * r];
    });
    edge(path, 0.7);
    if (!full) return;
    // A garland of light winds up the cone.
    const height = radius * 2.9, turns = 4.5, n = 60;
    sparkString(site, Array.from({ length: n + 1 }, (_, i): Vec3 => {
      const t = i / n, angle = t * turns * Math.PI * 2, q = (radius + 0.2) * (1 - t) ** 0.95 + 0.1;
      return [side * (half - 0.25) + Math.sin(angle) * q, a.eaves + top + 0.2 + height * t, a.front - 0.25 + Math.cos(angle) * q];
    }), show.line, { ...roofline, every: 0.12 });
  }
}
