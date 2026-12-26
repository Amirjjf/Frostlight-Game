import { linearRgb, type Builder } from '../kit/builder';
import { smoothstep, type Dice } from '../kit/math';
import { ball, beam, box, curve, extrude, hang, lathe, surface, tube, type Point2 } from '../kit/shapes';
import { FIR } from '../palette';
import { bough, type BoughStyle } from '../parts/fir';
import { bow } from '../parts/greenery';
import { treeLights } from './fairyLights';
import { knob, panel } from './bakehouse';
import type { Room, RoomBulb } from './room';
import { CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';
import { bauble, BAUBLE_KINDS, fill, foldedStar, paperRoll, paperStar, reel, type Theme } from './wares';

/** Furniture of the Christmas shop: ruby lacquer, gold lines and honey wood. Along X, facing +Z, origin on the floor. */

export const LACQUER = '#96232d';
const LINING = '#8a4f2a';

export const CABINET = { height: 0.8, depth: 0.4, shelf: 0.31, top: 2.8 } as const;
const LEVELS = [0.847, 1.24, 1.64, 2.04, 2.43] as const;

/** Wall of shelves up to the railway. `themes[bay][level]` says what stands where, from the counter board upwards. */
export function cabinet(r: Room, w: number, themes: readonly (readonly (Theme | null)[])[]): void {
  const { b, dice } = r, { height: h, depth: d, shelf: deep, top } = CABINET, bays = themes.length, pitch = w / bays, long = Math.ceil(w / 0.35);
  b.use('paint', LACQUER);
  box(b, 0, h / 2, d / 2, w, h, d, 0.014, long);
  b.use('timber', HONEY.beam, 0.85);
  box(b, 0, 0.05, d / 2 + 0.012, w, 0.1, d, 0.014, long);
  b.use('timber', HONEY.top);
  box(b, 0, h + 0.022, d / 2 + 0.014, w + 0.02, 0.05, d + 0.04, 0.016, long);
  b.use('paint', LINING);
  box(b, 0, (h + top) / 2, 0.02, w - 0.04, top - h, 0.03, 0.004, long);
  for (let i = 0; i <= bays; i++) {
    const x = -w / 2 + pitch * i + (i === 0 ? 0.022 : i === bays ? -0.022 : 0);
    b.use('paint', LACQUER, 1.08);
    beam(b, [x, h + 0.04, deep / 2], [x, top, deep / 2], 0.044, deep, { bevel: 0.01, seg: 6, up: [0, 0, 1] });
    b.use('glass', GOLD);
    tube(b, [[x, h + 0.06, deep + 0.004], [x, top, deep + 0.004]], 0.0065, 5);
  }
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + pitch * (i + 0.5), wide = pitch - 0.05;
    // Two drawers for small things over a panelled door.
    for (const s of [-1, 1]) {
      panel(b, x + (s * wide) / 4, h * 0.82, wide / 2 - 0.02, h * 0.24, d + 0.006, LACQUER);
      knob(b, x + (s * wide) / 4, h * 0.82, d + 0.026, 0.015);
    }
    panel(b, x, h * 0.39, wide - 0.02, h * 0.5, d + 0.006, LACQUER);
    b.use('glass', GOLD);
    b.at({ x, y: h * 0.39, z: d + 0.028 }, () => foldedStar(b, 0.052, 8, 0.46, 0.16));
    for (const [level, y] of LEVELS.entries()) {
      if (level) {
        b.use('timber', HONEY.top, dice.range(0.92, 1.08));
        box(b, x, y - 0.016, deep / 2, pitch - 0.045, 0.032, deep - 0.006, 0.007, 3);
        b.use('glass', GOLD);
        tube(b, [[x - wide / 2, y - 0.016, deep], [x + wide / 2, y - 0.016, deep]], 0.0065, 5);
      }
      const theme = themes[i]![level];
      if (theme) fill(r, theme, x - wide / 2 + 0.015, x + wide / 2 - 0.015, y, level ? deep : d);
    }
  }
}

