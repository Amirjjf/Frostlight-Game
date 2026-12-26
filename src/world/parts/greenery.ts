import type { Vec3 } from '../../contracts';
import { CLOSE, FAR, MID, NEAR, type Builder } from '../kit/builder';
import type { Dice } from '../kit/math';
import { ball, curve, hang, surface, tube } from '../kit/shapes';
import { FIR, PAINT, SPARK, festive, type BulbColor } from '../palette';
import type { Site } from '../site';
import { TWIG } from './fir';

/** Thin three-sided cone, for beaks and ears. */
export function sprig(b: Builder, p: Vec3, d: Vec3, length: number, radius: number): void {
  const l = Math.hypot(d[0], d[1], d[2]) || 1;
  const [x, y, z] = [d[0] / l, d[1] / l, d[2] / l];
  // Any vector that is not parallel gives a usable side direction.
  const ref: Vec3 = Math.abs(y) > 0.8 ? [1, 0, 0] : [0, 1, 0];
  let sx = ref[1] * z - ref[2] * y, sy = ref[2] * x - ref[0] * z, sz = ref[0] * y - ref[1] * x;
  const sl = Math.hypot(sx, sy, sz) || 1;
  sx /= sl; sy /= sl; sz /= sl;
  const ux = y * sz - z * sy, uy = z * sx - x * sz, uz = x * sy - y * sx;
  const base: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const c = Math.cos(a), s = Math.sin(a);
    const nx = sx * c + ux * s, ny = sy * c + uy * s, nz = sz * c + uz * s;
    base.push(b.v(p[0] + nx * radius, p[1] + ny * radius, p[2] + nz * radius, nx, ny, nz, 0, k * radius, 0.7));
  }
  const tip = b.v(p[0] + x * length, p[1] + y * length, p[2] + z * length, x, y, z, length, 0, 1.25);
  b.only(NEAR, () => {
    for (let k = 0; k < 3; k++) b.tri(base[k], base[(k + 1) % 3], tip);
  });
}

/** Tied ribbon bow facing +Z: two puffed loops gathered at the knot, and two tails with notched ends. */
export function bow(b: Builder, x: number, y: number, z: number, size: number, color: string = PAINT.red): void {
  b.at({ x, y, z }, () => {
    b.only(NEAR, () => bowShape(b, size, color, size > 0.3 ? 12 : size > 0.1 ? 9 : 6));
    b.only(MID, () => bowShape(b, size, color, size > 0.3 ? 8 : 5));
    if (size > 0.13) b.only(FAR, () => bowShape(b, size, color, 4));
  });
}

function bowShape(b: Builder, size: number, color: string, detail: number): void {
  const along = Math.max(3, Math.round(detail * 0.7));
  for (const side of [-1, 1]) {
    b.use('cloth', color);
    // Loop: a pillow that swells away from the knot, with folds running into it.
    surface(b, detail + 1, along + 1, (i, j, out) => {
      const a = (i / detail) * Math.PI * 2 * side, t = j / along;
      const swell = Math.sin(Math.min(1, 0.1 + t * 0.9) * Math.PI) ** 0.7 * (0.5 + 0.7 * t);
      const fold = 1 + 0.13 * Math.cos(a * 4 + 0.6) * (1 - t);
      const reach = size * (0.06 + 0.98 * t);
      const thick = size * (0.05 + 0.32 * swell) * fold;
      out[0] = side * (reach - Math.cos(a) * thick * 0.22);
      out[1] = size * (0.05 + 0.36 * t - 0.2 * t * t) + Math.cos(a) * thick;
      out[2] = size * 0.12 * Math.sin(t * Math.PI) + Math.sin(a) * thick * 0.62;
    }, { wrap: true, shade: (i, j) => 0.62 + 0.45 * Math.min(1, (j / along) * 1.6) });
    // Tail: a waving band, notched at the end.
    const n = Math.max(3, along);
    for (const face of [1, -1]) {
      const rows = Array.from({ length: n + 1 }, (_, j) => {
        const t = j / n;
        const cx = side * size * (0.05 + 0.42 * t + 0.05 * Math.sin(t * 5)), cy = -size * (0.05 + 1.08 * t), cz = size * (0.05 + 0.09 * Math.sin(t * 6 + side));
        const w = size * (0.09 + 0.1 * t);
        const nz = face, ny = face * 0.4 * Math.cos(t * 6 + side);
        return [-1, 0, 1].map((k) => b.v(cx + k * w, cy + (j === n && k === 0 ? size * 0.13 : 0) + k * side * w * 0.3, cz + (k === 0 ? 0 : -size * 0.02), k * 0.25 * face, ny, nz, cx + k * w, cy, 0.72 + 0.3 * t));
      });
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < 2; k++) {
          const q = [rows[j + 1][k], rows[j + 1][k + 1], rows[j][k + 1], rows[j][k]] as const;
          if (face > 0) b.quad(q[0], q[1], q[2], q[3]);
          else b.quad(q[3], q[2], q[1], q[0]);
        }
      }
    }
  }
  b.use('cloth', color, 1.1);
  ball(b, 0, size * 0.02, size * 0.1, size * 0.165, Math.max(5, detail), Math.max(3, Math.round(detail * 0.6)), 1.15);
}

