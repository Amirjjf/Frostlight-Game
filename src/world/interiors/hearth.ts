import type { Vec3 } from '../../contracts';
import { NEAR, type Builder } from '../kit/builder';
import { fbm2, lerp, smoothstep, type Dice } from '../kit/math';
import { arc, ball, beam, box, curve, extrude, hang, lathe, surface, tube, type Point2 } from '../kit/shapes';
import { bow } from '../parts/greenery';
import { FIR, PAINT } from '../palette';
import { spray, TWIG } from '../parts/fir';
import { thread } from './fairyLights';
import { light } from './light';
import type { Room, RoomBulb } from './room';
import { hewn } from './shell';
import { COPPER, CREAM, FOREST, GOLD, HEARTH, HONEY, RUBY } from './tones';

/** The heart of a home: a bowed stone hearth under a plastered hood, with all that gathers around a fire. */

/** Top of the mantel beam. */
export const MANTEL_TOP = 1.622;
const HALF = 1.16, OPEN = 0.66, SPRING = 0.6, RISE = 0.44, TOP = 1.44, FRONT = 0.72, MANTEL = 1.53;

/** The breast swells towards the room. */
const bulge = (x: number) => 0.13 * (1 - (x / HALF) ** 2);

export interface HearthStyle {
  /** Height of the ceiling the hood runs up to. */
  height?: number;
  /** Where the basket of wood stands. */
  basket?: readonly [x: number, z: number];
  /** What is built over the mantel, up to `top`, instead of the plastered hood. */
  hood?: (r: Room, top: number) => void;
  /** What stands and hangs on the mantel. */
  dress?: (r: Room) => void;
}

/** Origin on the floor against the wall, middle of the hearth, facing +Z. */
export function fireplace(r: Room, { height = 3.6, basket = [-1.52, 0.36], hood = plasterHood, dress = mantelpiece }: HearthStyle = {}): void {
  const { b, dice } = r;
  masonry(b, dice);
  firebox(b);
  hood(r, height + 0.02);

  // Mantel: one old beam with a wavering front edge, on two carved brackets.
  b.use('timber', HONEY.beam, 0.92);
  beam(b, [-1.46, MANTEL, 0.46], [1.46, MANTEL, 0.46], 0.96, 0.17, { bevel: 0.035, seg: 16, bend: -0.012, grain: 3 });
  for (const s of [-1, 1]) {
    b.use('timber', HONEY.beam, 0.85);
    b.at({ x: s * 1.02, y: MANTEL - 0.085, z: 0.8, ry: -Math.PI / 2 }, () => extrude(b, [[-0.02, -0.34], [0.03, -0.33], [0.06, -0.2], [0.13, -0.12], [0.15, 0], [-0.12, 0]], 0.16, 0.016));
  }

  slab(r);
  logs(r);
  tools(r, basket);
  dress(r);
}

