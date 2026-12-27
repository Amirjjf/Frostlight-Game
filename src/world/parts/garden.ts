import type { Vec3 } from '../../contracts';
import { linearRgb, type Builder } from '../kit/builder';
import { fbm2, lerp, noise2, smoothstep } from '../kit/math';
import { arc, ball, beam, box, curve, lathe, surface, tube } from '../kit/shapes';
import { SNOW, snowDome, snowPad } from '../kit/snow';
import { BRASS, FIR, IRON, LIGHT, PAINT, SPARK, STONE, TIMBER, WOOD, type LightMix } from '../palette';
import type { Site } from '../site';
import { bow, garland, sprig, wreath } from './greenery';
import { sparkString } from './houseLights';
import { RoofShape, roof } from './roof';

/** What stands in front of the small houses of Lantern Lane: walls that follow the lane, gates, porches and hedges. */

type Line = readonly (readonly [number, number])[];

/** Even steps along a line that bends softly through all its points. */
export function softLine(points: Line, step: number): { x: number; z: number; turn: number }[] {
  const path = curve(points.map(([x, z]): Vec3 => [x, 0, z]), 10), out: { x: number; z: number; turn: number }[] = [];
  let next = 0;
  for (let i = 1; i < path.length; i++) {
    const [px, , pz] = path[i - 1], [qx, , qz] = path[i], l = Math.hypot(qx - px, qz - pz), turn = Math.atan2(-(qz - pz), qx - px);
    for (; next < l; next += step) out.push({ x: px + ((qx - px) * next) / l, z: pz + ((qz - pz) * next) / l, turn });
    next -= l;
  }
  const [ex, , ez] = path[path.length - 1];
  out.push({ x: ex, z: ez, turn: out[out.length - 1].turn });
  return out;
}

const COURSE = 0.235, THICK = 0.4;
/** Paler than the stone of the houses, so that the low walls stand out from the snow in the shade as well. */
const RUBBLE = { grey: '#87848e', warm: '#978b80' } as const;

/** Low wall of rough stone along a bent line, under a thick roll of snow. `top` and `foot` give its heights by place. */
export function curvedWall(site: Site, points: Line, top: (x: number, z: number) => number, foot: (x: number, z: number) => number): void {
  const { b, dice } = site, path = softLine(points, 0.05), length = (path.length - 1) * 0.05;
  const at = (s: number) => path[Math.min(path.length - 1, Math.max(0, Math.round(s / 0.05)))];
  let rows = 0;
  for (const { x, z } of path) rows = Math.max(rows, Math.ceil((top(x, z) - foot(x, z) + 0.12) / COURSE));
  for (let row = 0; row < rows; row++) {
    for (let s = 0; s < length - 0.04; ) {
      const w = Math.min(dice.range(0.26, 0.74), length - s), { x, z, turn } = at(s + w / 2), y = top(x, z) - COURSE * (row + 0.5);
      if (y > foot(x, z) - 0.14) {
        b.use('stone', dice.chance(0.25) ? RUBBLE.warm : RUBBLE.grey, dice.range(0.78, 1.22));
        b.at({ x, y, z, ry: turn }, () => box(b, 0, 0, dice.spread(0.02), w - 0.016, COURSE - 0.016, THICK + dice.spread(0.03), 0.045));
      }
      s += w;
    }
  }
  // Mortar in the depth of the joints.
  b.use('stone', STONE.dark, 0.6);
  for (let s = 0; s < length; s += 0.5) {
    const w = Math.min(0.54, length - s), { x, z, turn } = at(s + w / 2), y1 = top(x, z) - 0.03, y0 = foot(x, z) - 0.2;
    b.at({ x, y: (y0 + y1) / 2, z, ry: turn }, () => box(b, 0, 0, 0, w, y1 - y0, THICK - 0.09, 0.01));
  }
  // One long roll of snow, higher in some places and hanging over in others.
  const profile = [[-0.235, -0.05], [-0.285, 0.03], [-0.262, 0.12], [-0.16, 0.19], [0, 0.215], [0.16, 0.19], [0.262, 0.12], [0.285, 0.03], [0.235, -0.05]] as const;
  const steps = Math.max(2, Math.round(length / 0.14) & ~1);
  b.use('snow', SNOW);
  surface(b, profile.length, steps + 1, (i, j, out) => {
    const s = (length * j) / steps, { x, z, turn } = at(s), end = smoothstep(0, 0.16, Math.min(s, length - s)), [u, h] = profile[i];
    const swell = 0.7 + 0.75 * fbm2(x * 0.8, z * 0.8, 301), lean = (noise2(x * 1.3, z * 1.3, 302) - 0.5) * 0.09 * smoothstep(0, 0.12, h), out2 = u * (0.93 + 0.14 * noise2(x * 1.9 + i, z * 1.9, 303)) + lean;
    out[0] = x + Math.sin(turn) * out2;
    out[1] = top(x, z) + (h > 0 ? h * swell * (0.35 + 0.65 * end) : h);
    out[2] = z + Math.cos(turn) * out2;
  }, { coarse: true });
}

