/** What the interface shows of rooms: the fade at the door, and the one hint about melting. */
import { createStore } from 'zustand/vanilla';

export interface PlaceView {
  /** 0 is open, 1 is closed. */
  fade: number;
  hint: string | null;
}

export const placeView = createStore<PlaceView>(() => ({ fade: 0, hint: null }));
