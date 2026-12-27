import type { Vec3 } from '../../contracts';
import { LightWork, type LightSite, type Tint } from '../kit/lightwork';
import { arc, curve, type Point2 } from '../kit/shapes';
import { PAINT, SPARK } from '../palette';
import { bow } from './greenery';

/**
 * Figures of wire and light that stand in the snow, on roofs and on balconies. Origins on the ground. Animals and the
 * sleigh look towards +X, everything else faces +Z. Our own designs.
 */

const flat = (points: readonly Point2[], z = 0): Vec3[] => points.map(([x, y]) => [x, y, z]);
const smooth = (points: readonly Vec3[], perSpan = 5) => curve(points, perSpan);
/** Thick in the middle, round at both ends. */
const plump = (r: number, from: number, to: number) => (t: number) => (r + (from - r) * (1 - t) ** 2 * 0.6 + (to - r) * t * t * 0.6) * Math.min(1, Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 6)) + 0.12);

export type DeerPose = 'stand' | 'leap' | 'graze';

/** Two raised wings, curled neck and a little amber bill, facing +X. */
export function swan(site: LightSite): void {
  const w = new LightWork(site, 0.021);
  w.limb(smooth([[-1.03, 0.62, 0], [-0.62, 0.38, 0], [0, 0.31, 0], [0.47, 0.36, 0], [0.68, 0.5, 0]]),
    t => 0.29 * Math.sin(Math.PI * t) ** 0.65 + 0.022, SPARK.white, { oval: 1.18, pitch: 0.095 });
  w.limb(smooth([[0.38, 0.32, 0], [0.68, 0.55, 0], [0.54, 1, 0], [0.46, 1.35, 0], [0.65, 1.61, 0], [0.88, 1.56, 0]]),
    t => 0.069 + 0.14 * (1 - t) ** 5 + 0.05 * t ** 7, SPARK.white, { pitch: 0.055 });
  w.limb([[0.87, 1.56, 0], [0.97, 1.5, 0], [1.08, 1.39, 0]], t => 0.075 - t * 0.053, SPARK.gold, { pitch: 0.042 });
  for (const side of [-1, 1]) {
    w.dot([0.805, 1.62, side * 0.11], SPARK.blue, 0.028);
    for (let k = 0; k < 3; k++) {
      const z = side * (0.32 + k * 0.027);
      w.line(smooth([[0.39, 0.41, z], [0.18, 0.68, z], [-0.35, 0.81 - k * 0.09, z], [-0.91 + k * 0.17, 0.94 - k * 0.18, z],
        [-0.54 + k * 0.14, 0.48 - k * 0.06, z], [-0.04, 0.32, z], [0.39, 0.41, z]]), k === 1 ? SPARK.gold : SPARK.white, { every: 0.052 });
    }
  }
}

interface DeerStyle {
  body?: string;
  /** The first one of a team has a red nose. */
  nose?: boolean;
  young?: boolean;
}

