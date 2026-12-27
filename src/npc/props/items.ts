/**
 * What people carry: real little models that sit between their mittens and move with them. One geometry for each
 * thing, shared by whoever holds it.
 */
import {
  BoxGeometry, type BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { MaterialLibrary } from '../../contracts';
import type { Item, Pose } from '../board';
import type { Arms } from '../pose';
import { createShape, type Shape } from './build';

const WOOD = '#8a5a34';
const DARK_WOOD = '#5a3a26';
const BRASS = '#d9a24a';
const CRUST = '#dd9a48';
const CRUMB = '#ffe0a0';
const RED = '#b3262e';
const CREAM = '#f3e6c6';

/** A loaf lying along x, with its cuts. */
export function loaf(shape: Shape, x: number, y: number, z: number, size = 1, turn = 0): void {
  shape.add(new CapsuleGeometry(0.052 * size, 0.1 * size, 5, 10), CRUST, { at: [x, y, z], turn: [0, turn, Math.PI / 2], scale: [1, 1, 1.1] });
  for (const i of [-1, 0, 1]) {
    shape.add(new SphereGeometry(0.02 * size, 8, 6), CRUMB, {
      at: [x + Math.cos(turn) * i * 0.052 * size, y + 0.047 * size, z - Math.sin(turn) * i * 0.052 * size], turn: [0, turn + 0.7, 0], scale: [0.55, 0.5, 2],
    });
  }
}

/** A round bauble with its brass cap. */
export function bauble(shape: Shape, tint: string, x: number, y: number, z: number, radius = 0.07): void {
  shape.add(new SphereGeometry(radius, 14, 10), tint, { at: [x, y, z] });
  shape.add(new CylinderGeometry(radius * 0.3, radius * 0.3, radius * 0.35, 8), BRASS, { at: [x, y + radius, z] });
}

/** A knitted hat for a snowman, its brim at the origin. */
export function hat(shape: Shape, size = 1): void {
  shape.add(new SphereGeometry(0.13 * size, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), RED, { scale: [1, 1.15, 1] });
  shape.add(new TorusGeometry(0.128 * size, 0.032 * size, 8, 20), CREAM, { turn: [Math.PI / 2, 0, 0] });
  shape.add(new IcosahedronGeometry(0.045 * size, 2), CREAM, { at: [0, 0.165 * size, 0] });
}

const DRAW: Record<Item, (shape: Shape) => void> = {
  tray(s) {
    s.add(new RoundedBoxGeometry(0.56, 0.028, 0.3, 2, 0.012), WOOD);
    for (const z of [-0.15, 0.15]) s.add(new RoundedBoxGeometry(0.56, 0.05, 0.022, 2, 0.008), DARK_WOOD, { at: [0, 0.022, z] });
    for (const x of [-0.28, 0.28]) s.add(new RoundedBoxGeometry(0.022, 0.06, 0.3, 2, 0.008), DARK_WOOD, { at: [x, 0.028, 0] });
    loaf(s, -0.16, 0.07, 0.01, 1, 1.4);
    loaf(s, 0.02, 0.07, -0.02, 1.05, 1.7);
    loaf(s, 0.18, 0.07, 0.02, 0.95, 1.5);
    loaf(s, -0.06, 0.13, 0, 0.8, 0.2);
  },
  loaf: (s) => loaf(s, 0, 0, 0, 1.55, 0.35),
  mug(s) {
    s.add(new CylinderGeometry(0.066, 0.056, 0.12, 16), RED);
    s.add(new TorusGeometry(0.066, 0.01, 8, 20), CREAM, { at: [0, 0.06, 0], turn: [Math.PI / 2, 0, 0] });
    s.add(new CylinderGeometry(0.058, 0.058, 0.006, 16), '#4a241c', { at: [0, 0.062, 0] });
    s.add(new TorusGeometry(0.034, 0.012, 8, 14), RED, { at: [0.072, 0, 0] });
  },
  cone(s) {
    s.add(new ConeGeometry(0.075, 0.19, 12, 1, true), '#e8d3a2', { turn: [Math.PI, 0, 0] });
    s.add(new TorusGeometry(0.058, 0.012, 6, 18), RED, { at: [0, 0.05, 0], turn: [Math.PI / 2, 0, 0] });
    for (const [x, y, z] of [[0, 0.11, 0], [0.04, 0.095, 0.015], [-0.038, 0.095, -0.012], [0.005, 0.098, -0.042], [-0.008, 0.096, 0.042]] as const) {
      s.add(new IcosahedronGeometry(0.031, 1), '#7a4326', { at: [x, y, z] });
    }
  },
  parcel(s) {
    const ribbon = '#f3c768';
    s.add(new RoundedBoxGeometry(0.32, 0.23, 0.25, 2, 0.02), '#c8394b');
    s.add(new BoxGeometry(0.048, 0.236, 0.256), ribbon);
    s.add(new BoxGeometry(0.326, 0.046, 0.256), ribbon);
    for (const side of [-1, 1]) s.add(new TorusGeometry(0.038, 0.014, 6, 14), ribbon, { at: [side * 0.038, 0.14, 0], turn: [0.3, 0, side * 0.5] });
  },
  bauble: (s) => bauble(s, '#ff3b4e', 0, 0, 0, 0.082),
  shovel(s) {
    // A pale handle and a broad red scoop, heaped with snow: a snow shovel from every side.
    s.tube([[0, 0, -0.2], [0, 0, 0.2], [0, 0, 0.6]], 0.02, '#d9b078', 4);
    s.tube([[-0.085, 0, -0.2], [0.085, 0, -0.2]], 0.024, '#b3262e', 2);
    s.add(new RoundedBoxGeometry(0.44, 0.026, 0.34, 2, 0.01), '#b3262e', { at: [0, -0.015, 0.76] });
    s.add(new RoundedBoxGeometry(0.44, 0.13, 0.026, 2, 0.01), '#b3262e', { at: [0, 0.04, 0.6] });
    for (const x of [-0.21, 0.21]) s.add(new RoundedBoxGeometry(0.026, 0.09, 0.32, 2, 0.01), '#b3262e', { at: [x, 0.022, 0.75] });
    s.add(new RoundedBoxGeometry(0.44, 0.03, 0.03, 2, 0.01), '#c9d2de', { at: [0, -0.015, 0.93] });
    s.add(new IcosahedronGeometry(0.16, 3), '#eef4ff', { at: [0, 0.05, 0.76], scale: [1.15, 0.6, 0.85] });
  },
  pole(s) {
    s.tube([[0, -0.42, 0], [0, 0.6, 0], [0, 1.68, 0]], 0.022, DARK_WOOD, 4);
    s.add(new CylinderGeometry(0.04, 0.028, 0.09, 10), BRASS, { at: [0, 1.72, 0] });
    s.add(new TorusGeometry(0.03, 0.008, 6, 12), BRASS, { at: [0, 0.14, 0], turn: [Math.PI / 2, 0, 0] });
    s.add(new SphereGeometry(0.03, 8, 6), BRASS, { at: [0, -0.43, 0] });
  },
  boathook(s) {
    // A long ash pole with a brass point and hook, and a coil of line.
    s.tube([[0, -0.4, 0], [0, 0.45, 0], [0, 1.3, 0]], 0.024, WOOD, 4);
    s.add(new CylinderGeometry(0.034, 0.03, 0.12, 10), BRASS, { at: [0, 1.33, 0] });
    s.add(new ConeGeometry(0.022, 0.13, 8), BRASS, { at: [0, 1.45, 0] });
    s.tube([[0, 1.37, 0], [0.09, 1.42, 0], [0.13, 1.35, 0], [0.11, 1.29, 0]], 0.016, BRASS, 10);
    s.add(new TorusGeometry(0.07, 0.014, 6, 18), CREAM, { at: [0, 0.3, 0.02], turn: [0.25, 0, 0] });
    s.add(new TorusGeometry(0.066, 0.013, 6, 18), CREAM, { at: [0, 0.27, 0.025], turn: [0.1, 0, 0.1] });
  },
  snowball: (s) => void s.add(new IcosahedronGeometry(0.075, 2), '#eef4ff'),
  hat: (s) => hat(s, 1),
  pretzel(s) {
    // One rope of dough: up round a lobe, across to the other side and back, facing whoever looks at it.
    s.tube(
      [[0.05, -0.085, 0.02], [-0.04, -0.02, 0], [-0.075, 0.055, 0], [-0.135, 0.02, 0], [-0.11, -0.065, 0], [0, -0.1, 0],
        [0.11, -0.065, 0], [0.135, 0.02, 0], [0.075, 0.055, 0], [0.04, -0.02, 0], [-0.05, -0.085, 0.025]],
      0.028, '#b0641f', 40,
    );
    for (const [x, y] of [[-0.1, 0.03], [0.1, 0.03], [-0.07, -0.085], [0.06, -0.09], [0, -0.1], [-0.12, -0.03], [0.12, -0.03]] as const) {
      s.add(new IcosahedronGeometry(0.009, 0), CREAM, { at: [x, y, 0.028] });
    }
  },
  horse(s) {
    for (const x of [-0.045, 0.045]) {
      s.tube([[x, -0.07, -0.14], [x, -0.105, 0], [x, -0.07, 0.14]], 0.014, RED, 10);
      for (const z of [-0.065, 0.065]) s.tube([[x, -0.095, z], [x * 0.7, -0.01, z * 0.8]], 0.015, WOOD, 2);
    }
    s.add(new CapsuleGeometry(0.052, 0.1, 4, 10), '#c98f4e', { turn: [Math.PI / 2, 0, 0] });
    s.add(new RoundedBoxGeometry(0.11, 0.025, 0.07, 1, 0.01), RED, { at: [0, 0.052, -0.01] });
    s.tube([[0, 0.02, 0.07], [0, 0.11, 0.115]], 0.032, '#c98f4e', 3);
    s.add(new RoundedBoxGeometry(0.062, 0.062, 0.11, 2, 0.022), '#c98f4e', { at: [0, 0.125, 0.14], turn: [0.35, 0, 0] });
    for (const x of [-0.022, 0.022]) s.add(new ConeGeometry(0.015, 0.045, 6), '#c98f4e', { at: [x, 0.17, 0.115] });
    s.tube([[0, 0.17, 0.1], [0, 0.11, 0.075], [0, 0.055, 0.045]], 0.016, DARK_WOOD, 6);
    s.tube([[0, 0.02, -0.095], [0, 0.0, -0.15], [0, -0.05, -0.165]], 0.018, DARK_WOOD, 6);
  },
  cane(s) {
    const bend: [number, number, number][] = [
      [0, -0.12, 0], [0, -0.06, 0], [0, 0, 0], [0, 0.06, 0], [0, 0.115, 0], [0.022, 0.15, 0], [0.06, 0.155, 0], [0.092, 0.13, 0], [0.096, 0.095, 0],
    ];
    for (let i = 1; i < bend.length; i++) s.tube([bend[i - 1]!, bend[i]!], 0.022, i % 2 ? '#d5172f' : '#fff4e8', 3);
    s.add(new TorusGeometry(0.024, 0.009, 6, 12), '#1f5b43', { at: [0, 0.01, 0], turn: [Math.PI / 2, 0, 0] });
  },
  scarf(s) {
    // Folded over three times, striped, with the fringe hanging out.
    for (let i = 0; i < 7; i++) {
      s.add(new RoundedBoxGeometry(0.046, 0.11, 0.17, 1, 0.014), i % 2 ? CREAM : '#1f8a70', { at: [-0.138 + i * 0.046, 0, 0] });
    }
    for (let i = 0; i < 6; i++) s.tube([[0.16, 0.02, -0.065 + i * 0.026], [0.185, -0.07, -0.065 + i * 0.026]], 0.006, RED, 2);
  },
  candle(s) {
    s.add(new CylinderGeometry(0.075, 0.062, 0.022, 14), BRASS, { at: [0, -0.07, 0] });
    s.add(new TorusGeometry(0.03, 0.009, 6, 12), BRASS, { at: [0.085, -0.068, 0], turn: [Math.PI / 2, 0, 0] });
    s.add(new CylinderGeometry(0.03, 0.033, 0.15, 10), CREAM, { at: [0, 0.015, 0] });
    s.add(new CylinderGeometry(0.004, 0.004, 0.022, 4), DARK_WOOD, { at: [0, 0.1, 0] });
  },
  gingerbread(s) {
    // A man of biscuit, broad enough to read across the market, iced and buttoned.
    const dough = '#b0641f';
    s.add(new CylinderGeometry(0.066, 0.066, 0.03, 18), dough, { at: [0, 0.1, 0], turn: [Math.PI / 2, 0, 0] });
    s.add(new RoundedBoxGeometry(0.11, 0.14, 0.03, 2, 0.014), dough);
    for (const side of [-1, 1]) {
      s.add(new CapsuleGeometry(0.026, 0.07, 3, 8), dough, { at: [side * 0.08, 0.02, 0], turn: [0, 0, side * 1.2] });
      s.add(new CapsuleGeometry(0.029, 0.07, 3, 8), dough, { at: [side * 0.045, -0.1, 0], turn: [0, 0, side * 0.4] });
      s.add(new IcosahedronGeometry(0.009, 0), DARK_WOOD, { at: [side * 0.022, 0.112, 0.018] });
    }
    for (const y of [0.035, -0.01]) s.add(new IcosahedronGeometry(0.013, 1), RED, { at: [0, y, 0.018] });
    s.tube([[-0.028, 0.082, 0.018], [0, 0.07, 0.018], [0.028, 0.082, 0.018]], 0.005, CREAM, 6);
  },
  wreath(s) {
    s.add(new TorusGeometry(0.13, 0.042, 8, 22), '#1f5b43');
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      s.add(new IcosahedronGeometry(0.019, 1), i % 3 ? RED : BRASS, { at: [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.042] });
    }
    for (const side of [-1, 1]) {
      s.add(new TorusGeometry(0.035, 0.014, 6, 12), RED, { at: [side * 0.036, -0.125, 0.045], turn: [0, 0, side * 0.5] });
      s.tube([[0, -0.13, 0.045], [side * 0.035, -0.21, 0.04]], 0.012, RED, 2);
    }
  },
  orange: (s) => {
    s.add(new IcosahedronGeometry(0.066, 2), '#ee8a24');
    s.add(new ConeGeometry(0.014, 0.022, 6), '#2f7a3a', { at: [0, 0.072, 0] });
  },
  oranges(s) {
    s.add(new CylinderGeometry(0.11, 0.085, 0.16, 12), '#d9b078', { at: [0, -0.04, 0] });
    s.add(new TorusGeometry(0.11, 0.012, 6, 18), '#1f5b43', { at: [0, 0.035, 0], turn: [Math.PI / 2, 0, 0] });
    for (const [x, y, z] of [[-0.05, 0.06, 0.02], [0.055, 0.06, -0.01], [0, 0.06, -0.055], [0.005, 0.11, 0.01]] as const) {
      s.add(new IcosahedronGeometry(0.052, 2), '#ee8a24', { at: [x, y, z] });
    }
  },
  pouring(s) {
    // Kettle up on the right, tipped, a thin fall of cocoa, and the mug under it on the left.
    const kettle = '#c78a4a';
    s.add(new SphereGeometry(0.1, 16, 10), kettle, { at: [0.13, 0.08, 0], scale: [1, 0.85, 1], turn: [0, 0, 0.42] });
    s.add(new CylinderGeometry(0.05, 0.07, 0.03, 12), BRASS, { at: [0.095, 0.158, 0], turn: [0, 0, 0.42] });
    s.add(new IcosahedronGeometry(0.02, 1), DARK_WOOD, { at: [0.083, 0.183, 0] });
    s.tube([[0.13, 0.17, 0], [0.22, 0.17, 0], [0.235, 0.08, 0]], 0.016, DARK_WOOD, 8);
    s.tube([[0.06, 0.06, 0], [-0.01, 0.07, 0], [-0.055, 0.045, 0]], 0.02, kettle, 6);
    s.tube([[-0.055, 0.045, 0], [-0.1, 0.01, 0], [-0.125, -0.065, 0]], 0.011, '#6b3018', 8);
    s.add(new CylinderGeometry(0.062, 0.052, 0.11, 16), RED, { at: [-0.13, -0.1, 0] });
    s.add(new TorusGeometry(0.062, 0.01, 8, 20), CREAM, { at: [-0.13, -0.045, 0], turn: [Math.PI / 2, 0, 0] });
    s.add(new TorusGeometry(0.032, 0.011, 8, 14), RED, { at: [-0.198, -0.1, 0] });
  },
  gift(s) {
    s.add(new RoundedBoxGeometry(0.22, 0.16, 0.18, 2, 0.016), '#2f7a9e');
    s.add(new BoxGeometry(0.036, 0.166, 0.186), '#f3c768');
    s.add(new BoxGeometry(0.226, 0.036, 0.186), '#f3c768');
    for (const side of [-1, 1]) s.add(new TorusGeometry(0.032, 0.012, 6, 14), '#f3c768', { at: [side * 0.032, 0.105, 0], turn: [0.3, 0, side * 0.5] });
    s.tube([[0.02, 0.09, 0.02], [0.13, 0.11, 0.06], [0.19, 0.03, 0.07]], 0.008, '#f3c768', 8);
  },
  wicks(s) {
    // A dipping rod with pairs of candles hanging from their wicks.
    s.tube([[-0.25, 0, 0], [0.25, 0, 0]], 0.014, DARK_WOOD, 2);
    for (const [i, x] of [-0.12, 0, 0.12].entries()) {
      s.tube([[x, 0, 0], [x, -0.06, 0]], 0.003, CREAM, 2);
      s.add(new CapsuleGeometry(0.022, 0.13, 3, 8), ['#f3e6c6', '#c8303a', '#e3b04b'][i]!, { at: [x, -0.14, 0] });
    }
  },
  knitting(s) {
    for (const side of [-1, 1]) {
      s.tube([[side * 0.15, -0.015, 0.02], [-side * 0.06, 0.075, 0.02]], 0.008, BRASS, 2);
      s.add(new IcosahedronGeometry(0.016, 1), RED, { at: [side * 0.15, -0.015, 0.02] });
    }
    for (let i = 0; i < 5; i++) s.add(new RoundedBoxGeometry(0.15, 0.036, 0.022, 1, 0.01), i % 2 ? CREAM : '#1f8a70', { at: [0, 0.02 - i * 0.034, 0] });
    s.tube([[0.07, -0.12, 0], [0.13, -0.17, 0.03], [0.17, -0.14, 0.02]], 0.005, RED, 8);
    s.add(new IcosahedronGeometry(0.052, 2), RED, { at: [0.19, -0.11, 0] });
  },
  letters(s) {
    for (const [i, turn] of [-0.22, 0.02, 0.26].entries()) {
      s.add(new BoxGeometry(0.17, 0.11, 0.012), i === 1 ? '#fff6e0' : CREAM, { at: [(i - 1) * 0.022, i * 0.008, i * 0.016], turn: [0, 0, turn] });
    }
    s.add(new IcosahedronGeometry(0.02, 1), RED, { at: [0.022, 0.016, 0.046], scale: [1, 1, 0.5] });
  },
  songbook(s) {
    // Open towards the singer, its red cover towards whoever listens.
    for (const side of [-1, 1]) {
      s.add(new RoundedBoxGeometry(0.16, 0.2, 0.018, 1, 0.006), RED, { at: [side * 0.078, 0, 0.012], turn: [-0.3, side * 0.3, 0] });
      s.add(new BoxGeometry(0.14, 0.18, 0.008), CREAM, { at: [side * 0.074, 0.003, -0.003], turn: [-0.3, side * 0.3, 0] });
    }
    s.add(new IcosahedronGeometry(0.022, 0), BRASS, { at: [0.078, 0.01, 0.032] });
  },
  lights(s) {
    // A loop of green flex from mitten to mitten, hung with coloured bulbs.
    s.tube([[-0.17, 0.02, 0], [-0.1, -0.09, 0.03], [0, -0.14, 0.02], [0.1, -0.09, 0.04], [0.17, 0.02, 0]], 0.007, '#1f5b43', 16);
    s.tube([[-0.17, 0.02, 0], [-0.02, -0.04, 0.05], [0.17, 0.02, 0]], 0.007, '#1f5b43', 12);
    const hung = [[-0.14, -0.035, 0.02], [-0.07, -0.115, 0.04], [0.02, -0.145, 0.025], [0.09, -0.105, 0.045], [0.14, -0.045, 0.03], [-0.05, -0.035, 0.05], [0.07, -0.025, 0.04]] as const;
    for (const [i, at] of hung.entries()) {
      s.add(new IcosahedronGeometry(0.024, 1), ['#ffd27a', '#ff3b4e', '#3f8cff', '#35c46a'][i % 4]!, { at, scale: [1, 1.35, 1] });
    }
  },
  polish(s) {
    bauble(s, '#3c78d8', -0.03, 0, 0, 0.09);
    s.add(new RoundedBoxGeometry(0.12, 0.11, 0.035, 2, 0.015), '#eef1f7', { at: [0.07, -0.03, 0.045], turn: [0.2, -0.5, 0.4] });
  },
  sweetbag(s) {
    // A striped paper cone, filled to the top.
    s.add(new ConeGeometry(0.095, 0.22, 14, 1, true), CREAM, { turn: [Math.PI, 0, 0] });
    for (const [y, r] of [[0.085, 0.082], [0.02, 0.054]] as const) s.add(new TorusGeometry(r, 0.012, 6, 18), RED, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] });
    for (const [x, y, z, tint] of [[0, 0.135, 0, '#e2354a'], [0.05, 0.12, 0.02, '#2f9e62'], [-0.048, 0.12, -0.015, '#f0b63c'], [0.005, 0.122, -0.05, '#e87fa8'], [-0.012, 0.12, 0.05, '#3c78d8']] as const) {
      s.add(new IcosahedronGeometry(0.038, 1), tint, { at: [x, y, z] });
    }
  },
};

