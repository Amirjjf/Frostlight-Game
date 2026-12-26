import type { Vec3 } from '../../contracts';
import { FAR, MID, NEAR, type Builder } from '../kit/builder';
import { arc, ball, beam, box, disc, extrude, hang, lathe, tube, type Point2 } from '../kit/shapes';
import { snowMound, snowPad } from '../kit/snow';
import { MOODS, PAINT, SPARK, sparkOf, WOOD, type BulbColor } from '../palette';
import type { Site } from '../site';
import { firBolster } from './arch';
import { bow } from './greenery';
import { lightString } from './houseLights';
import { pictogram } from './signs';

/** Things made of sugar: candy canes, gates of two canes, and a gingerbread house. */

export const SUGAR = { red: '#c4202e', white: '#f1ece2', green: '#2f8a58', biscuit: '#9c5a2c', dark: '#6b3718' } as const;

export interface CaneStyle {
  /** Radius of the hook. */
  hook?: number;
  /** How far the hook turns, in radians. Zero makes a straight stick. */
  turn?: number;
  color?: string;
  /** Colour of the thin line between the broad stripes. */
  line?: string;
}

/**
 * Candy cane of height `h` and radius `r` that stands on the origin and hooks towards +X. The stripes are strips of the
 * mesh itself that wind around the stick, so their edges stay sharp from any distance.
 */
export function candyCane(b: Builder, h: number, r: number, style: CaneStyle = {}): void {
  const { hook = h * 0.155, turn = 3.5, color = SUGAR.red, line = SUGAR.green } = style;
  const straight = turn ? h - hook - r : h, total = straight + hook * turn, pitch = Math.PI * 2 * r * 1.15;
  const stripes = (fine: boolean, cells: number): [from: number, to: number, cells: number, color: string][] =>
    [0, Math.PI].flatMap((a) => (fine
      ? [[a, a + 1.36, 3, color], [a + 1.36, a + 2.06, 2, SUGAR.white], [a + 2.06, a + 2.4, 1, line], [a + 2.4, a + Math.PI, 2, SUGAR.white]]
      : [[a, a + 1.5, cells, color], [a + 1.5, a + Math.PI, cells, SUGAR.white]]) as [number, number, number, string][]);
  const draw = (perTurn: number, fine: boolean, sides = 2) => {
    const n = Math.max(6, Math.round(((total - r) / pitch) * perTurn));
    // Rings along the stick, and a rounded end.
    const rows = [...Array.from({ length: n + 1 }, (_, i) => ({ s: ((total - r) * i) / n, k: 1, lean: 0 })),
      ...(fine ? [0.45, 0.75, 0.93, 1] : [0.7, 1]).map((t) => ({ s: total - r + r * t, k: Math.sqrt(1 - t * t), lean: t }))];
    for (const [from, to, parts, tint] of stripes(fine, sides)) {
      b.use('paint', tint);
      let last: number[] | null = null;
      for (const { s, k, lean } of rows) {
        const bend = Math.max(0, s - straight) / hook, sin = Math.sin(bend), cos = Math.cos(bend);
        const x = s < straight ? 0 : hook - hook * cos, y = s < straight ? s : straight + hook * sin;
        const ring = Array.from({ length: parts + 1 }, (_, c) => {
          const a = from + ((to - from) * c) / parts + (s / pitch) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), side = Math.sqrt(1 - lean * lean);
          return b.v(x - cos * ca * r * k, y + sin * ca * r * k, sa * r * k, -cos * ca * side + sin * lean, sin * ca * side + cos * lean, sa * side, a * r, s);
        });
        if (last) for (let c = 0; c < parts; c++) b.quad(last[c], last[c + 1], ring[c + 1], ring[c]);
        last = ring;
      }
    }
  };
  b.only(NEAR, () => draw(r > 0.05 ? 13 : 9, true));
  // Thin sticks are a few pixels wide across the street, and need four sides there.
  if (h > 0.3) b.only(MID, () => draw(r > 0.05 ? 7 : 5, false, r > 0.05 ? 2 : 1));
  if (h > 0.9) b.only(FAR, () => draw(r > 0.05 ? 6 : 4, false, 1));
}

