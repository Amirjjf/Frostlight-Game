/** The words for where the story stands: the HUD's objective and the journal's chapters. */
import type { GameEvents, QuestId, SaveData } from '../contracts';
import { QUEST_TITLES, type QuestSummary } from '../state';
import { PROLOGUE, QUEST, QUESTS } from './data';
import { linksDone, met, partsDone, readStory, type Story, type StorySave, TRACKED } from './engine';
import type { QuestDef } from './types';

export type ActivityProgress = GameEvents['activity:progress'];

/** The exact objective of an open quest. */
export function objective(story: Story, id: QuestId, activity?: ActivityProgress | null): string {
  const progress = story[id];
  const step = QUEST[id].steps[progress.step];
  if (!step) return '';
  if (step.parts.length > 1) {
    // Something Pip is carrying comes before the general errand.
    const carrying = step.parts.find((part) => {
      const done = linksDone(progress, step, part);
      return done > 0 && done < part.chain.length;
    });
    const line = carrying ? carrying.chain[linksDone(progress, step, carrying)]!.line : step.line;
    return `${line} (${partsDone(progress, step)} of ${step.parts.length})`;
  }
  const part = step.parts[0]!;
  const link = part.chain[linksDone(progress, step, part)] ?? part.chain[0]!;
  const counting = link.on === 'activity' && activity?.activity === link.activity;
  return counting ? `${link.line} (${activity.done} of ${activity.total})` : link.line;
}

/** The quest the HUD and the journal open on. */
export function currentQuest(story: Story): QuestId | null {
  const active = QUESTS.filter((quest) => story[quest.id].status === 'active');
  const tracked = active.find((quest) => story[quest.id].flags[TRACKED]) ?? active[0];
  if (tracked) return tracked.id;
  return story.star.status === 'available' ? 'star' : null;
}

export function summarise(story: Story, activity?: ActivityProgress | null): QuestSummary {
  if (story.star.status === 'done') return { title: 'The star is home', line: 'Enjoy the lights of the city' };
  if (!met(story)) return { title: 'The lost star', line: PROLOGUE.line };
  const id = currentQuest(story);
  if (id) return { title: QUEST_TITLES[id], line: objective(story, id, activity) };
  const found = QUESTS.some((quest) => story[quest.id].status === 'done');
  return { title: 'The lost star', line: found ? 'Find the other fragments' : 'Ask around: the lane, the market and the lake need help' };
}

export interface Chapter {
  quest: QuestId;
  title: string;
  place: string;
  status: SaveData['quests'][QuestId]['status'];
  /** Pip has this chapter's fragment of the star. */
  found: boolean;
  blurb: string;
  /** What Pip has done so far. */
  notes: readonly string[];
  /** What to do next, or why the chapter is still closed. Null once it is finished. */
  next: string | null;
  /** The strands of the current step, when it has several. */
  checklist: ReadonlyArray<{ label: string; done: boolean }>;
}

/** The last fragment is in Pip's mittens before its chapter ends, which is when the star is set on the tree. */
function holds(story: Story, quest: QuestDef): boolean {
  const progress = story[quest.id];
  if (progress.status === 'done') return true;
  return quest.steps.some((step) => step.findsFragment && partsDone(progress, step) === step.parts.length);
}

/** How many fragments of the star Pip has. */
export function fragmentsHeld(save: StorySave): number {
  const story = readStory(save);
  return QUESTS.filter((quest) => holds(story, quest)).length;
}

export function journalChapters(save: StorySave): { chapters: Chapter[]; current: QuestId } {
  const story = readStory(save);
  const chapters = QUESTS.map((quest): Chapter => {
    const progress = story[quest.id];
    const { status } = progress;
    const step = status === 'active' || status === 'available' ? quest.steps[progress.step] : undefined;
    let next: string | null = null;
    if (step) next = objective(story, quest.id);
    else if (status === 'locked') next = met(story) ? 'Bring the other four fragments home first.' : `${PROLOGUE.line} first.`;
    return {
      quest: quest.id,
      title: QUEST_TITLES[quest.id],
      place: quest.place,
      status,
      found: holds(story, quest),
      blurb: quest.blurb,
      notes: quest.steps.slice(0, progress.step).map((done) => done.note),
      next,
      checklist:
        step && step.parts.length > 1
          ? step.parts.map((part) => ({ label: part.label, done: linksDone(progress, step, part) === part.chain.length }))
          : [],
    };
  });
  const open = QUESTS.find((quest) => story[quest.id].status === 'available');
  return { chapters, current: currentQuest(story) ?? open?.id ?? 'parcels' };
}
