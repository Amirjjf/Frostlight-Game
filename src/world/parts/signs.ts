import type { Vec3 } from '../../contracts';
import type { Builder } from '../kit/builder';
import { arc, ball, beam, box, curve, extrude, lathe, tube, type Point2 } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { IRON, PAINT } from '../palette';
import type { Site } from '../site';

export type Pictogram = 'pretzel' | 'bread' | 'candle' | 'horse' | 'clock' | 'gingerbread' | 'mug' | 'mitten';

/** Smooth closed outline from a few control points. */
const outline = (points: readonly Point2[], perSpan = 3): Point2[] =>
  curve(points.map(([x, y]) => [x, y, 0] as const), perSpan, true).map(([x, y]) => [x, y] as const);

const HORSE = outline([
  [-0.62, -0.42], [-0.5, -0.42], [-0.44, -0.12], [-0.1, -0.1], [0.2, -0.12], [0.28, -0.42], [0.41, -0.42], [0.42, -0.05],
  [0.5, 0.2], [0.72, 0.18], [0.84, 0.28], [0.62, 0.56], [0.5, 0.74], [0.42, 0.62], [0.22, 0.42], [0.08, 0.16], [-0.3, 0.16], [-0.52, 0.2],
  [-0.74, 0.08], [-0.86, -0.2], [-0.7, -0.08], [-0.62, 0.02],
], 2);

const COOKIE = outline([
  [-0.42, -0.82], [-0.14, -0.74], [0, -0.38], [0.14, -0.74], [0.42, -0.82], [0.48, -0.56], [0.3, -0.1], [0.66, -0.06], [0.78, 0.12], [0.62, 0.28],
  [0.26, 0.22], [0.36, 0.52], [0.2, 0.8], [0, 0.86], [-0.2, 0.8], [-0.36, 0.52], [-0.26, 0.22], [-0.62, 0.28], [-0.78, 0.12], [-0.66, -0.06], [-0.3, -0.1], [-0.48, -0.56],
], 2);

const MITTEN = outline([
  [-0.36, -0.36], [0.34, -0.36], [0.42, 0.1], [0.36, 0.6], [0.02, 0.84], [-0.32, 0.62], [-0.4, 0.26], [-0.66, 0.42], [-0.82, 0.26], [-0.64, -0.04],
], 3);

const half: Vec3[] = [[0, -0.7, 0], [0.56, -0.52, 0], [0.88, 0.06, 0], [0.6, 0.62, 0.02], [0.18, 0.44, 0.07], [-0.08, 0.02, 0.08], [-0.42, -0.48, 0.1]];
const PRETZEL = curve([...half.slice(1).reverse().map(([x, y, z]) => [-x, y, -z] as Vec3), ...half], 4);

