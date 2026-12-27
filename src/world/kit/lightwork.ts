import type { Vec3 } from '../../contracts';
import type { Site } from '../site';
import { lastingWire, type Point2 } from './shapes';

/**
 * Figures made of light: a curve or an outline goes in, thin white wire and evenly spaced sparks come out. Every length
 * here is in the units of the builder, so a figure can be scaled as a whole.
 */

/** One colour, or a colour for every light by its number, its place along the path (0..1) and its angle round it. */
export type Tint = string | ((i: number, t: number, angle: number) => string);

export interface Strand {
  /** Distance between two lights. */
  every?: number;
  size?: number;
  /** Radius of the wire, 0 for none. */
  wire?: number;
  closed?: boolean;
  gain?: number;
}

export interface Limb extends Strand {
  /** Distance between two turns of the string. */
  pitch?: number;
  /** Depth of the limb relative to its height. */
  oval?: number;
  /** Leaves lights out, for example where a face needs room. */
  skip?: (p: Vec3) => boolean;
}

/** Where a figure is built: a street, or a room. */
export type LightSite = Pick<Site, 'b' | 'spark'>;

const WIRE = '#dfe5ee';
/** Lights on a string are points with air between them: seen from close by they must never melt into one surface. */
const FINE = 0.6, AIR = 1.3;
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const unit = (v: Vec3): Vec3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** Whether a point lies inside a closed outline. */
export function inside(outline: readonly Point2[], x: number, y: number): boolean {
  let hit = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [xi, yi] = outline[i], [xj, yj] = outline[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

export class LightWork {
  private n = 0;

  /** `awake` is the share of the lights that burn before the restoration. */
  constructor(readonly site: LightSite, private readonly size = 0.024, private readonly awake = 0.85) {}

  /** A single light. */
  dot(p: Vec3, color: string, size = this.size, gain = 1): void {
    // Larger figures need larger lights, but not in the same measure, or they lose their fine drawing.
    this.site.spark(p[0], p[1], p[2], color, size * this.site.b.scale ** 0.6, { awake: this.awake, gain });
  }

  private tint(color: Tint, t: number, angle = 0): string {
    return typeof color === 'string' ? color : color(this.n, t, angle);
  }

  /**
   * The wire hides the halos of the lights behind it. That is what draws a figure out of points instead of one soft glow,
   * so it stays in every level: without it a figure would change its whole look on the way to it.
   */
  private wire(path: readonly Vec3[], radius: number, closed = false): void {
    if (!radius) return;
    const { b } = this.site;
    b.use('paint', WIRE);
    lastingWire(b, path, radius, closed);
  }

  /** Lights in a row along a path. */
  line(path: readonly Vec3[], color: Tint, { every = 0.06, size, wire = 0.007, closed = false, gain }: Strand = {}): void {
    this.wire(path, wire, closed);
    if (gain === 0) return;
    // The lights sit around the wire, or it would hide them.
    const off = wire ? wire + 0.004 : 0;
    const around = (p: Vec3, a: number): Vec3 => [p[0] + Math.cos(a) * off, p[1] + Math.sin(a) * off, p[2] + Math.cos(a * 1.7) * off];
    const points = closed ? [...path, path[0]] : path;
    let total = 0;
    for (let i = 1; i < points.length; i++) total += Math.hypot(...sub(points[i], points[i - 1]));
    if (total < 1e-4) return;
    // A whole number of steps, so that both ends of a line carry a light.
    const count = Math.max(1, Math.round(total / (every * 1.2))), step = total / count;
    let next = 0, gone = 0, left = closed ? count : count + 1;
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i], l = Math.hypot(...sub(q, p));
      for (; left > 0 && next <= l + 1e-6; next += step, left--, this.n++) this.dot(around(mix(p, q, l ? Math.min(1, next / l) : 0), this.n * 2.4),this.tint(color, (gone + next) / total), (size ?? this.size) * FINE, gain);
      next -= l;
      gone += l;
    }
  }

  /** A string wound round something with a thickness: body, neck, leg, scarf, stick. */
  limb(path: readonly Vec3[], radius: (t: number) => number, color: Tint, { every = 0.06, pitch = 0.075, size, wire = 0.0055, oval = 1, gain, skip }: Limb = {}): void {
    const lengths = [0];
    for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(...sub(path[i], path[i - 1])));
    const total = lengths[lengths.length - 1];
    // Frames that do not twist, carried along the path.
    const start = unit(sub(path[1], path[0]));
    let side = unit(cross(Math.abs(start[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], start));
    const frames = path.map((_, i) => {
      const t = unit(sub(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)])), d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2];
      side = unit([side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d]);
      return { side, up: cross(t, side) };
    });
    let k = 1;
    const at = (s: number, a: number): Vec3 => {
      while (k > 1 && lengths[k - 1] > s) k--;
      while (k < path.length - 1 && lengths[k] < s) k++;
      const f = (s - lengths[k - 1]) / (lengths[k] - lengths[k - 1] || 1), p = mix(path[k - 1], path[k], f), r = radius(s / total);
      const x = mix(frames[k - 1].side, frames[k].side, f), y = mix(frames[k - 1].up, frames[k].up, f), c = Math.cos(a) * r * oval, u = Math.sin(a) * r;
      return [p[0] + x[0] * c + y[0] * u, p[1] + x[1] * c + y[1] * u, p[2] + x[2] * c + y[2] * u];
    };
    const climb = (pitch * AIR) / (Math.PI * 2);
    const first = this.n * 0.7;
    for (let s = 0, a = first; s <= total; ) {
      const t = s / total, p = at(s, a);
      if (!skip?.(p)) this.dot(p, this.tint(color, t, a), (size ?? this.size) * FINE, gain);
      this.n++;
      const turn = (every * AIR) / Math.hypot(Math.max(0.012, radius(t)), climb);
      a += turn;
      s += turn * climb;
    }
    if (!wire) return;
    const winding: Vec3[] = [];
    for (let s = 0, a = first; s <= total; a += 0.7, s += 0.7 * climb) winding.push(at(s, a));
    this.wire(winding, wire);
    // Ribs along the limb hold the string.
    for (let i = 0; i < 4; i++) this.wire(Array.from({ length: 7 }, (_, j) => at((total * j) / 6,i * Math.PI / 2 + 0.4)), wire * 1.25);
  }

  /** A net of lights over a flat shape in the XY plane at depth `z`. */
  net(outline: readonly Point2[], z: number | ((x: number, y: number) => number), color: Tint, { every: gap = 0.085, size, gain }: Strand = {}): void {
    const every = gap * AIR;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of outline) {
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    for (let y = y0 + every * 0.5, row = 0; y < y1; y += every * 0.87, row++) {
      for (let x = x0 + every * (row % 2 ? 0.25 : 0.75); x < x1; x += every) {
        if (!inside(outline, x, y)) continue;
        this.dot([x, y, typeof z === 'number' ? z : z(x, y)], this.tint(color, (y - y0) / (y1 - y0)), (size ?? this.size) * FINE, gain);
        this.n++;
      }
    }
  }
}
