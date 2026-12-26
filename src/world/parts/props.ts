import type { Vec3 } from '../../contracts';
import { linearRgb, type Builder } from '../kit/builder';
import { lerp, noise2, smoothstep } from '../kit/math';
import { arc, ball, beam, box, curve, hang, lathe, surface, tube } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { BRASS, IRON, LIGHT, PAINT, SPARK, sparkOf, STONE, TIMBER, WOOD, PARTY_MIX, type BulbColor, type LightMix } from '../palette';
import type { Site } from '../site';
import { firSet, firSpots, firTips, shrubSet } from './fir';
import { garland, sprig, wreath } from './greenery';
import { lanternBody } from './openings';

/** Street furniture. Origins on the ground, fronts facing +Z. */

/** Cast-iron street lamp, 3.4 m tall, with snow on its hat and a drift at its foot. */
export function streetLamp(site: Site, options: { wreath?: boolean; double?: boolean; intensity?: number; range?: number; alwaysOn?: boolean } = {}): void {
  const { b, dice } = site;
  b.use('metal', IRON);
  lathe(b, [[0.21, 0], [0.21, 0.1], [0.17, 0.14], [0.15, 0.34], [0.17, 0.38], [0.13, 0.44], [0.085, 0.6], [0.07, 0.9], [0.045, 0.93]], { segments: 20, crease: 0.7 });
  lathe(b, [[0.052, 0.88], [0.046, 2.55], [0.085, 2.6], [0.085, 2.66], [0.045, 2.7], [0.04, 2.82]], { segments: 12, crease: 0.7 });
  for (const y of [1.05, 1.75]) lathe(b, [[0.05, y - 0.05], [0.078, y - 0.02], [0.078, y + 0.02], [0.05, y + 0.05]], { segments: 14 });
  const heads: Vec3[] = options.double ? [[-0.5, 2.66, 0], [0.5, 2.66, 0]] : [[0, 2.8, 0]];
  if (options.double) {
    b.use('metal', IRON);
    tube(b, curve([[-0.5, 2.62, 0], [-0.44, 2.44, 0], [-0.16, 2.5, 0], [0, 2.62, 0], [0.16, 2.5, 0], [0.44, 2.44, 0], [0.5, 2.62, 0]], 4), 0.02, 6);
    lathe(b, [[0.04, 2.8], [0.07, 2.88], [0, 3.02]], { segments: 8 });
  } else {
    for (const side of [-1, 1]) {
      const scroll = Array.from({ length: 12 }, (_, i) => {
        const a = (i / 11) * Math.PI * 2.4 - 1.4;
        const r = 0.11 * (1 - i / 15);
        return [side * (0.13 + Math.cos(a) * r * 0.9), 2.62 + Math.sin(a) * r, 0] as const;
      });
      tube(b, scroll, 0.012, 5);
    }
  }
  for (const [i, [x, y, z]] of heads.entries()) {
    b.at({ x, y, z, s: 1.32, ry: dice.range(0, 1) }, () => lanternBody(site));
    // Both heads make one pool, so only one of them takes one of the few real lights. The second
    // address keeps its lantern glowing in a dormant district.
    if (i === 0) site.lamp(x, y + 0.26, z, options.intensity ?? 30, options.range ?? 11, { alwaysOn: options.alwaysOn });
    else if (options.alwaysOn) site.lamp(x, y + 0.26, z, 0.001, 1, { alwaysOn: true });
  }
  if (options.wreath) wreath(site, 0, 1.62, 0.07, 0.24);
  // A string winds up the post to the lantern.
  for (let i = 0, n = 150; i < n; i++) {
    const t = i / n, a = t * Math.PI * 2 * 17, y = 0.66 + t * 1.9, r = y < 0.92 ? 0.105 : Math.abs(y - 1.05) < 0.05 || Math.abs(y - 1.75) < 0.05 ? 0.09 : 0.064;
    site.spark(Math.sin(a) * r, y, Math.cos(a) * r, i % 9 === 4 ? SPARK.gold : SPARK.white, 0.0165, { awake: options.alwaysOn ? 0.95 : 0.55 });
  }
  b.use('snow', '#eef3fb');
  const lie = dice.next() * 9;
  lathe(b, [[0.215, 0.06], [0.232, 0.1], [0.225, 0.135], [0.19, 0.17], [0.15, 0.2], [0.12, 0.2]], { segments: 20, crease: 9, shape: (a) => 1 + (noise2(Math.sin(a) * 1.6 + lie, Math.cos(a) * 1.6, 97) - 0.5) * 0.16 });
  snowMound(b, 0.62, 0.55, 0.16, dice.next() * 9, 6, 22);
}

