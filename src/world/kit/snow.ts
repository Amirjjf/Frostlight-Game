import { template, type Builder } from './builder';
import { noise2, steps } from './math';
import { surface } from './shapes';

export const SNOW = '#eef3fb';

/** One grid line of a snow layer: position along an axis and share of the full thickness there. */
export interface SnowLine {
  p: number;
  k: number;
}

/** Grid lines for a rounded lip that hangs `over` metres past both ends and curls slightly under. */
export function snowLines(from: number, to: number, thickness: number, over: number, step: number): SnowLine[] {
  const width = to - from;
  // Sills, lintels and shutters are seen as thin rolls: five lines describe those well.
  if (width < 0.24) {
    const mid = (from + to) / 2;
    return [{ p: from - over * 0.6, k: -0.16 }, { p: from - over, k: 0.35 }, { p: mid, k: 1 }, { p: to + over, k: 0.35 }, { p: to + over * 0.6, k: -0.16 }];
  }
  if (thickness < 0.135) {
    const inset = Math.min(thickness * 0.7, width * 0.2);
    const inner = steps(from + inset, to - inset, Math.max(step, 0.34)).map((p) => ({ p, k: 1 }));
    return [{ p: from - over * 0.6, k: -0.16 }, { p: from - over, k: 0.4 }, ...inner, { p: to + over, k: 0.4 }, { p: to + over * 0.6, k: -0.16 }];
  }
  const r = Math.min(thickness * 0.8, width * 0.3);
  const edge = (at: number, dir: 1 | -1): SnowLine[] => [
    { p: at - dir * over * 0.4, k: -0.16 },
    { p: at - dir * over, k: 0.24 },
    { p: at - dir * over * 0.62, k: 0.68 },
    { p: at + dir * r * 0.5, k: 0.95 },
  ];
  const inner = steps(from + r * 1.3, to - r * 1.3, step).map((p) => ({ p, k: 1 }));
  return [...edge(from, 1), ...inner, ...edge(to, -1).reverse()];
}

export interface PadOptions {
  over?: number;
  step?: number;
  /** Unevenness, 0..1. */
  rough?: number;
  seed?: number;
  /** Extra height by position, for drifts. */
  drift?: (x: number, z: number) => number;
}

/** Pillow of snow resting on a rectangular top centred on the origin. */
export function snowPad(b: Builder, width: number, depth: number, thickness: number, options: PadOptions = {}): void {
  const { over = Math.min(0.05, thickness * 0.45), rough = 0.35, seed = 0, drift } = options;
  const step = options.step ?? 0.3;
  const xs = snowLines(-width / 2, width / 2, thickness, over, step);
  const zs = snowLines(-depth / 2, depth / 2, thickness, over, step);
  const corner = Math.min(width, depth) * 0.16;
  b.use('snow', SNOW);
  surface(b, xs.length, zs.length, (i, j, out) => {
    // Rows run from front to back so that columns x rows points up.
    const a = xs[i], c = zs[zs.length - 1 - j];
    const k = Math.min(a.k, c.k) < 0 ? Math.min(a.k, c.k) : a.k * c.k;
    const nearX = Math.max(0, 1 - (width / 2 + over - Math.abs(a.p)) / (corner + over));
    const nearZ = Math.max(0, 1 - (depth / 2 + over - Math.abs(c.p)) / (corner + over));
    const round = nearX * nearZ * corner * 0.55;
    const bump = k > 0 ? 1 + (noise2(a.p * 2.1 + seed * 3.3, c.p * 2.1, 11) - 0.5) * 2 * rough : 1;
    out[0] = a.p - Math.sign(a.p) * round;
    out[1] = thickness * k * bump + (drift && k > 0 ? drift(a.p, c.p) * k : 0);
    out[2] = c.p - Math.sign(c.p) * round;
  }, { coarse: true });
}

/** Low mound that fades into the ground, for drifts against walls, posts and props. */
export function snowMound(b: Builder, rx: number, rz: number, height: number, seed = 0, rings = 5, segments = 14): void {
  b.use('snow', SNOW);
  surface(b, segments + 1, rings + 1, (i, j, out) => {
    const angle = (i / segments) * Math.PI * 2;
    const t = 1 - j / rings;
    const wobble = 0.82 + 0.36 * noise2(Math.cos(angle) * 1.4 + seed, Math.sin(angle) * 1.4, 5);
    const r = t * wobble;
    out[0] = Math.sin(angle) * rx * r;
    out[1] = height * (Math.cos(t * Math.PI) * 0.5 + 0.5) - 0.03 * t;
    out[2] = Math.cos(angle) * rz * r;
  }, { wrap: true, coarse: true });
}

/** Rounded lump of radius one, for clods beside shovelled walks. */
export const cushionModel = (segments: number, rows: number, seed: number) =>
  template((b) => {
    b.use('snow', SNOW);
    surface(b, segments + 1, rows + 1, (i, j, out) => {
      const a = (i / segments) * Math.PI * 2, polar = (1 - j / rows) * Math.PI * 0.62;
      const r = 0.8 + 0.4 * noise2(Math.sin(a) * Math.sin(polar) * 1.6 + seed, Math.cos(a) * Math.sin(polar) * 1.6 + Math.cos(polar), 6);
      out[0] = Math.sin(a) * Math.sin(polar) * r;
      out[1] = 0.3 + Math.cos(polar) * r * 0.8;
      out[2] = Math.cos(a) * Math.sin(polar) * r;
    }, { wrap: true });
  });

/** Snow on a round top: posts, barrels, lamp hats. Origin at the centre of the top. */
export function snowDome(b: Builder, radius: number, height: number, seed = 0, segments = 12, over = 0.03): void {
  b.use('snow', SNOW);
  const profile = [[0.86, -0.1], [1, 0.12], [0.985, 0.32], [0.91, 0.53], [0.76, 0.74], [0.54, 0.9], [0.28, 0.98], [0, 1]] as const;
  surface(b, segments + 1, profile.length, (i, j, out) => {
    const angle = (i / segments) * Math.PI * 2;
    const [r, y] = profile[j];
    // One broad swell only: finer noise would run down the sides as ridges.
    const wobble = 1 + (noise2(Math.sin(angle) * 0.9 + seed, Math.cos(angle) * 0.9, 3) - 0.5) * 0.2;
    out[0] = Math.sin(angle) * r * (radius + over) * wobble;
    // All columns meet at the crown, so the height has to agree there.
    out[1] = y * height * (1 + (wobble - 1) * 0.8 * r);
    out[2] = Math.cos(angle) * r * (radius + over) * wobble;
  }, { wrap: true, coarse: true });
}
