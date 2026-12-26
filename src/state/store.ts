import { createStore } from 'zustand/vanilla';
import type { Phase, SaveData, Settings } from '../contracts';
import type { QuestSummary } from './progress';
import { newSave, parseSave } from './save';
import { defaultSettings, parseSettings, readSettings, serializeSettings } from './settings';
import { BROKEN_SAVE_KEY, type KeyValueStore, PLAYED_KEY, readKey, SAVE_KEY, SETTINGS_KEY, writeKey } from './storage';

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
  /** False once the browser has refused to store the game. It still runs. */
  saveOk: boolean;
  /** The same for the settings, which says nothing about the game. */
  settingsOk: boolean;
  /** Another tab has written the save, and the player has not yet carried on from it here. */
  movedOn: boolean;
  prompt: PromptInfo | null;
  /** Set by the quest module. Null shows the default for the current save. */
  questSummary: QuestSummary | null;
  /** Replaces the save with a new game and stores it, over anything another tab left there. */
  resetSave(): SaveData;
  /** Applies a change and stores it, along with the save sources while a game is running. */
  updateSave(change: (save: SaveData) => SaveData): void;
  /** Collects from the save sources and stores. Does nothing outside a running game. */
  autosave(): boolean;
  /** Looks for a save written by another tab. A running game keeps its own, but no longer stores it. */
  sync(): void;
  addSaveSource(source: SaveSource): () => void;
  /** Counts time played. Stored with the next save, and no listener hears of it. */
  addPlayTime(seconds: number): void;
  playedSeconds(): number;
  updateSettings(patch: Partial<Settings>): Settings;
  setPrompt(prompt: PromptInfo | null): void;
  setQuestSummary(summary: QuestSummary | null): void;
}

export function createGameStore(storage: KeyValueStore | null, reducedMotion = false) {
  const stored = readKey(storage, SAVE_KEY);
  const loaded = parseSave(stored);
  if (stored !== null && !loaded) writeKey(storage, BROKEN_SAVE_KEY, stored);
  const sources = new Set<SaveSource>();

  const readPlayed = () => {
    const seconds = Number(readKey(storage, PLAYED_KEY));
    return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  };

  return createStore<GameState>((set, get, api) => {
    // The stored text this tab's save was read from or last written as. It serves as the revision.
    let known = stored;
    let played = readPlayed();
    /** The time as last written, so that nothing is stored over again. */
    let kept = Math.round(played);
    /** True when another tab has written since, so writing now would undo its progress. */
    const behind = (current: string | null) => current !== null && current !== known;
    const running = () => get().phase !== 'loading' && get().phase !== 'menu';

    /** The save, brought up to date with what only the running game knows. */
    const snapshot = () => {
      let next = get().save;
      if (!running()) return next;
      for (const source of sources) {
        try {
          next = { ...next, ...source() };
        } catch (error) {
          console.warn('A save source failed', error);
        }
      }
      return next;
    };

    /** Stores the save unless it is already there, or another tab has moved on. */
    const write = (save: SaveData) => {
      const current = readKey(storage, SAVE_KEY);
      if (behind(current)) {
        set({ save, hasSave: true, movedOn: true });
        return false;
      }
      const next = JSON.stringify(save);
      const saveOk = next === current || writeKey(storage, SAVE_KEY, next);
      if (saveOk) {
        known = next;
        const seconds = Math.round(played);
        if (seconds !== kept && writeKey(storage, PLAYED_KEY, String(seconds))) kept = seconds;
      }
      set({ save, hasSave: true, saveOk });
      return saveOk;
    };

    api.subscribe((state, before) => {
      if (state.phase === before.phase) return;
      if (state.phase === 'menu') get().sync();
      // Leaving the menu with the newest save in hand, so there is nothing left to say.
      else if (before.phase === 'menu' && !behind(readKey(storage, SAVE_KEY))) set({ movedOn: false });
    });

    return {
      phase: 'loading',
      settings: parseSettings(readKey(storage, SETTINGS_KEY), defaultSettings(reducedMotion)),
      save: loaded ?? newSave(),
      hasSave: loaded !== null,
      saveOk: storage !== null,
      settingsOk: storage !== null,
      movedOn: false,
      prompt: null,
      questSummary: null,

      resetSave() {
        const save = newSave();
        // The player chose to replace the journey, whichever tab wrote it last.
        known = readKey(storage, SAVE_KEY);
        played = 0;
        set({ prompt: null, questSummary: null, movedOn: false });
        write(save);
        return save;
      },

      updateSave(change) {
        write(change(snapshot()));
      },

      autosave() {
        return running() && write(snapshot());
      },

      sync() {
        const current = readKey(storage, SAVE_KEY);
        if (!behind(current)) return;
        // Only the menu can swap saves. Data this build cannot read is left where it is.
        const newer = running() ? null : parseSave(current);
        if (!newer) {
          set({ movedOn: true });
          return;
        }
        known = current;
        played = readPlayed();
        kept = Math.round(played);
        set({ save: newer, hasSave: true, movedOn: true, prompt: null, questSummary: null });
      },

      addSaveSource(source) {
        sources.add(source);
        return () => void sources.delete(source);
      },

      addPlayTime(seconds) {
        played += seconds;
      },

      playedSeconds: () => played,

      updateSettings(patch) {
        const current = get().settings;
        const settings = readSettings({ ...current, ...patch }, current);
        set({ settings, settingsOk: writeKey(storage, SETTINGS_KEY, serializeSettings(settings)) });
        return settings;
      },

      setPrompt: (prompt) => set({ prompt }),
      setQuestSummary: (questSummary) => set({ questSummary }),
    };
  });
}

export type GameStore = ReturnType<typeof createGameStore>;