/** Square pier beside a gate, 1.2 m high, with a hood of snow. Origin on the ground. */
export function pier(site: Site, height = 1.18, w = 0.5): void {
  const { b, dice } = site, rows = Math.round(height / 0.24), h = height / rows;
  for (let i = -1; i < rows; i++) {
    b.use('stone', dice.chance(0.3) ? RUBBLE.warm : RUBBLE.grey, dice.range(0.86, 1.16));
    box(b, 0, h * (i + 0.5), 0, w + dice.spread(0.012), h - 0.012, w + dice.spread(0.012), 0.032);
  }
  b.use('stone', STONE.light);
  box(b, 0, height + 0.04, 0, w + 0.14, 0.1, w + 0.14, 0.028);
  b.at({ y: height + 0.085 }, () => snowDome(b, (w + 0.12) * 0.66, 0.24, height * 7 + w, 18, 0.05));
}

export type GateKind = 'picket' | 'iron' | 'plank';

/** One leaf that swings from the origin along +X, `w` wide. */
export function gateLeaf(site: Site, w: number, kind: GateKind, color: string): void {
  const { b } = site;
  if (kind === 'iron') {
    b.use('metal', IRON);
    for (let i = 0, n = 7; i <= n; i++) {
      const x = 0.03 + ((w - 0.06) * i) / n, h = 0.82 + 0.16 * Math.sin((i / n) * Math.PI);
      tube(b, [[x, 0.06, 0], [x, h, 0]], 0.014, 5);
      b.at({ x, y: h }, () => lathe(b, [[0.014, 0], [0.03, 0.035], [0, 0.11]], { segments: 6 }));
    }
    for (const y of [0.16, 0.66]) tube(b, [[0, y, 0], [w, y, 0]], 0.017, 5);
    return;
  }
  const n = kind === 'picket' ? 6 : 8, wide = kind === 'picket' ? 0.085 : w / n - 0.012;
  for (let i = 0; i < n; i++) {
    const x = (w * (i + 0.5)) / n, h = 0.88 + (kind === 'picket' ? 0.1 * Math.sin((i / (n - 1)) * Math.PI) : 0);
    b.use('planks', color, 0.86 + ((i * 7) % 5) * 0.06);
    box(b, x, h / 2 + 0.05, 0, wide, h, 0.03, 0.01);
  }
  b.use('timber', color, 0.8);
  for (const y of [0.24, 0.74]) box(b, w / 2, y, -0.03, w, 0.075, 0.035, 0.01);
  beam(b, [0.04, 0.26, -0.03], [w - 0.04, 0.72, -0.03], 0.06, 0.03, { bevel: 0.008, up: [0, 0, 1] });
  b.at({ x: w / 2, y: 0.93 + (kind === 'picket' ? 0.06 : 0) }, () => snowPad(b, w, 0.07, 0.05, { step: 0.12, seed: w * 9, rough: 0.9 }));
}

/** Size of the porch of the cat's cottage, whose roof can be stood on. */
export const CAT_PORCH = { w: 3.3, d: 1.75, back: 2.76, front: 2.46 } as const;

