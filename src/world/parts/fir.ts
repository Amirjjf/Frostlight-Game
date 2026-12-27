import type { Vec3 } from '../../contracts';
import { CLOSE, FAR, NEAR, template, type Builder } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { kept, noise2, seeded, smoothstep, type Dice } from '../kit/math';
import { BOUGH_HALF, BOUGH_U, OVER, SPRIG_HALF, SPRIG_U, TWIGS } from '../kit/needles';
import { ball, lathe, surface, tube } from '../kit/shapes';
import { SNOW } from '../kit/snow';
import { FIR, PAINT } from '../palette';
import type { Site } from '../site';

/** Conifers and everything made of fir twigs. Firs, shrubs and garlands carry needles from a small picture, the Great Tree and what moves real ones. */

const BARK = '#4b382c';
const droopAt = (t: number) => -0.2 * t * t + 0.05 * t;

/**
 * Fir twig along +Z with `teeth` needles on either side. Every needle grows forward out of the stem, lies over the next
 * one and hangs a little at its tip, each by a different amount, so the outline is feathered and never a saw.
 */
export function spray(b: Builder, length: number, width: number, teeth: number): void {
  const droop = (t: number) => length * droopAt(t);
  const vary = (i: number, side: number) => {
    const v = Math.sin(i * 12.9898 + side * 37.7 + length * 91.3) * 43758.5453;
    return v - Math.floor(v);
  };
  // The shaded underside gets by with half the needles.
  for (const [face, n] of [[1, teeth], [-1, Math.ceil(teeth / 2)]] as const) {
    const spine = Array.from({ length: n + 1 }, (_, i) => {
      const t = i / n;
      return face > 0
        ? b.v(0, droop(t) + width * 0.16 * (1 - t), t * length, 0, 1, 0.2, t * length, 0, 0.66 + t * 0.5)
        : b.v(0, droop(t) - width * 0.08, t * length, 0, -1, 0, t * length, 0, 0.75);
    });
    for (const side of [-1, 1]) {
      for (let i = 0; i < n; i++) {
        const t0 = i / n, v = vary(i, side);
        const w = width * (1 - t0 * 0.7) * (0.82 + 0.36 * v) * (face > 0 ? 1 : 0.9);
        const x = side * w, z = Math.min(length * 1.04, t0 * length + (0.35 * length) / n + w * (0.95 + 0.5 * v));
        const y = droop(z / length) - w * (0.12 + 0.34 * vary(i + 7, side));
        const tip = face > 0 ? b.v(x, y, z, side * 0.5, 0.85, 0.2, z, x, 1.02 + t0 * 0.42) : b.v(x, y, z, side * 0.3, -0.9, 0.2, z, x, 0.95);
        if (side * face > 0) b.tri(spine[i], spine[i + 1], tip);
        else b.tri(spine[i], tip, spine[i + 1]);
      }
    }
  }
}

/** Slender three-sided needle bundle along +Z, seen from every side for only three triangles. */
export function spike(b: Builder, length: number, radius: number, bend = 0.12): void {
  const base = [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + 0.5, c = Math.cos(a), s = Math.sin(a);
    return b.v(c * radius, s * radius, 0, c, s, -0.2, 0, k * radius, 0.72);
  });
  const tip = b.v(0, -length * bend, length, 0, 0.5, 0.8, length, 0, 1.3);
  for (let k = 0; k < 3; k++) b.tri(base[k], base[(k + 1) % 3], tip);
}

/** Small ridge of snow lying along a spray. */
export function sprayCap(b: Builder, length: number, width: number, thick: number, fine = false): void {
  if (fine) {
    // Grows out of the load in the middle of the bough and runs out to nothing, with a few lumps on the way.
    const beat = length * 40;
    surface(b, 5, 7, (i, j, out) => {
      const t = 1 - j / 6, u = (i / 4) * Math.PI;
      const body = (1 - t ** 1.7) * (0.78 + 0.34 * Math.sin(t * 11 + beat));
      const at = 0.04 + 0.9 * t, w = width * body;
      out[0] = -Math.cos(u) * w + Math.sin(t * 5 + beat) * width * 0.08;
      out[1] = length * droopAt(at) + width * 0.1 * (1 - t) + Math.sin(u) * thick * 1.25 * body - (i % 4 ? 0 : w * 0.22);
      out[2] = at * length;
    });
    return;
  }
  const rows = [0.18, 0.4, 0.66, 0.9];
  const ids = rows.map((t, i) => {
    const w = width * [0.5, 1, 0.8, 0.12][i], h = thick * [0.6, 1.3, 1.1, 0.5][i] + width * 0.1;
    const y = length * droopAt(t), z = t * length;
    return [b.v(-w, y - w * 0.18, z, -0.8, 0.5, 0, z, 0), b.v(0, y + h + width * 0.1, z, 0, 1, 0.1, z, w), b.v(w, y - w * 0.18, z, 0.8, 0.5, 0, z, 2 * w)];
  });
  for (let i = 0; i < 3; i++) {
    for (let k = 0; k < 2; k++) b.quad(ids[i + 1][k], ids[i + 1][k + 1], ids[i][k + 1], ids[i][k]);
  }
}

