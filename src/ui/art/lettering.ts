/**
 * Original title lettering for "Frostlight". Each letter is written as pen strokes and swept with a flat
 * broad nib held at a fixed angle, which gives the thick and thin of hand lettering without a font file.
 */
type Point = readonly [number, number];

interface Letter {
  /** Distance to the next letter. */
  advance: number;
  /** Vertical bounce and tilt, so the line looks written rather than typeset. */
  lift?: number;
  tilt?: number;
  /** Pen strokes: a start point followed by groups of three cubic control points. */
  strokes: string[];
}

// Baseline at y = 100, x-height at y = 52, ascenders from y = 8.
const F: Letter = {
  advance: 60,
  strokes: [
    '34 16  C 33 40 33 70 26 89  C 21 103 6 107 1 96',
    '8 36  C 2 18 22 7 42 15  C 57 22 70 22 76 9',
    '20 59  C 30 54 42 57 56 55',
  ],
};
const r: Letter = {
  advance: 35,
  lift: 1,
  strokes: ['0 60  C 3 56 7 52 12 53  C 14 66 12 86 12 99', '12 70  C 16 57 25 49 35 55'],
};
const o: Letter = {
  advance: 45,
  lift: -1,
  tilt: -2,
  strokes: ['22 54  C 10 54 3 64 3 77  C 3 91 11 99 20 99', '22 54  C 33 54 39 63 39 75  C 39 89 31 99 20 99'],
};
const s: Letter = {
  advance: 37,
  lift: 1,
  tilt: 2,
  strokes: ['30 58  C 24 52 7 51 7 63  C 7 75 29 73 29 87  C 29 101 9 103 2 93'],
};
const t: Letter = {
  advance: 35,
  tilt: -2,
  strokes: ['12 33  C 12 52 11 70 11 84  C 11 101 23 103 31 92', '1 56  C 9 53 19 56 30 53'],
};
const l: Letter = {
  advance: 30,
  lift: -1,
  strokes: ['3 18  C 7 13 11 11 14 8  C 14 35 12 65 12 85  C 12 100 20 103 27 93'],
};
const i: Letter = {
  advance: 30,
  strokes: ['2 60  C 5 56 8 53 13 53  C 13 66 11 78 11 86  C 11 101 21 103 27 92'],
};
const g: Letter = {
  advance: 45,
  lift: 1,
  tilt: 1,
  strokes: [
    '32 58  C 27 51 4 49 4 75  C 4 99 24 104 32 87',
    '33 53  C 34 72 34 92 33 108  C 31 129 10 134 3 121',
  ],
};
const h: Letter = {
  advance: 53,
  strokes: [
    '2 18  C 6 13 10 11 14 8  C 13 40 12 70 12 99',
    '12 72  C 16 59 28 49 36 56  C 43 64 37 82 37 89  C 37 101 45 102 49 93',
  ],
};
const lastT: Letter = {
  advance: 44,
  lift: -1,
  tilt: 2,
  strokes: ['12 30  C 12 52 11 70 11 84  C 11 102 27 106 42 88', '0 56  C 9 53 21 57 34 50'],
};

const WORD: readonly Letter[] = [F, r, o, s, t, l, i, g, h, lastT];

