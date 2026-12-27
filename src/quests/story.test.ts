import { readFileSync } from 'node:fs';
import { PerspectiveCamera, Scene } from 'three';
import { describe, expect, test } from 'vitest';
import type { DistrictId, GameEvents, Interactable, QuestId, SaveData, Spot, Vec3 } from '../contracts';
import { createEventBus } from '../core/events';
import { createRandom } from '../core/random';
import { CityLights } from '../render/lights';
import { bindGameEvents } from '../state/bindings';
import { countProgress } from '../state/progress';
import { newSave, parseSave } from '../state/save';
import { type KeyValueStore, SAVE_KEY } from '../state/storage';
import { createGameStore } from '../state/store';
import { DISTRICTS, QUEST, QUESTS, STARTING_LIGHT } from './data';
import { advance, conversation, readStory, restored, waiting } from './engine';
import { fragmentsHeld, journalChapters } from './summary';
import { createQuests, WAVE_SECONDS } from './system';
import type { QuestDef, StoryEvent } from './types';

function memory(initial: Record<string, string> = {}): KeyValueStore & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

interface Wave {
  district: DistrictId;
  value: number;
  seconds: number;
  origin?: Vec3;
}

/** Every world spot the story names, somewhere in particular. */
function allSpots(): Map<string, Spot> {
  const ids = QUESTS.flatMap((quest) => quest.steps.flatMap((step) => step.parts.flatMap((part) => part.chain)))
    .flatMap((link) => (link.on === 'interact' ? [link.id] : []));
  return new Map(ids.map((id, k) => [id, { id, position: [k, 0, 0], facing: 0, district: 'square' }]));
}

/** The running game around the story, built from storage as a page load would. */
function boot(storage: ReturnType<typeof memory>, spots = allSpots()) {
  const events = createEventBus();
  const store = createGameStore(storage);
  const lit = new Map<DistrictId, number>();
  const waves: Wave[] = [];
  const items = new Map<string, Interactable>();
  const heard: Array<[keyof GameEvents, unknown]> = [];
  for (const type of ['quest:changed', 'fragment:collected', 'district:restored', 'finale:start'] as const) {
    events.on(type, (payload) => heard.push([type, payload]));
  }
  const system = createQuests(
    {
      events,
      lights: {
        setRestoration(district, value, seconds, origin) {
          lit.set(district, value);
          if (seconds > 0) waves.push({ district, value, seconds, origin });
        },
      },
    },
    { spots },
    { add: (item) => (items.set(item.id, item), () => void items.delete(item.id)) },
    store,
  );
  const off = bindGameEvents(events, store);
  store.setState({ phase: 'menu' });
  store.setState({ phase: 'playing' });
  return {
    events,
    store,
    lit,
    waves,
    items,
    heard,
    system,
    save: () => store.getState().save,
    stored: () => parseSave(storage.data.get(SAVE_KEY) ?? null),
    prompts: () => [...items.values()].filter((item) => item.enabled()).map((item) => item.id).sort(),
    close() {
      off();
      system.dispose();
    },
  };
}

type Game = ReturnType<typeof boot>;

function send(game: Game, event: StoryEvent): void {
  if (event.on === 'interact') game.events.emit('interact', { id: event.id });
  else if (event.on === 'talk') game.events.emit('dialogue:close', { npc: event.npc });
  else if (event.on === 'activity') game.events.emit('activity:complete', { activity: event.activity, score: 1 });
  else throw new Error(`The story has no ${event.on} step`);
}

/** Everything a reload has to bring back. */
function picture(game: Game) {
  const { quests, finished } = game.save();
  return {
    quests,
    finished,
    summary: game.store.getState().questSummary,
    lit: DISTRICTS.filter((id) => game.lit.get(id) === 1),
    prompts: game.prompts(),
  };
}

const talk = (npc: string): StoryEvent => ({ on: 'talk', npc });
const use = (id: string): StoryEvent => ({ on: 'interact', id });
const done = (activity: 'lightPuzzle' | 'snowballRange' | 'iceTrail' | 'beacons'): StoryEvent => ({ on: 'activity', activity });

