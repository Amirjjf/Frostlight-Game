import { ShapeUtils, Vector2 } from 'three';
import type { Vec3 } from '../../contracts';
import { CLOSE, FAR, MID, NEAR, type Builder } from './builder';

/**
 * Basic shapes. Rules shared by all of them: hard edges get a bevel whose normals blend between the
 * two faces, and UVs are metres with U running along the grain (the length of a beam or plank).
 * Every shape also describes itself for the distance: fewer sides, no bevels, or nothing at all.
 */

/** Parts below this extent in metres vanish from the distant version. */
const SMALL = 0.16;

/** How far in metres the outline of the middle and of the distant version may leave the true one: about a pixel each. */
const MID_ERROR = 0.011;
const FAR_ERROR = 0.05;

export type Point2 = readonly [number, number];

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export interface BeamOptions {
  bevel?: number;
  /** Extra rings along the length, needed for bends and for smooth occlusion. */
  seg?: number;
  /** Sideways bow in metres along the up direction. */
  bend?: number;
  up?: Vec3;
  /** Size factor at the far end. */
  taper?: number;
  /** Texture offset so that neighbouring beams differ. */
  grain?: number;
  /** Bevelled ends by default; `none` for ends that vanish in other parts, `flat` for hidden corners. */
  ends?: 'bevel' | 'flat' | 'none';
  /** Lies half sunk on a wall in the XY plane, so that nobody ever sees its back. */
  sunk?: boolean;
}

/** Glazing bar or trim on a wall in the XY plane: a front and two slanted sides, six triangles. */
export function bar(b: Builder, x0: number, y0: number, x1: number, y1: number, width: number, z0: number, z1: number): void {
  const l = Math.hypot(x1 - x0, y1 - y0) || 1;
  const ax = (x1 - x0) / l, ay = (y1 - y0) / l;
  const sx = ay, sy = -ax;
  const h = width / 2, inner = h - Math.min(0.012, h * 0.45);
  const row = (x: number, y: number, u: number) => [
    b.v(x + sx * h, y + sy * h, z0, sx, sy, 0.25, u, 0), b.v(x + sx * inner, y + sy * inner, z1, sx * 0.35, sy * 0.35, 1, u, h - inner),
    b.v(x - sx * inner, y - sy * inner, z1, -sx * 0.35, -sy * 0.35, 1, u, h + inner), b.v(x - sx * h, y - sy * h, z0, -sx, -sy, 0.25, u, width),
  ];
  const p = row(x0, y0, x0 + y0), q = row(x1, y1, x0 + y0 + l);
  // Whole in the distance as well: without its sides a bar loses half its width, and windows change when they come near.
  for (let i = 0; i < 3; i++) b.quad(p[i], q[i], q[i + 1], p[i + 1]);
}

/** Raised block on a wall in the XY plane, chamfered towards the front, without a back: ten triangles. */
export function pad(b: Builder, cx: number, cy: number, w: number, h: number, z0: number, z1: number, bevel = 0.018): void {
  const c = Math.min(bevel, w * 0.3, h * 0.3);
  const swap = h > w;
  const ring = (x: number, y: number, z: number, side: number, front: number) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => {
      const px = cx + i * x, py = cy + j * y;
      return b.v(px, py, z, i * side, j * side, front, swap ? py : px, swap ? px : py);
    });
  const outer = ring(w / 2, h / 2, z0, 1, 0.35), inner = ring(w / 2 - c, h / 2 - c, z1, 0.16, 1);
  b.quad(inner[0], inner[1], inner[2], inner[3]);
  b.only(CLOSE, () => {
    for (let i = 0; i < 4; i++) {
      const n = (i + 1) % 4;
      b.quad(outer[i], outer[n], inner[n], inner[i]);
    }
  });
}

/** Rectangular beam with bevelled edges and ends. `w` is across, `h` is along `up`. */
export function beam(b: Builder, from: Vec3, to: Vec3, w: number, h: number, options: BeamOptions = {}): void {
  const thick = Math.max(w, h);
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  // A long thin batten vanishes as well, not only a short one.
  b.sized(Math.min(Math.max(length, thick), thick * 3.6), SMALL, () => beamShape(b, from, to, w, h, options));
}

