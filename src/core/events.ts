import type { EventBus, GameEvents } from '../contracts';

export function createEventBus(): EventBus {
  const handlers = new Map<keyof GameEvents, Set<(payload: never) => void>>();
  return {
    on(type, handler) {
      const set = handlers.get(type) ?? new Set();
      handlers.set(type, set);
      set.add(handler);
      return () => void set.delete(handler);
    },
    emit(type, payload) {
      for (const handler of [...(handlers.get(type) ?? [])]) handler(payload as never);
    },
  };
}
