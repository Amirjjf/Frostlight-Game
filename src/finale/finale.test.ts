/** The ending without a screen: its course, skipping it, and what a save keeps of it. */
import { Group, PerspectiveCamera } from 'three';
import { describe, expect, test } from 'vitest';
import type { FinaleShow, Phase, Snowfolk } from '../contracts';
import { createEventBus } from '../core/events';
import { bindGameEvents, createGameStore, newSave, parseSave, QUEST_IDS } from '../state';
import { PLAYED_KEY, SAVE_KEY } from '../state/storage';
import { COURSE, createCourse, dipAt, type Moment, type Shot, shotAt, SKIP_HOLD } from './course';
import { createFinale } from './index';
import { finaleView } from './view';

const memory = () => {
  const data = new Map<string, string>();
  return { data, getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) };
};

const finished = () => {
  const save = newSave();
  for (const id of QUEST_IDS) save.quests[id] = { status: 'done', step: 9, flags: {} };
  return { ...save, finished: true };
};

/** Runs a course in small steps, holding the skip between two seconds, and records when each moment came. */
function run(holding: (time: number) => boolean = () => false) {
  const course = createCourse();
  const moments: Array<[Moment, number]> = [];
  let elapsed = 0;
  while (!course.done && elapsed < 60) {
    course.update(1 / 20, holding(elapsed), (moment) => moments.push([moment, elapsed]));
    elapsed += 1 / 20;
  }
  return { course, moments, elapsed };
}

describe('the course', () => {
  test('runs 25 to 35 seconds, with every moment once and in order', () => {
    const { moments, elapsed } = run();
    expect(moments.map(([moment]) => moment)).toEqual(['gather', 'lift', 'arrive', 'end']);
    expect(elapsed).toBeGreaterThan(25);
    expect(elapsed).toBeLessThan(35);
  });

  test('a held key skips to the end after a moment, and two taps do not add up', () => {
    const held = run((time) => time >= 5);
    expect(held.moments.map(([moment]) => moment)).toEqual(['gather', 'lift', 'end']);
    expect(held.elapsed).toBeCloseTo(5 + SKIP_HOLD, 0);
    expect(held.course.time).toBe(COURSE.end);
    const tapped = run((time) => (time > 3 && time < 3.5) || (time > 4 && time < 4.5));
    expect(tapped.moments.map(([moment]) => moment)).toContain('arrive');
  });

  test('a paused frame does nothing, and the picture dips only at the start', () => {
    const course = createCourse();
    course.update(0, true, () => expect.unreachable());
    expect(course.time).toBe(0);
    expect(dipAt(COURSE.dip / 2)).toBe(1);
    expect(dipAt(3)).toBe(0);
  });

  test('the camera stays above the ground, and holds still between cuts for those who ask for less movement', () => {
    const shot: Shot = { position: [0, 0, 0], target: [0, 0, 0], fov: 0 };
    for (let time = 0; time <= COURSE.end; time += 0.25) {
      for (const still of [false, true]) expect(shotAt(time, still, shot).position[1]).toBeGreaterThan(1);
    }
    const first = structuredClone(shotAt(1, true, shot));
    expect(shotAt(4, true, shot)).toEqual(first);
    expect(shotAt(4, false, shot)).not.toEqual(first);
  });
});

/** The director in a game of its own. The story has just been saved as finished, as the quest system does first. */
function stage(storage = memory(), save = newSave()) {
  storage.setItem(SAVE_KEY, JSON.stringify(save));
  const store = createGameStore(storage);
  const events = createEventBus();
  const log: string[] = [];
  const keys = new EventTarget();
  const camera = new PerspectiveCamera(50);
  const show: FinaleShow = {
    root: new Group(),
    begin: () => void log.push('begin'),
    settle: () => void log.push('settle'),
    clear: () => void log.push('clear'),
    update() {},
    dispose() {},
  };
  const pip = { root: new Group(), setMood() {}, play() {}, lookAt() {} } as unknown as Snowfolk;
  events.on('finale:end', () => log.push('finale:end'));
  const off = bindGameEvents(events, store);
  store.setState({ phase: 'playing' });
  const setPhase = (phase: Phase) => store.setState({ phase });
  const finale = createFinale({
    events, camera, pip, show, keys, store, setPhase,
    lights: { setRestoration: (district, value, seconds) => void log.push(`light ${district} ${value} ${seconds}`) },
    player: { teleport: () => void log.push('teleport') },
    groundHeight: () => 0,
    festival: {
      gather: () => void log.push('gather'),
      watch() {},
      cheer: () => void log.push('cheer'),
      release: () => void log.push('release'),
    },
    snapCamera: () => log.push('snap'),
  });
  return {
    store, events, log, camera, storage, finale,
    start() {
      store.getState().updateSave(() => finished());
      events.emit('finale:start', {});
    },
    live(seconds: number) {
      for (let i = 0; i < seconds * 20; i++) finale.update(1 / 20, i / 20);
    },
    key(type: 'keydown' | 'keyup', code: string, repeat = false) {
      keys.dispatchEvent(Object.assign(new Event(type), { code, repeat }));
    },
    close() {
      off();
      finale.dispose();
    },
  };
}