function beamShape(b: Builder, from: Vec3, to: Vec3, w: number, h: number, options: BeamOptions): void {
  const { bend = 0, taper = 1 } = options;
  const c = Math.min(options.bevel ?? 0.014, w * 0.45, h * 0.45);
  const axis = sub(to, from);
  const length = Math.hypot(axis[0], axis[1], axis[2]);
  if (length < 1e-4) return;
  const a = norm(axis);
  let up = options.up ?? ([0, 1, 0] as Vec3);
  if (Math.abs(a[0] * up[0] + a[1] * up[1] + a[2] * up[2]) > 0.98) up = [0, 0, 1];
  if (Math.abs(a[0] * up[0] + a[1] * up[1] + a[2] * up[2]) > 0.98) up = [1, 0, 0];
  const s = norm(cross(up, a));
  const u = cross(a, s);
  const seg = Math.max(1, options.seg ?? (bend ? 4 : 1));
  const grain = options.grain ?? (from[0] * 3.7 + from[1] * 5.3 + from[2] * 2.9);
  const ends = options.ends ?? 'bevel';
  const endInset = ends === 'bevel' ? Math.min(c, length * 0.3) : 0;
  const rings: number[][] = [];
  const put = (t: number, side: number, rise: number, n: Vec3, v: number) => {
    const lift = rise + bend * 4 * t * (1 - t);
    const d = t * length;
    return b.v(
      from[0] + a[0] * d + s[0] * side + u[0] * lift,
      from[1] + a[1] * d + s[1] * side + u[1] * lift,
      from[2] + a[2] * d + s[2] * side + u[2] * lift,
      n[0], n[1], n[2], d + grain, v + grain,
    );
  };
  const back: Vec3 = [-s[0], -s[1], -s[2]];
  const down: Vec3 = [-u[0], -u[1], -u[2]];
  for (let i = 0; i <= seg; i++) {
    const d = i === 0 ? endInset : i === seg ? length - endInset : (length * i) / seg;
    const t = d / length;
    const k = 1 + (taper - 1) * t;
    const W = (w / 2) * k, H = (h / 2) * k;
    rings.push([
      put(t, W, -H + c, s, 0), put(t, W, H - c, s, h),
      put(t, W - c, H, u, h + c), put(t, -W + c, H, u, h + w),
      put(t, -W, H - c, back, h + w), put(t, -W, -H + c, back, 2 * h + w),
      put(t, -W + c, -H, down, 2 * h + w), put(t, W - c, -H, down, 2 * h + 2 * w),
    ]);
  }
  // The face towards the wall and the bevels beside it, in the order of the ring.
  const buried = options.sunk && Math.abs(s[2]) > 0.9 ? (s[2] > 0 ? 4 : 0) : null;
  const hidden = (k: number) => buried !== null && (k === buried || k === (buried + 1) % 8 || k === (buried + 7) % 8);
  const skin = (step: number) => {
    for (let i = 0; i < seg; i += step) {
      const p = rings[i], q = rings[i + step];
      for (let k = 0; k < 8; k++) if (!hidden(k)) b.quad(p[k], p[(k + 1) % 8], q[(k + 1) % 8], q[k]);
    }
  };
  const full = () => {
    skin(1);
    if (ends !== 'none') caps();
  };
  // Large blocks keep their form; slender parts lose their rings and bevels step by step.
  const step = Math.abs(bend) * b.scale > MID_ERROR ? 1 : seg;
  if (Math.max(w, h) > 0.5) full();
  else {
    b.only(NEAR, full);
    b.only(MID, () => {
      skin(step);
      if (ends === 'flat') caps();
      else if (ends === 'bevel') {
        for (const end of [0, 1]) {
          const k = end ? taper : 1, W = (w / 2) * k, H = (h / 2) * k, n: Vec3 = end ? a : [-a[0], -a[1], -a[2]], t = end ? 1 - endInset / length : endInset / length;
          const p = put(t, W, -H, n, 0), q = put(t, W, H, n, h), r = put(t, -W, H, n, h), o = put(t, -W, -H, n, 0);
          if (end) b.quad(p, q, r, o);
          else b.quad(o, r, q, p);
        }
      }
    });
    b.only(FAR, () => {
      const step = Math.abs(bend) * b.scale > FAR_ERROR ? 1 : seg;
      for (let i = 0; i < seg; i += step) {
        const p = rings[i], q = rings[i + step];
        for (let k = 1; k < 8; k += 2) if (buried === null || k !== (buried + 7) % 8) b.quad(p[k], p[(k + 2) % 8], q[(k + 2) % 8], q[k]);
      }
      if (ends === 'none') return;
      const p = rings[0], q = rings[seg];
      b.quad(p[7], p[5], p[3], p[1]);
      b.quad(q[1], q[3], q[5], q[7]);
    });
  }

  function caps() {
  for (const end of [0, 1]) {
    if (ends === 'flat') {
      const n: Vec3 = end ? a : [-a[0], -a[1], -a[2]];
      const W = (w / 2) * (end ? taper : 1), H = (h / 2) * (end ? taper : 1);
      const cap = [put(end, W, -H, n, 0), put(end, W, H, n, h), put(end, -W, H, n, h), put(end, -W, -H, n, 0)];
      if (end) b.quad(cap[0], cap[1], cap[2], cap[3]);
      else b.quad(cap[3], cap[2], cap[1], cap[0]);
      continue;
    }
    const k = end ? taper : 1;
    const W = (w / 2) * k - c, H = (h / 2) * k - c;
    const n: Vec3 = end ? a : [-a[0], -a[1], -a[2]];
    const ring = rings[end ? seg : 0];
    const cap = [put(end, W, -H, n, 0), put(end, W, H, n, h), put(end, -W, H, n, h), put(end, -W, -H, n, 0)];
    if (end) {
      b.quad(cap[0], cap[1], cap[2], cap[3]);
      for (let j = 0; j < 4; j++) {
        const next = (j + 1) % 4;
        b.quad(ring[j * 2], ring[j * 2 + 1], cap[next], cap[j]);
        b.tri(ring[j * 2 + 1], ring[(j * 2 + 2) % 8], cap[next]);
      }
    } else {
      b.quad(cap[3], cap[2], cap[1], cap[0]);
      for (let j = 0; j < 4; j++) {
        const next = (j + 1) % 4;
        b.quad(cap[j], cap[next], ring[j * 2 + 1], ring[j * 2]);
        b.tri(cap[next], ring[(j * 2 + 2) % 8], ring[j * 2 + 1]);
      }
    }
  }
  }
}

