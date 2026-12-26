/** The sledge runs a rope's length behind whoever pulls it, along the way they went. */
import type { Board } from './board';
import { PIP_SPACE, type Folk, type Surroundings } from './folk';
import { headingTo, yieldSpace } from './steering';

export const ROPE = 1.15;

export function tow(board: Board, puller: Folk, around?: Surroundings): void {
  const { sledge } = board;
  const { x, z } = puller.position;
  const fromX = sledge.x;
  const fromZ = sledge.z;
  const gap = Math.hypot(x - sledge.x, z - sledge.z);
  if (gap > 4) {
    // Set down afresh, as at the start of a day.
    sledge.x = x - Math.sin(puller.heading) * ROPE;
    sledge.z = z - Math.cos(puller.heading) * ROPE;
    sledge.heading = puller.heading;
  } else if (gap > ROPE) {
    const draw = (gap - ROPE) / gap;
    sledge.x += (x - sledge.x) * draw;
    sledge.z += (z - sledge.z) * draw;
    sledge.heading = headingTo(sledge.x, sledge.z, x, z);
  }
  if (around?.pip) yieldSpace(sledge, fromX, fromZ, around.pip, PIP_SPACE, around.obstacles, 0.32, sledge.heading);
}
