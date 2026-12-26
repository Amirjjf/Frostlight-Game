import type { Builder } from '../kit/builder';
import { fbm2, noise2, type Dice } from '../kit/math';
import { arc, ball, bar, beam, box, curve, extrude, lathe, surface, tube, wall, type Hole } from '../kit/shapes';
import { lightCurtain } from './fairyLights';
import { HONEY } from './tones';
import { light } from './light';
import type { Room } from './room';

/** Floor, walls, beams, windows and door of a timbered room, and the night behind its panes. */

/** One seam of the plank finish repeats at this distance across the grain. */
const SEAM = 1 / (6 * 0.86);

/** Worn boards along Z between x0..x1 and z0..z1, each slightly dished and with its own tone. */
export function floorboards(b: Builder, dice: Dice, x0: number, x1: number, z0: number, z1: number): void {
  let k = 0;
  for (let x = x0; x < x1 - 0.02; k++) {
    const width = Math.min(dice.range(0.19, 0.28), x1 - x);
    const joint = z0 + (z1 - z0) * (k % 2 ? dice.range(0.2, 0.42) : dice.range(0.55, 0.8));
    for (const [from, to] of [[z0, joint], [joint, z1]]) {
      const inner = Math.max(2, Math.ceil((to - from) / 0.2)), rows = inner + 2, span = to - from, grain = dice.range(0, 9), tone = dice.range(0.72, 1.16), warm = dice.range(0, 1);
      const seam = Math.floor(dice.range(0, 40)), lift = dice.range(-0.002, 0.003), left = x;
      const across = [0, 0.009, width * 0.32, width * 0.68, width - 0.009, width];
      // Two short rows at the ends keep the dark of the joint in the joint.
      const along = (j: number) => (j === 0 ? 0 : j === rows ? span : 0.008 + ((span - 0.016) * (j - 1)) / inner);
      b.use('planks', warm > 0.5 ? HONEY.floor : HONEY.floorRed, tone);
      surface(b, across.length, rows + 1, (i, j, out) => {
        const end = j === 0 || j === rows, edge = i === 0 || i === across.length - 1;
        out[0] = left + across[i];
        out[1] = edge || end ? -0.011 : lift - 0.0025 * Math.sin((across[i] / width) * Math.PI);
        out[2] = to - along(j);
      }, {
        uv: (i, j) => [along(j) + grain, (seam + 0.1 + 0.8 * (across[i] / width)) * SEAM],
        // People walk down the middle of the room, where the boards are polished pale.
        shade: (i, j) => {
          const edge = i === 0 || i === across.length - 1 || j === 0 || j === rows;
          const worn = fbm2((left + across[i]) * 0.9 + 3, (to - along(j)) * 0.9, 31);
          return edge ? 0.3 : 0.82 + 0.36 * worn;
        },
      });
    }
    x += width;
  }
}

/** Panelling of upright boards to `h` above the floor along local X, facing +Z, with a rail on top. */
export function wainscot(b: Builder, dice: Dice, x0: number, x1: number, h: number, skip: readonly (readonly [number, number])[] = []): void {
  for (let x = x0; x < x1 - 0.03;) {
    const w = Math.min(dice.range(0.15, 0.2), x1 - x), cx = x + w / 2;
    x += w;
    if (skip.some(([a, c]) => cx > a && cx < c)) continue;
    b.use('timber', HONEY.panel, dice.range(0.82, 1.12));
    box(b, cx, h / 2, 0.018, w - 0.004, h, 0.03, 0.007, 3, 'flat');
  }
  const rail = (from: number, to: number) => {
    if (to - from < 0.06) return;
    b.use('timber', HONEY.beam);
    beam(b, [from, h + 0.02, 0.035], [to, h + 0.02, 0.035], 0.075, 0.05, { bevel: 0.014, seg: Math.ceil((to - from) / 0.4) });
    beam(b, [from, 0.055, 0.032], [to, 0.055, 0.032], 0.04, 0.12, { bevel: 0.012, seg: Math.ceil((to - from) / 0.4) });
  };
  let from = x0;
  for (const [a, c] of [...skip].sort((p, q) => p[0] - q[0])) {
    rail(from, a);
    from = c;
  }
  rail(from, x1);
}