/** Bevelled box by centre and size. The grain follows the longest side. */
export function box(b: Builder, cx: number, cy: number, cz: number, sx: number, sy: number, sz: number, bevel = 0.014, seg = 1, ends: BeamOptions['ends'] = 'bevel'): void {
  if (sx >= sy && sx >= sz) beam(b, [cx - sx / 2, cy, cz], [cx + sx / 2, cy, cz], sz, sy, { bevel, seg, ends, up: [0, 1, 0] });
  else if (sy >= sz) beam(b, [cx, cy - sy / 2, cz], [cx, cy + sy / 2, cz], sx, sz, { bevel, seg, ends, up: [0, 0, 1] });
  else beam(b, [cx, cy, cz - sz / 2], [cx, cy, cz + sz / 2], sx, sy, { bevel, seg, ends, up: [0, 1, 0] });
}

/** Smooth curve through points. */
export function curve(points: readonly Vec3[], perSpan = 6, closed = false): Vec3[] {
  const out: Vec3[] = [];
  const n = points.length;
  const spans = closed ? n : n - 1;
  const get = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < spans; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let k = 0; k < perSpan; k++) {
      const t = k / perSpan;
      const f = (j: 0 | 1 | 2) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t);
      out.push([f(0), f(1), f(2)]);
    }
  }
  if (!closed) out.push(points[n - 1]);
  return out;
}

/** Hanging line between two points. */
export function hang(from: Vec3, to: Vec3, sag: number, segments: number): Vec3[] {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = i / segments;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t];
  });
}

