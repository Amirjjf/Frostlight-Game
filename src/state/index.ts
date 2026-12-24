import { createStore } from 'zustand/vanilla';
import type { Phase, SaveData, Settings } from '../contracts';
import { PIP } from '../character/looks';

// Minimal store. Task U1 adds persistence, validation and migration.
export interface GameState {
  phase: Phase;
  settings: Settings;
  save: SaveData;
  resetSave(): SaveData;
}

export function newSave(): SaveData {
  const quest = (status: 'locked' | 'available') => ({ status, step: 0, flags: {} });
  return {
    version: 1,
    quests: { parcels: quest('available'), market: quest('available'), snowballs: quest('available'), ice: quest('available'), star: quest('locked') },
    presents: [], candy: [], unlocked: [], look: PIP, finished: false, position: [0, 0, 88],
  };
}

export function loadSave(json: string): SaveData {
  return JSON.parse(json) as SaveData;
}

export const gameStore = createStore<GameState>((set) => ({
  phase: 'loading',
  settings: { quality: 'high', mouseSensitivity: 1, invertY: false, reducedMotion: false },
  save: newSave(),
  resetSave() {
    const save = newSave();
    set({ save });
    return save;
  },
}));