function masonry(b: Builder, dice: Dice): void {
  // Mortar behind the stones, with the arch cut out.
  const arch = arc(0, SPRING, OPEN + 0.03, Math.PI, 0, 14, RISE + 0.03);
  const outline: Point2[] = [[-HALF + 0.03, 0], [-OPEN - 0.03, 0], ...arch, [OPEN + 0.03, 0], [HALF - 0.03, 0], [HALF - 0.03, TOP], [-HALF + 0.03, TOP]];
  b.use('plaster', '#8a7560', 0.62);
  b.at({ z: FRONT - 0.13 }, () => extrude(b, outline, 0.26, 0.006));
  for (const s of [-1, 1]) box(b, s * (HALF + OPEN) / 2, TOP / 2, FRONT / 2 - 0.08, HALF - OPEN - 0.04, TOP, FRONT - 0.14, 0.01, 4);

  const stone = (x: number, y: number, w: number, h: number, z: number, d: number) => {
    b.use('plaster', dice.pick([HEARTH.light, HEARTH.mid, HEARTH.mid, HEARTH.rose, HEARTH.dark, HEARTH.light]), dice.range(0.86, 1.16));
    // Pillowed river stones, each a little askew.
    b.at({ x, y, z: z + dice.spread(0.012), rz: dice.spread(0.025), ry: -0.24 * (x / HALF) + dice.spread(0.03) }, () => pillow(b, w - 0.016, h - 0.016, d, 5));
  };
  const half = (y: number) => (y < SPRING ? OPEN : y < SPRING + RISE ? OPEN * Math.sqrt(1 - ((y - SPRING) / RISE) ** 2) : 0);
  let y = 0.02;
  while (y < TOP - 0.04) {
    const h = Math.min(dice.range(0.15, 0.23), TOP - y), inner = Math.max(half(y), half(y + h)), gap = inner > 0 || y < SPRING + RISE + 0.12 ? Math.max(0, inner + 0.15) : 0;
    const spans: [number, number][] = gap > 0.05 ? [[-HALF, -gap], [gap, HALF]] : [[-HALF, HALF]];
    for (const [from, to] of spans) {
      for (let x = from; x < to - 0.02;) {
        let w = dice.range(0.17, 0.36);
        if (to - x - w < 0.12) w = to - x;
        stone(x + w / 2, y + h / 2, w, h, FRONT + bulge(x + w / 2) - 0.06, 0.2);
        x += w;
      }
    }
    // Side faces, seen from the tree and from the logs.
    for (const s of [-1, 1]) {
      for (let z = 0.02; z < FRONT - 0.12;) {
        const w = Math.min(dice.range(0.2, 0.34), FRONT - 0.06 - z);
        b.use('plaster', dice.pick([HEARTH.light, HEARTH.mid, HEARTH.rose]), dice.range(0.8, 1.1));
        b.at({ x: s * (HALF - 0.02), y: y + h / 2, z: z + w / 2, ry: s * Math.PI / 2 }, () => pillow(b, w - 0.014, h - 0.014, 0.12, 5));
        z += w;
      }
    }
    y += h;
  }
  // Wedge stones over the fire, with a tall keystone.
  const count = 11;
  for (let i = 0; i < count; i++) {
    const a = Math.PI - ((i + 0.5) / count) * Math.PI, c = Math.cos(a), s = Math.sin(a), key = i === (count - 1) / 2;
    const x = c * (OPEN + 0.085), py = SPRING + s * (RISE + 0.085), turn = Math.atan2(s * OPEN, c * RISE) - Math.PI / 2;
    b.use('plaster', key ? HEARTH.light : dice.pick([HEARTH.mid, HEARTH.rose, HEARTH.light]), key ? 1.15 : dice.range(0.88, 1.1));
    b.at({ x, y: py + (key ? 0.02 : 0), z: FRONT + bulge(x) + (key ? 0.02 : -0.005), rz: turn, ry: -0.12 * c }, () => pillow(b, key ? 0.2 : 0.185, key ? 0.25 : 0.18, 0.24, 5));
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      b.use('plaster', dice.pick([HEARTH.mid, HEARTH.light]), dice.range(0.88, 1.1));
      b.at({ x: s * (OPEN + 0.085), y: 0.1 + k * 0.2, z: FRONT + bulge(OPEN) - 0.01 }, () => pillow(b, 0.185 + (k % 2) * 0.03, 0.19, 0.24, 5));
    }
  }
}

/** Block with a softly domed face and round corners, open at the back. */
export function pillow(b: Builder, w: number, h: number, d: number, n: number): void {
  const at = (v: number) => {
    const t = (v / (n - 1)) * 2 - 1;
    return Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.6);
  };
  const rows = n + 2;
  surface(b, rows, rows, (i, j, out) => {
    const rim = i === 0 || j === 0 || i === rows - 1 || j === rows - 1;
    const u = at(Math.min(n - 1, Math.max(0, i - 1))), v = at(Math.min(n - 1, Math.max(0, j - 1)));
    // Corners are drawn in, so that four neighbours leave a dimple of mortar.
    const round = 1 - 0.09 * (u * v) ** 2;
    out[0] = (u * w * round) / 2;
    out[1] = (v * h * round) / 2;
    out[2] = rim ? -d / 2 : d / 2 - 0.036 * (Math.abs(u) ** 3 + Math.abs(v) ** 3) - 0.012 * (u * u + v * v);
  }, { shade: (i, j) => (i === 0 || j === 0 || i === rows - 1 || j === rows - 1 ? 0.35 : 0.82 + 0.18 * (1 - Math.max(Math.abs(at(Math.max(0, Math.min(n - 1, i - 1)))), Math.abs(at(Math.max(0, Math.min(n - 1, j - 1))))) ** 4)) });
}

/** Sooty bricks around the fire: splayed cheeks, and a back wall that leans forward. */
function firebox(b: Builder): void {
  const soot = (y: number) => lerp(0.62, 0.16, smoothstep(0.2, 1.0, y));
  const sheet = (p: readonly [number, number], q: readonly [number, number], lean: number) => {
    const columns = 9, rows = 10;
    b.use('brick', '#a8765c');
    surface(b, columns, rows, (i, j, out) => {
      const t = i / (columns - 1), y = (j / (rows - 1)) * 1.16;
      out[0] = p[0] + (q[0] - p[0]) * t;
      out[1] = y;
      out[2] = p[1] + (q[1] - p[1]) * t + lean * Math.max(0, y - 0.55);
    }, { shade: (_, j) => soot((j / (rows - 1)) * 1.16) });
  };
  sheet([-OPEN - 0.05, FRONT - 0.1], [-0.46, 0.12], 0);
  sheet([-0.47, 0.13], [0.47, 0.13], 0.42);
  sheet([0.46, 0.12], [OPEN + 0.05, FRONT - 0.1], 0);
  b.use('coal', '#1c1614');
  box(b, 0, 1.17, 0.31, 1.5, 0.04, 0.56, 0.005);
  b.use('stone', HEARTH.dark, 0.62);
  box(b, 0, 0.03, 0.42, 1.4, 0.06, 0.8, 0.01, 6);
}

