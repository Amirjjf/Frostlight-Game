import { DEFAULT_MUSIC, DEFAULT_VOLUME } from '../state/settings';
import type { Settings } from '../contracts';
import { clamp } from './dsp';
import { buildBank, sounds, type Bus, type SoundId } from './sounds';

const LIMIT = { effects: 8, ambience: 10, interface: 2 } as const;
const MASTER_TRIM = 0.95;
const WORLD_PAUSED = 0.16;
const REFLECTIONS = [
  [0.023, 0.024, 0.010], [0.039, 0.013, -0.020],
  [0.064, -0.011, 0.016], [0.095, 0.007, 0.011], [0.136, 0.004, -0.005],
] as const;

export type AudioSettings = Pick<Settings, 'volume' | 'muted' | 'music'>;

function setSoft(param: AudioParam, value: number, when: number, seconds: number) {
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(when);
  else param.cancelScheduledValues(when);
  param.setTargetAtTime(value, when, seconds);
}

function level(settings: AudioSettings) {
  const volume = settings.volume ?? DEFAULT_VOLUME;
  return MASTER_TRIM * (settings.muted ? 0 : clamp(Number.isFinite(volume) ? volume : DEFAULT_VOLUME) ** 2);
}

const musicLevel = ({ music = DEFAULT_MUSIC }: AudioSettings) => clamp(Number.isFinite(music) ? music : DEFAULT_MUSIC) ** 2;

class Voice {
  readonly pan: StereoPannerNode;
  readonly gain: GainNode;
  source: AudioBufferSourceNode | null = null;
  targetPan = 0;
  targetGain = 0;

  constructor(context: BaseAudioContext, bus: GainNode) {
    this.pan = context.createStereoPanner();
    this.gain = context.createGain();
    this.pan.connect(this.gain).connect(bus);
  }

  stop() {
    const source = this.source;
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
    this.source = null;
  }

  mix(gain: number, pan: number, when: number) {
    if (Math.abs(gain - this.targetGain) > 0.001) {
      this.targetGain = gain;
      setSoft(this.gain.gain, gain, when, 0.085);
    }
    if (Math.abs(pan - this.targetPan) > 0.004) {
      this.targetPan = pan;
      setSoft(this.pan.pan, pan, when, 0.082);
    }
  }
}

/** Source peaks and fixed pool sizes leave headroom even if all voices align in one channel.
 * The room adds at most 6.2% per channel, and the master trims another 5%.
 */
export class Mixer {
  private readonly master: GainNode;
  private readonly visibility: GainNode;
  private readonly world: GainNode;
  private readonly room: ConvolverNode;
  private readonly buses: Record<Bus, GainNode>;
  private readonly voices: Record<Bus, Voice[]>;
  private readonly loops = new Map<SoundId, Voice>();
  private readonly bank: ReturnType<typeof buildBank>;
  /** Where the music box plays. */
  readonly music: GainNode;
  private masterGain: number;
  private musicGain: number;
  private musicDuck = 0;
  private disposed = false;

  constructor(
    private readonly context: BaseAudioContext,
    settings: AudioSettings,
    hidden: boolean,
    paused: boolean,
    bank = buildBank(context),
  ) {
    this.master = context.createGain();
    this.visibility = context.createGain();
    this.world = context.createGain();
    this.room = context.createConvolver();
    this.masterGain = this.master.gain.value = level(settings);
    this.visibility.gain.value = hidden ? 0 : 1;
    this.world.gain.value = paused ? WORLD_PAUSED : 1;
    this.master.connect(this.visibility).connect(context.destination);
    this.world.connect(this.master);
    const reflecting = context.createBuffer(2, Math.ceil(context.sampleRate * 0.15), context.sampleRate);
    for (const [seconds, left, right] of REFLECTIONS) {
      const sample = Math.round(seconds * context.sampleRate);
      reflecting.getChannelData(0)[sample] = left;
      reflecting.getChannelData(1)[sample] = right;
    }
    this.room.normalize = false;
    this.room.buffer = reflecting;
    this.room.connect(this.world);
    this.buses = { effects: context.createGain(), ambience: context.createGain(), interface: context.createGain() };
    for (const bus of [this.buses.effects, this.buses.ambience]) {
      bus.connect(this.world);
      bus.connect(this.room);
    }
    this.buses.interface.connect(this.master);
    this.music = context.createGain();
    this.musicGain = this.music.gain.value = musicLevel(settings);
    this.music.connect(this.world);
    this.music.connect(this.room);
    this.voices = {
      effects: Array.from({ length: LIMIT.effects }, () => new Voice(context, this.buses.effects)),
      ambience: Array.from({ length: LIMIT.ambience }, () => new Voice(context, this.buses.ambience)),
      interface: Array.from({ length: LIMIT.interface }, () => new Voice(context, this.buses.interface)),
    };
    this.bank = bank;
    for (const id of ['wind', 'hush', 'lampHum', 'windowHum', 'steam', 'hearth', 'parcelHum'] as const) {
      const voice = this.voices.ambience[this.loops.size]!;
      this.loops.set(id, voice);
      this.start(voice, id, 0, 0, 1, 0, context.currentTime);
    }
  }

