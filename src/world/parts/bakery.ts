import type { Vec3 } from '../../contracts';
import { linearRgb, NEAR, type Builder } from '../kit/builder';
import { clamp, lerp, noise2, smoothstep, type Dice } from '../kit/math';
import { ball, bar, beam, box, lathe, surface, tube } from '../kit/shapes';
import { IRON, PAINT, WOOD } from '../palette';
import type { Site } from '../site';
import { PRETZEL } from './signs';

/** Bread and pastry. Crusts brown from vertex to vertex, cuts are hollows in the loaf, icing is a piped rope. */

const PALE = linearRgb('#f0cf96'), GOLDEN = linearRgb('#c98238'), DARK = linearRgb('#74380f'), FLOUR = linearRgb('#f4e6cd');

/** Crust from pale dough at 0 over golden brown to dark at 1, with a share of flour on top. */
function crust(b: Builder, bake: number, flour = 0): void {
  const t = clamp(bake, 0, 1);
  const tone = (c: 0 | 1 | 2) => lerp(t < 0.5 ? lerp(PALE[c], GOLDEN[c], t * 2) : lerp(GOLDEN[c], DARK[c], t * 2 - 1), FLOUR[c], clamp(flour, 0, 1));
  b.rgb(tone(0), tone(1), tone(2));
}

interface Dough {
  /** Half length along X, half depth along Z and height. */
  lx: number;
  lz: number;
  h: number;
  /** Depth of the cuts at a place on top, 0..1; negative values are the ears that rise beside them. */
  cut: (x: number, z: number) => number;
  bake: number;
  flour: number;
  seed: number;
  columns?: number;
  rows?: number;
}

/** One loaf resting on y = 0. */
function dough(b: Builder, d: Dough): void {
  const { lx, lz, h, cut, bake, flour, seed, columns = 21, rows = 13 } = d;
  const depth = new Float32Array(columns * rows);
  b.use('plaster');
  surface(b, columns, rows, (i, j, out) => {
    const s = (i / (columns - 1)) * 2 - 1, u = s * (1.25 - 0.25 * s * s), a = -Math.PI / 2 + (j / (rows - 1)) * Math.PI * 2;
    const swell = (1 + 0.1 * (noise2(u * 1.6 + seed, Math.sin(a) + 2, 71) - 0.5)) * Math.max(0, 1 - Math.abs(u) ** 2.5) ** 0.48;
    const x = u * lx, z = Math.cos(a) * lz * swell, up = Math.sin(a);
    const c = up > 0.1 ? cut(x, z) * smoothstep(0.1, 0.5, up) : 0;
    depth[j * columns + i] = c;
    out[0] = x;
    out[1] = h * (0.42 + (up > 0 ? 0.58 * up * swell : 0.42 * Math.max(-1, up * 1.6) * Math.max(0.35, swell))) - c * h * 0.2;
    out[2] = z;
  }, {
    coarse: true,
    shade: (i, j) => {
      const s = i / (columns - 1), up = Math.sin(-Math.PI / 2 + (j / (rows - 1)) * Math.PI * 2), c = depth[j * columns + i];
      const patch = noise2(s * 4 + seed, j * 0.35, 72) - 0.5;
      const dust = flour * smoothstep(0.35, 0.8, up) * smoothstep(0.35, 0.7, noise2(s * 7 + seed, j * 0.6, 73)) * (c > 0.1 ? 0 : 1);
      crust(b, bake + 0.24 * up * up * Math.sign(up) + 0.3 * patch - (c > 0 ? c * 0.85 : c * 0.9), dust);
      return 0.72 + 0.28 * smoothstep(-0.9, 0.3, up);
    },
  });
}

/** Hollow of one slanting cut with the crust lifted along one lip. */
const slash = (off: number, width: number): number => Math.exp(-((off / width) ** 2)) - 0.55 * Math.exp(-(((off - width * 1.9) / (width * 0.8)) ** 2));