/** The events of each chapter, written out so that the test does not merely repeat the data back. */
const SCRIPT: Record<QuestId, StoryEvent[]> = {
  parcels: [
    talk('clove'), use('parcel.sled'), use('door.holly'), use('parcel.musicbox'), use('door.bell'),
    use('parcel.cat'), use('door.candle'), talk('clove'),
  ],
  market: [talk('bram'), done('lightPuzzle'), talk('bram')],
  snowballs: [talk('juniper'), done('snowballRange'), talk('juniper')],
  ice: [talk('nettle'), done('iceTrail'), use('ice.fragment')],
  star: [talk('mayor'), use('flame.lantern'), done('beacons'), use('fragment.hill'), use('tree.star')],
};

const FIRST_FOUR = ['parcels', 'market', 'snowballs', 'ice'] as const;

function permutations<T>(list: readonly T[]): T[][] {
  if (list.length < 2) return [[...list]];
  return list.flatMap((first, at) => permutations(list.filter((_, k) => k !== at)).map((rest) => [first, ...rest]));
}

/** Plays `events` from a fresh save, reloading the page after every one. */
function playWithReloads(events: StoryEvent[]) {
  const storage = memory();
  let game = boot(storage);
  game.store.getState().resetSave();
  const heard: Game['heard'] = [];
  const waves: Wave[] = [];
  for (const [k, event] of events.entries()) {
    const before = JSON.stringify(game.save().quests);
    send(game, event);
    expect(JSON.stringify(game.save().quests), `event ${k} ${JSON.stringify(event)} moved nothing`).not.toBe(before);
    // Let any wave arrive, so that its event is part of the record: it is reported the update after.
    game.system.update(WAVE_SECONDS, 0);
    game.system.update(0, 0);
    heard.push(...game.heard);
    waves.push(...game.waves);
    const was = picture(game);
    expect(game.stored()?.quests).toEqual(game.save().quests);
    game.close();
    game = boot(storage);
    expect(picture(game), `reload after event ${k}`).toEqual(was);
    expect(game.waves, 'a reload lights districts at once').toEqual([]);
    expect(game.heard).toEqual([]);
  }
  return { game, heard, waves };
}

function expectFinished({ game, heard, waves }: ReturnType<typeof playWithReloads>) {
  expect(game.save().finished).toBe(true);
  expect(countProgress(game.save()).fragments).toBe(5);
  expect(DISTRICTS.filter((id) => game.lit.get(id) === 1)).toEqual(DISTRICTS);
  expect(game.prompts()).toEqual([]);
  expect(game.store.getState().questSummary?.title).toBe('The star is home');
  const of = (type: keyof GameEvents) => heard.filter(([name]) => name === type).map(([, payload]) => payload);
  expect(of('fragment:collected').map((payload) => (payload as { quest: QuestId }).quest).sort()).toEqual([...QUESTS.map((q) => q.id)].sort());
  expect(of('finale:start')).toHaveLength(1);
  expect(of('district:restored').map((payload) => (payload as { district: DistrictId }).district).sort()).toEqual([...DISTRICTS].sort());
  expect(waves.map((wave) => wave.district).sort()).toEqual([...DISTRICTS].sort());
}