export function bench(site: Site, snowy = true): void {
  const { b, dice } = site;
  const w = 1.7;
  b.use('metal', IRON);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 - 0.16);
    tube(b, curve([[x, 0, 0.27], [x, 0.22, 0.2], [x, 0.4, 0.26], [x, 0.43, 0.02], [x, 0.44, -0.18], [x, 0.7, -0.27], [x, 0.98, -0.34]], 3), 0.024, 5);
    tube(b, curve([[x, 0.42, -0.14], [x, 0.2, -0.16], [x, 0, -0.28]], 3), 0.022, 5);
    tube(b, curve([[x, 0.42, 0.24], [x, 0.64, 0.28], [x, 0.7, 0.12], [x, 0.68, -0.24]], 3), 0.02, 5);
  }
  for (let i = 0; i < 4; i++) {
    b.use('planks', WOOD.plank, dice.range(0.8, 1.15));
    box(b, 0, 0.465, 0.22 - i * 0.125, w + dice.spread(0.02), 0.04, 0.11, 0.012, 2);
  }
  for (let i = 0; i < 3; i++) {
    b.use('planks', WOOD.plank, dice.range(0.8, 1.15));
    b.at({ y: 0.64 + i * 0.13, z: -0.245 - i * 0.037, rx: -0.27 }, () => box(b, 0, 0, 0, w, 0.11, 0.035, 0.012, 2));
  }
  if (!snowy) return;
  b.at({ x: -0.2, y: 0.485, z: 0.02 }, () => snowPad(b, w - 0.46, 0.44, 0.11, { step: 0.2, seed: dice.next() * 9, rough: 0.7, drift: (x, z) => Math.max(0, -z) * 0.25 + Math.max(0, -x) * 0.08 }));
  b.at({ y: 0.95, z: -0.33 }, () => snowPad(b, w - 0.05, 0.07, 0.075, { step: 0.25, seed: dice.next() * 9, rough: 0.7 }));
}

export function crate(site: Site, s: number, content?: 'apples' | 'fir' | 'snow'): void {
  const { b, dice } = site;
  const h = s * 0.78;
  for (const [ry, w] of [[0, s], [Math.PI, s], [Math.PI / 2, s], [-Math.PI / 2, s]] as const) {
    b.at({ ry }, () => {
      for (let i = 0; i < 3; i++) {
        b.use('planks', WOOD.pale, dice.range(0.7, 1.12));
        box(b, 0, h * (i + 0.5) / 3, w / 2 - 0.02, w - 0.03, h / 3 - 0.02, 0.028, 0.008);
      }
      b.use('timber', WOOD.plank, 0.9);
      box(b, w / 2 - 0.035, h / 2, w / 2 - 0.004, 0.07, h, 0.035, 0.01);
      box(b, -w / 2 + 0.035, h / 2, w / 2 - 0.004, 0.07, h, 0.035, 0.01);
    });
  }
  b.use('planks', WOOD.old, 0.5);
  box(b, 0, h * 0.62, 0, s - 0.06, 0.03, s - 0.06, 0.005);
  if (content === 'apples') {
    for (let i = 0; i < 14; i++) {
      b.use('paint', dice.chance(0.75) ? PAINT.red : PAINT.mustard, dice.range(0.8, 1.15));
      ball(b, dice.spread(s * 0.34), h * 0.76 + dice.range(0, 0.06), dice.spread(s * 0.34), 0.055, 12, 8);
    }
  } else if (content === 'fir') {
    for (let i = 0; i < 12; i++) {
      site.twig({ x: dice.spread(s * 0.3), y: h * (0.78 + 0.16 * dice.next()), z: dice.spread(s * 0.3), ry: dice.range(0, 6), rx: -dice.range(0, 0.7), s: 1.35 });
    }
  } else b.at({ y: h - 0.02 }, () => snowPad(b, s - 0.02, s - 0.02, 0.13, { step: 0.18, seed: dice.next() * 9 }));
}