/** Reindeer, 1.1 m at the shoulder and 2.3 m with its antlers. */
export function reindeer(site: LightSite, pose: DeerPose, { body = SPARK.white, nose = false, young = false }: DeerStyle = {}): void {
  const w = new LightWork(site, 0.021), { b } = site;
  const leap = pose === 'leap';
  const trunk = () => {
    w.limb(smooth([[-0.56, 0.02, 0], [-0.25, 0, 0], [0.15, -0.01, 0], [0.5, 0.06, 0]], 6), plump(0.235, 0.19, 0.2), body, { every: 0.052, pitch: 0.082, oval: 0.82 });
    // Neck, head and what grows on it.
    const neck: Vec3[] = pose === 'graze' ? [[0.42, 0.1, 0], [0.66, -0.02, 0], [0.86, -0.3, 0], [0.98, -0.56, 0]] : [[0.38, 0.12, 0], [0.58, 0.3, 0], [0.7, 0.52, 0], [0.76, 0.68, 0]];
    w.limb(smooth(neck), (t) => 0.165 - 0.085 * t, body, { every: 0.05, pitch: 0.075, oval: 0.85 });
    const crown = neck[neck.length - 1];
    b.at({ x: crown[0], y: crown[1], rz: pose === 'graze' ? -0.95 : leap ? 0.05 : -0.06 }, () => {
      w.limb(smooth([[-0.1, 0.02, 0], [0.04, 0.05, 0], [0.2, 0, 0], [0.36, -0.06, 0]]), (t) => 0.105 * Math.min(1, 0.5 + t * 3) * (1 - 0.5 * t), body, { every: 0.045, pitch: 0.06, oval: 0.85 });
      w.dot([0.4, -0.06, 0], nose ? SPARK.ruby : SPARK.warm, nose ? 0.036 : 0.02, nose ? 1.4 : 1);
      if (nose) w.dot([0.4, -0.06, 0], SPARK.ruby, 0.018, 2);
      for (const s of [-1, 1]) {
        w.dot([0.13, 0.08, s * 0.08], SPARK.blue, 0.016, 1.4);
        w.line(smooth([[-0.04, 0.1, s * 0.06], [-0.17, 0.17, s * 0.18], [-0.2, 0.13, s * 0.25], [-0.06, 0.08, s * 0.1]], 3), body, { every: 0.045 });
        if (young) continue;
        // Antlers: a beam that sweeps back and up, and tines that point forward.
        const beam = smooth([[0, 0.12, s * 0.04], [-0.13, 0.3, s * 0.15], [-0.17, 0.52, s * 0.28], [-0.06, 0.74, s * 0.34], [0.1, 0.88, s * 0.3]]);
        w.line(beam, SPARK.gold, { every: 0.04, wire: 0.011, size: 0.022 });
        for (const [k, dx, dy, dz] of [[3, 0.22, 0.12, 0.02], [8, 0.22, 0.16, 0.05], [11, -0.17, 0.17, 0.05], [14, 0.2, 0.05, 0.05]] as const) {
          const p = beam[k];
          w.line(smooth([p, [p[0] + dx * 0.6, p[1] + dy * 0.35, p[2] + s * dz * 0.6], [p[0] + dx, p[1] + dy, p[2] + s * dz]], 3), SPARK.gold, { every: 0.04, wire: 0.009, size: 0.021 });
        }
      }
    });
    // Tail, and a red collar with a bell and a real ribbon.
    w.line(smooth([[-0.62, 0.1, 0], [-0.74, 0.16, 0], [-0.76, 0.04, 0], [-0.64, 0, 0]], 3), body, { every: 0.045 });
    const ring = pose === 'graze' ? { x: 0.62, y: 0.0, rz: -0.75 } : { x: 0.5, y: 0.24, rz: 0.75 };
    b.at(ring, () => {
      for (const dx of [-0.025, 0.025]) w.line(Array.from({ length: 14 }, (_, i): Vec3 => { const a = (i / 14) * Math.PI * 2; return [dx, Math.sin(a) * 0.165, Math.cos(a) * 0.145]; }), SPARK.ruby, { every: 0.036, closed: true, size: 0.022, gain: 1.2 });
      w.dot([0.02, -0.2, 0], SPARK.gold, 0.028, 1.4);
      if (!young && !leap) b.at({ y: -0.16, x: 0.06, ry: Math.PI / 2, rx: 0.5 }, () => bow(b, 0, 0, 0, 0.17, PAINT.red));
    });
  };
  const leg = (path: readonly Vec3[]) => w.limb(smooth(path, 4), (t) => 0.078 * (1 - t) ** 1.2 + 0.03, body, { every: 0.046, pitch: 0.055 });
  if (leap) {
    b.at({ y: 1.28, rz: 0.36 }, () => {
      trunk();
      for (const s of [-1, 1]) {
        leg(s > 0 ? [[0.4, -0.05, 0.12], [0.66, -0.14, 0.13], [0.94, -0.03, 0.13], [1.12, -0.12, 0.13]] : [[0.4, -0.05, -0.12], [0.62, -0.26, -0.13], [0.8, -0.24, -0.13], [0.72, -0.5, -0.13]]);
        leg([[-0.42, -0.02, s * 0.12], [-0.56, -0.26, s * 0.13], [-0.82 - s * 0.05, -0.3, s * 0.13], [-1.12 - s * 0.08, -0.52 + s * 0.04, s * 0.13]]);
      }
    });
    return;
  }
  b.at({ y: 1.0 }, trunk);
  for (const s of [-1, 1]) {
    const step = pose === 'stand' && s > 0 ? 0.12 : 0;
    leg([[0.42, 0.93, s * 0.11], [0.47 + step, 0.52, s * 0.12], [0.42 + step * 0.4, 0.28, s * 0.12], [0.43 + step * 0.5, 0.03, s * 0.12]]);
    leg([[-0.42, 0.96, s * 0.11], [-0.33 - step, 0.62, s * 0.12], [-0.53 - step, 0.38, s * 0.12], [-0.46 - step, 0.03, s * 0.12]]);
  }
}

