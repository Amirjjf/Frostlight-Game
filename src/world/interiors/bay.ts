import type { Vec3 } from '../../contracts';
import type { Builder } from '../kit/builder';
import { LightWork, type LightSite } from '../kit/lightwork';
import { noise2, type Dice } from '../kit/math';
import { ball, bar, beam, box, curve, extrude, hang, lathe, surface, tube, type Point2 } from '../kit/shapes';
import type { SparkSet } from '../kit/sparks';
import { LIGHT, SPARK } from '../palette';
import { reindeer } from '../parts/lightFigures';
import { panel } from './bakehouse';
import { stuffed } from './home';
import { light } from './light';
import type { Room } from './room';
import { hewn } from './shell';
import { CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';

/** The bay of the cocoa house: a cushioned seat in a curtain of light, and the snowy Row going down to the Great Tree. */

export const BAY = { half: 1.3, inner: 0.86, deep: 0.92, seat: 0.46, sill: 0.74, top: 2.42 } as const;
export const MULBERRY = '#7f1f29';

/** Corners of the bay seen from above, from the left end of the opening to the right one. */
const PLAN: readonly Point2[] = [[-BAY.half, 0], [-BAY.inner, -BAY.deep], [BAY.inner, -BAY.deep], [BAY.half, 0]];

/** Runs `draw` along each of the three walls of the bay, `w` long, X from its middle and +Z into the room. */
function facets(r: Room, draw: (w: number, index: number) => void): void {
  for (let i = 0; i < 3; i++) {
    const [x0, z0] = PLAN[i]!, [x1, z1] = PLAN[i + 1]!, w = Math.hypot(x1 - x0, z1 - z0);
    r.at({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, ry: Math.atan2(z0 - z1, x1 - x0) }, () => draw(w, i));
  }
}

/** Level board or cushion in the shape of the bay, `inset` smaller all round. */
function slab(b: Builder, y: number, thick: number, bevel: number, inset: number, front = 0): void {
  const outline: Point2[] = [[-BAY.half + inset, -front], [BAY.half - inset, -front], [BAY.inner - inset * 0.6, BAY.deep - inset], [-BAY.inner + inset * 0.6, BAY.deep - inset]];
  b.at({ y, rx: -Math.PI / 2 }, () => extrude(b, outline, thick, bevel));
}

/** Origin on the floor in the middle of the opening, in a wall facing +Z. */
export function bayWindow(r: Room): void {
  const { b, shell, panes, dice } = r, { half, seat, sill, top } = BAY;

  // ---- the seat: a red chest under a buttoned mattress
  b.use('paint', MULBERRY);
  box(b, 0, seat / 2, -0.02, half * 2, seat, 0.05, 0.01, 10);
  for (let i = 0; i < 4; i++) panel(b, (i - 1.5) * 0.64, seat / 2 + 0.02, 0.58, seat - 0.12, 0.006, MULBERRY);
  b.use('timber', HONEY.beam, 0.9);
  box(b, 0, 0.045, 0.02, half * 2, 0.09, 0.05, 0.01, 8);
  b.use('timber', HONEY.top);
  slab(b, seat + 0.015, 0.04, 0.012, 0, 0.04);
  b.use('felt', RUBY);
  slab(b, seat + 0.085, 0.11, 0.035, 0.035);
  b.use('glass', GOLD);
  for (let i = 0; i < 7; i++) for (const z of [-0.24, -0.55]) if (Math.abs(i - 3) * 0.32 < 1.06 + z * 0.35) ball(b, (i - 3) * 0.32, seat + 0.14, z, 0.012, 8, 5, 0.6);
  // Knitted cushions lean in both corners, one lies in the middle.
  for (const [x, z, ry, size, color, turn] of [
    [-0.93, -0.28, 0.95, 0.4, CREAM, 0.1], [-0.66, -0.5, 0.7, 0.34, FOREST, 0.7], [0.94, -0.3, -0.95, 0.4, '#d9a34a', -0.08], [0.68, -0.54, -0.62, 0.35, CREAM, 0.6], [0.1, -0.66, 0.1, 0.36, '#b8323a', 0.5],
  ] as const) b.at({ x, y: seat + 0.14 + size * 0.47, z, ry, rx: -0.3 }, () => b.at({ rz: turn }, () => {
    b.use('knit', color);
    stuffed(b, size, size, 0.15, 0.6);
    b.use('glass', GOLD);
    ball(b, 0, 0, 0.076, 0.016, 10, 6, 0.7);
  }));

  // ---- three windows
  facets(r, (w, index) => {
    const a = w / 2, columns = index === 1 ? 4 : 2, rows = 4, f = 0.06, z0 = -0.05, z1 = 0.03;
    b.use('timber', HONEY.panel);
    box(b, 0, (seat + sill) / 2, -0.03, w, sill - seat, 0.05, 0.008, 5);
    b.use('timber', HONEY.beam, 1.1);
    beam(b, [-a, sill, 0.03], [a, sill, 0.03], 0.2, 0.045, { bevel: 0.014, seg: 5 });
    b.use('timber', HONEY.frame);
    for (const s of [-1, 1]) bar(b, s * (a - f / 2), sill, s * (a - f / 2), top, f, z0, z1);
    bar(b, -a, sill + 0.05, a, sill + 0.05, f, z0, z1);
    bar(b, -a, top - f / 2, a, top - f / 2, f, z0, z1);
    const x0 = -a + f, wide = w - 2 * f, y0 = sill + 0.08, tall = top - f - y0;
    for (let i = 1; i < columns; i++) bar(b, x0 + (wide * i) / columns, y0, x0 + (wide * i) / columns, y0 + tall, i * 2 === columns ? 0.045 : 0.022, z0 + 0.01, z1 - 0.012);
    for (let j = 1; j < rows; j++) bar(b, x0, y0 + (tall * j) / rows, x0 + wide, y0 + (tall * j) / rows, 0.022, z0 + 0.012, z1 - 0.014);
    panes.use('glass');
    for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
      const u = i / columns, v = j / rows, du = 1 / columns, dv = 1 / rows, l = x0 + wide * u, t = y0 + tall * v;
      panes.quad(panes.v(l, t, -0.01, 0, 0, 1, u, v), panes.v(l + wide * du, t, -0.01, 0, 0, 1, u + du, v), panes.v(l + wide * du, t + tall * dv, -0.01, 0, 0, 1, u + du, v + dv), panes.v(l, t + tall * dv, -0.01, 0, 0, 1, u, v + dv));
    }
    // A curtain of light hangs before the glass, its strings long and short in turn.
    const strings = Math.round((w - 0.12) / 0.15);
    for (let i = 0; i <= strings; i++) {
      const x = -a + 0.06 + ((w - 0.12) * i) / strings, long = 0.2 + 0.28 * ((i * 0.618 + index * 0.31) % 1) + (index === 1 ? 0.62 * Math.abs((2 * i) / strings - 1) ** 2.2 : 0.3);
      for (let y = 0; y < long; y += 0.072) r.spark(x + 0.006 * Math.sin(y * 40 + i), top - 0.05 - y, 0.075, i % 4 === 2 ? SPARK.gold : SPARK.white, 0.0072);
      b.use('cloth', '#d8c08a');
      tube(b, [[x, top, 0.075], [x, top - 0.05 - long, 0.075]], 0.0014, 3);
    }
  });
  for (const [x, z] of [PLAN[1]!, PLAN[2]!]) hewn(b, dice, [x, seat, z + 0.01], [x, top + 0.08, z + 0.01], 0.1, 0.1, HONEY.beam, [0, 0, 1]);

  // ---- its ceiling, the frame round the opening, and curtains
  shell.use('planks', HONEY.panel, 0.9);
  slab(shell, top + 0.05, 0.08, 0.01, -0.06, -0.02);
  for (const s of [-1, 1]) hewn(b, dice, [s * (half + 0.07), 0, 0.04], [s * (half + 0.07), top + 0.02, 0.04], 0.15, 0.15, HONEY.beam, [0, 0, 1]);
  hewn(b, dice, [-half - 0.16, top + 0.09, 0.05], [half + 0.16, top + 0.09, 0.05], 0.2, 0.2, HONEY.beam);
  for (const s of [-1, 1]) drape(b, dice, s, half - 0.02, top - 0.03, seat + 0.5);
}