/** Oval loaf along X with slanting cuts. Origin at its underside. */
export function loaf(b: Builder, dice: Dice, length: number, r: number): void {
  const lean = dice.range(0.5, 1.1), n = length / r > 5.5 ? 5 : 3, gap = (length * 0.72) / n;
  dough(b, {
    lx: length / 2, lz: r * 1.05, h: r * 1.75, bake: dice.range(0.3, 0.62), flour: dice.chance(0.4) ? dice.range(0.5, 0.95) : 0.12, seed: dice.next() * 50, columns: n > 3 ? 31 : 21,
    cut: (x, z) => {
      const along = x + z * lean, k = clamp(Math.round(along / gap), -(n - 1) / 2, (n - 1) / 2);
      return slash(along - k * gap, length * 0.03 + r * 0.05) * smoothstep(r, r * 0.55, Math.abs(z));
    },
  });
}

/** Round country loaf, cut in a cross or in a leaf, under a generous dusting of flour. */
export function boule(b: Builder, dice: Dice, r: number): void {
  const cross = dice.chance(0.55), turn = dice.range(0.2, 1.2), c = Math.cos(turn), s = Math.sin(turn);
  dough(b, {
    lx: r, lz: r, h: r * 1.15, bake: dice.range(0.38, 0.72), flour: dice.range(0.35, 0.9), seed: dice.next() * 50, columns: 31, rows: 21,
    cut: (x, z) => {
      const u = x * c + z * s, v = z * c - x * s, reach = smoothstep(r * 0.8, r * 0.55, Math.hypot(x, z));
      if (cross) return Math.max(Math.exp(-((u / (r * 0.1)) ** 2)), Math.exp(-((v / (r * 0.1)) ** 2))) * reach;
      const k = Math.round((u - Math.abs(v) * 0.5) / (r * 0.42));
      return Math.max(Math.exp(-((v / (r * 0.07)) ** 2)), 0.8 * Math.exp(-(((u - Math.abs(v) * 0.5 - k * r * 0.42) / (r * 0.08)) ** 2))) * reach;
    },
  });
}

/** Sweeps a changing outline along a path. `radius` and `tint` get the way along (0..1) and the angle around. */
function rope(b: Builder, path: readonly Vec3[], sides: number, radius: (t: number, a: number) => number, tint: (t: number, a: number) => number | void): void {
  const n = path.length, frame = { nx: 0, ny: 1, nz: 0 };
  const frames = path.map((_, i) => {
    const p = path[Math.max(0, i - 1)], q = path[Math.min(n - 1, i + 1)];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
    const tx = (q[0] - p[0]) / l, ty = (q[1] - p[1]) / l, tz = (q[2] - p[2]) / l;
    if (!i && Math.abs(ty) > 0.9) [frame.nx, frame.ny] = [1, 0];
    const d = frame.nx * tx + frame.ny * ty + frame.nz * tz;
    const nx = frame.nx - tx * d, ny = frame.ny - ty * d, nz = frame.nz - tz * d, m = Math.hypot(nx, ny, nz) || 1;
    [frame.nx, frame.ny, frame.nz] = [nx / m, ny / m, nz / m];
    return [frame.nx, frame.ny, frame.nz, ty * frame.nz - tz * frame.ny, tz * frame.nx - tx * frame.nz, tx * frame.ny - ty * frame.nx] as const;
  });
  const angle = (j: number) => (-j / sides) * Math.PI * 2;
  surface(b, n, sides + 1, (i, j, out) => {
    const f = frames[i], a = angle(j), r = radius(i / (n - 1), a), c = Math.cos(a) * r, s = Math.sin(a) * r;
    for (const k of [0, 1, 2] as const) out[k] = path[i][k] + f[k] * c + f[k + 3] * s;
  }, { coarse: true, shade: (i, j) => tint(i / (n - 1), angle(j)) ?? 1 });
}

