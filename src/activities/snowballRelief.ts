import { DataTexture, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { createRandom } from '../core/random';
import { noiseTile } from '../render/noise';

/** Half the width of one relief, in metres at scale 1. */
export const RELIEF_SPAN = 0.4;
/** Where the ball struck along a glancing relief, from its middle, as a share of the half width. */
export const GLANCE_ORIGIN = -0.34;
export const RELIEF_COLUMNS = 3;
export const RELIEF_ROWS = 2;
/** First cell of each kind. Two versions of each follow one another. */
export const Relief = { splash: 0, glance: 2, crater: 4 } as const;

const CELL = 384;
const TEXEL = 2 * RELIEF_SPAN / CELL;
/** Metres of snow for a height of 1 at the centre of a splash. */
export const SPLASH_DEPTH = 0.026;
export const CRATER_DEPTH = 0.03;
/** Slopes are stored within this range either way. */
export const SLOPE_RANGE = 1.6;

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** One patch of snow, built up out of soft dabs. X points along the travel of the ball. */
class Sheet {
  readonly height = new Float32Array(CELL * CELL);
  readonly cover = new Float32Array(CELL * CELL);

  /** Positions and radii in metres. Dabs flow into each other without a crease. */
  dab(x: number, z: number, rx: number, rz: number, turn: number, height: number, cover = 1) {
    // A grain finer than a texel is drawn a texel wide and fainter.
    const thin = clamp(Math.min(rx, rz) / (TEXEL * 1.1));
    const a = Math.max(rx, TEXEL * 1.1), b = Math.max(rz, TEXEL * 1.1);
    const reach = Math.max(a, b);
    const cos = Math.cos(turn), sin = Math.sin(turn);
    const from = (v: number) => Math.max(1, Math.floor((v - reach + RELIEF_SPAN) / TEXEL));
    const to = (v: number) => Math.min(CELL - 2, Math.ceil((v + reach + RELIEF_SPAN) / TEXEL));
    for (let j = from(z), lastRow = to(z); j <= lastRow; j++) {
      for (let i = from(x), last = to(x); i <= last; i++) {
        const dx = (i + 0.5) * TEXEL - RELIEF_SPAN - x, dz = (j + 0.5) * TEXEL - RELIEF_SPAN - z;
        const u = (dx * cos + dz * sin) / a, v = (dz * cos - dx * sin) / b;
        const d = u * u + v * v;
        if (d >= 1) continue;
        const w = (1 - d) * (1 - d);
        const at = j * CELL + i;
        const before = this.height[at], added = height * w * thin;
        this.height[at] = Math.sqrt(before * before + added * added);
        this.cover[at] = 1 - (1 - this.cover[at]) * (1 - cover * thin * Math.min(1, w * 2.4));
      }
    }
  }
}

type Dice = () => number;
type Noise = ReturnType<typeof noiseTile>;

/** Two uniform draws make a soft bell between -1 and 1. */
const bell = (dice: Dice) => dice() + dice() - 1;

/** Thin fingers and specks thrown out round a low mound. */
function splash(dice: Dice, glance: boolean) {
  const sheet = new Sheet();
  const origin = glance ? GLANCE_ORIGIN * RELIEF_SPAN : 0;
  // A glancing ball smears forward, and only a little snow is thrown back.
  const ahead = (x: number) => origin + x * (glance ? (x > 0 ? 1.75 : 0.72) : 1);
  const across = glance ? 0.78 : 1;
  const heading = () => glance ? bell(dice) * 1.25 + bell(dice) * 0.9 : dice() * Math.PI * 2;

  for (let i = 0; i < 30; i++) {
    const a = dice() * Math.PI * 2, r = 0.058 * Math.sqrt(dice());
    const size = 0.019 + 0.028 * dice() * (1 - r * 7);
    sheet.dab(ahead(Math.cos(a) * r), Math.sin(a) * r * across, size * 1.15, size, dice() * 3, 0.24 + 0.36 * dice() * (1 - r * 9));
  }
  sheet.dab(ahead(0.004), 0, 0.066, 0.058, 0, 0.5);

  // Clods of the ball that broke apart where they stuck.
  for (let i = 0; i < 90; i++) {
    const a = dice() * Math.PI * 2, r = 0.094 * Math.sqrt(dice());
    const size = 0.004 + 0.009 * dice();
    sheet.dab(ahead(Math.cos(a) * r), Math.sin(a) * r * across, size * (1 + 0.6 * dice()), size, dice() * 3, 0.12 + 0.24 * dice(), 0.85);
  }
  // A skirt of fine grains, dense at the mound and thinning out.
  for (let i = 0; i < 620; i++) {
    const a = dice() * Math.PI * 2, r = 0.066 + 0.058 * Math.abs(bell(dice)) + 0.012 * dice();
    const size = 0.0011 + 0.0026 * dice() ** 2;
    sheet.dab(ahead(Math.cos(a) * r), Math.sin(a) * r * across, size * (1 + 0.5 * dice()), size, dice() * 3, 0.05 + size * 30, 0.55 + 0.4 * dice());
  }

  const fingers = 9 + Math.floor(dice() * 4);
  const directions: number[] = [];
  for (let i = 0; i < fingers; i++) {
    const a = glance ? heading() : (i + dice() * 1.7) * 2 * Math.PI / fingers;
    directions.push(a);
    const long = 0.018 + 0.078 * dice() ** 2.1;
    const wide = 0.006 + 0.013 * dice() ** 1.5;
    let r = 0.05 + 0.018 * dice(), bend = a;
    const end = r + long;
    while (r < end) {
      const left = (end - r) / long;
      bend += (dice() - 0.5) * 0.10;
      const width = wide * (0.28 + 0.72 * left) * (0.7 + 0.6 * dice());
      sheet.dab(ahead(Math.cos(bend) * r), Math.sin(bend) * r * across, width * (1.5 + dice()), width, bend,
        (0.07 + 0.17 * left) * (0.6 + 0.6 * dice()), 0.55 + 0.4 * left);
      // Towards its tip a finger breaks up into separate drops.
      r += width * (1.0 + (1.25 - left) * 2.6 * dice());
    }
  }

  for (let i = 0; i < 330; i++) {
    const near = dice() < 0.55;
    const a = near ? directions[Math.floor(dice() * fingers)] + bell(dice) * 0.16 : heading();
    const r = 0.062 + 0.036 * dice() - Math.log(1 - dice() * 0.985) * 0.056;
    const x = ahead(Math.cos(a) * r), z = Math.sin(a) * r * across;
    if (Math.hypot(x, z) > RELIEF_SPAN * 0.94) continue;
    const size = 0.0011 + 0.0031 * dice() ** 2.6;
    sheet.dab(x, z, size * (1 + dice() * (glance ? 1.6 : 0.7)), size, a, 0.05 + size * 34, 0.62 + 0.38 * dice());
  }
  return sheet;
}

/** A shallow bowl. Its thrown lip is broken, and higher on the far side. */
function crater(dice: Dice, noise: Noise, cell: number) {
  const sheet = new Sheet();
  const { height, cover } = sheet;
  for (let j = 1; j < CELL - 1; j++) for (let i = 1; i < CELL - 1; i++) {
    const x = (i + 0.5) * TEXEL - RELIEF_SPAN, z = (j + 0.5) * TEXEL - RELIEF_SPAN;
    const away = Math.sqrt(x * x + z * z);
    if (away > 0.22) continue;
    const u = i / CELL + cell * 0.21, v = j / CELL + cell * 0.37;
    const wobble = (noise(u, v, 13) - 0.5) * 0.30 + (noise(u, v, 31) - 0.5) * 0.12;
    const r = Math.sqrt(((x - 0.008) / 0.098) ** 2 + (z / 0.079) ** 2) + wobble;
    if (r >= 1.9) continue;
    const far = 0.5 + 0.5 * x / Math.max(0.001, away);
    const bowl = clamp(1 - (r / 1.12) ** 2) ** 1.4;
    const lip = smooth(0.66, 1.14, r) * (1 - smooth(1.12, 1.55 + far * 0.34, r));
    const broken = smooth(0.30, 0.66, noise(u, v, 17) * 0.62 + noise(u, v, 40) * 0.38);
    const at = j * CELL + i;
    height[at] = lip * (0.13 + 0.62 * far) * (0.25 + 0.9 * broken) - bowl * (0.86 + 0.2 * (noise(u, v, 26) - 0.5));
    cover[at] = Math.max(bowl, lip);
  }
  // Crumbled snow in and round the bowl, fanned out along the throw.
  const bits = new Sheet();
  for (let i = 0; i < 300; i++) {
    const a = bell(dice) * 1.15 + (dice() < 0.25 ? bell(dice) * 2.4 : 0);
    const r = 0.05 + 0.05 * dice() - Math.log(1 - dice() * 0.985) * 0.057;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.hypot(x, z) > RELIEF_SPAN * 0.94) continue;
    const size = 0.0014 + 0.0055 * dice() ** 3;
    bits.dab(x, z, size * (1 + dice() * 0.5), size, a, 0.05 + size * 32);
  }
  for (let at = 0; at < height.length; at++) {
    height[at] += bits.height[at];
    cover[at] = Math.max(cover[at], bits.cover[at]);
  }
  return sheet;
}

