import { buildHill } from './districts/hill';
import { memoryOf } from './kit/scene';
import { serve } from './workshop';

/** Builds Observatory Hill beside the running game. */
serve(buildHill, ({ town, far }) => [...new Set([...memoryOf(town), ...memoryOf(far)])]);