/** Lime plaster with the unevenness of a hand-trowelled wall, darker towards the ceiling. */
export function plasterWall(b: Builder, x0: number, x1: number, y0: number, y1: number, holes: readonly Hole[], seed: number): void {
  b.use('plaster', HONEY.plaster);
  wall(b, x0, x1, y0, y1, {
    holes, cell: 0.16,
    bump: (x, y) => 0.016 * (fbm2(x * 1.3 + seed, y * 1.3, 32) - 0.5),
    shade: (x, y) => (0.9 + 0.2 * fbm2(x * 0.8 + seed * 3, y * 0.8 + 5, 33)) * (1 - 0.2 * Math.max(0, (y - 2.4) / 1.2) ** 1.4),
  });
}

/** Hand-hewn timber: edges waver, tone varies from beam to beam. */
export function hewn(b: Builder, dice: Dice, from: readonly [number, number, number], to: readonly [number, number, number], w: number, h: number, color: string = HONEY.beam, up?: readonly [number, number, number]): void {
  b.use('timber', color, dice.range(0.85, 1.12));
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  beam(b, from, to, w, h, { bevel: 0.028, seg: Math.max(3, Math.ceil(length / 0.3)), bend: dice.spread(0.02), up, grain: dice.range(0, 20) });
}

export interface RoomWindow {
  /** Middle of the opening along the wall, its sill, and its size. */
  x: number;
  y: number;
  w: number;
  h: number;
}

const DEPTH = 0.32;

/** Deep window in a wall facing +Z: splayed plaster, honey frame, small frosted panes, a broad sill with things on it. */
export function casement(r: Room, { x, y, w, h }: RoomWindow): void {
  const { b, panes, dice } = r;
  r.at({ x, y }, () => {
    lightCurtain(r, w, h);
    const a = w / 2, splay = 0.07;
    b.use('plaster', HONEY.plaster, 0.96);
    const side = (p: readonly [number, number], q: readonly [number, number], n: readonly [number, number, number]) => {
      const steps = 5;
      const rows = Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps, px = p[0] + (q[0] - p[0]) * t, py = p[1] + (q[1] - p[1]) * t;
        const inner = 1 - splay / a;
        return [b.v(px, py, 0.002, ...n, t, 0), b.v(px * inner, (py * (h - splay)) / h, -DEPTH, ...n, t, DEPTH, 0.86)];
      });
      for (let i = 0; i < steps; i++) b.quad(rows[i][0], rows[i][1], rows[i + 1][1], rows[i + 1][0]);
    };
    side([-a, 0], [-a, h], [1, 0, 0.2]);
    side([-a, h], [a, h], [0, -1, 0.2]);
    side([a, h], [a, 0], [-1, 0, 0.2]);
    // Sill: one thick board, rounded at the front.
    b.use('timber', HONEY.beam, 1.08);
    beam(b, [-a - 0.09, -0.012, -0.08], [a + 0.09, -0.012, -0.08], 0.48, 0.055, { bevel: 0.018, seg: 6 });

    const pw = a - splay, y0 = 0.012, y1 = h - splay, plane = -DEPTH + 0.02;
    // Casement frame with a post in the middle and small panes.
    b.use('timber', HONEY.frame);
    const f = 0.06, front = plane + 0.06;
    for (const s of [-1, 1]) bar(b, s * (pw - f / 2), y0, s * (pw - f / 2), y1, f, plane - 0.03, front);
    bar(b, -pw, y0 + f / 2, pw, y0 + f / 2, f, plane - 0.03, front + 0.004);
    bar(b, -pw, y1 - f / 2, pw, y1 - f / 2, f, plane - 0.03, front + 0.004);
    bar(b, 0, y0, 0, y1, 0.07, plane - 0.03, front + 0.008);
    const columns = 2, rows = 3, half = pw - f - 0.035;
    for (const s of [-1, 1]) {
      const x0 = s > 0 ? 0.035 : -pw + f, y2 = y0 + f, tall = y1 - y0 - 2 * f;
      for (let i = 1; i < columns; i++) bar(b, x0 + (half * i) / columns, y2, x0 + (half * i) / columns, y2 + tall, 0.022, plane - 0.012, plane + 0.026);
      for (let j = 1; j < rows; j++) bar(b, x0, y2 + (tall * j) / rows, x0 + half, y2 + (tall * j) / rows, 0.022, plane - 0.012, plane + 0.026);
      panes.use('glass');
      for (let i = 0; i < columns; i++) {
        for (let j = 0; j < rows; j++) {
          const l = x0 + (half * i) / columns, t = y2 + (tall * j) / rows, dx = half / columns, dy = tall / rows;
          // Frost grows from the two ends of the sill across the whole
          // casement, so the coordinates continue through the glazing bars.
          const u = (l / pw + 1) / 2, v = t / h, du = dx / (2 * pw), dv = dy / h;
          panes.quad(panes.v(l, t, plane, 0, 0, 1, u, v), panes.v(l + dx, t, plane, 0, 0, 1, u + du, v),
            panes.v(l + dx, t + dy, plane, 0, 0, 1, u + du, v + dv), panes.v(l, t + dy, plane, 0, 0, 1, u, v + dv));
        }
      }
      // Brass latch.
      b.use('glass', '#d9a441');
      box(b, s * 0.055, h * 0.42, front + 0.016, 0.018, 0.09, 0.02, 0.006);
    }
    // Short curtains on a brass rod, gathered to the sides.
    b.use('glass', '#c9923a');
    tube(b, [[-a - 0.16, h + 0.1, 0.075], [a + 0.16, h + 0.1, 0.075]], 0.012, 8);
    for (const s of [-1, 1]) {
      ball(b, s * (a + 0.17), h + 0.1, 0.075, 0.024, 10, 7);
      curtain(b, dice, s * (a + 0.02), h + 0.09, 0.085, 0.27, h + 0.02);
    }
  });
}