/** Two small canes crossed under a bow, facing +Z. Origin where they cross. */
export function crossedCanes(b: Builder, h: number): void {
  for (const side of [-1, 1]) {
    b.at({ x: side * -h * 0.2, y: -h * 0.42, z: side * 0.018, rz: side * -0.44 }, () => b.at(side > 0 ? {} : { ry: Math.PI }, () => candyCane(b, h, h * 0.05)));
  }
  bow(b, 0, -h * 0.03, h * 0.1, h * 0.26);
}

/** Gate over a walk that runs along Z: two large canes that lean their hooks towards each other, with a bow on each and lights between. */
export function caneGate(site: Site, width: number, h: number, colors: readonly BulbColor[], sag = 0.4): void {
  const { b } = site, r = h * 0.037, hook = h * 0.17;
  for (const side of [-1, 1]) {
    b.at({ x: (side * width) / 2, ry: side > 0 ? Math.PI : 0 }, () => {
      candyCane(b, h, r, { hook });
      snowMound(b, 0.5, 0.46, 0.17, width + side);
    });
    for (const face of [0, Math.PI]) b.at({ x: (side * width) / 2, y: h * 0.63, ry: face }, () => bow(b, 0, 0, r * 0.8, h * 0.085));
  }
  const reach = width / 2 - hook, y = h - r * 0.4;
  firBolster(site, hang([-reach, y, 0], [reach, y, 0], sag, 12), 0.15, [SPARK.white, ...colors.map(sparkOf), SPARK.white]);
  site.paperStar({ y: y - sag - 0.5, s: 0.3 });
}

/** Radii of the feet, for colliders. */
export const caneRadius = (h: number) => h * 0.037 + 0.03;

/** Icing with a wavy lower edge along X, facing +Z. */
function icing(b: Builder, x0: number, x1: number, y: number, z: number, drop: number, waves: number): void {
  const n = waves * 6, low: Point2[] = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, deep = 0.55 + 0.45 * Math.abs(Math.sin(t * waves * Math.PI)) * (1 + 0.35 * Math.sin(t * 23));
    return [x0 + (x1 - x0) * t, y - drop * deep] as const;
  });
  b.use('paint', '#f3f0ea');
  b.at({ z }, () => extrude(b, [...low, [x1, y + 0.03], [x0, y + 0.03]], 0.055, 0.018));
}