/** Croissant lying on y = 0: a rolled crescent whose layers step down towards the horns. */
export function croissant(b: Builder, dice: Dice, size: number): void {
  const bake = dice.range(0.35, 0.65), n = 25;
  const path = Array.from({ length: n }, (_, i): Vec3 => {
    const a = lerp(-1.25, 1.25, i / (n - 1));
    return [Math.sin(a) * size, size * 0.3, (1 - Math.cos(a)) * size * 1.05];
  });
  const layer = (t: number) => {
    const u = Math.abs(t - 0.5) * 2 * 4.2;
    return u - Math.floor(u);
  };
  b.use('plaster');
  rope(b, path, 8, (t) => size * 0.36 * Math.max(0.06, 1 - (Math.abs(t - 0.5) * 2) ** 1.7) ** 0.7 * (1.1 - 0.24 * layer(t)), (t, a) => {
    crust(b, bake + 0.3 * Math.cos(a) - 0.5 * smoothstep(0.7, 1, layer(t)) + 0.16 * (1 - layer(t)));
    return 0.8 + 0.2 * Math.cos(a);
  });
}

/** Soft pretzel, two units tall like the pictogram, dark and glossy with its belly burst open. */
export function pretzel(b: Builder, dice: Dice): void {
  const bake = dice.range(0.62, 0.9);
  b.use('paint');
  rope(b, PRETZEL, 8, (t) => 0.1 + 0.085 * Math.sin(t * Math.PI) ** 1.4, (t, a) => {
    // The thick lower bow tears along its outside.
    const tear = smoothstep(0.17, 0.05, Math.abs(t - 0.5)) * smoothstep(0.55, 0.9, Math.cos(a - 2.6));
    crust(b, lerp(bake + 0.15 * Math.sin(t * 40 + a * 2) * 0.4, 0.05, tear));
  });
  b.use('paint', PAINT.white);
  b.only(NEAR, () => {
    for (let i = 5; i < PRETZEL.length - 5; i += 2) {
      const [x, y, z] = PRETZEL[i], a = dice.range(0.3, 2.8);
      ball(b, x + dice.spread(0.07), y + Math.cos(a) * 0.08, z + 0.13 * Math.sin(a), dice.range(0.02, 0.034), 4, 3);
    }
  });
}

/** Cupcake about 0.3 m tall, so that it reads from the street: a pleated cup under one piped, twisting rope of icing. */
export function cupcake(b: Builder, dice: Dice, icing: string): void {
  b.use('paint', dice.pick(['#8a4a2c', '#7a2f33', '#d9c4a0']));
  lathe(b, [[0, 0], [0.086, 0], [0.122, 0.115], [0.118, 0.122]], { segments: 36, crease: 0.9, shape: (a) => 1 + 0.04 * Math.cos(a * 18) });
  b.use('plaster');
  crust(b, 0.42);
  lathe(b, [[0.119, 0.11], [0.124, 0.13], [0.1, 0.16], [0, 0.17]], { segments: 18, crease: 9 });
  const turns = 3.3, n = 41, start = dice.range(0, 6), lean = dice.spread(0.02);
  const path = Array.from({ length: n }, (_, i): Vec3 => {
    const t = i / (n - 1), a = start + t * turns * Math.PI * 2, r = 0.094 * (1 - t) ** 0.8;
    return [Math.sin(a) * r + lean * t, 0.148 + 0.178 * t ** 1.12, Math.cos(a) * r];
  });
  const [ir, ig, ib] = linearRgb(icing);
  b.use('paint');
  // Five grooves from the nozzle wind round the rope as it is laid down.
  rope(b, path, 10, (t, a) => (0.05 * (1 - t) ** 0.62 + 0.004) * Math.min(1, 0.3 + t * 14) * (1 + 0.17 * Math.cos(a * 5 + t * 34)), (t, a) => {
    const groove = 0.5 - 0.5 * Math.cos(a * 5 + t * 34);
    b.rgb(ir, ig * (1 - 0.1 * groove), ib * (1 - 0.18 * groove));
    return 1 - 0.3 * groove;
  });
  if (dice.chance(0.6)) {
    b.use('paint', PAINT.red);
    ball(b, lean, 0.345, 0, 0.029, 14, 9);
  } else {
    // Sugar pearls and a thin wafer instead of the cherry.
    b.use('paint', PAINT.gold);
    b.only(NEAR, () => {
      for (let i = 0; i < 9; i++) {
        const p = path[4 + i * 4];
        ball(b, p[0] * 1.42, p[1] + 0.018, p[2] * 1.42, 0.008, 6, 4);
      }
    });
    b.use('plaster');
    crust(b, 0.5);
    b.at({ x: 0.03, y: 0.33, rz: -0.35, ry: start }, () => box(b, 0, 0, 0, 0.018, 0.13, 0.05, 0.004));
  }
}

