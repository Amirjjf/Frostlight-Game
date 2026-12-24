import type { QuestId, SaveData } from '../contracts';
import { QUEST_IDS } from './save';

export interface Counters {
  fragments: number;
  presents: number;
  candy: number;
}

export const TOTALS: Readonly<Counters> = { fragments: 5, presents: 12, candy: 30 };

export const QUEST_TITLES: Readonly<Record<QuestId, string>> = {
  parcels: 'The Missing Parcels',
  market: 'Light the Market',
  snowballs: 'Snowball Champion',
  ice: 'Whispers Under the Ice',
  star: 'The Last Fragment',
};

/** One finished quest is one star fragment. */
export function countProgress(save: SaveData): Counters {
  return {
    fragments: QUEST_IDS.filter((id) => save.quests[id].status === 'done').length,
    presents: Math.min(save.presents.length, TOTALS.presents),
    candy: Math.min(save.candy.length, TOTALS.candy),
  };
}

export interface QuestSummary {
  title: string;
  line: string;
}

/** The objective line when the quest module has not set a more exact one. */
export function defaultSummary(save: SaveData): QuestSummary {
  if (save.finished || save.quests.star.status === 'done') return { title: 'The star is home', line: 'Enjoy the lights of the city' };
  const active = QUEST_IDS.find((id) => save.quests[id].status === 'active');
  if (active) return { title: QUEST_TITLES[active], line: 'Carry on with your errand' };
  const { fragments } = countProgress(save);
  if (fragments >= 4) return { title: QUEST_TITLES.star, line: 'Climb Observatory Hill' };
  if (fragments > 0) return { title: 'The lost star', line: 'Find the other fragments' };
  if (QUEST_IDS.some((id) => save.quests[id].status === 'available')) return { title: 'The lost star', line: 'Help the snowfolk' };
  return { title: 'The lost star', line: 'Find Mayor Marzipan on Star Square' };
}