/** Small heap of snow lying on a drooping bough of length one. Its rim is lobed and tucked in below. */
function clump(b: Builder, x: number, at: number, rx: number, rz: number, height: number, seed: number, segments: number, rings: number): void {
  surface(b, segments + 1, rings + 1, (i, j, out) => {
    const a = (i / segments) * Math.PI * 2, t = 1 - j / rings;
    const lobe = 1 + (noise2(Math.sin(a) * 1.7 + seed, Math.cos(a) * 1.7, 95) - 0.5) * 0.75;
    const z = at + Math.cos(a) * t * rz * lobe;
    out[0] = x + Math.sin(a) * t * rx * lobe;
    out[1] = droopAt(z) + height * (t > 0.99 ? -0.25 : Math.sqrt(1 - t * t)) - Math.abs(out[0]) * 0.16;
    out[2] = z;
  }, { wrap: true });
}

/** The load of a whole bough: a few heaps of different sizes with green between them. */
function boughSnow(b: Builder, roll: (part: number) => Dice, count: number, width: number, thick: number, segments: number, rings: number): void {
  b.use('snow', SNOW);
  for (let i = 0; i < count; i++) {
    const dice = roll(i);
    const t = 0.14 + (0.74 * (i + dice.range(0.15, 0.85))) / count;
    // Broad near the trunk, narrow where the bough gives way under its load.
    const body = (1 - 0.62 * t) * dice.range(0.55, 1.15);
    clump(b, dice.spread(width * 0.55), t, width * body, (0.36 / count) * dice.range(0.7, 1.25), thick * dice.range(0.6, 1.2), dice.next() * 40, segments, rings);
  }
}

export interface BoughStyle {
  pairs: number;
  /**
   * Side twigs of the finest version and the seed of the bough. Versions that share both have their twigs and their
   * snow in the same places, a coarser one only fewer of them, so that nobody sees a bough change its level.
   */
  plan?: { pairs: number; seed: number };
  /** Needle pairs on the longest side twig; short twigs get fewer, so needles keep their size. */
  teeth: number;
  snow: 'pillows' | 'pads' | 'caps' | 'none';
  /** Heaps of snow along the middle. */
  heaps?: number;
  /** Corners of the plainest heaps. */
  corners?: number;
  /** Share of side twigs that carry snow of their own. */
  load?: number;
  /**
   * Snow stays where it lies when a coarser version drops the twig below it, as plain flakes that many times as wide.
   * White on green is what the eye holds on to, so it may never thin out between two versions.
   */
  flakes?: number;
  /** Only the snow, without any needles. */
  bare?: boolean;
  /** Width of the snow along the middle, relative to the reach of the side twigs. */
  pad?: number;
  /** Twig length near the trunk for a bough of length one. */
  reach: number;
  lead: { width: number; teeth: number };
  /** Twig width relative to its length. */
  slim: number;
}

