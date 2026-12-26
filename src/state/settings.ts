import type { QualityLevel, Settings } from '../contracts';
import { flag, numberIn, oneOf, parseObject } from './validate';

export const QUALITY_LEVELS: readonly QualityLevel[] = ['low', 'medium', 'high', 'ultra'];
export const SENSITIVITY = { min: 0.2, max: 3, step: 0.1 } as const;
export const AUDIO_VOLUME = { min: 0, max: 1, step: 0.01 } as const;
export const DEFAULT_VOLUME = 0.85;
export const DEFAULT_MUSIC = 0.7;

export function defaultSettings(reducedMotion = false): Settings {
  return { quality: 'high', mouseSensitivity: 1, invertY: false, reducedMotion, volume: DEFAULT_VOLUME, muted: false, music: DEFAULT_MUSIC };
}

/** True when the operating system asks for less movement. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Keeps every readable field, so one broken value does not reset the others. */
export function readSettings(value: object | null, fallback: Settings): Settings {
  const data = (value ?? {}) as Record<string, unknown>;
  return {
    quality: oneOf(data.quality, QUALITY_LEVELS, fallback.quality),
    mouseSensitivity: numberIn(data.mouseSensitivity, SENSITIVITY.min, SENSITIVITY.max, fallback.mouseSensitivity),
    invertY: flag(data.invertY, fallback.invertY),
    reducedMotion: flag(data.reducedMotion, fallback.reducedMotion),
    volume: numberIn(data.volume, AUDIO_VOLUME.min, AUDIO_VOLUME.max, fallback.volume ?? DEFAULT_VOLUME),
    muted: flag(data.muted, fallback.muted ?? false),
    music: numberIn(data.music, AUDIO_VOLUME.min, AUDIO_VOLUME.max, fallback.music ?? DEFAULT_MUSIC),
  };
}

export function parseSettings(json: string | null, fallback: Settings): Settings {
  return readSettings(parseObject(json), fallback);
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify({ version: 1, ...settings });
}
