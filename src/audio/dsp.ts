/** The sound bank is built once, at a fixed rate, so runtime and offline tests use the same material. */
export const SAMPLE_RATE = 24_000;
const TAU = Math.PI * 2;

export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x));
export const smooth = (x: number) => {
  const y = clamp(x);
  return y * y * (3 - 2 * y);
};
export const sine = (cycles: number) => Math.sin(TAU * cycles);
export const envelope = (t: number, length: number, attack: number, release: number, decay = 0) =>
  smooth(t / attack) * smooth((length - t) / release) * Math.exp(-decay * t);

export function seeded(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Three low-pass poles to round the grains, preceded by a DC-blocking high pass. */
export function noiseBand(random: () => number, low: number, high: number) {
  const lowPole = 1 - Math.exp(-TAU * low / SAMPLE_RATE);
  const highPole = 1 - Math.exp(-TAU * high / SAMPLE_RATE);
  let base = 0;
  let first = 0;
  let second = 0;
  let third = 0;
  return () => {
    const white = random() * 2 - 1;
    base += lowPole * (white - base);
    first += highPole * (white - base - first);
    second += highPole * (first - second);
    third += highPole * (second - third);
    return third;
  };
}

export type Draw = (t: number) => number;

export class Clip {
  readonly samples: Float32Array<ArrayBuffer>;

  constructor(seconds: number, private readonly loop: boolean) {
    this.samples = new Float32Array(Math.round(seconds * SAMPLE_RATE));
  }

  add(start: number, seconds: number, draw: Draw) {
    const offset = Math.round(start * SAMPLE_RATE);
    const length = Math.min(this.samples.length - offset, Math.round(seconds * SAMPLE_RATE));
    for (let i = 0; i < length; i++) this.samples[offset + i] += draw(i / SAMPLE_RATE);
  }

  finish(peak: number) {
    const data = this.samples;
    if (this.loop) {
      // Move the seam inside a crossfade. The end and beginning are now adjacent samples
      // from the original texture, even when its slow modulators have different phases.
      const overlap = Math.round(SAMPLE_RATE * 0.22);
      for (let i = 0; i < overlap; i++) {
        const mix = smooth(i / overlap);
        data[i] = data[data.length - overlap + i] * (1 - mix) + data[i] * mix;
      }
    }
    const length = data.length - (this.loop ? Math.round(SAMPLE_RATE * 0.22) : 0);
    const edge = Math.round(SAMPLE_RATE * 0.012);
    const taper = (i: number) => this.loop ? 1 : smooth(Math.min(i, length - 1 - i) / edge);
    let total = 0;
    let weights = 0;
    for (let i = 0; i < length; i++) {
      const weight = taper(i);
      data[i] *= weight;
      total += data[i];
      weights += weight;
    }
    let max = 0;
    for (let i = 0; i < length; i++) {
      data[i] -= (total / weights) * taper(i);
      max = Math.max(max, Math.abs(data[i]));
    }
    const gain = peak / (max || 1);
    for (let i = 0; i < length; i++) data[i] *= gain;
    return data.subarray(0, length);
  }
}
