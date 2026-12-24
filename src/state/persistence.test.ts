import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Vec3 } from '../contracts';
import { createEventBus } from '../core/events';
import { bindGameEvents, saveOnPageLeave, watchOtherTabs } from './bindings';
import { newSave, parseSave } from './save';
import { type KeyValueStore, SAVE_KEY, SETTINGS_KEY } from './storage';
import { createGameStore, type GameStore } from './store';

/** Storage shared by the tabs of one test. It counts writes and can refuse a key, as a full disk would. */
function memory() {
  const data = new Map<string, string>();
  const full = new Set<string>();
  const writes: string[] = [];
  const storage: KeyValueStore = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (full.has(key)) throw new Error('QuotaExceededError');
      writes.push(key);
      data.set(key, value);
    },
  };
  const saved = () => parseSave(data.get(SAVE_KEY) ?? null);
  return { ...storage, data, full, writes, saved };
}

/** A tab that has continued or started a game, with Pip standing at `at`. */
function playing(storage: KeyValueStore, at: Vec3 = [1, 0, 1]) {
  const store = createGameStore(storage);
  const pip = { at };
  store.getState().addSaveSource(() => ({ position: pip.at }));
  store.setState({ phase: 'menu' });
  store.setState({ phase: 'playing' });
  return { store, pip };
}

const collect = (store: GameStore, id: string) =>
  store.getState().updateSave((save) => ({ ...save, candy: [...save.candy, id] }));

/** What the browser sends a tab when another one writes. */
const storageEvent = (key: string | null) => Object.assign(new Event('storage'), { key });

describe('two tabs', () => {
  test('a stale tab never overwrites newer progress', () => {
    const storage = memory();
    const old = playing(storage, [1, 0, 1]);
    old.store.getState().autosave();
    const newer = playing(storage, [2, 0, 2]);
    collect(newer.store, 'c1');

    old.pip.at = [3, 0, 3];
    expect(old.store.getState().autosave()).toBe(false);
    collect(old.store, 'c2');
    expect(storage.saved()?.candy).toEqual(['c1']);
    expect(storage.saved()?.position).toEqual([2, 0, 2]);
    expect(old.store.getState().movedOn).toBe(true);
    // Its own run carries on, and nothing is wrong with the browser.
    expect(old.store.getState().save.candy).toEqual(['c2']);
    expect(old.store.getState().saveOk).toBe(true);
  });

  test('a new game in the other tab survives the older one', () => {
    const storage = memory();
    const old = playing(storage);
    collect(old.store, 'c1');
    createGameStore(storage).getState().resetSave();

    old.store.getState().autosave();
    expect(storage.saved()).toEqual(newSave());
  });

  test('the storage event is noticed by a running game, which keeps its own save', () => {
    const storage = memory();
    const page = new EventTarget();
    const old = playing(storage);
    old.store.getState().autosave();
    const off = watchOtherTabs(old.store, page);
    collect(playing(storage).store, 'c1');

    page.dispatchEvent(storageEvent(SETTINGS_KEY));
    expect(old.store.getState().movedOn).toBe(false);
    page.dispatchEvent(storageEvent(SAVE_KEY));
    expect(old.store.getState().movedOn).toBe(true);
    expect(old.store.getState().save.candy).toEqual([]);
    off();
  });

  test('the menu takes up the newer save, and can carry on from it', () => {
    const storage = memory();
    const page = new EventTarget();
    const tab = createGameStore(storage);
    tab.setState({ phase: 'menu' });
    const off = watchOtherTabs(tab, page);
    collect(playing(storage).store, 'c1');

    page.dispatchEvent(storageEvent(SAVE_KEY));
    expect(tab.getState()).toMatchObject({ hasSave: true, movedOn: true });
    expect(tab.getState().save.candy).toEqual(['c1']);

    tab.setState({ phase: 'playing' });
    expect(tab.getState().movedOn).toBe(false);
    collect(tab, 'c2');
    expect(storage.saved()?.candy).toEqual(['c1', 'c2']);
    off();
  });

  test('returning to the menu picks up the newer save', () => {
    const storage = memory();
    const old = playing(storage);
    old.store.getState().autosave();
    collect(playing(storage).store, 'c1');

    old.store.getState().autosave();
    old.store.setState({ phase: 'menu' });
    expect(old.store.getState().save.candy).toEqual(['c1']);
    expect(old.store.getState().movedOn).toBe(true);
    expect(storage.saved()?.candy).toEqual(['c1']);
  });

  test('a save made while this tab was loading is noticed on connect', () => {
    const storage = memory();
    const tab = createGameStore(storage);
    collect(playing(storage).store, 'c1');
    tab.setState({ phase: 'menu' });
    watchOtherTabs(tab, new EventTarget())();
    expect(tab.getState().save.candy).toEqual(['c1']);
  });

  test('choosing a new game replaces the save even if the other tab was never heard from', () => {
    const storage = memory();
    const tab = createGameStore(storage);
    collect(playing(storage).store, 'c1');
    tab.getState().resetSave();
    expect(storage.saved()).toEqual(newSave());
    expect(tab.getState().movedOn).toBe(false);
  });

  test('data from a newer build is left alone', () => {
    const storage = memory();
    const tab = playing(storage).store;
    tab.getState().autosave();
    const future = JSON.stringify({ ...newSave(), version: 2 });
    storage.data.set(SAVE_KEY, future);
    tab.setState({ phase: 'menu' });
    tab.setState({ phase: 'playing' });
    tab.getState().autosave();
    expect(storage.data.get(SAVE_KEY)).toBe(future);
    expect(tab.getState().movedOn).toBe(true);
  });
});