/** Broad roof on four posts with a deep pillow of snow. Origin on the ground in the middle of the door. */
export function broadPorch(site: Site, mix: LightMix): void {
  const { b } = site, { w, d, back, front } = CAT_PORCH, tilt = Math.atan2(back - front, d), mid = (back + front) / 2;
  b.use('timber', TIMBER.brown);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.16);
    box(b, x, front / 2 - 0.02, d - 0.2, 0.17, front - 0.06, 0.17, 0.022, 3);
    box(b, x, 0.2, d - 0.2, 0.26, 0.42, 0.26, 0.03);
    beam(b, [x, front - 0.75, d - 0.2], [x - side * 0.62, front - 0.12, d - 0.2], 0.1, 0.11, { bend: -0.05, seg: 4, up: [0, 0, 1] });
    beam(b, [x, back - 0.12, 0.02], [x, front - 0.1, d - 0.05], 0.13, 0.15);
    // A rail with turned bars on either side of the steps.
    for (const y of [0.42, 0.92]) box(b, x, y, d / 2 + 0.02, 0.07, 0.08, d - 0.55, 0.014);
    for (let i = 0; i < 5; i++) box(b, x, 0.66, 0.42 + i * 0.24, 0.045, 0.46, 0.045, 0.01);
    b.at({ x, y: 0.96, z: d / 2 }, () => snowPad(b, 0.1, d - 0.56, 0.07, { step: 0.16, seed: side + 3 }));
    b.use('timber', TIMBER.brown);
  }
  beam(b, [-w / 2, front - 0.09, d - 0.2], [w / 2, front - 0.09, d - 0.2], 0.17, 0.18, { bevel: 0.024, seg: 3 });
  b.at({ y: mid, z: d / 2, rx: tilt }, () => {
    b.use('planks', WOOD.old, 0.85);
    box(b, 0, 0, 0, w + 0.16, 0.07, d + 0.12, 0.014, 3);
    b.at({ y: 0.03 }, () => snowPad(b, w + 0.14, d + 0.1, 0.2, { step: 0.22, seed: 4.2, over: 0.1, rough: 0.55 }));
  });
  site.icicles([-w / 2 + 0.1, front - 0.02, d + 0.1], [w / 2 - 0.1, front - 0.02, d + 0.1], 4, 0.4);
  const swag = Array.from({ length: 25 }, (_, i): Vec3 => { const t = i / 24; return [-w / 2 + 0.12 + (w - 0.24) * t, front - 0.2 - 0.11 * Math.abs(Math.sin(t * Math.PI * 3)), d - 0.06]; });
  garland(site, swag, { radius: 0.1, bulbs: 'gold', every: 0.24 });
  bow(b, 0, front - 0.2, d + 0.06, 0.24);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.16);
    garland(site, Array.from({ length: 12 }, (_, i): Vec3 => [x + side * 0.02, front - 0.3 - i * 0.14, d - 0.08]), { radius: 0.075, bulbs: 'amber', every: 0.26 });
  }
  sparkString(site, [[-w / 2 - 0.05, front - 0.02, d + 0.1], [w / 2 + 0.05, front - 0.02, d + 0.1]], mix, { every: 0.1, size: 0.026, awake: 0.8 });
  site.shine(0, d + 0.5, [SPARK.gold, SPARK.warm], 4);
}

