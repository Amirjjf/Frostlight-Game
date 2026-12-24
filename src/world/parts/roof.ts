import type { Vec3 } from '../../contracts';
import { NEAR, type Builder } from '../kit/builder';
import { clamp, fbm2, lerp, noise2 } from '../kit/math';
import { ball, beam, box, extrude, lathe, pad, surface, type Point2 } from '../kit/shapes';
import { SNOW, snowDome, snowLines, snowPad } from '../kit/snow';
import { ROOF, STONE, WOOD } from '../palette';
import type { Site } from '../site';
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

/** How far the snow has slid at a place along the eaves: 0 is still in place. */
const slide = (z: number, side: number, seed: number) => {
  const n = noise2(z * 0.42 + seed * 5.1, side * 9 + seed, 21);
  return Math.max(0, n - 0.5) * 2.1 + (fbm2(z * 1.3, side * 4 + seed, 22) - 0.35) * 0.16;
};

export function roof(site: Site, shape: RoofShape): void {
  const { b } = site;
  const { spec, zFront, zBack, slope } = shape;
  const { detail, seed } = spec;
  const length = zFront - zBack;
  const fine = detail >= 0.9;
  const thickness = spec.snow ?? 0.26;
  const edgeAt = (z: number, side: number) => Math.min(shape.snowEdge, slope) - (detail > 0 ? clamp(slide(z, side, seed), -0.05, slope * 0.35) : 0);

  // Tiled skin in stepped courses, so the relief reads wherever the snow has slid off.
  const course = fine ? 0.34 : 0.6;
  const courses = Math.max(2, Math.round(slope / course));
  const spans = Math.max(1, Math.round(length / (fine ? 1.1 : 3)));
  for (const side of [-1, 1]) {
    for (let c = 0; c < courses; c++) {
      const d0 = (slope * c) / courses, d1 = (slope * (c + 1)) / courses;
      if (fine && c > 1 && d1 < edgeAt(zFront, side) - 2.6 && spec.kind !== 'mansard') continue;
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
  if (detail >= 1) b.only(NEAR, () => looseTiles(site, shape, edgeAt));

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
      if (spec.scallops && fine && z === zFront) b.only(NEAR, () => scallops(b, shape, side, z));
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

  snowBlanket(site, shape, thickness, edgeAt);
  for (const side of spec.icicleSides ?? []) {
    const p = shape.on(side, slope, zFront, -0.06), q = shape.on(side, slope, zBack, -0.06);
    site.icicles([p[0] + side * 0.12, p[1] - 0.06, p[2] - 0.2], [q[0] + side * 0.12, q[1] - 0.06, q[2] + 0.2], 3);
  }
}

/** Individual rounded tiles in the strip where the snow has slid off. */
function looseTiles(site: Site, shape: RoofShape, edgeAt: (z: number, side: number) => number): void {
  const { b, dice } = site;
  const { slope, zFront, zBack, spec } = shape;
  const step = 0.3;
  const wide = 0.24;
  const from = spec.kind === 'mansard' ? shape.snowEdge : slope - 2.2;
  for (const side of [-1, 1]) {
    for (let row = 0, d = slope - 0.02; d > from; row++, d -= step) {
      for (let z = zFront - 0.05 - (row % 2) * wide * 0.5; z > zBack + 0.05; z -= wide) {
        if (d < edgeAt(z, side) - 0.12) continue;
        const o = shape.on(side, d, z, 0.075), up = shape.on(side, d - 0.36, z, 0.035);
        const lift = shape.on(side, d, z, 1.075);
        const n: Vec3 = [lift[0] - o[0], lift[1] - o[1], 0];
        b.use('roofTile', spec.color, dice.range(0.78, 1.22));
        const w = wide * 0.47;
        const ex = up[0] - o[0], ey = up[1] - o[1];
        // Rounded lower edge: five points, then the hidden upper edge.
        const outlinePoints: Point2[] = [[-w, 0.24], [-w * 0.72, 0.07], [0, 0], [w * 0.72, 0.07], [w, 0.24], [w, 1], [-w, 1]];
        const top = outlinePoints.map(([dz, t]) => b.v(o[0] + ex * t, o[1] + ey * t, z + dz * -side, n[0], n[1], n[2], dz, t * 0.36));
        for (let i = 1; i < 6; i++) b.tri(top[0], top[i], top[i + 1]);
        const lip = outlinePoints.slice(0, 5).map(([dz, t]) => b.v(o[0] + ex * t - n[0] * 0.035, o[1] + ey * t - n[1] * 0.035, z + dz * -side, -ex, -ey, 0, dz, 0, 0.6));
        for (let i = 0; i < 4; i++) b.quad(lip[i], lip[i + 1], top[i + 1], top[i]);
      }
    }
  }
}

function snowBlanket(site: Site, shape: RoofShape, thickness: number, edgeAt: (z: number, side: number) => number): void {
  const { b } = site;
  const { spec, zFront, zBack } = shape;
  const S = shape.snowEdge;
  const coarse = spec.detail < 1;
  const across = snowLines(-S, S, thickness, 0.1, coarse ? 1.5 : 0.5);
  // The blanket covers the top of the barge boards and curls over them.
  const zs = snowLines(zBack - 0.05, zFront + (spec.kind === 'stepped' ? -0.36 : 0.05), thickness, 0.07, coarse ? 2.5 : 0.55);
  // The crest needs its own grid lines, otherwise the ridge would cut through between two samples.
  // The four lines of each lip curl back under and must keep their order; only the ones between are sorted.
  const crest = [-0.4, 0, 0.4];
  const inner = across.slice(4, -4).filter((l) => crest.every((p) => Math.abs(l.p - p) >= 0.12));
  const ps = [...across.slice(0, 4), ...[...inner, ...crest.map((p) => ({ p, k: 1 }))].sort((p, q) => p.p - q.p), ...across.slice(-4)];
  b.use('snow', SNOW);
  surface(b, ps.length, zs.length, (i, j, out) => {
    const row = zs[zs.length - 1 - j], col = ps[i];
    const side = col.p < 0 ? -1 : 1;
    const reach = edgeAt(row.p, side) / S;
    const d = Math.abs(col.p) * reach;
    const k = Math.min(col.k, row.k) < 0 ? Math.min(col.k, row.k) : col.k * row.k;
    // Thin where the wind scours the upper slope, thick where it settles above the eaves.
    const settle = 0.72 + 0.4 * (d / S) + 0.5 * (fbm2(row.p * 0.7 + spec.seed, col.p * 0.7, 31) - 0.4);
    const lift = thickness * k * settle;
    const p = shape.on(side, d, row.p, lift);
    // Both slopes meet in a soft crest instead of a crease.
    const near = Math.max(0, 1 - d / 0.7);
    out[0] = lerp(p[0], side * d * 0.72, near * 0.45);
    out[1] = p[1] + near * near * (lift * 0.75 - 0.02);
    out[2] = p[2];
  });
}

function scallops(b: Builder, shape: RoofShape, side: number, z: number): void {
  const { slope } = shape;
  const count = Math.floor(slope / 0.27);
  b.use('paint', '#ece4d2');
  for (let i = 1; i < count; i++) {
    const d = (slope * (i + 0.2)) / count;
    const p = shape.on(side, d, z, -0.18), q = shape.on(side, d + 0.02, z, -0.18);
    const tilt = Math.atan2(q[1] - p[1], (q[0] - p[0]) * side);
    b.at({ x: p[0], y: p[1], z: z + 0.005, rz: side * tilt }, () => extrude(b, [[-0.115, 0], [-0.1, -0.07], [-0.045, -0.13], [0.045, -0.13], [0.1, -0.07], [0.115, 0]], 0.05, 0.012, false));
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

/** Crow-stepped gable wall standing in front of the roof, centred on X, facing +Z. */
export function steppedParapet(site: Site, shape: RoofShape, z: number, plaster: string, count = 5): (x: number) => number {
  const { b } = site;
  const { half } = shape.spec;
  const width = half + 0.12;
  const peak = 0.62;
  const step = (width - peak) / count;
  const levels = Array.from({ length: count + 1 }, (_, i) => ({
    x0: i === count ? 0 : width - step * (i + 1),
    x1: width - step * i,
    y: shape.at(Math.min(half, step * (i + 1) - 0.1)) + 0.55 + (i === count ? 0.35 : 0),
  }));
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
  });
}

/** Small house-shaped window on a slope. Origin at its sill, facing +Z, body running back along -Z. */
export function dormer(site: Site, w: number, h: number, back: number, o: { wall: string; frame: string; roof: string; trim: string; variant: number; detail: number; seed: number }): void {
  const { b } = site;
  const a = w / 2 + 0.16;
  b.use('plaster', o.wall);
  box(b, 0, h / 2 - 0.35, -back / 2, a * 2, h + 0.9, back, 0.02);
  b.use('timber', o.trim);
  for (const side of [-1, 1]) box(b, side * (a - 0.05), h / 2 - 0.2, 0.01, 0.13, h + 0.6, 0.1, 0.02);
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