/** Iron stand that carries a leaping figure. */
export const stand = (site: LightSite, x: number, y: number, height: number): void => {
  new LightWork(site).line([[x, 0, 0], [x * 0.6, height * 0.5, 0], [x, y, 0]], SPARK.warm, { every: 9, wire: 0.018, gain: 0 });
};

/** Box with a net in its own colour, a ribbon over both ways and a bow of light. */
export function giftOfLight(site: LightSite, w: number, h: number, d: number, paper: string, ribbon: string): void {
  const f = new LightWork(site, 0.02), { b } = site, thick = 0.055;
  for (const [ry, wide, deep] of [[0, w, d], [Math.PI / 2, d, w], [Math.PI, w, d], [-Math.PI / 2, d, w]] as const) {
    b.at({ ry }, () => {
      const x = wide / 2, z = deep / 2;
      f.net([[-x + 0.03, 0.02], [-thick, 0.02], [-thick, h], [-x + 0.03, h]], z, paper, { every: 0.082 });
      f.net([[thick, 0.02], [x - 0.03, 0.02], [x - 0.03, h], [thick, h]], z, paper, { every: 0.082 });
      f.line([[-x, 0.02, z], [-x, h, z], [x, h, z]], paper, { every: 0.048, gain: 1.15 });
      for (const s of [-0.5, 0.5]) f.line([[s * thick, 0.02, z], [s * thick, h, z]], ribbon, { every: 0.045, wire: 0, size: 0.023 });
      f.line([[0, h + 0.005, z], [0, h + 0.005, 0]], ribbon, { every: 0.045, size: 0.023 });
    });
  }
  // Four loops and two tails.
  for (let i = 0; i < 4; i++) b.at({ y: h, ry: (i / 4) * Math.PI * 2 + 0.5 }, () => f.line(smooth([[0, 0, 0], [0.07, 0.13, 0.03], [0.2, 0.17, 0], [0.2, 0.05, -0.03], [0, 0, 0]], 4).map(([x, y, z]): Vec3 => [x * (0.6 + w * 0.6), y * (0.6 + w * 0.6), z]), ribbon, { every: 0.036, size: 0.021 }));
}

const SLEIGH: Point2[] = [
  [-0.95, 0.42], [-0.3, 0.32], [0.45, 0.32], [0.86, 0.42], [1.1, 0.7], [1.16, 1.0], [1.05, 1.13], [0.93, 1.04], [0.97, 0.9], [0.86, 0.76],
  [0.5, 0.7], [0.0, 0.74], [-0.42, 0.95], [-0.72, 1.26], [-0.98, 1.44], [-1.17, 1.36], [-1.16, 1.18], [-1.04, 0.86],
];