/** Gathered cloth hanging from y, tied back a third of the way up. */
function curtain(b: Builder, dice: Dice, x: number, y: number, z: number, w: number, drop: number): void {
  const [r0, g0, b0] = light('#a8343a', 1), [r1, g1, b1] = light('#eeddb6', 1), start = dice.range(0, 6), side = Math.sign(x);
  b.use('cloth');
  const columns = 26, rows = 15;
  for (const face of [1, -1]) {
    surface(b, columns, rows, (i, j, out) => {
      const u = (face > 0 ? i : columns - 1 - i) / (columns - 1), t = 1 - j / (rows - 1);
      const tie = 1 - 0.52 * Math.exp(-(((t - 0.64) / 0.2) ** 2));
      const fold = Math.sin(u * 26 + start + t * 1.2) * 0.017 * (0.7 + 0.5 * t);
      out[0] = x + side * 0.05 + (u - 0.5) * w * tie + side * (1 - tie) * w * 0.42;
      out[1] = y - drop * t + 0.012 * Math.sin(u * 13 + start) * t;
      out[2] = z + fold + (face > 0 ? 0.002 : -0.002);
    }, {
      shade: (i, j) => {
        const t = 1 - j / (rows - 1), u = i / (columns - 1), cream = t > 0.86 && t < 0.97 ? 1 : 0;
        b.rgb(cream ? r1 : r0, cream ? g1 : g0, cream ? b1 : b0);
        return 0.72 + 0.34 * Math.sin(u * 26 + start + t * 1.2);
      },
    });
  }
}

const NIGHT = {
  zenith: light('#0c1230', 0.84), rim: light('#484d80', 0.91), snow: light('#869ac2', 0.53),
  wall: light('#20223e', 0.72), roof: light('#52638a', 0.69), tree: light('#141e36', 0.74),
} as const;