/** Heavy curtain gathered to one side of the bay and tied with gold. */
function drape(b: Builder, dice: Dice, side: number, edge: number, y0: number, y1: number): void {
  const columns = 30, rows = 16, start = dice.range(0, 6), [r0, g0, b0] = light('#a02a33', 1), [r1, g1, b1] = light('#e6bf66', 1), drop = y0 - y1;
  const width = (t: number) => 0.44 * (1 - 0.6 * Math.exp(-(((t - 0.7) / 0.17) ** 2)) - 0.12 * t);
  b.use('cloth');
  for (const face of [1, -1]) surface(b, columns, rows, (i, j, out) => {
    const u = (face * side > 0 ? columns - 1 - i : i) / (columns - 1), t = 1 - j / (rows - 1);
    out[0] = side * (edge - u * width(t));
    out[1] = y0 - drop * t + 0.02 * u * t;
    out[2] = 0.07 + 0.026 * Math.sin(u * 30 + start + t) * (0.6 + 0.5 * t) + face * 0.002;
  }, {
    shade: (i, j) => {
      const u = (face * side > 0 ? columns - 1 - i : i) / (columns - 1), t = 1 - j / (rows - 1), hem = t > 0.9 && t < 0.97;
      b.rgb(hem ? r1 : r0, hem ? g1 : g0, hem ? b1 : b0);
      return 0.72 + 0.32 * Math.sin(u * 30 + start + t);
    },
  });
  b.use('glass', GOLD);
  const w = width(0.7), y = y0 - drop * 0.7;
  tube(b, curve([[side * (edge + 0.02), y + 0.05, 0.05], [side * (edge - w * 0.4), y - 0.005, 0.12], [side * (edge - w - 0.01), y + 0.01, 0.07]], 5), 0.013, 7);
}

