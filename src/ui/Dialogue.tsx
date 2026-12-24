import { useEffect, useLayoutEffect, useRef } from 'react';
import { useStore } from 'zustand';
import { dialogue } from '../npc/dialogue';
import { Star } from './art/Ornaments';
import { advancesDialogue } from './dialogueKeys';

/**
 * The speech card: the speaker's name on a ribbon, words typed out, and a small star once there is more to
 * turn to. E, Space, Enter or a click finishes the line, and again moves on.
 */
export function Dialogue() {
  const talk = useStore(dialogue.store, (state) => state.talk);
  const open = talk !== null;
  const typed = useRef<HTMLSpanElement>(null);
  const unseen = useRef<HTMLSpanElement>(null);

  // The words are written straight into the card, so that typing does not render it again for every letter.
  useLayoutEffect(() => {
    if (!talk) return;
    return dialogue.watch(({ text, shown }) => {
      typed.current!.textContent = text.slice(0, shown);
      unseen.current!.textContent = text.slice(shown);
    });
  }, [talk]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (!advancesDialogue(event)) return;
      event.preventDefault();
      dialogue.press();
    };
    const onPointer = (event: PointerEvent) => {
      if (event.button === 0) dialogue.press();
    };
    addEventListener('keydown', onKey);
    addEventListener('pointerdown', onPointer);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  if (!talk) return null;
  const complete = talk.shown >= talk.text.length;
  const last = talk.line === talk.lines - 1;
  return (
    <div className="fl-talk-place">
      <section className="fl-talk" role="dialog" aria-label={talk.name}>
        <div className="fl-talk-name">
          <span>{talk.name}</span>
        </div>
        {/* The untyped rest is there but unseen, so words never jump to the next line while typing. */}
        <p className="fl-talk-text" aria-hidden="true">
          <span ref={typed} />
          <span className="fl-talk-unseen" ref={unseen} />
        </p>
        <p className="fl-sr" aria-live="polite">
          {talk.text}
        </p>
        <p className={`fl-talk-more ${complete ? 'is-ready' : ''} ${last ? 'is-last' : ''}`} aria-hidden="true">
          <kbd>E</kbd>
          <Star />
        </p>
      </section>
    </div>
  );
}
