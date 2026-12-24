/** The story. Dialogue and street people (task N1) need `conversation` and `NPC_NAMES`. */
export { DISTRICTS, NPC_NAMES, PROLOGUE, QUEST, QUESTS } from './data';
export { advance, conversation, readStory, restored, waiting, type Conversation, type Story, type StorySave, type Waiting } from './engine';
export { currentQuest, journalChapters, objective, summarise, type ActivityProgress, type Chapter } from './summary';
export { createQuests, WAVE_SECONDS } from './system';
export type { NpcId, QuestDef, Step, StoryEvent, Trigger } from './types';