/** Counter with the brass till, the wrapping place and a front of gold stars. */
export const COUNTER_TOP = 0.82;

export function shopCounter(r: Room, w: number, d: number): void {
  const { b, dice } = r, h = COUNTER_TOP - 0.06, front = d / 2 - 0.05, long = 12;
  b.use('paint', LACQUER);
  box(b, 0, h / 2 + 0.04, 0, w - 0.08, h - 0.08, d - 0.1, 0.012, long);
  b.use('timber', HONEY.beam, 0.85);
  box(b, 0, 0.05, 0.01, w - 0.02, 0.1, d - 0.05, 0.014, long);
  const bays = 4, pitch = (w - 0.1) / bays;
  for (let i = 0; i <= bays; i++) {
    b.use('glass', GOLD);
    // Slim turned columns between the panels.
    b.at({ x: -w / 2 + 0.05 + i * pitch, z: front + 0.012 }, () => lathe(b, [[0.034, 0.1], [0.036, 0.13], [0.022, 0.16], [0.028, 0.3], [0.024, 0.52], [0.02, 0.6], [0.034, 0.63], [0.036, h]], { segments: 14, crease: 9 }));
  }
  for (let i = 0; i < bays; i++) {
    const x = -w / 2 + 0.05 + (i + 0.5) * pitch;
    panel(b, x, h / 2 + 0.05, pitch - 0.1, h - 0.18, front + 0.006, i % 2 ? FOREST : LACQUER);
    b.use('glass', GOLD);
    b.at({ x, y: h / 2 + 0.05, z: front + 0.032 }, () => foldedStar(b, 0.115, 8, 0.46, 0.14));
  }
  for (const s of [-1, 1]) b.at({ x: s * (w / 2 - 0.045), ry: (s * Math.PI) / 2 }, () => panel(b, 0, h / 2 + 0.05, d - 0.14, h - 0.18, 0.012, FOREST));
  for (let i = 0; i < 3; i++) {
    b.use('timber', HONEY.top, dice.range(0.95, 1.12));
    box(b, 0, h + 0.03, -d / 2 + (d * (i + 0.5)) / 3, w + 0.08, 0.06, d / 3 + (i === 1 ? -0.003 : 0.03), 0.016, long);
  }
  // Fir along the front edge would hide the wares, so ribbons hang there instead.
  for (let i = 0; i < bays; i++) {
    const x0 = -w / 2 + 0.05 + i * pitch, path = hang([x0, h - 0.02, front + 0.05], [x0 + pitch, h - 0.02, front + 0.05], 0.085, 14);
    b.use('cloth', RUBY, 1.25);
    // A flat band, turned a little out of the plane where it hangs lowest.
    surface(b, path.length, 2, (k, j, out) => { const p = path[k]!; out[0] = p[0]; out[1] = p[1] + (j - 0.5) * 0.042; out[2] = p[2] + (j ? 0 : 0.012) + 0.006 * Math.sin(k * 0.9); });
  }
  for (let i = 0; i <= bays; i++) bow(b, -w / 2 + 0.05 + i * pitch, h - 0.03, front + 0.062, 0.075, GOLD);
  const top = COUNTER_TOP;
  b.at({ x: -0.78, y: top, z: -0.02, ry: Math.PI - 0.32 }, () => till(b));
  b.at({ x: 0.02, y: top, z: -0.02 }, () => wrapping(b, dice));
  // Bell for the hand of a customer.
  b.use('glass', GOLD);
  b.at({ x: -0.42, y: top, z: 0.19 }, () => lathe(b, [[0.05, 0], [0.05, 0.008], [0.046, 0.02], [0.03, 0.045], [0.008, 0.055], [0.008, 0.064], [0, 0.068]], { segments: 22, crease: 9 }));
}