/** One bough of unit length along +Z: a leading spray with side twigs in a herringbone, loaded with snow. */
export function bough(b: Builder, dice: Dice, s: BoughStyle, shade = 1): void {
  // The coarse version only serves as a shadow caster.
  const needles = (length: number, width: number, teeth: number) => {
    b.only(NEAR, () => spray(b, length, width, teeth));
    b.only(FAR, () => spray(b, length, width * 0.9, 1));
  };
  const { plan } = s, total = plan?.pairs ?? s.pairs;
  const roll = plan ? (part: number) => seeded(plan.seed * 1009 + part) : () => dice;
  b.use('pine', FIR.mid, shade);
  if (!s.bare) needles(1, s.lead.width, s.lead.teeth);
  if (s.snow === 'caps' && !s.heaps) {
    b.use('snow', SNOW);
    b.at({ y: 0.014 }, () => sprayCap(b, 0.8, s.reach * 0.2, 0.026));
  } else if (s.snow !== 'none') {
    const [segments, rings] = s.snow === 'pillows' ? [10, 4] : s.snow === 'pads' ? [8, 3] : [s.corners ?? 6, 1];
    b.at({ y: 0.008 }, () => boughSnow(b, roll, s.heaps ?? 5, s.reach * (s.pad ?? 0.24), s.snow === 'pillows' ? 0.032 : 0.036, segments, rings));
  }
  for (let i = 0; i < total; i++) {
    for (const side of [-1, 1]) {
      const drawn = !s.bare && s.pairs > 0 && kept(i, s.pairs, total, side > 0 ? 0.5 : 0);
      if (!drawn && !s.flakes) continue;
      const dice = roll(100 + i * 2 + (side > 0 ? 1 : 0));
      const t = 0.16 + (0.74 * (i + (side > 0 ? 0.45 : 0))) / total;
      const l = s.reach * (1 - 0.68 * t) * dice.range(0.78, 1.18);
      const turn = side * dice.range(0.62, 1.02);
      b.at({ y: droopAt(t), z: t, ry: turn, rx: dice.range(-0.1, 0.32), rz: -side * dice.range(0.02, 0.4) }, () => {
        b.use('pine', dice.chance(0.35) ? FIR.light : FIR.mid, dice.range(0.82, 1.28) * shade);
        if (drawn) needles(l, l * s.slim, Math.max(2, Math.round((s.teeth * l) / s.reach)));
        // Snow stays on the inner half; the tips have shaken theirs off and stay green.
        if (s.snow === 'none' || !dice.chance(s.load ?? 0.6)) return;
        b.use('snow', SNOW);
        const lies = l * dice.range(0.45, 0.72), wide = s.flakes;
        b.at({ y: 0.012 }, () => {
          if (wide) flake(b, lies, l * 0.075 * wide, 0.016);
          else sprayCap(b, lies, l * (s.snow === 'caps' ? 0.13 : s.snow === 'pads' ? 0.07 : 0.062), s.snow === 'pillows' ? 0.013 : 0.018, s.snow === 'pillows');
        });
      });
    }
  }
}

/**
 * Every level draws the same fir: the same boughs with the same needles and the same snow. Close by every twig is a card of
 * its own, farther away the whole bough is one. The snow lies in the same heaps in both, so of a tree nearby only needles change. `fade.ts` leads from one to the next.
 */
interface FirStyle {
  /** Cards of their own for the twigs, or rows of the one card for the whole bough. */
  twigs: boolean;
  rows: number;
  /** Twigs that hide the smooth outline of the heart. */
  inner: number;
  /** Share of the heaps of snow that lie on every bough, and the corners of each. Without corners they are two sloping leaves. */
  heaps: number;
  corners: number;
  /** Width of the snow, larger where there are fewer heaps. */
  pad: number;
  /** Small snow on the twigs. */
  flakes: boolean;
  /** Share of the boughs that is drawn, each larger by `grow`. */
  share: number;
  grow: number;
}

const FIR_STYLES: Record<'near' | 'mid' | 'far' | 'distant', FirStyle> = {
  near: { twigs: true, rows: 3, inner: 160, heaps: 1, corners: 10, pad: 0.35, flakes: true, share: 1, grow: 1 },
  mid: { twigs: false, rows: 2, inner: 160, heaps: 1, corners: 6, pad: 0.35, flakes: true, share: 1, grow: 1 },
  far: { twigs: false, rows: 1, inner: 24, heaps: 1, corners: 0, pad: 0.35, flakes: false, share: 1, grow: 1 },
  distant: { twigs: false, rows: 1, inner: 0, heaps: 0.6, corners: 0, pad: 0.47, flakes: false, share: 0.72, grow: 1.1 },
};
/** Up to this distance, counted in heights of the tree, each level is drawn. */
const FIR_UNTIL = { near: 1.15, mid: 2.4, far: 4.4 } as const;

const SPREAD = 0.3;

interface Limb {
  id: number;
  place: { y: number; ry: number; rx: number; rz: number; s: number };
  /** Where the dice of this bough go on. */
  dice: Dice;
}