/** Round tube along points. `radius` may vary with 0..1 along the path. */
export function tube(b: Builder, path: readonly Vec3[], radius: number | ((t: number) => number), sides = 6, closed = false): void {
  if (path.length < 2) return;
  const radiusAt = typeof radius === 'number' ? () => radius : radius;
  // Thin wires disappear first.
  b.sized(Math.max(radiusAt(0), radiusAt(0.5), radiusAt(1)), 0.022, () => tubeShape(b, path, radiusAt, sides, closed));
}

/**
 * Three-sided wire that stays in every level, however thin it is. The coarse one, less than a pixel thick, takes every
 * second point of the path and two of the three sides: a third of the triangles on the same way.
 */
export function lastingWire(b: Builder, path: readonly Vec3[], radius: number, closed = false): void {
  if (path.length > 1) tubeShape(b, path, () => radius, 3, closed, true);
}

function tubeShape(b: Builder, path: readonly Vec3[], radiusAt: (t: number) => number, sides: number, closed: boolean, leanFar = false): void {
  const n = path.length;
  let normal: Vec3 | null = null;
  let along = 0;
  const rings: number[][] = [];
  const count = closed ? n + 1 : n;
  let lastTangent: Vec3 = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const p = path[i % n];
    const before = closed ? path[(i - 1 + n) % n] : path[Math.max(0, i - 1)];
    const after = closed ? path[(i + 1) % n] : path[Math.min(n - 1, i + 1)];
    const t = norm(sub(after, before));
    lastTangent = t;
    if (!normal) normal = norm(cross(Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t));
    const d = normal[0] * t[0] + normal[1] * t[1] + normal[2] * t[2];
    normal = norm([normal[0] - t[0] * d, normal[1] - t[1] * d, normal[2] - t[2] * d]);
    const other = cross(t, normal);
    if (i > 0) along += Math.hypot(...sub(p, path[(i - 1) % n]));
    const r = radiusAt(i / (count - 1));
    const ring: number[] = [];
    for (let k = 0; k <= sides; k++) {
      const angle = (k / sides) * Math.PI * 2;
      const c = Math.cos(angle), s = Math.sin(angle);
      const nx = normal[0] * c + other[0] * s, ny = normal[1] * c + other[1] * s, nz = normal[2] * c + other[2] * s;
      ring.push(b.v(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, along, angle * r));
    }
    rings.push(ring);
  }
  const skin = (step: number) => {
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < sides; k += step) {
        const m = Math.min(sides, k + step);
        b.quad(rings[i][k], rings[i][m], rings[i + 1][m], rings[i + 1][k]);
      }
    }
  };
  if (leanFar) {
    b.only(CLOSE, () => skin(1));
    b.only(FAR, () => {
      for (let i = 0; i < rings.length - 1; i += 2) {
        const next = rings[Math.min(rings.length - 1, i + 2)];
        for (let k = 0; k < 2; k++) b.quad(rings[i][k], rings[i][k + 1], next[k + 1], next[k]);
      }
    });
  } else if (sides < 5) skin(1);
  else {
    const thick = Math.max(radiusAt(0), radiusAt(0.5), radiusAt(1)) * b.scale, coarse = thick * (1 - Math.cos((Math.PI * 2) / sides));
    b.only(coarse > MID_ERROR ? CLOSE : NEAR, () => skin(1));
    b.only(coarse > MID_ERROR ? FAR : FAR | MID, () => skin(2));
  }
  if (closed) return;
  const first = norm(sub(path[0], path[1]));
  const start = b.v(...path[0], ...first, 0, 0);
  const finish = b.v(...path[n - 1], ...lastTangent, along, 0);
  const last = rings[rings.length - 1];
  for (let k = 0; k < sides; k++) {
    b.tri(start, rings[0][k + 1], rings[0][k]);
    b.tri(finish, last[k], last[k + 1]);
  }
}

export interface LatheOptions {
  segments?: number;
  /** Angle in radians above which a profile corner stays sharp. */
  crease?: number;
  /** Depth relative to width, for oval shapes. */
  oval?: number;
  /** U runs up the profile instead of around it. */
  grainUp?: boolean;
  /** Radius multiplier by angle and height, for organic shapes. */
  shape?: (angle: number, y: number) => number;
  /** Part of the full turn, starting at +Z and running towards +X. */
  from?: number;
  to?: number;
  /** Flat sides instead of a round body: bays, posts, lanterns. */
  facets?: boolean;
}