/** Models a pictogram about 2 units tall around the origin, readable from both sides. */
export function pictogram(site: Site, kind: Pictogram, color: string = PAINT.gold): void {
  const { b } = site;
  b.use('paint', color);
  switch (kind) {
    case 'pretzel':
      tube(b, PRETZEL, (t) => 0.1 + 0.07 * Math.sin(t * Math.PI), 8);
      b.use('paint', PAINT.white);
      for (let i = 4; i < PRETZEL.length - 4; i += 5) {
        for (const z of [0.14, -0.14]) ball(b, PRETZEL[i][0], PRETZEL[i][1], PRETZEL[i][2] + z, 0.032, 5, 3);
      }
      break;
    case 'bread':
      b.at({ rz: 0.35 }, () => {
        extrude(b, outline([[-0.85, -0.3], [0, -0.4], [0.85, -0.3], [0.95, 0.05], [0.5, 0.38], [0, 0.45], [-0.5, 0.38], [-0.95, 0.05]], 3), 0.3, 0.12);
        b.use('paint', PAINT.mustard, 0.7);
        for (const x of [-0.45, 0, 0.45]) for (const z of [0.15, -0.15]) beam(b, [x - 0.1, -0.12, z], [x + 0.12, 0.24, z], 0.05, 0.08);
      });
      break;
    case 'candle':
      b.use('paint', PAINT.cream);
      lathe(b, [[0, -0.55], [0.2, -0.55], [0.2, 0.28], [0.14, 0.34], [0, 0.32]], { segments: 10 });
      b.use('paint', color);
      lathe(b, [[0, -0.78], [0.5, -0.78], [0.58, -0.66], [0.5, -0.6], [0.24, -0.6], [0.24, -0.46], [0.2, -0.44]], { segments: 14 });
      tube(b, arc(0.62, -0.62, 0.17, 0, Math.PI * 2, 9).slice(0, 9).map(([x, y]) => [x, y, 0] as const), 0.045, 5, true);
      b.use('glow/#ffd58a');
      lathe(b, [[0, 0.36], [0.12, 0.5], [0.1, 0.66], [0, 0.94]], { segments: 7, crease: 9 });
      break;
    case 'horse':
      extrude(b, HORSE, 0.2, 0.05);
      b.use('paint', PAINT.red);
      tube(b, arc(0, 0.62, 1.22, -Math.PI * 0.76, -Math.PI * 0.24, 12).map(([x, y]) => [x, y, 0] as const), 0.065, 6);
      box(b, -0.08, 0.17, 0, 0.36, 0.1, 0.27, 0.04);
      b.use('paint', PAINT.cream);
      for (const z of [0.1, -0.1]) ball(b, 0.6, 0.4, z, 0.04, 6, 4);
      break;
    case 'clock':
      clockFace(b, 0.86, 0.14, 10, 8);
      b.at({ ry: Math.PI }, () => clockFace(b, 0.86, 0.14, 10, 8));
      b.use('paint', color);
      b.at({ rx: Math.PI / 2 }, () => lathe(b, [[0.8, -0.14], [0.95, -0.14], [0.99, 0], [0.95, 0.14], [0.8, 0.14]], { segments: 24 }));
      break;
    case 'gingerbread':
      b.use('paint', '#9a5a2e');
      extrude(b, COOKIE, 0.18, 0.06);
      b.use('paint', PAINT.white);
      for (const s of [1, -1]) {
        for (const y of [0.12, -0.1]) ball(b, 0, y, s * 0.09, 0.055, 6, 4);
        for (const x of [-0.12, 0.12]) ball(b, x, 0.6, s * 0.09, 0.045, 6, 4);
        tube(b, arc(0, 0.5, 0.16, Math.PI * 1.15, Math.PI * 1.85, 6).map(([x, y]) => [x, y, s * 0.095] as const), 0.022, 4);
      }
      break;
    case 'mug':
      lathe(b, [[0, -0.6], [0.44, -0.6], [0.5, -0.5], [0.52, 0.3], [0.56, 0.34], [0.5, 0.38], [0.44, 0.3], [0, 0.28]], { segments: 16 });
      tube(b, curve([[0.48, 0.18, 0], [0.86, 0.12, 0], [0.84, -0.3, 0], [0.46, -0.38, 0]], 5), 0.075, 7);
      b.use('paint', PAINT.white);
      ball(b, 0.08, 0.36, 0, 0.3, 9, 5, 0.6);
      ball(b, -0.2, 0.34, 0.08, 0.2, 8, 5, 0.6);
      break;
    case 'mitten':
      b.use('paint', PAINT.red);
      extrude(b, MITTEN, 0.22, 0.08);
      b.use('paint', PAINT.cream);
      box(b, 0, -0.5, 0, 0.84, 0.3, 0.3, 0.08);
      break;
  }
}