/** Plastered hood that narrows in a long curve up to the ceiling. */
function plasterHood(r: Room, y1: number): void {
  const { shell, dice } = r;
  const columns = 31, rows = 17, y0 = MANTEL + 0.06;
  const seed = dice.range(0, 9);
  shell.use('plaster', HONEY.plaster);
  surface(shell, columns, rows, (i, j, out) => {
    const t = j / (rows - 1), a = (i / (columns - 1)) * Math.PI, k = (1 - t) ** 2.1;
    const w = 0.62 + 0.5 * k, d = 0.5 + 0.3 * k;
    const c = Math.cos(a), s = Math.sin(a), y = lerp(y0, y1, t);
    out[0] = -Math.sign(c) * Math.abs(c) ** 0.55 * w;
    out[1] = y;
    out[2] = s ** 0.55 * d + 0.02 * (fbm2(out[0] * 2 + seed, y * 1.6, 36) - 0.5);
  }, {
    shade: (i, j) => {
      const y = lerp(y0, y1, j / (rows - 1)), x = i / (columns - 1);
      // Years of smoke above the mantel, faint.
      return (0.88 + 0.24 * fbm2(x * 4 + seed, y * 1.1, 37)) * (1 - 0.16 * Math.exp(-(((x - 0.5) / 0.16) ** 2)) * smoothstep(2.3, 1.6, y));
    },
  });
}

function slab(r: Room): void {
  const { b } = r;
  // Hearthstone with a round front, and a brass fender along its edge.
  const front: Point2[] = [[-1.12, -0.7], [1.12, -0.7], [1.12, -1.16], [1.0, -1.32], [0.6, -1.42], [0, -1.46], [-0.6, -1.42], [-1.0, -1.32], [-1.12, -1.16]].map(([x, z]) => [x, z] as const).reverse() as Point2[];
  b.use('stone', HEARTH.mid, 0.95);
  b.at({ y: 0.025, rx: -Math.PI / 2 }, () => extrude(b, front, 0.07, 0.018));
  const rail = curve([[-1.06, 0, 0.78], [-1.06, 0, 1.12], [-0.93, 0, 1.27], [-0.55, 0, 1.36], [0, 0, 1.4], [0.55, 0, 1.36], [0.93, 0, 1.27], [1.06, 0, 1.12], [1.06, 0, 0.78]], 5);
  const level = (y: number, q: number) => tube(b, rail.map(([x, , z]) => [x, y, z] as const), q, 8);
  b.use('glass', GOLD);
  level(0.3, 0.017);
  level(0.1, 0.012);
  for (let i = 0; i < rail.length; i += 2) {
    const [x, , z] = rail[i], knob = i % 8 === 0;
    b.at({ x, z }, () => lathe(b, knob ? [[0.026, 0.05], [0.014, 0.09], [0.014, 0.27], [0.024, 0.29], [0.02, 0.33], [0.03, 0.355], [0, 0.39]] : [[0.007, 0.1], [0.011, 0.2], [0.007, 0.3]], { segments: knob ? 12 : 6, crease: 9 }));
  }
}

function log(b: Builder, dice: Dice, from: Vec3, to: Vec3, radius: number, char: number): void {
  const n = 6, sides = 15, seed = dice.range(0, 9);
  b.use('bark', char > 0.5 ? '#3a2a22' : '#7a5a42', dice.range(0.85, 1.15));
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], length = Math.hypot(...d), ry = Math.atan2(d[0], d[2]), rx = -Math.asin(d[1] / length);
  b.at({ x: from[0], y: from[1], z: from[2], ry, rx }, () => b.at({ rx: Math.PI / 2 }, () => {
    const profile = Array.from({ length: n }, (_, i): Point2 => [radius * (0.96 + 0.07 * Math.sin(i * 2.1 + seed)), (length * i) / (n - 1)]);
    lathe(b, profile, { segments: sides, crease: 9, shape: (a, y) => 1 + 0.05 * Math.sin(a * 5 + seed + y * 3) });
  }));
  // Cut faces with rings.
  for (const [p, turn] of [[to, 0], [from, Math.PI]] as const) {
    b.at({ x: p[0], y: p[1], z: p[2], ry: ry + turn, rx: turn ? -rx : rx }, () => b.at({ rx: Math.PI / 2 }, () => {
      for (const [q, tone] of [[0.93, 1], [0.7, 0.82], [0.62, 1.02], [0.38, 0.8], [0.3, 1]] as const) {
        b.use('timber', char > 0.5 ? '#6b4a34' : '#d0a372', tone);
        lathe(b, [[radius * q, 0.004 + (1 - q) * 0.005], [0, 0.004 + (1 - q) * 0.005 + 0.0001]], { segments: sides });
      }
    }));
  }
}