/** What stands in the dark behind a window at the origin of a wall facing +Z: sky, snowy roofs, firs, a few lit panes. */
export function nightView(r: Room, x: number, y: number, seed: number): void {
  const { lit, dice } = r;
  const mix = (a: readonly number[], c: readonly number[], t: number) => lit.rgb(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t);
  r.at({ x, y, z: -DEPTH - 0.02 }, () => {
    lit.use('paint');
    // Half a dome around the opening, seen from inside.
    const columns = 21, rows = 13, reach = 7;
    surface(lit, columns, rows, (i, j, out) => {
      const a = (i / (columns - 1)) * Math.PI, e = -0.5 + (j / (rows - 1)) * 2.0;
      out[0] = -Math.cos(a) * Math.cos(e) * reach;
      out[1] = Math.sin(e) * reach;
      out[2] = -Math.sin(a) * Math.max(0, Math.cos(e)) * reach;
    }, {
      shade: (_, j) => {
        const e = -0.5 + (j / (rows - 1)) * 2.0;
        mix(NIGHT.rim, NIGHT.zenith, Math.min(1, Math.max(0, (e + 0.05) / 0.75) ** 0.7));
        return 1;
      },
    });
    const flat = (points: readonly (readonly [number, number])[], z: number) => {
      const ids = points.map(([px, py]) => lit.v(px, py, z, 0, 0, 1, 0, 0));
      for (let i = 1; i < ids.length - 1; i++) lit.tri(ids[0], ids[i], ids[i + 1]);
    };
    // Rolling snow below, then two rows of houses.
    for (const [z, base, tone] of [[-6.2, -0.55, 0.62], [-2.6, -1.0, 1.0]] as const) {
      const n = 18;
      for (let i = 0; i < n; i++) {
        const x0 = -6 + (12 * i) / n, x1 = -6 + (12 * (i + 1)) / n, top = (px: number) => base + 0.28 * noise2(px * 0.7 + seed, z, 34);
        lit.rgb(NIGHT.snow[0] * tone * 0.7, NIGHT.snow[1] * tone * 0.7, NIGHT.snow[2] * tone * 0.7);
        const p = lit.v(x0, base - 3, z, 0, 0, 1, 0, 0), q = lit.v(x1, base - 3, z, 0, 0, 1, 0, 0);
        lit.rgb(NIGHT.snow[0] * tone, NIGHT.snow[1] * tone, NIGHT.snow[2] * tone);
        lit.quad(p, q, lit.v(x1, top(x1), z, 0, 0, 1, 0, 0), lit.v(x0, top(x0), z, 0, 0, 1, 0, 0));
      }
    }
    for (let i = 0; i < 9; i++) {
      const far = i % 2 === 0, z = far ? -5.6 : -4.3, w = dice.range(1.05, 1.52);
      const px = -4.4 + i * 1.08 + dice.spread(0.14), h = dice.range(0.74, 1.09) + (far ? 0.31 : 0);
      const peak = h + dice.range(0.39, 0.81), left = px - w / 2, right = px + w / 2;
      const ridge = px + Math.sin(i * 3.8 + seed) * 0.21, end = i % 3 === 0;
      mix(NIGHT.wall, NIGHT.rim, far ? 0.37 : 0.04);
      flat([[left, -1], [right, -1], [right, h], [left, h]], z);
      if (end) flat([[left, h], [right, h], [ridge, peak]], z);
      // A broken ridge and two differently lit pitches. The narrow, paler
      // lip of snow follows the gable on end houses and the eaves on others.
      const lip = (a: number, b: number, c: number, d: number, depth: number) =>
        flat([[a, b], [c, d], [c, d + depth], [a, b + depth * 0.72]], z + 0.02);
      mix(NIGHT.roof, NIGHT.rim, far ? 0.67 : 0.24);
      if (end) {
        lip(ridge, peak, right + 0.07, h - 0.06, 0.085);
        mix(NIGHT.roof, NIGHT.snow, 0.65);
        lip(left - 0.09, h - 0.08, ridge, peak, 0.12);
      } else {
        flat([[left - 0.07, h], [right + 0.06, h], [ridge + 0.39, peak - 0.04], [ridge - 0.36, peak]], z + 0.01);
        mix(NIGHT.roof, NIGHT.snow, far ? 0.22 : 0.62);
        lip(left - 0.07, h - 0.02, right + 0.06, h - 0.045, 0.066);
        lip(ridge - 0.36, peak, ridge + 0.39, peak - 0.04, 0.045);
      }
      if (i % 3 === 2 || i === 3) {
        const chimney = ridge - 0.31, top = peak + 0.14;
        mix(NIGHT.wall, NIGHT.rim, far ? 0.35 : 0);
        flat([[chimney, h + 0.15], [chimney + 0.14, h + 0.15], [chimney + 0.15, top], [chimney, top]], z + 0.03);
        lit.rgb(...NIGHT.snow);
        flat([[chimney - 0.02, top], [chimney + 0.17, top], [chimney + 0.15, top + 0.05], [chimney, top + 0.055]], z + 0.04);
      }
      for (let k = 0; k < 3; k++) {
        if (!dice.chance(0.86)) continue;
        const warmth = dice.range(0.46, 1.0);
        const wx = px + (k - 1) * w * 0.26, wy = end && k === 1 ? h + 0.15 : h - 0.17;
        const warm = far ? k === 2 : k === 1 || (end && k === 0);
        lit.rgb(...(warm ? light('#ffb15e', warmth) : NIGHT.wall));
        for (const a of [-0.064, 0.009]) {
          flat([[wx + a, wy - 0.075], [wx + a + 0.055, wy - 0.075], [wx + a + 0.055, wy + 0.075], [wx + a, wy + 0.075]], z + 0.05);
        }
      }
      // From the doorway the eye looks down through the middle casement
      // onto the floor below the eaves.
      if (far) {
        lit.rgb(...light('#ffc176', 0.58));
        const sill = h - 0.88;
        for (const a of [-0.08, 0.015]) {
          flat([[px + a, sill], [px + a + 0.065, sill], [px + a + 0.065, sill + 0.17], [px + a, sill + 0.17]], z + 0.05);
        }
      }
    }
    // A dark fir close by gives the distance a scale.
    lit.rgb(...NIGHT.tree);
    const fx = seed % 2 ? 1.25 : -1.15;
    for (let k = 0; k < 6; k++) {
      const t = k / 6, half = 0.62 * (1 - t) + 0.05, by = -1.2 + t * 2.3;
      flat([[fx - half, by], [fx, by + 0.1], [fx + half, by], [fx, by + 0.62]], -2.2 + k * 0.004);
      lit.rgb(NIGHT.snow[0] * 0.8, NIGHT.snow[1] * 0.8, NIGHT.snow[2] * 0.8);
      flat([[fx - half * 0.8, by + 0.1], [fx - half * 0.1, by + 0.42], [fx - half * 0.25, by + 0.2]], -2.19 + k * 0.004);
      lit.rgb(...NIGHT.tree);
    }
    for (let i = 0; i < 46; i++) {
      const a = dice.range(0.15, Math.PI - 0.15), e = dice.range(0.24, 1.2), s = dice.range(0.008, 0.02);
      lit.rgb(...light('#c9d6ff', dice.range(0.25, 0.75)));
      ball(lit, -Math.cos(a) * Math.cos(e) * 6.8, Math.sin(e) * 6.8, -Math.sin(a) * Math.cos(e) * 6.8, s, 4, 3);
    }
    // Moonlit snow heaped on the outer sill.
    lit.use('paint');
    surface(lit, 17, 5, (i, j, out) => {
      const px = -0.75 + (1.5 * i) / 16, t = 1 - j / 4;
      out[0] = px;
      out[1] = 0.02 + (0.09 + 0.05 * noise2(px * 3 + seed, 1, 35)) * Math.sin(t * Math.PI * 0.5);
      out[2] = 0.0 - 0.16 * (1 - t);
    }, { shade: (_, j) => { mix(NIGHT.wall, NIGHT.snow, 0.35 + 0.18 * j); return 1; } });
  });
}

