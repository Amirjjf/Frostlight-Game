import type { Phase } from '../contracts';
import { escapeAction, type Layer } from './layers';

/**
 * A browser that also reports the Esc which freed the mouse does so at once. This only matters when the
 * key's release never arrives, and is too short for a deliberate second press.
 */
export const SAME_PRESS_MS = 100;

export interface PauseHost {
  phase(): Phase;
  layer(): Layer | null;
  closeLayer(): void;
  openJournal(): void;
  pause(): void;
  resume(): void;
  /** True while the pointer is locked. */
  mouseHeld(): boolean;
  /** True while a conversation is open. The mouse is free then, by the game's own doing. */
  talking(): boolean;
  now(): number;
}

/** The one place that pauses and resumes: Esc, J, and the browser taking the mouse back. */
export function createPauseOwner(host: PauseHost) {
  // True while the next unlock is the game's own doing.
  let ourRelease = false;
  // When the browser freed the mouse, until the press that did it is known to be over.
  let freedAt: number | null = null;
  // True when the journal was opened straight from the game, so closing it goes back there.
  let journalResumes = false;

  const closeTop = () => {
    const back = host.layer() === 'journal' && journalResumes;
    journalResumes = false;
    host.closeLayer();
    if (back) host.resume();
  };

  return {
    /** Closes the page on top, as Esc does. */
    close: closeTop,

    escapeDown(repeat: boolean): void {
      if (repeat) return;
      const samePress = freedAt !== null && host.now() - freedAt < SAME_PRESS_MS;
      freedAt = null;
      const action = escapeAction(host.phase(), host.layer());
      if (action === 'close') closeTop();
      else if (action === 'pause') host.pause();
      else if (action === 'resume' && !samePress) host.resume();
    },

    /** J opens the journal from the game or the pause card, and closes it again. */
    journalDown(repeat: boolean): void {
      if (repeat) return;
      if (host.layer() === 'journal') return closeTop();
      const phase = host.phase();
      if (host.layer() !== null || (phase !== 'playing' && phase !== 'paused')) return;
      journalResumes = phase === 'playing';
      host.openJournal();
      // The game rests while the book is open.
      if (journalResumes) host.pause();
    },

    escapeUp(): void {
      freedAt = null;
    },

    /** A conversation makes the game free the mouse while it goes on playing. That is not a pause. */
    conversationStarted(): void {
      if (host.mouseHeld()) ourRelease = true;
    },

    /** Must run as the phase changes, before the input code lets go of the mouse. */
    phaseChanged(before: Phase): void {
      if (before === 'playing' && host.phase() !== 'playing' && host.mouseHeld()) ourRelease = true;
    },

    lockChanged(): void {
      if (host.mouseHeld()) {
        // A capture granted after the game has stopped, or once Pip is talking, is released again at once.
        ourRelease = host.phase() !== 'playing' || host.talking();
      } else if (ourRelease) {
        ourRelease = false;
      } else if (host.phase() === 'playing' && !host.talking()) {
        freedAt = host.now();
        host.pause();
      }
    },
  };
}
