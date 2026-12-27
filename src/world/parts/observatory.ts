import type { Vec3 } from '../../contracts';
import { CLOSE, linearRgb } from '../kit/builder';
import { fbm2, noise2, smoothstep } from '../kit/math';
import { arc, ball, beam, box, curve, disc, lathe, surface, tube } from '../kit/shapes';
import { SNOW, snowPad } from '../kit/snow';
import type { Wash } from '../kit/wash';
import { BRASS, IRON, LIGHT, SPARK, STONE, TIMBER, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, garland, wreath } from './greenery';
import { sparkString } from './houseLights';
import { doorUnit, lanternBody, windowUnit } from './openings';
import { roof, RoofShape } from './roof';

/** The round observatory on the hill. Origin in the middle of its floor, the door towards +Z. */

/** Wall radius, height of the wall, and the dome above it. */
const R = 5.2, WALL = 4.55, DOME = 5.05, RISE = 5.0, BASE = WALL + 0.62;
/** Half of the opening in the dome, and how far it reaches back over the top. */
const SLIT = 1.12, BACK = -0.2;
/** Headings of the windows, from the door. Where a pane stands decides how bright the room behind it is, and with `room` all four are bright. */
export const WINDOWS = [-1.02, 1.0, 2.02, -2.06] as const;
const WINDOW = { w: 1.2, h: 2.3, y: 1.55, room: 3 } as const;
const PORCH = { w: 2.75, d: 1.15, h: 2.95 } as const;

/** Every block is a body of its own, so it takes the plain rough surface. The one called `stone` has joints painted on it. */
export const ROCK = 'plaster';