/** Every bough of the fir of height one, from the ground to the crown. */
function limbs(): Limb[] {
  const out: Limb[] = [], tiers = 17;
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 0.35);
    const y = 0.09 + 0.85 * f ** 0.94;
    const reach = SPREAD * (1 - f) ** 0.86 + 0.035;
    const count = Math.max(5, Math.round(9 - f * 4));
    // Every other whorl is shorter and fills the gap behind the long one.
    const inset = k % 2 ? 0.78 : 1;
    for (let i = 0; i < count; i++) {
      const id = out.length, dice = seeded(id + 5000), ry = k * 2.4 + ((i + dice.spread(0.2)) / count) * Math.PI * 2;
      // Low boughs hang under their load, the crown reaches up.
      out.push({ id, dice, place: { y: y + dice.spread(0.012), ry, rx: 0.3 - f * 0.85 + dice.spread(0.07), rz: dice.spread(0.14), s: reach * inset * dice.range(0.86, 1.14) } });
    }
  }
  return out;
}

/** Point of a bough, `along` its length and `across` it, lifted off the needles by `lift`. All relative to its length. */
function onLimb({ y, ry, rx, rz, s }: Limb['place'], along: number, across: number, lift: number): Vec3 {
  const h = droopAt(along) + lift, dx = across * Math.cos(rz) - h * Math.sin(rz), dy = across * Math.sin(rz) + h * Math.cos(rz);
  const up = dy * Math.cos(rx) - along * Math.sin(rx), out = dy * Math.sin(rx) + along * Math.cos(rx);
  return [(out * Math.sin(ry) + dx * Math.cos(ry)) * s, y + up * s, (out * Math.cos(ry) - dx * Math.sin(ry)) * s];
}

/** A point on every bough of a fir of height one, `along` its length. Things hang from the ends of them. */
export const firTips = (along = 0.88): Vec3[] => limbs().map(({ place }) => onLimb(place, along, 0, 0));

/** About `count` points all over the boughs of a fir of height one, from its heart to the tips: places for small lights. */
export function firSpots(count: number, seed: number): Vec3[] {
  const all = limbs(), reach = all.reduce((sum, { place }) => sum + place.s, 0), dice = seeded(seed + 900);
  return all.flatMap(({ place }) => {
    const n = Math.max(2, Math.round((count * place.s) / reach + dice.spread(0.5)));
    return Array.from({ length: n }, (_, i) => {
      // Even over the area of the bough, which is widest in its middle. Most lie on the needles, some hang below.
      const along = 0.3 + (0.74 * (i + dice.next())) / n, half = 0.3 * Math.sin(Math.min(1, along * 0.92 + 0.08) * Math.PI) + 0.03;
      return onLimb(place, along, half * dice.spread(1), i % 3 ? 0.05 : -0.05);
    });
  });
}

/**
 * Needles on a card of length one along +Z, bent along its stem and hanging on both sides. `u` picks one of the two pictures;
 * `kit/fade.ts` knows by the 2 that it is one.
 */
function card(b: Builder, picture: { mid: number; half: number }, half: number, length: number, rows: number, hang: number, shade: number): void {
  const ids = Array.from({ length: rows + 1 }, (_, j) => {
    const t = (j / rows) * OVER, y = droopAt(t) * length;
    return [-1, 0, 1].map((side) => b.v(side * half * length, y - (side ? hang * length : -0.012 * length), t * length, side * 0.45, 0.85, 0.25, 2 + picture.mid + side * picture.half, j / rows, shade * (side ? 1.05 : 0.86) * (0.8 + 0.32 * t)));
  });
  for (let j = 0; j < rows; j++) for (const k of [0, 1]) b.quad(ids[j + 1][k], ids[j + 1][k + 1], ids[j][k + 1], ids[j][k]);
}

/** The needles of one bough of length one. */
function boughCards(b: Builder, dice: Dice, { twigs, rows, inner }: FirStyle, shade: number): void {
  // A smaller one below gives the bough some depth for those who look at its side.
  b.use('pine', FIR.mid, 1.02 * shade);
  if (inner) b.at({ y: -0.035, rx: 0.2 }, () => card(b, BOUGH_U, BOUGH_HALF * 1.05, 0.8, Math.min(rows, 2), 0.13, 1));
  b.use('pine', FIR.mid, 1.34 * shade);
  if (!twigs) {
    // As low at its sides as the twigs hang there.
    card(b, BOUGH_U, BOUGH_HALF, 1, rows, 0.09, 1);
    return;
  }
  card(b, SPRIG_U, SPRIG_HALF * 0.6, 1, 2, 0.02, 1);
  for (const { at, length, turn, hang } of TWIGS) {
    b.use('pine', FIR.mid, 1.34 * shade * dice.range(0.88, 1.14));
    b.at({ y: droopAt(at), z: at, ry: turn, rx: hang + dice.spread(0.09), rz: -Math.sign(turn) * dice.range(0, 0.3) }, () => card(b, SPRIG_U, SPRIG_HALF, length, 1, 0.045, 1));
  }
}

