import type { Vec3 } from '../../contracts';
import type { Builder, MatKey } from '../kit/builder';

/**
 * Raised letters for the signs of the town, in the same hand as the title of the game: pen strokes swept with a broad nib
 * at a fixed angle, here with a ridge along the middle, so that they catch the light like carved and gilded wood.
 */

interface Letter {
  /** Distance to the next letter. */
  advance: number;
  /** Bounce and tilt in degrees, so that a line looks written. */
  lift?: number;
  tilt?: number;
  /** A start point followed by groups of three cubic control points. The line stands at y = 100, small letters reach up to 52. */
  strokes: readonly string[];
  dot?: readonly [number, number];
}

const LETTERS: Record<string, Letter> = {
  M: { advance: 98, strokes: ['6 97 C 12 92 14 70 16 50 C 17 36 18 24 20 14', '20 14 C 28 40 36 62 46 84', '46 84 C 56 60 66 38 76 14', '76 14 C 77 44 78 66 80 84 C 81 98 88 102 95 92'] },
  L: { advance: 64, lift: 1, strokes: ['14 26 C 18 14 30 8 34 14 C 38 24 26 54 21 74 C 18 86 14 96 6 98', '6 98 C 20 88 32 100 44 99 C 52 98 58 93 61 86'] },
  T: { advance: 62, strokes: ['4 30 C 6 18 22 16 38 19 C 52 22 66 22 72 12', '40 22 C 39 46 37 74 31 89 C 26 102 13 105 8 95'] },
  a: { advance: 50, lift: 1, strokes: ['32 58 C 27 51 4 50 4 77 C 4 102 24 103 33 86', '35 53 C 33 66 32 78 33 87 C 33 101 42 103 48 93'] },
  e: { advance: 41, strokes: ['6 78 C 18 79 34 73 34 63 C 34 54 26 52 20 53 C 9 55 4 65 4 77 C 4 92 13 100 22 99 C 29 98 34 95 38 90'] },
  h: { advance: 53, strokes: ['2 18 C 6 13 10 11 14 8 C 13 40 12 70 12 99', '12 72 C 16 59 28 49 36 56 C 43 64 37 82 37 89 C 37 101 45 102 49 93'] },
  i: { advance: 31, strokes: ['2 60 C 5 56 8 53 13 53 C 13 66 11 78 11 86 C 11 101 21 103 27 92'], dot: [13, 33] },
  k: { advance: 50, lift: -1, strokes: ['2 18 C 6 13 10 11 14 8 C 13 40 12 70 12 99', '40 55 C 33 52 28 68 13 75', '17 73 C 28 74 28 102 46 95'] },
  o: { advance: 46, lift: -1, tilt: -2, strokes: ['22 54 C 10 54 3 64 3 77 C 3 91 11 99 20 99', '22 54 C 33 54 39 63 39 75 C 39 89 31 99 20 99'] },
  r: { advance: 37, lift: 1, strokes: ['0 60 C 3 56 7 52 12 53 C 14 66 12 86 12 99', '12 70 C 16 57 25 49 35 55'] },
  s: { advance: 38, lift: 1, tilt: 2, strokes: ['30 58 C 24 52 7 51 7 63 C 7 75 29 73 29 87 C 29 101 9 103 2 93'] },
  t: { advance: 36, tilt: -2, strokes: ['12 33 C 12 52 11 70 11 84 C 11 101 23 103 31 92', '1 56 C 9 53 19 56 30 53'] },
  w: { advance: 66, strokes: ['0 60 C 3 56 6 53 11 53 C 12 68 8 98 20 99 C 30 99 33 80 34 62', '34 62 C 33 78 32 99 43 99 C 55 98 60 72 54 53'] },
  y: { advance: 46, lift: -1, strokes: ['1 60 C 4 56 7 53 12 53 C 13 66 8 88 19 89 C 28 89 33 76 34 62', '36 53 C 35 74 34 96 30 112 C 26 128 10 128 5 117'] },
  ' ': { advance: 26, strokes: [] },
};

const NIB = { x: Math.cos((38 * Math.PI) / 180), y: Math.sin((38 * Math.PI) / 180), half: 6.6, thin: 1.9 }, SAMPLES = 9;
/** Height of a capital in the units of the letters. */
const CAPITAL = 88;

const widthOf = (text: string) => [...text].reduce((sum, c) => sum + LETTERS[c].advance, 0);

/** Width of a line whose capitals are `size` metres tall. */
export const lineWidth = (text: string, size: number): number => (widthOf(text) * size) / CAPITAL;

