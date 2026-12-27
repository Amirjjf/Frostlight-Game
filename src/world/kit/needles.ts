import { CanvasTexture, ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, type Texture } from 'three';
import { seeded } from './math';

/**
 * Fir twigs as a small picture. Needles that are drawn on a card keep their shape at every distance, for two triangles instead
 * of a hundred, and a picture that gets smaller changes softly by itself.
 *
 * The picture holds a whole bough on its left and a single sprig on its right, both growing upwards. Red is the light on a
 * needle, green tells where there is one, blue how yellow it is.
 */

/** One side twig of a bough of length one: where it leaves the stem, its length, and how it turns out and hangs. */
export interface Twig {
  at: number;
  length: number;
  turn: number;
  hang: number;
}

/** The side twigs of every bough. The picture shows them flat, and close by each is a card of its own in the same place. */
export const TWIGS: readonly Twig[] = Array.from({ length: 18 }, (_, i) => {
  const dice = seeded(4100 + i), side = i % 2 ? 1 : -1, at = 0.1 + (0.8 * ((i >> 1) + (side > 0 ? 0.45 : 0))) / 9;
  return { at, length: 0.43 * (1 - 0.68 * at) * dice.range(0.84, 1.16), turn: side * dice.range(0.62, 0.98), hang: dice.range(0.04, 0.3) };
});

/** Half the width of either picture for a bough or sprig of length one, and how much longer than that the picture is. */
export const BOUGH_HALF = 0.36;
export const SPRIG_HALF = 0.17;
export const OVER = 1.06;
/** Middle and half width of both in the texture. */
export const BOUGH_U = { mid: 0.33, half: 0.33 } as const;
export const SPRIG_U = { mid: 0.835, half: 0.155 } as const;

const SIZE = 1024;

/** Needles on both sides of a stem from `x`, `y` in the direction `angle`, counted from upwards to the right. All in pixels. */
function sprig(pen: CanvasRenderingContext2D, x: number, y: number, angle: number, long: number, wide: number, seed: number): void {
  const dice = seeded(seed), ux = Math.sin(angle), uy = -Math.cos(angle), count = 30;
  const stroke = (x0: number, y0: number, x1: number, y1: number, width: number, light: number, yellow: number) => {
    pen.strokeStyle = `rgb(${Math.round(light)},255,${Math.round(yellow)})`;
    pen.lineWidth = width;
    pen.beginPath();
    pen.moveTo(x0, y0);
    pen.lineTo(x1, y1);
    pen.stroke();
  };
  const width = Math.max(2.1, long * 0.0125);
  // From the tip to the root, so that every needle lies over the next one.
  for (let i = count; i >= 0; i--) for (const side of [-1, 1]) {
    const t = (i + dice.range(-0.3, 0.3)) / count, px = x + ux * long * t, py = y + uy * long * t;
    const reach = wide * (1 - 0.62 * t) * dice.range(0.8, 1.12), open = side * dice.range(0.62, 0.86) * (1 - 0.3 * Math.max(0, t) - 0.5 * Math.max(0, t) ** 6);
    // At the tip they close around the bud.
    const far = (reach / Math.sin(0.76)) * (1 - 0.35 * Math.max(0, t) ** 6), a = angle + open, x1 = px + Math.sin(a) * far, y1 = py - Math.cos(a) * far;
    const light = dice.range(92, 168), yellow = dice.range(20, 150);
    stroke(px, py, x1, y1, width, light * 0.62, yellow * 0.5);
    // The outer half catches the light.
    stroke(px + (x1 - px) * 0.42, py + (y1 - py) * 0.42, x1, y1, width * 0.86, light, yellow);
  }
  stroke(x, y, x + ux * long * 0.94, y + uy * long * 0.94, width * 1.3, 62, 190);
  stroke(x + ux * long * 0.9, y + uy * long * 0.9, x + ux * long * 1.045, y + uy * long * 1.045, width, 130, 90);
}

let texture: Texture | null = null;

/** Null where there is no page to draw on, as in the tests. */
export function needles(): Texture | null {
  if (texture || typeof document === 'undefined') return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const pen = canvas.getContext('2d')!;
  // Nothing there, but with the mean light of the needles, which the smaller versions of the picture mix in.
  pen.fillStyle = 'rgb(104,0,70)';
  pen.fillRect(0, 0, SIZE, SIZE);
  pen.lineCap = 'round';
  const one = SIZE / OVER, half = SPRIG_HALF * one, stem = BOUGH_U.mid * SIZE;
  pen.save();
  pen.beginPath();
  pen.rect(0, 0, (BOUGH_U.mid + BOUGH_U.half) * SIZE, SIZE);
  pen.clip();
  // Drawn as narrow as the part of the texture that it gets.
  const squeeze = (BOUGH_U.half * SIZE) / (BOUGH_HALF * one);
  pen.translate(stem, 0);
  pen.scale(squeeze, 1);
  for (const [i, { at, length, turn, hang }] of TWIGS.entries()) sprig(pen, 0, SIZE - at * one, turn, length * one * Math.cos(hang), length * half, 700 + i);
  sprig(pen, 0, SIZE, 0, one * 0.98, half * 0.5, 690);
  pen.restore();
  pen.save();
  pen.translate(SPRIG_U.mid * SIZE, 0);
  pen.scale((SPRIG_U.half * SIZE) / half, 1);
  sprig(pen, 0, SIZE, 0, one * 0.95, half * 0.9, 680);
  pen.restore();

  texture = new CanvasTexture(canvas);
  texture.name = 'fir-needles';
  texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  // Boughs are mostly seen from the side.
  texture.anisotropy = 4;
  return texture;
}