/** Fluted ring cake under powdered sugar. */
export function gugelhupf(b: Builder, dice: Dice, r: number): void {
  const bake = dice.range(0.55, 0.75), segments = 48, rows = [[0.92, 0], [1, 0.1], [0.98, 0.36], [0.86, 0.62], [0.64, 0.78], [0.42, 0.78], [0.26, 0.66], [0.2, 0.4]] as const;
  b.use('plaster');
  surface(b, segments + 1, rows.length, (i, j, out) => {
    const a = (i / segments) * Math.PI * 2, [w, y] = rows[j], flute = 1 + 0.075 * Math.cos(a * 12 + y * 1.6) * smoothstep(0.2, 0.7, w);
    out[0] = Math.sin(a) * w * r * flute;
    out[1] = y * r * (1 + (flute - 1) * 0.8);
    out[2] = Math.cos(a) * w * r * flute;
  }, {
    wrap: true, coarse: true,
    shade: (i, j) => {
      const a = (i / segments) * Math.PI * 2, [w, y] = rows[j], ridge = Math.cos(a * 12 + y * 1.6);
      crust(b, bake - ridge * 0.12, smoothstep(0.42, 0.72, y + ridge * 0.12 + 0.2 * (noise2(a * 3, y * 3, 74) - 0.5)) * 0.96);
      return w < 0.3 ? 0.5 : 0.86 + 0.14 * ridge;
    },
  });
}

/** Shallow baking tray with a rolled rim. */
export function tray(b: Builder, w: number, d: number): void {
  b.use('metal', '#5a5560');
  box(b, 0, 0.008, 0, w, 0.014, d, 0.005);
  for (const s of [-1, 1]) {
    tube(b, [[-w / 2, 0.024, (s * d) / 2], [w / 2, 0.024, (s * d) / 2]], 0.009, 6);
    tube(b, [[(s * w) / 2, 0.024, -d / 2], [(s * w) / 2, 0.024, d / 2]], 0.009, 6);
  }
}

/** Woven basket with long loaves standing in it. */
export function basket(b: Builder, dice: Dice): void {
  const r = 0.125, h = 0.21;
  for (let k = 0; k < 6; k++) {
    b.use('timber', k % 2 ? '#a9774a' : '#8f6238', dice.range(0.9, 1.1));
    lathe(b, [[r * (0.84 + k * 0.03), (h * k) / 6], [r * (0.93 + k * 0.03), (h * (k + 0.5)) / 6], [r * (0.87 + k * 0.03), (h * (k + 1)) / 6]], { segments: 28, crease: 9, shape: (a) => 1 + 0.035 * Math.cos(a * 14 + (k % 2) * Math.PI) });
  }
  tube(b, Array.from({ length: 18 }, (_, i) => [Math.sin((i / 18) * Math.PI * 2) * r * 1.06, h, Math.cos((i / 18) * Math.PI * 2) * r * 1.06] as const), 0.013, 6, true);
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + 0.4, d = i ? 0.062 : 0;
    // Built along X, so a quarter turn stands them up.
    b.at({ x: Math.sin(a) * d, y: 0.27 + dice.range(0, 0.06), z: Math.cos(a) * d, ry: a, rz: Math.PI / 2 - dice.range(0.08, 0.24) }, () => loaf(b, dice, dice.range(0.46, 0.54), 0.038));
  }
}

/** Price card with a few strokes of writing. */
export function card(b: Builder, x: number, y: number, z: number): void {
  b.at({ x, y, z, rx: -0.22 }, () => {
    b.use('paint', PAINT.cream);
    box(b, 0, 0.032, 0, 0.1, 0.06, 0.006, 0.002);
    b.use('paint', IRON);
    b.only(NEAR, () => {
      bar(b, -0.034, 0.043, 0.026, 0.045, 0.007, 0.003, 0.0045);
      bar(b, -0.028, 0.026, 0.006, 0.027, 0.006, 0.003, 0.0045);
      bar(b, 0.016, 0.026, 0.034, 0.028, 0.006, 0.003, 0.0045);
    });
  });
}

