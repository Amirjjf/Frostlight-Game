import { describe, expect, test } from 'vitest';
import { createEventBus } from '../core/events';
import { bindGameEvents } from './bindings';
import { countProgress, defaultSummary } from './progress';
import { loadSave, newSave, parseSave, START_POSITION } from './save';
import { defaultSettings, parseSettings, serializeSettings } from './settings';
import { BROKEN_SAVE_KEY, type KeyValueStore, SAVE_KEY, SETTINGS_KEY } from './storage';
import { createGameStore } from './store';

function memory(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

const throwing: KeyValueStore = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
};

describe('save data', () => {
  test('a new save survives a round trip', () => {
    expect(parseSave(JSON.stringify(newSave()))).toEqual(newSave());
  });

  test.each(['', 'not json', '{"version":1', 'null', '42', '"text"', '[]', '{}', '{"version":1}', '{"version":1,"quests":[]}'])(
    'rejects broken data %j',
    (json) => {
      expect(parseSave(json)).toBeNull();
      expect(loadSave(json)).toEqual(newSave());
    },
  );

  test('does not guess at data from a newer build', () => {
    expect(parseSave(JSON.stringify({ ...newSave(), version: 2 }))).toBeNull();
    expect(parseSave(JSON.stringify({ ...newSave(), version: '1' }))).toBeNull();
  });

  test('upgrades an unversioned save and fills the missing fields', () => {
    const save = parseSave(JSON.stringify({ quests: { parcels: { status: 'done', step: 3, flags: { door1: true } } }, candy: ['c1'] }));
    expect(save?.version).toBe(1);
    expect(save?.quests.parcels).toEqual({ status: 'done', step: 3, flags: { door1: true } });
    expect(save?.quests.star.status).toBe('locked');
    expect(save?.candy).toEqual(['c1']);
    expect(save?.presents).toEqual([]);
    expect(save?.position).toEqual(START_POSITION);
  });

  test('repairs damaged fields and keeps the good ones', () => {
    const save = parseSave(JSON.stringify({
      version: 1,
      quests: { market: { status: 'finished', step: -4, flags: { a: 'yes', b: false } }, ice: 7 },
      presents: ['p1', 'p1', 5, '', 'p2'],
      candy: 'lots',
      look: { hat: 'crown', hatColor: 'url(evil)', height: 99, roundness: 0.2, prop: 'sword' },
      finished: 'true',
      position: [0, 'up', 3],
    }));
    expect(save?.quests.market).toEqual({ status: 'locked', step: 0, flags: { b: false } });
    expect(save?.quests.ice).toEqual(newSave().quests.ice);
    expect(save?.presents).toEqual(['p1', 'p2']);
    expect(save?.candy).toEqual([]);
    expect(save?.look).toEqual({ ...newSave().look, height: 3, roundness: 0.2 });
    expect(save?.finished).toBe(false);
    expect(save?.position).toEqual(START_POSITION);
  });

  test('drops a position outside the city', () => {
    expect(loadSave(JSON.stringify({ ...newSave(), position: [5000, 0, 0] })).position).toEqual(START_POSITION);
    expect(loadSave(JSON.stringify({ ...newSave(), position: [-70, 14, -95] })).position).toEqual([-70, 14, -95]);
  });
});

describe('settings', () => {
  const fallback = defaultSettings();

  test('round trip', () => {
    const chosen = { quality: 'low', mouseSensitivity: 2, invertY: true, reducedMotion: true, volume: 0.42, muted: true, music: 0.3 } as const;
    expect(parseSettings(serializeSettings(chosen), fallback)).toEqual(chosen);
  });

  test('falls back field by field', () => {
    expect(parseSettings('{{', fallback)).toEqual(fallback);
    expect(parseSettings(null, fallback)).toEqual(fallback);
    expect(parseSettings('{"quality":"extreme","mouseSensitivity":50,"invertY":true,"reducedMotion":1}', fallback))
      .toEqual({ ...fallback, mouseSensitivity: 3, invertY: true });
  });

  test('takes reduced motion from the system until the player chooses', () => {
    expect(createGameStore(memory(), true).getState().settings.reducedMotion).toBe(true);
    const stored = memory({ [SETTINGS_KEY]: '{"reducedMotion":false}' });
    expect(createGameStore(stored, true).getState().settings.reducedMotion).toBe(false);
  });

  test('clamps audio volume and keeps mute independent', () => {
    const stored = memory({ [SETTINGS_KEY]: '{"volume":2,"muted":true}' });
    const store = createGameStore(stored);
    expect(store.getState().settings).toMatchObject({ volume: 1, muted: true });
    store.getState().updateSettings({ muted: false, volume: -1 });
    expect(createGameStore(stored).getState().settings).toMatchObject({ volume: 0, muted: false });
  });
});

