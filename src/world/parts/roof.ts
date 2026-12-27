import type { Vec3 } from '../../contracts';
import { CLOSE, FAR, linearRgb, MID, NEAR, type Builder } from '../kit/builder';
import { clamp, fbm2, lerp, noise2, smoothstep, steps } from '../kit/math';
import { ball, beam, box, extrude, lathe, pad, surface, type Point2 } from '../kit/shapes';
import { SNOW, snowDome, snowPad, type SnowLine } from '../kit/snow';
import { ROOF, STONE, WOOD } from '../palette';
import type { Site } from '../site';
import { ROW_LAMPS } from '../street';
import { windowUnit } from './openings';

/**
 * Roofs. Local frame: the ridge runs along Z, slopes fall towards -X and +X, y = 0 is the eaves line
 * at the wall. A profile gives height over the distance inwards from the wall, so gables, mansards
 * and bell-cast eaves share all code.
 */

export type RoofKind = 'gable' | 'stepped' | 'halfHip' | 'mansard';

export interface RoofSpec {
  kind: RoofKind;
  /** Half of the span between the side walls. */
  half: number;
  /** Front and back wall positions along Z. */
  front: number;
  back: number;
  /** Height divided by half span. */
  pitch: number;
  over: number;
  frontOver: number;
  color: string;
  trim: string;
  /** Gingerbread scallops under the barge board. */
  scallops?: boolean;
  snow?: number;
  /** 0 is a distant backdrop, 1 is full detail. */
  detail: number;
  seed: number;
  /** Icicles along these eaves: -1 left, 1 right. */
  icicleSides?: readonly number[];
  /** Chimneys and dormers that hold back the snow. `x` runs across the ridge, `z` along it. Warm ones melt it. */
  obstacles?: readonly { x: number; z: number; r: number; h: number; warm?: boolean }[];
  /** Small roof windows, by side and place. */
  skylights?: number;
  /** The snow still lies down to the eaves everywhere. */
  whole?: boolean;
}

/** Gabled windows that stand on the eaves like little houses: size, how far they lean out, height above the eaves, and wall below the sill. */
export const GABLET = { w: 1.5, h: 1.3, out: 0.42, y: 0.2, sill: 0.32 } as const;

/** Roof window: distance from the ridge along the slope, place along the ridge. */
interface Skylight {
  side: -1 | 1;
  d: number;
  z: number;
}

export class RoofShape {
  readonly rise: number;
  private readonly profile: readonly Point2[];
  readonly zFront: number;
  readonly zBack: number;
  /** Distances down from the ridge, with position and height, for even spacing along the slope. */
  private readonly path: { d: number; q: number; y: number }[] = [];
  readonly slope: number;
  /** Distance from the ridge to the lower edge of the snow. */
  readonly snowEdge: number;

  constructor(readonly spec: RoofSpec) {
    const { half, pitch, over, kind } = spec;
    this.rise = half * pitch;
    const h = this.rise;
    this.profile =
      kind === 'mansard'
        ? [[-over, -0.16], [0, 0.06], [half * 0.1, h * 0.2], [half * 0.27, h * 0.68], [half * 0.36, h * 0.74], [half, h]]
        : [[-over, -over * pitch * 0.62], [0, 0], [half * 0.22, h * 0.185], [half, h]];
    this.zFront = spec.front + spec.frontOver;
    this.zBack = spec.back - 0.25;
    let d = 0;
    let last = { q: half, y: this.at(half) };
    const n = 60;
    for (let i = 0; i <= n; i++) {
      const q = lerp(half, -over, i / n);
      const y = this.at(q);
      d += Math.hypot(q - last.q, y - last.y);
      this.path.push({ d, q, y });
      last = { q, y };
    }
    this.slope = d;
    this.snowEdge = kind === 'mansard' ? this.path.find((p) => p.q <= half * 0.33)!.d : d;
  }