/** Old brass till, 0.36 m wide, its keys towards +Z. */
function till(b: Builder): void {
  const w = 0.36, side: readonly Point2[] = [[-0.16, 0], [0.18, 0], [0.18, 0.1], [0.15, 0.115], [0.04, 0.24], [0.02, 0.33], [-0.14, 0.33], [-0.16, 0.26]];
  b.use('glass', '#c78f35');
  b.at({ ry: -Math.PI / 2 }, () => extrude(b, side.map(([z, y]): Point2 => [z, y]), w, 0.012));
  b.use('timber', '#6e3f24');
  box(b, 0, 0.015, 0.01, w + 0.05, 0.035, 0.38, 0.01, 3);
  b.use('glass', '#8a5b20');
  box(b, 0, 0.07, 0.183, w - 0.05, 0.066, 0.012, 0.005);
  b.use('glass', GOLD);
  ball(b, 0, 0.07, 0.196, 0.014, 10, 6);
  // Round keys on stalks in four rows.
  for (let j = 0; j < 4; j++) for (let i = 0; i < 6; i++) {
    const t = (j + 0.6) / 4.4, y = 0.115 + t * 0.125, z = 0.15 - t * 0.11;
    b.at({ x: -0.125 + i * 0.05, y, z, rx: 0.86 }, () => {
      b.use('glass', GOLD);
      lathe(b, [[0.004, 0], [0.004, 0.02], [0.0155, 0.022], [0.0155, 0.027]], { segments: 10 });
      b.use('paint', (i + j) % 5 === 0 ? '#c0232e' : '#f6efdf');
      lathe(b, [[0.0125, 0.0275], [0, 0.0285]], { segments: 10 });
    });
  }
  // Crest with the price in its window, seen from both sides.
  b.use('glass', '#c78f35');
  b.at({ y: 0.33, z: -0.06 }, () => extrude(b, [[-0.165, 0], [0.165, 0], [0.165, 0.09], [0.12, 0.115], [0.07, 0.12], [0, 0.155], [-0.07, 0.12], [-0.12, 0.115], [-0.165, 0.09]], 0.09, 0.012));
  for (const s of [-1, 1]) b.at({ y: 0.375, z: -0.06 + s * 0.046, ry: s < 0 ? Math.PI : 0 }, () => {
    b.use('paint', '#241a14');
    box(b, 0, 0, 0, 0.25, 0.055, 0.008, 0.003);
    b.use('paint', '#f6efdf');
    for (const x of [-0.07, 0, 0.07]) box(b, x, 0, 0.005, 0.05, 0.043, 0.006, 0.002);
    b.use('paint', '#a8242e');
    for (const x of [-0.07, 0, 0.07]) b.at({ x, z: 0.009 }, () => tube(b, Array.from({ length: 10 }, (_, i) => [Math.sin((i / 10) * 6.283) * 0.009, Math.cos((i / 10) * 6.283) * 0.014, 0] as const), 0.0022, 4, true));
  });
  // The back that customers see is chased with scrolls round a star.
  b.at({ y: 0.17, z: -0.165, ry: Math.PI }, () => {
    b.use('glass', '#f0c766');
    foldedStar(b, 0.05, 8, 0.45, 0.2);
    for (const s of [-1, 1]) for (const v of [-1, 1]) tube(b, Array.from({ length: 16 }, (_, i) => { const a = i * 0.48, q = 0.045 * (1 - i / 19); return [s * (0.105 + Math.cos(a) * q * 0.9), v * (0.055 + Math.sin(a) * q * 0.75), 0.004] as const; }), 0.005, 5);
  });
  // Crank.
  b.use('glass', GOLD);
  tube(b, curve([[w / 2, 0.2, -0.04], [w / 2 + 0.04, 0.2, -0.04], [w / 2 + 0.045, 0.23, -0.02], [w / 2 + 0.045, 0.31, 0.04]], 4), 0.009, 7);
  b.use('timber', '#6e3f24');
  ball(b, w / 2 + 0.045, 0.325, 0.05, 0.022, 12, 8);
}

