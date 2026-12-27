import type { ActivityId, EventBus, Interactions, MaterialLibrary, System } from '../contracts';
import type { Scene } from 'three';

export interface Activity extends System {
  readonly running: boolean;
  start(): void;
  stop(): void;
  replay(): void;
}

export interface ActivityContext {
  scene: Scene;
  materials: MaterialLibrary;
  events: EventBus;
  /** Core can gate play during dialogue, cinematics and menus. */
  canPlay?(): boolean;
  reducedMotion?(): boolean;
}

export type ActivityInteractions = Pick<Interactions, 'add'>;

/** Completed scenery stays on display until stop or replay. */
export function activityRun(context: ActivityContext, activity: ActivityId, total: number) {
  const { events } = context;
  const start = { activity };
  const counts = Array.from({ length: total + 1 }, (_, done) => ({ activity, done, total }));
  let state: 'idle' | 'running' | 'complete' | 'disposed' = 'idle';
  let paused = false;
  let last = -1;
  const off = events.on('pause', (event) => {
    if (paused && !event.paused) last = -1;
    paused = event.paused;
  });
  return {
    get running() { return state === 'running'; },
    get playable() { return state === 'running' && !paused && (context.canPlay?.() ?? true); },
    begin(reset: () => void, done = 0) {
      if (state === 'disposed' || paused || !(context.canPlay?.() ?? true)) return;
      state = 'running';
      last = -1;
      reset();
      events.emit('activity:start', start);
      this.progress(done);
    },
    progress(done: number) {
      if (state !== 'running' || done === last) return;
      last = done;
      events.emit('activity:progress', counts[done]);
    },
    complete(score: number) {
      if (state !== 'running') return;
      state = 'complete';
      events.emit('activity:complete', { activity, score });
    },
    stop() {
      if (state !== 'disposed') state = 'idle';
    },
    dispose() {
      state = 'disposed';
      off();
    },
  };
}