type Group = readonly [width: number, draw: () => void];

/** Places groups of different width with uneven gaps, so that no row looks counted out. */
function line(b: Builder, dice: Dice, w: number, groups: readonly Group[], y: number, z: number): void {
  const chosen: Group[] = [];
  let used = 0;
  for (let i = 0; ; i++) {
    const group = groups[i % groups.length];
    if (used + group[0] > w || i > 24) break;
    chosen.push(group);
    used += group[0];
  }
  const shares = chosen.map(() => dice.range(0.3, 1.5)), total = shares.reduce((a, s) => a + s, 0), free = w - used;
  let x = -w / 2;
  chosen.forEach(([width, draw], i) => {
    const gap = (free * shares[i]) / total;
    b.at({ x: x + gap / 2 + width / 2, y, z: z + dice.spread(0.012) }, draw);
    x += width + gap;
  });
}

/** Everything in the baker's window: loaves on the ledge, pastry on the shelf above. */
export function bakeryGoods(site: Site, w: number, y: number, z: number): void {
  const { b, dice } = site;
  const shelf = y + 0.53;
  b.use('planks', WOOD.pale);
  box(b, 0, shelf - 0.018, z - 0.12, w, 0.035, 0.25, 0.008);
  b.use('metal', PAINT.gold, 0.8);
  tube(b, [[-w / 2, shelf + 0.024, z + 0.004], [w / 2, shelf + 0.024, z + 0.004]], 0.006, 6);

  const pile: Group = [0.56, () => {
    // Three below, two on top, none of them parallel.
    for (const [x, lift, dz] of [[-0.15, 0, 0.05], [0.13, 0, 0.07], [0.0, 0, -0.1], [-0.05, 0.108, -0.02], [0.1, 0.1, 0.02]] as const) {
      b.at({ x, y: lift, z: dz, ry: dice.range(-0.25, 0.4), rz: lift ? dice.spread(0.12) : 0 }, () => loaf(b, dice, dice.range(0.27, 0.33), dice.range(0.064, 0.076)));
    }
    card(b, 0.27, 0, 0.16);
  }];
  const rounds: Group = [0.58, () => {
    b.at({ x: -0.14, ry: 0.3 }, () => boule(b, dice, 0.145));
    b.at({ x: 0.15, z: 0.02, ry: 1.2 }, () => boule(b, dice, 0.12));
    // One leans on the others and shows its cut.
    b.at({ x: 0.03, y: 0.135, z: -0.09, rx: 0.75, rz: 0.15 }, () => boule(b, dice, 0.115));
  }];
  const crescents: Group = [0.48, () => {
    tray(b, 0.46, 0.26);
    for (const [x, dz, lift] of [[-0.14, 0.06, 0], [0.0, 0.02, 0], [0.145, 0.07, 0], [-0.08, -0.07, 0.0], [0.09, -0.06, 0.0], [0.02, -0.03, 0.052]] as const) {
      b.at({ x, y: 0.014 + lift, z: dz, ry: dice.range(-0.6, 0.6) }, () => croissant(b, dice, dice.range(0.07, 0.08)));
    }
    card(b, -0.2, 0.02, 0.145);
  }];
  const sticks: Group = [0.29, () => basket(b, dice)];
  line(b, dice, w, [sticks, rounds, pile, crescents, rounds], y, z);

  const pink = '#ecb9b4', cream = '#f7e9cf', mint = '#c5dcc4', cocoa = '#6a3f2c';
  const cakes = (icings: readonly string[]): Group => [0.25 * icings.length, () => {
    icings.forEach((icing, i) => b.at({ x: (i - (icings.length - 1) / 2) * 0.255, z: (i % 2 ? -0.03 : 0.015) }, () => cupcake(b, dice, icing)));
  }];
  const twists: Group = [0.5, () => {
    // A loose fan: two stand against the wall of the shelf, one leans in front of them.
    for (const [x, dz, rz, s] of [[-0.12, -0.07, 0.12, 0.165], [0.12, -0.06, -0.16, 0.165], [0.01, 0.03, 0.05, 0.14]] as const) {
      b.at({ x, y: s * 0.86, z: dz, rz, rx: -0.2, s }, () => pretzel(b, dice));
    }
  }];
  const ring: Group = [0.36, () => {
    b.use('paint', '#e9e4da');
    lathe(b, [[0.07, 0], [0.075, 0.012], [0.02, 0.03], [0.02, 0.085], [0.16, 0.1], [0.165, 0.112], [0.15, 0.114], [0, 0.11]], { segments: 28, crease: 0.7 });
    b.at({ y: 0.112 }, () => gugelhupf(b, dice, 0.14));
  }];
  line(b, dice, w, [cakes([cream, pink]), twists, ring, cakes([cocoa]), twists, cakes([mint, cream])], shelf, z - 0.12);
}