/** Paper from the roll drawn over the counter, a present half wrapped, scissors and twine. */
function wrapping(b: Builder, dice: Dice): void {
  const [r0, g0, b0] = linearRgb('#1f6a4a'), [r1, g1, b1] = linearRgb('#e8bb58');
  // Sheet over the top, down the front with a curl at its end.
  const profile = curve([[0, 0.05, -0.2], [0, 0.006, -0.13], [0, 0.004, 0.05], [0, 0.004, 0.24], [0, -0.004, 0.312], [0, -0.07, 0.337], [0, -0.16, 0.336], [0, -0.2, 0.352], [0, -0.196, 0.378]], 5), columns = 45;
  b.use('paint');
  for (const face of [1, -1]) surface(b, columns, profile.length, (i, j, out) => {
    const p = profile[profile.length - 1 - j]!;
    out[0] = (face > 0 ? 1 : -1) * (-0.22 + (0.44 * i) / (columns - 1));
    out[1] = p[1] + (face > 0 ? 0.0015 : 0);
    out[2] = p[2];
  }, { shade: (i) => { const on = i % 11 === 4 || i % 11 === 5 || i % 11 === 6; b.rgb(...(face < 0 ? linearRgb('#efe4cd') : on ? [r1, g1, b1] as const : [r0, g0, b0] as const)); return 1; } });
  b.at({ y: 0.065, z: -0.235, rz: -Math.PI / 2 }, () => {
    b.use('paint', '#1f6a4a');
    lathe(b, [[0.03, -0.225], [0.052, -0.223], [0.052, 0.223], [0.03, 0.225]], { segments: 22, crease: 0.9 });
    b.use('timber', '#8a5730');
    lathe(b, [[0.014, -0.27], [0.02, -0.262], [0.014, -0.25], [0.014, 0.25], [0.02, 0.262], [0.014, 0.27]], { segments: 12, crease: 9 });
  });
  for (const s of [-1, 1]) { b.use('timber', '#8a5730'); box(b, s * 0.253, 0.04, -0.235, 0.018, 0.08, 0.06, 0.006); }
  b.at({ x: -0.04, y: 0.007, z: 0.07, ry: 0.3 }, () => {
    b.use('paint', '#a8242e');
    box(b, 0, 0.065, 0, 0.19, 0.13, 0.15, 0.006);
    b.use('cloth', GOLD);
    box(b, 0, 0.065, 0, 0.026, 0.134, 0.154, 0.002);
    box(b, 0, 0.065, 0, 0.194, 0.134, 0.024, 0.002);
    b.at({ y: 0.142, rx: -Math.PI / 2 + 0.3 }, () => bow(b, 0, 0, 0, 0.075, GOLD));
  });
  b.at({ x: 0.14, y: 0.01, z: 0.17, ry: 0.9 }, () => {
    b.use('glass', '#c9ccd4');
    for (const s of [-1, 1]) b.at({ ry: s * 0.16 }, () => { beam(b, [0, 0, 0], [0, 0, -0.1], 0.014, 0.004, { bevel: 0.0015, taper: 0.3 }); b.use('paint', '#1b1a20'); tube(b, Array.from({ length: 12 }, (_, i) => [s * 0.018 + Math.sin((i / 12) * 6.283) * 0.017, 0, 0.055 + Math.cos((i / 12) * 6.283) * 0.024] as const), 0.0045, 5, true); b.use('glass', '#c9ccd4'); });
  });
  reel(b, 0.17, 0.045, 0.02, 0.045, 0.05, RUBY);
  b.use('cloth', RUBY);
  tube(b, curve([[0.17, 0.006, 0.06], [0.12, 0.006, 0.11], [0.15, 0.007, 0.2], [0.07 + dice.spread(0.02), 0.007, 0.22], [0.05, 0.007, 0.27]], 5), 0.0045, 4);
}

/** Round table under a heavy ruby cloth with a golden hem. */
export const TABLE = { height: 0.66, radius: 0.36 } as const;