function logs(r: Room): void {
  const { b, embers, dice } = r;
  // Ash bed with coals glowing through it.
  b.use('plaster', '#8d8079', 0.7);
  surface(b, 19, 5, (i, j, out) => {
    const a = (i / 18) * Math.PI * 2, t = 1 - j / 4, k = 1 + 0.12 * Math.sin(a * 5 + 1);
    out[0] = Math.cos(a) * 0.5 * t * k;
    out[1] = 0.055 + 0.075 * Math.cos((t * Math.PI) / 2) + 0.01 * Math.sin(a * 7) * t;
    out[2] = 0.45 - Math.sin(a) * 0.25 * t * k;
  }, { wrap: true });
  embers.use('paint');
  for (let i = 0; i < 74; i++) {
    const a = dice.range(0, 6.283), q = Math.sqrt(dice.next()), x = Math.cos(a) * 0.4 * q, z = 0.45 + Math.sin(a) * 0.19 * q, s = dice.range(0.018, 0.042);
    embers.rgb(...light(dice.pick(['#ff6a20', '#ff5216', '#ff7c2a']), dice.range(1.0, 2.2)));
    embers.at({ x, y: 0.1 + 0.05 * (1 - q), z, ry: dice.range(0, 3), rz: dice.spread(0.6) }, () => ball(embers, 0, 0, 0, s, 7, 5, dice.range(0.55, 0.9)));
  }
  // Iron dogs carry the pile.
  b.use('coal', '#2d2724');
  for (const s of [-1, 1]) {
    tube(b, curve([[s * 0.33, 0.06, 0.74], [s * 0.33, 0.14, 0.7], [s * 0.33, 0.16, 0.5], [s * 0.33, 0.14, 0.24]], 3), 0.014, 7);
    b.at({ x: s * 0.33, z: 0.735 }, () => lathe(b, [[0.03, 0.05], [0.015, 0.08], [0.013, 0.26], [0.024, 0.28], [0.032, 0.31], [0.024, 0.34], [0, 0.355]], { segments: 12, crease: 9 }));
  }
  log(b, dice, [-0.5, 0.235, 0.36], [0.48, 0.225, 0.33], 0.078, 1);
  log(b, dice, [-0.46, 0.23, 0.56], [0.52, 0.245, 0.55], 0.072, 0.2);
  log(b, dice, [-0.4, 0.36, 0.42], [0.42, 0.375, 0.5], 0.066, 0.2);
  log(b, dice, [-0.18, 0.34, 0.62], [0.2, 0.52, 0.3], 0.047, 1);
  // Glow in the cracks between the logs.
  for (let i = 0; i < 22; i++) {
    embers.rgb(...light('#ff6a22', dice.range(1.4, 3.2)));
    ball(embers, dice.spread(0.38), dice.range(0.2, 0.32), 0.45 + dice.spread(0.05), dice.range(0.012, 0.028), 6, 4, 0.7);
  }

  const tongue = (x: number, z: number, height: number, radius: number, heat: number, y = 0.12) => {
    const [wx, wy, wz] = b.toWorld(x, y, z);
    r.hearth.push({ position: [wx, wy, wz], height, radius, heat, sway: 0.85 });
  };
  // The air around the fire glows as well.
  r.hearth.push({ position: b.toWorld(0, 0.06, 0.4), height: 1.12, radius: 0.52, heat: 0.12, sway: 0.12, strength: 0.2 });
  for (const [x, z, h, q] of [[-0.36, 0.42, 0.46, 0.115], [-0.2, 0.4, 0.68, 0.145], [0.0, 0.38, 0.86, 0.175], [0.19, 0.42, 0.66, 0.145], [0.36, 0.41, 0.48, 0.115], [-0.1, 0.47, 0.56, 0.12], [0.13, 0.47, 0.52, 0.11]]) tongue(x, z, h, q, 0);
  for (const [x, z, h, q] of [[-0.28, 0.43, 0.38, 0.078], [-0.12, 0.42, 0.56, 0.1], [0.05, 0.4, 0.68, 0.115], [0.22, 0.43, 0.5, 0.09], [0.36, 0.44, 0.3, 0.064], [-0.02, 0.47, 0.46, 0.085]]) tongue(x, z, h, q, 0.55);
  for (const [x, z, h, q] of [[-0.13, 0.44, 0.36, 0.058], [0.04, 0.42, 0.46, 0.068], [0.2, 0.45, 0.32, 0.052], [-0.29, 0.45, 0.22, 0.042]]) tongue(x, z, h, q, 1);
}