/** Turned shape around Y. The profile runs from bottom to top on the outside. */
export function lathe(b: Builder, profile: readonly Point2[], options: LatheOptions = {}): void {
  let extent = 0;
  for (const [r, y] of profile) extent = Math.max(extent, r * 2, Math.abs(y - profile[0][1]));
  b.sized(extent, SMALL, () => latheShape(b, profile, options));
}

function latheShape(b: Builder, profile: readonly Point2[], options: LatheOptions): void {
  const { segments = 12, crease = 0.6, oval = 1, grainUp = false, shape, from = 0, to = Math.PI * 2 } = options;
  const rows: { r: number; y: number; nr: number; ny: number; v: number; joined: boolean }[] = [];
  let length = 0;
  const slope = (i: number): Point2 => {
    const dr = profile[i + 1][0] - profile[i][0];
    const dy = profile[i + 1][1] - profile[i][1];
    const l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l];
  };
  for (let i = 0; i < profile.length; i++) {
    const [r, y] = profile[i];
    if (i > 0) length += Math.hypot(r - profile[i - 1][0], y - profile[i - 1][1]);
    const before = i > 0 ? slope(i - 1) : null;
    const after = i < profile.length - 1 ? slope(i) : null;
    if (before && after) {
      const dot = Math.min(1, before[0] * after[0] + before[1] * after[1]);
      if (Math.acos(dot) > crease) {
        rows.push({ r, y, nr: before[0], ny: before[1], v: length, joined: true });
        rows.push({ r, y, nr: after[0], ny: after[1], v: length, joined: false });
      } else rows.push({ r, y, nr: before[0] + after[0], ny: before[1] + after[1], v: length, joined: true });
    } else {
      const n = before ?? after ?? [1, 0];
      rows.push({ r, y, nr: n[0], ny: n[1], v: length, joined: i > 0 });
    }
  }
  if (options.facets) {
    for (let k = 0; k < segments; k++) {
      const a0 = from + ((to - from) * k) / segments, a1 = from + ((to - from) * (k + 1)) / segments;
      const mid = (a0 + a1) / 2;
      const s = Math.sin(mid), c = Math.cos(mid) / oval;
      let last: [number, number] | null = null;
      for (const row of rows) {
        const width = row.r * 2 * Math.sin((a1 - a0) / 2);
        const pair = [a0, a1].map((a, side) =>
          b.v(Math.sin(a) * row.r, row.y, Math.cos(a) * row.r * oval, s * row.nr, row.ny, c * row.nr, grainUp ? row.v : side * width, grainUp ? side * width : row.v),
        ) as [number, number];
        if (last && row.joined) b.quad(last[0], last[1], pair[1], pair[0]);
        last = pair;
      }
    }
    return;
  }
  // Half the sides are enough where the outline then stays within a pixel.
  const widest = Math.max(...profile.map(([r]) => r)) * b.scale, half = widest * (1 - Math.cos((to - from) / segments));
  const every = shape ? CLOSE : half > MID_ERROR ? (half > FAR_ERROR ? CLOSE | FAR : CLOSE) : NEAR;
  let previous: number[] | null = null, lastRadius = 1;
  const circle = Array.from({ length: segments + 1 }, (_, k) => {
    const angle = from + ((to - from) * k) / segments;
    return { angle, s: Math.sin(angle), c: Math.cos(angle) };
  });
  for (const row of rows) {
    const ring: number[] = [];
    for (const { angle, s, c } of circle) {
      const r = row.r * (shape ? shape(angle, row.y) : 1);
      const around = angle * Math.max(row.r, 0.05);
      ring.push(b.v(s * r, row.y, c * r * oval, s * row.nr, row.ny, (c * row.nr) / oval, grainUp ? row.v : around, grainUp ? around : row.v));
    }
    if (previous && row.joined) {
      const low = previous, flat = !lastRadius;
      const band = (step: number) => {
        for (let k = 0; k < segments; k += step) {
          const m = Math.min(segments, k + step);
          // Rows without radius are a single point and need one triangle instead of two.
          if (!flat) b.tri(low[k], low[m], ring[m]);
          if (row.r) b.tri(low[k], ring[m], ring[k]);
        }
      };
      if (segments < 7) band(1);
      else {
        b.only(every, () => band(1));
        b.only((CLOSE | FAR) & ~every, () => band(2));
      }
    }
    previous = ring;
    lastRadius = row.r;
  }
}

