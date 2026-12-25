import { describe, expect, test, vi } from 'vitest';
import { Group, PerspectiveCamera } from 'three';
import type { Motion, WorldBuild } from '../contracts';
import { createEventBus } from '../core/events';
import { createDialogue } from '../npc/dialogue';
import { CityCues, ListenerSpace } from './city';
import { bindSnowballCues, bindStoryCues, DialogueCues, PipCues, voicePitch, type Play } from './cues';

const feet = { x: 0, y: 0, z: 0 };
const idle: Motion = { speed: 0, grounded: true, turn: 0, verticalSpeed: 0, skating: false };

describe('audio cues', () => {
  test('paces surface-specific footfalls from Pip’s gait and skips idle and frozen motion', () => {
    const play = vi.fn<Play>();
    let surface: 'snow' | 'cobble' | 'ice' = 'snow';
    const pip = new PipCues(play, feet, () => surface);
    const step = (speed: number, seconds = 2, skating = false) => {
      for (let i = 0; i < seconds * 60; i++) pip.update(1 / 60, { ...idle, speed, skating }, 1.35, true, 1, true);
    };
    step(0);
    expect(play).not.toHaveBeenCalled();
    pip.update(0, { ...idle, speed: 5.4 }, 1.35, true, 1, true);
    expect(play).not.toHaveBeenCalled();
    step(2.6);
    const walking = play.mock.calls.length;
    expect(walking).toBeGreaterThanOrEqual(4);
    expect(play.mock.calls.every(([id]) => id === 'snow')).toBe(true);

    play.mockClear();
    surface = 'cobble';
    step(5.4);
    expect(play.mock.calls.length).toBeGreaterThan(walking);
    expect(play.mock.calls.every(([id]) => id === 'cobble')).toBe(true);

    play.mockClear();
    surface = 'ice';
    step(2.6, 2, true);
    expect(play.mock.calls.length).toBeLessThan(walking);
    expect(play.mock.calls.length).toBeGreaterThan(0);
    expect(play.mock.calls.every(([id]) => id === 'ice')).toBe(true);
  });

  test('plays takeoff, landing, scarf and Pip replies with a gesture cooldown', () => {
    const play = vi.fn<Play>();
    const pip = new PipCues(play, feet, () => 'snow');
    const step = (motion: Motion, teleport = 0) => pip.update(1 / 60, motion, 1.35, true, teleport, true);
    step(idle);
    step({ ...idle, grounded: false, verticalSpeed: 5.6 });
    step({ ...idle, grounded: false, verticalSpeed: -5.3 });
    step(idle);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['jump', 'land', 'scarf']);
    step({ ...idle, grounded: false, verticalSpeed: -4 });
    step(idle, 1);
    expect(play.mock.calls).toHaveLength(3);
    pip.gesture('wave', true);
    pip.gesture('cheer', true);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['jump', 'land', 'scarf', 'pip']);
  });

  test('whooshes on every throw, however quickly, and keeps the scarf rustle to its own pace', () => {
    const play = vi.fn<Play>();
    const pip = new PipCues(play, feet, () => 'snow');
    pip.gesture('throw', true);
    pip.gesture('throw', true);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['throw', 'scarf', 'throw']);
    play.mockClear();
    pip.gesture('throw', false);
    expect(play.mock.calls).toEqual([['throw', 0.9, feet, 15]]);
  });

  test('bursts differently on snow, on a wall and on one of the snowfolk', () => {
    const events = createEventBus();
    const play = vi.fn<Play>();
    let active = true;
    // A drift half a metre deep east of the middle.
    const unbind = bindSnowballCues(events, play, () => active, (x) => (x > 0 ? 0.5 : 0));
    const hit = (target: string | null, x: number, y: number) => events.emit('snowball:hit', { target, position: [x, y, 2] });
    const heard = () => play.mock.calls.map(([id]) => id);
    hit(null, -1, 0.095);
    hit(null, 1, 0.58);
    hit(null, -1, 1.4);
    hit('baker', -1, 1);
    expect(heard()).toEqual(['splatSnow', 'splatSnow', 'splatWall', 'splatFolk']);
    expect(play.mock.calls.at(-1)![2]).toEqual({ x: -1, y: 1, z: 2 });
    play.mockClear();
    active = false;
    hit('baker', -1, 1);
    active = true;
    unbind();
    hit('baker', -1, 1);
    expect(play).not.toHaveBeenCalled();
  });

  test('mumbles through typewriter ticks with character pitch and stays quiet on skips', () => {
    const play = vi.fn<Play>();
    const speech = createDialogue();
    const cues = new DialogueCues(play, () => 0.5);
    const read = () => cues.update(1 / 60, speech.store.getState().talk, feet);
    speech.open('baker', 'Baker', [{ text: 'Good evening, Pip. Please enjoy some warm cocoa.' }], () => {});
    for (let i = 0; i < 36; i++) {
      speech.tick(1 / 60);
      read();
    }
    expect(play.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(play.mock.calls.every(([id, , at, , pitch]) => id === 'mumble' && at === feet && pitch === voicePitch('baker'))).toBe(true);
    play.mockClear();
    speech.press();
    read();
    speech.abandon();
    read();
    speech.open('cocoa', 'Cocoa', [{ text: 'Hot cocoa!' }], () => {}, true);
    read();
    expect(play).not.toHaveBeenCalled();
    speech.abandon();
    read();
    speech.open('cocoa', 'Cocoa', [{ text: 'Hot cocoa!' }], () => {});
    speech.tick(0.04);
    cues.update(0.04, speech.store.getState().talk, feet);
    expect(play).toHaveBeenCalledWith('mumble', 0.69, feet, 13, voicePitch('cocoa'));
    expect(voicePitch('cocoa')).not.toBe(voicePitch('baker'));
  });

  test('dispatches game events and releases listeners on teardown', () => {
    const events = createEventBus();
    const play = vi.fn<Play>();
    const wave = vi.fn();
    const pause = vi.fn();
    const door = { x: 7, y: 0, z: 8 };
    let active = true;
    const unbind = bindStoryCues(events, play, () => active, (id) => id === 'door.bell' ? door : undefined, wave, pause, feet);
    events.emit('fragment:collected', { quest: 'parcels' });
    events.emit('item:collected', { kind: 'candy', id: 'candy.01' });
    events.emit('interact', { id: 'door.bell' });
    events.emit('interact', { id: 'parcel.sled' });
    events.emit('interact', { id: 'npc.mayor' });
    expect(play.mock.calls).toEqual([
      ['fragment'], ['candy', 0.9, feet, 19], ['door', 0.75, door, 13], ['sled', 0.84, feet, 13],
    ]);
    events.emit('district:restoring', { district: 'lane', seconds: 6, origin: [-50, 0, 0] });
    expect(wave).toHaveBeenCalledWith('lane', 6, { x: -50, y: 0, z: 0 });
    events.emit('pause', { paused: true });
    expect(pause).toHaveBeenCalledWith(true);
    play.mockClear();
    active = false;
    events.emit('fragment:collected', { quest: 'parcels' });
    expect(play).not.toHaveBeenCalled();
    unbind();
    active = true;
    events.emit('item:collected', { kind: 'present', id: 'present.01' });
    events.emit('pause', { paused: false });
    expect(play).not.toHaveBeenCalled();
    expect(pause).toHaveBeenCalledTimes(1);
  });

  test('pans against the rotated camera and attenuates with distance', () => {
    const camera = new PerspectiveCamera();
    const space = new ListenerSpace(camera);
    const location = { x: 3, y: 0, z: 0 };
    space.locate(location, 12);
    const towardRight = space.pan;
    expect(towardRight).toBeGreaterThan(0.6);
    expect(space.gain).toBeGreaterThan(0.5);
    camera.rotation.y = Math.PI;
    space.locate(location, 12);
    expect(space.pan).toBeCloseTo(-towardRight);
    camera.position.x = -12;
    space.locate(location, 12);
    expect(space.gain).toBe(0);
  });

  test('restoration clicks as the wave reaches a dark lamp and clears pending clicks on reset', () => {
    const play = vi.fn<Play>();
    const camera = new PerspectiveCamera();
    const world: WorldBuild = {
      root: new Group(), colliders: [], spots: new Map(), paths: new Map(), views: new Map(),
      update() {}, groundHeight: () => 0, groundKind: () => 'snow', interiors: new Map(), districtAt: () => 'row',
    };
    const city = new CityCues(world, [
      { position: [0, 3, 0], color: '#ffc756', district: 'row', intensity: 22, range: 11 },
      { position: [0, 3, 1], color: '#ffc756', district: 'row', intensity: 22, range: 11, alwaysOn: true },
    ], new Map(), camera, new ListenerSpace(camera), () => 0, play, () => 0.5);
    city.restore('row', 6, feet);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['restoration']);
    for (let i = 0; i < 10; i++) city.update(0.1, null, feet, idle, true);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['restoration']);
    for (let i = 0; i < 50; i++) city.update(0.1, null, feet, idle, true);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['restoration', 'lamp']);
    play.mockClear();
    city.restore('row', 6, feet);
    city.reset();
    for (let i = 0; i < 60; i++) city.update(0.1, null, feet, idle, true);
    expect(play.mock.calls.map(([id]) => id)).toEqual(['restoration']);
  });
});