/** Gingerbread house as tall as a snowman, on a board, with sweets on its roof. Origin on the ground, facing +Z. */
export function gingerbreadHouse(site: Site): void {
  const { b, dice } = site, w = 1.5, d = 1.24, eaves = 0.92, ridge = 1.72, y0 = 0.2;
  // Board on two sledge runners, so that it does not lie in the snow.
  for (const x of [-0.8, 0.8]) { b.use('timber', '#5d3d2a'); box(b, x, 0.05, 0, 0.14, 0.12, 1.7, 0.02); }
  for (let i = 0; i < 6; i++) {
    b.use('planks', WOOD.plank, dice.range(0.86, 1.14));
    box(b, 0, 0.13, -0.8 + i * 0.32, 2.3, 0.07, 0.31, 0.014);
  }
  b.at({ y: 0.155 }, () => snowPad(b, 2.2, 1.82, 0.07, { step: 0.24, seed: 5, rough: 0.6 }));
  b.at({ y: y0 }, () => {
    const gable: Point2[] = [[-w / 2, 0], [w / 2, 0], [w / 2, eaves], [0, ridge - 0.02], [-w / 2, eaves]];
    for (const side of [1, -1]) {
      b.use('cloth', SUGAR.biscuit, 1.06);
      b.at({ z: side * (d / 2 - 0.05) }, () => extrude(b, gable, 0.1, 0.028));
      box(b, side * (w / 2 - 0.05), eaves / 2, 0, 0.1, eaves, d - 0.12, 0.02);
    }
    // Roof: thick biscuit under icing that runs over the eaves.
    const run = w / 2 + 0.17, fall = (ridge - eaves) / (w / 2), slope = Math.atan(fall), length = run / Math.cos(slope), deep = d + 0.3;
    for (const side of [1, -1]) {
      b.at({ y: ridge + 0.03, ry: side > 0 ? Math.PI / 2 : -Math.PI / 2 }, () => b.at({ rx: slope }, () => {
        b.use('cloth', SUGAR.dark, 1.15);
        box(b, 0, 0, length / 2, deep, 0.09, length, 0.026);
        b.use('paint', '#f3f0ea');
        box(b, 0, 0.055, length / 2 - 0.02, deep + 0.01, 0.045, length - 0.03, 0.02);
        b.at({ y: 0.03, z: length - 0.005 }, () => b.at({ rx: -slope }, () => icing(b, -deep / 2, deep / 2, 0.03, 0, 0.15, 7)));
        // Rows of sweets, set like tiles.
        const sweets = [PAINT.red, PAINT.gold, SUGAR.green, '#d9658f', PAINT.blue];
        for (let r = 0; r < 4; r++) {
          const count = r % 2 ? 5 : 6;
          for (let i = 0; i < count; i++) {
            b.use('paint', sweets[(i * 2 + r * 3 + (side > 0 ? 0 : 1)) % 5], 1.1);
            b.at({ x: (i - (count - 1) / 2) * 0.24, y: 0.08, z: 0.2 + r * 0.235 }, () => ball(b, 0, 0, 0, 0.066, 12, 7, 0.62));
          }
        }
      }));
    }
    for (const side of [1, -1]) {
      // Icing piped along the gable, with a peppermint at its top.
      b.use('paint', '#f3f0ea');
      const z = side * (deep / 2 + 0.005);
      tube(b, [[-run, ridge - run * fall + 0.02, z], [0, ridge + 0.05, z], [run, ridge - run * fall + 0.02, z]], 0.036, 8);
      b.at({ y: ridge - 0.02, z: z + side * 0.03, ry: side > 0 ? 0 : Math.PI }, () => peppermint(b, 0.13));
    }
    b.use('paint', PAINT.red);
    for (let i = 0; i < 7; i++) {
      b.use('paint', i % 2 ? SUGAR.green : PAINT.red, 1.1);
      b.at({ y: ridge + 0.09, z: (i - 3) * 0.2 }, () => lathe(b, [[0.075, 0], [0.072, 0.045], [0.05, 0.1], [0.02, 0.125], [0, 0.128]], { segments: 12, crease: 9 }));
    }
    // Chimney with icing over its rim.
    b.use('cloth', SUGAR.biscuit, 0.9);
    box(b, 0.42, 1.5, -0.24, 0.24, 0.62, 0.24, 0.026);
    b.at({ x: 0.42, y: 1.79, z: -0.24 }, () => snowPad(b, 0.28, 0.28, 0.1, { step: 0.09, seed: 2 }));

    // Front: door of chocolate under an icing arch, round windows that glow, canes at the corners.
    const front = d / 2 + 0.005;
    b.use('cloth', SUGAR.dark, 0.9);
    b.at({ z: front }, () => extrude(b, [[-0.17, 0.02], [0.17, 0.02], [0.17, 0.42], ...arc(0, 0.42, 0.17, 0, Math.PI, 8).slice(1, -1), [-0.17, 0.42]], 0.05, 0.014));
    b.use('paint', '#f3f0ea');
    tube(b, [[-0.21, 0.03, front + 0.02], [-0.21, 0.42, front + 0.02], ...arc(0, 0.42, 0.21, Math.PI, 0, 9).map(([x, y]): Vec3 => [x, y, front + 0.02]), [0.21, 0.42, front + 0.02], [0.21, 0.03, front + 0.02]], 0.026, 7);
    b.use('paint', PAINT.gold, 1.1);
    ball(b, 0.1, 0.3, front + 0.04, 0.026, 9, 6);
    for (const [x, y, r] of [[-0.48, 0.52, 0.14], [0.48, 0.52, 0.14], [0, 1.06, 0.17]] as const) {
      b.at({ x, y, z: front }, () => {
        b.use('glow/#ffd58a');
        disc(b, r, 0.012, 20);
        b.use('paint', '#f3f0ea');
        tube(b, arc(0, 0, r, 0, Math.PI * 2, 18).slice(0, 18).map(([px, py]): Vec3 => [px, py, 0.016]), 0.024, 7, true);
        for (const a of [0, Math.PI / 2]) beam(b, [-Math.cos(a) * r, -Math.sin(a) * r, 0.02], [Math.cos(a) * r, Math.sin(a) * r, 0.02], 0.018, 0.018, { bevel: 0.005, up: [0, 0, 1] });
      });
    }
    for (const side of [-1, 1]) {
      b.at({ x: side * (w / 2 + 0.015), z: front + 0.02 }, () => candyCane(b, eaves - 0.06, 0.042, { turn: 0 }));
      // Pillars of the porch hook over the door.
      b.at({ x: side * 0.31, z: front + 0.24, ry: side < 0 ? 0 : Math.PI }, () => candyCane(b, 0.78, 0.032, { hook: 0.13 }));
      for (let i = 0; i < 4; i++) {
        b.use('paint', [PAINT.gold, '#d9658f', SUGAR.green, PAINT.red][i], 1.1);
        ball(b, side * (0.27 + i * 0.14), 0.09, front + 0.03, 0.045, 10, 6, 0.9);
      }
      // Hearts of icing dots on the long sides.
      for (let i = 0; i < 3; i++) b.at({ x: side * (w / 2 + 0.005), y: 0.5, z: (i - 1) * 0.36, ry: (side * Math.PI) / 2 }, () => peppermint(b, 0.1));
    }
    // Two of its people have come out.
    b.at({ x: -0.62, y: 0.3, z: front + 0.24, s: 0.3, ry: 0.35, rx: -0.08 }, () => pictogram(site, 'gingerbread'));
    b.at({ x: 0.68, y: 0.26, z: front + 0.2, s: 0.25, ry: -0.4, rx: -0.08 }, () => pictogram(site, 'gingerbread'));
    lightString(site, [[-run + 0.04, ridge - run * fall - 0.06, deep / 2 + 0.05], [0, ridge - 0.05, deep / 2 + 0.05], [run - 0.04, ridge - run * fall - 0.06, deep / 2 + 0.05]], MOODS[0], { every: 0.17, size: 0.026 });
  });
  // A paper star over the door, and its light on the snow in front.
  site.paperStar({ y: y0 + 0.76, z: d / 2 + 0.05, s: 0.1 });
  site.spill(0, 0.95, 1.35, [0, d / 2 + 0.05], { intensity: 7, range: 5 });
}

/** Round red and white sweet with a swirl, facing +Z. */
export function peppermint(b: Builder, r: number): void {
  b.use('paint', SUGAR.white);
  b.at({ rx: Math.PI / 2 }, () => lathe(b, [[r * 0.8, -0.012], [r, 0.004], [r, 0.022], [r * 0.86, 0.036], [0, 0.04]], { segments: 18, crease: 0.9 }));
  b.only(NEAR | MID, () => {
    b.use('paint', SUGAR.red);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, rim = (t: number, wide: number) => {
        const angle = a + t * 0.75 + wide * 0.44 * t;
        return b.v(Math.cos(angle) * r * 0.92 * t, Math.sin(angle) * r * 0.92 * t, 0.0425 - 0.004 * t, 0, 0, 1, t, wide);
      };
      let low = [rim(0.08, 0), rim(0.08, 1)];
      for (const t of [0.4, 0.7, 1]) {
        const next = [rim(t, 0), rim(t, 1)];
        b.quad(low[0], next[0], next[1], low[1]);
        low = next;
      }
    }
  });
  b.only(NEAR, () => {
    b.use('paint', SUGAR.white);
    b.at({ z: 0.043 }, () => disc(b, r * 0.12, 0, 8));
  });
}