export function velvetTable(b: Builder): void {
  const { height: h, radius: q } = TABLE, fold = (a: number, y: number) => 1 + 0.055 * Math.sin(a * 11) * smoothstep(h - 0.04, 0.25, y) + 0.03 * Math.sin(a * 4 + 1) * smoothstep(h - 0.04, 0.1, y);
  b.use('felt', '#8c1f2b', 1.05);
  lathe(b, [[q * 1.16, 0.06], [q * 1.12, 0.2], [q * 1.06, 0.4], [q * 1.02, h - 0.05], [q * 0.99, h - 0.012], [q * 0.95, h], [q * 0.5, h + 0.001], [0, h + 0.001]], { segments: 88, crease: 9, shape: fold });
  b.use('cloth', GOLD);
  lathe(b, [[q * 1.165, 0.015], [q * 1.172, 0.03], [q * 1.165, 0.06], [q * 1.158, 0.066]], { segments: 88, crease: 9, shape: fold });
}

/** Reels of ribbon on rods in a wooden frame, `w` wide, its middle at the origin, on a wall facing +Z. */
export function ribbonRack(r: Room, w: number, h: number): void {
  const { b, dice } = r, colors = [RUBY, GOLD, FOREST, CREAM, '#2f5fa8', '#c0303c', '#dc8fa6', '#dba544', '#3f8a62', '#7747b4'];
  b.use('timber', HONEY.panel, 0.8);
  box(b, 0, 0, 0.012, w - 0.03, h - 0.02, 0.02, 0.004, 5);
  b.use('timber', HONEY.beam);
  for (const s of [-1, 1]) {
    box(b, (s * w) / 2, 0, 0.075, 0.05, h, 0.15, 0.012, 4);
    box(b, 0, (s * h) / 2, 0.075, w + 0.07, 0.05, 0.16, 0.014, 5);
  }
  const rows = 4;
  for (let j = 0; j < rows; j++) {
    const y = -h / 2 + (h * (j + 0.56)) / rows;
    b.use('glass', GOLD);
    tube(b, [[-w / 2, y, 0.085], [w / 2, y, 0.085]], 0.009, 7);
    let x = -w / 2 + 0.05;
    for (let i = j * 3; x < w / 2 - 0.1; i++) {
      const wide = dice.range(0.055, 0.12), q = dice.range(0.06, 0.082);
      if (x + wide > w / 2 - 0.03) break;
      reel(b, x + wide / 2, y, 0.085, q, wide, colors[i % colors.length]!);
      // Ends hang down and curl.
      if (dice.chance(0.6)) {
        const [cr, cg, cb] = linearRgb(colors[i % colors.length]!), l = dice.range(0.1, j ? 0.22 : 0.11), left = x + 0.012, right = x + wide - 0.012;
        b.use('cloth');
        for (const face of [1, -1]) surface(b, 3, 9, (k, n, out) => {
          const t = 1 - n / 8, u = (face > 0 ? k : 2 - k) / 2;
          out[0] = left + (right - left) * u + 0.01 * Math.sin(t * 7) * t;
          out[1] = y - q * 0.3 - l * t;
          out[2] = 0.085 + q * 0.92 + 0.016 * Math.sin(t * 9) * t + face * 0.001;
        }, { shade: (_, n) => { b.rgb(cr, cg, cb); return 0.85 + 0.2 * Math.sin((1 - n / 8) * 9); } });
      }
      x += wide + 0.012;
    }
  }
}