function sample(stroke: string): [number, number][] {
  const v = stroke.split(/[\sC]+/).filter(Boolean).map(Number), out: [number, number][] = [[v[0], v[1]]];
  for (let k = 2; k + 5 < v.length; k += 6) {
    for (let n = 1; n <= SAMPLES; n++) {
      const t = n / SAMPLES, u = 1 - t, mix = (c: 0 | 1) => u * u * u * v[k - 2 + c] + 3 * u * u * t * v[k + c] + 3 * u * t * t * v[k + 2 + c] + t * t * t * v[k + 4 + c];
      out.push([mix(0), mix(1)]);
    }
  }
  return out;
}

/** One pen stroke in the XY plane, given from left to right or in any other way. Its ridge rises `depth` over z = 0. */
function ribbon(b: Builder, line: readonly (readonly [number, number])[], k: number, depth: number): void {
  const rows = line.map(([x, y], i) => {
    const p = line[Math.max(0, i - 1)], q = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    let nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
    if (nx * NIB.x + ny * NIB.y < 0) [nx, ny] = [-nx, -ny];
    // The pen touches down and lifts off with less of its edge.
    const press = 0.62 + 0.38 * Math.min(1, Math.min(i, line.length - 1 - i) / 3), ox = (NIB.x * NIB.half + nx * NIB.thin) * k * press, oy = (NIB.y * NIB.half + ny * NIB.thin) * k * press;
    const rise = i === 0 || i === line.length - 1 ? 0.25 : 1, wide = Math.abs(ox * nx + oy * ny), z = Math.max(0.35, depth / wide);
    const at = (side: number, height: number) => b.v(x + ox * side, y + oy * side, height, nx * side * z, ny * side * z, 1, x, y);
    return { a: at(1, 0.004), ra: at(0.12, depth * rise), rb: at(-0.12, depth * rise), b: at(-1, 0.004), ox, oy, x, y };
  });
  for (let i = 1; i < rows.length; i++) {
    const p = rows[i - 1], q = rows[i], turn = p.ox * (q.y - p.y) - p.oy * (q.x - p.x) > 0;
    for (const [m, n] of [['a', 'ra'], ['ra', 'rb'], ['rb', 'b']] as const) {
      if (turn) b.quad(p[n], p[m], q[m], q[n]);
      else b.quad(p[m], p[n], q[n], q[m]);
    }
  }
}

/**
 * Writes a line around the origin of the XY plane, facing +Z, with its foot at y = 0. Gives back points along the middle of
 * the strokes, `every` metres, for small lights.
 */
export function letters(b: Builder, text: string, size: number, material: MatKey, color: string, { depth = size * 0.055, every = 0.07 } = {}): Vec3[] {
  const k = size / CAPITAL, lights: Vec3[] = [];
  let x = -widthOf(text) / 2;
  b.use(material, color, 1.3);
  for (const c of text) {
    const { advance, lift = 0, tilt = 0, strokes, dot } = LETTERS[c], cos = Math.cos((tilt * Math.PI) / 180), sin = Math.sin((tilt * Math.PI) / 180), left = x;
    const place = ([px, py]: readonly [number, number]): [number, number] => {
      const dx = px - advance / 2, dy = py - 76;
      return [(left + advance / 2 + dx * cos - dy * sin) * k, (100 - (76 + lift + dx * sin + dy * cos)) * k];
    };
    for (const stroke of strokes) {
      const line = sample(stroke).map(place);
      ribbon(b, line, k, depth);
      for (let i = 1, next = every / 2; i < line.length; i++) {
        const [px, py] = line[i - 1], [qx, qy] = line[i], l = Math.hypot(qx - px, qy - py);
        for (; next < l; next += every) lights.push([px + ((qx - px) * next) / l, py + ((qy - py) * next) / l, depth]);
        next -= l;
      }
    }
    if (dot) {
      const [px, py] = place(dot), r = 7.5 * k, heart = b.v(px, py, depth * 1.2, 0, 0, 1, px, py);
      const rim = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * Math.PI * 2; return b.v(px + Math.cos(a) * r, py + Math.sin(a) * r, 0.004, Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1, px, py); });
      rim.forEach((id, i) => b.tri(heart, id, rim[(i + 1) % 10]));
      lights.push([px, py, depth * 1.2]);
    }
    x += advance;
  }
  return lights;
}

/** An arrow with a curved shaft in the same hand, `length` metres long, that swings out to the left (-1) or right (1) and points down. */
export function swingArrow(b: Builder, length: number, side: -1 | 1, material: MatKey, color: string): void {
  const k = length / 60;
  b.use(material, color, 1.3);
  for (const stroke of ['0 0 C 14 -10 44 -8 46 -40', '34 -28 C 38 -34 42 -40 46 -48', '60 -26 C 55 -34 50 -40 46 -48']) ribbon(b, sample(stroke).map(([x, y]) => [x * k * side, y * k] as const), k * 0.8, length * 0.045);
}