/** Flat round plate at height `z`, facing +Z. */
export function disc(b: Builder, r: number, z: number, segments = 44): void {
  const center = b.v(0, 0, z, 0, 0, 1, 0, 0);
  const rim = Array.from({ length: segments }, (_, i) => {
    const x = Math.cos((i / segments) * Math.PI * 2) * r, y = Math.sin((i / segments) * Math.PI * 2) * r;
    return b.v(x, y, z, 0, 0, 1, x, y);
  });
  rim.forEach((id, i) => b.tri(center, id, rim[(i + 1) % segments]));
}

/** Ball with optional squash. */
export function ball(b: Builder, x: number, y: number, z: number, r: number, segments = 10, rows = 6, squash = 1): void {
  const profile: Point2[] = [];
  for (let i = 0; i <= rows; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / rows;
    profile.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * squash]);
  }
  b.at({ x, y, z }, () => lathe(b, profile, { segments, crease: 9 }));
}

/** Flat outline (counter-clockwise, in XY) with thickness around z = 0 and bevelled edges. */
export function extrude(b: Builder, outline: readonly Point2[], depth: number, bevel = 0.012, back = true): void {
  const n = outline.length;
  const edges: Point2[] = outline.map((p, i) => {
    const q = outline[(i + 1) % n];
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
  const inner: Point2[] = outline.map((p, i) => {
    const e = edges[(i - 1 + n) % n], f = edges[i];
    const k = Math.min(2, 1 / Math.max(0.3, 1 + e[0] * f[0] + e[1] * f[1])) * bevel;
    return [p[0] - (e[0] + f[0]) * k, p[1] - (e[1] + f[1]) * k];
  });
  const faces = ShapeUtils.triangulateShape(inner.map(([x, y]) => new Vector2(x, y)), []);
  const half = depth / 2;
  for (const side of back ? [1, -1] : [1]) {
    const cap = inner.map(([x, y]) => b.v(x, y, half * side, 0, 0, side, x, y));
    for (const [i, j, k] of faces) {
      const [p, q, r] = [inner[i], inner[j], inner[k]];
      const ccw = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0;
      if (ccw === side > 0) b.tri(cap[i], cap[j], cap[k]);
      else b.tri(cap[i], cap[k], cap[j]);
    }
    let along = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const e = edges[i];
      const blend = (o: Point2): Point2 => (e[0] * o[0] + e[1] * o[1] > 0.75 ? [e[0] + o[0], e[1] + o[1]] : e);
      const n0 = blend(edges[(i - 1 + n) % n]), n1 = blend(edges[j]);
      const [p, q] = [outline[i], outline[j]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const z = (half - bevel) * side;
      const p0 = b.v(p[0], p[1], z, n0[0], n0[1], 0, along, z);
      const q0 = b.v(q[0], q[1], z, n1[0], n1[1], 0, along + l, z);
      if (side > 0) b.quad(p0, q0, cap[j], cap[i]);
      else b.quad(q0, p0, cap[i], cap[j]);
      if (side > 0) {
        const p1 = b.v(p[0], p[1], -half + (back ? bevel : 0), n0[0], n0[1], 0, along, -half);
        const q1 = b.v(q[0], q[1], -half + (back ? bevel : 0), n1[0], n1[1], 0, along + l, -half);
        b.quad(p1, q1, q0, p0);
      }
      along += l;
    }
  }
}

/** Circle or arc outline points, counter-clockwise. */
export function arc(cx: number, cy: number, r: number, from: number, to: number, segments: number, ry = r): Point2[] {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / segments;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry] as const;
  });
}