describe('the whole story, saved and reloaded after every step', () => {
  test('collects the five fragments in playthrough order and places the finished star last', () => {
    const { game, heard } = playWithReloads([talk('mayor'), ...FIRST_FOUR.flatMap((id) => SCRIPT[id]), ...SCRIPT.star]);
    expect(heard.filter(([event, payload]) => event === 'fragment:collected' || event === 'finale:start'
      || (event === 'quest:changed' && (payload as { quest: QuestId }).quest === 'star'
        && (payload as { step: number }).step >= 4))).toEqual([
      ['fragment:collected', { quest: 'parcels' }],
      ['fragment:collected', { quest: 'market' }],
      ['fragment:collected', { quest: 'snowballs' }],
      ['fragment:collected', { quest: 'ice' }],
      ['quest:changed', { quest: 'star', step: 4 }],
      ['fragment:collected', { quest: 'star' }],
      ['quest:changed', { quest: 'star', step: 5 }],
      ['finale:start', {}],
    ]);
    expect(game.save().finished).toBe(true);
    game.close();
  });

  test.each(permutations(FIRST_FOUR).map((order) => [order.join(', '), order] as const))('in the order %s', (_name, order) => {
    expectFinished(playWithReloads([talk('mayor'), ...order.flatMap((id) => SCRIPT[id]), ...SCRIPT.star]));
  });

  test.each(permutations(['sled', 'musicbox', 'cat']).map((order) => [order.join(', '), order] as const))(
    'with the parcels delivered %s',
    (_name, order) => {
      const doors: Record<string, string> = { sled: 'door.holly', musicbox: 'door.bell', cat: 'door.candle' };
      const parcels = [talk('clove'), ...order.flatMap((id) => [use(`parcel.${id}`), use(doors[id]!)]), talk('clove')];
      expectFinished(playWithReloads([talk('mayor'), ...parcels, ...SCRIPT.market, ...SCRIPT.snowballs, ...SCRIPT.ice, ...SCRIPT.star]));
    },
  );

  test.each([1, 2, 3, 4, 5, 6, 7, 8])('with the errands mixed together, seed %i', (seed) => {
    const random = createRandom(seed)('mix');
    const left = FIRST_FOUR.map((id) => [...SCRIPT[id]]);
    // The three parcels are picked up before any is delivered, so Pip carries all of them.
    if (seed % 2) left[0] = [0, 1, 3, 5, 2, 4, 6, 7].map((at) => SCRIPT.parcels[at]!);
    const mixed: StoryEvent[] = [];
    while (left.some((list) => list.length)) {
      const open = left.filter((list) => list.length);
      mixed.push(open[Math.floor(random() * open.length)]!.shift()!);
    }
    expectFinished(playWithReloads([talk('mayor'), ...mixed, ...SCRIPT.star]));
  });
});

describe('order and gating', () => {
  test('nothing counts before the mayor is met', () => {
    const game = boot(memory());
    for (const id of FIRST_FOUR) for (const event of SCRIPT[id]) send(game, event);
    expect(game.save().quests).toEqual(newSave().quests);
    expect(game.prompts()).toEqual([]);
    expect(game.store.getState().questSummary?.line).toContain('Mayor Marzipan');
    send(game, talk('mayor'));
    expect(FIRST_FOUR.map((id) => game.save().quests[id].status)).toEqual(['available', 'available', 'available', 'available']);
    expect(game.save().quests.star.status).toBe('locked');
  });

  test('the last chapter waits for all four fragments', () => {
    const game = boot(memory());
    send(game, talk('mayor'));
    for (const id of ['parcels', 'market', 'snowballs'] as const) SCRIPT[id].forEach((event) => send(game, event));
    for (const event of SCRIPT.star) send(game, event);
    expect(game.save().quests.star.status).toBe('locked');
    SCRIPT.ice.forEach((event) => send(game, event));
    expect(game.save().quests.star.status).toBe('available');
    expect(game.store.getState().questSummary?.title).toBe('The Last Fragment');
  });

  test('a step takes only its own event, and only once', () => {
    const game = boot(memory());
    send(game, talk('mayor'));
    send(game, done('lightPuzzle'));
    expect(game.save().quests.market.status).toBe('available');
    send(game, use('parcel.sled'));
    expect(game.save().quests.parcels.status).toBe('available');
    send(game, talk('bram'));
    send(game, talk('bram'));
    expect(game.save().quests.market).toMatchObject({ status: 'active', step: 1 });
  });

  test('only the spots the story waits for offer a prompt', () => {
    const game = boot(memory());
    send(game, talk('mayor'));
    send(game, talk('clove'));
    expect(game.prompts()).toEqual(['parcel.cat', 'parcel.musicbox', 'parcel.sled']);
    send(game, use('parcel.cat'));
    expect(game.prompts()).toEqual(['door.candle', 'parcel.musicbox', 'parcel.sled']);
    send(game, use('door.candle'));
    expect(game.prompts()).toEqual(['parcel.musicbox', 'parcel.sled']);
  });

  test('a world without the spots is left alone', () => {
    const game = boot(memory(), new Map());
    expect(game.items.size).toBe(0);
  });

  test('events in the menu do not move the story', () => {
    const game = boot(memory());
    game.store.setState({ phase: 'menu' });
    send(game, talk('mayor'));
    expect(game.save().quests.parcels.status).toBe('locked');
  });

  test('a disposed system hears nothing', () => {
    const game = boot(memory());
    game.system.dispose();
    send(game, talk('mayor'));
    expect(game.save().quests.parcels.status).toBe('locked');
    expect(game.items.size).toBe(0);
  });
});