/** Red sleigh with a golden rim, full of presents. */
export function sleighOfLight(site: LightSite): void {
  const f = new LightWork(site, 0.022), { b } = site;
  const rim = curve(flat(SLEIGH), 4, true), outline = rim.map(([x, y]) => [x, y] as const);
  for (const s of [-1, 1]) {
    const z = s * 0.42;
    f.net(outline, z, SPARK.ruby, { every: 0.078 });
    f.line(rim.map(([x, y]): Vec3 => [x, y, z]), SPARK.gold, { every: 0.045, closed: true, wire: 0.012, gain: 1.15 });
    f.line(smooth([[-1.25, 0.12, z], [-0.7, 0.05, z], [0.7, 0.05, z], [1.25, 0.12, z], [1.52, 0.4, z], [1.46, 0.68, z], [1.26, 0.66, z], [1.28, 0.52, z]]), SPARK.gold, { every: 0.05, wire: 0.014 });
    for (const x of [-0.7, 0, 0.62]) f.line([[x, 0.06, z], [x, 0.36, z]], SPARK.white, { every: 0.05, wire: 0.012 });
  }
  // Back rest and dashboard close the body.
  for (const [x, y] of [[-1.14, 1.25], [-1.08, 1.0], [-1.0, 0.74], [1.04, 0.9], [0.98, 0.66]] as const) f.line([[x, y, -0.4], [x, y, 0.4]], SPARK.ruby, { every: 0.075 });
  for (const [x, y, z, w, h, paper, ribbon, ry] of [
    [-0.55, 0.5, 0.0, 0.52, 0.72, SPARK.green, SPARK.white, 0.1], [0.02, 0.48, 0.08, 0.46, 0.52, SPARK.white, SPARK.ruby, -0.15], [0.5, 0.48, -0.04, 0.38, 0.42, SPARK.blue, SPARK.gold, 0.25], [-0.16, 1.02, -0.02, 0.3, 0.26, SPARK.violet, SPARK.white, 0.5],
  ] as const) b.at({ x, y, z, ry }, () => giftOfLight(site, w, h, w, paper, ribbon));
}

/** Large ribbon bow, `size` metres from its knot to the end of a loop. Facing +Z and as fine from behind. */
export function bowOfLight(site: LightSite, size: number): void {
  const f = new LightWork(site, 0.03, 1), { b } = site;
  b.at({ s: size }, () => {
    for (const s of [-1, 1]) {
      const loop = curve(([[0.06, 0.05], [0.36, 0.42], [0.8, 0.54], [1.0, 0.26], [0.92, -0.16], [0.6, -0.24], [0.28, -0.08], [0.06, -0.04]] as const).map(([x, y]): Vec3 => [s * x, y, 0]), 5, true);
      const inner = loop.map(([x, y]): Vec3 => [s * 0.5 + (x - s * 0.5) * 0.74, 0.13 + (y - 0.13) * 0.7, 0.03]);
      f.line(loop, SPARK.white, { every: 0.036, closed: true, wire: 0.012, gain: 1.35 });
      f.line(inner, SPARK.warm, { every: 0.05, closed: true, gain: 0.9 });
      f.net(inner.map(([x, y]) => [x, y] as const), 0, SPARK.gold, { every: 0.1, size: 0.02, gain: 0.7 });
      const tail = curve(([[0.05, -0.08], [0.2, -0.4], [0.3, -0.78], [0.5, -1.16], [0.62, -0.98], [0.78, -1.04], [0.6, -0.66], [0.42, -0.34], [0.14, -0.04]] as const).map(([x, y]): Vec3 => [s * x, y, 0]), 4, true);
      f.line(tail, SPARK.white, { every: 0.04, closed: true, wire: 0.012, gain: 1.2 });
    }
    for (const r of [0.06, 0.13]) f.line(flat(arc(0, 0.01, r, 0, Math.PI * 2, 14).slice(0, 14)), SPARK.gold, { every: 0.036, closed: true, gain: 1.4 });
  });
}

