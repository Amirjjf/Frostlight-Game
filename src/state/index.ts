import { prefersReducedMotion } from './settings';
import { browserStorage } from './storage';
import { createGameStore } from './store';

export { bindGameEvents, saveOnPageLeave, watchOtherTabs } from './bindings';
export { countProgress, defaultSummary, QUEST_TITLES, TOTALS, type Counters, type QuestSummary } from './progress';
export { loadSave, newSave, parseSave, QUEST_IDS } from './save';
export { QUALITY_LEVELS, SENSITIVITY } from './settings';
export { createGameStore, type GameState, type GameStore, type PromptInfo, type SaveSource } from './store';

export const gameStore = createGameStore(browserStorage(), prefersReducedMotion());
