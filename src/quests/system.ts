/** Joins the story to the running game: events in; save, objective, lights and events out. */
import { Vector3 } from 'three';
import type { DistrictId, GameContext, Interactions, System, WorldBuild } from '../contracts';
import { gameStore, type GameStore } from '../state';
import { DISTRICTS, QUESTS, STARTING_LIGHT } from './data';
import { advance, readStory, restored, type Story, waiting } from './engine';
import { type ActivityProgress, summarise } from './summary';
import type { Restore, StoryEvent } from './types';

export const WAVE_SECONDS = 6;
/** How near Pip has to be to a quest spot, in metres. */
const REACH = 1.8;

export function createQuests(
  context: { events: GameContext['events']; lights: Pick<GameContext['lights'], 'setRestoration'> },
  world: Pick<WorldBuild, 'spots'>,
  interactions: Pick<Interactions, 'add'>,
  store: GameStore = gameStore,
): System {
  const { events, lights } = context;
  /** Spot ids the story is waiting on. Only these offer a prompt. */
  const wanted = new Set<string>();
  /** Waves still spreading. Their districts count as restored when they arrive. */
  let waves: Array<{ district: DistrictId; left: number }> = [];
  /** Districts whose wave ran out on the last update, waiting to be reported. */
  let arrived: DistrictId[] = [];
  let activity: ActivityProgress | null = null;
  /** The quest record this system last acted on. Another one means a new game or a loaded save. */
  let seen: Story | null = null;

  const show = (story: Story) => {
    wanted.clear();
    for (const { link } of waiting(story)) if (link.on === 'interact') wanted.add(link.id);
    store.getState().setQuestSummary(summarise(story, activity));
  };

  /** Brings lights, prompts and objective in line with the save at once, without a wave or an event. */
  const sync = () => {
    const { save } = store.getState();
    seen = save.quests;
    waves = [];
    arrived = [];
    activity = null;
    const story = readStory(save);
    const lit = restored(story);
    for (const district of DISTRICTS) lights.setRestoration(district, lit.has(district) ? 1 : STARTING_LIGHT[district], 0);
    show(story);
  };

  const light = ({ district, origin, spot }: Restore) => {
    lights.setRestoration(district, 1, WAVE_SECONDS, world.spots.get(spot)?.position ?? origin);
    waves.push({ district, left: WAVE_SECONDS });
  };

  /** Lights what is still spreading at once. Nothing is reported: nobody is there to see it arrive. */
  const finishWaves = () => {
    for (const { district } of waves) lights.setRestoration(district, 1, 0);
    waves = [];
    arrived = [];
  };

  const handle = (event: StoryEvent) => {
    const { phase, save } = store.getState();
    if (phase === 'menu' || phase === 'loading') return;
    const { story, before } = advance(save, event);
    if (!story) return;

    // Stored first, so whoever hears the events below, and may answer with another, sees the new story.
    seen = story;
    activity = null;
    store.getState().updateSave((current) => ({ ...current, quests: story, finished: current.finished || story.star.status === 'done' }));
    show(story);

    const lit = restored(before);
    for (const [district, restore] of restored(story)) if (!lit.has(district)) light(restore);
    for (const { id, steps } of QUESTS) {
      const previous = before[id], next = story[id];
      if (JSON.stringify(next) === JSON.stringify(previous)) continue;
      events.emit('quest:changed', { quest: id, step: next.step });
      const completed = next.status === 'done' && previous.status !== 'done';
      const found = next.step > previous.step && steps[previous.step]?.findsFragment;
      if (found || (completed && id !== 'star')) events.emit('fragment:collected', { quest: id });
      if (completed && id === 'star') events.emit('finale:start', {});
    }
  };

  /** Puts the running activity's count on the objective line. */
  const count = (progress: ActivityProgress | null) => {
    activity = progress;
    store.getState().setQuestSummary(summarise(readStory(store.getState().save), activity));
  };

  const offs = [
    events.on('interact', ({ id }) => handle({ on: 'interact', id })),
    events.on('dialogue:close', ({ npc }) => handle({ on: 'talk', npc })),
    events.on('item:collected', ({ id }) => handle({ on: 'item', id })),
    events.on('activity:complete', ({ activity: id }) => handle({ on: 'activity', activity: id })),
    events.on('district:restored', ({ district }) => handle({ on: 'district', district })),
    events.on('activity:start', () => count(null)),
    events.on('activity:progress', count),
    store.subscribe((state, before) => {
      if (state.phase === 'menu' && before.phase !== 'menu') finishWaves();
      if (state.save.quests !== seen || state.questSummary === null) sync();
    }),
  ];

  // Spots the world does not have yet are left out, and join once it does.
  for (const quest of QUESTS) {
    for (const link of quest.steps.flatMap((step) => step.parts).flatMap((part) => part.chain)) {
      if (link.on !== 'interact') continue;
      const spot = world.spots.get(link.id);
      if (!spot) continue;
      const position = new Vector3(...spot.position);
      // The prompt measures from Pip's feet. Aim for the cat at roof height
      // as seen by a standing Pip, out of reach from the garden below.
      if (link.id === 'parcel.cat') position.y += 1.35;
      offs.push(
        interactions.add({
          id: link.id,
          position,
          radius: link.id === 'parcel.cat' ? 1.25 : REACH,
          prompt: link.prompt,
          enabled: () => wanted.has(link.id),
        }),
      );
    }
  }

  sync();

  return {
    update(dt) {
      // The light director runs after the story each frame, so a wave that ran out on the last update is only
      // now lit to its far edge.
      if (arrived.length) {
        const due = arrived;
        arrived = [];
        for (const district of due) events.emit('district:restored', { district });
      }
      for (let i = 0; i < waves.length; i++) {
        const wave = waves[i]!;
        wave.left -= dt;
        if (wave.left > 0) continue;
        arrived.push(wave.district);
        waves.splice(i--, 1);
      }
    },
    dispose() {
      offs.splice(0).forEach((off) => off());
      waves = [];
      arrived = [];
      wanted.clear();
    },
  };
}