describe('the scene', () => {
  test('takes over, sends the light when the star arrives, ends once and waits on the closing screen', () => {
    const game = stage();
    game.log.length = 0;
    game.start();
    expect(game.store.getState().phase).toBe('cinematic');
    // The save says the star is home, but it has yet to fly.
    expect(game.log.at(-1)).toBe('clear');
    // A save made now puts Pip where free play will begin.
    expect(game.finale.savedPosition()).toEqual([0, 0, 8.6]);
    game.live(COURSE.arrive - 1);
    expect(game.log).toContain('begin');
    expect(game.log.join()).not.toContain('light');
    game.live(2);
    expect(game.log).toContain('light square 1 6');
    game.live(COURSE.end);
    expect(game.log.filter((entry) => entry === 'finale:end')).toHaveLength(1);
    expect(finaleView.getState().screen).toBe('end');
    expect(game.store.getState().phase).toBe('cinematic');
    finaleView.getState().keep();
    expect(game.store.getState().phase).toBe('playing');
    expect(finaleView.getState().screen).toBe('none');
    expect(game.log.slice(-3)).toEqual(['release', 'teleport', 'snap']);
    expect(game.camera.fov).toBe(50);
    game.close();
  });

  test('holding E or Esc skips to the finished city; the press that set the star does not count', () => {
    const game = stage();
    game.start();
    game.key('keydown', 'KeyE', true);
    game.live(2);
    expect(finaleView.getState().screen).toBe('scene');
    game.key('keydown', 'Escape');
    game.live(0.3);
    game.key('keyup', 'Escape');
    game.live(2);
    expect(finaleView.getState().screen).toBe('scene');
    game.log.length = 0;
    game.key('keydown', 'KeyE');
    game.live(1);
    expect(finaleView.getState().screen).toBe('end');
    expect(game.log).toEqual(['settle', 'light square 1 0', 'cheer', 'finale:end']);
    game.close();
  });

  test('a tab closed in the middle comes back after the end, with the star on the tree and nothing to replay', () => {
    const game = stage();
    game.start();
    game.live(5);
    game.close();
    expect(parseSave(game.storage.data.get(SAVE_KEY)!)?.finished).toBe(true);
    const again = stage(game.storage, parseSave(game.storage.data.get(SAVE_KEY)!)!);
    expect(again.log).toEqual(['settle']);
    expect(finaleView.getState().screen).toBe('none');
    again.close();
  });

  test('a new game takes the star down, and quitting from the closing screen leaves it up', () => {
    const game = stage();
    game.start();
    game.live(COURSE.end + 1);
    game.log.length = 0;
    game.store.setState({ phase: 'menu' });
    expect(finaleView.getState().screen).toBe('none');
    expect(game.log).toEqual(['settle']);
    game.store.getState().resetSave();
    expect(game.log).toEqual(['settle', 'clear']);
    game.close();
  });

  test('keeps the time played beside the save, and starts it again with a new game', () => {
    const storage = memory();
    storage.setItem(PLAYED_KEY, '600');
    const game = stage(storage);
    game.store.getState().addPlayTime(30);
    game.start();
    game.live(COURSE.end + 1);
    expect(finaleView.getState().played).toBe(630);
    expect(storage.data.get(PLAYED_KEY)).toBe('630');
    expect(createGameStore(storage).getState().playedSeconds()).toBe(630);
    game.store.getState().resetSave();
    expect(storage.data.get(PLAYED_KEY)).toBe('0');
    game.close();
  });
});