/** Round fir wreath in the XY plane, facing +Z. */
export function wreath(site: Site, x: number, y: number, z: number, radius: number, withBulbs = true): void {
  const { b } = site;
  const count = Math.max(9, Math.round((radius * Math.PI * 2) / 0.115));
  const s = Math.min(1.15, 0.55 + radius);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    // Segment axis along the ring, upper side towards the viewer.
    b.at({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, z: z + 0.03, rz: a }, () => site.twig({ rx: Math.PI / 2, s }));
  }
  if (withBulbs) {
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + 0.2;
      site.bulb(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + 0.03 + 0.09 * s, 'gold', 0.014 + radius * 0.02);
    }
  }
  // Full of small lights, inside and out.
  for (let i = 0, n = Math.round(radius * 150); i < n; i++) {
    const a = i * 2.4, r = radius + 0.075 * s * Math.sin(i * 1.7);
    site.spark(x + Math.cos(a) * r, y + Math.sin(a) * r, z + 0.05 + 0.075 * s * Math.abs(Math.cos(i * 1.7)), i % 6 === 2 ? SPARK.ruby : SPARK.white, 0.014 + radius * 0.012, { awake: 0.55 });
  }
  bow(b, x, y - radius * 0.98, z + 0.03 + 0.1 * s, radius * 0.5);
}

/** Full fir garland along a path, with berries, a dusting of snow and warm bulbs. */
export function garland(site: Site, path: readonly Vec3[], options: { radius?: number; bulbs?: BulbColor | null; every?: number } = {}): void {
  const { b, dice } = site;
  const { radius = 0.065, bulbs = 'amber', every = 0.3 } = options;
  const s = Math.max(0.5, radius / 0.075);
  const pitch = TWIG * 0.78 * s;
  let toTwig = pitch * 0.5, toBulb = every * 0.5, toSpark = 0.02, n = 0, sparks = 0;
  // Neighbouring garlands begin with different colours.
  const start = Math.floor(Math.abs(path[0][0] * 7 + path[0][1] * 5));
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i];
    const d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    if (l < 1e-5) continue;
    const ry = Math.atan2(d[0], d[2]), rx = -Math.asin(d[1] / l);
    const at = (t: number) => ({ x: p[0] + d[0] * t, y: p[1] + d[1] * t, z: p[2] + d[2] * t });
    for (; toTwig < l; toTwig += pitch) b.at({ ...at(toTwig / l), ry, rx }, () => site.twig({ rz: dice.spread(0.5), ry: dice.chance(0.5) ? Math.PI : 0, s: s * dice.range(0.88, 1.16) }));
    toTwig -= l;
    // Small lights all through the green.
    for (; toSpark < l; toSpark += 0.055, sparks++) {
      const c = at(toSpark / l), a = sparks * 2.4, r = radius * (0.7 + 0.5 * ((sparks * 0.618) % 1));
      site.spark(c.x, c.y + Math.sin(a) * r, c.z + Math.cos(a) * r, SPARK.white, 0.0165, { awake: 0.5 });
    }
    toSpark -= l;
    if (!bulbs) continue;
    for (; toBulb < l; toBulb += every) {
      const c = at(toBulb / l);
      site.bulb(c.x, c.y - radius * 1.1, c.z + radius * 1.25, festive(bulbs, n++, start), 0.028);
    }
    toBulb -= l;
  }
}

/** Garland in even swags along a straight line, with a bow at each hanging point. */
export function swags(site: Site, x0: number, x1: number, y: number, z: number, count: number, drop = 0.28): void {
  const path: Vec3[] = [];
  for (let i = 0; i < count; i++) {
    const a = x0 + ((x1 - x0) * i) / count, c = x0 + ((x1 - x0) * (i + 1)) / count;
    const swag = hang([a, y, z], [c, y, z], drop, 6);
    path.push(...(i ? swag.slice(1) : swag));
  }
  garland(site, path);
  for (let i = 0; i <= count; i++) bow(site.b, x0 + ((x1 - x0) * i) / count, y + 0.02, z + 0.11, 0.16);
}

