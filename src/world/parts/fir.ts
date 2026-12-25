import { FAR, NEAR, template, type Builder } from '../kit/builder';
import { InstanceSet, type Level } from '../kit/instances';
import { noise2, smoothstep, type Dice } from '../kit/math';
import { ball, lathe, surface, tube } from '../kit/shapes';
import { SNOW } from '../kit/snow';
import { FIR, PAINT } from '../palette';
import type { Site } from '../site';

/** Conifers and everything made of fir twigs. Needles are real geometry, so all of it comes in detail levels. */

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
function boughSnow(b: Builder, dice: Dice, count: number, width: number, thick: number, segments: number, rings: number): void {
  b.use('snow', SNOW);
  for (let i = 0; i < count; i++) {
    const t = 0.14 + (0.74 * (i + dice.range(0.15, 0.85))) / count;
    // Broad near the trunk, narrow where the bough gives way under its load.
    const body = (1 - 0.62 * t) * dice.range(0.55, 1.15);
    clump(b, dice.spread(width * 0.55), t, width * body, (0.36 / count) * dice.range(0.7, 1.25), thick * dice.range(0.6, 1.2), dice.next() * 40, segments, rings);
  }
}

export interface BoughStyle {
  pairs: number;
  /** Needle pairs on the longest side twig; short twigs get fewer, so needles keep their size. */
  teeth: number;
  snow: 'pillows' | 'pads' | 'caps' | 'none';
  /** Heaps of snow along the middle. */
  heaps?: number;
  /** Corners of the plainest heaps. */
  corners?: number;
  /** Share of side twigs that carry snow of their own. */
  load?: number;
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
  b.use('pine', FIR.mid, shade);
  needles(1, s.lead.width, s.lead.teeth);
  if (s.snow === 'caps' && !s.heaps) {
    b.use('snow', SNOW);
    b.at({ y: 0.014 }, () => sprayCap(b, 0.8, s.reach * 0.2, 0.026));
  } else if (s.snow !== 'none') {
    const [segments, rings] = s.snow === 'pillows' ? [10, 4] : s.snow === 'pads' ? [8, 3] : [s.corners ?? 6, 1];
    b.at({ y: 0.008 }, () => boughSnow(b, dice, s.heaps ?? 5, s.reach * (s.pad ?? 0.24), s.snow === 'pillows' ? 0.032 : 0.036, segments, rings));
  }
  for (let i = 0; i < s.pairs; i++) {
    for (const side of [-1, 1]) {
      const t = 0.16 + (0.74 * (i + (side > 0 ? 0.45 : 0))) / s.pairs;
      const l = s.reach * (1 - 0.68 * t) * dice.range(0.78, 1.18);
      const turn = side * dice.range(0.62, 1.02);
      b.at({ y: droopAt(t), z: t, ry: turn, rx: dice.range(-0.1, 0.32), rz: -side * dice.range(0.02, 0.4) }, () => {
        b.use('pine', dice.chance(0.35) ? FIR.light : FIR.mid, dice.range(0.82, 1.28) * shade);
        needles(l, l * s.slim, Math.max(2, Math.round((s.teeth * l) / s.reach)));
        // Snow stays on the inner half; the tips have shaken theirs off and stay green.
        if (s.snow === 'none' || !dice.chance(s.load ?? 0.6)) return;
        b.use('snow', SNOW);
        b.at({ y: 0.012 }, () => sprayCap(b, l * dice.range(0.45, 0.72), l * (s.snow === 'caps' ? 0.13 : s.snow === 'pads' ? 0.07 : 0.062), s.snow === 'pillows' ? 0.013 : 0.018, s.snow === 'pillows'));
      });
    }
  }
}