describe('objective, conversation and journal', () => {
  test('the objective follows the errand Pip worked on last', () => {
    const game = boot(memory());
    const line = () => game.store.getState().questSummary;
    send(game, talk('mayor'));
    send(game, talk('clove'));
    expect(line()).toEqual({ title: 'The Missing Parcels', line: 'Find the three lost parcels (0 of 3)' });
    send(game, talk('bram'));
    expect(line()?.title).toBe('Light the Market');
    game.events.emit('activity:progress', { activity: 'lightPuzzle', done: 2, total: 5 });
    expect(line()?.line).toBe('Turn the lanterns to lead the glow to every stall (2 of 5)');
    send(game, use('parcel.sled'));
    expect(line()?.line).toBe('Take the parcel to the holly-wreath door (0 of 3)');
    send(game, use('door.holly'));
    expect(line()?.line).toBe('Find the three lost parcels (1 of 3)');
  });

  test('each character has something fitting to say', () => {
    const game = boot(memory());
    const says = (npc: string) => conversation(readStory(game.save()), npc)?.key;
    expect([says('mayor'), says('clove'), says('a stranger')]).toEqual(['mayor.welcome', 'parcels.locked', undefined]);
    send(game, talk('mayor'));
    expect([says('mayor'), says('clove'), says('juniper')]).toEqual(['star.locked', 'parcels.ask', 'snowballs.ask']);
    send(game, talk('juniper'));
    expect(says('juniper')).toBe('snowballs.remind');
    send(game, done('snowballRange'));
    expect(says('juniper')).toBe('snowballs.prize');
    send(game, talk('juniper'));
    expect(says('juniper')).toBe('snowballs.after');
    for (const id of ['parcels', 'market', 'ice'] as const) SCRIPT[id].forEach((event) => send(game, event));
    expect(says('mayor')).toBe('star.ask');
  });

  test('the journal tells what is done and what is next', () => {
    const game = boot(memory());
    let page = journalChapters(game.save());
    expect(page.chapters.map((chapter) => chapter.status)).toEqual(Array(5).fill('locked'));
    expect(page.chapters[0]!.next).toContain('Mayor Marzipan');
    send(game, talk('mayor'));
    send(game, talk('clove'));
    send(game, use('parcel.musicbox'));
    send(game, use('door.bell'));
    page = journalChapters(game.save());
    expect(page.current).toBe('parcels');
    const parcels = page.chapters[0]!;
    expect(parcels.notes).toEqual([QUEST.parcels.steps[0]!.note]);
    expect(parcels.checklist.map((item) => item.done)).toEqual([false, true, false]);
    expect(page.chapters[4]!.next).toContain('four fragments');
    SCRIPT.market.forEach((event) => send(game, event));
    const market = journalChapters(game.save()).chapters[1]!;
    expect(market).toMatchObject({ status: 'done', next: null, checklist: [] });
    expect(market.notes).toHaveLength(3);
  });
});

describe('light', () => {
  test('each fragment sends a wave from its own place', () => {
    const spots = allSpots().set('wave.market', { id: 'wave.market', position: [60, 1, 3], facing: 0, district: 'market' });
    const game = boot(memory(), spots);
    send(game, talk('mayor'));
    SCRIPT.parcels.forEach((event) => send(game, event));
    SCRIPT.market.forEach((event) => send(game, event));
    expect(game.waves).toEqual([
      { district: 'lane', value: 1, seconds: WAVE_SECONDS, origin: [-50, 0, 0] },
      { district: 'market', value: 1, seconds: WAVE_SECONDS, origin: [60, 1, 3] },
    ]);
    expect(game.heard.filter(([type]) => type === 'district:restored')).toEqual([]);
    game.system.update(WAVE_SECONDS / 2, 0);
    game.system.update(WAVE_SECONDS / 2, 0);
    game.system.update(WAVE_SECONDS, 0);
    expect(game.heard.filter(([type]) => type === 'district:restored')).toHaveLength(2);
  });

  test('a new game and a loaded save set every district at once', () => {
    const game = boot(memory());
    send(game, talk('mayor'));
    SCRIPT.ice.forEach((event) => send(game, event));
    const save = structuredClone(game.save());
    expect(game.lit.get('lake')).toBe(1);
    game.store.getState().resetSave();
    expect(game.lit.get('lake')).toBe(STARTING_LIGHT.lake);
    expect(game.store.getState().questSummary?.line).toContain('Mayor Marzipan');
    game.store.setState({ save });
    expect(game.lit.get('lake')).toBe(1);
    game.system.update(WAVE_SECONDS, 0);
    expect(game.heard.filter(([type]) => type === 'district:restored')).toEqual([]);
  });
});