/** Advent calendar in the shape of a tall house: 24 painted doors, the first of them open on a little light. Middle of its foot at the origin. */
export function adventHouse(r: Room, w: number, opened: number): void {
  const { b } = r, h = w * 1.02, peak = w * 1.52, colors = ['#b3242d', '#1f6a4a', '#d8a23f', '#2c5394', CREAM, '#8c1f2b'];
  b.use('timber', HONEY.panel);
  b.at({ z: 0.04 }, () => extrude(b, [[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, peak], [-w / 2, h]], 0.08, 0.01));
  b.use('paint', LACQUER);
  box(b, 0, -0.02, 0.06, w + 0.1, 0.05, 0.16, 0.012, 4);
  const slope = Math.atan2(peak - h, w / 2), run = Math.hypot(w / 2, peak - h) + 0.12;
  for (const s of [-1, 1]) {
    const place = { x: s * w * 0.27, y: (h + peak) / 2 - 0.005, z: 0.055, rz: -s * slope };
    b.use('paint', LACQUER);
    b.at(place, () => box(b, 0, 0.012, 0, run, 0.045, 0.16, 0.01, 4));
    b.use('paint', '#f4f1ea');
    b.at(place, () => box(b, 0, 0.05, 0, run - 0.02, 0.05, 0.17, 0.024, 6));
  }
  // Doors: five rows of four, then three and one under the roof.
  let n = 0;
  const door = (x: number, y: number, q: number) => {
    // The order is mixed, as it should be.
    const day = (n++ * 7 + 3) % 24, open = day < opened;
    b.use('glass', GOLD);
    for (const [x0, y0, x1, y1] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]] as const) tube(b, [[x + x0 * q, y + y0 * q, 0.083], [x + x1 * q, y + y1 * q, 0.083]], 0.005, 5);
    const leaf = () => { box(b, q, 0, 0, q * 1.94, q * 1.94, 0.014, 0.004); b.use('glass', GOLD); foldedStarAt(q); ball(b, q * 1.75, 0, 0.012, 0.0085, 7, 5); };
    const foldedStarAt = (at: number) => b.at({ x: at, z: 0.008 }, () => foldedStar(b, q * 0.46, day % 2 ? 5 : 8, 0.45, 0.14));
    b.use('paint', colors[day % colors.length]!);
    b.at({ x: x - q, y, z: 0.086, ry: open ? -1.9 : 0 }, leaf);
    if (!open) return;
    r.shine('#ffb550', 1.35);
    box(r.lit, x, y, 0.081, q * 1.86, q * 1.86, 0.003, 0.0008);
    b.use('paint', '#7d2430');
    b.at({ x, y, z: 0.086 }, () => foldedStar(b, q * 0.6, 6, 0.4, 0.12));
  };
  const pitch = (w - 0.08) / 4, q = pitch * 0.38;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) door(-w / 2 + 0.04 + pitch * (i + 0.5), 0.05 + (h - 0.05) * ((j + 0.5) / 5), Math.min(q, h * 0.075));
  for (let i = 0; i < 3; i++) door((i - 1) * pitch * 0.98, h + 0.085, q * 0.72);
  door(0, h + 0.26, q * 0.78);
}

/** Basket on the floor with long rolls of paper. */
export function paperBasket(b: Builder, dice: Dice): void {
  for (let k = 0; k < 6; k++) {
    b.use('timber', k % 2 ? '#b88552' : '#99693c');
    lathe(b, [[0.15 + k * 0.006, k * 0.06], [0.168 + k * 0.006, k * 0.06 + 0.03], [0.154 + k * 0.006, k * 0.06 + 0.06]], { segments: 34, crease: 9, shape: (a) => 1 + 0.03 * Math.cos(a * 17 + (k % 2) * Math.PI) });
  }
  const papers = ['#b8262f', '#2c4f8a', '#dba544', '#2f6d4c', CREAM, '#8c2a30', '#dc8fa6', '#2f6d4c', '#b8262f'];
  papers.forEach((color, i) => { const a = i * 2.4, q = i ? 0.09 : 0; paperRoll(b, Math.sin(a) * q, 0.03, Math.cos(a) * q, 0.09, a, dice.range(0.62, 0.86), color); });
}

const DRY: BoughStyle = { pairs: 5, teeth: 7, snow: 'none', reach: 0.52, lead: { width: 0.09, teeth: 13 }, slim: 0.24 };
const COLOURS: readonly RoomBulb[] = ['gold', 'ruby', 'amber', 'blue', 'gold', 'green', 'amber', 'pink', 'gold', 'ruby', 'blue', 'amber', 'green'];