function tools(r: Room, [basketX, basketZ]: readonly [number, number]): void {
  const { b, dice } = r;
  // Stand with poker, shovel, brush and tongs.
  b.at({ x: 1.3, z: 0.98 }, () => {
    b.use('coal', '#38302c');
    lathe(b, [[0.12, 0], [0.12, 0.02], [0.05, 0.035], [0.013, 0.06], [0.011, 0.7]], { segments: 18, crease: 0.8 });
    b.use('glass', GOLD);
    lathe(b, [[0.012, 0.7], [0.026, 0.73], [0.02, 0.76], [0.03, 0.79], [0, 0.825]], { segments: 14, crease: 9 });
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.5, x = Math.sin(a) * 0.085, z = Math.cos(a) * 0.085;
      b.use('coal', '#38302c');
      tube(b, [[0, 0.66, 0], [x * 1.1, 0.665, z * 1.1]], 0.006, 5);
      tube(b, [[x, 0.1, z], [x, 0.66, z]], 0.0065, 6);
      if (i === 0) b.at({ x, y: 0.1, z, ry: a }, () => box(b, 0, -0.02, 0, 0.085, 0.12, 0.014, 0.004));
      if (i === 2) {
        b.use('timber', '#b88a4e');
        b.at({ x, y: 0.05, z }, () => lathe(b, [[0.045, 0], [0.04, 0.06], [0.015, 0.1]], { segments: 14, crease: 9, shape: (t) => 1 + 0.1 * Math.cos(t * 11) }));
      }
      b.use('glass', GOLD);
      ball(b, x, 0.69, z, 0.017, 10, 7);
    }
  });
  // Copper kettle keeping warm on the stone.
  b.at({ x: -0.8, y: 0.06, z: 1.03, ry: -0.7 }, () => kettle(b));
  // Basket of split wood.
  b.at({ x: basketX, z: basketZ, ry: 0.15 }, () => {
    for (let k = 0; k < 6; k++) {
      b.use('timber', k % 2 ? '#b88552' : '#99693c', dice.range(0.9, 1.1));
      lathe(b, [[0.2 + k * 0.008, k * 0.055], [0.222 + k * 0.008, k * 0.055 + 0.0275], [0.205 + k * 0.008, k * 0.055 + 0.055]], { segments: 40, crease: 9, shape: (a) => 1 + 0.028 * Math.cos(a * 20 + (k % 2) * Math.PI) });
    }
    b.use('timber', '#7c5330');
    tube(b, curve([[-0.24, 0.3, 0], [-0.2, 0.52, 0], [0, 0.62, 0], [0.2, 0.52, 0], [0.24, 0.3, 0]], 5), 0.016, 7);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, q = i ? 0.115 : 0;
      log(b, dice, [Math.cos(a) * q, 0.08, Math.sin(a) * q], [Math.cos(a) * q * 1.35 + dice.spread(0.03), 0.42 + dice.range(0, 0.08), Math.sin(a) * q * 1.35], 0.046, 0);
    }
  });
}

/** Round copper kettle with a swan-neck spout and a wooden grip. */
export function kettle(b: Builder): void {
  b.use('glass', COPPER);
  lathe(b, [[0, 0], [0.13, 0.004], [0.155, 0.03], [0.165, 0.085], [0.15, 0.14], [0.11, 0.18], [0.075, 0.196], [0.075, 0.206], [0.05, 0.225], [0.015, 0.232]], { segments: 36, crease: 0.9 });
  tube(b, curve([[0.13, 0.07, 0], [0.2, 0.1, 0], [0.225, 0.17, 0], [0.265, 0.215, 0]], 5), (t) => 0.028 - t * 0.014, 12);
  b.use('glass', GOLD);
  ball(b, 0, 0.247, 0, 0.018, 12, 8);
  tube(b, curve([[-0.1, 0.18, 0], [-0.12, 0.27, 0], [-0.07, 0.34, 0]], 4), 0.007, 6);
  tube(b, curve([[0.1, 0.18, 0], [0.12, 0.27, 0], [0.07, 0.34, 0]], 4), 0.007, 6);
  b.use('timber', '#6b4527');
  tube(b, curve([[-0.075, 0.338, 0], [0, 0.358, 0], [0.075, 0.338, 0]], 4), 0.015, 9);
}

// ---------------------------------------------------------------- greenery without snow