/** Small steep roof over a door: on two posts with `posts`, otherwise on brackets. Lights run along its edge. */
export function gablePorch(site: Site, w: number, d: number, eaves: number, color: string, mix: LightMix, posts: boolean, seed: number): void {
  const { b } = site, half = w / 2;
  const shape = new RoofShape({ kind: 'gable', half, front: d, back: 0.15, pitch: 0.92, over: 0.2, frontOver: 0.14, color, trim: TIMBER.brown, detail: 0.5, seed, snow: 0.19 });
  b.use('timber', TIMBER.brown);
  for (const side of [-1, 1]) {
    const x = side * (half - 0.1);
    if (posts) {
      box(b, x, eaves / 2, d - 0.1, 0.15, eaves, 0.15, 0.02, 3);
      box(b, x, 0.16, d - 0.1, 0.24, 0.34, 0.24, 0.03);
      beam(b, [x, eaves - 0.62, d - 0.1], [x - side * 0.42, eaves - 0.06, d - 0.1], 0.09, 0.1, { bend: -0.04, seg: 4, up: [0, 0, 1] });
    } else beam(b, [x, eaves - 0.78, 0.03], [x, eaves - 0.08, d - 0.14], 0.1, 0.11, { bend: -0.1, seg: 5, up: [0, 1, 0] });
    beam(b, [x, eaves - 0.04, 0], [x, eaves - 0.04, d], 0.12, 0.13);
  }
  beam(b, [-half + 0.02, eaves - 0.04, d - 0.08], [half - 0.02, eaves - 0.04, d - 0.08], 0.13, 0.14, { bevel: 0.02 });
  // A post and two struts fill the little gable.
  beam(b, [0, eaves, d - 0.08], [0, eaves + shape.rise - 0.08, d - 0.08], 0.1, 0.09, { up: [0, 0, 1] });
  for (const side of [-1, 1]) beam(b, [0, eaves + 0.06, d - 0.08], [side * half * 0.46, eaves + shape.rise * 0.46, d - 0.08], 0.08, 0.07, { bend: 0.05, seg: 4, up: [0, 0, 1] });
  b.at({ y: eaves }, () => roof(site, shape));
  const edge = [-1, 1].flatMap((side): Vec3[] => {
    const line = [0.98, 0.5, 0.06].map((t): Vec3 => { const [x, y, z] = shape.on(side, shape.slope * t, shape.zFront, -0.12); return [x, eaves + y, z + 0.06]; });
    return side < 0 ? line : line.reverse();
  });
  sparkString(site, edge, mix, { every: 0.085, size: 0.026, awake: 0.8 });
  if (posts) for (const side of [-1, 1]) sparkString(site, Array.from({ length: 40 }, (_, i): Vec3 => { const a = i * 0.9, y = eaves - 0.1 - (i / 39) * (eaves - 0.5); return [side * (half - 0.1) + Math.sin(a) * 0.1, y, d - 0.1 + Math.cos(a) * 0.1]; }), mix, { every: 0.07, size: 0.022, awake: 0.8 });
  site.shine(0, d + 0.4, mix, 3.2);
}