/** Boughs of a fir brought indoors, from `y0` to its tip at `h`. Tells how far they reach and how high they are, by 0..1. */
export function firBoughs(r: Room, h: number, spread: number, y0: number): { outline(f: number): number; at(f: number): number } {
  const { dice } = r;
  const outline = (f: number) => spread * (1 - f) ** 0.88 + 0.055, at = (f: number) => y0 + (h - y0 - 0.06) * f;
  const tiers = 25;
  for (let k = 0; k < tiers; k++) {
    const f = k / (tiers - 0.4), reach = outline(f), count = Math.max(5, Math.round(16 - f * 11));
    for (let i = 0; i < count; i++) {
      const a = k * 2.4 + ((i + dice.spread(0.22)) / count) * Math.PI * 2, kind = Math.floor(dice.next() * 3);
      r.put(`bough-${kind}`, (m) => bough(m, dice, DRY, 1.7), { y: at(f) + dice.spread(0.015), ry: a, rx: 0.26 - f * 0.88 + dice.spread(0.08), rz: dice.spread(0.16), s: reach * (k % 2 ? 0.84 : 1) * dice.range(0.9, 1.12) });
    }
  }
  return { outline, at };
}

/** The tree of the shop: `h` metres of lights in every colour, blown glass, paper stars and a golden garland. */
export function grandTree(r: Room, h: number, spread: number): void {
  const { b, dice, lit } = r, y0 = 0.5;
  // Tub of ruby staves with golden hoops.
  b.use('paint', LACQUER);
  lathe(b, [[0.24, 0], [0.25, 0.02], [0.3, 0.36], [0.31, 0.38], [0.28, 0.385], [0.27, 0.34]], { segments: 36, crease: 0.8, shape: (a) => 1 + 0.012 * Math.cos(a * 18) });
  b.use('glass', GOLD);
  for (const [q, y] of [[0.262, 0.08], [0.295, 0.3]] as const) lathe(b, [[q, y - 0.02], [q + 0.01, y - 0.016], [q + 0.014, y + 0.016], [q + 0.004, y + 0.02]], { segments: 36, crease: 9 });
  bow(b, 0, 0.21, 0.3, 0.17, GOLD);
  b.use('bark', '#6a4a35');
  lathe(b, [[0.28, 0.33], [0, 0.35]], { segments: 20 });
  lathe(b, [[0.055, 0.3], [0.036, h * 0.6], [0.008, h * 0.97]], { segments: 10, crease: 9 });
  b.use('pine', FIR.deep, 0.5);
  lathe(b, [[0.05, y0], [spread * 0.36, y0 + 0.12], [spread * 0.25, h * 0.48], [spread * 0.12, h * 0.75], [0, h * 0.94]], { segments: 18, crease: 9 });

  const { outline, at } = firBoughs(r, h, spread, y0);
  treeLights(r, y0, h - 0.06, outline);
  const lights = 210;
  for (let i = 0; i < lights; i++) {
    const f = ((i + 0.5) / lights) ** 1.2 * 0.985, a = i * 2.399, q = outline(f) * dice.range(0.8, 0.98);
    r.bulb(Math.sin(a) * q, at(f) - 0.03, Math.cos(a) * q, COLOURS[i % COLOURS.length]!, dice.range(0.019, 0.025), 7);
  }
  const glass = 74;
  for (let i = 0; i < glass; i++) {
    const f = ((i + 0.5) / glass) ** 1.25 * 0.94, a = i * 2.399 + 1.1, q = outline(f) * 0.97, s = (0.056 - f * 0.024) * dice.range(0.86, 1.12);
    if (i % 9 === 4) paperStar(r, i >> 3, Math.sin(a) * q, at(f) - 0.05, Math.cos(a) * q, s * 1.75, { ry: a });
    else bauble(r, (i * 7) % BAUBLE_KINDS, Math.sin(a) * q, at(f) - 0.03 - s * 1.3, Math.cos(a) * q, s, { ry: a });
  }
  // Golden garland that hangs from bough to bough in bows.
  for (let i = 0; i < 230; i++) {
    const f = i / 230, a = f * Math.PI * 13, q = outline(f) * 0.955;
    r.put('bead', (m) => { m.use('glass', '#e6b34c'); ball(m, 0, 0, 0, 0.0125, 7, 5); }, { x: Math.sin(a) * q, y: at(f) + 0.02 - 0.045 * Math.abs(Math.sin(a * 2.5)), z: Math.cos(a) * q });
  }
  r.shine('#ffd27a', 2.2);
  for (const ry of [0, Math.PI / 2]) lit.at({ y: h + 0.1, ry }, () => foldedStar(lit, 0.17, 5, 0.42, 0.3));
}

