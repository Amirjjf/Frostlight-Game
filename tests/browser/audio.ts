import type { Page } from '@playwright/test';
import { sounds, type SoundId } from '../../src/audio/sounds';

declare global {
  interface Window {
    audioProbe: { sources: number[]; targets: number[]; music: number[]; running: boolean };
  }
}

/** Record the browser's real Web Audio calls, leaving the mixer and audio graph running. */
export async function watchAudio(page: Page) {
  await page.addInitScript(() => {
    let context: BaseAudioContext | undefined;
    window.audioProbe = { sources: [], targets: [], music: [], get running() { return context?.state === 'running'; } };
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
      start.apply(this, args);
      context = this.context;
      if (this.buffer && !this.loop) window.audioProbe.sources.push(Math.round(this.buffer.duration * 1000));
    };
    const setTarget = AudioParam.prototype.setTargetAtTime;
    AudioParam.prototype.setTargetAtTime = function (value, at, seconds) {
      // These are the master volume and world pause ramp times in the live mixer.
      if (seconds === 0.025 || seconds === 0.093) window.audioProbe.targets.push(value);
      if (seconds === 0.24) window.audioProbe.music.push(value);
      return setTarget.call(this, value, at, seconds);
    };
  });
}

export const heard = (page: Page, ...ids: SoundId[]) => page.evaluate((durations) =>
  window.audioProbe.sources.filter((ms) => durations.includes(ms)).length,
ids.map((id) => Math.round(sounds[id].seconds * 1000)));

export const audioTargets = (page: Page) => page.evaluate(() => window.audioProbe.targets);