export interface Hole {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface WallOptions {
  /** Upper edge by x, for gables. */
  top?: (x: number) => number;
  holes?: readonly Hole[];
  /** Extra vertical grid lines, such as the gable apex. */
  lines?: readonly number[];
  cell?: number;
  /** Surface unevenness in metres. */
  bump?: (x: number, y: number) => number;
  shade?: (x: number, y: number) => number;
}

/** Wall in the XY plane facing +Z, with openings and an optional sloped top. */
export function wall(b: Builder, x0: number, x1: number, y0: number, y1: number, options: WallOptions = {}): void {
  const { top, holes = [], cell = 0.6, bump, shade } = options;
  const line = (lo: number, hi: number, fixed: number[]) => {
    const marks = [lo, hi, ...fixed.filter((v) => v > lo + 0.01 && v < hi - 0.01)].sort((p, q) => p - q);
    const out = [marks[0]];
    for (let i = 1; i < marks.length; i++) {
      const from = marks[i - 1], to = marks[i];
      if (to - from < 0.0005) continue;
      const n = Math.max(1, Math.round((to - from) / cell));
      for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n);
    }
    return out;
  };
  const xs = line(x0, x1, [...holes.flatMap((h) => [h.x0, h.x1]), ...(options.lines ?? [])]);
  const ys = line(y0, y1, holes.flatMap((h) => [h.y0, h.y1]));
  const ids: number[][] = ys.map((y) =>
    xs.map((x) => {
      const py = top ? Math.min(y, Math.max(y0, top(x))) : y;
      return b.v(x, py, bump ? bump(x, py) : 0, 0, 0, 1, x, py, shade ? shade(x, py) : 1);
    }),
  );
  for (let j = 0; j < ys.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      if (holes.some((h) => cx > h.x0 && cx < h.x1 && cy > h.y0 && cy < h.y1)) continue;
      if (top) {
        const left = top(xs[i]) - ys[j], right = top(xs[i + 1]) - ys[j];
        if (left <= 0.001 && right <= 0.001) continue;
      }
      b.quad(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]);
    }
  }
}

/**
 * Smooth surface over a grid. `point` writes the position of column i, row j.
 * The front side is where (next column) x (next row) points.
 */