/** Long ruby carpet with a golden border and stars sewn on, `w` by `l` metres, its middle at the origin. */
export function starCarpet(b: Builder, w: number, l: number): void {
  const ruby = linearRgb('#a3222d'), dark = linearRgb('#74171f'), gold = linearRgb('#dcab4e'), cream = linearRgb('#f0dfba'), green = linearRgb('#2d6249');
  const columns = Math.round(w / 0.023) + 1, rows = Math.round(l / 0.023) + 1;
  b.use('knit');
  surface(b, columns, rows, (i, j, out) => {
    const u = i / (columns - 1), v = j / (rows - 1), edge = Math.min(u * w, (1 - u) * w, v * l, (1 - v) * l);
    out[0] = (u - 0.5) * w;
    out[1] = 0.002 + 0.012 * smoothstep(0, 0.02, edge);
    out[2] = (0.5 - v) * l;
  }, {
    shade: (i, j) => {
      const x = (i / (columns - 1) - 0.5) * w, z = (0.5 - j / (rows - 1)) * l, edge = Math.min(w / 2 - Math.abs(x), l / 2 - Math.abs(z));
      let c = ruby;
      if (edge < 0.035) c = gold;
      else if (edge < 0.125) c = Math.abs(((((Math.abs(x) > w / 2 - 0.125 ? z : x) / 0.1) % 1) + 1) % 1 - 0.5) + Math.abs(edge - 0.08) / 0.09 < 0.42 ? cream : green;
      else if (edge < 0.15) c = gold;
      else if ((i + j) % 2) c = dark;
      const wave = c === ruby || c === dark ? 1 : 1.04;
      b.rgb(c[0] * wave, c[1] * wave, c[2] * wave);
      return edge < 0.012 ? 0.7 : 1;
    },
  });
  // Great stars in golden rings down the middle, small ones between them.
  const star = (x: number, z: number, q: number, points: number, inner: number, color: string) => {
    b.use('knit', color);
    b.at({ x, y: 0.0145, z, rx: -Math.PI / 2 }, () => foldedStar(b, q, points, inner, 0.012));
  };
  const pitch = 0.8, n = Math.floor((l / 2 - 0.45) / pitch);
  for (let i = -n; i <= n; i++) {
    star(0, i * pitch, 0.215, 8, 0.5, CREAM);
    star(0, i * pitch, 0.1, 8, 0.45, '#c23a42');
    b.use('knit', GOLD);
    b.at({ z: i * pitch }, () => lathe(b, [[0.268, 0.0145], [0.26, 0.0185], [0.252, 0.0145]], { segments: 48, crease: 9 }));
    if (i < n) for (const s of [-1, 1]) star(s * w * 0.29, (i + 0.5) * pitch, 0.085, 5, 0.42, GOLD);
  }
  // Fringe on both short ends.
  b.use('knit', CREAM);
  for (const s of [-1, 1]) for (let k = 0; k < Math.round(w / 0.034); k++) {
    const x = -w / 2 + 0.017 + k * 0.034;
    tube(b, [[x, 0.01, (s * l) / 2], [x + 0.004 * Math.sin(k * 3), 0.007, s * (l / 2 + 0.03)], [x + 0.008 * Math.sin(k * 5), 0.004, s * (l / 2 + 0.055)]], 0.006, 4);
  }
}