/** Clipped hedge along a line, with a hood of snow and swags of light. Origin of the heights is `y`. */
export function hedge(site: Site, points: Line, height: number, y: (x: number, z: number) => number, mix: LightMix): void {
  const { b, dice } = site, path = softLine(points, 0.1), n = path.length - 1, half = 0.3;
  const leaf = linearRgb(FIR.mid), dark = linearRgb(FIR.deep);
  const section = [[-half * 0.92, 0], [-half, height * 0.35], [-half * 1.02, height * 0.72], [-half * 0.8, height * 0.96], [0, height * 1.02], [half * 0.8, height * 0.96], [half * 1.02, height * 0.72], [half, height * 0.35], [half * 0.92, 0]] as const;
  b.use('pine', FIR.mid);
  surface(b, section.length, n + 1, (i, j, out) => {
    const { x, z, turn } = path[j], [u, h] = section[i], end = Math.min(1, 0.55 + Math.min(j, n - j) * 0.25), k = u * end * (0.9 + 0.24 * noise2(x * 3.1 + i * 1.7, z * 3.1, 311));
    out[0] = x + Math.sin(turn) * k;
    out[1] = y(x, z) - 0.05 + h * (0.95 + 0.1 * noise2(x * 2.3, z * 2.3 + i, 312));
    out[2] = z + Math.cos(turn) * k;
  }, { shade: (i, j) => { const k = noise2(i * 1.9, j * 0.9, 313); b.rgb(lerp(dark[0], leaf[0], k), lerp(dark[1], leaf[1], k), lerp(dark[2], leaf[2], k)); return 1; } });
  // Sprigs break its smooth outline.
  for (const { x, z, turn } of path) {
    for (let k = 0; k < 7; k++) {
      const side = dice.chance(0.5) ? 1 : -1, h = dice.range(0.1, 0.92) * height, u = side * half * 0.98;
      b.use('pine', dice.chance(0.4) ? FIR.light : FIR.mid, dice.range(0.7, 1.2));
      sprig(b, [x + Math.sin(turn) * u + dice.spread(0.06), y(x, z) + h, z + Math.cos(turn) * u + dice.spread(0.06)], [Math.sin(turn) * side, dice.range(-0.1, 0.8), Math.cos(turn) * side], dice.range(0.08, 0.14), 0.03);
    }
  }
  const cap = [[-half * 1.04, -0.03], [-half * 1.12, 0.05], [-half * 0.86, 0.14], [0, 0.19], [half * 0.86, 0.14], [half * 1.12, 0.05], [half * 1.04, -0.03]] as const;
  b.use('snow', SNOW);
  surface(b, cap.length, n + 1, (i, j, out) => {
    const { x, z, turn } = path[j], [u, h] = cap[i], end = Math.min(1, 0.4 + Math.min(j, n - j) * 0.3), k = u * (0.9 + 0.2 * noise2(x * 1.7 + i, z * 1.7, 314)) * end;
    out[0] = x + Math.sin(turn) * k;
    out[1] = y(x, z) + height * 0.95 + h * end * (0.65 + 0.8 * fbm2(x * 0.9, z * 0.9, 315));
    out[2] = z + Math.cos(turn) * k;
  });
  for (const side of [-1, 1]) {
    for (let j = 0, i = 0; j < n; j += 0.8, i++) {
      const { x, z, turn } = path[Math.floor(j)], t = (j / 8) % 1, h = height * (0.78 - 0.34 * 4 * t * (1 - t)), u = side * (half + 0.055);
      site.spark(x + Math.sin(turn) * u, y(x, z) + h, z + Math.cos(turn) * u, mix[i % mix.length], 0.026, { awake: 0.75 });
    }
  }
  for (let j = 0; j <= n; j += 8) site.shine(path[j].x, path[j].z, mix, 3.4);
}

/** Red pillar box under a cap of snow. */
export function letterBox(site: Site): void {
  const { b } = site;
  b.use('paint', '#1f2026');
  lathe(b, [[0.33, 0], [0.33, 0.2], [0.29, 0.24], [0.28, 0.26]], { segments: 28, crease: 0.6 });
  b.use('paint', PAINT.red, 1.3);
  lathe(b, [[0.27, 0.25], [0.27, 1.22], [0.3, 1.24], [0.33, 1.28], [0.33, 1.34], [0.3, 1.37], [0.24, 1.42], [0, 1.46]], { segments: 32, crease: 0.6 });
  lathe(b, [[0.272, 1.0], [0.285, 1.01], [0.285, 1.03], [0.272, 1.04]], { segments: 32 });
  // Teeth below the rim, the slot, its hood, a plate with the times, and a small door.
  b.use('paint', PAINT.wine);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; b.at({ x: Math.sin(a) * 0.305, y: 1.225, z: Math.cos(a) * 0.305, ry: a }, () => box(b, 0, 0, 0, 0.045, 0.035, 0.03, 0.006)); }
  b.at({ z: 0.262 }, () => {
    b.use('paint', '#17161b');
    box(b, 0, 1.12, 0.004, 0.24, 0.05, 0.03, 0.008);
    b.use('paint', PAINT.red, 1.3);
    b.at({ y: 1.165, z: 0.035, rx: 0.45 }, () => box(b, 0, 0, 0, 0.29, 0.018, 0.09, 0.006));
    b.use('paint', '#efe6d2');
    box(b, 0, 0.87, 0.006, 0.17, 0.22, 0.02, 0.006);
    b.use('paint', '#5a4a44');
    for (let i = 0; i < 5; i++) box(b, 0, 0.94 - i * 0.034, 0.018, 0.12, 0.009, 0.004, 0.001);
    b.use('paint', PAINT.red, 1.05);
    box(b, 0, 0.52, 0.002, 0.27, 0.36, 0.024, 0.012);
    // A post horn in gold.
    b.use('metal', BRASS, 1.4);
    tube(b, arc(0, 0.55, 0.055, 0.3, Math.PI * 2 + 0.3, 16).map(([x, y]): Vec3 => [x, y, 0.024]), 0.009, 6);
    b.at({ x: 0.052, y: 0.566, z: 0.024, rz: -1.2 }, () => lathe(b, [[0.009, 0], [0.012, 0.04], [0.034, 0.085]], { segments: 10 }));
    ball(b, 0.1, 0.52, 0.02, 0.014, 8, 6);
  });
  b.at({ y: 1.4 }, () => snowDome(b, 0.35, 0.21, 5.1, 26, 0.05));
  b.at({ x: 0.05, y: 0.21, z: 0.3 }, () => snowDome(b, 0.13, 0.08, 2, 14, 0.02));
}