/** A heap of snow with a level top, whose normals make it look round. */
function mound(b: Builder, x: number, at: number, rx: number, rz: number, height: number, seed: number, corners: number): void {
  const ring = (t: number, h: number, up: number) => Array.from({ length: corners }, (_, i) => {
    const a = (i / corners) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), lobe = 1 + (noise2(s * 1.7 + seed, c * 1.7, 95) - 0.5) * 0.75;
    const z = at + c * t * rz * lobe, u = x + s * t * rx * lobe;
    return b.v(u, droopAt(z) + height * h - Math.abs(u) * 0.16, z, s * (1 - up), up, c * (1 - up), u, z);
  });
  const rim = ring(1, -0.25, 0.42), top = ring(0.56, 0.86, 0.88);
  for (let i = 0; i < corners; i++) b.quad(rim[i], rim[(i + 1) % corners], top[(i + 1) % corners], top[i]);
  for (let i = 2; i < corners; i++) b.tri(top[0], top[i - 1], top[i]);
}

/** The load of a bough of length one that grows on a fir `size` times as high. Every heap has its own dice, so it lies in the same place at every level. */
function firSnow(b: Builder, id: number, size: number, { heaps, corners, pad, flakes, twigs }: FirStyle): void {
  b.use('snow', SNOW);
  // The short boughs near the top carry fewer.
  const all = size > 0.21 ? 5 : size > 0.13 ? 4 : 3, drawn = Math.max(2, Math.round(all * heaps));
  const lift = 0.018;
  for (let i = 0; i < all; i++) {
    if (!kept(i, drawn, all)) continue;
    const dice = seeded(id * 1009 + i), t = 0.15 + (0.72 * (i + dice.range(0.2, 0.8))) / all, body = (1 - 0.6 * t) * dice.range(0.7, 1.15);
    const across = dice.spread(0.11) * (1 - 0.6 * t), thick = 0.042 * dice.range(0.7, 1.2), wide = 0.42 * pad * body, long = ((0.47 * dice.range(0.8, 1.25)) / all) * (pad / 0.34), turn = dice.next() * 40;
    if (corners) b.at({ y: lift }, () => mound(b, across, t, wide, long, thick, turn, corners));
    // As much snow to the eye as the round heap, and tilted like the bough below it.
    else b.at({ x: across, y: droopAt(t - long) + lift, z: t - long, rx: Math.atan(0.4 * t - 0.05) }, () => flake(b, long * 2.2, wide * 1.4, thick * 0.9));
  }
  if (!flakes) return;
  for (const [i, { at, length, turn, hang }] of TWIGS.entries()) {
    const dice = seeded(id * 1009 + 60 + i);
    if (!dice.chance(0.42)) continue;
    b.at({ y: droopAt(at) + 0.006 + lift, z: at, ry: turn, rx: hang * 0.9 }, () => {
      const z = length * dice.range(0.05, 0.2), long = length * dice.range(0.45, 0.7), wide = length * dice.range(0.09, 0.14);
      // Pointed leaves are enough where nobody can put their nose to them.
      b.at({ z }, () => (twigs ? sprayCap(b, long, wide * 0.8, 0.012) : flake(b, long, wide, 0.016)));
    });
  }
}