export function barrel(site: Site, snowy = true): void {
  const { b, dice } = site;
  const staves = 14;
  const profile = [[0.25, 0], [0.29, 0.16], [0.315, 0.4], [0.31, 0.52], [0.28, 0.74], [0.255, 0.86]] as const;
  for (let i = 0; i < staves; i++) {
    b.use('planks', WOOD.plank, dice.range(0.72, 1.12));
    lathe(b, profile, { segments: 1, from: (i / staves) * Math.PI * 2 + 0.012, to: ((i + 1) / staves) * Math.PI * 2 - 0.012, grainUp: true, crease: 9 });
  }
  b.use('planks', WOOD.old, 0.35);
  lathe(b, profile.map(([r, y]) => [r - 0.008, y] as const), { segments: staves });
  b.use('planks', WOOD.plank, 0.75);
  lathe(b, [[0.25, 0.82], [0, 0.821]], { segments: staves });
  b.use('metal', '#4a4d58');
  for (const [r, y] of [[0.288, 0.12], [0.318, 0.3], [0.315, 0.56], [0.283, 0.75]]) lathe(b, [[r - 0.01, y - 0.03], [r + 0.008, y - 0.025], [r + 0.008, y + 0.025], [r - 0.01, y + 0.03]], { segments: staves });
  if (snowy) b.at({ y: 0.85 }, () => snowDome(b, 0.24, 0.17, dice.next() * 9, 26, 0.045));
}

/** Curved wooden sledge lying on the snow, or leaning when the caller tilts it. */
export function sledge(site: Site, color: string = PAINT.red, load = false): void {
  const { b, dice } = site;
  for (const side of [-1, 1]) {
    const x = side * 0.24;
    b.use('metal', '#6a6d78');
    tube(b, curve([[x, 0.02, -0.55], [x, 0.015, 0.2], [x, 0.03, 0.5], [x, 0.16, 0.74], [x, 0.34, 0.72], [x, 0.36, 0.6]], 4), 0.016, 5);
    b.use('paint', color);
    tube(b, curve([[x, 0.05, -0.55], [x, 0.045, 0.2], [x, 0.06, 0.5], [x, 0.19, 0.7], [x, 0.33, 0.68]], 4), 0.026, 5);
    for (const z of [-0.42, 0.02, 0.4]) beam(b, [x, 0.04, z], [x * 0.96, 0.25, z - 0.02], 0.035, 0.04);
  }
  for (let i = 0; i < 5; i++) {
    b.use('planks', WOOD.pale, dice.range(0.8, 1.12));
    box(b, (i - 2) * 0.112, 0.265, -0.05, 0.095, 0.026, 1.12, 0.01, 2);
  }
  b.use('paint', color);
  for (const z of [-0.42, 0.02, 0.4]) box(b, 0, 0.24, z, 0.56, 0.034, 0.06, 0.01);
  b.use('cloth', PAINT.cream, 0.8);
  tube(b, curve([[-0.24, 0.35, 0.7], [-0.14, 0.12, 1.0], [0.06, 0.03, 1.16], [0.2, 0.12, 0.98], [0.24, 0.35, 0.7]], 4), 0.011, 4);
  if (!load) b.at({ y: 0.28, z: -0.1 }, () => snowPad(b, 0.5, 0.9, 0.07, { step: 0.2, seed: dice.next() * 9, rough: 0.8 }));
}

export function shovel(b: Builder): void {
  b.use('timber', WOOD.pale);
  beam(b, [0, 0.36, 0], [0, 1.3, 0], 0.034, 0.034, { bevel: 0.012, bend: 0.01, seg: 4 });
  beam(b, [-0.09, 1.3, 0], [0.09, 1.3, 0], 0.036, 0.036, { bevel: 0.014 });
  b.use('planks', PAINT.blue);
  box(b, 0, 0.2, 0.02, 0.36, 0.4, 0.03, 0.012);
  b.use('metal', '#6a6d78');
  box(b, 0, 0.015, 0.02, 0.38, 0.04, 0.034, 0.008);
}

