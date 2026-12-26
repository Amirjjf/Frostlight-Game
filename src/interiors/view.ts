/**
 * What the interface shows of rooms: the gold veil and the melting picture at a door, the plain fade for those who
 * ask for less movement, and the one hint about melting.
 */
import { createStore } from 'zustand/vanilla';

export interface PlaceView {
  /** 0 is open, 1 is closed. */
  fade: number;
  hint: string | null;
  /** How strong the warm gold over the picture is. */
  glow: number;
  /** How much of the last picture from the other side of the door still lies over this one. */
  still: number;
  /** Where that picture is kept, once the interface has made room for it. */
  canvas: HTMLCanvasElement | null;
}

export const placeView = createStore<PlaceView>(() => ({ fade: 0, hint: null, glow: 0, still: 0, canvas: null }));