/** Fir twigs with berries for window boxes and planters, filling a strip along X. */
export function planting(site: Site, width: number, y: number, z: number, height = 0.2): void {
  const { b, dice } = site;
  const s = height / 0.17, pitch = TWIG * 0.62 * s;
  for (let x = -width / 2 + pitch * 0.4; x < width / 2; x += pitch) {
    b.at({ x, y: y + height * 0.2, z: z + dice.spread(0.02), ry: Math.PI / 2 + dice.spread(0.35) }, () => site.twig({ rz: dice.spread(0.35), s: s * dice.range(0.9, 1.2) }));
  }
}

/**
 * Ivy climbing a wall in the XY plane from the origin upwards: forked stems, overlapping heart-shaped
 * leaves that turn towards the light, and snow caught on the thickest parts.
 */
export function ivy(b: Builder, dice: Dice, width: number, height: number, density = 1): void {
  const stems = Math.max(3, Math.round(width * 2.6));
  for (let k = 0; k < stems; k++) {
    let x = -width * 0.32 + (width * 0.64 * (k + 0.5)) / stems, y = 0;
    const top = height * dice.range(0.5, 1) * (1 - 0.5 * Math.abs((k + 0.5) / stems - 0.5));
    let lean = dice.spread(0.35) + (x / width) * 0.7;
    const path: Vec3[] = [[x, y, 0.02]];
    while (y < top) {
      lean = lean * 0.8 + dice.spread(0.4);
      x += lean * 0.24;
      y += 0.24;
      path.push([x, y, 0.025 + dice.next() * 0.02]);
    }
    b.only(CLOSE, () => {
      b.use('bark', '#4b382c', 0.8);
      tube(b, curve(path, 2), (t) => 0.018 * (1 - t * 0.7), 4);
    });
    for (let i = 0; i < path.length; i++) {
      const f = i / path.length;
      const leaves = Math.round((14 - f * 6) * density);
      for (let n = 0; n < leaves; n++) {
        // Every third leaf is a dark one flat on the wall, so that the others stand before a mass and not before plaster.
        const under = n % 3 === 1, r = (0.08 + 0.14 * (1 - f * 0.6)) * (under ? 0.75 : 1);
        const px = path[i][0] + dice.spread(1.15) * r, off = dice.spread(1), py = Math.max(0.03, path[i][1] + off * r);
        if (path[i][1] + off * (0.26 - f * 0.085) < 0.02) continue;
        const out = dice.next(), z = under ? 0.025 + out * 0.02 : 0.05 + out * 0.08, size = dice.range(0.05, 0.088) * (1 - f * 0.25) * (under ? 1.55 : 1), turn = dice.spread(0.9), tilt = dice.range(0.15, 0.7);
        leaf(b, px, py, z, size, turn, tilt, dice.pick([FIR.mid, FIR.light, '#35604a', '#51683f']), dice.range(0.7, 1.15) * (under ? 0.45 : 1), n % 3 < 2);
        // Snow lies on the shoulders of the leaves that stand out most.
        if (out > 0.625 && dice.chance(0.36) && !under) leaf(b, px, py + size * 0.1, z + 0.012, size * 0.9, turn * 0.6, tilt + 0.5, '#c9d6ec', 1, false, true);
      }
    }
  }
}

/** Folded heart-shaped leaf lying against a wall, six triangles near and two far. `cap` draws only its shoulders, for snow. */
function leaf(b: Builder, x: number, y: number, z: number, size: number, turn: number, tilt: number, color: string, shade: number, far: boolean, cap = false): void {
  b.use('pine', color, shade);
  const c = Math.cos(turn), s = Math.sin(turn);
  const at = (px: number, py: number, pz: number, bend: number) =>
    b.v(x + (px * c - py * s) * size, y + (px * s + py * c) * size, z + (pz + py * tilt * -0.6) * size, bend * c, 0.35 + tilt * 0.5, 1, px, py, 0.85 + pz);
  const stem = at(0, 0.45, 0, 0), tip = at(0, -1, 0.1, 0), mid = at(0, -0.1, 0.22, 0);
  const l0 = at(-0.62, 0.62, 0, -0.5), l1 = at(-0.72, -0.05, 0, -0.5), r0 = at(0.62, 0.62, 0, 0.5), r1 = at(0.72, -0.05, 0, 0.5);
  if (cap) return b.only(CLOSE, () => { b.tri(stem, l0, mid); b.tri(stem, mid, r0); });
  b.only(NEAR, () => {
    b.tri(stem, l0, mid); b.tri(l0, l1, mid); b.tri(l1, tip, mid);
    b.tri(stem, mid, r0); b.tri(r0, mid, r1); b.tri(r1, mid, tip);
  });
  // Without the fold, but with the whole outline.
  b.only(MID, () => { b.quad(stem, l0, l1, tip); b.quad(stem, tip, r1, r0); });
  if (far) b.only(FAR, () => { b.tri(l0, tip, stem); b.tri(stem, tip, r0); });
}