/** One bushy piece of fir garland along Z, as `twig` in `fir.ts` but fresh from the wood and dry. */
function indoorTwig(b: Builder, dice: Dice): void {
  const h = TWIG / 2;
  b.use('pine', FIR.deep, 0.7);
  tube(b, [[0, 0, -h * 1.05], [0, 0, h * 1.05]], 0.02, 5);
  for (let i = 0; i < 22; i++) {
    const z = -h + (TWIG * (i + dice.next())) / 22 - 0.02;
    b.at({ z, rz: i * 2.4 + dice.spread(0.3) }, () => b.at({ y: 0.008, rx: -dice.range(0.4, 1.05), rz: dice.spread(0.7), ry: dice.spread(0.25) }, () => {
      b.use('pine', dice.pick([FIR.mid, FIR.light, '#4d8a5c', FIR.mid]), dice.range(1.0, 1.5));
      spray(b, dice.range(0.1, 0.165), 0.028, 7);
    }));
  }
  b.use('pine', '#c2262f', 1.25);
  for (let i = 0; i < 3; i++) {
    const a = 0.5 + i * 0.55;
    ball(b, Math.cos(a) * 0.075, Math.sin(a) * 0.055, 0.02 + dice.spread(0.02) + i * 0.012, 0.014, 6, 4);
  }
}

/** Garland along a path, with a bulb every so often. */
export function greens(r: Room, path: readonly Vec3[], size = 0.8, bulbs = 0.2): void {
  const { b, dice } = r, colors: readonly RoomBulb[] = ['gold', 'amber', 'ruby', 'gold', 'amber', 'gold', 'green', 'gold'];
  if (bulbs) thread(r, path, size * 1.32);
  const pitch = TWIG * 0.72 * size;
  let toTwig = pitch / 2, toBulb = bulbs / 2, n = 0;
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1], q = path[i], d: Vec3 = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d);
    if (l < 1e-5) continue;
    const at = (t: number) => ({ x: p[0] + d[0] * t, y: p[1] + d[1] * t, z: p[2] + d[2] * t });
    for (; toTwig < l; toTwig += pitch) b.at({ ...at(toTwig / l), ry: Math.atan2(d[0], d[2]), rx: -Math.asin(d[1] / l) }, () => r.put('twig', (m) => indoorTwig(m, dice), { rz: dice.spread(1.2), ry: dice.chance(0.5) ? Math.PI : 0, s: size * dice.range(1.18, 1.52) }));
    toTwig -= l;
    if (!bulbs) continue;
    for (; toBulb < l; toBulb += bulbs) {
      const c = at(toBulb / l);
      r.bulb(c.x, c.y + dice.spread(0.02), c.z + 0.075 * size, colors[n++ % colors.length], 0.017);
    }
    toBulb -= l;
  }
}

/** Round wreath in the XY plane with a ribbon at its foot. */
export function dryWreath(r: Room, x: number, y: number, z: number, radius: number, ribbon: string = RUBY): void {
  const { b, dice } = r, count = Math.round((radius * Math.PI * 2) / 0.12);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    b.at({ x: x + Math.cos(a) * radius, y: y + Math.sin(a) * radius, z, rz: a }, () => r.put('twig', (m) => indoorTwig(m, dice), { rx: Math.PI / 2, rz: i * 2.4, s: 0.73 + radius }));
  }
  const ring = Array.from({ length: 33 }, (_, i): Vec3 => {
    const a = i * Math.PI / 16, q = radius + 0.045 * Math.cos(i * 2.4);
    return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + 0.018];
  });
  thread(r, ring, 0.92);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.25;
    r.bulb(x + Math.cos(a) * radius, y + Math.sin(a) * radius, z + 0.08, i % 4 === 1 ? 'ruby' : 'gold', 0.016);
  }
  bow(b, x, y - radius * 0.95, z + 0.09, radius * 0.5, ribbon);
}

// ---------------------------------------------------------------- the mantel

const SOCK: readonly Point2[] = [
  ...curve([[-0.062, 0.0, 0], [-0.064, -0.13, 0], [-0.07, -0.25, 0], [-0.055, -0.325, 0], [0.0, -0.352, 0], [0.09, -0.35, 0], [0.15, -0.325, 0], [0.158, -0.275, 0], [0.118, -0.24, 0], [0.072, -0.2, 0], [0.064, -0.12, 0], [0.064, 0, 0]], 3).map(([x, y]): Point2 => [x, y]),
];

export function stocking(b: Builder, dice: Dice, color: string, trim: string): void {
  b.at({ rz: dice.spread(0.06), ry: dice.spread(0.25) }, () => {
    b.use('knit', color);
    extrude(b, SOCK, 0.085, 0.034);
    // Toe, heel and two bands in the other yarn.
    b.use('knit', trim);
    b.at({ x: 0.118, y: -0.302 }, () => ball(b, 0, 0, 0, 0.0495, 14, 9, 0.95));
    b.at({ x: -0.03, y: -0.3 }, () => ball(b, 0, 0, 0, 0.0455, 12, 8));
    for (const y of [-0.1, -0.142]) b.at({ x: -0.002, y }, () => lathe(b, [[0.063, -0.012], [0.068, -0.004], [0.068, 0.004], [0.063, 0.012]], { segments: 20, crease: 9, oval: 0.8 }));
    b.use('knit', CREAM);
    b.at({ y: 0.0 }, () => lathe(b, [[0.07, -0.05], [0.083, -0.038], [0.085, 0.018], [0.072, 0.03], [0.05, 0.026]], { segments: 22, crease: 9, oval: 0.68, shape: (a) => 1 + 0.025 * Math.cos(a * 11) }));
    tube(b, [[-0.05, 0.02, 0], [-0.052, 0.065, 0], [-0.04, 0.07, 0.0]], 0.006, 5);
  });
}