/** Round-headed plank door on iron straps, seen from inside, in a wall facing +Z. */
export function roomDoor(r: Room, w: number, h: number): void {
  const { b, dice } = r;
  const planks = 6, pw = w / planks, rise = 0.32;
  const top = (x: number) => h - rise + rise * Math.sqrt(Math.max(0, 1 - (x / (w / 2)) ** 2));
  b.use('timber', HONEY.beam, 0.25);
  box(b, 0, h / 2, -0.02, w, h, 0.05);
  for (let i = 0; i < planks; i++) {
    const cx = -w / 2 + pw * (i + 0.5), tall = top(cx);
    b.use('timber', '#2f6046', dice.range(0.85, 1.15));
    box(b, cx, tall / 2, 0.02, pw - 0.006, tall, 0.05, 0.01, 5);
  }
  b.use('metal', '#4a4640');
  for (const y of [0.42, 1.42]) {
    beam(b, [-w / 2, y, 0.055], [w * 0.3, y, 0.055], 0.016, 0.06, { bevel: 0.006, taper: 0.5 });
    for (let i = 0; i < 4; i++) ball(b, -w * 0.42 + i * w * 0.2, y, 0.066, 0.014, 8, 5);
  }
  b.use('glass', '#d9a441');
  ball(b, w * 0.36, 0.98, 0.1, 0.035, 14, 9);
  b.at({ x: w * 0.36, y: 0.98, z: 0.045, rx: Math.PI / 2 }, () => lathe(b, [[0.05, 0], [0.046, 0.01], [0.014, 0.014], [0.014, 0.04]], { segments: 16 }));
  // Frame of two posts and a curved head.
  for (const s of [-1, 1]) hewn(b, dice, [s * (w / 2 + 0.08), 0, 0.03], [s * (w / 2 + 0.08), h - rise + 0.06, 0.03], 0.16, 0.12, HONEY.beam, [0, 0, 1]);
  b.use('timber', HONEY.beam);
  b.at({ z: 0.03 }, () => extrude(b, [...arc(0, h - rise, w / 2 + 0.16, 0, Math.PI, 20, rise + 0.16), ...arc(0, h - rise, w / 2, Math.PI, 0, 20, rise)], 0.13, 0.016));
}

