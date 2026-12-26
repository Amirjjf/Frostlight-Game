/** A small music box in the background. The game has no recorded music: a few plucked tones play the score live. */
import { Clip, envelope, SAMPLE_RATE, seeded, sine } from './dsp';
import { TUNES, type Tune } from './score';

/** Tones are drawn at these pitches, and stretched by at most half an octave to the others. */
const DRAWN = [60, 70, 81] as const;
const RING = 3.4;
/** Keeps it under steps, voices and wind. */
const PEAK = 0.017;
/** Notes are ordered this far ahead, so a slow frame does not make it stumble. */
const AHEAD = 0.7;
const FIRST_NOTE = 2.5;

const hertz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

/** A steel tine: a pure tone, two soft overtones, and the bright tick of the pin letting go. */
function tine(pitch: number): Float32Array<ArrayBuffer> {
  const clip = new Clip(RING, false);
  const hz = hertz(pitch);
  const fade = 1.25 * (hz / 520) ** 0.35;
  clip.add(0, RING, (t) => envelope(t, RING, 0.0035, 0.5) * (
    sine(hz * t) * Math.exp(-fade * t)
    + 0.2 * sine(hz * 2.003 * t) * Math.exp(-2.6 * fade * t)
    + 0.09 * sine(hz * 3.01 * t) * Math.exp(-4.5 * fade * t)
    + 0.1 * sine(hz * 6.27 * t) * Math.exp(-26 * t)));
  return clip.finish(PEAK);
}

export class MusicBox {
  private readonly tones: AudioBuffer[];
  private readonly random = seeded(1224);
  private tune = 0;
  private note = 0;
  /** When the current tune began, on the clock of the audio context. */
  private began = -1;
  /** Where it stood when it last fell silent. */
  private held = 0;

  constructor(private readonly context: BaseAudioContext, private readonly out: AudioNode, private readonly tunes: readonly Tune[] = TUNES) {
    this.tones = DRAWN.map((pitch) => {
      const samples = tine(pitch);
      const buffer = context.createBuffer(1, samples.length, SAMPLE_RATE);
      buffer.copyToChannel(samples, 0);
      return buffer;
    });
  }

  /** Starts over with the first tune. */
  reset(): void {
    this.tune = this.note = this.held = 0;
    this.began = -1;
  }

  /** Call it every frame. While it is not `playing`, the last notes ring out, and later it goes on from there. */
  update(playing: boolean, now = this.context.currentTime): void {
    if (!playing) {
      if (this.began >= 0) this.held = this.reached();
      this.began = -1;
      return;
    }
    if (this.began < 0) this.began = now + (this.held ? 0.4 : FIRST_NOTE) - this.held;
    // After a pause of the page itself, such as a hidden tab, go on instead of catching up.
    if (this.began + this.reached() < now) this.began = now + 0.4 - this.reached();
    while (this.began + this.reached() < now + AHEAD) {
      const { notes, seconds } = this.tunes[this.tune]!;
      if (this.note < notes.length) {
        const { at, pitch, gain } = notes[this.note++]!;
        this.pluck(pitch, gain * (0.92 + 0.08 * this.random()), this.began + at + 0.012 * this.random());
      } else {
        this.began += seconds;
        this.note = 0;
        this.tune = (this.tune + 1) % this.tunes.length;
      }
    }
  }

  /** Seconds into the tune of what comes next: a note, or the next tune. */
  private reached(): number {
    const { notes, seconds } = this.tunes[this.tune]!;
    return notes[this.note]?.at ?? seconds;
  }

  private pluck(pitch: number, gain: number, when: number): void {
    let nearest = 0;
    for (let i = 1; i < DRAWN.length; i++) if (Math.abs(DRAWN[i]! - pitch) < Math.abs(DRAWN[nearest]! - pitch)) nearest = i;
    const source = this.context.createBufferSource();
    const level = this.context.createGain();
    source.buffer = this.tones[nearest]!;
    source.playbackRate.value = 2 ** ((pitch - DRAWN[nearest]!) / 12);
    level.gain.value = gain;
    source.connect(level).connect(this.out);
    source.onended = () => { source.disconnect(); level.disconnect(); };
    source.start(when);
  }
}