function mantelpiece(r: Room): void {
  const { b, dice } = r, top = MANTEL + 0.092;
  // The fir hangs from the front edge in three uneven swags.
  const z = 0.95, hooks = [-1.38, -0.5, 0.46, 1.38];
  for (let i = 0; i < 3; i++) greens(r, hang([hooks[i], top - 0.02, z], [hooks[i + 1], top - 0.02, z], i === 1 ? 0.15 : 0.12, 8), 0.72, 0.17);
  for (const x of hooks) bow(b, x, top - 0.01, z + 0.06, 0.1, RUBY);

  const socks = [[-1.18, RUBY, CREAM], [-0.86, FOREST, GOLD], [0.86, CREAM, RUBY], [1.18, RUBY, GOLD]] as const;
  for (const [x, color, trim] of socks) b.at({ x, y: MANTEL - 0.12, z: 0.99, s: 0.98 }, () => stocking(b, dice, color, trim));

  // Candles in groups, one brass stick taller than the rest.
  const stick = (x: number, pz: number, height: number, wax: number) => {
    b.use('glass', GOLD);
    b.at({ x, y: top, z: pz }, () => lathe(b, [[0.055, 0], [0.056, 0.008], [0.03, 0.02], [0.012, 0.035], [0.012, height * 0.45], [0.022, height * 0.5], [0.012, height * 0.56], [0.013, height - 0.02], [0.034, height - 0.008], [0.032, height], [0, height]], { segments: 20, crease: 0.8 }));
    r.candle(x, top + height, pz, wax, 0.0165);
  };
  stick(-1.2, 0.62, 0.24, 0.17);
  stick(-1.04, 0.74, 0.13, 0.14);
  stick(1.22, 0.64, 0.19, 0.18);
  r.candle(-0.86, top, 0.7, 0.13, 0.036);
  r.candle(0.94, top, 0.76, 0.1, 0.04);
  r.candle(1.05, top, 0.6, 0.16, 0.034, '#d8a866');

  // A small gingerbread house in the middle, with light in its windows.
  r.at({ y: top, z: 0.76 }, () => gingerbreadHouse(r));
  // Copper mug and a jar of candy canes.
  b.at({ x: -0.55, y: top, z: 0.8, ry: 0.8 }, () => mug(b, COPPER));
  b.at({ x: 0.58, y: top, z: 0.78 }, () => {
    for (let i = 0; i < 5; i++) cane(b, i * 1.3, 0.024, 0.22 + 0.02 * (i % 3));
    b.use('glass', FOREST);
    lathe(b, [[0.05, 0], [0.06, 0.02], [0.056, 0.1], [0.05, 0.11], [0.045, 0.1], [0.045, 0.03], [0, 0.03]], { segments: 22, crease: 0.9 });
  });
  dryWreath(r, 0, 2.36, 0.7, 0.29);
}

export function mug(b: Builder, color: string): void {
  b.use('glass', color);
  lathe(b, [[0.034, 0], [0.04, 0.006], [0.042, 0.08], [0.038, 0.084], [0.036, 0.076], [0.035, 0.02], [0, 0.018]], { segments: 24, crease: 0.9 });
  tube(b, curve([[0.04, 0.066, 0], [0.066, 0.064, 0], [0.068, 0.03, 0], [0.04, 0.02, 0]], 4), 0.0055, 7);
}

/** Striped candy cane leaning in a jar. */
function cane(b: Builder, turn: number, lean: number, height: number): void {
  const path = curve([[0, 0.03, 0], [0.01, height * 0.6, 0], [0.016, height, 0], [0.034, height + 0.032, 0], [0.06, height + 0.022, 0], [0.066, height - 0.012, 0]], 6);
  b.at({ x: Math.sin(turn) * lean, z: Math.cos(turn) * lean, ry: turn - 1.57, rz: -0.12 }, () => {
    for (let i = 0; i < path.length - 1; i++) {
      b.use('paint', i % 4 < 2 ? '#f3ead8' : PAINT.red);
      tube(b, [path[i], path[i + 1]], 0.0085, 7);
    }
  });
}