describe('the end of a wave', () => {
  /** The story and the light director run as in the game: the story first, then the light, every frame. */
  function city() {
    const events = createEventBus();
    const store = createGameStore(null);
    const lights = new CityLights(new Scene(), new PerspectiveCamera());
    const system = createQuests({ events, lights }, { spots: new Map() }, { add: () => () => {} }, store);
    store.setState({ phase: 'playing' });
    const restoredAt: Array<{ district: DistrictId; level: number; far: number }> = [];
    events.on('district:restored', ({ district }) => {
      // The far side of the district is the last to light.
      restoredAt.push({ district, level: lights.getRestoration(district), far: lights.waves[district].value.at([90, 0, 90]) });
    });
    const run = (frames: number, dt: number) => {
      for (let i = 0; i < frames; i++) {
        system.update(dt, 0);
        lights.update(dt);
      }
    };
    events.emit('dialogue:close', { npc: 'mayor' });
    SCRIPT.market.forEach((event) => send({ events } as Game, event));
    return { events, store, lights, system, restoredAt, run };
  }

  test.each([1 / 60, 1 / 144, 0.1])('is reported once the light is fully there, at steps of %f s', (dt) => {
    const game = city();
    game.run(Math.ceil(WAVE_SECONDS / dt) + 3, dt);
    expect(game.restoredAt).toEqual([{ district: 'market', level: 1, far: 1 }]);
  });

  test('is finished quietly when the player leaves for the title screen', () => {
    const game = city();
    game.run(60, 1 / 60);
    expect(game.lights.getRestoration('market')).toBeLessThan(1);
    game.store.setState({ phase: 'menu' });
    expect(game.lights.getRestoration('market')).toBe(1);
    game.run(600, 1 / 60);
    game.store.setState({ phase: 'playing' });
    game.run(600, 1 / 60);
    expect(game.restoredAt).toEqual([]);
    expect(game.lights.getRestoration('market')).toBe(1);
  });
});

describe('the fifth fragment', () => {
  test('is in the journal from the moment it is picked up, and the chapter ends when the star is placed', () => {
    const game = boot(memory());
    send(game, talk('mayor'));
    for (const id of FIRST_FOUR) SCRIPT[id].forEach((event) => send(game, event));
    const held = () => journalChapters(game.save()).chapters.map((chapter) => chapter.found);
    SCRIPT.star.slice(0, 3).forEach((event) => send(game, event));
    expect(held()).toEqual([true, true, true, true, false]);
    expect(fragmentsHeld(game.save())).toBe(4);

    send(game, use('fragment.hill'));
    expect(held()).toEqual([true, true, true, true, true]);
    expect(fragmentsHeld(game.save())).toBe(5);
    expect(journalChapters(game.save()).chapters[4]).toMatchObject({ status: 'active', next: 'Bring the star home to the Great Tree' });

    send(game, use('tree.star'));
    expect(journalChapters(game.save()).chapters[4]!.status).toBe('done');
    expect(fragmentsHeld(game.save())).toBe(5);
  });
});