export function broom(b: Builder): void {
  b.use('timber', WOOD.plank);
  beam(b, [0, 0.4, 0], [0, 1.5, 0], 0.03, 0.03, { bevel: 0.012 });
  b.use('timber', '#a07a44');
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    beam(b, [Math.cos(a) * 0.025, 0.52, Math.sin(a) * 0.025], [Math.cos(a) * 0.11, 0, Math.sin(a) * 0.08], 0.02, 0.02, { bevel: 0.004 });
  }
  b.use('cloth', PAINT.red);
  lathe(b, [[0.045, 0.4], [0.055, 0.42], [0.05, 0.47], [0.035, 0.5]], { segments: 7 });
}

/** Every fir keeps to one mixture of colours; neighbours differ. */
const FIR_MIXES = [LIGHT.classic, LIGHT.white, LIGHT.party] as const;
const mixAt = ([x, , z]: Vec3) => FIR_MIXES[Math.abs(Math.round(x * 1.7 + z * 2.3)) % 3];

/** Fills a fir with small lights from its heart to its tips, like the Great Tree. */
function firGlow(site: Site, fir: { x?: number; y: number; z?: number; ry: number; s: number }, mix?: LightMix): void {
  const { b } = site, h = fir.s, colors = mix ?? mixAt(b.toWorld(fir.x ?? 0, 0, fir.z ?? 0));
  const count = Math.round(270 * h ** 0.92 * Math.min(1, site.detail + 0.1)), size = 0.0135 + h * 0.0017;
  b.at(fir, () => firSpots(count, Math.round(h * 31)).forEach(([x, y, z], i) => site.spark(x, y, z, colors[i % colors.length], size * (0.85 + ((i * 7) % 5) * 0.08), { awake: 0.6 })));
  site.shine(fir.x ?? 0, fir.z ?? 0, colors, 1.2);
}

/** Tub with a small fir, lights and a red pot band. */
export function pottedFir(site: Site, height = 1.5, lights: BulbColor | null = 'gold', options: { count?: number; turn?: number; mix?: LightMix } = {}): void {
  const { b, dice } = site;
  b.use('planks', WOOD.plank);
  lathe(b, [[0.2, 0], [0.26, 0.36], [0.23, 0.36], [0.22, 0.3], [0, 0.3]], { segments: 10, facets: true, grainUp: true });
  b.use('paint', PAINT.red);
  lathe(b, [[0.238, 0.2], [0.256, 0.2], [0.262, 0.27], [0.244, 0.27]], { segments: 10, facets: true });
  b.at({ y: 0.3 }, () => snowDome(b, 0.17, 0.08, dice.next() * 9, 10));
  const place = { y: 0.24, ry: options.turn ?? dice.range(0, 6), s: height };
  firSet(site).addMatrix(b.toMatrix(place));
  if (!lights) return;
  firGlow(site, place, options.mix);
  // A few glass bulbs between them for those who stand right in front of it.
  firLights(site, place, options.count ?? 14, 0.026, lights);
}

/** Points of a fir of height one on which a light can sit: on the outer half of every bough. */
let perches: readonly Vec3[] | null = null;

/** A string of coloured lights wound round a fir. Every bulb sits on the bough that the wire passes. */
function firLights(site: Site, fir: { y: number; ry: number; s: number }, count: number, size: number, warm: BulbColor): void {
  perches ??= [0.94, 0.72, 0.5].flatMap((along) => firTips(along));
  const start = Math.round(fir.s * 10), free = new Set(perches);
  for (let i = 0; i < count; i++) {
    // Even spacing along the wire: more of them low down, where the turns are long.
    const t = 1 - Math.sqrt(1 - (i + 0.5) / count), a = Math.sqrt(count) * 1.5 * t * Math.PI * 2 + start;
    const r = (1 - t) ** 0.86 * 0.29 + 0.02, y = 0.05 + t * 0.87, x = Math.sin(a) * r, z = Math.cos(a) * r;
    let best: Vec3 | null = null, least = Infinity;
    for (const perch of free) {
      const d = (perch[0] - x) ** 2 + (perch[1] - y) ** 2 + (perch[2] - z) ** 2;
      if (d < least) { least = d; best = perch; }
    }
    if (!best) return;
    free.delete(best);
    const [px, py, pz] = best, color = PARTY_MIX[(i + start) % PARTY_MIX.length], lift = size * 0.6;
    site.b.at(fir, () => site.bulb(px, py + lift / fir.s, pz, color === 'gold' ? warm : color, size));
  }
}

