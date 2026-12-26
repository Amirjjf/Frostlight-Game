import { buildMarket, marketMemory } from './districts/market';
import { serve } from './workshop';

/** Builds Merry Market while the main thread builds the city. */
serve(buildMarket, marketMemory);