/** A tabby curled up asleep, about 0.6 m long, with its tail round its paws. */
export function sleepingCat(b: Builder): void {
  const coat = linearRgb('#b98352'), stripe = linearRgb('#4c3222'), pale = linearRgb('#ead7b8');
  const n = 30, spine = curve([[-0.2, 0.1, -0.05], [-0.17, 0.12, -0.14], [-0.02, 0.135, -0.18], [0.14, 0.13, -0.12], [0.2, 0.12, 0.02], [0.13, 0.1, 0.13]], 7);
  b.use('felt');
  const rings = spine.length;
  surface(b, n + 1, rings, (i, j, out) => {
    const a = (i / n) * Math.PI * 2, t = j / (rings - 1), r = 0.135 * Math.sin(Math.PI * Math.min(1, 0.04 + t * 0.92)) ** 0.42, [x, y, z] = spine[j], away = Math.atan2(x, z);
    out[0] = x + Math.sin(away) * Math.cos(a) * r;
    out[1] = Math.max(0, y + Math.sin(a) * r * 0.95);
    out[2] = z + Math.cos(away) * Math.cos(a) * r;
  }, { wrap: true, shade: (i, j) => {
    const a = (i / n) * Math.PI * 2, up = Math.sin(a), band = smoothstep(0.2, 0.55, Math.sin(j * 0.92 + 0.5 * Math.sin(a * 2))) * smoothstep(-0.5, 0.2, up), k = smoothstep(-0.3, -0.8, up);
    const mix = (c: 0 | 1 | 2) => lerp(lerp(coat[c], stripe[c], band), pale[c], k);
    b.rgb(mix(0), mix(1), mix(2));
    return 1;
  } });
  // The head rests on the paws.
  b.at({ x: 0.0, y: 0.1, z: 0.15, ry: 0.5, rz: 0.12 }, () => {
    b.use('felt', '#b98352');
    ball(b, 0, 0, 0, 0.1, 20, 12, 0.86);
    b.use('felt', '#4c3222');
    for (const x of [-0.034, 0, 0.034]) tube(b, [[x * 0.8, 0.083, 0.02], [x, 0.062, 0.066]], 0.0065, 4);
    for (const side of [-1, 1]) {
      b.use('felt', '#a56f42');
      b.at({ x: side * 0.062, y: 0.066, z: -0.006, rz: -side * 0.35 }, () => lathe(b, [[0.034, 0], [0.024, 0.036], [0, 0.074]], { segments: 10, oval: 0.5, crease: 9 }));
      b.use('paint', '#2a1c16');
      tube(b, [[side * 0.02, 0.012, 0.094], [side * 0.036, 0.004, 0.091], [side * 0.054, 0.013, 0.082]], 0.0042, 4);
    }
    b.use('felt', '#ead7b8');
    ball(b, 0, -0.026, 0.082, 0.032, 12, 8, 0.75);
    b.use('paint', '#c77d72');
    ball(b, 0, -0.008, 0.111, 0.009, 8, 5, 0.7);
  });
  tube(b, curve([[-0.2, 0.05, -0.02], [-0.23, 0.045, 0.1], [-0.12, 0.045, 0.23], [0.04, 0.045, 0.26], [0.13, 0.05, 0.22]], 6), (t) => 0.036 - t * 0.01, 9);
}

