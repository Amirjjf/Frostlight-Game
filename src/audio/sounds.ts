import { Clip, envelope, noiseBand, SAMPLE_RATE, seeded, sine, smooth } from './dsp';

export type Bus = 'effects' | 'ambience' | 'interface';
type Build = (clip: Clip, random: () => number) => void;
interface Recipe {
  readonly bus: Bus;
  readonly seconds: number;
  readonly peak: number;
  readonly build: Build;
  readonly variants: number;
  readonly loop: boolean;
}

const effect = (seconds: number, peak: number, build: Build, variants = 1): Recipe =>
  ({ bus: 'effects', seconds, peak, build, variants, loop: false });
const ambient = (seconds: number, peak: number, build: Build, loop = false): Recipe =>
  ({ bus: 'ambience', seconds, peak, build, variants: 1, loop });
const ui = (seconds: number, peak: number, build: Build): Recipe =>
  ({ bus: 'interface', seconds, peak, build, variants: 1, loop: false });

function brush(clip: Clip, random: () => number, at: number, length: number, low: number, high: number, gain: number, decay = 4) {
  const noise = noiseBand(random, low, high);
  clip.add(at, length, (t) => gain * noise() * envelope(t, length, Math.min(0.06, length * 0.27), length * 0.42, decay));
}

function thud(clip: Clip, at: number, length: number, hz: number, gain: number) {
  clip.add(at, length, (t) => gain * sine(hz * t + 0.52 * (1 - Math.exp(-36 * t))) * envelope(t, length, 0.014, 0.06, 28));
}

function bell(clip: Clip, at: number, length: number, hz: number, gain: number, soft = 1) {
  clip.add(at, length, (t) => gain * envelope(t, length, 0.022, Math.min(0.19, length * 0.4)) * (
    sine(hz * t) * Math.exp(-3.3 * t / length)
    + 0.43 * sine(hz * 1.503 * t + 0.12) * Math.exp(-5.4 * t / length)
    + soft * 0.25 * sine(hz * 2.118 * t + 0.29) * Math.exp(-7 * t / length)
    + soft * 0.11 * sine(hz * 2.72 * t) * Math.exp(-11 * t / length)
  ));
}

function snow(clip: Clip, random: () => number) {
  thud(clip, 0, 0.13, 118 + 28 * random(), 0.22);
  brush(clip, random, 0, 0.21, 100, 1050, 1.4);
  for (let i = 0; i < 7; i++) {
    brush(clip, random, 0.01 + 0.11 * random(), 0.025 + 0.045 * random(), 400, 1450 + 500 * random(), 0.24);
  }
}

function vowel(clip: Clip, random: () => number, airy: boolean) {
  const length = airy ? 0.26 : 0.19;
  const hz = airy ? 385 : 173 + random() * 18;
  const breath = noiseBand(random, 180, 1180);
  const shape = random();
  clip.add(0, length, (t) => {
    const u = t / length;
    const phase = hz * t + (airy ? 2.5 : 1.12) * sine(u * (shape + 0.6) * 0.57) - u * u * 1.8;
    const mouth = smooth(u * 5) * smooth((1 - u) * 3);
    const tone = 0.59 * sine(phase) + (0.18 + mouth * 0.37) * sine(phase * 2)
      + (0.11 + shape * mouth * 0.32) * sine(phase * 3) + 0.12 * mouth * sine(phase * 5);
    return (tone + 0.24 * breath()) * envelope(t, length, 0.028, 0.065, 2);
  });
}

function cloud(clip: Clip, random: () => number, gusts: boolean) {
  const low = noiseBand(random, gusts ? 46 : 130, gusts ? 260 : 510);
  const high = noiseBand(random, 220, gusts ? 670 : 980);
  clip.add(0, gusts ? 15 : 11, (t) => {
    const swell = 0.51 + 0.26 * sine(t * 0.153 + 0.2) + 0.14 * sine(t * 0.37);
    return (low() + (gusts ? 0.33 : 0.43) * high()) * (gusts ? swell * swell + 0.16 : 0.74 + swell * 0.22);
  });
}