/** Gingerbread house about 0.3 m tall with piped icing, set in a drift of sugar. */
export function gingerbreadHouse(r: Room): void {
  const { b, dice } = r, w = 0.24, d = 0.2, h = 0.13, peak = 0.27;
  const crust = '#a2602d', icing = '#f6ecd8';
  b.use('paint', icing);
  surface(b, 23, 4, (i, j, out) => {
    const a = (i / 22) * Math.PI * 2, t = 1 - j / 3;
    out[0] = Math.cos(a) * 0.2 * t * (1 + 0.08 * Math.sin(a * 5));
    out[1] = 0.016 * Math.cos((t * Math.PI) / 2);
    out[2] = -Math.sin(a) * 0.16 * t * (1 + 0.08 * Math.cos(a * 4));
  }, { wrap: true });
  b.use('plaster', crust);
  const gable: Point2[] = [[-w / 2, 0.008], [w / 2, 0.008], [w / 2, h], [0, peak], [-w / 2, h]];
  extrude(b, gable, d, 0.008);
  for (const s of [-1, 1]) {
    const run = Math.hypot(w / 2 + 0.03, peak - h), slope = Math.atan2(peak - h, w / 2);
    b.at({ x: s * (w / 4 + 0.012), y: (h + peak) / 2 + 0.008, rz: -s * slope }, () => {
      b.use('plaster', '#8a4d22');
      box(b, 0, 0, 0, run, 0.018, d + 0.05, 0.006);
      // Sugar shingles.
      for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) {
        b.use('paint', (i + k) % 5 === 0 ? RUBY : (i + k) % 5 === 2 ? '#3f7a58' : icing);
        ball(b, -run / 2 + (run * (i + 0.5)) / 4, 0.012, -d / 2 + (d * (k + 0.5)) / 5, 0.0125, 9, 6, 0.6);
      }
      b.use('paint', icing);
      for (const e of [-1, 1]) tube(b, Array.from({ length: 11 }, (_, i) => [-run / 2 + (run * i) / 10, 0.006 + 0.004 * Math.sin(i * 2.6), e * (d / 2 + 0.025)] as const), 0.008, 7);
    });
  }
  b.use('paint', icing);
  tube(b, Array.from({ length: 12 }, (_, i) => [0.004 * Math.sin(i * 2.2), peak + 0.018, -d / 2 - 0.025 + ((d + 0.05) * i) / 11] as const), 0.012, 8);
  const pane = (x: number, y: number, pw: number, ph: number) => {
    r.shine('#ffc062', 1.35);
    r.lit.at({ x, y, z: d / 2 + 0.002 }, () => box(r.lit, 0, 0, 0, pw, ph, 0.004, 0.001));
    b.use('paint', icing);
    for (const [x0, y0, x1, y1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [0, -1, 0, 1], [-1, 0, 1, 0]]) tube(b, [[x + (x0 * pw) / 2, y + (y0 * ph) / 2, d / 2 + 0.005], [x + (x1 * pw) / 2, y + (y1 * ph) / 2, d / 2 + 0.005]], 0.0035, 5);
  };
  pane(-0.068, 0.085, 0.046, 0.05);
  pane(0.068, 0.085, 0.046, 0.05);
  pane(0, 0.175, 0.036, 0.04);
  b.use('plaster', '#6e3a18');
  b.at({ z: d / 2 }, () => extrude(b, [[-0.024, 0.01], [0.024, 0.01], [0.024, 0.06], [0, 0.084], [-0.024, 0.06]], 0.014, 0.003));
  b.use('plaster', crust);
  box(b, 0.07, peak - 0.012, -0.02, 0.036, 0.09, 0.036, 0.004);
  b.use('paint', icing);
  ball(b, 0.07, peak + 0.036, -0.02, 0.026, 12, 7, 0.6);
  for (const s of [-1, 1]) {
    b.use('paint', dice.chance(0.5) ? '#3f7a58' : RUBY);
    b.at({ x: s * 0.145, z: 0.09 }, () => lathe(b, [[0.034, 0.012], [0.026, 0.04], [0.03, 0.042], [0.018, 0.072], [0.021, 0.074], [0, 0.115]], { segments: 14, crease: 0.9 }));
  }
}

/** Corner posts, a plate under the ceiling and braces, all hewn by hand, on a wall facing +Z. */
export function framing(b: Builder, dice: Dice, posts: readonly number[], height: number, from: number, to: number, braces: readonly (readonly [x: number, side: -1 | 1])[] = []): void {
  b.only(NEAR, () => {
    hewn(b, dice, [from, height - 0.11, 0.05], [to, height - 0.11, 0.05], 0.15, 0.2);
    for (const x of posts) hewn(b, dice, [x, 0, 0.055], [x, height - 0.2, 0.055], 0.17, 0.14, HONEY.beam, [0, 0, 1]);
    for (const [x, s] of braces) hewn(b, dice, [x + s * 0.07, height - 0.85, 0.05], [x + s * 0.68, height - 0.2, 0.05], 0.09, 0.13, HONEY.beam, [0, 1, 0]);
  });
}
