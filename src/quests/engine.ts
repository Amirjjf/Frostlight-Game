/**
 * The story as a pure state machine: saved progress plus one event gives new progress.
 *
 * A step is finished when every link of every part has its flag set. Events only set flags; `settle` alone
 * moves quests forward, so playing and loading follow the same rules.
 */
import type { DistrictId, QuestId, QuestProgress, SaveData } from '../contracts';
import { PROLOGUE, QUESTS } from './data';
import type { Link, Part, QuestDef, Restore, Step, StoryEvent } from './types';

export type Story = SaveData['quests'];

/** The parts of a save the story is read from. */
export type StorySave = Pick<SaveData, 'quests' | 'finished' | 'presents' | 'candy'>;

/** Marks which step `QuestProgress.step` meant, so changed quest data is noticed. */
const AT = 'at:';
/** Marks the errand Pip worked on last. The HUD follows it. */
export const TRACKED = 'tracked';

export const linkFlag = (step: Step, part: Part, index: number) => `${step.id}.${part.id}.${index}`;

/** The first four chapters are open to everyone who has met the mayor. */
export const met = (story: Story) => QUESTS.some((quest) => quest.id !== 'star' && story[quest.id].status !== 'locked');

/** How many links of a part are behind Pip. */
export function linksDone(progress: QuestProgress, step: Step, part: Part): number {
  let done = 0;
  while (done < part.chain.length && progress.flags[linkFlag(step, part, done)]) done++;
  return done;
}

export const partsDone = (progress: QuestProgress, step: Step) =>
  step.parts.filter((part) => linksDone(progress, step, part) === part.chain.length).length;

/** Every district the story has lit, with where its wave started. */
export function restored(story: Story, quests: readonly QuestDef[] = QUESTS): Map<DistrictId, Restore> {
  const lit = new Map<DistrictId, Restore>();
  for (const quest of quests) {
    const progress = story[quest.id];
    const done = progress.status === 'done';
    quest.steps.forEach((step, index) => {
      if (step.restores && (done || index < progress.step)) lit.set(step.restores.district, step.restores);
    });
    if (done) lit.set(quest.restores.district, quest.restores);
  }
  return lit;
}

/** Saved progress of one quest, made to fit the quest as it is written today. */
function fit(quest: QuestDef, saved: QuestProgress): QuestProgress {
  const { status, flags } = saved;
  if (status === 'done') return { status, step: quest.steps.length, flags };
  if (status === 'locked') return { status, step: 0, flags: {} };
  const marker = Object.keys(flags).find((key) => key.startsWith(AT) && flags[key]);
  const index = marker ? quest.steps.findIndex((step) => AT + step.id === marker) : saved.step;
  // The step is gone. Starting the errand again skips nothing and cannot leave Pip stuck.
  if (!quest.steps[index]) return { status, step: 0, flags: flags[TRACKED] ? { [TRACKED]: true } : {} };
  return { status: index > 0 ? 'active' : status, step: index, flags };
}

/** True when a link needs no event, because what it waits for has already happened. */
function already(link: Link, collected: ReadonlySet<string>, lit: ReadonlyMap<DistrictId, Restore>): boolean {
  if (link.on === 'item') return collected.has(link.id);
  return link.on === 'district' && lit.has(link.district);
}

/** Finishes every step with nothing left to wait for, and opens the chapters that have become due. */
function settle(story: Story, collected: ReadonlySet<string>, quests: readonly QuestDef[]): Story {
  const next = { ...story };
  if (met(next)) {
    for (const { id } of quests) if (id !== 'star' && next[id].status === 'locked') next[id] = { status: 'available', step: 0, flags: {} };
  }

  let moved = true;
  while (moved) {
    moved = false;
    const lit = restored(next, quests);
    for (const quest of quests) {
      const progress = next[quest.id];
      if (progress.status === 'locked' || progress.status === 'done') continue;
      const step = quest.steps[progress.step]!;
      const flags = { ...progress.flags };
      let finished = true;
      for (const part of step.parts) {
        part.chain.forEach((link, index) => {
          const key = linkFlag(step, part, index);
          // Links of a part happen in order, so an earlier one has to be done first.
          if (!flags[key] && (index === 0 || flags[linkFlag(step, part, index - 1)]) && already(link, collected, lit)) flags[key] = true;
          finished &&= flags[key] === true;
        });
      }
      if (!finished) continue;
      const following = quest.steps[progress.step + 1];
      for (const key of Object.keys(flags)) if (key.startsWith(AT)) delete flags[key];
      if (following) flags[AT + following.id] = true;
      next[quest.id] = { status: following ? 'active' : 'done', step: progress.step + 1, flags };
      moved = true;
    }
  }

  const gathered = quests.every(({ id }) => id === 'star' || next[id].status === 'done');
  const last = next.star;
  if (gathered && last.status === 'locked') next.star = { status: 'available', step: 0, flags: {} };
  else if (!gathered && last.status !== 'done' && last.status !== 'locked') next.star = { status: 'locked', step: 0, flags: {} };
  return next;
}