export const sounds = {
  snow: effect(0.23, 0.041, snow, 4),
  cobble: effect(0.19, 0.040, (c, r) => {
    thud(c, 0, 0.14, 182 + r() * 36, 0.58);
    thud(c, 0.044, 0.10, 341 + r() * 46, 0.092);
    brush(c, r, 0, 0.118, 250, 1450, 0.77);
  }, 4),
  wood: effect(0.19, 0.039, (c, r) => {
    thud(c, 0, 0.17, 127 + r() * 25, 0.55);
    thud(c, 0, 0.14, 302 + r() * 38, 0.22);
    brush(c, r, 0.012, 0.145, 95, 930, 0.70);
  }, 3),
  ice: effect(0.37, 0.033, (c, r) => {
    brush(c, r, 0, 0.33, 470, 1760, 1.6, 1.4);
    brush(c, r, 0.11, 0.215, 850, 2180, 0.82, 2);
    thud(c, 0, 0.14, 202 + r() * 42, 0.13);
  }, 4),
  jump: effect(0.26, 0.036, (c, r) => {
    brush(c, r, 0, 0.24, 200, 1250, 1.1, 2);
    c.add(0.018, 0.22, (t) => 0.16 * sine(142 * t + 4.1 * smooth(t / 0.22)) * envelope(t, 0.22, 0.04, 0.08, 3));
  }),
  land: effect(0.30, 0.053, (c, r) => {
    thud(c, 0, 0.195, 91 + r() * 21, 0.67);
    brush(c, r, 0, 0.29, 100, 1050, 1.6);
    brush(c, r, 0.09, 0.18, 290, 1460, 0.55);
  }, 3),
  scarf: effect(0.29, 0.021, (c, r) => {
    brush(c, r, 0, 0.27, 170, 920, 1, 2);
    brush(c, r, 0.075, 0.19, 540, 1840, 0.28);
  }, 3),
  pip: effect(0.28, 0.036, (c, r) => vowel(c, r, true), 3),
  mumble: effect(0.21, 0.030, (c, r) => vowel(c, r, false), 4),
  broom: effect(0.50, 0.036, (c, r) => {
    brush(c, r, 0, 0.40, 260, 1450, 1, 1);
    brush(c, r, 0.15, 0.31, 470, 2050, 0.45, 2);
    thud(c, 0.22, 0.11, 151, 0.055);
  }, 3),
  throw: effect(0.31, 0.030, (c, r) => {
    // A mitten's whoosh: the air brightens a little as the arm comes over.
    const low = noiseBand(r, 170, 720);
    const high = noiseBand(r, 520, 1750);
    c.add(0, 0.31, (t) => {
      const u = t / 0.31;
      return (low() * (1 - u) + 1.2 * high() * u) * envelope(t, 0.31, 0.14, 0.16, 1.2);
    });
  }, 3),
  splatSnow: effect(0.34, 0.046, (c, r) => {
    thud(c, 0, 0.16, 104 + 26 * r(), 0.40);
    brush(c, r, 0, 0.24, 120, 1100, 1.5, 9);
    for (let i = 0; i < 9; i++) brush(c, r, 0.03 + 0.21 * r(), 0.025 + 0.045 * r(), 420, 1450 + 450 * r(), 0.22);
  }, 4),
  splatWall: effect(0.44, 0.046, (c, r) => {
    // Flatter and firmer than on snow, and then the crumbs trickle down.
    thud(c, 0, 0.13, 166 + 32 * r(), 0.55);
    thud(c, 0, 0.09, 322 + 44 * r(), 0.15);
    brush(c, r, 0, 0.15, 220, 1450, 1.7, 14);
    for (let i = 0; i < 8; i++) {
      brush(c, r, 0.085 + 0.033 * (i + r()), 0.025 + 0.035 * r(), 480, 1500 + 300 * r(), 0.34 - i * 0.028);
    }
  }, 4),
  splatFolk: effect(0.46, 0.044, (c, r) => {
    // A woolly puff, and a small round "boip" that slides up in surprise.
    thud(c, 0, 0.13, 126 + 22 * r(), 0.30);
    brush(c, r, 0, 0.21, 150, 1150, 1.2, 10);
    const hz = 232 + 44 * r();
    c.add(0.075, 0.25, (t) => {
      const phase = hz * (t + 1.8 * t * t);
      return 0.34 * (sine(phase) + 0.2 * sine(phase * 2)) * envelope(t, 0.25, 0.028, 0.11, 4);
    });
    for (let i = 0; i < 5; i++) brush(c, r, 0.2 + 0.16 * r(), 0.03 + 0.04 * r(), 380, 1400, 0.13);
  }, 3),
  shopBell: effect(0.92, 0.040, (c, r) => {
    // The little bell on its spring: one good ring, and two smaller ones as it settles.
    bell(c, 0, 0.82, 932, 0.72, 0.5);
    bell(c, 0.13, 0.66, 1174, 0.42, 0.34);
    bell(c, 0.29, 0.58, 932, 0.22, 0.3);
    brush(c, r, 0, 0.12, 300, 1300, 0.3);
  }),
  drip: effect(0.19, 0.022, (c, r) => {
    // A round "plip": the pitch of a small bubble rises as it closes.
    const hz = 520 + 170 * r();
    c.add(0.012, 0.15, (t) => 0.6 * sine(hz * (t + 3.4 * t * t)) * envelope(t, 0.15, 0.008, 0.07, 22));
    brush(c, r, 0, 0.05, 380, 1500, 0.16);
  }, 4),
  frost: effect(0.84, 0.034, (c, r) => {
    // Crisp and small: a few high grains, quickly, and a glassy note under them.
    for (let i = 0; i < 6; i++) bell(c, i * 0.052 + r() * 0.02, 0.24 + r() * 0.16, 1420 + i * 165 + r() * 90, 0.3, 0.18);
    bell(c, 0.05, 0.74, 1046, 0.34, 0.22);
    for (let i = 0; i < 8; i++) brush(c, r, r() * 0.4, 0.018 + r() * 0.02, 900, 2300, 0.36);
  }),
  fragment: effect(1.42, 0.053, (c, r) => {
    // A single irregular cluster of inharmonic partials, with a halo of snow.
    bell(c, 0, 1.36, 513, 0.81);
    bell(c, 0.024, 1.15, 781, 0.38, 0.59);
    bell(c, 0.068, 1.18, 1126, 0.23, 0.29);
    brush(c, r, 0.015, 1.33, 630, 2420, 0.54, 2.5);
  }),
  restoration: effect(3.62, 0.051, (c, r) => {
    for (let i = 0; i < 11; i++) {
      const at = i * 0.266 + r() * 0.135;
      bell(c, at, 0.64 + r() * 0.23, 300 + 37 * i + r() * 124, 0.31 + i * 0.035, 0.51);
      brush(c, r, at, 0.121, 190, 1270, 0.51);
    }
    brush(c, r, 0.18, 3.30, 370, 1540, 0.32, 0.15);
  }),
  lamp: effect(0.16, 0.021, (c, r) => {
    thud(c, 0, 0.117, 244, 0.26);
    brush(c, r, 0, 0.13, 190, 1040, 0.81);
  }, 3),
  present: effect(0.55, 0.042, (c, r) => {
    brush(c, r, 0, 0.26, 255, 1420, 0.67);
    bell(c, 0.051, 0.46, 582, 0.5, 0.33);
  }),
  candy: effect(0.29, 0.035, (c, r) => {
    thud(c, 0, 0.13, 321, 0.4);
    bell(c, 0.018, 0.25, 815, 0.37, 0.22);
    brush(c, r, 0.02, 0.19, 380, 1600, 0.48);
  }),
  wind: ambient(15, 0.026, (c, r) => cloud(c, r, true), true),
  hush: ambient(11, 0.011, (c, r) => cloud(c, r, false), true),
  lampHum: ambient(5, 0.010, (c, r) => {
    const noise = noiseBand(r, 55, 320);
    c.add(0, 5, (t) => (0.65 + 0.12 * sine(t * 0.83)) * (0.71 * sine(119 * t) + 0.16 * sine(238 * t)) + 0.19 * noise());
  }, true),
  windowHum: ambient(6, 0.008, (c, r) => {
    const noise = noiseBand(r, 56, 240);
    c.add(0, 6, (t) => 0.54 * sine(89 * t) + 0.17 * sine(179.4 * t) + 0.55 * noise());
  }, true),
  steam: ambient(7, 0.013, (c, r) => {
    const noise = noiseBand(r, 345, 1440);
    c.add(0, 7, (t) => noise() * (0.45 + 0.18 * sine(t * 0.68) + 0.16 * sine(t * 1.73)));
  }, true),
  fire: ambient(0.78, 0.015, (c, r) => {
    for (let i = 0; i < 7; i++) brush(c, r, r() * 0.63, 0.04 + r() * 0.08, 125, 950 + r() * 770, 0.55 + r() * 0.55);
  }),
  hearth: ambient(6, 0.030, (c, r) => {
    // A low breathing roar, with crackles and the odd snap of a log on top.
    const roar = noiseBand(r, 90, 420);
    c.add(0, 6, (t) => 0.3 * roar() * (0.78 + 0.22 * sine(t * 0.5 + 0.3 * sine(t * 0.33))));
    for (let i = 0; i < 46; i++) brush(c, r, r() * 5.9, 0.012 + r() * 0.03, 500, 1500 + r() * 800, 0.35 + r() * 0.55, 30);
    for (let i = 0; i < 5; i++) {
      const at = 0.3 + i * 1.1 + r() * 0.5;
      thud(c, at, 0.07, 210 + r() * 160, 0.16);
      brush(c, r, at, 0.06, 260, 1700, 1.5, 24);
    }
  }, true),
  clock: ambient(2.92, 0.027, (c, r) => {
    bell(c, 0, 2.88, 194, 0.77, 0.11);
    brush(c, r, 0.03, 1.3, 73, 505, 0.27);
  }),
  door: ambient(0.73, 0.025, (c, r) => {
    bell(c, 0, 0.69, 696, 0.75, 0.55);
    bell(c, 0.09, 0.49, 1028, 0.21, 0.37);
    brush(c, r, 0.035, 0.21, 170, 950, 0.28);
  }),
  sled: ambient(0.60, 0.021, (c, r) => {
    bell(c, 0, 0.39, 834, 0.53, 0.48);
    bell(c, 0.118, 0.43, 1207, 0.35, 0.45);
    brush(c, r, 0, 0.33, 310, 1540, 0.44);
  }),
  hover: ui(0.12, 0.009, (c, r) => {
    thud(c, 0, 0.1, 330, 0.24);
    brush(c, r, 0, 0.10, 320, 1380, 0.36);
  }),
  choose: ui(0.22, 0.017, (c, r) => {
    bell(c, 0, 0.19, 476, 0.54, 0.35);
    brush(c, r, 0, 0.15, 290, 1120, 0.29);
  }),
  back: ui(0.20, 0.014, (c, r) => {
    thud(c, 0, 0.17, 216, 0.29);
    brush(c, r, 0, 0.17, 190, 1050, 0.63);
  }),
  page: ui(0.39, 0.018, (c, r) => {
    brush(c, r, 0, 0.27, 470, 1520, 0.91, 2);
    brush(c, r, 0.15, 0.22, 110, 1150, 0.48, 3);
  }),
  parcelHum: ambient(1.84, 0.030, (c, r) => {
    // A spring turns in short bursts, with the dry chatter of its gears.
    const grain = noiseBand(r, 170, 920);
    c.add(0, 1.08, (t) => {
      const flutter = 0.76 + 0.24 * sine(23 * t);
      return envelope(t, 1.08, 0.1, 0.28) * flutter *
        (0.32 * sine(137 * t) + 0.34 * sine(276 * t) + 0.93 * grain());
    });
  }, true),
} as const;

export type SoundId = keyof typeof sounds;
export const soundIds = Object.keys(sounds) as SoundId[];

export function buildBank(context: BaseAudioContext): Readonly<Record<SoundId, readonly AudioBuffer[]>> {
  const bank = {} as Record<SoundId, AudioBuffer[]>;
  for (let i = 0; i < soundIds.length; i++) {
    const id = soundIds[i];
    const recipe = sounds[id];
    bank[id] = [];
    for (let variant = 0; variant < recipe.variants; variant++) {
      const clip = new Clip(recipe.seconds, recipe.loop);
      recipe.build(clip, seeded(1 + i * 62171 + variant * 3631));
      const samples = clip.finish(recipe.peak);
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      bank[id].push(buffer);
    }
  }
  return bank;
}
