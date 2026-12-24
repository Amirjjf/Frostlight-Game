import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { GameHandle } from '../contracts';
import { createEventBus } from '../core/events';
import { gameStore } from '../state';
import { mountUi } from '.';

vi.mock('react-dom/client', () => ({ createRoot: () => ({ render: () => {}, unmount: () => {} }) }));
vi.mock('./App', () => ({ App: () => null }));

/** An event target that knows how many listeners it holds. */
function target() {
  const held = new Set<string>();
  return {
    held,
    addEventListener: (type: string, listener: () => void) => void held.add(`${type}:${key(listener)}`),
    removeEventListener: (type: string, listener: () => void) => void held.delete(`${type}:${key(listener)}`),
  };
}

const keys = new Map<() => void, number>();
function key(listener: () => void): number {
  if (!keys.has(listener)) keys.set(listener, keys.size);
  return keys.get(listener)!;
}

function handle() {
  return { events: createEventBus(), applySettings: vi.fn() } as unknown as GameHandle;
}

let page: ReturnType<typeof target>;
let doc: ReturnType<typeof target>;

beforeEach(() => {
  page = target();
  doc = target();
  vi.stubGlobal('window', page);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', page.addEventListener);
  vi.stubGlobal('removeEventListener', page.removeEventListener);
  vi.stubGlobal('location', { search: '?quality=low' });
});
afterEach(() => vi.unstubAllGlobals());

const listening = () => page.held.size + doc.held.size;

/** True when events from this game still reach the store. */
function heard(game: GameHandle): boolean {
  gameStore.getState().setPrompt(null);
  game.events.emit('prompt', { id: 'door', text: 'Knock' });
  return gameStore.getState().prompt !== null;
}

test('the stored settings reach the game unchanged, whatever the address asks for', () => {
  const game = handle();
  mountUi({} as HTMLElement, false).connect(game);
  expect(game.applySettings).toHaveBeenCalledExactlyOnceWith(gameStore.getState().settings);
});

test('connecting again, failing and disposing let the earlier listeners go', () => {
  const ui = mountUi({} as HTMLElement, false);
  const first = handle();
  const second = handle();

  ui.connect(first);
  const once = listening();
  expect(once).toBeGreaterThan(0);
  ui.connect(second);
  expect(listening()).toBe(once);
  expect(heard(first)).toBe(false);
  expect(heard(second)).toBe(true);

  ui.fail('lost');
  expect(listening()).toBe(0);
  expect(heard(second)).toBe(false);

  ui.connect(first);
  ui.dispose();
  expect(listening()).toBe(0);
  expect(heard(first)).toBe(false);
});