/** Two reins from the sleigh to the collars of a pair. */
export function reins(site: LightSite, from: Vec3, to: Vec3, gap: number): void {
  const f = new LightWork(site, 0.018);
  for (const s of [-1, 1]) f.line(smooth([[from[0], from[1], s * from[2]], [(from[0] + to[0]) / 2, Math.min(from[1], to[1]) - 0.06, s * (from[2] + gap) * 0.5], [to[0], to[1], s * gap]], 8), SPARK.gold, { every: 0.07, wire: 0.006 });
}

/** Snowman of three wound balls with a hat, a green scarf and a carrot of orange light, 2.3 m tall. */
export function snowmanOfLight(site: LightSite, { hat = SPARK.ruby as string, scarf = SPARK.green as string } = {}): void {
  const f = new LightWork(site, 0.022), { b } = site;
  const ball = (y: number, r: number, from: number, to: number, skip?: (p: Vec3) => boolean) =>
    f.limb([[0, y - r * from, 0], [0, y, 0], [0, y + r * to, 0]], (t) => { const h = -from + (from + to) * t; return r * Math.sqrt(Math.max(0.01, 1 - h * h)); }, SPARK.white, { every: 0.064, pitch: 0.07, skip, wire: 0.006 });
  const button = (y: number) => (p: Vec3) => p[2] > 0 && Math.abs(p[0]) < 0.075 && Math.abs(p[1] - y) < 0.07;
  ball(0.5, 0.52, 0.94, 0.8, (p) => button(0.62)(p));
  ball(1.16, 0.385, 0.72, 0.8, (p) => button(1.06)(p) || button(1.26)(p));
  // The face stays dark, and what lies behind it too, so that its few lights can be read.
  ball(1.66, 0.275, 0.72, 0.86, (p) => Math.abs(p[0]) < 0.185 && p[1] > 1.52 && p[1] < 1.84);
  for (const [y, z] of [[0.62, 0.51], [1.06, 0.375], [1.26, 0.37]] as const) f.dot([0, y, z], SPARK.ruby, 0.028, 1.4);
  for (const s of [-1, 1]) {
    f.dot([s * 0.105, 1.785, 0.235], SPARK.blue, 0.024, 1.5);
    // Arms of twigs with mittens.
    f.line(smooth([[s * 0.33, 1.26, 0.05], [s * 0.6, 1.36, 0.08], [s * 0.82, 1.56, 0.1]], 4), SPARK.warm, { every: 0.045, wire: 0.014 });
    b.at({ x: s * 0.86, y: 1.56, z: 0.1, rz: -s * 0.5 }, () => f.limb([[0, 0, 0], [0, 0.1, 0], [0, 0.21, 0]], (t) => 0.085 * Math.sqrt(Math.max(0.04, 1 - (2 * t - 1) ** 2)), hat, { every: 0.042, pitch: 0.045, wire: 0 }));
  }
  for (const [x, y] of [[-0.12, 1.625], [-0.065, 1.578], [0, 1.56], [0.065, 1.578], [0.12, 1.625]] as const) f.dot([x, y, 0.25], SPARK.ruby, 0.014, 1.2);
  // Seen from the front the carrot is one orange light, from the side a row that gets smaller.
  for (let i = 0; i < 6; i++) f.dot([0, 1.69 - i * 0.006, 0.26 + i * 0.045], SPARK.orange, 0.026 - i * 0.003, 0.8);
  // Scarf with a hanging end, then the hat.
  const wrap = Array.from({ length: 21 }, (_, i): Vec3 => { const a = (i / 20) * Math.PI * 2; return [Math.sin(a) * 0.255, 1.455 + Math.cos(a) * -0.02, Math.cos(a) * 0.25]; });
  f.limb(wrap, () => 0.062, scarf, { every: 0.045, pitch: 0.06, gain: 1.15 });
  for (const dx of [-0.055, 0, 0.055]) f.line(smooth([[0.13 + dx, 1.42, 0.25], [0.18 + dx, 1.25, 0.37], [0.22 + dx, 1.05, 0.4], [0.24 + dx, 0.9, 0.42]], 4), scarf, { every: 0.045, gain: 1.15 });
  b.at({ y: 1.86, rz: -0.13, x: 0.02 }, () => {
    f.limb([[0, 0.02, 0], [0, 0.2, 0], [0, 0.4, 0]], (t) => 0.2 - 0.02 * t, (_i, t) => (t < 0.24 ? SPARK.gold : hat), { every: 0.045, pitch: 0.05 });
    for (const r of [0.05, 0.11, 0.17]) f.line(flat(arc(0, 0, r, 0, Math.PI * 2, 16).slice(0, 16)).map(([x, z]): Vec3 => [x, 0.41, z]), hat, { every: 0.05, closed: true, wire: 0 });
    for (const r of [0.24, 0.29, 0.335]) f.line(flat(arc(0, 0, r, 0, Math.PI * 2, 18).slice(0, 18)).map(([x, z]): Vec3 => [x, 0.01, z]), hat, { every: 0.048, closed: true });
  });
}