/** Wishing well with a small shingled roof and a bucket. */
export function well(site: Site): void {
  const { b, dice } = site;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 12; i++) {
      const a = ((i + (row % 2) * 0.5) / 12) * Math.PI * 2;
      b.use('stone', dice.chance(0.3) ? STONE.warm : STONE.grey, dice.range(0.8, 1.2));
      b.at({ x: Math.sin(a) * 0.78, y: 0.1 + row * 0.2, z: Math.cos(a) * 0.78, ry: a }, () => box(b, 0, 0, 0, 0.4, 0.19, 0.27 + dice.spread(0.02), 0.035));
    }
  }
  b.use('paint', '#1a2036');
  lathe(b, [[0.72, 0.5], [0, 0.501]], { segments: 14 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.use('stone', STONE.light, dice.range(0.9, 1.1));
    b.at({ x: Math.sin(a) * 0.8, y: 0.85, z: Math.cos(a) * 0.8, ry: a }, () => {
      box(b, 0, 0, 0, 0.55, 0.12, 0.36, 0.03);
      b.at({ y: 0.055, z: 0.04 }, () => snowPad(b, 0.52, 0.28, 0.1, { step: 0.2, seed: i }));
    });
  }
  for (const side of [-1, 1]) {
    b.use('timber', TIMBER.brown);
    beam(b, [side * 0.82, 0.8, 0], [side * 0.8, 2.25, 0], 0.13, 0.13, { bevel: 0.02, up: [0, 0, 1], seg: 3 });
    beam(b, [side * 0.8, 1.7, 0], [side * 0.8, 2.12, 0.45], 0.07, 0.07);
    beam(b, [side * 0.8, 1.7, 0], [side * 0.8, 2.12, -0.45], 0.07, 0.07);
  }
  b.use('timber', WOOD.plank);
  beam(b, [-0.95, 1.55, 0], [1.05, 1.55, 0], 0.13, 0.13, { bevel: 0.05 });
  b.use('metal', IRON);
  tube(b, [[1.05, 1.55, 0], [1.12, 1.55, 0], [1.12, 1.32, 0], [1.26, 1.32, 0]], 0.018, 5);
  b.use('cloth', '#b09a72');
  tube(b, [[0.1, 1.5, 0.06], [0.1, 1.12, 0.06]], 0.014, 5);
  b.use('planks', WOOD.pale);
  b.at({ x: 0.1, y: 0.88, z: 0.06 }, () => lathe(b, [[0, 0], [0.1, 0], [0.13, 0.22], [0.115, 0.22], [0.1, 0.06]], { segments: 10, facets: true, grainUp: true }));
  for (const side of [-1, 1]) {
    b.at({ y: 2.5, z: side * 0.38, rx: side * 0.72 }, () => {
      b.use('planks', WOOD.old);
      box(b, 0, 0, 0, 2.2, 0.05, 1.05, 0.012);
      b.at({ y: 0.02 }, () => snowPad(b, 2.2, 1.05, 0.17, { step: 0.24, seed: side * 3, over: 0.07 }));
    });
  }
  site.icicles([-1, 2.08, 0.82], [1, 2.08, 0.82], 4);
  // Its light hangs a step in front, where it reaches the rim and the snow.
  b.at({ x: 0, y: 1.58, z: 0.42, s: 0.62 }, () => lanternBody(site));
  site.spill(0, 1.4, 1.35, [0, 0.42], { intensity: 12, range: 8 });
}

