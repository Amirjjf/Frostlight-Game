import { buildLane, laneMemory } from './districts/lane';
import { serve } from './workshop';

/** Builds Lantern Lane while the main thread builds the city. */
serve(buildLane, laneMemory);
