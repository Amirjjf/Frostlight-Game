import { describe, expect, test } from 'vitest';
import { MusicBox } from './music';
import { pitchOf, TUNES, type Tune } from './score';

/** Remembers when which tone starts, instead of playing it. */
function bench(tunes?: readonly Tune[]) {
  const started: number[] = [];
  const node = () => ({ connect: (next: unknown) => next, disconnect() {}, gain: { value: 1 } });
  const context = {
    currentTime: 0,
    createBuffer: () => ({ copyToChannel() {} }),
    createGain: node,
    createBufferSource: () => ({ ...node(), playbackRate: { value: 1 }, start: (when: number) => started.push(when) }),
  } as unknown as BaseAudioContext;
  const box = new MusicBox(context, node() as unknown as AudioNode, tunes);
  const run = (from: number, to: number, playing = true) => { for (let now = from; now < to; now += 1 / 60) box.update(playing, now); };
  return { box, started, run };
}

describe('the music box', () => {
  test('its tunes stay in the range of a small music box, and leave quiet between them', () => {
    expect(pitchOf('C4')).toBe(60);
    expect(pitchOf('Bb4')).toBe(70);
    for (const { notes, seconds } of TUNES) {
      expect(notes.length).toBeGreaterThan(80);
      const last = notes.at(-1)!.at;
      expect(seconds - last).toBeGreaterThan(8);
      expect(seconds).toBeLessThan(90);
      for (const { at, pitch, gain } of notes) {
        expect(at).toBeGreaterThanOrEqual(0);
        expect(pitch).toBeGreaterThanOrEqual(60);
        expect(pitch).toBeLessThanOrEqual(90);
        expect(gain).toBeLessThanOrEqual(1);
      }
    }
  });

  test('plays every note once, in time, and begins again after the last tune', () => {
    const { started, run } = bench();
    const lap = TUNES.reduce((sum, { seconds }) => sum + seconds, 0);
    run(0, lap + 2);
    const notes = TUNES.reduce((sum, tune) => sum + tune.notes.length, 0);
    expect(started.length).toBeGreaterThanOrEqual(notes);
    expect(started.length).toBeLessThan(notes + 6);
    expect(started[0]).toBeGreaterThan(2);
    expect(started.slice(1).every((when, i) => when >= started[i]! - 0.013)).toBe(true);
  });

  test('falls silent in a pause and goes on where it was, without catching up', () => {
    const notes = Array.from({ length: 40 }, (_, at) => ({ at, pitch: 72, gain: 1 }));
    const { box, started, run } = bench([{ notes, seconds: 60 }]);
    run(0, 10);
    const before = started.length;
    run(10, 30, false);
    expect(started).toHaveLength(before);
    run(30, 35);
    expect(started.length - before).toBeGreaterThanOrEqual(5);
    expect(started.length - before).toBeLessThanOrEqual(7);
    expect(started[before]!).toBeGreaterThan(30);
    // A hidden tab draws no frames at all.
    const shown = started.length;
    run(100, 100.1);
    expect(started.length - shown).toBeLessThanOrEqual(1);
    expect(started.slice(shown).every((when) => when > 100)).toBe(true);
    box.reset();
    const again = started.length;
    run(200, 202);
    expect(started).toHaveLength(again + (started.length > again ? 1 : 0));
  });
});
