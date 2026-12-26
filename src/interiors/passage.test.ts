/** Pip walking through the bakery door, both ways, among the real street and the real room. */
import { Group, Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import type { InteriorBuild, Motion, Vec3, WorldBuild } from '../contracts';
import { createDoors } from '../core/doors';
import { createInteractions } from '../core/interactions';
import { createNpcs } from '../npc';
import { dialogue } from '../npc/dialogue';
import { buildStreet, createContext, createStandingPip } from '../npc/testStreet';
import { CameraOrbit, FollowCamera } from '../player/camera';
import { gameStore } from '../state';
import { createPlaces } from './index';
import { placeView } from './view';

// The whole town walks in these tests, which takes longer than the usual limit on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let world: WorldBuild;
let bakery: InteriorBuild;
beforeAll(async () => {
  world = await buildStreet();
  bakery = world.interiors.get('bakery')!;
}, 90_000);

const disposers: Array<() => void> = [];
afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  dialogue.abandon();
  world.root.visible = true;
  bakery.root.visible = false;
});

async function home(reducedMotion = false) {
  const context = await createContext(world);
  const { scene, camera, events, physics } = context;
  camera.fov = 50;
  camera.updateProjectionMatrix();
  gameStore.setState({ phase: 'playing' });
  const spot = world.spots.get(bakery.doorSpot)!;
  const held = { value: false };
  const player = Object.assign(createStandingPip(spot.position[0], spot.position[2], spot.facing + Math.PI), {
    setHeld: (value: boolean) => void (held.value = value),
  });
  const pipRoot = new Group();
  scene.add(world.root, bakery.root, pipRoot);
  const doors = createDoors(world.doors, physics);
  let pressed = false;
  let busy = () => false;
  const interactions = createInteractions(events, player, () => {
    const was = pressed;
    pressed = false;
    return was;
  }, () => !busy());
  const npcs = createNpcs(context, world, player, interactions, doors);
  const rig = new FollowCamera(camera, player, physics, new CameraOrbit());
  let motion: Motion | null = null;
  const places = createPlaces({
    events, world, scene, player, rig, npcs, interactions,
    pip: { root: pipRoot, setMelt: () => {}, setMotion: (next) => void (motion = next) },
    view: {},
    walk: { doors, camera, groundHeight: world.groundHeight, reducedMotion: () => reducedMotion },
    playing: () => true,
  });
  busy = () => places.busy;
  disposers.push(() => {
    places.dispose();
    npcs.dispose();
    doors.dispose();
    physics.dispose();
  });

  let time = 0;
  /** In the order of the game loop, stopping early once `until` is true. */
  const run = (seconds: number, each: () => void = () => {}) => {
    for (let i = 0; i < Math.round(seconds * 60); i++) {
      time += 1 / 60;
      places.update(1 / 60, time);
      doors.update(1 / 60);
      places.actor.update(1 / 60, time);
      npcs.update(1 / 60, time);
      interactions.update(1 / 60, time);
      rig.update(1 / 60, time);
      places.drawn();
      each();
    }
  };
  const press = () => {
    pressed = true;
    run(1 / 60);
  };
  const door = doors.get(bakery.doorSpot)!;
  return { places, player, camera, held, doors, door, run, press, rig, motion: () => motion, spot };
}

const view = () => placeView.getState();

describe('walking through a door', () => {
  test('in and out again, within two and a half seconds each, with the door opened and shut', async () => {
    const game = await home();
    const { places, doors, player, camera, spot } = game;
    game.run(0.3);
    game.press();
    expect([places.busy, game.held.value, places.room]).toEqual([true, true, null]);

    let seconds = 0;
    let opened = 0, gold = 0, deepest = 0, jump = 0;
    let roomAt = -1;
    const looking = new Vector3(), before = new Vector3();
    const relative = () => camera.getWorldDirection(looking).setY(0).normalize().dot(new Vector3(Math.sin(player.heading), 0, Math.cos(player.heading)));
    const fromDoor: number[] = [];
    const each = () => {
      seconds += 1 / 60;
      opened = Math.max(opened, doors.amount(bakery.doorSpot));
      gold = Math.max(gold, view().glow);
      expect(view().fade).toBe(0);
      if (!places.room) deepest = Math.min(deepest, (player.position.x - game.door.position[0]) * Math.sin(game.door.facing)
        + (player.position.z - game.door.position[2]) * Math.cos(game.door.facing));
      else if (roomAt < 0) {
        roomAt = seconds;
        // The same way to Pip on both sides.
        jump = Math.abs(relative() - before.x);
      }
      if (!places.room) before.x = relative();
      fromDoor.push(player.position.distanceTo(camera.position));
    };
    for (let i = 0; i < 300 && places.busy; i++) game.run(1 / 60, each);
    expect(seconds).toBeLessThan(2.5);
    expect(opened).toBe(1);
    expect(gold).toBeGreaterThan(0.5);
    expect(deepest).toBeLessThan(-0.7);
    expect(jump).toBeLessThan(0.08);
    // Close behind all the way.
    expect(Math.max(...fromDoor.slice(30))).toBeLessThan(4);
    expect(places.room).toBe(bakery);
    expect([game.held.value, view().glow, view().still]).toEqual([false, 0, 0]);
    expect(player.position.toArray()).toEqual([...bakery.entry]);
    expect(places.savedPosition()).not.toBeNull();
    game.run(1);
    expect(doors.amount(bakery.doorSpot)).toBe(0);

    // Back to the door, and out into the street.
    player.teleport([bakery.entry[0], 0, bakery.exit[2] - 0.5], 0);
    game.rig.snap();
    game.run(0.2);
    const step = places.savedPosition()!;
    game.press();
    seconds = 0;
    let first: Vec3 | null = null;
    for (let i = 0; i < 300 && places.busy; i++) game.run(1 / 60, () => {
      seconds += 1 / 60;
      if (!places.room && !first) first = player.position.toArray();
    });
    expect(seconds).toBeLessThan(2.5);
    // First seen inside the doorway, then walked to the doorstep.
    expect(Math.hypot(first![0] - game.door.position[0], first![2] - game.door.position[2])).toBeLessThan(0.8);
    expect(player.position.x).toBeCloseTo(step[0], 3);
    expect(player.position.z).toBeCloseTo(step[2], 3);
    expect(player.heading).toBeCloseTo(spot.facing!);
    expect([places.room, game.held.value, view().glow, view().still]).toEqual([null, false, 0, 0]);
    game.run(1);
    expect(doors.amount(bakery.doorSpot)).toBe(0);
  });

  test('dropped half way by the menu, the door is shut and Pip is free', async () => {
    const game = await home();
    game.run(0.3);
    game.press();
    game.run(0.5);
    expect(game.doors.amount(bakery.doorSpot)).toBeGreaterThan(0.9);
    game.places.reset();
    expect(game.doors.amount(bakery.doorSpot)).toBe(0);
    game.run(2);
    expect([game.places.room, game.places.busy, game.held.value, view().glow]).toEqual([null, false, false, 0]);
    expect(game.doors.amount(bakery.doorSpot)).toBe(0);
  });

  test('with reduced motion, a plain fade and no walk', async () => {
    const game = await home(true);
    game.run(0.3);
    game.press();
    let dark = 0;
    game.run(1.2, () => {
      dark = Math.max(dark, view().fade);
      expect([view().glow, game.doors.amount(bakery.doorSpot)]).toEqual([0, 0]);
    });
    expect(dark).toBe(1);
    expect(game.places.room).toBe(bakery);
  });
});