export interface Held {
  /** Shows what is in the hands, or nothing, and keeps it between the mittens. */
  update(item: Item | null, pose: Pose | null, time: number): void;
  dispose(): void;
}

export function createItems(materials: MaterialLibrary) {
  const paint = materials.surface('paint', { color: '#ffffff', vertexColors: true });
  const geometries = new Map<Item, BufferGeometry>();
  /** Bright enough to bloom: the taper at the end of the pole. */
  const flame = new MeshBasicMaterial({ color: '#ffb65c' });
  flame.color.multiplyScalar(3.2);
  const spark = new SphereGeometry(0.05, 10, 8);

  const geometry = (item: Item) => {
    let found = geometries.get(item);
    if (!found) {
      const shape = createShape();
      DRAW[item](shape);
      geometries.set(item, (found = shape.build()));
    }
    return found;
  };

  const direction = new Vector3();
  const forward = new Vector3(0, 0, 1);
  const up = new Vector3(0, 1, 0);

  /** Places one thing by the hands, in the frame of the chest, or of the throwing mitten for a snowball. */
  const place = (mesh: Mesh, item: Item, pose: Pose | null, arms: Arms, time: number) => {
    const { left, right } = arms;
    const { position, quaternion } = mesh;
    switch (item) {
      case 'tray':
      case 'hat':
        position.addVectors(left.at, right.at).multiplyScalar(0.5);
        position.z += 0.07;
        position.y += 0.035;
        break;
      case 'parcel':
        if (pose === 'knock') position.copy(left.at).setZ(left.at.z + 0.08);
        else position.addVectors(left.at, right.at).multiplyScalar(0.5).setZ(right.at.z + 0.08);
        position.y += 0.08;
        break;
      case 'shovel':
        if (pose === 'rest') {
          position.copy(right.at).setY(right.at.y - 0.1);
          direction.set(0.08, -1, 0.12).normalize();
        } else {
          position.copy(right.at);
          direction.subVectors(left.at, right.at).normalize();
        }
        quaternion.setFromUnitVectors(forward, direction);
        break;
      case 'boathook':
      case 'pole':
        position.copy(left.at);
        // Upright on the way; leant to the lamp when there.
        if (pose === 'reach') direction.set(0.14, 1, 0.34 + 0.02 * Math.sin(time * 5)).normalize();
        else direction.set(-0.05, 1, 0.05).normalize();
        quaternion.setFromUnitVectors(up, direction);
        break;
      case 'snowball':
        break;
      case 'scarf':
      case 'oranges':
      case 'wreath':
        position.addVectors(left.at, right.at).multiplyScalar(0.5).setZ(right.at.z + 0.07);
        position.y += 0.05;
        break;
      // What the sellers work at sits between the two mittens, or in the still one.
      case 'songbook':
      case 'lights':
      case 'pouring':
      case 'wicks':
      case 'knitting':
        position.addVectors(left.at, right.at).multiplyScalar(0.5);
        position.z += 0.06;
        position.y += 0.05;
        break;
      case 'gift':
      case 'polish':
      case 'sweetbag':
        position.copy(left.at);
        position.x += 0.14;
        position.y += 0.05;
        position.z += 0.07;
        break;
      default:
        position.copy(right.at);
        position.x -= 0.02;
        position.y += item === 'mug' ? 0.02 : 0.06;
        position.z += 0.09;
    }
  };

  return {
    /** Meshes for the things one person will ever hold. */
    give(arms: Arms, items: Iterable<Item>): Held {
      const meshes = new Map<Item, Mesh>();
      for (const item of items) {
        const mesh = new Mesh(geometry(item), paint);
        mesh.name = `held-${item}`;
        mesh.receiveShadow = true;
        mesh.visible = false;
        if (item === 'snowball') {
          mesh.position.set(-0.084, 0.064, 0.018);
          arms.left.hand.add(mesh);
        } else arms.chest.add(mesh);
        if (item === 'pole') {
          const light = new Mesh(spark, flame);
          light.position.y = 1.8;
          light.scale.set(0.8, 1.35, 0.8);
          mesh.add(light);
        }
        if (item === 'candle') {
          const light = new Mesh(spark, flame);
          light.position.y = 0.14;
          light.scale.set(0.45, 0.8, 0.45);
          mesh.add(light);
        }
        meshes.set(item, mesh);
      }
      let shown: Mesh | null = null;
      return {
        update(item, pose, time) {
          const next = item ? (meshes.get(item) ?? null) : null;
          if (next !== shown) {
            if (shown) shown.visible = false;
            if (next) next.visible = true;
            shown = next;
          }
          if (next) place(next, item!, pose, arms, time);
        },
        dispose() {
          for (const mesh of meshes.values()) mesh.removeFromParent();
        },
      };
    },
    dispose() {
      for (const each of geometries.values()) each.dispose();
      spark.dispose();
      flame.dispose();
    },
  };
}
