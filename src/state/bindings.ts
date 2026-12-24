import type { EventBus, GameEvents } from '../contracts';
import { SAVE_KEY } from './storage';
import type { GameStore } from './store';

/** Keeps the store in step with the game: prompts, collected items and the moments worth saving. */
export function bindGameEvents(events: EventBus, store: GameStore): () => void {
  const autosave = () => void store.getState().autosave();

  const collect = ({ kind, id }: GameEvents['item:collected']) => {
    const list = kind === 'present' ? 'presents' : 'candy';
    if (store.getState().save[list].includes(id)) return;
    store.getState().updateSave((save) => ({ ...save, [list]: [...save[list], id] }));
  };

  const offs = [
    events.on('prompt', (prompt) => store.getState().setPrompt(prompt)),
    events.on('item:collected', collect),
    events.on('quest:changed', autosave),
    events.on('fragment:collected', autosave),
    events.on('district:restored', autosave),
    events.on('activity:complete', autosave),
    events.on('finale:end', autosave),
    events.on('pause', ({ paused }) => paused && autosave()),
  ];
  return () => offs.forEach((off) => off());
}

/** Saves when the tab is hidden or closed. */
export function saveOnPageLeave(store: GameStore): () => void {
  const leave = () => void store.getState().autosave();
  const hide = () => document.visibilityState === 'hidden' && leave();
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', hide);
  return () => {
    removeEventListener('pagehide', leave);
    document.removeEventListener('visibilitychange', hide);
  };
}

/** Tells the store when another tab writes the save. */
export function watchOtherTabs(store: GameStore, page: EventTarget = window): () => void {
  const changed = (event: Event) => {
    const { key } = event as StorageEvent;
    // A null key means the whole storage was cleared.
    if (key === SAVE_KEY || key === null) store.getState().sync();
  };
  page.addEventListener('storage', changed);
  // Another tab may have saved while this one was still loading.
  store.getState().sync();
  return () => page.removeEventListener('storage', changed);
}