/** Candy cane wound in red and white stripes, hooking towards +X. */
export function caneOfLight(site: LightSite, h: number, r = h * 0.042, stripe: string = SPARK.ruby): void {
  const f = new LightWork(site, 0.022), hook = h * 0.15, y = h - hook - r;
  const path: Vec3[] = [[0, 0, 0], [0, y * 0.5, 0], ...arc(hook, y, hook, Math.PI, -0.22, 12).map(([x, py]): Vec3 => [x, py, 0])];
  const total = y + hook * (Math.PI + 0.22), band: Tint = (_, t, a) => ((((t * total) / (r * 5.2) + a / (Math.PI * 2)) % 1) + 1) % 1 < 0.5 ? stripe : SPARK.white;
  f.limb(path, (t) => r * Math.min(1, (1 - t) * 30 + 0.3), band, { every: 0.037, pitch: 0.046, wire: 0.005, gain: 1.05 });
}

/** Angel in profile with raised wings and a golden trumpet, 2.1 m tall, looking towards +X. */
export function angelOfLight(site: LightSite): void {
  const f = new LightWork(site, 0.021), { b } = site;
  // Gown with a golden hem and pleats that swing backwards.
  f.limb([[-0.09, 0.04, 0], [-0.03, 0.55, 0], [0.02, 1.1, 0], [0.03, 1.42, 0], [0.02, 1.53, 0]], (t) => 0.47 * (1 - t) ** 1.25 + 0.12 * Math.min(1, (1.02 - t) * 6), (_i, t) => (t < 0.06 ? SPARK.gold : SPARK.white), { every: 0.062, pitch: 0.075, oval: 0.8 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    f.line(smooth([[0.02 + Math.cos(a) * 0.13, 1.08, Math.sin(a) * 0.11], [-0.03 + Math.cos(a) * 0.27, 0.6, Math.sin(a) * 0.22], [-0.09 + Math.cos(a) * 0.49, 0.03, Math.sin(a) * 0.4]], 4), SPARK.gold, { every: 0.07 });
  }
  b.at({ x: 0.06, y: 1.7, rz: 0.12 }, () => {
    f.limb([[0, -0.13, 0], [0, 0, 0], [0, 0.135, 0]], (t) => 0.135 * Math.sqrt(Math.max(0.05, 1 - (2 * t - 1) ** 2)), (_i, t, a) => (t > 0.62 || Math.cos(a) < -0.25 ? SPARK.gold : SPARK.white), { every: 0.042, pitch: 0.044 });
    f.line(flat(arc(0, 0, 0.15, 0, Math.PI * 2, 16).slice(0, 16)).map(([x, z]): Vec3 => [x, 0.235, z]), SPARK.gold, { every: 0.034, closed: true, wire: 0.008, gain: 1.35 });
    // Trumpet with a wide bell, lifted towards the sky.
    f.limb(smooth([[0.14, -0.02, 0], [0.5, 0.06, 0], [0.86, 0.14, 0], [1.0, 0.17, 0]], 5), (t) => 0.018 + 0.13 * t ** 6, SPARK.gold, { every: 0.034, pitch: 0.036, gain: 1.3, wire: 0.004 });
  });
  for (const s of [-1, 1]) f.limb(smooth([[0.04, 1.44, s * 0.13], [0.26, 1.32, s * 0.2], [0.46, 1.52, s * 0.1], [0.5, 1.72, s * 0.03]], 4), (t) => 0.07 - 0.035 * t, SPARK.white, { every: 0.045, pitch: 0.05 });
  // Wings: three rows of feathers, spread to both sides.
  const wing: Point2[] = [[0, 0], [-0.16, 0.28], [-0.42, 0.56], [-0.78, 0.74], [-0.88, 0.62], [-0.86, 0.4], [-0.76, 0.12], [-0.62, -0.14], [-0.44, -0.34], [-0.2, -0.36], [-0.04, -0.2]];
  for (const s of [-1, 1]) {
    b.at({ x: -0.06, y: 1.32, z: s * 0.07, ry: s * 0.55 }, () => {
      const edge = curve(flat(wing), 4, true);
      f.line(edge, SPARK.cool, { every: 0.04, closed: true, wire: 0.009, gain: 1.2 });
      f.net(edge.map(([x, y]) => [x, y] as const), 0, SPARK.cool, { every: 0.082 });
      for (const [x, y] of [[-0.8, 0.3], [-0.66, 0.02], [-0.5, -0.2], [-0.27, -0.32]] as const) f.line(smooth([[-0.06, 0.02, 0], [x * 0.6, y * 0.45 + 0.13, 0.02], [x, y, 0]], 4), SPARK.white, { every: 0.05 });
    });
  }
}

/** Five-pointed star of radius `r` around the origin, both faces folded to a ridge. */
export function starOfLight(site: LightSite, r: number, tail = false): void {
  const f = new LightWork(site, 0.022);
  const point = (i: number, k = 1): Point2 => { const a = Math.PI / 2 + (i / 10) * Math.PI * 2, q = (i % 2 ? r * 0.42 : r) * k; return [Math.cos(a) * q, Math.sin(a) * q]; };
  const outline = Array.from({ length: 10 }, (_, i) => point(i));
  f.line(flat(outline), SPARK.gold, { every: 0.042, closed: true, wire: 0.012, gain: 1.25 });
  f.line(flat(Array.from({ length: 10 }, (_, i) => point(i, 0.62))), SPARK.white, { every: 0.055, closed: true });
  const rise = (x: number, y: number) => 0.2 * r * (1 - Math.min(1, Math.hypot(x, y) / r));
  for (const s of [-1, 1]) {
    f.net(outline.map(([x, y]) => [x * 0.92, y * 0.92] as const), (x, y) => s * rise(x, y), SPARK.warm, { every: 0.09 });
    for (let i = 0; i < 10; i++) f.line([[0, 0, s * r * 0.2], [...outline[i], 0]], SPARK.gold, { every: 0.055 });
  }
  if (!tail) return;
  // A comet's tail, falling away to the left.
  for (let i = 0; i < 6; i++) {
    const v = (i - 2.5) / 2.5, long = r * (3.4 - Math.abs(v) * 1.1);
    f.line(smooth([[-r * 0.35, v * r * 0.4, 0], [-long * 0.5, v * r * 0.6 - long * 0.1, 0], [-long, v * r * 0.95 - long * 0.42, 0]], 6), (_n, t) => (t < 0.45 ? SPARK.gold : t < 0.75 ? SPARK.white : SPARK.cool), { every: 0.07 });
  }
}
