/** The sledge runs a rope's length behind whoever pulls it, along the way they went. */
import type { Board } from './board';
import type { Folk } from './folk';
import { headingTo } from './steering';

export const ROPE = 1.15;

export function tow(board: Board, puller: Folk): void {
  const { sledge } = board;
  const { x, z } = puller.position;
  const gap = Math.hypot(x - sledge.x, z - sledge.z);
  if (gap > 4) {
    // Set down afresh, as at the start of a day.
    sledge.x = x - Math.sin(puller.heading) * ROPE;
    sledge.z = z - Math.cos(puller.heading) * ROPE;
    sledge.heading = puller.heading;
    return;
  }
  if (gap <= ROPE) return;
  const draw = (gap - ROPE) / gap;
  sledge.x += (x - sledge.x) * draw;
  sledge.z += (z - sledge.z) * draw;
  sledge.heading = headingTo(sledge.x, sledge.z, x, z);
}
