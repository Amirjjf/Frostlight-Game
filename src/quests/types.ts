/** The shape of the story. Quests are plain data; `engine.ts` is the only code that reads their rules. */
import type { ActivityId, DistrictId, QuestId, Vec3 } from '../contracts';

export type NpcId = 'mayor' | 'clove' | 'bram' | 'juniper' | 'nettle';

/** Something that happens in the game and can move the story on. */
export type StoryEvent =
  | { on: 'interact'; id: string }
  | { on: 'talk'; npc: string }
  | { on: 'item'; id: string }
  | { on: 'activity'; activity: ActivityId }
  | { on: 'district'; district: DistrictId };

/** What a step waits for. */
export type Trigger =
  /** E pressed on the world spot with this id. */
  | { on: 'interact'; id: string; prompt: string }
  /** A conversation with this person, read to its end. `dialogue` is the key of its lines. */
  | { on: 'talk'; npc: NpcId; dialogue: string }
  /** A present or candy cane with this id picked up, now or earlier. */
  | { on: 'item'; id: string }
  | { on: 'activity'; activity: ActivityId }
  /** A district lit by the story, now or earlier. */
  | { on: 'district'; district: DistrictId };

/** A trigger with the objective line shown while the story waits for it. */
export type Link = Trigger & { line: string };

/** One strand of a step. Its links happen in order; the strands of a step happen in any order. */
export interface Part {
  id: string;
  /** Short name for the journal's checklist. */
  label: string;
  chain: readonly Link[];
}

export interface Restore {
  district: DistrictId;
  /** Where the wave of light starts, from the map in docs/GAME_DESIGN.md. */
  origin: Vec3;
  /** A world spot that replaces `origin` once the world provides it. */
  spot: string;
}

export interface Step {
  /** Kept in the save, so renaming a step sends players on it back to the start of its quest. */
  id: string;
  line: string;
  /** What Pip writes in the journal once the step is behind them. */
  note: string;
  parts: readonly Part[];
  /** A district this step already lights, before the quest is finished. */
  restores?: Restore;
  /** Pip picks the chapter's star fragment up here, while the chapter still has something left to do. */
  findsFragment?: boolean;
}

export interface QuestDef {
  id: QuestId;
  giver: NpcId;
  place: string;
  /** How the journal introduces the chapter. */
  blurb: string;
  steps: readonly Step[];
  /** The district the quest's star fragment brings back. */
  restores: Restore;
}