/** Round clock face towards +Z with ticks and hands. */
export function clockFace(b: Builder, r: number, z: number, hour: number, minute: number, glow = false): void {
  b.use(glow ? 'glow/#ffe2b0' : 'paint', PAINT.cream);
  const center = b.v(0, 0, z, 0, 0, 1, 0, 0);
  const rim = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    return b.v(Math.cos(a) * r, Math.sin(a) * r, z, 0, 0, 1, Math.cos(a) * r, Math.sin(a) * r);
  });
  rim.forEach((id, i) => b.tri(center, id, rim[(i + 1) % rim.length]));
  b.use('paint', IRON);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const big = i % 3 === 0;
    beam(b, [Math.sin(a) * r * (big ? 0.7 : 0.78), Math.cos(a) * r * (big ? 0.7 : 0.78), z + 0.01], [Math.sin(a) * r * 0.9, Math.cos(a) * r * 0.9, z + 0.01], r * (big ? 0.09 : 0.05), 0.03, { bevel: 0.006, up: [0, 0, 1] });
  }
  const hand = (turn: number, length: number, width: number) =>
    beam(b, [-Math.sin(turn) * r * 0.12, -Math.cos(turn) * r * 0.12, z + 0.035], [Math.sin(turn) * length, Math.cos(turn) * length, z + 0.035], width, 0.025, { bevel: 0.006, up: [0, 0, 1], taper: 0.45 });
  hand(((hour + minute / 60) / 12) * Math.PI * 2, r * 0.5, r * 0.1);
  hand((minute / 60) * Math.PI * 2, r * 0.76, r * 0.07);
  ball(b, 0, 0, z + 0.05, r * 0.07, 7, 4);
}

/**
 * Wrought-iron bracket with a swinging board. Origin on the wall, projecting along +Z,
 * so the board faces up and down the street.
 */
export function hangingSign(site: Site, kind: Pictogram, board: string, size = 0.46): void {
  const { b, dice } = site;
  const reach = size * 2 + 0.38;
  b.use('metal', IRON);
  box(b, 0, 0.05, 0.015, 0.09, 0.6, 0.03, 0.01);
  tube(b, [[0, 0.26, 0], [0, 0.27, reach * 0.5], [0, 0.26, reach]], 0.02, 6);
  tube(b, curve([[0, -0.2, 0.02], [0, -0.1, reach * 0.3], [0, 0.12, reach * 0.46], [0, 0.25, reach * 0.66]], 4), 0.015, 5);
  const scroll = Array.from({ length: 16 }, (_, i) => {
    const a = (i / 15) * Math.PI * 3.2;
    const r = 0.13 * (1 - i / 19);
    return [0, 0.11 + Math.sin(a + 1.2) * r, reach * 0.24 + Math.cos(a + 1.2) * r] as const;
  });
  tube(b, scroll, 0.011, 5);
  ball(b, 0, 0.26, reach + 0.03, 0.04, 7, 5);
  b.at({ y: 0.285, z: reach * 0.55 }, () => snowPad(b, 0.05, reach * 0.8, 0.055, { step: 0.2, over: 0.02 }));

  const cz = 0.26 + size;
  const cy = 0.26 - 0.16 - size;
  b.use('metal', IRON);
  for (const s of [-1, 1]) tube(b, [[0, 0.26, cz + s * size * 0.62], [0, cy + size * 0.76, cz + s * size * 0.62]], 0.009, 4);
  b.at({ y: cy, z: cz, ry: Math.PI / 2, rz: dice.spread(0.05) }, () => {
    // An open hoop, so that the gilded shape stands clear against the lights of the street.
    const hoop = (r: number) => arc(0, 0, r, 0, Math.PI * 2, 24).slice(0, 24).map(([x, y]) => [x, y, 0] as const);
    b.use('paint', board, 1.15);
    b.at({ rx: Math.PI / 2 }, () => lathe(b, [[size * 0.88, -0.055], [size * 0.98, -0.065], [size * 1.02, -0.045], [size * 1.02, 0.045], [size * 0.98, 0.065], [size * 0.88, 0.055], [size * 0.86, 0.03], [size * 0.86, -0.03], [size * 0.88, -0.055]], { segments: 26, crease: 0.9 }));
    b.use('paint', PAINT.gold);
    tube(b, hoop(size * 0.86), 0.016, 4, true);
    b.at({ s: size * 0.8 }, () => pictogram(site, kind));
    b.at({ y: size * 0.985 }, () => snowPad(b, size * 0.95, 0.08, 0.1, { step: 0.15, over: 0.02, drift: (x) => -x * x * 1.15 }));
  });
}
