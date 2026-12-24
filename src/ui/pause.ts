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
  pause(): void;
  resume(): void;
  /** True while the pointer is locked. */
  mouseHeld(): boolean;
  now(): number;
}

/** The one place that pauses and resumes: Esc, and the browser taking the mouse back. */
export function createPauseOwner(host: PauseHost) {
  // True while the next unlock is the game's own doing.
  let ourRelease = false;
  // When the browser freed the mouse, until the press that did it is known to be over.
  let freedAt: number | null = null;

  return {
    escapeDown(repeat: boolean): void {
      if (repeat) return;
      const samePress = freedAt !== null && host.now() - freedAt < SAME_PRESS_MS;
      freedAt = null;
      const action = escapeAction(host.phase(), host.layer());
      if (action === 'close') host.closeLayer();
      else if (action === 'pause') host.pause();
      else if (action === 'resume' && !samePress) host.resume();
    },

    escapeUp(): void {
      freedAt = null;
    },

    /** Must run as the phase changes, before the input code lets go of the mouse. */
    phaseChanged(before: Phase): void {
      if (before === 'playing' && host.phase() !== 'playing' && host.mouseHeld()) ourRelease = true;
    },

    lockChanged(): void {
      if (host.mouseHeld()) {
        // A capture granted after the game has stopped is released again at once.
        ourRelease = host.phase() !== 'playing';
      } else if (ourRelease) {
        ourRelease = false;
      } else if (host.phase() === 'playing') {
        freedAt = host.now();
        host.pause();
      }
    },
  };
}