/** Fir of height one with layered skirts of drooping boughs. */
function fir(level: keyof typeof FIR_STYLES): Builder {
  const style = FIR_STYLES[level];
  return template((b) => {
    // The shadow comes from the same few leaves at every level, so it stays as it is while the tree changes.
    b.only(FAR, () => {
      b.use('pine', FIR.mid);
      for (const { place } of limbs()) b.at(place, () => {
        const root = b.v(0, 0, 0.02, 0, 1, 0, 0, 0), tip = b.v(0, droopAt(1), 1, 0, 1, 0, 0, 1);
        const [l, r] = [-1, 1].map((side) => b.v(side * 0.27, droopAt(0.62) - 0.06, 0.62, 0, 1, 0, side, 0.6));
        b.tri(root, l, tip);
        b.tri(root, tip, r);
      });
    });
    b.use('pine', BARK);
    for (const [part, segments] of [[CLOSE, level === 'near' ? 8 : 5], [FAR, 5]] as const) b.only(part, () => lathe(b, [[0.03, -0.07], [0.021, 0.2], [0.006, 0.96]], { segments, grainUp: true }));
    b.only(CLOSE, () => {
      // A dark heart, so that no sky shows through the skirts.
      b.use('pine', FIR.deep, 0.5);
      lathe(b, [[0.03, 0.05], [SPREAD * 0.26, 0.1], [SPREAD * 0.19, 0.36], [SPREAD * 0.09, 0.68], [0, 0.88]], { segments: 7, crease: 9 });
      const all = 200;
      for (let i = 0; i < all; i++) {
        if (!style.inner || !kept(i, style.inner, all)) continue;
        const dice = seeded(i), f = ((i + 0.5) / all) ** 1.35, a = i * 2.399, r = SPREAD * 0.24 * (1 - f) * 0.92;
        b.use('pine', dice.chance(0.5) ? FIR.light : FIR.mid, dice.range(0.66, 0.95));
        b.at({ x: Math.sin(a) * r, y: 0.1 + 0.78 * f, z: Math.cos(a) * r, ry: a + dice.spread(0.5), rx: dice.range(-0.1, 0.75), rz: dice.spread(0.6) }, () => card(b, SPRIG_U, SPRIG_HALF * 1.1, (0.17 - f * 0.09) * dice.range(0.8, 1.2), 1, 0.04, 1));
      }
      for (const { id, place, dice } of limbs()) {
        const shade = dice.range(0.9, 1.1);
        if (!kept(id, style.share * 1000, 1000)) continue;
        b.at({ ...place, s: place.s * style.grow }, () => {
          boughCards(b, dice, style, shade);
          firSnow(b, id, place.s, style);
        });
      }
      // One leader, seen from every side, and a few short shoots around its foot. Its stem keeps the top in one point far away.
      b.use('pine', FIR.mid, 1.1);
      lathe(b, [[0.011, 0.87], [0.0065, 0.97], [0, 1.05]], { segments: 3 });
      b.use('pine', FIR.light, 1.15);
      for (let i = 0; i < 2; i++) b.at({ y: 0.9, ry: i * 1.57 + 0.4, rx: -1.5 }, () => card(b, SPRIG_U, SPRIG_HALF * 0.72, 0.12, 1, 0, 1));
      for (let i = 0; i < 4; i++) b.at({ y: 0.915, ry: (i / 4) * Math.PI * 2, rx: -0.6 }, () => card(b, SPRIG_U, SPRIG_HALF, 0.052, 1, 0.02, 1));
    });
  });
}

/** How far the lowest boughs of a fir reach, for a height of one. */
export const FIR_REACH = 0.37;

/** Lights all over a large fir that stands at `x`, `z` and has been turned by `turn`, most of them near the tips of its boughs. */
export function lightsOnSnow(site: Site, x: number, z: number, h: number, colors: readonly string[], turn = 0): void {
  const dice = seeded(Math.round(1000 + h * 33));
  site.b.at({ x, z, ry: turn, s: h }, () => firSpots(Math.round(70 * h), Math.round(h * 31)).forEach(([u, y, v], i) =>
    site.spark(u, y, v, colors[i % colors.length], dice.range(0.026, 0.05), { awake: 0.81 })));
}

/** Firs of one district, all of the same kind. Distances are in tree heights, so small potted firs refine as late as they should. */
export function firSet({ assembly, district }: Site, backdrop = false): InstanceSet {
  const name = backdrop ? 'fir-skyline' : `fir-${district}`;
  return assembly.set(name, () => {
    const model = (level: keyof typeof FIR_STYLES) => assembly.model(`fir-${level}`, () => fir(level));
    const { near, mid, far } = FIR_UNTIL;
    // Behind the houses of the city nobody comes close to them.
    const close = !backdrop || district === 'lake' ? [{ until: near, model: model('near') }] : [];
    return new InstanceSet(name, district, [...close, { until: mid, model: model('mid') }, { until: far, model: model('far') }, { until: Infinity, model: model('distant') }], { relative: true, shadow: !backdrop });
  });
}

/** What the shrubs of a district have always taken from its dice. Taking as much again keeps everything after them in its place. */
const SHRUB_ROLLS = 3951;