/** Brass pendant with a glass globe on a chain. The origin is where it hangs from. */
export function pendant(r: Room, drop: number, size = 1): void {
  const { b } = r;
  b.use('metal', '#6d5836');
  tube(b, curve([[0, 0, 0], [0.004, -drop * 0.5, 0.003], [0, -drop, 0]], 3), 0.008, 6);
  b.use('glass', '#c9923a');
  lathe(b, [[0.06, -0.012], [0.05, -0.04], [0.012, -0.055]].reverse() as [number, number][], { segments: 16 });
  r.at({ y: -drop, s: size }, () => {
    b.use('glass', '#c9923a');
    // Fluted bell, seen from below as well.
    const flute = (a: number, y: number) => 1 + 0.035 * Math.cos(a * 12) * Math.max(0, -y * 6);
    lathe(b, [[0.225, -0.168], [0.222, -0.156], [0.19, -0.115], [0.135, -0.07], [0.075, -0.035], [0.045, -0.02], [0.04, 0.02], [0.02, 0.03], [0, 0.032]], { segments: 48, crease: 9, shape: flute });
    r.lit.use('paint');
    const [lr, lg, lb] = light('#ffab45', 1.35);
    const rows = [[0.03, -0.03], [0.07, -0.045], [0.13, -0.08], [0.185, -0.125], [0.218, -0.165]] as const, n = 48;
    surface(r.lit, n + 1, rows.length, (i, j, out) => {
      const a = (i / n) * Math.PI * 2, [q, y] = rows[j], k = flute(a, y);
      out[0] = Math.sin(a) * q * k;
      out[1] = y;
      out[2] = Math.cos(a) * q * k;
    }, { wrap: true, shade: (_, j) => { const f = 1 - j * 0.16; r.lit.rgb(lr * f, lg * f, lb * f); return 1; } });
    r.shine('#ffcf86', 2.6);
    ball(r.lit, 0, -0.118, 0, 0.062, 18, 12, 1.12);
  });
}