const FIR_STYLES: Record<'near' | 'mid' | 'far' | 'distant', { tiers: number; around: number; style: BoughStyle }> = {
  near: { tiers: 17, around: 9, style: { pairs: 8, teeth: 11, snow: 'pads', heaps: 4, load: 0.36, pad: 0.24, reach: 0.42, lead: { width: 0.05, teeth: 26 }, slim: 0.14 } },
  mid: { tiers: 14, around: 8, style: { pairs: 6, teeth: 5, snow: 'caps', heaps: 4, load: 0.25, pad: 0.24, reach: 0.44, lead: { width: 0.07, teeth: 9 }, slim: 0.18 } },
  far: { tiers: 12, around: 7, style: { pairs: 3, teeth: 2, snow: 'caps', heaps: 2, load: 0.2, pad: 0.24, reach: 0.5, lead: { width: 0.12, teeth: 4 }, slim: 0.26 } },
  distant: { tiers: 10, around: 7, style: { pairs: 0, teeth: 2, snow: 'caps', reach: 0.8, lead: { width: 0.4, teeth: 3 }, slim: 0.3 } },
};

/** Fir of height one with layered skirts of drooping boughs. */
function fir(dice: Dice, level: keyof typeof FIR_STYLES): Builder {
  const { tiers, around, style } = FIR_STYLES[level];
  const spread = 0.3;
  return template((b) => {
    b.use('pine', BARK);
    lathe(b, [[0.028, -0.03], [0.02, 0.2], [0.006, 0.96]], { segments: 6, grainUp: true });
    // A dark heart, so that no sky shows through the skirts.
    b.use('pine', FIR.deep, 0.5);
    lathe(b, [[0.03, 0.05], [spread * 0.26, 0.1], [spread * 0.19, 0.36], [spread * 0.09, 0.68], [0, 0.88]], { segments: 9, crease: 9 });
    // Inner twigs hide its smooth outline.
    const inner = level === 'near' ? 240 : level === 'mid' ? 110 : level === 'far' ? 40 : 0;
    for (let i = 0; i < inner; i++) {
      const f = ((i + 0.5) / inner) ** 1.35, a = i * 2.399, r = spread * 0.24 * (1 - f) * 0.92;
      b.use('pine', dice.chance(0.5) ? FIR.light : FIR.mid, dice.range(0.7, 1.05));
      b.only(NEAR, () => b.at({ x: Math.sin(a) * r, y: 0.1 + 0.78 * f, z: Math.cos(a) * r, ry: a + dice.spread(0.5), rx: dice.range(-0.1, 0.75), rz: dice.spread(0.6) }, () => spray(b, (0.17 - f * 0.09) * dice.range(0.8, 1.2), level === 'near' ? 0.015 : level === 'mid' ? 0.026 : 0.045, level === 'near' ? 11 : level === 'mid' ? 5 : 2)));
    }
    for (let k = 0; k < tiers; k++) {
      const f = k / (tiers - 0.35);
      const y = 0.09 + 0.85 * f ** 0.94;
      const reach = spread * (1 - f) ** 0.86 + 0.035;
      const count = Math.max(5, Math.round(around - f * 4));
      const offset = k * 2.4;
      // Every other whorl is shorter and fills the gap behind the long one.
      const inset = level === 'near' && k % 2 ? 0.78 : 1;
      for (let i = 0; i < count; i++) {
        const a = offset + ((i + dice.spread(0.2)) / count) * Math.PI * 2;
        // Low boughs hang under their load, the crown reaches up.
        b.at({ y: y + dice.spread(0.012), ry: a, rx: 0.3 - f * 0.85 + dice.spread(0.07), rz: dice.spread(0.14), s: reach * inset * dice.range(0.86, 1.14) }, () => bough(b, dice, style, dice.range(0.9, 1.1)));
      }
    }
    b.use('pine', FIR.light);
    for (let i = 0; i < 5; i++) b.at({ y: 0.9, ry: (i / 5) * Math.PI * 2, rx: -1.15 }, () => spray(b, 0.1, 0.016, 4));
  });
}

