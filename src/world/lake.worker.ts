import { buildLake } from './districts/lake';
import { memoryOf } from './kit/scene';
import { serve } from './workshop';

/** Builds Mirror Lake beside the running game. */
serve(buildLake, ({ town }) => memoryOf(town));