export function woodpile(site: Site, w: number, rows: number): void {
  const { b, dice } = site;
  const r = 0.09;
  for (let row = 0; row < rows; row++) {
    const count = Math.floor(w / (r * 2)) - (row % 2);
    for (let i = 0; i < count; i++) {
      const x = -w / 2 + r + (row % 2) * r + i * r * 2, y = r + row * r * 1.74;
      const rr = r * dice.range(0.86, 1.03);
      b.use('bark', '#5a4334', dice.range(0.75, 1.2));
      tube(b, [[x, y, -0.32], [x, y, 0.3 + dice.spread(0.03)]], rr, 7);
      b.use('timber', '#b58a5c', dice.range(0.85, 1.12));
      const z = 0.337;
      const c = b.v(x, y, z, 0, 0, 1, 0, 0);
      const rim = arc(x, y, rr * 0.88, 0, Math.PI * 2, 7).map(([px, py]) => b.v(px, py, z, 0, 0, 1, px - x, py - y, 0.85));
      for (let k = 0; k < 7; k++) b.tri(c, rim[k], rim[k + 1]);
    }
  }
  b.at({ y: rows * r * 1.74 + 0.03 }, () => snowPad(b, w - 0.05, 0.62, 0.2, { step: 0.22, seed: w, over: 0.05, rough: 0.7 }));
}

/** Rough garden wall with coping and snow, along X. */
export function stoneWall(site: Site, length: number, height: number): void {
  const { b, dice } = site;
  const rows = Math.max(2, Math.round(height / 0.34));
  const h = height / rows;
  for (let row = 0; row < rows; row++) {
    for (let x = -length / 2; x < length / 2 - 0.02; ) {
      const w = Math.min(dice.range(0.4, 0.85), length / 2 - x);
      b.use('stone', dice.chance(0.25) ? STONE.warm : STONE.grey, dice.range(0.78, 1.18));
      box(b, x + w / 2, h * (row + 0.5), dice.spread(0.02), w - 0.014, h - 0.014, 0.42, 0.04);
      x += w;
    }
  }
  b.use('stone', STONE.dark, 0.6);
  box(b, 0, height / 2, 0, length - 0.05, height - 0.05, 0.3);
  b.use('stone', STONE.light);
  box(b, 0, height + 0.05, 0, length + 0.08, 0.11, 0.56, 0.03, Math.ceil(length / 1.5));
  b.at({ y: height + 0.1 }, () => snowPad(b, length + 0.05, 0.54, 0.24, { step: 0.36, seed: length, over: 0.06, rough: 0.6 }));
}

/** Two-wheeled handcart loaded with parcels or firs. */
export function handcart(site: Site, draw: () => void): void {
  const { b, dice } = site;
  for (const side of [-1, 1]) {
    const x = side * 0.52;
    b.use('timber', PAINT.wine);
    const rim = arc(0, 0.42, 0.4, 0, Math.PI * 2, 18).slice(0, 18).map(([z, y]) => [x, y, z] as const);
    tube(b, rim, 0.032, 6, true);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      beam(b, [x, 0.42, 0], [x, 0.42 + Math.sin(a) * 0.39, Math.cos(a) * 0.39], 0.028, 0.034, { bevel: 0.008 });
    }
    b.use('metal', BRASS);
    ball(b, x + side * 0.03, 0.42, 0, 0.055, 7, 5);
    b.use('timber', WOOD.plank);
    beam(b, [side * 0.38, 0.52, -0.6], [side * 0.34, 0.66, 1.35], 0.05, 0.06, { bevel: 0.012 });
    beam(b, [side * 0.4, 0, -0.5], [side * 0.4, 0.5, -0.5], 0.05, 0.05);
  }
  b.use('timber', WOOD.plank);
  beam(b, [-0.36, 0.66, 1.28], [0.36, 0.66, 1.28], 0.04, 0.04);
  for (let i = 0; i < 6; i++) {
    b.use('planks', WOOD.pale, dice.range(0.75, 1.1));
    box(b, -0.35 + i * 0.14, 0.6, 0, 0.13, 0.035, 1.25, 0.01);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 2; i++) {
      b.use('planks', WOOD.pale, dice.range(0.75, 1.1));
      box(b, side * 0.43, 0.7 + i * 0.13, 0, 0.03, 0.115, 1.25, 0.01);
      box(b, 0, 0.7 + i * 0.13, side * 0.61, 0.84, 0.115, 0.03, 0.01);
    }
  }
  b.at({ y: 0.62 }, draw);
}