  /** Height at distance `q` inwards from the wall. */
  at(q: number): number {
    const p = this.profile;
    for (let i = 1; i < p.length; i++) {
      if (q <= p[i][0] || i === p.length - 1) return lerp(p[i - 1][1], p[i][1], (q - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
    }
    return this.rise;
  }

  private hip(z: number): number {
    if (this.spec.kind !== 'halfHip') return Infinity;
    const steep = this.spec.pitch * 1.15;
    const low = this.rise * 0.56;
    return low + Math.min(this.zFront - z, z - this.zBack) * steep;
  }

  height(x: number, z: number): number {
    return Math.min(this.at(this.spec.half - Math.abs(x)), this.hip(z));
  }

  /** Distance down the slope of a point `x` metres beside the ridge. */
  down(x: number): number {
    const q = this.spec.half - Math.abs(x);
    return this.path.find((p) => p.q <= q)?.d ?? this.slope;
  }

  /** Point on the slope at distance `d` from the ridge; side is -1 or 1. */
  on(side: number, d: number, z: number, lift = 0): Vec3 {
    const i = clamp((d / this.slope) * 60, 0, 60);
    // Arc length is close to even in q, so start there and walk to the right segment.
    let k = Math.min(59, Math.floor(i));
    while (k > 0 && this.path[k].d > d) k--;
    while (k < 59 && this.path[k + 1].d < d) k++;
    const a = this.path[k], c = this.path[k + 1];
    const t = (d - a.d) / (c.d - a.d || 1);
    const q = lerp(a.q, c.q, t);
    const y = Math.min(lerp(a.y, c.y, t), this.hip(z));
    const run = a.q - c.q, fall = a.y - c.y;
    const l = Math.hypot(run, fall) || 1;
    return [side * (this.spec.half - q + (fall / l) * lift), y + (run / l) * lift, z];
  }
}

/**
 * How far the snow has slid at a place along the eaves: 0 is still in place. Whole bays come down at once and leave
 * tongues between them, some of them half gone as well.
 */
const bayAt = (z: number, side: number, seed: number) => noise2(z * 0.46 + seed * 5.1, side * 9 + seed, 21);
const slide = (z: number, side: number, seed: number, slope: number, bias: number) => {
  const bay = bayAt(z, side, seed) + bias, tongue = noise2(z * 0.95 + seed * 1.7, side * 6 + seed, 27);
  return smoothstep(0.41, 0.53, bay) * slope * (0.17 + 0.32 * noise2(z * 0.55, side + seed * 2.3, 23)) * (0.55 + 0.75 * smoothstep(0.3, 0.6, tongue)) + (fbm2(z * 1.3, side * 4 + seed, 22) - 0.3) * 0.24;
};

/** Direction to the moon, as in the light of the renderer. It stands high in the north-west. */
export const MOON: Vec3 = [-0.379, 0.5454, -0.7471];

/** Snow in the open light of the moon, and on the lee side, where only the sky reaches it. */
const MOONLIT = [1.26, 1.21, 1.08] as const, LEE = [0.47, 0.65, 1.06] as const;

/** Reach of the lamplight that falls on the eaves above, and how much it adds to each colour. */
const LAMP_REACH = 8, LAMP_TOP = 3.3, LAMP_WARM = [3.6, 1.6, 0.2] as const;

/** Where snow lies on a roof and how thick, as a share of the full blanket. */
class Cover {
  readonly skylights: Skylight[] = [];
  /** Bare places where the snow has melted below a warm chimney. Radii down and along the slope. */
  private readonly patches: { side: number; d: number; z: number; rd: number; rz: number }[] = [];
  /** Added to the noise of the left and of the right slope, so that the snow has come down somewhere on each of them. */
  private readonly bias: readonly [number, number];
  constructor(private readonly shape: RoofShape) {
    const { spec, slope, zFront, zBack } = shape;
    const { seed, obstacles = [] } = spec;
    const lack = (side: number) => Math.max(0, 0.54 - Math.max(...steps(zBack + 0.8, zFront - 0.8, 0.4).map((z) => bayAt(z, side, seed))));
    this.bias = spec.whole ? [-1, -1] : [lack(-1), lack(1)];
    for (let i = 0; i < 14 && this.skylights.length < (spec.skylights ?? 0); i++) {
      const side = noise2(i * 3.7, seed, 24) < 0.5 ? -1 : 1;
      const d = slope * (0.36 + 0.2 * noise2(i * 5.1, seed, 25)), z = lerp(zBack + 1.3, zFront - 1.5, noise2(i * 7.3, seed, 26));
      const x = this.across(side, d);
      const free = obstacles.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + 1) && this.skylights.every((s) => s.side !== side || Math.abs(s.z - z) > 1.7);
      if (free) this.skylights.push({ side, d, z });
    }
    if (spec.detail < 0.9) return;
    // The melted place starts at the chimney and runs down from it.
    for (const o of obstacles) if (o.warm) this.patches.push({ side: Math.sign(o.x) || 1, d: shape.down(o.x) + 0.2, z: o.z, rd: 0.42, rz: 0.4 });
  }

  private across(side: number, d: number): number {
    return this.shape.on(side, d, 0)[0];
  }

  /** Lower edge of the blanket, measured from the ridge. */
  edge(z: number, side: number): number {
    const { slope, snowEdge, spec } = this.shape;
    return Math.min(snowEdge, slope) - clamp(slide(z, side, spec.seed, slope, this.bias[side < 0 ? 0 : 1]), -0.06, slope * 0.5);
  }

  /** 0 on bare tiles, 1 under a full layer. */
  at(side: number, d: number, z: number): number {
    let cover = 1;
    for (const s of this.skylights) {
      if (s.side !== side) continue;
      const off = Math.max(Math.abs(z - s.z) - 0.46, Math.abs(d - s.d) - 0.5);
      cover *= smoothstep(0, 0.62, off);
    }
    for (const p of this.patches) {
      if (p.side !== side) continue;
      const r = Math.hypot((d - p.d) / p.rd, (z - p.z) / p.rz);
      if (r < 2.7) cover *= smoothstep(0.75, 2.3, r + (noise2(z * 1.1 + p.d, d * 1.1 + p.z, 40) - 0.5) * 0.3);
    }
    // Both slopes share the ridge, so nothing is bare right below it.
    return lerp(1, cover, smoothstep(0.1, 0.7, d));
  }

  /** Extra depth where chimneys and dormers dam the snow, most of it on their upper side. */
  drift(x: number, z: number): number {
    let h = 0;
    for (const o of this.shape.spec.obstacles ?? []) {
      const up = o.x - Math.sign(o.x) * o.r * 0.55;
      const d2 = ((x - up) ** 2 + (z - o.z) ** 2 * 0.8) / (o.r * o.r);
      h += o.h * Math.exp(-d2 * 1.3);
    }
    return h;
  }
}

export function roof(site: Site, shape: RoofShape): void {
  const { b } = site;
  const { spec, zFront, zBack, slope } = shape;
  const { detail, seed } = spec;
  const length = zFront - zBack;
  const fine = detail >= 0.9;
  const thickness = spec.snow ?? 0.3;
  const cover = new Cover(shape);

  // Tiled skin in stepped courses, so the relief reads wherever the snow has slid off.
  const course = fine ? 0.34 : 0.6;
  const courses = Math.max(2, Math.round(slope / course));
  const spans = Math.max(1, Math.round(length / (fine ? 1.1 : 3)));
  for (const side of [-1, 1]) {
    for (let c = 0; c < courses; c++) {
      const d0 = (slope * c) / courses, d1 = (slope * (c + 1)) / courses;
      b.use('roofTile', spec.color, 0.85 + 0.25 * noise2(c * 1.7, side + seed, 4));
      const rows = [d0, d1].map((d, lower) =>
        Array.from({ length: spans + 1 }, (_, i) => {
          const z = zFront - (length * i) / spans;
          const p = shape.on(side, d, z, lower ? 0.05 : 0.005);
          const q = shape.on(side, d + 0.01, z, 1), o = shape.on(side, d + 0.01, z, 0);
          return b.v(p[0], p[1], p[2], q[0] - o[0], q[1] - o[1], 0, z, -d);
        }),
      );
      for (let i = 0; i < spans; i++) {
        if (side > 0) b.quad(rows[1][i], rows[1][i + 1], rows[0][i + 1], rows[0][i]);
        else b.quad(rows[1][i + 1], rows[1][i], rows[0][i], rows[0][i + 1]);
      }
      // The step down to the next course.
      const drop = [0.05, -0.02].map((lift) =>
        Array.from({ length: spans + 1 }, (_, i) => {
          const p = shape.on(side, d1, zFront - (length * i) / spans, lift);
          return b.v(p[0], p[1], p[2], side * 0.7, -0.7, 0, 0, lift, 0.55);
        }),
      );
      for (let i = 0; i < spans; i++) {
        if (side > 0) b.quad(drop[1][i], drop[1][i + 1], drop[0][i + 1], drop[0][i]);
        else b.quad(drop[1][i + 1], drop[1][i], drop[0][i], drop[0][i + 1]);
      }
    }
  }
  if (detail >= 0.9) looseTiles(site, shape, cover);
  for (const s of cover.skylights) skylight(site, shape, s);

  // Underside, visible below the overhang.
  b.use('planks', WOOD.old, 0.55);
  for (const side of [-1, 1]) {
    const ds = [0, slope * 0.35, slope * 0.7, slope];
    const grid = ds.map((d) => [zFront, zBack].map((z) => {
      const p = shape.on(side, d, z, -0.1);
      return b.v(p[0], p[1], p[2], -side * 0.5, -0.8, 0, z, d);
    }));
    for (let i = 0; i < 3; i++) {
      if (side > 0) b.quad(grid[i][0], grid[i][1], grid[i + 1][1], grid[i + 1][0]);
      else b.quad(grid[i][1], grid[i][0], grid[i + 1][0], grid[i + 1][1]);
    }
  }

  // Barge boards follow the slope at both ends; fascia boards close the eaves.
  const ends = spec.kind === 'stepped' ? [zBack] : [zFront, zBack];
  for (const z of ends) {
    for (const side of [-1, 1]) {
      const marks = spec.kind === 'mansard' ? [0, 0.3, 0.55, 0.62, 0.8, 1] : fine || spec.kind === 'halfHip' ? [0, 0.12, 0.24, 0.36, 0.5, 0.72, 0.88, 1] : [0, 1];
      for (let i = 0; i < marks.length - 1; i++) {
        const p = shape.on(side, slope * marks[i], z, -0.1), q = shape.on(side, slope * marks[i + 1], z, -0.1);
        // Above the hip both points are cut to the same height; one straight board closes that edge below.
        if (Math.abs(p[1] - q[1]) < 0.05) continue;
        b.use('paint', spec.trim);
        beam(b, p, q, 0.07, 0.22, { bevel: 0.015 });
      }
      if (spec.scallops && fine && z === zFront) scallops(b, shape, side, z);
    }
    if (spec.kind === 'halfHip') {
      const y = shape.height(0, z);
      const x = Math.max(0.2, shape.spec.half - (y / spec.pitch) * 1.02);
      b.use('paint', spec.trim);
      beam(b, [-x + 0.14, y - 0.09, z], [x - 0.14, y - 0.09, z], 0.07, 0.18, { bevel: 0.015 });
    }
  }
  for (const side of [-1, 1]) {
    const p = shape.on(side, slope, zFront, -0.06), q = shape.on(side, slope, zBack, -0.06);
    b.use('paint', spec.trim, 0.9);
    beam(b, p, q, 0.05, 0.16, { bevel: 0.012, seg: 3 });
    if (fine) gutter(site, [p[0] + side * 0.07, p[1] - 0.01, p[2]], [q[0] + side * 0.07, q[1] - 0.01, q[2]]);
  }

  snowBlanket(site, shape, thickness, cover);
  for (const side of spec.icicleSides ?? []) {
    const p = shape.on(side, slope, zFront, -0.06), q = shape.on(side, slope, zBack, -0.06);
    site.icicles([p[0] + side * 0.12, p[1] - 0.06, p[2] - 0.2], [q[0] + side * 0.12, q[1] - 0.06, q[2] + 0.2], 3);
  }
}

/** Small window lying in the slope: a raised curb, glazing bars, and a roll of snow above it. */
function skylight(site: Site, shape: RoofShape, s: Skylight): void {
  const { b } = site;
  const p = shape.on(s.side, s.d, s.z), up = shape.on(s.side, s.d - 0.2, s.z);
  const angle = Math.atan2(up[1] - p[1], Math.abs(up[0] - p[0]));
  const w = 0.62, h = 0.8;
  b.at({ x: p[0], y: p[1], z: p[2], ry: (s.side * Math.PI) / 2, rx: angle - Math.PI / 2 }, () => {
    b.use(shape.spec.seed % 2 ? 'window/1' : 'window/3');
    b.quad(b.v(-w / 2, -h / 2, 0.1, 0, 0, 1, 0, 0), b.v(w / 2, -h / 2, 0.1, 0, 0, 1, 1, 0), b.v(w / 2, h / 2, 0.1, 0, 0, 1, 1, 1), b.v(-w / 2, h / 2, 0.1, 0, 0, 1, 0, 1));
    b.use('metal', '#4a4d58');
    for (const side of [-1, 1]) {
      box(b, side * (w / 2 + 0.03), 0, 0.06, 0.08, h + 0.12, 0.18, 0.018);
      box(b, 0, side * (h / 2 + 0.03), 0.06, w + 0.12, 0.08, 0.18, 0.018);
    }
    box(b, 0, 0, 0.11, 0.03, h, 0.03, 0.008);
    box(b, 0, 0.05, 0.11, w, 0.03, 0.03, 0.008);
    // Snow piles up against the upper frame and hangs over its edge.
    b.at({ y: h / 2 + 0.15, z: 0.05, rx: Math.PI / 2 }, () => snowPad(b, w + 0.26, 0.3, 0.2, { step: 0.18, seed: s.z, over: 0.06, rough: 0.5 }));
  });
}

/** Individual rounded tiles wherever the snow has come off. */
function looseTiles(site: Site, shape: RoofShape, cover: Cover): void {
  const { b, dice } = site;
  const { slope, zFront, zBack, spec } = shape;
  // The tall roofs of the square are seen from below and further away; larger tiles read the same there.
  const size = spec.detail >= 1 ? 1 : 1.5;
  const step = 0.3 * size, wide = 0.24 * size;
  for (const side of [-1, 1]) {
    for (let row = 0, d = slope - 0.02; d > 0.3; row++, d -= step) {
      for (let z = zFront - 0.05 - (row % 2) * wide * 0.5; z > zBack + 0.05; z -= wide) {
        if (d < cover.edge(z, side) - 0.12 && cover.at(side, d, z) > 0.5 && cover.at(side, d - 0.2, z) > 0.5) continue;
        // Nothing to lie on above a half hip.
        if (spec.kind === 'halfHip' && shape.height(shape.on(side, d, z)[0], z) < shape.at(spec.half - Math.abs(shape.on(side, d, z)[0])) - 0.05) continue;
        const o = shape.on(side, d, z, 0.075), up = shape.on(side, d - 0.36 * size, z, 0.035);
        const lift = shape.on(side, d, z, 1.075);
        const n: Vec3 = [lift[0] - o[0], lift[1] - o[1], 0];
        b.use('roofTile', spec.color, dice.range(1.05, 1.75));
        const w = wide * 0.47;
        const ex = up[0] - o[0], ey = up[1] - o[1];
        // Rounded lower edge: five points, then the hidden upper edge.
        const outlinePoints: Point2[] = [[-w, 0.24], [-w * 0.72, 0.07], [0, 0], [w * 0.72, 0.07], [w, 0.24], [w, 1], [-w, 1]];
        const top = outlinePoints.map(([dz, t]) => b.v(o[0] + ex * t, o[1] + ey * t, z + dz * -side, n[0], n[1], n[2], dz, t * 0.36 * size));
        b.only(NEAR, () => { for (let i = 1; i < 6; i++) b.tri(top[0], top[i], top[i + 1]); });
        // Two triangles keep the colour of a tile from afar, three also its round edge.
        b.only(MID, () => { b.tri(top[0], top[2], top[4]); b.quad(top[0], top[4], top[5], top[6]); });
        b.only(FAR, () => b.quad(top[1], top[3], top[5], top[6]));
        const lip = outlinePoints.slice(0, 5).map(([dz, t]) => b.v(o[0] + ex * t - n[0] * 0.035, o[1] + ey * t - n[1] * 0.035, z + dz * -side, -ex, -ey, 0, dz, 0, 0.6));
        b.only(NEAR, () => { for (let i = 0; i < 4; i++) b.quad(lip[i], lip[i + 1], top[i + 1], top[i]); });
        b.only(MID, () => { for (let i = 0; i < 4; i += 2) b.quad(lip[i], lip[i + 2], top[i + 2], top[i]); });
      }
    }
  }
}

/** Rounded lip that swells over the edge at `at` and curls back under it. Ordered from the inside outwards. */
const lip = (at: number, over: number, r: number): SnowLine[] => [
  { p: at - r, k: 1.02 }, { p: at - r * 0.32, k: 1.1 }, { p: at + over * 0.3, k: 1 }, { p: at + over * 0.82, k: 0.72 },
  { p: at + over * 1.06, k: 0.36 }, { p: at + over * 0.88, k: 0.02 }, { p: at + over * 0.2, k: -0.18 },
];

/** The same lip for dormers and backdrop houses, in four lines. */
const plainLip = (at: number, over: number, r: number): SnowLine[] => [
  { p: at - r * 0.8, k: 1.05 }, { p: at + over * 0.45, k: 0.88 }, { p: at + over * 1.05, k: 0.3 }, { p: at + over * 0.3, k: -0.18 },
];

function snowBlanket(site: Site, shape: RoofShape, thickness: number, cover: Cover): void {
  const { b } = site;
  const { spec, zFront, zBack } = shape;
  const S = shape.snowEdge;
  const { detail, seed } = spec;
  const step = detail >= 1 ? 0.27 : detail >= 0.9 ? 0.36 : detail > 0 ? 0.6 : 1.15;
  // The wide grid of the backdrop is too coarse for full folds and would crumple them.
  const calm = detail > 0 ? 1 : 0.38;
  // Half of the grid lines from the ridge down, mirrored for the other slope. The ridge itself must stay
  // on an even line, because the distant version keeps every second one and would otherwise cut it off.
  const edge = detail >= 0.9 ? lip : plainLip;
  const down = [...steps(0, S - 0.3, step).slice(0, -1).map((p) => ({ p, k: 1 })), ...edge(S, detail >= 0.9 ? 0.2 : 0.12, 0.29)];
  if ((down.length - 1) % 2) down.splice(1, 0, { p: step * 0.5, k: 1 });
  const ps = [...down.slice(1).reverse().map(({ p, k }) => ({ p: -p, k })), ...down];
  // The blanket covers the top of the barge boards and curls over them.
  const front = zFront + (spec.kind === 'stepped' ? -0.36 : 0.05), back = zBack - 0.05, mid = (front + back) / 2;
  const half = (front - back) / 2;
  const out1 = edge(half, 0.13, 0.27);
  const zs = [...out1.map(({ p, k }) => ({ p: mid - p, k })).reverse(), ...steps(-half + 0.42, half - 0.42, step * 1.15).map((p) => ({ p: mid + p, k: 1 })), ...out1.map(({ p, k }) => ({ p: mid + p, k }))];
  // The moon as seen from here. The sheltered side of the ridge carries the cornice.
  const axes = b.toMatrix({}).elements, moon = [0, 4, 8].map((k) => axes[k] * MOON[0] + axes[k + 1] * MOON[1] + axes[k + 2] * MOON[2]);
  const [wx, , wz] = b.toWorld(0, 0, mid), lee = -Math.sign(moon[0]) * Math.min(1, Math.abs(moon[0]) * 2);
  const lamps = ROW_LAMPS.filter((l) => Math.hypot(l.x - wx, l.z - wz) < LAMP_REACH + 14);
  const white = linearRgb(SNOW), relief = new Float32Array(ps.length * zs.length);
  const tone = (i: number, j: number, at: Vec3, n: Vec3) => {
    // Crests catch the light and hollows keep the blue of the sky, on both sides of the ridge.
    const lit = smoothstep(-0.62, 0.72, n[0] * moon[0] + n[1] * moon[1] + n[2] * moon[2]), up = 1 + 0.95 * clamp(relief[j * ps.length + i], -0.55, 0.45);
    // Lamplight comes from below and only catches the rims: the eaves and the front of the roof.
    const row = zs[zs.length - 1 - j].p, rim = Math.max(smoothstep(0.5, 1, Math.abs(ps[i].p) / S), smoothstep(1.3, 0, front - row) * 0.8);
    let warm = 0;
    if (rim && lamps.length) {
      const [x, y, z] = b.toWorld(...at);
      for (const l of lamps) warm = Math.max(warm, 1 - ((l.x - x) ** 2 + (LAMP_TOP - y) ** 2 + (l.z - z) ** 2) / LAMP_REACH ** 2);
      warm *= warm * rim;
    }
    const [r, g, bl] = [0, 1, 2].map((c) => white[c] * (lerp(LEE[c], MOONLIT[c], lit) * up + warm * LAMP_WARM[c]));
    b.rgb(r, g, bl);
  };
  b.use('snow', SNOW);
  surface(b, ps.length, zs.length, (i, j, out) => {
    const row = zs[zs.length - 1 - j], col = ps[i];
    const side = col.p < 0 ? -1 : 1;
    const d = (Math.abs(col.p) * cover.edge(row.p, side)) / S;
    const k = Math.min(col.k, row.k) < 0 ? Math.min(col.k, row.k) : col.k * row.k;
    // Thin where the wind scours the upper slope, thick where it settles, with slow folds from creeping.
    const slow = (fbm2(row.p * 0.4 + seed, col.p * 0.4, 31) - 0.42) * calm, small = (noise2(row.p * 1.3 + seed, col.p * 1.1, 33) - 0.5) * calm;
    // The layer creeps downhill in rolls: each swells slowly and breaks off in a round step.
    const phase = d * 0.47 + noise2(row.p * 0.38, side * 5 + seed, 32) * 2, u = phase - Math.floor(phase);
    const roll = (u < 0.74 ? smoothstep(0, 0.74, u) : smoothstep(1, 0.74, u)) - 0.5;
    const strength = smoothstep(0.35, 0.6, noise2(row.p * 0.3 + seed * 2.1, d * 0.3 + side * 7, 42));
    // On the ridge both slopes have to agree, so the rolls start a little below it.
    const fold = roll * (0.34 + 0.72 * strength) * smoothstep(0, 0.8, d) * calm;
    const settle = 0.8 + 0.45 * (d / S) + 1.3 * slow + 0.4 * small + fold;
    relief[j * ps.length + i] = k > 0.9 ? fold * 0.9 + slow * 1.1 + small * 0.35 : 0;
    const share = k > 0.9 ? cover.at(side, d, row.p) : 1;
    const x = side * d * 0.7;
    let lift = thickness * k * Math.max(0.45, settle) + (k > 0.9 ? cover.drift(shape.on(side, d, row.p)[0], row.p) : 0);
    // Openings have a wide round shoulder, a quarter circle that ends below the tiles.
    lift = share < 1 ? lift * Math.sqrt(1 - (1 - share) ** 2) - 0.07 * (1 - share) ** 3 : lift;
    const p = shape.on(side, d, row.p, lift);
    // Both slopes meet in a soft crest instead of a crease.
    const near = Math.max(0, 1 - d / 0.7) * share;
    // The wind builds a drift along the ridge that leans over to the lee side, high in some places and low in others.
    const crest = Math.max(0, 1 - d / 1.15) ** 2 * share * thickness * Math.min(1, row.k) * (0.2 + 1.5 * smoothstep(0.32, 0.72, noise2(row.p * 0.42 + seed * 1.9, 5, 35)));
    out[0] = lerp(p[0], x, near * 0.45) + crest * lee * 0.7;
    out[1] = p[1] + near * near * (lift * 0.75 - 0.02) + crest * 0.8;
    // The lip over the gable wanders in and out.
    out[2] = p[2] + (row.k < 0.99 ? Math.sign(row.p - mid) * (noise2(d * 0.9 + seed, row.p > mid ? 3 : 8, 34) - 0.4) * 0.14 : 0);
  }, { coarse: detail >= 0.9, tone });
}

function scallops(b: Builder, shape: RoofShape, side: number, z: number): void {
  const { slope } = shape;
  const count = Math.floor(slope / 0.27);
  b.use('paint', '#ece4d2');
  for (let i = 1; i < count; i++) {
    const d = (slope * (i + 0.2)) / count;
    const p = shape.on(side, d, z, -0.18), q = shape.on(side, d + 0.02, z, -0.18);
    const tilt = Math.atan2(q[1] - p[1], (q[0] - p[0]) * side);
    b.at({ x: p[0], y: p[1], z: z + 0.005, rz: side * tilt }, () => {
      b.only(CLOSE, () => extrude(b, [[-0.115, 0], [-0.1, -0.07], [-0.045, -0.13], [0.045, -0.13], [0.1, -0.07], [0.115, 0]], 0.05, 0.012, false));
      b.only(FAR, () => {
        const v = [[-0.075, -0.13], [0.075, -0.13], [0.115, 0], [-0.115, 0]].map(([x, y]) => b.v(x, y, 0.025, 0, 0, 1, x, y));
        b.quad(v[0], v[1], v[2], v[3]);
      });
    });
  }
}

/** Half-round gutter with a downpipe at its front end. */
function gutter(site: Site, from: Vec3, to: Vec3): void {
  const { b } = site;
  b.use('metal', '#4a4d58');
  const n = 5;
  const ring = (p: Vec3) => Array.from({ length: n + 1 }, (_, i) => {
    const a = Math.PI + (i / n) * Math.PI;
    return b.v(p[0] + Math.cos(a) * 0.075, p[1] + Math.sin(a) * 0.075, p[2], Math.cos(a), Math.sin(a), 0, p[2], i * 0.04);
  });
  const a = ring(from), c = ring(to);
  for (let i = 0; i < n; i++) b.quad(a[i], c[i], c[i + 1], a[i + 1]);
}

const PEAK = 0.62;

/** Steps of a crow-stepped gable from the outside in: from and to in metres from the middle, and the height. */
export function gableSteps(shape: RoofShape, count = 5): { x0: number; x1: number; y: number }[] {
  const { half } = shape.spec, width = half + 0.12, step = (width - PEAK) / count;
  return Array.from({ length: count + 1 }, (_, i) => ({
    x0: i === count ? 0 : width - step * (i + 1),
    x1: width - step * i,
    y: shape.at(Math.min(half, step * (i + 1) - 0.1)) + 0.55 + (i === count ? 0.35 : 0),
  }));
}

/** Crow-stepped gable wall standing in front of the roof, centred on X, facing +Z. */
export function steppedParapet(site: Site, shape: RoofShape, z: number, plaster: string, count = 5): (x: number) => number {
  const { b } = site;
  const peak = PEAK, levels = gableSteps(shape, count);
  const top = (x: number) => levels.find((l) => Math.abs(x) >= l.x0 - 1e-6)?.y ?? levels[count].y;
  const depth = 0.36;
  for (const { x0, x1, y } of levels) {
    for (const side of x0 === 0 ? [0] : [-1, 1]) {
      const cx = side * ((x0 + x1) / 2);
      const w = side === 0 ? peak * 2 : x1 - x0;
      // Side and back faces of the step.
      b.use('plaster', plaster, 0.92);
      box(b, cx, y - 0.6, z - depth / 2 - 0.006, w + 0.004, 1.2, depth, 0.012);
      b.use('stone', STONE.light);
      box(b, cx, y + 0.05, z - depth / 2, w + 0.12, 0.11, depth + 0.16, 0.024);
      b.at({ x: cx, y: y + 0.1, z: z - depth / 2 }, () => snowPad(b, w + 0.1, depth + 0.14, 0.17, { step: 0.25, seed: cx + y, over: 0.045 }));
    }
  }
  b.use('stone', STONE.light);
  b.at({ y: levels[count].y + 0.24, z: z - depth / 2 }, () => {
    lathe(b, [[0.13, 0], [0.09, 0.08], [0.06, 0.16], [0.14, 0.26], [0.17, 0.38], [0.12, 0.5], [0, 0.55]], { segments: 10, crease: 0.9 });
    b.at({ y: 0.47 }, () => snowDome(b, 0.12, 0.13, 3, 9, 0.02));
  });
  return top;
}

export function chimney(site: Site, x: number, y: number, z: number, height: number, w = 0.62, d = 0.5, pots = 1): void {
  const { b, dice } = site;
  b.at({ x, y, z, rz: dice.spread(0.035), rx: dice.spread(0.025), ry: dice.spread(0.06) }, () => {
    b.use('brick', '#8d5244');
    box(b, 0, height / 2 - 0.5, 0, w, height + 1, d, 0.025, 4);
    // Corbelled courses near the top.
    for (const [i, grow] of [0.06, 0.13, 0.13, 0.05].entries()) {
      b.use('brick', '#8d5244', 0.9 + i * 0.06);
      box(b, 0, height - 0.34 + i * 0.09, 0, w + grow, 0.084, d + grow, 0.014);
    }
    // A few proud bricks break the flat faces.
    for (let i = 0; i < 9; i++) {
      b.use('brick', '#8d5244', dice.range(0.75, 1.35));
      const side = dice.chance(0.5) ? 1 : -1;
      b.at({ ry: side > 0 ? 0 : Math.PI, z: side * d * 0.5 }, () => pad(b, dice.spread(w * 0.32), dice.range(0.15, height - 0.45), 0.2, 0.07, -0.01, 0.018, 0.012));
    }
    b.at({ y: height + 0.02 }, () => snowPad(b, w + 0.06, d + 0.06, 0.16, { step: 0.2, seed: x, over: 0.05 }));
    for (let i = 0; i < pots; i++) {
      const px = pots === 1 ? 0 : (i - (pots - 1) / 2) * 0.27;
      b.use('brick', '#9a5c48', dice.range(0.9, 1.1));
      b.at({ x: px, y: height + 0.02 }, () => lathe(b, [[0.13, 0], [0.1, 0.12], [0.095, 0.36], [0.125, 0.4], [0.125, 0.46], [0.09, 0.47], [0.08, 0.36]], { segments: 10 }));
    }
    if (dice.chance(0.62)) site.data.smoke.push({ position: b.toWorld(pots === 1 ? 0 : 0.13, height + 0.5, 0), district: site.district });
  });
}

/** Small house-shaped window on a slope. Origin at its sill, facing +Z, body running back along -Z. */
export function dormer(site: Site, w: number, h: number, back: number, o: { wall: string; frame: string; roof: string; trim: string; variant: number; detail: number; seed: number; sill?: number }): void {
  const { b } = site;
  const a = w / 2 + 0.16, sill = o.sill ?? 0.8, foot = Math.min(0.5, sill);
  b.use('plaster', o.wall);
  box(b, 0, (h + 0.1 - sill) / 2, -back / 2, a * 2, h + 0.1 + sill, back, 0.02);
  b.use('timber', o.trim);
  for (const side of [-1, 1]) box(b, side * (a - 0.05), (h + 0.1 - foot) / 2, 0.01, 0.13, h + 0.1 + foot, 0.1, 0.02);
  box(b, 0, h + 0.05, 0.015, a * 2 + 0.08, 0.13, 0.12, 0.02);
  b.at({ y: 0.02 }, () => windowUnit(site, { w: w - 0.05, h: h - 0.06, variant: o.variant, frame: o.frame, wall: o.wall, applied: true, surround: 'none', plain: o.detail < 0.5, panes: o.detail >= 1 ? 1 : 0 }));
  const shape = new RoofShape({ kind: 'gable', half: a, front: 0, back: -back, pitch: 1.05, over: 0.2, frontOver: 0.24, color: o.roof, trim: o.trim, detail: 0.5, seed: o.seed, snow: 0.17 });
  b.at({ y: h + 0.1 }, () => {
    b.use('plaster', o.wall);
    const g = shape.rise - 0.08;
    const v = [b.v(-a, 0, 0, 0, 0, 1, -a, 0), b.v(a, 0, 0, 0, 0, 1, a, 0), b.v(0, g, 0, 0, 0, 1, 0, g)];
    b.tri(v[0], v[1], v[2]);
    roof(site, shape);
  });
}

/** Cone roof with bell-cast eaves, tile courses, snow and a finial. Origin at the eaves centre. */
export function coneRoof(site: Site, radius: number, height: number, color: string = ROOF.slate, seed = 1, segments = 18): void {
  const { b } = site;
  const r = radius + 0.3;
  const at = (t: number): Point2 => [r * (1 - t) * (1 - 0.32 * Math.sin(t * Math.PI) * (1 - t * 0.4)) + 0.03, height * (t * 0.9 + 0.1 * t * t) - 0.16 * (1 - t) ** 4];
  b.use('roofTile', color);
  const courses = Math.round(height / 0.36);
  const profile: Point2[] = [[radius - 0.05, -0.1], [r, -0.2]];
  for (let i = 0; i < courses; i++) {
    const p = at(i / courses), q = at((i + 1) / courses);
    profile.push([p[0] + 0.035, p[1]], [q[0], q[1]]);
  }
  lathe(b, profile, { segments, crease: 0.35 });
  // Snow lies thick on one side and has slid off in tongues on the other.
  const rows = [[0, -0.12], [0.012, 0.3], [0.04, 0.85], [0.12, 1], [0.25, 1], [0.42, 0.95], [0.6, 0.85], [0.8, 0.7], [0.94, 0.7]] as const;
  b.use('snow', SNOW);
  surface(b, segments + 1, rows.length, (i, j, out) => {
    const angle = (i / segments) * Math.PI * 2;
    const start = clamp((noise2(Math.sin(angle) * 1.5 + seed, Math.cos(angle) * 1.5, 41) - 0.42) * 0.9, 0, 0.36);
    const [t0, k] = rows[j];
    const [rad, y] = at(start + (1 - start) * t0);
    const lift = 0.2 * k * (0.8 + 0.4 * noise2(angle * 2, t0 * 5 + seed, 42));
    out[0] = Math.sin(angle) * (rad + lift * 0.85 + 0.03);
    out[1] = y + lift * 0.5;
    out[2] = Math.cos(angle) * (rad + lift * 0.85 + 0.03);
  }, { wrap: true });
  b.use('metal', '#b88a3e');
  b.at({ y: height * 0.985 }, () => {
    lathe(b, [[0.09, 0], [0.05, 0.12], [0.03, 0.3], [0.11, 0.4], [0.13, 0.5], [0.09, 0.6], [0.025, 0.68], [0.018, 1.05], [0, 1.15]], { segments: 9, crease: 0.9 });
    ball(b, 0, 1.12, 0, 0.045, 7, 5);
    b.at({ y: 0.56 }, () => snowDome(b, 0.09, 0.09, seed, 8, 0.02));
  });
}