// The closing screen's "The End", in the same hand.
const T: Letter = {
  advance: 62,
  strokes: ['4 30  C 6 18 22 16 38 19  C 52 22 66 22 72 12', '40 22  C 39 46 37 74 31 89  C 26 102 13 105 8 95'],
};
const e: Letter = {
  advance: 40,
  strokes: ['6 78  C 18 79 34 73 34 63  C 34 54 26 52 20 53  C 9 55 4 65 4 77  C 4 92 13 100 22 99  C 29 98 34 95 37 90'],
};
const E: Letter = {
  advance: 57,
  lift: -1,
  strokes: ['48 24  C 42 12 17 12 16 30  C 15 45 28 51 40 49', '40 49  C 20 48 5 59 5 76  C 5 94 19 101 31 100  C 41 99 48 94 51 86'],
};
const n: Letter = {
  advance: 51,
  tilt: 2,
  strokes: ['1 60  C 4 56 7 53 12 53  C 14 66 12 86 12 99', '12 71  C 16 59 28 50 35 56  C 42 63 36 82 37 89  C 37 101 44 102 49 93'],
};
const d: Letter = {
  advance: 50,
  lift: 1,
  strokes: ['32 58  C 27 51 4 50 4 77  C 4 102 24 103 33 86', '37 10  C 35 36 32 66 33 86  C 33 101 41 103 47 93'],
};
const gap: Letter = { advance: 24, strokes: [] };
const END: readonly Letter[] = [T, h, e, gap, E, n, d];

const NIB_ANGLE = (38 * Math.PI) / 180;
const NIB_HALF = 7;
const SAMPLES = 16;

export interface Lettering {
  /** One path of consistently wound quads, to be filled with the nonzero rule. */
  path: string;
  /** Where the dot of the "i" goes. */
  dot: Point;
  width: number;
}

function cubic(a: Point, b: Point, c: Point, d: Point, t: number): Point {
  const u = 1 - t;
  const mix = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
  return [mix(0), mix(1)];
}

function sample(stroke: string): Point[] {
  const values = stroke.split(/[\sC]+/).filter(Boolean).map(Number);
  const points: Point[] = [];
  for (let k = 0; k < values.length; k += 2) points.push([values[k]!, values[k + 1]!]);
  const line: Point[] = [points[0]!];
  for (let k = 1; k + 2 < points.length; k += 3) {
    for (let n = 1; n <= SAMPLES; n++) line.push(cubic(points[k - 1]!, points[k]!, points[k + 1]!, points[k + 2]!, n / SAMPLES));
  }
  return line;
}

/** The area covered by the nib between two samples, wound the same way every time so that overlaps never cancel. */
function sweep(a: Point, b: Point, halfA: number, halfB: number): string {
  const x = Math.cos(NIB_ANGLE);
  const y = -Math.sin(NIB_ANGLE);
  const quad: Point[] = [
    [a[0] + x * halfA, a[1] + y * halfA],
    [b[0] + x * halfB, b[1] + y * halfB],
    [b[0] - x * halfB, b[1] - y * halfB],
    [a[0] - x * halfA, a[1] - y * halfA],
  ];
  const area = quad.reduce((sum, p, k) => {
    const q = quad[(k + 1) % 4]!;
    return sum + p[0] * q[1] - q[0] * p[1];
  }, 0);
  if (area < 0) quad.reverse();
  return `M${quad.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;
}

export function letterTitle(): Lettering {
  return write(WORD);
}

export function letterEnd(): Lettering {
  return write(END);
}

function write(word: readonly Letter[]): Lettering {
  let path = '';
  let x = 0;
  let dot: Point = [0, 0];
  for (const letter of word) {
    const angle = ((letter.tilt ?? 0) * Math.PI) / 180;
    const place = ([px, py]: Point): Point => {
      const dx = px - letter.advance / 2;
      const dy = py - 76;
      return [
        x + letter.advance / 2 + dx * Math.cos(angle) - dy * Math.sin(angle),
        76 + (letter.lift ?? 0) + dx * Math.sin(angle) + dy * Math.cos(angle),
      ];
    };
    for (const stroke of letter.strokes) {
      const line = sample(stroke).map(place);
      // The pen touches down and lifts off with slightly less of its edge.
      const half = (k: number) => NIB_HALF * (0.78 + 0.22 * Math.min(1, Math.min(k, line.length - 1 - k) / 6));
      for (let k = 1; k < line.length; k++) path += sweep(line[k - 1]!, line[k]!, half(k - 1), half(k));
    }
    if (letter === i) dot = place([13, 33]);
    x += letter.advance;
  }
  return { path, dot, width: x };
}
