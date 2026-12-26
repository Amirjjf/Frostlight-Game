import { Mixer } from '../mixer';
import { MusicBox } from '../music';
import { TUNES } from '../score';
import { buildBank, soundIds, sounds, type SoundId } from '../sounds';
import { measure, wav } from './measure';

const RATE = 48_000;
const LOOPS = ['wind', 'hush', 'lampHum', 'windowHum', 'steam'] as const;
const offline = (seconds: number) => new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
const volume = { volume: 1 };
const musicSeconds = Math.ceil(TUNES.reduce((sum, { seconds }) => sum + seconds, 4));

function scene(mixer: Mixer) {
  mixer.loop('wind', 0.72, -0.15, 0.05);
  mixer.loop('hush', 0.79, 0.18, 0.05);
  mixer.loop('lampHum', 0.69, -0.5, 0.3);
  mixer.loop('windowHum', 0.55, 0.54, 0.9);
  mixer.loop('steam', 0.45, 0.34, 1.65);
  mixer.play('clock', 0.43, -0.38, 1, 0, 0.37);
  mixer.play('snow', 0.86, 0.22, 0.96, 0, 0.60);
  mixer.play('cobble', 0.83, 0.22, 1, 2, 0.98);
  mixer.play('door', 0.59, 0.72, 0.98, 0, 1.20);
  mixer.play('jump', 0.89, 0.24, 1, 0, 1.37);
  mixer.play('land', 0.94, 0.24, 1, 2, 1.94);
  mixer.play('mumble', 0.69, -0.45, 0.81, 0, 2.22);
  mixer.play('page', 0.94, 0, 1, 0, 2.55);
  mixer.play('present', 0.81, 0.18, 1, 0, 2.86);
  mixer.play('fragment', 1, 0, 1, 0, 3.19);
  mixer.play('restoration', 0.87, 0, 0.93, 0, 3.35);
  for (const id of LOOPS) mixer.loop(id, 0, 0, 7.18);
}

/** Both tunes, alone or over a walk through the wind. */
function musicBox(mixer: Mixer, context: BaseAudioContext, walk: boolean) {
  const music = new MusicBox(context, mixer.music);
  for (let now = 0; now < musicSeconds - 5; now += 0.25) music.update(true, now);
  if (!walk) return;
  mixer.loop('wind', 0.72, -0.15, 0.05);
  mixer.loop('hush', 0.79, 0.18, 0.05);
  for (let at = 1; at < musicSeconds - 2; at += 0.55) mixer.play('snow', 0.86, 0, 1, Math.floor(at * 7) % 4, at);
  for (const id of ['wind', 'hush'] as const) mixer.loop(id, 0, 0, musicSeconds - 1.5);
}

function stress(mixer: Mixer) {
  const at = 0.38;
  for (const id of LOOPS) mixer.loop(id, 1, 1, 0.075);
  for (let i = 0; i < 6; i++) {
    if (!mixer.play('land', 1, 1, 1, 0, at)) throw new Error('Effect pool exhausted early');
  }
  if (mixer.play('land', 1, 1, 1, 0, at)) throw new Error('Story reservation failed');
  if (!mixer.play('fragment', 1, 1, 1, 0, at) || !mixer.play('restoration', 1, 1, 1, 0, at)) {
    throw new Error('Story cues could not play on a full effects bus');
  }
  if (mixer.play('fragment', 1, 1, 1, 0, at)) throw new Error('Story voice limit exceeded');
  for (let i = 0; i < 3; i++) {
    if (!mixer.play('clock', 1, 1, 1, 0, at)) throw new Error('Ambience pool exhausted early');
  }
  if (mixer.play('clock', 1, 1, 1, 0, at)) throw new Error('Ambience voice limit exceeded');
  for (let i = 0; i < 2; i++) {
    if (!mixer.play('page', 1, 1, 1, 0, at)) throw new Error('Interface pool exhausted early');
  }
  if (mixer.play('page', 1, 1, 1, 0, at)) throw new Error('Interface voice limit exceeded');
  for (const id of LOOPS) mixer.loop(id, 0, 1, 3.16);
}

async function review() {
  const bank = buildBank(offline(0.1));
  const clips: {
    id: SoundId | 'street-mix' | 'stress-mix' | 'music' | 'music-walk';
    variant: number; bus: string; stats: ReturnType<typeof measure>; audio?: string; loopJump?: number;
  }[] = [];
  for (const id of soundIds) {
    const { variants, loop, bus } = sounds[id];
    for (let variant = 0; variant < variants; variant++) {
      const clip = bank[id][variant];
      const seconds = loop ? Math.min(clip.duration, 9.5) + 1.1 : clip.duration + 0.28;
      const context = offline(seconds);
      const mixer = new Mixer(context, volume, false, false, bank);
      if (loop) {
        mixer.loop(id, 1, 0, 0.08);
        mixer.loop(id, 0, 0, seconds - 0.98);
      } else {
        mixer.play(id, 1, 0, 1, variant, 0.03);
      }
      const rendered = await context.startRendering();
      const samples = clip.getChannelData(0);
      clips.push({
        id, variant, bus, stats: measure(rendered),
        audio: variant === 0 ? wav(rendered) : undefined,
        loopJump: loop ? Math.abs(samples[0] - samples[samples.length - 1]) : undefined,
      });
      mixer.dispose();
    }
  }
  for (const [id, seconds, arrange] of [
    ['street-mix', 8.22, scene], ['stress-mix', 4.2, stress],
    ['music', musicSeconds, (mixer: Mixer, context: BaseAudioContext) => musicBox(mixer, context, false)],
    ['music-walk', musicSeconds, (mixer: Mixer, context: BaseAudioContext) => musicBox(mixer, context, true)],
  ] as const) {
    const context = offline(seconds);
    const mixer = new Mixer(context, volume, false, false, bank);
    arrange(mixer, context);
    const rendered = await context.startRendering();
    clips.push({ id, variant: 0, bus: 'master', stats: measure(rendered), audio: wav(rendered) });
    mixer.dispose();
  }
  return { rate: RATE, clips };
}

Object.assign(window, { reviewFrostlightAudio: review });
