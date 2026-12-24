/**
 * The conversation on screen: which line, how much of it is typed, and what Pip answers with. The game loop
 * types it (so it rests with the game), the interface shows it, and a key or click moves it on.
 */
import { createStore } from 'zustand/vanilla';
import type { Gesture } from '../contracts';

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
  /** Characters typed so far. */
  shown: number;
}

export function createDialogue() {
  const store = createStore<{ talk: TalkState | null }>(() => ({ talk: null }));
  let script: readonly SpokenLine[] = [];
  let typed = 0;
  let instant = false;
  let reply: Gesture | null = null;
  let finish: (() => void) | null = null;

  const show = (npc: string, name: string, line: number) => {
    const { text } = script[line]!;
    typed = instant ? text.length : 0;
    store.setState({ talk: { npc, name, line, lines: script.length, text, shown: typed } });
  };

  return {
    store,

    /** `onFinish` runs only when the last line has been read and left. */
    open(npc: string, name: string, lines: readonly SpokenLine[], onFinish: () => void, showAtOnce = false): void {
      if (!lines.length) return;
      script = lines;
      instant = showAtOnce;
      reply = null;
      finish = onFinish;
      show(npc, name, 0);
    },

    tick(dt: number): void {
      const { talk } = store.getState();
      if (!talk || talk.shown >= talk.text.length) return;
      typed = Math.min(talk.text.length, typed + dt * CHARS_PER_SECOND);
      const shown = Math.floor(typed);
      if (shown !== talk.shown) store.setState({ talk: { ...talk, shown } });
    },

    /** Completes the line being typed, or moves past a complete one. */
    press(): void {
      const { talk } = store.getState();
      if (!talk) return;
      if (talk.shown < talk.text.length) {
        typed = talk.text.length;
        store.setState({ talk: { ...talk, shown: typed } });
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
export const dialogue = createDialogue();