const wrap =(a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** `slit` is the direction in which the telescope looks, counted from the door. */
export function observatory(site: Site, slit: number, wash: Wash): void {
  walls(site, wash);
  b(site, 'porch', () => porch(site, wash));
  b(site, 'dome', () => site.b.at({ y: BASE, ry: slit }, () => dome(site, wash)));
  b(site, 'telescope', () => site.b.at({ y: BASE, ry: slit }, () => telescope(site)));
}
const b = (site: Site, name: string, draw: () => void) => site.b.part(`observatory-${name}`, draw);

function walls(site: Site, wash: Wash): void {
  const { b, dice } = site;
  // Dark mortar behind the joints, a sloping plinth, and rows of rough blocks between the openings.
  b.part('observatory-core', () => {
    b.use(ROCK, '#8a8079', 0.8);
    lathe(b, [[R - 0.03, -0.3], [R - 0.03, WALL]], { segments: 72 });
  });
  const rows = 11, h = (WALL - 0.62) / rows;
  const block = (a: number, y: number, w: number, tall: number, r: number, thick: number, color: string, shade: number) => {
    b.use(ROCK, color, shade);
    b.at({ x: Math.sin(a) * (r - thick / 2), y, z: Math.cos(a) * (r - thick / 2), ry: a }, () => box(b, 0, 0, 0, w, tall, thick, 0.022, 2));
  };
  const quarter = (a: number) => `observatory-wall-${Math.floor(((wrap(a) + Math.PI) / (Math.PI * 2)) * 5.999)}`;
  for (let row = 0; row < rows; row++) {
    const y = 0.62 + h * (row + 0.5);
    // From one opening to the next, so that the blocks end where the frame of a window begins.
    const gaps = WINDOWS.filter(() => y > WINDOW.y - h / 2 && y < WINDOW.y + WINDOW.h + 0.1).map((at): [number, number] => [at * R - WINDOW.w / 2 - 0.04, at * R + WINDOW.w / 2 + 0.04]);
    if (y < PORCH.h) gaps.push([0.3 - PORCH.w / 2, PORCH.w / 2 - 0.3]);
    gaps.sort((p, q) => p[0] - q[0]);
    const round = Math.PI * 2 * R, first = gaps.length ? gaps[0][1] : dice.range(0, 0.4);
    const spans = gaps.length ? gaps.map(([, from], i): [number, number] => [from, i + 1 < gaps.length ? gaps[i + 1][0] : gaps[0][0] + round]) : [[first, first + round] as [number, number]];
    for (const [from, to] of spans) for (let s = from; s < to - 0.01;) {
      let w = dice.range(0.46, 0.96);
      if (to - s - w < 0.34) w = to - s;
      const a = (s + w / 2) / R;
      s += w;
      b.part(quarter(a), () => block(a, y, w - 0.016, h - 0.016, R + dice.range(-0.01, 0.035), 0.3, dice.chance(0.34) ? '#a3937f' : dice.chance(0.5) ? '#8c847f' : '#988d82', dice.range(0.84, 1.14)));
    }
  }
  for (let i = 0, n = 30; i < n; i++) {
    const a = ((i + 0.5) / n) * Math.PI * 2;
    if (Math.abs(wrap(a)) * R < PORCH.w / 2 - 0.3) continue;
    b.part(quarter(a), () => {
      block(a, 0.28, (Math.PI * 2 * (R + 0.2)) / n - 0.02, 0.72, R + 0.24 + dice.spread(0.015), 0.42, dice.chance(0.3) ? STONE.warm : '#857c78', dice.range(0.82, 1.1));
      if (i % 5 !== 2) b.at({ x: Math.sin(a) * (R + 0.13), y: 0.62, z: Math.cos(a) * (R + 0.13), ry: a }, () => snowPad(b, 1.16, 0.26, dice.range(0.09, 0.2), { step: 0.3, seed: i, rough: 0.6 }));
    });
  }
  // Buttresses between the windows carry the cornice.
  for (const a of [-1.54, -0.56, 0.52, 1.5, 2.56, -2.62]) {
    b.part(quarter(a), () => b.at({ ry: a }, () => {
      for (let i = 0; i < 9; i++) {
        b.use(ROCK, i % 3 ? '#a3988c' : STONE.light, dice.range(0.86, 1.08));
        box(b, 0, 0.24 + i * 0.47, R + 0.08, 0.78 - (i > 1 ? 0.1 : 0), 0.455, i > 1 ? 0.42 : 0.62, 0.04, 2);
      }
      b.at({ y: 1.0, z: R + 0.32 }, () => snowPad(b, 0.74, 0.2, 0.12, { step: 0.2, seed: a }));
    }));
  }
  for (const a of WINDOWS) {
    b.part(quarter(a), () => b.at({ ry: a }, () => b.at({ y: WINDOW.y, z: R - 0.05 }, () => {
      windowUnit(site, { w: WINDOW.w, h: WINDOW.h, variant: WINDOW.room, frame: TIMBER.brown, wall: STONE.warm, applied: true, arched: true, surround: 'stone', panes: 1 });
      // A round light in the arch.
      b.use('timber', TIMBER.brown);
      b.at({ y: WINDOW.h - 0.37, z: 0.08 }, () => tube(b, arc(0, 0, 0.23, 0, Math.PI * 2, 16).slice(0, 16).map(([x, y]): Vec3 => [x, y, 0]), 0.026, 5, true));
      site.displayLight(0, 0.5, 1.5, 0.1, { intensity: 5, range: 5.5 });
      wash.add(b.toWorld(-0.5, 0.2, 0.35), b.toWorld(0.5, 0.2, 0.35), [SPARK.warm], 1.6);
    })));
  }

  // Cornice with its thick collar of snow, a garland below it, and a bow on every buttress.
  b.part('observatory-cornice', () => {
    b.use(ROCK, '#a3988c');
    lathe(b, [[R + 0.02, WALL - 0.32], [R + 0.2, WALL - 0.26], [R + 0.26, WALL - 0.1], [R + 0.5, WALL], [R + 0.54, WALL + 0.24], [R + 0.3, WALL + 0.28], [DOME - 0.4, WALL + 0.3]], { segments: 56 });
    b.use('metal', '#6e5a48');
    lathe(b, [[DOME + 0.1, WALL + 0.28], [DOME + 0.16, WALL + 0.34], [DOME + 0.16, BASE - 0.02], [DOME - 0.1, BASE + 0.05]], { segments: 56 });
    const n = 112, ring = [[-0.22, 0.02], [-0.18, 0.13], [0, 0.22], [0.26, 0.2], [0.42, 0.06], [0.45, -0.09], [0.36, -0.14], [0.28, 0.02]] as const;
    b.use('snow', SNOW);
    surface(b, n + 1, ring.length, (i, j, out) => {
      const a = (i / n) * Math.PI * 2, [u, v] = ring[ring.length - 1 - j], swell = 0.55 + 1.05 * fbm2(Math.sin(a) * 2.6 + 9, Math.cos(a) * 2.6, 441);
      const r = R + 0.24 + u * (0.86 + 0.24 * swell), droop = u > 0.3 ? 0.16 * noise2(Math.sin(a) * 7, Math.cos(a) * 7, 442) : 0;
      out[0] = Math.sin(a) * r;
      out[1] = WALL + 0.24 + v * swell * 1.5 - droop;
      out[2] = Math.cos(a) * r;
    }, { wrap: true, coarse: true });
  });
  const stops = [-2.62, -2.08, -1.54, -1.05, -0.56, -0.2, 0.18, 0.52, 1.0, 1.5, 2.03, 2.56, Math.PI * 2 - 2.62];
  const place = (a: number, y: number, r = R + 0.36): Vec3 => [Math.sin(a) * r, y, Math.cos(a) * r];
  b.part('observatory-swags', () => {
    for (let i = 1; i < stops.length; i++) {
      const p = stops[i - 1], q = stops[i], path = Array.from({ length: 9 }, (_, k) => place(p + ((q - p) * k) / 8, WALL - 0.44 - 0.42 * 4 * (k / 8) * (1 - k / 8)));
      garland(site, path, { radius: 0.1, bulbs: null });
      sparkString(site, path, LIGHT.white, { every: 0.1, size: 0.034, awake: 0.8, wash, glow: 1.5 });
      if (i % 2) b.at({ ry: p }, () => bow(b, 0, WALL - 0.36, R + 0.5, 0.34));
    }
  });
  for (const a of [-1.3, 1.24, 2.3, -0.8]) site.icicles(place(a - 0.2, WALL + 0.12, R + 0.6), place(a + 0.2, WALL + 0.12, R + 0.6), 3, 0.5);
}

function porch(site: Site, wash: Wash): void {
  const { b, dice } = site, { w, d, h } = PORCH, z = R + d - 0.25, raise = 0.5, door = { w: 1.42, h: 2.3 };
  const rows = 8, tall = h / rows;
  b.at({ z }, () => {
    for (let row = 0; row < rows; row++) {
      const y = tall * (row + 0.5), low = y < raise + door.h - 0.1;
      const tone = () => { b.use(ROCK, dice.chance(0.4) ? '#a08c74' : '#968a80', dice.range(0.84, 1.12)); };
      for (const side of [-1, 1]) {
        const inner = low ? door.w / 2 + 0.02 : 0, width = w / 2 - inner, split = row % 2 && width > 0.5 ? 0.58 : 0;
        for (const [a, c] of split ? [[0, split], [split, 1]] : [[0, 1]]) {
          tone();
          box(b, side * (inner + (width * (a + c)) / 2), y, -0.17, width * (c - a) - 0.018, tall - 0.018, 0.36, 0.035, 2);
        }
        tone();
        box(b, side * (w / 2 - 0.17), y, -0.17 - d / 2, 0.36, tall - 0.018, d - 0.02, 0.035);
      }
    }
    b.use(ROCK, STONE.dark, 0.6);
    for (const side of [-1, 1]) box(b, side * (w / 4 + door.w / 4), h / 2, -0.2, w / 2 - door.w / 2 - 0.06, h - 0.06, 0.26);
    b.at({ y: raise }, () => {
      doorUnit(site, { ...door, color: '#a5673a', wall: STONE.warm, arched: true, raise });
      wreath(site, 0, 1.5, -0.1, 0.3);
    });
    // Gable of stone below a small copper roof.
    const shape = new RoofShape({ kind: 'gable', half: w / 2, front: 0, back: -d - 0.7, pitch: 0.72, over: 0.34, frontOver: 0.42, color: '#4f8773', trim: '#6d5a46', detail: 1, seed: 733, snow: 0.34, whole: true, icicleSides: [-1, 1] });
    const top = (x: number) => h + shape.at(w / 2 - Math.abs(x)) - 0.04;
    for (let i = 0; i < 8; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / 8;
      b.use(ROCK, i % 3 ? '#968a80' : '#a08c74', dice.range(0.86, 1.1));
      box(b, x, (h + top(x)) / 2, -0.16, w / 8 - 0.012, Math.max(0.1, top(x) - h), 0.34, 0.025, 2);
    }
    b.at({ y: h }, () => roof(site, shape));
    const trim = [-1, 1].map((side) => Array.from({ length: 7 }, (_, i): Vec3 => { const [x, y, at] = shape.on(side, (i / 6) * shape.slope, 0.45, 0.04); return [x, y + h, at]; }));
    for (const line of trim) sparkString(site, line, LIGHT.white, { every: 0.11, size: 0.03, awake: 0.9, wash, glow: 1.6 });
    for (const side of [-1, 1]) b.at({ x: side * (door.w / 2 + 0.42), y: raise + 1.36, z: 0.22 }, () => {
      b.use('metal', IRON);
      box(b, 0, 0.5, -0.19, 0.09, 0.28, 0.04, 0.01);
      tube(b, curve([[0, 0.44, -0.18], [0, 0.6, -0.08], [0, 0.62, 0.02], [0, 0.42, 0.02]], 4), 0.015, 5);
      lanternBody(site, 0.84);
      site.lamp(0, 0.2, 0.9, 7, 6, { alwaysOn: true });
      wash.add(b.toWorld(0, 0, 0.12), b.toWorld(0, 0.4, 0.12), [SPARK.warm], 3.6);
    });
    // Low cheeks beside the steps, each under its own snow.
    for (const side of [-1, 1]) {
      b.use(ROCK, '#968a80');
      box(b, side * 1.24, 0.16, 0.66, 0.34, 0.56, 1.36, 0.04, 2);
      b.at({ x: side * 1.24, y: 0.44, z: 0.68 }, () => snowPad(b, 0.4, 1.36, 0.2, { step: 0.2, seed: side, over: 0.05 }));
    }
  });
}

/** Weathered copper: green, paler where the rain runs, brown where it is worn. */
const GREEN = linearRgb('#6fb79c'), PALE = linearRgb('#a9dcc6'), DARK = linearRgb('#4a8576'), RUST = linearRgb('#a5714a');

function dome(site: Site, wash: Wash): void {
  const { b } = site;
  /** On the shell: `side` across the slit, `t` over the top from the back (-1) to the front (1). */
  const shell = (x: number, t: number, grow = 0): Vec3 => {
    const r = Math.sqrt(Math.max(0, DOME * DOME - x * x)), a = (t * Math.PI) / 2, k = (DOME + grow) / DOME;
    return [x * k, Math.cos(a) * r * (RISE / DOME) * k, Math.sin(a) * r * k];
  };
  const copper = (at: Vec3, up: number) => {
    const a = Math.atan2(at[0], at[2]), streak = fbm2(a * 9, at[1] * 0.35, 451), patch = fbm2(at[0] * 0.9 + 4, at[1] * 0.9 + at[2] * 0.7, 452), rust = smoothstep(0.6, 0.78, noise2(a * 14, at[1] * 0.5, 453) * 0.7 + (1 - up) * 0.22 + patch * 0.18);
    const pale = smoothstep(0.5, 0.75, streak), dark = smoothstep(0.55, 0.3, patch);
    const mix = (c: 0 | 1 | 2) => { let v = GREEN[c] + (PALE[c] - GREEN[c]) * pale * 0.7; v += (DARK[c] - v) * dark * 0.6; return v + (RUST[c] - v) * rust * 0.62; };
    b.rgb(mix(0), mix(1), mix(2));
  };
  const cap = (x0: number, x1: number, t0: number, t1: number, nx: number, nt: number, grow = 0) => {
    // Lines crowd towards the outer edge, where the shell stands steep.
    const across = (i: number) => { const f = i / nx, x = x0 + (x1 - x0) * f; return Math.abs(x1) > DOME - 0.01 ? x0 + (x1 - x0) * Math.sin((f * Math.PI) / 2) : Math.abs(x0) > DOME - 0.01 ? x1 + (x0 - x1) * Math.cos((f * Math.PI) / 2) : x; };
    surface(b, nx + 1, nt + 1, (i, j, out) => { const p = shell(across(i), t1 + ((t0 - t1) * j) / nt, grow); out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; }, { tone: (_i, _j, at) => copper(at, at[1] / RISE), uv: (i, j) => [i * 0.3, j * 0.3] });
  };
  b.use('paint');
  cap(SLIT, DOME, -1, 1, 14, 40);
  cap(-DOME, -SLIT, -1, 1, 14, 40);
  cap(-SLIT, SLIT, -1, BACK, 6, 18);

  // Standing seams from the ring to the top, and two rings around.
  for (let k = 0; k < 24; k++) {
    const a = ((k + 0.5) / 24) * Math.PI * 2, seam: Vec3[] = [];
    for (let i = 0; i <= 16; i++) {
      const p = (i / 16) * 1.42, x = Math.sin(a) * Math.cos(p) * DOME, y = Math.sin(p) * RISE, z = Math.cos(a) * Math.cos(p) * DOME;
      if (Math.abs(x) < SLIT + 0.5 && z > -1.2) break;
      seam.push([x * 1.004, y, z * 1.004]);
    }
    if (seam.length < 3) continue;
    b.use('paint', '#5a9c87', 0.9 + (k % 3) * 0.08);
    tube(b, seam, 0.035, 5);
  }
  const ring = (y: number, from: number, to: number, grow: number): Vec3[] => {
    const r = Math.sqrt(Math.max(0, 1 - (y / RISE) ** 2)) * DOME + grow;
    return Array.from({ length: 41 }, (_, i): Vec3 => { const a = from + ((to - from) * i) / 40; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
  };
  b.use('paint', '#5a9c87');
  for (const y of [1.55, 3.2]) { const open = Math.asin(Math.min(0.9, (SLIT + 0.55) / (Math.sqrt(1 - (y / RISE) ** 2) * DOME))); tube(b, ring(y, open, Math.PI * 2 - open, 0.01), 0.03, 5); }

  // The two halves of the shutter stand open beside the slit: thick curved leaves with a rim.
  for (const side of [-1, 1]) {
    const rows = 26, from = 1.02, to = BACK - 0.14, band = [[SLIT - 0.06, 0.02], [SLIT - 0.06, 0.42], [SLIT + 0.1, 0.5], [SLIT + 0.86, 0.4], [SLIT + 0.96, 0.3], [SLIT + 0.96, 0.0]] as const;
    b.use('paint');
    const line = (i: number, t: number): Vec3 => { const [x, grow] = band[i], a = (t * Math.PI) / 2, r = Math.sqrt(DOME * DOME - x * x) + grow; return [side * x, Math.cos(a) * r * (RISE / DOME) + (t > 1 ? 0.02 : 0), Math.sin(a) * r]; };
    for (let i = 1; i < band.length; i++) {
      const [p, q] = side > 0 ? [i - 1, i] : [i, i - 1];
      surface(b, 2, rows + 1, (u, j, out) => { const at = line(u ? q : p, from + ((to - from) * j) / rows); out[0] = at[0]; out[1] = at[1]; out[2] = at[2]; }, { tone: (_i, _j, at) => copper([at[0], at[1], at[2] * 0.6], 0.8), uv: (u, j) => [u * 0.4, j * 0.3] });
    }
    // The ends of the leaf, front and back.
    for (const [t, sign] of [[from, 1], [to, -1]] as const) {
      b.use('paint', '#4a8570');
      const p = band.map((_, i) => line(i, t)), n: Vec3 = [0, sign > 0 ? -1 : 0, sign > 0 ? 0.3 : -1], ids = p.map(([x, y, z]) => b.v(x, y, z, ...n, x, y));
      for (let i = 1; i < ids.length - 1; i++) { if (side * sign > 0) { b.tri(ids[0], ids[i + 1], ids[i]); b.tri(ids[0], ids[i], ids[i + 1]); } else { b.tri(ids[0], ids[i], ids[i + 1]); b.tri(ids[0], ids[i + 1], ids[i]); } }
    }
    b.use('metal', BRASS, 0.8);
    tube(b, Array.from({ length: 25 }, (_, j) => { const [x, y, z] = line(1, from + ((to - from) * j) / 24); return [x, y + 0.03, z] as Vec3; }), 0.035, 6);
    b.use('paint', '#5b7f6c');
    box(b, side * (SLIT + 0.45), 0.02, DOME + 0.12, 1.24, 0.5, 0.62, 0.05);
    b.at({ x: side * (SLIT + 0.45), y: 0.27, z: DOME + 0.12 }, () => snowPad(b, 1.24, 0.6, 0.2, { step: 0.2, seed: side + 3, over: 0.06 }));
    // Snow lies along the upper part of the leaf.
    b.use('snow', SNOW);
    const lie = [[SLIT + 0.06, 0.46], [SLIT + 0.16, 0.6], [SLIT + 0.46, 0.64], [SLIT + 0.8, 0.52], [SLIT + 0.92, 0.36]] as const;
    surface(b, lie.length, 19, (i, j, out) => {
      const [x, grow] = lie[side > 0 ? i : lie.length - 1 - i], t = 0.62 + ((to + 0.03 - 0.62) * j) / 18, thin = smoothstep(0, 3, Math.min(j, 18 - j)), a = (t * Math.PI) / 2, r = Math.sqrt(DOME * DOME - x * x) + 0.36 + (grow - 0.36) * thin * (0.75 + 0.6 * noise2(j * 0.5, side * 4, 454));
      out[0] = side * x;
      out[1] = Math.cos(a) * r * (RISE / DOME);
      out[2] = Math.sin(a) * r;
    }, { coarse: true });
  }
  // Snow has slid off in some places and stayed in others.
  b.use('snow', SNOW);
  for (const side of [-1, 1]) {
    const nx = 22, nt = 52, depth = (x: number, t: number) => {
      const [px, py, pz] = shell(x, t), up = py / RISE;
      return (fbm2(px * 1.25 + 3 * side, pz * 1.25 + py * 0.5, 455) - 0.72 + up * 0.42 - smoothstep(0.62, 0.2, up) * 0.4) * 0.62 * smoothstep(0, 0.3, Math.abs(x) - SLIT - 0.95);
    };
    const xs = Array.from({ length: nx + 1 }, (_, i) => { const x = SLIT + 0.95 + (DOME * 0.985 - SLIT - 0.95) * Math.sin(((i / nx) * Math.PI) / 2); return side > 0 ? x : -(SLIT + 0.95 + (DOME * 0.985 - SLIT - 0.95) * Math.sin((((nx - i) / nx) * Math.PI) / 2)); });
    const at = (j: number) => 0.92 - (1.84 * j) / nt;
    surface(b, nx + 1, nt + 1, (i, j, out) => { const p = shell(xs[i], at(j), Math.max(-0.05, Math.min(0.15, depth(xs[i], at(j)) * 1.5))); out[0] = p[0]; out[1] = p[1]; out[2] = p[2]; }, {
      skip: (i, j) => Math.max(depth(xs[i], at(j)), depth(xs[Math.min(nx, i + 1)], at(j)), depth(xs[i], at(Math.min(nt, j + 1))), depth(xs[Math.min(nx, i + 1)], at(Math.min(nt, j + 1)))) < 0,
    });
  }

  // Inside, boards in the light of a lamp.
  b.use('planks', WOOD.plank, 1.15);
  surface(b, 25, 13, (i, j, out) => {
    const p = shell(-DOME * 0.94 + (DOME * 1.88 * i) / 24, -0.96 + (1.92 * j) / 12, -0.16);
    out[0] = p[0]; out[1] = p[1]; out[2] = p[2];
  }, { skip: (i, j) => Math.abs(-DOME * 0.94 + (DOME * 1.88 * (i + 0.5)) / 24) < SLIT + 0.1 && -0.96 + (1.92 * (j + 0.5)) / 12 > BACK, uv: (i, j) => [j * 0.5, i * 0.4] });
  b.use('planks', WOOD.old);
  b.at({ y: 0.02, rx: -Math.PI / 2 }, () => disc(b, DOME - 0.1, 0, 32));
  const inside = [[-1.6, 1.0, -1.4], [1.5, 0.9, 0.4]] as const;
  for (const [x, y, z] of inside) {
    b.at({ x, y, z }, () => lanternBody(site, 0.9));
    b.use('timber', TIMBER.dark);
    box(b, x, y / 2, z, 0.14, y, 0.14, 0.02);
    wash.add(b.toWorld(x, y, z), b.toWorld(x, y + 0.5, z), [SPARK.warm], 9);
  }
  site.lamp(0, 2.2, 0.6, 9, 7, { alwaysOn: true });

  // Garlands of light: down the seams, and in swags between them.
  const down = [0.85, 1.55, 2.3, 3.1, -2.4, -1.62, -0.9];
  const onDome = (a: number, y: number, grow = 0.1): Vec3 => { const r = Math.sqrt(Math.max(0, 1 - (y / RISE) ** 2)) * DOME + grow; return [Math.sin(a) * r, y + grow * 0.6, Math.cos(a) * r]; };
  for (const a of down) {
    const path = Array.from({ length: 15 }, (_, i) => onDome(a, 0.12 + Math.sin((i / 14) * 1.24) * RISE * 0.985));
    garland(site, path, { radius: 0.09, bulbs: null });
    sparkString(site, path, LIGHT.white, { every: 0.12, size: 0.04, awake: 0.85, wash, glow: 1.3 });
  }
  for (let i = 1; i <= down.length; i++) {
    const p = down[i - 1], q = i < down.length ? down[i] : 0;
    if (i === down.length || Math.abs(wrap(q - p)) > 1.2) continue;
    const span = wrap(q - p), path = Array.from({ length: 11 }, (_, k) => onDome(p + (span * k) / 10, 3.05 - 0.5 * 4 * (k / 10) * (1 - k / 10)));
    garland(site, path, { radius: 0.09, bulbs: null });
    sparkString(site, path, LIGHT.white, { every: 0.12, size: 0.04, awake: 0.85, wash, glow: 1.3 });
  }
  for (const a of down) { const [x, y, z] = onDome(a, 3.05, 0.24); b.at({ x, y, z, ry: a, rx: -0.5 }, () => bow(b, 0, 0, 0, 0.36)); }
}

/** Brass tube on an iron fork, looking up through the slit. */
function telescope(site: Site): void {
  const { b } = site, tilt = 0.6, pivot: Vec3 = [0, 2.35, 2.2];
  b.use('metal', '#4b4038');
  lathe(b, [[0.95, 0.04], [0.95, 0.14], [0.62, 0.24], [0.42, 0.5], [0.34, 1.1], [0.42, 1.24], [0.42, 1.34], [0, 1.34]], { segments: 24 });
  for (const side of [-1, 1]) {
    b.use('metal', BRASS, 0.75);
    beam(b, [side * 0.3, 1.24, pivot[2] * 0.5], [side * 0.62, pivot[1], pivot[2]], 0.2, 0.26, { bevel: 0.03, up: [0, 0, 1] });
    b.at({ x: side * 0.68, y: pivot[1], z: pivot[2], rz: Math.PI / 2 }, () => lathe(b, [[0.3, -0.07], [0.34, -0.03], [0.34, 0.03], [0.3, 0.07], [0.1, 0.09], [0, 0.09]], { segments: 20 }));
    b.at({ x: side * 0.68, y: pivot[1], z: pivot[2], rz: Math.PI / 2 }, () => lathe(b, [[0, -0.09], [0.1, -0.09], [0.3, -0.07]], { segments: 20 }));
  }
  b.at({ x: pivot[0], y: pivot[1], z: pivot[2], rx: Math.PI / 2 - tilt }, () => {
    // Along +Y the tube widens towards its lens.
    // Polished brass would only mirror the night, so it is painted with its own warm light.
    b.use('paint', '#d9a050');
    lathe(b, [[0, -2.7], [0.13, -2.7], [0.15, -2.55], [0.15, -2.2], [0.24, -2.16], [0.24, -1.9], [0.4, -1.8], [0.42, -0.4], [0.5, -0.34], [0.5, 0.34], [0.46, 0.4], [0.46, 1.9], [0.54, 1.96], [0.54, 2.2], [0.5, 2.26], [0.56, 3.9], [0.7, 3.98], [0.72, 4.9], [0.79, 4.96], [0.79, 5.16], [0.72, 5.2], [0.64, 5.2], [0.62, 4.9]], { segments: 36, crease: 0.5 });
    b.use('paint', '#a06a30');
    for (const [r, y] of [[0.44, -1.1], [0.48, 1.1], [0.55, 3.0], [0.735, 4.4]] as const) lathe(b, [[r, y - 0.07], [r + 0.035, y - 0.04], [r + 0.035, y + 0.04], [r, y + 0.07]], { segments: 32 });
    b.only(CLOSE, () => { for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ball(b, Math.sin(a) * 0.8, 5.06, Math.cos(a) * 0.8, 0.028, 6, 4); } });
    // Finder beside it, and the lens, which keeps a trace of the sky.
    b.at({ x: 0.0, z: -0.66, y: 1.2 }, () => { b.use('metal', BRASS); lathe(b, [[0, -0.7], [0.07, -0.7], [0.07, 0.6], [0.1, 0.66], [0.1, 0.9], [0, 0.9]], { segments: 14 }); });
    b.use('ice', '#6f97d8', 1.1);
    lathe(b, [[0.63, 4.94], [0.52, 5.02], [0.3, 5.09], [0, 5.12]], { segments: 28, crease: 9 });
  });
  b.at({ x: 0, y: pivot[1] + Math.sin(tilt) * 4.4 + 0.66, z: pivot[2] + Math.cos(tilt) * 4.4 - 0.45, rx: -tilt }, () => snowPad(b, 0.5, 0.86, 0.13, { step: 0.12, seed: 5, over: 0.04 }));
}