/** Bulbs on a wire between two world points, optionally with fir and a hanging star or lantern. */
export function festoon(site: Site, from: Vec3, to: Vec3, sag: number, colors: readonly BulbColor[], options: { fir?: boolean; every?: number; size?: number; lantern?: boolean } = {}): void {
  const { b } = site;
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const path = hang(from, to, sag, 14);
  if (options.fir) garland(site, path, { radius: 0.075, bulbs: null });
  else {
    b.use('metal', IRON);
    tube(b, path, 0.012, 4);
  }
  // Large coloured lights on the wire and a fine white string beside it. Both hang far above everybody.
  const count = Math.round(length / (options.every ?? 0.42)), fine = 4;
  for (let i = 1; i < count * fine; i++) {
    const t = i / (count * fine), large = i % fine === 0;
    const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), z = from[2] + (to[2] - from[2]) * t;
    if (large) site.spark(x, y - 0.05, z, sparkOf(colors[(i / fine) % colors.length]), (options.size ?? 0.05) * 0.7, { awake: 0.62, gain: 1.15 });
    else site.spark(x, y - 0.02 - 0.03 * Math.abs(Math.sin(i * 1.3)), z, SPARK.white, 0.018, { awake: 0.5 });
  }
  if (options.lantern) {
    const mid: Vec3 = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sag, (from[2] + to[2]) / 2];
    b.use('metal', IRON);
    tube(b, [mid, [mid[0], mid[1] - 0.2, mid[2]]], 0.01, 4);
    b.at({ x: mid[0], y: mid[1] - 0.85, z: mid[2], s: 1.3 }, () => lanternBody(site));
  }
}

/** Fir standing in the snow with a drift around its foot, full of light. */
export function gardenFir(site: Site, x: number, z: number, height: number, mix?: LightMix, turn = x * 3): void {
  const place = { x, y: 0.05, z, ry: turn, s: height }, matrix = site.b.toMatrix(place);
  firSet(site).addMatrix(matrix);
  firGlow(site, place, mix);
  site.assembly.shade(matrix.elements[12], matrix.elements[14], height * 0.34, 0.75);
  site.b.at({ x, z }, () => {
    snowMound(site.b, height * 0.27, height * 0.27, 0.12 + height * 0.05, x + z);
  });
}

const SHRUB_MIXES = [LIGHT.ruby, LIGHT.classic, LIGHT.blue, LIGHT.party, LIGHT.green, LIGHT.white] as const;

/** Clipped shrub under a hood of snow and a net of lights, `size` metres in radius. */
export function gardenShrub(site: Site, x: number, z: number, size: number, mix?: LightMix, turn = x * 5): void {
  const matrix = site.b.toMatrix({ x, y: -0.02, z, ry: turn, s: size });
  const colors = mix ?? SHRUB_MIXES[Math.abs(Math.round(x * 3 + z * 5)) % SHRUB_MIXES.length];
  // The meshes of the net are diamonds, a little looser on the white hood.
  site.b.at({ x, y: -0.02, z, s: size }, () => {
    const step = 0.085 / size, rows = Math.round(2.1 / step);
    for (let row = 0, n = 0; row <= rows; row++) {
      const polar = 0.05 + (row / rows) * 2.05, ring = Math.sin(polar), count = Math.max(3, Math.round((ring * Math.PI * 2) / step));
      for (let i = 0; i < count; i++, n++) {
        const a = ((i + (row % 2) * 0.5) / count) * Math.PI * 2, r = 1.03 + 0.05 * Math.sin(a * 5 + row);
        site.spark(Math.sin(a) * ring * r, 0.74 + Math.cos(polar) * 0.84 * r, Math.cos(a) * ring * r, colors[n % colors.length], 0.016, { awake: 0.6 });
      }
    }
  });
  site.shine(x, z, colors);
  shrubSet(site).addMatrix(matrix);
  site.assembly.shade(matrix.elements[12], matrix.elements[14], size * 1.25, 1);
  site.b.at({ x, z }, () => snowMound(site.b, size * 1.45, size * 1.45, 0.16, x - z, 5, 16));
}