function pack(out: Uint8Array, cell: number, sheet: Sheet, noise: Noise, dent: boolean) {
  const { height, cover } = sheet;
  let peak = 0;
  for (const h of height) peak = Math.max(peak, h);
  for (let at = 0; at < height.length; at++) {
    if (!cover[at]) continue;
    const u = (at % CELL) / CELL + cell * 0.27, v = Math.floor(at / CELL) / CELL + cell * 0.41;
    const grit = noise(u, v, 118) - 0.5, clod = noise(u, v, 47) - 0.5, wash = noise(u, v, 21) - 0.5;
    if (dent) {
      height[at] += cover[at] * (grit * 0.05 + clod * 0.07);
      continue;
    }
    const h = height[at] / peak;
    // Thin snow is patchy, so the wall shows through towards the rim.
    cover[at] *= clamp(0.42 + h * 4.2 + (grit * 1.5 + clod * 1.1) * (1 - smooth(0.12, 0.6, h)));
    height[at] = h * (1 + 0.4 * wash + 0.3 * clod) + cover[at] * grit * 0.12;
  }
  const slope = (dent ? CRATER_DEPTH : SPLASH_DEPTH) / (2 * TEXEL * SLOPE_RANGE);
  const column = cell % RELIEF_COLUMNS, row = Math.floor(cell / RELIEF_COLUMNS);
  for (let j = 0; j < CELL; j++) for (let i = 0; i < CELL; i++) {
    const at = j * CELL + i;
    const to = ((row * CELL + j) * CELL * RELIEF_COLUMNS + column * CELL + i) * 4;
    // Nothing is drawn in the outermost texels, so cells never run into each other.
    const inside = i > 0 && j > 0 && i < CELL - 1 && j < CELL - 1;
    const dx = inside ? (height[at - 1] - height[at + 1]) * slope : 0;
    const dz = inside ? (height[at - CELL] - height[at + CELL]) * slope : 0;
    out[to] = 128 + 127 * Math.max(-1, Math.min(1, dx));
    out[to + 1] = 128 + 127 * Math.max(-1, Math.min(1, dz));
    out[to + 2] = 255 * clamp(dent ? 0.5 + height[at] * 0.5 : height[at]);
    out[to + 3] = 255 * clamp(cover[at]);
  }
}

let atlas: Uint8Array<ArrayBuffer> | undefined;

/** Slope along x and z, height and cover, in one linear texture. */
export function reliefTexture() {
  if (!atlas) {
    atlas = new Uint8Array(CELL * CELL * RELIEF_COLUMNS * RELIEF_ROWS * 4);
    const random = createRandom(1224);
    const noise = noiseTile(random('snowball relief'));
    for (let cell = 0; cell < RELIEF_COLUMNS * RELIEF_ROWS; cell++) {
      const dent = cell >= Relief.crater;
      const dice = random('snowball relief ' + cell);
      pack(atlas, cell, dent ? crater(dice, noise, cell) : splash(dice, cell >= Relief.glance), noise, dent);
    }
  }
  const texture = new DataTexture(atlas, CELL * RELIEF_COLUMNS, CELL * RELIEF_ROWS);
  texture.name = 'Frostlight/snowball relief';
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 4;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}