/** Brass music box on a stump: an open lid, a drum with pins, and a snowflake that turns above it. */
export function musicBox(site: Site): void {
  const { b } = site;
  b.use('bark', '#5a4334');
  lathe(b, [[0.34, 0], [0.27, 0.12], [0.25, 0.44]], { segments: 16, shape: (a) => 1 + 0.06 * Math.sin(a * 5) });
  b.use('timber', '#b58a5c');
  lathe(b, [[0.25, 0.44], [0, 0.442]], { segments: 16 });
  b.at({ y: 0.44, z: -0.17 }, () => snowPad(b, 0.3, 0.12, 0.06, { step: 0.08 }));
  b.at({ y: 0.445, ry: 0.3 }, () => {
    b.use('paint', PAINT.wine, 1.3);
    box(b, 0, 0.065, 0, 0.32, 0.13, 0.24, 0.014);
    b.at({ y: 0.13, z: -0.12, rx: -1.15 }, () => box(b, 0, 0.012, 0.12, 0.32, 0.024, 0.24, 0.01));
    b.use('metal', BRASS, 1.5);
    for (const [y, r] of [[0.012, 0.006], [0.122, 0.006]] as const) tube(b, [[-0.165, y, 0.125], [0.165, y, 0.125]], r, 5);
    b.at({ x: -0.09, y: 0.15, rz: -Math.PI / 2 }, () => lathe(b, [[0, 0], [0.032, 0], [0.032, 0.18], [0, 0.18]], { segments: 16 }));
    for (let i = 0; i < 26; i++) { const a = i * 2.4; ball(b, -0.08 + (i / 26) * 0.16, 0.15 + Math.cos(a) * 0.033, Math.sin(a) * 0.033, 0.0045, 5, 3); }
    tube(b, [[0.16, 0.08, 0], [0.21, 0.08, 0], [0.21, 0.13, 0], [0.24, 0.13, 0]], 0.007, 5);
    tube(b, [[0, 0.17, 0], [0, 0.27, 0]], 0.005, 5);
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    for (let k = 1; k <= 4; k++) site.spark(Math.sin(a) * k * 0.026, 0.8 + Math.cos(a) * k * 0.026, 0, k % 2 ? SPARK.cool : SPARK.white, 0.011, { awake: 1 });
  }
  site.shine(0, 0, [SPARK.warm, SPARK.gold], 4.5);
}

/** Brass bell with a rope, hanging from a hook at the origin. */
export function brassBell(b: Builder, size: number): void {
  b.at({ s: size }, () => {
    b.use('metal', IRON);
    tube(b, [[0, 0, 0], [0, -0.12, 0]], 0.02, 5);
    b.use('metal', '#d9a441', 1.35);
    lathe(b, [[0, -0.1], [0.1, -0.11], [0.17, -0.18], [0.2, -0.32], [0.23, -0.48], [0.32, -0.6], [0.34, -0.66], [0.3, -0.665]], { segments: 26, crease: 9 });
    for (const [r, y] of [[0.236, -0.47], [0.196, -0.27]] as const) lathe(b, [[r, y + 0.02], [r + 0.014, y], [r, y - 0.02]], { segments: 26 });
    b.use('metal', '#6a5636');
    ball(b, 0, -0.69, 0, 0.07, 12, 8);
    b.use('cloth', PAINT.red);
    tube(b, [[0, -0.74, 0], [0.01, -1.25, 0]], 0.022, 6);
    ball(b, 0.01, -1.29, 0, 0.05, 10, 6);
  });
}

/** Holly round a door: dark shining leaves, red berries and a wide wreath. Origin on the threshold. */
export function hollyDoor(site: Site, w: number, h: number): void {
  const { b, dice } = site, line = [[-w / 2 - 0.2, 0.1], [-w / 2 - 0.2, h + 0.2], [w / 2 + 0.2, h + 0.2], [w / 2 + 0.2, 0.1]] as const;
  const leafAt = (x: number, y: number, z: number, a: number, s: number) => {
    b.use('paint', dice.chance(0.5) ? '#1f6b3c' : '#2c8048', dice.range(0.8, 1.25));
    b.at({ x, y, z, rz: a, rx: dice.spread(0.5), s }, () => {
      const c = b.v(0, 0.5, 0.12, 0, 0, 1, 0, 0), rim = [[0, 0], [0.2, 0.16], [0.14, 0.3], [0.3, 0.46], [0.15, 0.62], [0.2, 0.8], [0, 1], [-0.2, 0.8], [-0.15, 0.62], [-0.3, 0.46], [-0.14, 0.3], [-0.2, 0.16]].map(([px, py]) => b.v(px, py, 0, px, 0, 1, px, py));
      for (let i = 0; i < 12; i++) b.tri(c, rim[i], rim[(i + 1) % 12]);
    });
  };
  const berries = (x: number, y: number, z: number, r: number) => { b.use('paint', '#d3202c', 1.4); for (let k = 0; k < 3; k++) ball(b, x + Math.sin(k * 2.1) * r, y + Math.cos(k * 2.1) * r, z, r * 0.9, 9, 6); };
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let s = 0, k = 0; s < l; s += 0.055, k++) {
      const x = p[0] + ((q[0] - p[0]) * s) / l + dice.spread(0.06), y = p[1] + ((q[1] - p[1]) * s) / l + dice.spread(0.06);
      leafAt(x, y, 0.14 + dice.next() * 0.05, dice.range(0, 6.3), dice.range(0.13, 0.19));
      if (k % 5 === 2) berries(x, y, 0.22, 0.027);
    }
  }
  // The wreath hangs on the leaf of the door and is as wide as it can be.
  for (let i = 0; i < 64; i++) { const a = i * 2.399, r = 0.3 + 0.065 * Math.sin(i * 1.7); leafAt(Math.cos(a) * r, h * 0.64 + Math.sin(a) * r, -0.08 + dice.next() * 0.06, a + dice.spread(0.6), dice.range(0.13, 0.18)); }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; berries(Math.cos(a) * 0.3, h * 0.64 + Math.sin(a) * 0.3, 0.02, 0.03); }
  bow(b, 0, h * 0.64 - 0.3, 0.04, 0.2);
  sparkString(site, line.map(([x, y]): Vec3 => [x, y, 0.24]), LIGHT.ruby, { every: 0.1, size: 0.024, awake: 0.85 });
}