// ---------------------------------------------------------------- the Row behind the glass

const DUSK = { zenith: light('#101a44', 0.95), rim: light('#5d62a0', 0.85), snow: light('#8fa5d4', 0.52), deep: light('#4a5c94', 0.42), wall: light('#2d2c4e', 0.8), roof: light('#8398c8', 0.62) } as const;
type Tone = readonly [number, number, number];

/**
 * The Row in the evening, painted in light: it runs downhill between snowy houses to the Great Tree. `street` holds the
 * lights that wake with the Row, `square` those of the tree, which stays nearly dark until its star is back.
 */
export function rowView(r: Room, street: SparkSet, square: SparkSet): void {
  const { lit, dice, b } = r;
  lit.use('paint');
  const four = (tone: Tone, p: Vec3, q: Vec3, s: Vec3, t: Vec3, top: Tone = tone) => {
    lit.rgb(...tone);
    const a = lit.v(...p, 0, 0, 1, 0, 0), c = lit.v(...q, 0, 0, 1, 0, 0);
    lit.rgb(...top);
    const d = lit.v(...s, 0, 0, 1, 0, 0), e = lit.v(...t, 0, 0, 1, 0, 0);
    lit.quad(a, c, d, e);
    lit.quad(c, a, e, d);
  };
  const dim = ([x, y, z]: Tone, k: number): Tone => [x * k, y * k, z * k], blend = (p: Tone, q: Tone, t: number): Tone => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const start = -BAY.deep - 0.12;

  // Sky, brighter where the city glows.
  surface(lit, 25, 12, (i, j, out) => {
    const a = (i / 24) * Math.PI, e = -0.35 + (j / 11) * 1.75;
    out[0] = -Math.cos(a) * Math.cos(e) * 46;
    out[1] = Math.sin(e) * 46;
    out[2] = start - Math.sin(a) * Math.max(0, Math.cos(e)) * 46;
  }, { shade: (_, j) => { lit.rgb(...blend(DUSK.rim, DUSK.zenith, Math.min(1, Math.max(0, (-0.35 + (j / 11) * 1.75) / 0.6)) ** 0.75)); return 1; } });

  // Snow: a garden before the window, then the street downhill with a trodden way in its middle.
  const fall = (z: number) => -0.12 - 0.11 * Math.max(0, start - 3.2 - z), curveX = (z: number) => 0.5 * Math.sin((start - z) * 0.09);
  surface(lit, 29, 34, (i, j, out) => {
    const v = (j / 33) ** 1.7, z = start - v * 34, x = -9 + (18 * i) / 28;
    out[0] = x;
    out[1] = fall(z) + 0.16 * noise2(x * 0.9 + 4, z * 0.7, 71) + 0.05 * Math.min(6, Math.abs(x - curveX(z)) ** 1.2) - 0.05;
    out[2] = z;
  }, { shade: (i, j) => {
    const z = start - (j / 33) ** 1.7 * 34, x = -9 + (18 * i) / 28, way = Math.exp(-(((x - curveX(z)) / 0.8) ** 2)), lump = noise2(x * 1.4, z * 1.1, 72);
    const base = blend(DUSK.snow, DUSK.deep, 0.25 + 0.4 * way + 0.3 * lump), glow = Math.exp(-(((Math.abs(x - curveX(z)) - 1.5) / 0.9) ** 2)) * 0.24;
    lit.rgb(base[0] + glow, base[1] + glow * 0.5, base[2] + glow * 0.08);
    return 1;
  } });

  const glows: readonly Tone[] = [light('#ffb258', 1.5), light('#ffc67a', 1.25), light('#ff9b45', 1.15)];
  const house = (side: number, z: number, i: number) => {
    const near = z + 1.5, far = z - 1.5, y = fall(z) - 0.3, h = y + dice.range(2.5, 3.2), ridge = h + dice.range(1.1, 1.6), inner = side * (2.05 + dice.range(0, 0.25)) + curveX(z), outer = inner + side * 3.2, mid = (inner + outer) / 2;
    const tint = blend(DUSK.wall, [light('#5a3b46', 0.8), light('#3a4668', 0.8), light('#5b4a4c', 0.8), light('#2f4a55', 0.8)][i % 4]!, 0.65);
    // Gable towards the window, long side towards the street, and a roof heavy with snow.
    four(tint, [inner, y, near], [outer, y, near], [outer, h, near], [inner, h, near], dim(tint, 0.8));
    four(dim(tint, 0.8), [inner, h, near], [outer, h, near], [mid, ridge, near], [mid, ridge, near]);
    four(dim(tint, 1.35), [inner, y, near], [inner, y, far], [inner, h, far], [inner, h, near], tint);
    const eave = inner - side * 0.22, lip = h - 0.14;
    four(DUSK.roof, [eave, lip, near + 0.18], [eave, lip, far], [mid, ridge + 0.1, far], [mid, ridge + 0.1, near + 0.18], dim(DUSK.roof, 1.25));
    four(dim(DUSK.roof, 0.7), [outer + side * 0.22, lip, near + 0.18], [outer + side * 0.22, lip, far], [mid, ridge + 0.1, far], [mid, ridge + 0.1, near + 0.18]);
    for (const [x0, x1] of [[eave, mid], [outer + side * 0.22, mid]] as const) four(dim(DUSK.roof, 1.5), [x0, lip - 0.02, near + 0.19], [x1, ridge - 0.02, near + 0.19], [x1, ridge + 0.13, near + 0.19], [x0, lip + 0.1, near + 0.19]);
    // Chimney with its cap of snow.
    four(dim(tint, 0.6), [mid - 0.18, ridge - 0.3, z], [mid + 0.18, ridge - 0.3, z], [mid + 0.18, ridge + 0.5, z], [mid - 0.18, ridge + 0.5, z]);
    four(dim(DUSK.roof, 1.4), [mid - 0.22, ridge + 0.48, z + 0.01], [mid + 0.22, ridge + 0.48, z + 0.01], [mid + 0.18, ridge + 0.6, z + 0.01], [mid - 0.18, ridge + 0.6, z + 0.01]);
    const window = (p: (u: number, v: number) => Vec3, tone: Tone) => {
      four(dim(tone, 0.8), p(-0.2, -0.27), p(0.2, -0.27), p(0.2, 0.27), p(-0.2, 0.27), tone);
      for (const [u0, v0, u1, v1] of [[-0.018, -0.27, 0.018, 0.27], [-0.2, -0.015, 0.2, 0.015]] as const) four(dim(tint, 0.7), p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1));
      four(dim(DUSK.roof, 1.45), p(-0.26, -0.34), p(0.26, -0.34), p(0.24, -0.27), p(-0.24, -0.27));
    };
    for (const v of [1.15, 2.15]) {
      for (const dz of [-0.95, 0, 0.95]) if (dice.chance(0.82)) window((p, q) => [inner - side * 0.03, y + v + q, z + dz - side * p], dice.pick(glows));
      for (const dx of [0.75, 1.75, 2.65]) if (dice.chance(0.75)) window((p, q) => [inner + side * dx + p, y + v + q, near + 0.03], dice.pick(glows));
    }
    window((p, q) => [mid + p * 0.8, h + 0.35 + q * 0.8, near + 0.03], glows[0]!);
    // Lights follow the eaves and the gable.
    const colours = [LIGHT.white, LIGHT.party, LIGHT.classic, LIGHT.gold][i % 4]!, run = (p: Vec3, q: Vec3, every: number) => {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.round(l / every);
      for (let k = 0; k <= n; k++) street.add(b.toWorld(p[0] + ((q[0] - p[0]) * k) / n, p[1] + ((q[1] - p[1]) * k) / n, p[2] + ((q[2] - p[2]) * k) / n), colours[k % colours.length]!, 0.022);
    };
    run([eave - side * 0.04, lip - 0.05, near + 0.2], [eave - side * 0.04, lip - 0.05, far], 0.13);
    run([eave, lip - 0.04, near + 0.24], [mid, ridge, near + 0.24], 0.13);
    run([outer + side * 0.2, lip - 0.04, near + 0.24], [mid, ridge, near + 0.24], 0.13);
  };
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) house(side, start - 6.6 - i * 3.75 - (side > 0 ? 0.7 : 0), i * 2 + (side > 0 ? 1 : 0));

  // Lamp posts, and strings of coloured lights from house to house.
  for (let i = 0; i < 6; i++) {
    const z = start - 4.6 - i * 3.4, x = curveX(z) + (i % 2 ? 1.25 : -1.25), y = fall(z);
    four(dim(DUSK.wall, 0.35), [x - 0.025, y, z], [x + 0.025, y, z], [x + 0.02, y + 1.6, z], [x - 0.02, y + 1.6, z]);
    lit.rgb(...light('#ffc06a', 2.6));
    ball(lit, x, y + 1.7, z, 0.085, 8, 6, 1.25);
    lit.rgb(...dim(DUSK.roof, 1.4));
    ball(lit, x, y + 1.83, z, 0.1, 8, 5, 0.45);
  }
  for (let i = 0; i < 5; i++) {
    const z = start - 5.6 - i * 3.6, x = curveX(z), y = fall(z) + 2.35;
    hang([x - 2.0, y, z], [x + 2.0, y + 0.1, z - 0.3], -0.42, 26).forEach((p, k) => street.add(b.toWorld(...p), LIGHT.party[(k + i) % LIGHT.party.length]!, 0.03));
  }
  // The Great Tree at the end of the street.
  const tz = start - 27, tx = curveX(tz), ty = fall(tz) - 0.2, tall = 6.9;
  for (let k = 0; k < 9; k++) {
    const t = k / 9, wide = 2.1 * (1 - t) + 0.12, y = ty + 0.4 + t * (tall - 0.7), green = light('#1e4038', 0.5 + 0.35 * t);
    four(dim(green, 0.55), [tx - wide, y, tz + k * 0.01], [tx + wide, y, tz + k * 0.01], [tx + 0.06, y + 1.25 * (1 - t) + 0.5, tz + k * 0.01], [tx - 0.06, y + 1.25 * (1 - t) + 0.5, tz + k * 0.01], green);
  }
  for (let i = 0; i < 620; i++) {
    const f = ((i + 0.5) / 620) ** 1.35, a = i * 2.399, q = 2.0 * (1 - f) + 0.08, x = Math.sin(a) * q * (0.75 + 0.25 * dice.next());
    square.add(b.toWorld(tx + x, ty + 0.55 + f * (tall - 0.8), tz + 0.2), i % 5 === 0 ? LIGHT.party[(i / 5) % LIGHT.party.length]! : SPARK.white, 0.034);
  }
  for (let i = 0; i < 16; i++) square.add(b.toWorld(tx + Math.sin(i * 2.4) * 0.02 * i, ty + tall + 0.1 + Math.cos(i * 2.4) * 0.02 * i, tz + 0.25), SPARK.gold, 0.07, { awake: 0 });

  // Firs left and right of the garden, close by.
  for (const [x, z, h] of [[-2.7, -2.6, 2.4], [3.0, -2.9, 2.7], [-4.3, -1.6, 3.1], [4.5, -1.7, 2.9]] as const) for (let k = 0; k < 7; k++) {
    const t = k / 7, wide = h * 0.27 * (1 - t) + 0.03, y = -0.2 + t * h * 0.9, zk = start + z + k * 0.02;
    four(light('#132234', 0.8), [x - wide, y, zk], [x + wide, y, zk], [x + 0.03, y + h * 0.27, zk], [x - 0.03, y + h * 0.27, zk], light('#24405a', 0.8));
    four(dim(DUSK.snow, 0.85), [x - wide * 0.92, y + 0.04, zk + 0.01], [x - wide * 0.1, y + 0.1, zk + 0.01], [x, y + h * 0.22, zk + 0.01], [x - wide * 0.45, y + h * 0.13, zk + 0.01]);
  }
  for (let i = 0; i < 60; i++) {
    const a = dice.range(0.25, Math.PI - 0.25), e = dice.range(0.16, 1.1);
    lit.rgb(...light('#c9d6ff', dice.range(0.3, 0.9)));
    ball(lit, -Math.cos(a) * Math.cos(e) * 44, Math.sin(e) * 44, start - Math.sin(a) * Math.cos(e) * 44, dice.range(0.05, 0.11), 4, 3);
  }
  // Snow heaped on the ledges outside.
  facets(r, (w) => {
    lit.use('paint');
    surface(lit, 13, 5, (i, j, out) => {
      const x = -w / 2 + (w * i) / 12, t = 1 - j / 4;
      out[0] = x;
      out[1] = BAY.sill + 0.03 + (0.09 + 0.05 * noise2(x * 3 + w, 1, 73)) * Math.sin(t * Math.PI * 0.5);
      out[2] = -0.07 - 0.16 * (1 - t);
    }, { shade: (_, j) => { lit.rgb(...blend(DUSK.deep, DUSK.snow, 0.3 + 0.2 * j)); return 1; } });
  });

  // A deer made of light has come to look in.
  const outside: LightSite = { b, spark: (x, y, z, color, radius, style) => street.add(b.toWorld(x, y, z), color, radius, { gain: style?.gain, awake: 1 }) };
  b.at({ x: -0.72, y: fall(start - 1.7) + 0.06, z: start - 1.7, ry: 0.3, s: 0.66 }, () => reindeer(outside, 'stand', { body: SPARK.white }));
  new LightWork(outside, 0.018).line(hang([0.35, 0.5, start - 1.5], [1.6, 0.6, start - 1.3], -0.12, 8), SPARK.gold, { every: 0.07, wire: 0.006 });
}

/** Lantern-shaped candle holder for the seat, of copper with a glass chimney. */
export function chimneyCandle(r: Room, x: number, y: number, z: number): void {
  const { b, glass } = r;
  b.use('glass', '#c2784a');
  b.at({ x, y, z }, () => lathe(b, [[0.06, 0], [0.066, 0.008], [0.06, 0.02], [0.03, 0.024]], { segments: 22, crease: 0.9 }));
  r.candle(x, y + 0.02, z, 0.09, 0.026);
  glass.use('glass');
  glass.at({ x, y: y + 0.02, z }, () => lathe(glass, [[0.046, 0], [0.056, 0.06], [0.05, 0.13], [0.034, 0.19], [0.036, 0.22]], { segments: 20, crease: 9 }));
}