/** Frost creeping out of a pane corner: a crusted edge and feathered needles. `sx`, `sy` point into the pane. */
export function frostCorner(b: Builder, dice: Dice, x: number, y: number, z: number, sx: number, sy: number, size: number): void {
  b.use('snow', '#dbe8f6');
  const flip = sx * sy < 0;
  const point = (a: number, r: number) => b.v(x + sx * Math.cos(a) * r, y + sy * Math.sin(a) * r, z, 0, 0, 1, a, r);
  const tri = (p: number, q: number, r: number) => (flip ? b.tri(p, r, q) : b.tri(p, q, r));
  const heart = point(0, 0), n = 9;
  let last = point(0, size * dice.range(0.5, 0.8));
  for (let i = 1; i <= n; i++) {
    const next = point((i / n) * (Math.PI / 2), size * (i % 2 ? 0.2 : 0.34) * dice.range(0.8, 1.3) * (i === n ? 1.8 : 1));
    tri(heart, last, next);
    last = next;
  }
  for (let i = 0; i < 6; i++) {
    const a = ((i + dice.range(0.2, 0.8)) / 6) * (Math.PI / 2), l = size * dice.range(0.5, 1) * (1.15 - 0.5 * Math.sin(a * 2));
    tri(point(a - 0.09, size * 0.2), point(a, l), point(a + 0.09, size * 0.2));
    for (let k = 0; k < 3; k++) {
      const r = l * (0.42 + k * 0.17), side = k % 2 ? 1 : -1, reach = 0.34 * (1 - k * 0.22);
      const p = point(a, r), q = point(a, r + l * 0.055), tip = point(a + side * reach * (l / r) * 0.4, r + l * 0.16);
      if (side > 0) tri(p, q, tip);
      else tri(p, tip, q);
    }
  }
}

/** Cutting board with a handle. */
export function breadBoard(b: Builder, w: number): void {
  b.use('planks', WOOD.pale);
  box(b, 0, 0.012, 0, w, 0.024, 0.24, 0.008);
  beam(b, [w / 2, 0.012, 0], [w / 2 + 0.09, 0.012, 0], 0.05, 0.022, { bevel: 0.006 });
}

/** Loose arrangement for the table in front of the shop. */
export function tableBread(site: Site, w: number): void {
  const { b, dice } = site;
  line(b, dice, w - 0.1, [
    [0.42, () => { breadBoard(b, 0.4); for (const [x, dz, l] of [[-0.09, 0.03, 0], [0.09, -0.02, 0], [0.01, 0, 0.1]] as const) b.at({ x, y: 0.024 + l, z: dz, ry: dice.range(0.6, 1.3) }, () => loaf(b, dice, 0.27, 0.062)); }],
    [0.32, () => b.at({ s: 1.1 }, () => basket(b, dice))],
    [0.52, () => { b.at({ x: -0.12, z: 0.03 }, () => boule(b, dice, 0.12)); b.at({ x: 0.13, z: -0.04 }, () => boule(b, dice, 0.135)); }],
  ], 0.8, 0);
}
