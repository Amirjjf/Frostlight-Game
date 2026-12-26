/** What the interface shows of the ending. Written by the director, read by React. */
import { createStore } from 'zustand/vanilla';

export interface FinaleView {
  screen: 'none' | 'scene' | 'end';
  /** Warm dark over the picture, 0 to 1. */
  dip: number;
  /** The skip ring, 0 to 1. */
  hold: number;
  /** Seconds played when the story ended. */
  played: number;
  /** "Keep playing": back to the finished city. */
  keep(): void;
}

export const finaleView = createStore<FinaleView>(() => ({ screen: 'none', dip: 0, hold: 0, played: 0, keep: () => {} }));
