import { createStore } from 'zustand/vanilla';
import type { Phase, SaveData, Settings } from '../contracts';
import type { QuestSummary } from './progress';
import { newSave, parseSave } from './save';
import { defaultSettings, parseSettings, readSettings, serializeSettings } from './settings';
import { BROKEN_SAVE_KEY, type KeyValueStore, readKey, SAVE_KEY, SETTINGS_KEY, writeKey } from './storage';

export interface PromptInfo {
  id: string;
  text: string;
}

/** Supplies the parts of the save that only the running game knows, such as where Pip stands. */
export type SaveSource = () => Partial<SaveData>;

export interface GameState {
  phase: Phase;
  settings: Settings;
  save: SaveData;
  /** A game can be continued. The menu hides "Continue" otherwise. */
  hasSave: boolean;
  /** False once the browser has refused to store something. The game still runs. */
  storageOk: boolean;
  prompt: PromptInfo | null;
  /** Set by the quest module. Null shows the default for the current save. */
  questSummary: QuestSummary | null;
  /** Replaces the save with a new game and stores it. */
  resetSave(): SaveData;
  /** Applies a change to the save and stores it. */
  updateSave(change: (save: SaveData) => SaveData): void;
  /** Collects from the save sources and stores. Does nothing outside a running game. */
  autosave(): boolean;
  addSaveSource(source: SaveSource): () => void;
  updateSettings(patch: Partial<Settings>): Settings;
  setPrompt(prompt: PromptInfo | null): void;
  setQuestSummary(summary: QuestSummary | null): void;
}

export function createGameStore(storage: KeyValueStore | null, reducedMotion = false) {
  const stored = readKey(storage, SAVE_KEY);
  const loaded = parseSave(stored);
  if (stored !== null && !loaded) writeKey(storage, BROKEN_SAVE_KEY, stored);
  const sources = new Set<SaveSource>();

  return createStore<GameState>((set, get) => {
    const write = (save: SaveData) => {
      const written = writeKey(storage, SAVE_KEY, JSON.stringify(save));
      set({ save, hasSave: true, storageOk: written });
      return written;
    };

    return {
      phase: 'loading',
      settings: parseSettings(readKey(storage, SETTINGS_KEY), defaultSettings(reducedMotion)),
      save: loaded ?? newSave(),
      hasSave: loaded !== null,
      storageOk: storage !== null,
      prompt: null,
      questSummary: null,

      resetSave() {
        const save = newSave();
        set({ prompt: null, questSummary: null });
        write(save);
        return save;
      },

      updateSave(change) {
        write(change(get().save));
      },

      autosave() {
        const { phase, save } = get();
        if (phase === 'loading' || phase === 'menu') return false;
        let next = save;
        for (const source of sources) {
          try {
            next = { ...next, ...source() };
          } catch (error) {
            console.warn('A save source failed', error);
          }
        }
        return write(next);
      },

      addSaveSource(source) {
        sources.add(source);
        return () => void sources.delete(source);
      },

      updateSettings(patch) {
        const current = get().settings;
        const settings = readSettings({ ...current, ...patch }, current);
        set({ settings, storageOk: writeKey(storage, SETTINGS_KEY, serializeSettings(settings)) });
        return settings;
      },

      setPrompt: (prompt) => set({ prompt }),
      setQuestSummary: (questSummary) => set({ questSummary }),
    };
  });
}

export type GameStore = ReturnType<typeof createGameStore>;