/** Small robin, a bit of life on signs, crates and lamp arms. */
export function robin(b: Builder): void {
  // Body and head in one piece. The colours run into each other like feathers.
  const back = linearRgb('#6b5140'), breast = linearRgb('#d0562c'), belly = linearRgb('#d8cbb6');
  const rows = curve(([[0, 0.028], [0.03, 0.032], [0.052, 0.052], [0.063, 0.082], [0.061, 0.108], [0.05, 0.132], [0.043, 0.15], [0.044, 0.168], [0.039, 0.187], [0.024, 0.202], [0, 0.208]] as const).map(([r, y]): Vec3 => [r, y, 0]), 2);
  const n = 28;
  b.use('felt');
  surface(b, n + 1, rows.length, (i, j, out) => {
    const a = (i / n) * Math.PI * 2, [r, y] = rows[j];
    out[0] = Math.sin(a) * r;
    out[1] = y;
    out[2] = Math.cos(a) * r * 1.06 + smoothstep(0.11, 0.17, y) * 0.024 - 0.012;
  }, {
    wrap: true,
    shade: (i, j) => {
      const front = Math.cos((i / n) * Math.PI * 2), y = rows[j][1];
      const red = smoothstep(0.1, 0.6, front + (y > 0.16 ? -0.15 : 0)) * smoothstep(0.05, 0.085, y) * smoothstep(0.2, 0.18, y), pale = smoothstep(0.0, 0.7, front) * smoothstep(0.085, 0.05, y);
      const mix = (c: 0 | 1 | 2) => lerp(lerp(back[c], belly[c], pale), breast[c], red);
      b.rgb(mix(0), mix(1), mix(2));
      return 1;
    },
  });
  b.use('felt', '#5f4838');
  beam(b, [0, 0.09, -0.05], [0, 0.07, -0.16], 0.035, 0.014, { bevel: 0.005 });
  for (const side of [-1, 1]) b.at({ x: side * 0.054, y: 0.095, z: -0.02, rz: side * 0.2 }, () => lathe(b, curve([[0, -0.048, 0], [0.013, -0.036, 0], [0.019, -0.01, 0], [0.017, 0.02, 0], [0.008, 0.038, 0], [0, 0.043, 0]], 3).map(([r, y]) => [Math.max(0, r), y] as const), { segments: 20, crease: 9, oval: 2.1 }));
  b.use('paint', '#15151c');
  for (const side of [-1, 1]) ball(b, side * 0.027, 0.176, 0.046, 0.0075, 10, 7);
  b.use('paint', '#d08a3a');
  b.at({ y: 0.166, z: 0.05, rx: Math.PI / 2 + 0.1 }, () => lathe(b, [[0.0085, 0], [0.006, 0.014], [0, 0.028]], { segments: 10, crease: 9 }));
  b.use('metal', '#7a5a3a');
  for (const side of [-1, 1]) beam(b, [side * 0.02, 0, 0.01], [side * 0.02, 0.045, 0], 0.006, 0.006, { bevel: 0.001 });
}

/** Cat curled up or sitting upright. Origin between its paws, facing +Z. */
export function cat(b: Builder, color = '#3a3440'): void {
  b.use('felt', color);
  b.at({ s: 1 }, () => {
    lathe(b, [[0, 0], [0.13, 0.01], [0.15, 0.08], [0.125, 0.2], [0.085, 0.3], [0.06, 0.36], [0, 0.38]], { segments: 12, crease: 9, oval: 1.12 });
    ball(b, 0, 0.42, 0.045, 0.088, 11, 7, 0.92);
    for (const side of [-1, 1]) {
      sprig(b, [side * 0.052, 0.475, 0.035], [side * 0.25, 1, 0], 0.075, 0.036);
      tube(b, [[side * 0.05, 0.22, 0.1], [side * 0.05, 0.02, 0.145]], (t) => 0.032 - t * 0.008, 6);
    }
    tube(b, curve([[0.05, 0.04, -0.14], [0.2, 0.03, -0.1], [0.23, 0.03, 0.08], [0.12, 0.03, 0.19]], 5), (t) => 0.03 - t * 0.012, 6);
  });
  b.use('glow/#ffd58a');
  for (const side of [-1, 1]) ball(b, side * 0.034, 0.43, 0.123, 0.0125, 6, 4);
  b.use('felt', '#d9c7b0');
  ball(b, 0, 0.395, 0.122, 0.026, 7, 4, 0.8);
}