export function surface(
  b: Builder,
  columns: number,
  rows: number,
  point: (i: number, j: number, out: number[]) => void,
  options: {
    shade?: (i: number, j: number) => number;
    /** Sets the colour of a point with `b.rgb`, from its place and its unit normal. */
    tone?: (i: number, j: number, at: Vec3, normal: Vec3) => void;
    skip?: (i: number, j: number) => boolean;
    uv?: (i: number, j: number) => Point2;
    /** First and last column coincide. */
    wrap?: boolean;
    /** Leaves out grid lines in the distance wherever the shape hardly changes. */
    coarse?: boolean;
  } = {},
): void {
  const at = new Float64Array(columns * rows * 3);
  const out = [0, 0, 0];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      point(i, j, out);
      const k = (j * columns + i) * 3;
      at[k] = out[0];
      at[k + 1] = out[1];
      at[k + 2] = out[2];
    }
  }
  // UVs measure the way over the surface, so the texture does not smear on steep lips.
  const us = new Float64Array(columns), vs = new Float64Array(rows);
  if (!options.uv) {
    const gap = (p: number, q: number) => Math.hypot(at[p * 3] - at[q * 3], at[p * 3 + 1] - at[q * 3 + 1], at[p * 3 + 2] - at[q * 3 + 2]);
    const middle = (rows >> 1) * columns, centre = columns >> 1;
    us[0] = at[0] * 0.7 + at[2] * 0.3;
    vs[0] = at[2] * 0.7 - at[0] * 0.3;
    for (let i = 1; i < columns; i++) us[i] = us[i - 1] + gap(middle + i, middle + i - 1);
    for (let j = 1; j < rows; j++) vs[j] = vs[j - 1] + gap(j * columns + centre, (j - 1) * columns + centre);
  }
  const same = (p: number, q: number) => at[p * 3] === at[q * 3] && at[p * 3 + 1] === at[q * 3 + 1] && at[p * 3 + 2] === at[q * 3 + 2];
  const ids = new Int32Array(columns * rows).fill(-1);
  const vertex = (i: number, j: number) => {
    const slot = j * columns + i;
    if (ids[slot] >= 0) return ids[slot];
    const before = i > 0 ? i - 1 : options.wrap ? columns - 2 : 0;
    const after = i < columns - 1 ? i + 1 : options.wrap ? 1 : i;
    const l = (j * columns + before) * 3, r = (j * columns + after) * 3;
    const d = (Math.max(0, j - 1) * columns + i) * 3, u = (Math.min(rows - 1, j + 1) * columns + i) * 3;
    const ax = at[r] - at[l], ay = at[r + 1] - at[l + 1], az = at[r + 2] - at[l + 2];
    const bx = at[u] - at[d], by = at[u + 1] - at[d + 1], bz = at[u + 2] - at[d + 2];
    const k = slot * 3;
    const uv = options.uv?.(i, j);
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    // Collapsed columns, such as the tip of a dome, have no area and point up.
    if (nx * nx + ny * ny + nz * nz < 1e-14) [nx, ny, nz] = [0, 1, 0];
    if (options.tone) {
      const l = Math.hypot(nx, ny, nz);
      options.tone(i, j, [at[k], at[k + 1], at[k + 2]], [nx / l, ny / l, nz / l]);
    }
    ids[slot] = b.v(
      at[k], at[k + 1], at[k + 2],
      nx, ny, nz,
      uv ? uv[0] : us[i], uv ? uv[1] : vs[j],
      options.shade?.(i, j) ?? 1,
    );
    return ids[slot];
  };
  const all = (count: number) => Array.from({ length: count }, (_, i) => i);
  /** Squared distance of a grid point from the line between two others. */
  const off = (p: number, q: number, m: number) => {
    const ax = at[p * 3], ay = at[p * 3 + 1], az = at[p * 3 + 2];
    const ux = at[q * 3] - ax, uy = at[q * 3 + 1] - ay, uz = at[q * 3 + 2] - az, vx = at[m * 3] - ax, vy = at[m * 3 + 1] - ay, vz = at[m * 3 + 2] - az;
    const t = Math.min(1, Math.max(0, (vx * ux + vy * uy + vz * uz) / (ux * ux + uy * uy + uz * uz || 1)));
    const dx = vx - ux * t, dy = vy - uy * t, dz = vz - uz * t;
    return dx * dx + dy * dy + dz * dz;
  };
  /** Grid lines that are needed to stay within `error`: from each line on to the last one that skips nothing of note. */
  const needed = (count: number, across: number, slot: (line: number, k: number) => number, error: number) => {
    // On a fine grid every second point across the lines tells enough.
    const out = [0], hop = across > 9 ? 2 : 1, limit = error * error;
    for (let from = 0; from < count - 1; ) {
      let to = from + 1;
      search: while (to < count - 1 && to - from < 4) {
        for (let m = from + 1; m <= to; m++) for (let k = 0; k < across; k += hop) if (off(slot(from, k), slot(to + 1, k), slot(m, k)) > limit) break search;
        to++;
      }
      out.push((from = to));
    }
    return out;
  };
  const cells = (is: readonly number[], js: readonly number[]) => {
    for (let q = 0; q < js.length - 1; q++) {
      const j = js[q], n = js[q + 1];
      for (let p = 0; p < is.length - 1; p++) {
        const i = is[p], m = is[p + 1];
        if (options.skip?.(i, j)) continue;
        // Domes and heaps end in rows that collapse into one point.
        const a = vertex(i, j), c = vertex(m, n);
        if (!same(j * columns + i, j * columns + m)) b.tri(a, vertex(m, j), c);
        if (!same(n * columns + m, n * columns + i)) b.tri(a, c, vertex(i, n));
      }
    }
  };
  if (!options.coarse) return cells(all(columns), all(rows));
  b.only(NEAR, () => cells(all(columns), all(rows)));
  for (const [level, limit] of [[MID, MID_ERROR], [FAR, FAR_ERROR]] as const) {
    const error = limit / b.scale;
    b.only(level, () => cells(needed(columns, rows, (i, j) => j * columns + i, error), needed(rows, columns, (j, i) => j * columns + i, error)));
  }
}
