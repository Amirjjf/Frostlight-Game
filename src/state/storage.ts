/** localStorage behind a guard: it can be missing, blocked (throws on access) or full (throws on write). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const SAVE_KEY = 'frostlight.save';
/** Unreadable save data is copied here before anything can overwrite it. */
export const BROKEN_SAVE_KEY = 'frostlight.save.broken';
export const SETTINGS_KEY = 'frostlight.settings';
/** Seconds played on the saved journey, kept beside the save. */
export const PLAYED_KEY = 'frostlight.played';

export function browserStorage(): KeyValueStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readKey(storage: KeyValueStore | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** False when the value could not be stored. */
export function writeKey(storage: KeyValueStore | null, key: string, value: string): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}