  settings(settings: AudioSettings) {
    const music = musicLevel(settings);
    if (music !== this.musicGain) {
      this.musicGain = music;
      setSoft(this.music.gain, music * (1 - this.musicDuck), this.context.currentTime, 0.025);
    }
    const next = level(settings);
    if (next === this.masterGain) return;
    this.masterGain = next;
    setSoft(this.master.gain, next, this.context.currentTime, 0.025);
  }

  hidden(hidden: boolean) {
    setSoft(this.visibility.gain, hidden ? 0 : 1, this.context.currentTime, 0.066);
  }

  pause(paused: boolean) {
    setSoft(this.world.gain, paused ? WORLD_PAUSED : 1, this.context.currentTime, 0.093);
  }

  duckMusic(amount: number) {
    if (Math.abs(amount - this.musicDuck) < 0.002 && amount !== 0) return;
    if (amount === this.musicDuck) return;
    this.musicDuck = amount;
    setSoft(this.music.gain, this.musicGain * (1 - amount), this.context.currentTime, 0.24);
  }

  loop(id: SoundId, gain: number, pan = 0, when = this.context.currentTime) {
    this.loops.get(id)?.mix(clamp(gain), clamp(pan, -1, 1), when);
  }

  play(id: SoundId, gain = 1, pan = 0, rate = 1, variant = 0, when = this.context.currentTime) {
    if (this.disposed || gain <= 0 || sounds[id].loop) return false;
    const { bus } = sounds[id];
    const voices = this.voices[bus];
    const story = id === 'fragment' || id === 'restoration';
    const limit = bus === 'effects' && !story ? voices.length - 2 : voices.length;
    // Reserve room for story cues during simultaneous footfalls, dialogue and lamps.
    const first = bus === 'ambience' ? this.loops.size : story ? limit - 2 : 0;
    for (let i = first; i < limit; i++) {
      if (voices[i].source) continue;
      this.start(voices[i], id, gain, pan, rate, variant, when);
      return true;
    }
    return false;
  }

  private start(voice: Voice, id: SoundId, gain: number, pan: number, rate: number, variant: number, when: number) {
    const source = this.context.createBufferSource();
    const choices = this.bank[id];
    source.buffer = choices[variant % choices.length]!;
    source.loop = sounds[id].loop;
    source.playbackRate.value = rate;
    voice.targetPan = voice.pan.pan.value = clamp(pan, -1, 1);
    voice.targetGain = voice.gain.gain.value = clamp(gain);
    voice.source = source;
    source.connect(voice.pan);
    source.onended = () => {
      source.disconnect();
      voice.source = null;
    };
    source.start(when);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const pool of Object.values(this.voices)) {
      for (const voice of pool) {
        voice.stop();
        voice.pan.disconnect();
        voice.gain.disconnect();
      }
    }
    this.loops.clear();
    for (const bus of Object.values(this.buses)) bus.disconnect();
    this.music.disconnect();
    this.room.buffer = null;
    this.room.disconnect();
    this.world.disconnect();
    this.visibility.disconnect();
    this.master.disconnect();
  }
}