/** Firs of one district. Distances are in tree heights, so small potted firs refine as late as they should. */
export function firSet({ assembly, dice, district }: Site, backdrop = false): InstanceSet {
  const name = backdrop ? 'fir-skyline' : `fir-${district}`;
  return assembly.set(name, () => {
    const model = (level: keyof typeof FIR_STYLES) => assembly.model(`fir-${level}`, () => fir(dice, level));
    const levels: Level[] = backdrop
      ? [{ until: 5, model: model('far') }, { until: Infinity, model: model('distant') }]
      : [{ until: 1.45, model: model('near') }, { until: 2.9, model: model('mid') }, { until: 7.5, model: model('far') }, { until: Infinity, model: model('distant') }];
    return new InstanceSet(name, district, levels, { relative: true, shadow: !backdrop });
  });
}

/** Round evergreen shrub of radius one with a thick hood of snow and red berries. */
function shrub(dice: Dice, twigs: number, teeth: number, berries: number, fine: boolean): Builder {
  return template((b) => {
    const swell = (a: number, y: number) => 0.92 + 0.16 * noise2(Math.sin(a) * 1.7 + 4, Math.cos(a) * 1.7 + y * 1.5, 93);
    const rise = 0.72, tall = 0.78;
    b.use('pine', FIR.deep, 0.5);
    lathe(b, [[0.4, 0], [0.58, 0.25], [0.62, 0.6], [0.56, 0.9], [0.4, 1.12], [0.2, 1.24], [0, 1.28]], { segments: fine ? 16 : 9, crease: 9, shape: swell });
    for (let i = 0; i < twigs; i++) {
      const h = (i + 0.5) / twigs, a = i * 2.399;
      // Even points on the visible part of the ball.
      const up = -0.8 + 1.6 * h;
      const ring = Math.sqrt(1 - Math.min(1, up * up));
      const r = dice.range(0.62, 0.74) * swell(a, up);
      // Shoots grow outwards and up; below the hood they lie flat under its weight.
      const tilt = up > 0.2 ? -0.05 : -0.5;
      b.at({ x: Math.sin(a) * ring * r, y: rise + up * tall * 0.92, z: Math.cos(a) * ring * r, ry: a + dice.spread(0.6), rx: tilt + dice.spread(0.4), rz: dice.spread(0.8) }, () => {
        b.use('pine', dice.pick([FIR.mid, FIR.light, FIR.mid]), dice.range(0.85, 1.35));
        const l = dice.range(0.27, 0.42);
        spray(b, l, fine ? 0.06 : 0.17, teeth);
        // Small loads on the shoulders lead over from the hood to the bare green.
        if (up < -0.25 || !dice.chance(fine ? 0.4 : 0.5)) return;
        b.use('snow', SNOW);
        b.at({ y: 0.01 }, () => sprayCap(b, l * 1.02, fine ? 0.055 : 0.1, 0.035, fine));
      });
    }
    b.use('pine', PAINT.red);
    for (let i = 0; i < berries; i++) {
      const a = i * 2.399 + dice.spread(0.3), up = dice.range(-0.4, 0.4), ring = Math.sqrt(1 - up * up) * dice.range(0.86, 0.95);
      ball(b, Math.sin(a) * ring, rise + up * tall, Math.cos(a) * ring, 0.036, fine ? 9 : 4, fine ? 6 : 2);
    }
    b.use('snow', SNOW);
    const columns = fine ? 33 : 13, rows = fine ? 11 : 6;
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
  return assembly.set(`shrub-${district}`, () => new InstanceSet(`shrub-${district}`, district, [
    { until: 14, model: assembly.model('shrub-near', () => shrub(dice, 420, 7, 16, true)) },
    { until: Infinity, model: assembly.model('shrub-far', () => shrub(dice, 90, 2, 7, false)) },
  ], { relative: true, shadow: true }));
}

/** Length of one garland segment at scale one. */
export const TWIG = 0.24;

/** Bushy piece of fir garland along Z with berries and a dusting of snow on its upper side. One material. */
function twig(dice: Dice, level: 0 | 1 | 2 | 3): Builder {
  return template((b) => {
    const h = TWIG / 2;
    if (level === 3) {
      // From across the street a few fat tufts give the same ragged outline.
      for (let i = 0; i < 7; i++) {
        b.use('pine', i % 3 ? FIR.mid : FIR.light, dice.range(0.75, 1.1));
        b.at({ z: -h * 1.2 + (TWIG * i) / 6, rz: i * 2.4 }, () => b.at({ y: -0.01, rx: -dice.range(0.4, 0.8) }, () => spike(b, dice.range(0.14, 0.18), 0.055)));
      }
      b.use('pine', '#c3cfe2');
      b.at({ y: 0.055 }, () => clump(b, 0, 0, 0.032, 0.09, 0.02, dice.next() * 9, 5, 1));
      return;
    }
    if (level === 2) {
      // A thin dark core that vanishes among swept needles on every side.
      b.use('pine', FIR.deep, 0.7);
      tube(b, [[0, 0, -h * 1.1], [0, 0, h * 1.1]], 0.024, 3);
      for (let i = 0; i < 11; i++) {
        b.use('pine', i % 3 ? FIR.mid : FIR.light, dice.range(0.8, 1.25));
        b.at({ z: -h + (TWIG * i) / 11, rz: i * 2.4 }, () => b.at({ y: 0.01, rx: -dice.range(0.55, 1.05), ry: dice.spread(0.4) }, () => spike(b, dice.range(0.1, 0.155), 0.021)));
      }
      b.use('pine', '#c3cfe2');
      // Frosted needles instead of a heap, which would repeat along a wreath like a row of beads.
      for (const [z, roll] of [[-h * 0.9, 0.5], [-h * 0.1, -0.6], [h * 0.5, 0.1]]) b.at({ z, rz: roll }, () => b.at({ y: 0.022, rx: -0.5 }, () => spike(b, 0.12, 0.021)));
      return;
    }
    b.use('pine', FIR.deep, 0.6);
    tube(b, [[0, 0, -h * 1.05], [0, 0, h * 1.05]], level ? 0.03 : 0.022, 5);
    const count = level ? 12 : 22;
    for (let i = 0; i < count; i++) {
      const z = -h + (TWIG * (i + dice.next())) / count - 0.02;
      b.at({ z, rz: i * 2.4 + dice.spread(0.3) }, () => b.at({ y: 0.008, rx: -dice.range(0.4, 1.05), rz: dice.spread(0.7), ry: dice.spread(0.25) }, () => {
        b.use('pine', dice.pick([FIR.mid, FIR.light, FIR.mid, FIR.deep]), dice.range(0.85, 1.3));
        spray(b, dice.range(0.1, 0.165), level ? 0.043 : 0.028, level ? 3 : 8);
      }));
    }
    b.use('pine', '#c2262f', 1.1);
    for (let i = 0; i < (level ? 1 : 3); i++) {
      const a = 0.5 + i * 0.55, z = 0.02 + dice.spread(0.02);
      ball(b, Math.cos(a) * 0.075, Math.sin(a) * 0.055, z + i * 0.012, 0.014, level ? 4 : 7, level ? 2 : 5);
    }
    b.use('pine', level ? '#b4c1d6' : '#dfe8f6');
    for (let i = 0; i < (level ? 2 : 5); i++) {
      const z = -h + (TWIG * i) / (level ? 2 : 5);
      b.at({ x: dice.spread(0.035), y: 0.062, z, ry: dice.spread(0.9), rx: 0.04 }, () => sprayCap(b, dice.range(0.07, 0.11), dice.range(0.018, 0.03) * (level ? 0.65 : 1), 0.012));
    }
  });
}

export function twigSet({ assembly, dice, district }: Site): InstanceSet {
  const model = (level: 0 | 1 | 2 | 3) => assembly.model(`twig-${level}`, () => twig(dice, level));
  return assembly.set(`twig-${district}`, () => new InstanceSet(`twig-${district}`, district, [{ until: 2.3, model: model(0) }, { until: 4.7, model: model(1) }, { until: 9.5, model: model(2) }, { until: 45, model: model(3) }]));
}
