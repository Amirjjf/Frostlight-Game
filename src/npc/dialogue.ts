/**
 * The conversation on screen: which line, how much of it is typed, and what Pip answers with. The game loop
 * types it (so it rests with the game), the interface shows it, and a key or click moves it on.
 */
import { createStore } from 'zustand/vanilla';
import type { Gesture } from '../contracts';
import { gameStore } from '../state';

export const CHARS_PER_SECOND = 42;

export interface SpokenLine {
  text: string;
  /** Pip's answer, given as the player moves past the line. Pip never speaks. */
  reply?: Gesture;
}

export interface TalkState {
  npc: string;
  name: string;
  /** Index of the line on screen, out of `lines`. */
  line: number;
  lines: number;
  text: string;
  /**
   * Characters typed so far. It counts up in place, and the store is only written when the line changes or is
   * complete: read it each frame, or follow it with `watch`.
   */
  shown: number;
}

/** `reducedMotion` is asked as lines are typed, so a change of the setting counts from that moment. */
export function createDialogue(reducedMotion: () => boolean = () => false) {
  const store = createStore<{ talk: TalkState | null }>(() => ({ talk: null }));
  let script: readonly SpokenLine[] = [];
  let typed = 0;
  /** This conversation was opened to show each line at once. */
  let forced = false;
  let reply: Gesture | null = null;
  let finish: (() => void) | null = null;

  const watchers = new Set<(talk: TalkState) => void>();
  const atOnce = () => forced || reducedMotion();

  const show = (npc: string, name: string, line: number) => {
    const { text } = script[line]!;
    typed = atOnce() ? text.length : 0;
    store.setState({ talk: { npc, name, line, lines: script.length, text, shown: typed } });
  };

  /** Brings the line on screen up to what has been typed. Only a finished line is news to the store. */
  const reveal = (talk: TalkState) => {
    const shown = Math.floor(typed);
    if (shown === talk.shown) return;
    let current = talk;
    if (shown < talk.text.length) talk.shown = shown;
    else store.setState({ talk: (current = { ...talk, shown }) });
    for (const watcher of watchers) watcher(current);
  };

  return {
    store,

    /** Calls back with the line on screen, now and each time more of it is typed. Returns a remover. */
    watch(watcher: (talk: TalkState) => void): () => void {
      watchers.add(watcher);
      const { talk } = store.getState();
      if (talk) watcher(talk);
      return () => void watchers.delete(watcher);
    },

    /** `onFinish` runs only when the last line has been read and left. */
    open(npc: string, name: string, lines: readonly SpokenLine[], onFinish: () => void, showAtOnce = false): void {
      if (!lines.length) return;
      script = lines;
      forced = showAtOnce;
      reply = null;
      finish = onFinish;
      show(npc, name, 0);
    },

    tick(dt: number): void {
      const { talk } = store.getState();
      if (!talk || talk.shown >= talk.text.length) return;
      typed = atOnce() ? talk.text.length : Math.min(talk.text.length, typed + dt * CHARS_PER_SECOND);
      reveal(talk);
    },

    /** Completes the line being typed, or moves past a complete one. */
    press(): void {
      const { talk } = store.getState();
      if (!talk) return;
      if (talk.shown < talk.text.length) {
        typed = talk.text.length;
        reveal(talk);
        return;
      }
      const last = talk.line === talk.lines - 1;
      reply = script[talk.line]!.reply ?? (last ? 'nod' : null);
      if (!last) {
        show(talk.npc, talk.name, talk.line + 1);
        return;
      }
      const done = finish;
      finish = null;
      store.setState({ talk: null });
      done?.();
    },

    /** Drops the conversation unread. */
    abandon(): void {
      finish = null;
      reply = null;
      if (store.getState().talk) store.setState({ talk: null });
    },

    takeReply(): Gesture | null {
      const gesture = reply;
      reply = null;
      return gesture;
    },
  };
}

export type Dialogue = ReturnType<typeof createDialogue>;

/** The one conversation of the running game, shared by the snowfolk and the interface. */
export const dialogue = createDialogue(() => gameStore.getState().settings.reducedMotion);