/** Round evergreen shrub of radius one with a thick hood of snow and red berries. All levels have their shoots in the same places. */
function shrub(level: 0 | 1 | 2): Builder {
  return template((b) => {
    const swell = (a: number, y: number) => 0.92 + 0.16 * noise2(Math.sin(a) * 1.7 + 4, Math.cos(a) * 1.7 + y * 1.5, 93);
    const rise = 0.72, tall = 0.78, total = 300;
    b.use('pine', FIR.deep, 0.5);
    const heart = [[0.4, 0], [0.58, 0.25], [0.62, 0.6], [0.56, 0.9], [0.4, 1.12], [0.2, 1.24], [0, 1.28]] as const;
    b.only(CLOSE, () => lathe(b, heart, { segments: 9, crease: 9, shape: swell }));
    // Its shadow has the size of the whole shrub.
    b.only(FAR, () => lathe(b, heart.map(([r, y]) => [r * 1.45, y] as const), { segments: 9, crease: 9, shape: swell }));
    b.only(CLOSE, () => {
      for (let i = 0; i < total; i++) {
        if (!kept(i, level === 2 ? 110 : total, total)) continue;
        // Even points on the visible part of the ball.
        const dice = seeded(i + 2200), a = i * 2.399, up = -0.8 + (1.6 * (i + 0.5)) / total, ring = Math.sqrt(1 - Math.min(1, up * up));
        const r = dice.range(0.62, 0.74) * swell(a, up);
        // Shoots grow outwards and up; below the hood they lie flat under its weight.
        const tilt = up > 0.2 ? -0.05 : -0.5;
        b.at({ x: Math.sin(a) * ring * r, y: rise + up * tall * 0.92, z: Math.cos(a) * ring * r, ry: a + dice.spread(0.6), rx: tilt + dice.spread(0.4), rz: dice.spread(0.8) }, () => {
          b.use('pine', dice.pick([FIR.mid, FIR.light, FIR.mid]), dice.range(1.05, 1.6));
          const l = dice.range(0.3, 0.44);
          card(b, SPRIG_U, SPRIG_HALF * (level === 2 ? 2 : 1.25), l * (level === 2 ? 1.06 : 1), 1, 0.05, 1);
          // Small loads on the shoulders lead over from the hood to the bare green.
          if (up < -0.25 || !dice.chance(level === 2 ? 0.7 : 0.4)) return;
          b.use('snow', SNOW);
          b.at({ y: 0.014 }, () => (level ? flake(b, l * 0.85, l * (level === 2 ? 0.26 : 0.17), 0.03) : sprayCap(b, l * 0.95, 0.06, 0.03)));
        });
      }
    });
    const dice = seeded(2100);
    b.use('pine', PAINT.red);
    for (let i = 0; i < (level === 2 ? 8 : 16); i++) {
      const a = i * 2.399 + dice.spread(0.3), up = dice.range(-0.4, 0.4), ring = Math.sqrt(1 - up * up) * dice.range(0.92, 1);
      b.only(CLOSE, () => ball(b, Math.sin(a) * ring, rise + up * tall, Math.cos(a) * ring, 0.036, [9, 7, 4][level], [6, 4, 2][level]));
    }
    b.use('snow', SNOW);
    const [columns, rows] = ([[33, 11], [25, 8], [13, 6]] as const)[level];
    surface(b, columns, rows, (i, j, out) => {
      const a = (i / (columns - 1)) * Math.PI * 2, t = 1 - j / (rows - 1);
      // Tongues of snow hang down between the twigs and tuck in at their rim.
      const reach = 0.72 + 0.55 * noise2(Math.sin(a) * 2.9 + 9, Math.cos(a) * 2.9, 94);
      const polar = Math.min(1, t * 1.04) * reach;
      // Every column meets at the crown, so the uneven outline has to fade out towards it.
      const uneven = 1 + (swell(a, 0.8) - 1) * smoothstep(0, 0.6, polar);
      const lumps = 1 + 0.09 * (noise2(Math.sin(a) * polar * 2.2 + 6, Math.cos(a) * polar * 2.2 + 6, 96) - 0.5);
      const r = (0.8 + 0.22 * Math.sqrt(Math.max(0, 1 - t ** 4))) * uneven * lumps;
      out[0] = Math.sin(a) * Math.sin(polar) * r;
      out[1] = rise + Math.cos(polar) * tall * r + 0.02;
      out[2] = Math.cos(a) * Math.sin(polar) * r;
    }, { wrap: true });
  });
}

export function shrubSet({ assembly, dice, district }: Site): InstanceSet {
  return assembly.set(`shrub-${district}`, () => {
    const model = (level: 0 | 1 | 2) => assembly.model(`shrub-${level}`, () => shrub(level));
    if (!assembly.has('shrub-0')) for (let i = 0; i < SHRUB_ROLLS; i++) dice.next();
    return new InstanceSet(`shrub-${district}`, district, [{ until: 7, model: model(0) }, { until: 22, model: model(1) }, { until: Infinity, model: model(2) }], { relative: true, shadow: true });
  });
}