/** The story a save tells, repaired to fit the quests as they are now. A finished save has everything done. */
export function readStory(save: StorySave, quests: readonly QuestDef[] = QUESTS, ignore?: string): Story {
  const story = { ...save.quests };
  for (const quest of quests) {
    story[quest.id] = fit(quest, save.finished ? { ...story[quest.id], status: 'done' } : story[quest.id]);
  }
  const collected = new Set([...save.presents, ...save.candy]);
  if (ignore !== undefined) collected.delete(ignore);
  return settle(story, collected, quests);
}

export interface Waiting {
  quest: QuestId;
  step: Step;
  part: Part;
  index: number;
  link: Link;
}

/** Everything the story could take right now, in chapter order. */
export function waiting(story: Story, quests: readonly QuestDef[] = QUESTS): Waiting[] {
  const list: Waiting[] = [];
  for (const quest of quests) {
    const progress = story[quest.id];
    if (progress.status === 'locked' || progress.status === 'done') continue;
    const step = quest.steps[progress.step];
    if (!step) continue;
    for (const part of step.parts) {
      const index = linksDone(progress, step, part);
      const link = part.chain[index];
      if (link) list.push({ quest: quest.id, step, part, index, link });
    }
  }
  return list;
}

function matches(link: Link, event: StoryEvent): boolean {
  switch (event.on) {
    case 'interact':
      return link.on === 'interact' && link.id === event.id;
    case 'item':
      return link.on === 'item' && link.id === event.id;
    case 'talk':
      return link.on === 'talk' && link.npc === event.npc;
    case 'activity':
      return link.on === 'activity' && link.activity === event.activity;
    case 'district':
      return link.on === 'district' && link.district === event.district;
  }
}

export interface Advance {
  /** The story after the event, or null when the event means nothing to it. */
  story: Story | null;
  /** The story as it stood before. */
  before: Story;
}

export function advance(save: StorySave, event: StoryEvent, quests: readonly QuestDef[] = QUESTS): Advance {
  // An item may be in the save already by the time its event arrives, and must still count as news.
  const before = readStory(save, quests, event.on === 'item' ? event.id : undefined);
  const story = { ...before };
  let changed = false;

  if (event.on === 'talk' && event.npc === PROLOGUE.npc && !met(story)) {
    story.parcels = { status: 'available', step: 0, flags: {} };
    changed = true;
  } else {
    for (const { quest, step, part, index, link } of waiting(before, quests)) {
      if (!matches(link, event)) continue;
      const progress = story[quest];
      story[quest] = { ...progress, status: 'active', flags: { ...progress.flags, [linkFlag(step, part, index)]: true } };
      for (const { id } of quests) {
        if (id === quest || !story[id].flags[TRACKED]) continue;
        const { [TRACKED]: _, ...flags } = story[id].flags;
        story[id] = { ...story[id], flags };
      }
      story[quest] = { ...story[quest], flags: { ...story[quest].flags, [TRACKED]: true } };
      changed = true;
      // One conversation was read, so it moves one errand, the one `conversation` offered.
      if (event.on === 'talk') break;
    }
  }

  if (!changed) return { story: null, before };
  const collected = new Set([...save.presents, ...save.candy]);
  return { story: settle(story, collected, quests), before };
}

export interface Conversation {
  /** Which lines to show. */
  key: string;
  /** Reading them to the end moves the story on. */
  advances: boolean;
  quest: QuestId | null;
}

/**
 * What a story character has to say now, or null for anyone else. The dialogue module shows the lines for
 * `key`, then emits `dialogue:close`, which is all the story needs.
 */
export function conversation(story: Story, npc: string): Conversation | null {
  if (npc === PROLOGUE.npc && !met(story)) return { key: PROLOGUE.dialogue, advances: true, quest: null };
  for (const { quest, link } of waiting(story)) {
    if (link.on === 'talk' && link.npc === npc) return { key: link.dialogue, advances: true, quest };
  }
  const given = QUESTS.find((quest) => quest.giver === npc);
  if (!given) return null;
  const { status } = story[given.id];
  const mood = status === 'done' ? 'after' : status === 'locked' ? 'locked' : 'remind';
  return { key: `${given.id}.${mood}`, advances: false, quest: given.id };
}
