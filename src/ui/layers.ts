import type { Phase } from '../contracts';

/** A page opened over the main menu or the pause card. The journal also opens straight from the game. */
export type Layer = 'settings' | 'controls' | 'confirm' | 'journal';

export type EscapeAction = 'close' | 'pause' | 'resume' | 'none';

/** Esc always closes whatever is on top. In the bare game it opens the pause card. */
export function escapeAction(phase: Phase, layer: Layer | null): EscapeAction {
  if (layer) return 'close';
  if (phase === 'playing') return 'pause';
  return phase === 'paused' ? 'resume' : 'none';
}