describe('saves from other versions of the story', () => {
  const loaded = (change: (save: SaveData) => void) => {
    const save = newSave();
    change(save);
    const game = boot(memory({ [SAVE_KEY]: JSON.stringify(save) }));
    return { game, story: readStory(game.save()) };
  };

  test.each([
    ['a step number past the end', { step: 40, flags: {} }],
    ['a step that was removed', { step: 1, flags: { 'at:wrapping': true, 'deliver.sled.0': true } }],
  ])('%s starts the errand again, and it can be finished', (_name, saved) => {
    const { game, story } = loaded((save) => (save.quests.parcels = { status: 'active', ...saved }));
    expect(story.parcels).toEqual({ status: 'active', step: 0, flags: {} });
    SCRIPT.parcels.forEach((event) => send(game, event));
    expect(game.save().quests.parcels.status).toBe('done');
  });

  test('a saved step is found again after others are added before it', () => {
    const { story } = loaded((save) => (save.quests.star = { status: 'active', step: 0, flags: { 'at:beacons': true } }));
    // The other four are not done, so the last chapter cannot be open yet.
    expect(story.star.status).toBe('locked');
    const { story: kept } = loaded((save) => {
      for (const id of FIRST_FOUR) save.quests[id] = { status: 'done', step: 9, flags: {} };
      save.quests.star = { status: 'active', step: 0, flags: { 'at:beacons': true } };
    });
    expect(kept.star).toMatchObject({ status: 'active', step: 2 });
  });

  test('a part that was completed but never counted moves on', () => {
    const { story } = loaded((save) => {
      const flags: Record<string, boolean> = {};
      for (const id of ['sled', 'musicbox', 'cat']) flags[`deliver.${id}.0`] = flags[`deliver.${id}.1`] = true;
      save.quests.parcels = { status: 'active', step: 1, flags };
    });
    expect(story.parcels.step).toBe(2);
  });

  test('a finished story keeps the city open', () => {
    const { game } = loaded((save) => (save.finished = true));
    expect(DISTRICTS.every((id) => game.lit.get(id) === 1)).toBe(true);
    expect(game.store.getState().questSummary?.line).toContain('Enjoy');
    expect(countProgress(readyToCount(game)).fragments).toBe(5);
    const before = game.save();
    for (const list of Object.values(SCRIPT)) list.forEach((event) => send(game, event));
    send(game, talk('mayor'));
    expect(game.save()).toEqual(before);
    expect(game.heard).toEqual([]);
  });
});

/** The counters read the save itself, so a repaired story has to be read first. */
function readyToCount(game: Game): SaveData {
  return { ...game.save(), quests: readStory(game.save()) };
}

describe('items and districts as steps', () => {
  const quests: QuestDef[] = [
    {
      ...QUEST.parcels,
      steps: [
        { id: 'find', line: 'Find the red cane', note: '', parts: [{ id: 'only', label: '', chain: [{ on: 'item', id: 'candy.01', line: '' }] }] },
        { id: 'glow', line: 'Wait for the market', note: '', parts: [{ id: 'only', label: '', chain: [{ on: 'district', district: 'market', line: '' }] }] },
      ],
    },
    { ...QUEST.market, steps: [QUEST.market.steps[1]!] },
  ];
  const open = () => {
    const save = newSave();
    save.quests.parcels.status = save.quests.market.status = 'available';
    return save;
  };

  test('complete on their events', () => {
    const save = open();
    // The pickup is in the save before the story hears of it.
    save.candy = ['candy.01'];
    const first = advance(save, { on: 'item', id: 'candy.01' }, quests);
    expect(first.story?.parcels).toMatchObject({ status: 'active', step: 1 });
    const second = advance({ ...save, quests: first.story! }, { on: 'district', district: 'market' }, quests);
    expect(second.story?.parcels.status).toBe('done');
  });

  test('count when they happened before the step was reached', () => {
    const save = open();
    save.candy = ['candy.01'];
    const lit = advance(save, { on: 'activity', activity: 'lightPuzzle' }, quests).story!;
    expect(restored(lit, quests).has('market')).toBe(true);
    expect(lit.parcels.status).toBe('done');
    expect(waiting(lit, quests)).toEqual([]);
  });
});

test('docs/STORY_IDS.md lists every id the story needs', () => {
  const doc = readFileSync(new URL('../../docs/STORY_IDS.md', import.meta.url), 'utf8');
  const links = QUESTS.flatMap((quest) => quest.steps.flatMap((step) => step.parts.flatMap((part) => part.chain)));
  const ids = [
    ...allSpots().keys(),
    ...QUESTS.map((quest) => quest.restores.spot),
    ...QUESTS.flatMap((quest) => quest.steps.flatMap((step) => (step.restores ? [step.restores.spot] : []))),
    ...QUESTS.map((quest) => `npc.${quest.giver}`),
    ...links.flatMap((link) => (link.on === 'talk' ? [link.dialogue] : link.on === 'activity' ? [link.activity] : [])),
  ];
  for (const id of ids) expect(doc, id).toContain(`\`${id}\``);
});