/** Three candles on a shelf before a lit window, the middle one as long as an arm. Origin on the sill. */
export function windowCandles(site: Site, w: number): void {
  const { b } = site;
  b.use('timber', TIMBER.warm);
  box(b, 0, -0.03, 0.2, w + 0.1, 0.05, 0.26, 0.012);
  for (const side of [-1, 1]) beam(b, [side * w * 0.4, -0.24, 0.06], [side * w * 0.4, -0.05, 0.26], 0.05, 0.05);
  for (const [x, h, r] of [[-0.3, 0.3, 0.045], [0, 0.56, 0.062], [0.3, 0.36, 0.045]] as const) {
    b.use('metal', BRASS, 1.3);
    b.at({ x, z: 0.2 }, () => lathe(b, [[0, 0], [r + 0.05, 0], [r + 0.06, 0.02], [r + 0.012, 0.03], [r + 0.012, 0.06]], { segments: 16 }));
    b.use('paint', '#f0e2c4', 1.2);
    b.at({ x, z: 0.2 }, () => lathe(b, [[r, 0.03], [r, h - 0.01], [r * 0.7, h], [0, h - 0.015]], { segments: 16, crease: 0.8 }));
    for (let k = 0; k < 4; k++) site.spark(x, h + 0.035 + k * 0.03, 0.2, k ? SPARK.warm : SPARK.gold, 0.03 - k * 0.0055, { awake: 1, gain: 1.6 });
  }
  wreath(site, 0, -0.32, 0.18, 0.15, false);
  site.shine(0, 0.9, [SPARK.gold, SPARK.warm], 4);
}
