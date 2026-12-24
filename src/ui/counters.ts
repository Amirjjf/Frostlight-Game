import type { SaveData } from '../contracts';
import { fragmentsHeld } from '../quests';
import { countProgress, type Counters } from '../state';

/** What the HUD, the pause card and the journal count. A fragment counts from the moment Pip has it. */
export const counters = (save: SaveData): Counters => ({ ...countProgress(save), fragments: fragmentsHeld(save) });