describe('store', () => {
  test('knows whether a game can be continued', () => {
    const storage = memory();
    const store = createGameStore(storage);
    expect(store.getState().hasSave).toBe(false);
    store.getState().resetSave();
    expect(store.getState().hasSave).toBe(true);
    expect(createGameStore(storage).getState().hasSave).toBe(true);
  });

  test('keeps a copy of unreadable data and offers no continue', () => {
    const storage = memory({ [SAVE_KEY]: '{broken' });
    const store = createGameStore(storage);
    expect(store.getState().hasSave).toBe(false);
    expect(storage.data.get(BROKEN_SAVE_KEY)).toBe('{broken');
    expect(storage.data.get(SAVE_KEY)).toBe('{broken');
  });

  test.each([['missing', null], ['throwing', throwing]] as const)('runs with %s storage', (_name, storage) => {
    const store = createGameStore(storage);
    expect(() => {
      store.getState().resetSave();
      store.getState().updateSettings({ quality: 'low' });
    }).not.toThrow();
    expect(store.getState().saveOk).toBe(false);
    expect(store.getState().settingsOk).toBe(false);
    expect(store.getState().settings.quality).toBe('low');
    // The session itself can still be continued from the menu.
    expect(store.getState().hasSave).toBe(true);
  });

  test('stores settings', () => {
    const storage = memory();
    createGameStore(storage).getState().updateSettings({ invertY: true, mouseSensitivity: 9 });
    expect(createGameStore(storage).getState().settings).toMatchObject({ invertY: true, mouseSensitivity: 3 });
  });

  test('autosaves what the game supplies, only while a game is running', () => {
    const storage = memory();
    const store = createGameStore(storage);
    store.getState().addSaveSource(() => ({ position: [1, 0, 2] }));
    store.setState({ phase: 'menu' });
    expect(store.getState().autosave()).toBe(false);
    expect(storage.data.has(SAVE_KEY)).toBe(false);
    store.setState({ phase: 'playing' });
    expect(store.getState().autosave()).toBe(true);
    expect(parseSave(storage.data.get(SAVE_KEY) ?? null)?.position).toEqual([1, 0, 2]);
  });
});

describe('events', () => {
  test('records prompts and each collected item once', () => {
    const events = createEventBus();
    const storage = memory();
    const store = createGameStore(storage);
    store.setState({ phase: 'playing' });
    const off = bindGameEvents(events, store);

    events.emit('prompt', { id: 'door', text: 'Knock' });
    expect(store.getState().prompt?.text).toBe('Knock');
    events.emit('prompt', null);
    expect(store.getState().prompt).toBeNull();

    events.emit('item:collected', { kind: 'candy', id: 'c1' });
    events.emit('item:collected', { kind: 'candy', id: 'c1' });
    events.emit('item:collected', { kind: 'present', id: 'p1' });
    expect(countProgress(store.getState().save)).toEqual({ fragments: 0, presents: 1, candy: 1 });
    expect(parseSave(storage.data.get(SAVE_KEY) ?? null)?.candy).toEqual(['c1']);

    off();
    events.emit('item:collected', { kind: 'candy', id: 'c2' });
    expect(store.getState().save.candy).toEqual(['c1']);
  });
});

test('the default objective follows the story', () => {
  const save = newSave();
  expect(defaultSummary(save).line).toContain('Mayor Marzipan');
  save.quests.ice.status = 'active';
  expect(defaultSummary(save).title).toBe('Whispers Under the Ice');
  for (const id of ['parcels', 'market', 'snowballs', 'ice'] as const) save.quests[id].status = 'done';
  expect(countProgress(save).fragments).toBe(4);
  expect(defaultSummary(save).line).toBe('Climb Observatory Hill');
  save.finished = true;
  expect(defaultSummary(save).title).toBe('The star is home');
});