describe('save and settings status', () => {
  test('a settings write does not hide a failed save', () => {
    const storage = memory();
    const { store } = playing(storage);
    storage.full.add(SAVE_KEY);
    expect(store.getState().autosave()).toBe(false);
    store.getState().updateSettings({ invertY: true });
    expect(store.getState()).toMatchObject({ saveOk: false, settingsOk: true });
  });

  test('a failed settings write says nothing about the save', () => {
    const storage = memory();
    const { store } = playing(storage);
    storage.full.add(SETTINGS_KEY);
    store.getState().autosave();
    store.getState().updateSettings({ invertY: true });
    expect(store.getState()).toMatchObject({ saveOk: true, settingsOk: false });
  });

  test('a failed save is tried again', () => {
    const storage = memory();
    const { store } = playing(storage);
    storage.full.add(SAVE_KEY);
    collect(store, 'c1');
    storage.full.clear();
    expect(store.getState().autosave()).toBe(true);
    expect(storage.saved()?.candy).toEqual(['c1']);
    expect(store.getState().saveOk).toBe(true);
  });
});

describe('writes', () => {
  let page: EventTarget;
  let doc: EventTarget & { visibilityState: string };

  beforeEach(() => {
    page = new EventTarget();
    doc = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
    vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
  });
  afterEach(() => vi.unstubAllGlobals());

  test('one for each collected item, with the position in it', () => {
    const storage = memory();
    const events = createEventBus();
    const { store, pip } = playing(storage);
    bindGameEvents(events, store);

    pip.at = [4, 0, 4];
    events.emit('item:collected', { kind: 'candy', id: 'c1' });
    expect(storage.writes).toEqual([SAVE_KEY]);
    expect(storage.saved()).toMatchObject({ candy: ['c1'], position: [4, 0, 4] });

    events.emit('item:collected', { kind: 'candy', id: 'c1' });
    expect(storage.writes).toHaveLength(1);
  });

  test('none when nothing changed, however the page is left', () => {
    const storage = memory();
    const { store, pip } = playing(storage);
    const off = saveOnPageLeave(store);
    const leave = () => {
      doc.dispatchEvent(new Event('visibilitychange'));
      page.dispatchEvent(new Event('pagehide'));
    };

    leave();
    expect(storage.writes).toHaveLength(1);
    leave();
    expect(storage.writes).toHaveLength(1);
    pip.at = [5, 0, 5];
    leave();
    expect(storage.writes).toHaveLength(2);
    off();
  });
});