/** Length of one garland segment at scale one. */
export const TWIG = 0.24;

/** A little snow on a twig in the distance: two sloping leaves. */
function flake(b: Builder, length: number, width: number, thick: number): void {
  const a = b.v(0, thick, 0, 0, 1, 0, 0, 0), c = b.v(0, thick * 0.6, length, 0, 1, 0.2, length, 0);
  const l = b.v(-width, 0, length * 0.5, -0.6, 0.8, 0, 0, width), r = b.v(width, 0, length * 0.5, 0.6, 0.8, 0, 0, width);
  b.tri(a, l, c);
  b.tri(a, c, r);
}

/**
 * Bushy piece of fir garland along Z with berries and a dusting of snow on its upper side. One material. The shoots
 * stand in the same places at every level: a coarser one has fewer of them, each broader. `real` needles are for the
 * few pieces that belong to something that moves, whose material knows nothing of the picture.
 */
function twig(level: 0 | 1 | 2 | 3 | 4, real = false): Builder {
  return template((b) => {
    const h = TWIG / 2, total = 24, every = [1, 1, 2, 3, 6][level];
    b.use('pine', FIR.deep, 0.6);
    if (level < 2) tube(b, [[0, 0, -h * 1.05], [0, 0, h * 1.05]], level ? 0.027 : 0.024, 5);
    else b.at({ rx: Math.PI / 2 }, () => lathe(b, [[0.029, -h * 1.05], [0.029, h * 1.05]], { segments: 3 }));
    for (let i = 0; i < total; i += every) {
      const dice = seeded(i + 300), z = -h + (TWIG * (i + dice.next())) / total - 0.02;
      b.at({ z, rz: i * 2.4 + dice.spread(0.3) }, () => b.at({ y: 0.008, rx: -dice.range(0.4, 1.05), rz: dice.spread(0.7), ry: dice.spread(0.25) }, () => {
        const color = dice.pick([FIR.mid, FIR.light, FIR.mid, FIR.deep]), light = dice.range(0.85, 1.3), length = dice.range(0.1, 0.165);
        b.use('pine', color, real ? light : light * 1.25);
        if (real) spray(b, length, [0.028, 0.034, 0.05, 0.062, 0.095][level], [8, 2, 1, 1, 1][level]);
        else card(b, SPRIG_U, SPRIG_HALF * [1.35, 1.35, 1.9, 2.4, 3.4][level], length, level ? 1 : 2, 0.05, 1);
      }));
    }
    b.use('pine', '#c2262f', 1.1);
    for (let i = 0; i < [3, 3, 2, 1, 0][level]; i++) {
      const a = 0.5 + i * 0.55, z = 0.02 + seeded(i + 60).spread(0.02);
      ball(b, Math.cos(a) * 0.075, Math.sin(a) * 0.055, z + i * 0.012, 0.014, [7, 6, 4, 3, 3][level], [5, 4, 2, 2, 2][level]);
    }
    b.use('pine', '#d4def0');
    for (let i = 0; i < 3; i += [1, 1, 1, 2, 2][level]) {
      const dice = seeded(i + 80), z = -h + (TWIG * (i + dice.spread(0.25))) / 3;
      b.at({ x: dice.spread(0.035), y: 0.062, z, ry: dice.spread(0.9), rx: 0.04 }, () => {
        const length = dice.range(0.07, 0.11), width = dice.range(0.018, 0.03);
        if (level < 2) sprayCap(b, length, width, 0.012);
        else flake(b, length, width * 1.05, 0.014);
      });
    }
  });
}

const twigs = new Map<number, Builder>();

/** The same piece as a template, for the few things made of fir that move. */
export function twigModel(level: 1 | 3 | 4): Builder {
  let found = twigs.get(level);
  if (!found) twigs.set(level, (found = twig(level, true)));
  return found;
}

export function twigSet({ assembly, district }: Site): InstanceSet {
  const model = (level: 0 | 1 | 2 | 3 | 4) => assembly.model(`twig-${level}`, () => twig(level));
  return assembly.set(`twig-${district}`, () => new InstanceSet(`twig-${district}`, district, [{ until: 3, model: model(0) }, { until: 8, model: model(1) }, { until: 16, model: model(2) }, { until: 34, model: model(3) }, { until: 90, model: model(4) }]));
}
