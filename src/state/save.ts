import type { QuestId, QuestProgress, SaveData, SnowfolkLook, Vec3 } from '../contracts';
import { PIP } from '../character/looks';
import { flag, idList, isObject, numberIn, oneOf, parseObject, type Json } from './validate';

export const SAVE_VERSION = 1;
export const START_POSITION: Vec3 = [0, 0, 88];
export const QUEST_IDS: readonly QuestId[] = ['parcels', 'market', 'snowballs', 'ice', 'star'];

const STATUSES = ['locked', 'available', 'active', 'done'] as const;
const HATS = ['pompom', 'tophat', 'beret', 'earmuffs', 'bonnet', 'baker', 'postal', 'none'] as const;
const WRAPS = ['scarf', 'shawl', 'bowtie', 'apron', 'none'] as const;
const PROPS = ['basket', 'lantern', 'broom', 'parcel', 'mug', 'telescope', 'wrench'] as const;

// Every chapter starts closed. Meeting the mayor opens the first four (see src/quests).
const newQuest = (): QuestProgress => ({ status: 'locked', step: 0, flags: {} });

function questRecord(make: (id: QuestId) => QuestProgress): Record<QuestId, QuestProgress> {
  return { parcels: make('parcels'), market: make('market'), snowballs: make('snowballs'), ice: make('ice'), star: make('star') };
}

export function newSave(): SaveData {
  return {
    version: SAVE_VERSION,
    quests: questRecord(newQuest),
    presents: [],
    candy: [],
    unlocked: [],
    look: { ...PIP },
    finished: false,
    position: START_POSITION,
  };
}

/**
 * Brings older data to the current shape, one version at a time. Returns null for data that is not a save
 * or comes from a newer build.
 */
function migrate(data: Json): Json | null {
  // Version 0 had no version field and could lack any field except the quests. The reader below fills the gaps.
  const version = data.version ?? 0;
  if (version !== 0 && version !== SAVE_VERSION) return null;
  return isObject(data.quests) ? { ...data, version: SAVE_VERSION } : null;
}

function readQuest(value: unknown): QuestProgress {
  const fresh = newQuest();
  if (!isObject(value)) return fresh;
  const flags: Record<string, boolean> = {};
  if (isObject(value.flags)) {
    for (const [key, set] of Object.entries(value.flags)) if (typeof set === 'boolean') flags[key] = set;
  }
  return {
    status: oneOf(value.status, STATUSES, fresh.status),
    step: Math.floor(numberIn(value.step, 0, 1000, 0)),
    flags,
  };
}

function colour(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
}

function readLook(value: unknown): SnowfolkLook {
  if (!isObject(value)) return { ...PIP };
  const prop = PROPS.find((name) => name === value.prop);
  return {
    height: numberIn(value.height, 0.5, 3, PIP.height),
    roundness: numberIn(value.roundness, 0, 1, PIP.roundness),
    hat: oneOf(value.hat, HATS, PIP.hat),
    hatColor: colour(value.hatColor, PIP.hatColor),
    wrap: oneOf(value.wrap, WRAPS, PIP.wrap),
    wrapColor: colour(value.wrapColor, PIP.wrapColor),
    wrapAccent: colour(value.wrapAccent, PIP.wrapAccent),
    mittenColor: colour(value.mittenColor, PIP.mittenColor),
    ...(prop ? { prop } : {}),
  };
}

/** A position outside the city would drop Pip into nothing, so it falls back to the start. */
function readPosition(value: unknown): Vec3 {
  if (!Array.isArray(value) || value.length !== 3) return START_POSITION;
  const [x, y, z] = value as unknown[];
  const inside = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && n >= min && n <= max;
  return inside(x, -130, 130) && inside(y, -10, 60) && inside(z, -140, 120) ? [x, y, z] : START_POSITION;
}

/** The stored save, repaired field by field, or null when there is nothing usable. */
export function parseSave(json: string | null): SaveData | null {
  const parsed = parseObject(json);
  const data = parsed && migrate(parsed);
  if (!data) return null;
  const quests = data.quests as Json;
  return {
    version: SAVE_VERSION,
    quests: questRecord((id) => readQuest(quests[id])),
    presents: idList(data.presents),
    candy: idList(data.candy),
    unlocked: idList(data.unlocked),
    look: readLook(data.look),
    finished: flag(data.finished, false),
    position: readPosition(data.position),
  };
}

/** Like `parseSave`, with a new game in place of broken data. */
export function loadSave(json: string): SaveData {
  return parseSave(json) ?? newSave();
}
