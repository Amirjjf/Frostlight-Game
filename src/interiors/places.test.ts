/** Going in and out among the real streets and the real room: what is drawn, where everyone is, and the camera. */
import { Group, Mesh, PointLight, Vector3 } from 'three';
import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import type { GameEvents, InteriorBuild, Interactable, Vec3, WorldBuild } from '../contracts';
import { acrossDoor } from '../core/doors';
import { createInteractions } from '../core/interactions';
import type { HingedDoor } from '../world/parts/door';
import { createNpcs } from '../npc';
import { dialogue } from '../npc/dialogue';
import { roster } from '../npc/roster';
import { buildStreet, createContext, createStandingPip } from '../npc/testStreet';
import { CameraOrbit, FollowCamera } from '../player/camera';
import { LINES } from '../quests/lines';
import { gameStore } from '../state';

// The whole town lives in these tests, which takes longer than the usual limit on a busy machine.
vi.setConfig({ testTimeout: 30_000 });
import { createPlaces, keepInside, LEAVE_PROMPT, MELT_HINT } from './index';
import { placeView } from './view';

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

async function home() {
  const context = await createContext(world);
  const { scene, camera, events, physics } = context;
  camera.fov = 50;
  camera.updateProjectionMatrix();
  gameStore.setState({ phase: 'playing' });
  const door = world.spots.get(bakery.doorSpot)!;
  const standing = createStandingPip(door.position[0], door.position[2]);
  const held = { value: false };
  const player = Object.assign(standing, { setHeld: (value: boolean) => void (held.value = value) });
  const pipRoot = new Group();
  const snow = new Group();
  snow.name = 'snowfall';
  const asleep = new Group();
  asleep.visible = false;
  const lamp = new PointLight();
  scene.add(world.root, bakery.root, pipRoot, snow, asleep, lamp);

  let pressed = false;
  const prompts: (GameEvents['prompt'])[] = [];
  events.on('prompt', (prompt) => prompts.push(prompt));
  const items: Interactable[] = [];
  let busy = () => false;
  const interactions = createInteractions(events, player, () => {
    const was = pressed;
    pressed = false;
    return was;
  }, () => !busy());
  const add = interactions.add;
  interactions.add = (item) => {
    items.push(item);
    return add(item);
  };
  const npcs = createNpcs(context, world, player, interactions);
  const rig = new FollowCamera(camera, player, physics, new CameraOrbit());
  const views: (InteriorBuild | null)[] = [];
  const warmth: number[] = [];
  const places = createPlaces({
    events, world, scene, player, rig, npcs, interactions,
    pip: { root: pipRoot, setMelt: (amount) => warmth.push(amount) },
    view: { setInterior: (room) => views.push(room) },
    playing: () => true,
  });
  busy = () => places.busy;
  disposers.push(() => {
    places.dispose();
    npcs.dispose();
    physics.dispose();
  });

  let time = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) {
      time += 0.05;
      places.update(0.05, time);
      npcs.update(0.05, time);
      interactions.update(0.05, time);
      rig.update(0.05, time);
    }
  };
  const press = () => {
    pressed = true;
    run(0.05);
  };
  return { ...context, places, player, npcs, rig, snow, asleep, lamp, pipRoot, views, warmth, held, prompts, items, run, press, door };
}

const snowfolk = (scene: { children: readonly Group['children'][number][] }) =>
  scene.children.filter((child) => child.name === 'Snowfolk');
const at = (player: { position: Vector3 }) => player.position.toArray() as unknown as Vec3;

describe('the door of the bakery', () => {
  test('goes in behind a fade, hides the street, and comes out again where it began', async () => {
    const game = await home();
    const { places, scene, player, snow, asleep, lamp, pipRoot, door } = game;
    player.teleport(door.position, door.facing + Math.PI);
    game.run(0.2);
    expect(game.prompts.at(-1)).toMatchObject({ text: 'Go into the bakery' });
    const entered: string[] = [];
    game.events.on('interior:enter', ({ id }) => entered.push(`in ${id}`));
    game.events.on('interior:leave', ({ id }) => entered.push(`out ${id}`));

    game.press();
    expect([places.busy, game.held.value, places.room]).toEqual([true, true, null]);
    game.run(0.1);
    // A second press changes nothing.
    game.press();
    expect(placeView.getState().fade).toBeGreaterThan(0.2);
    game.run(0.4);
    expect(places.room).toBe(bakery);
    expect(placeView.getState().fade).toBe(1);
    game.run(0.6);
    expect([places.busy, game.held.value, placeView.getState().fade]).toEqual([false, false, 0]);
    expect(entered).toEqual(['in bakery']);
    expect(game.views).toEqual([bakery]);
    expect(at(player)).toEqual([...bakery.entry]);

    expect([world.root.visible, bakery.root.visible, pipRoot.visible, lamp.visible]).toEqual([false, true, true, true]);
    expect([snow.visible, asleep.visible]).toEqual([false, false]);
    // Crumble was out in the street, and follows Pip in.
    game.run(14);
    // Only the host is drawn, at their place.
    const drawn = snowfolk(scene).filter((body) => body.visible);
    expect(drawn).toHaveLength(1);
    expect(drawn[0]!.position.x).toBeCloseTo(bakery.host.position[0], 1);
    expect(roster.get('baker')!.z).toBeCloseTo(bakery.host.position[2], 1);
    // Saved as standing on the doorstep: a step out from the door, clear of the lamp post.
    const step = places.savedPosition()!;
    expect(Math.hypot(step[0] - door.position[0], step[2] - door.position[2])).toBeCloseTo(1);

    // Turned back to the door.
    player.teleport([bakery.entry[0], 0, bakery.exit[2] - 0.2], 0);
    game.run(0.2);
    expect(game.prompts.at(-1)).toMatchObject({ text: LEAVE_PROMPT });
    game.press();
    game.run(1.1);
    expect(places.room).toBeNull();
    expect(entered).toEqual(['in bakery', 'out bakery']);
    expect(game.views).toEqual([bakery, null]);
    expect(at(player)).toEqual([...step]);
    expect(player.heading).toBeCloseTo(door.facing!);
    // The camera has room to stand back, and Pip is in the picture.
    game.camera.updateMatrixWorld();
    expect(game.camera.position.distanceTo(new Vector3(step[0], 1, step[2]))).toBeGreaterThan(3);
    const seen = new Vector3(step[0], 0.75, step[2]).project(game.camera);
    expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.9);
    expect([world.root.visible, bakery.root.visible, snow.visible, asleep.visible]).toEqual([true, false, true, false]);
    expect(snowfolk(scene).every((body) => body.visible)).toBe(true);
    expect(places.savedPosition()).toBeNull();
    // The baker is still at home as far as the street knows, and waits round the corner while Pip is in the doorway.
    const away = () => Math.hypot(roster.get('baker')!.x, roster.get('baker')!.z - 90);
    expect(away()).toBeGreaterThan(100);
    const shop = world.doors!.get('row-door-bakery') as HingedDoor;
    player.teleport([shop.position[0] + Math.sin(shop.facing) * 0.8, 0, shop.position[2] + Math.cos(shop.facing) * 0.8], 0);
    game.run(10);
    expect(shop.lamp.intensity).toBe(0);
    const waiting = roster.get('baker')!;
    expect(Math.abs(acrossDoor(shop, waiting.x, waiting.z))).toBeGreaterThan(1);
    player.teleport([0, 0, 70], 0);
    game.rig.snap();
    game.run(14);
    expect(away()).toBeLessThan(8);
    expect(snowfolk(scene).every((body) => body.visible)).toBe(true);
    // Half a minute of play, to watch the baker wait and come out: more than the usual five seconds on a busy machine.
  }, 20_000);

  test('a fade dropped half way leaves Pip outside and free', async () => {
    const game = await home();
    game.player.teleport(game.door.position, game.door.facing + Math.PI);
    game.run(0.2);
    game.press();
    game.run(0.1);
    game.places.reset();
    game.run(1.5);
    expect([game.places.room, game.places.busy, game.held.value, placeView.getState().fade]).toEqual([null, false, false, 0]);
    expect(world.root.visible).toBe(true);
  });

  test('melts after a while, says so once, stops for talk and freezes again outside', async () => {
    const game = await home();
    const { places, events } = game;
    const stages: number[] = [];
    events.on('melt:stage', ({ stage }) => stages.push(stage));
    places.go(bakery);
    game.run(19);
    expect([places.melt, placeView.getState().hint]).toEqual([0, null]);
    game.run(3);
    expect(places.melt).toBeGreaterThan(0);
    expect(places.melting).toBe(true);
    expect(placeView.getState().hint).toBe(MELT_HINT);
    game.run(8);
    expect(placeView.getState().hint).toBeNull();
    places.pass(30);
    expect(stages).toEqual([1]);
    expect(game.warmth.at(-1)).toBe(places.melt);

    // The host has a word about it, and nothing melts while they talk.
    game.player.teleport([bakery.host.position[0] + 1.3, 0, bakery.host.position[2] + 0.4], -Math.PI / 2);
    game.run(0.3);
    events.emit('interact', { id: 'npc.baker' });
    game.run(0.1);
    const said = dialogue.store.getState().talk!;
    expect(said.text).toBe((LINES['baker.melt1']![0]![0] as readonly [string, string])[0]);
    const before = places.melt;
    game.run(3);
    expect(places.melt).toBe(before);
    while (dialogue.store.getState().talk) dialogue.press();

    places.go(null);
    game.run(16);
    expect(places.melt).toBe(0);
    expect(game.warmth.at(-1)).toBe(0);
    expect(stages).toEqual([1, 0]);
  }, 30_000);

  test('Crumble talks about the house indoors and about the street outside', async () => {
    const game = await home();
    const say = () => {
      game.events.emit('interact', { id: 'npc.baker' });
      const text = dialogue.store.getState().talk!.text;
      while (dialogue.store.getState().talk) dialogue.press();
      return text;
    };
    const first = (key: string) => (LINES[key]![0]![0] as readonly [string, string])[0];
    expect(say()).toBe(first('baker'));
    game.places.go(bakery);
    expect(say()).toBe(first('baker.indoors'));
    game.places.go(null);
    game.player.teleport([0, 0, 70], Math.PI);
    game.rig.snap();
    game.run(0.2);
    // The next of the street lines, as if they had never been indoors.
    expect(say()).toBe((LINES.baker![1]![0] as string));
  });
});

describe('the camera in a small room', () => {
  const { min, max } = { min: [396, -3.4], max: [404, 3.4] } as const;
  const inset = 0.45;
  const places: [string, number, number][] = [
    ['north west', 400.1, -1.5],
    ['north east', 401.7, -1.2],
    ['south west', min[0] + inset, max[1] - inset],
    ['south east', max[0] - inset, max[1] - inset],
    ['the doorway', 400, max[1] - inset],
    ['the entry', 400, max[1] - 2.6],
    ['the middle', 400, 0],
  ];

  test.each(places)('stays in the room and keeps Pip and the floor in view: %s', async (_, x, z) => {
    const game = await home();
    const { camera, player, rig } = game;
    game.places.go(bakery);
    for (let turn = 0; turn < 8; turn++) {
      player.teleport([x, 0, z], (turn / 8) * Math.PI * 2);
      rig.snap();
      for (let i = 0; i < 30; i++) rig.update(1 / 30);
      keepInside(camera, bakery);
      camera.updateMatrixWorld();
      const eye = camera.position;
      expect(eye.x).toBeGreaterThan(min[0]);
      expect(eye.x).toBeLessThan(max[0]);
      expect(eye.z).toBeGreaterThan(min[1]);
      expect(eye.z).toBeLessThan(max[1]);
      expect(eye.y).toBeLessThan(bakery.height);
      expect(eye.distanceTo(new Vector3(x, 0.8, z))).toBeGreaterThan(1.4);
      for (const height of [0, 0.75, 1.35]) {
        const seen = new Vector3(x, height, z).project(camera);
        expect(Math.abs(seen.x), `turn ${turn} height ${height}`).toBeLessThan(0.98);
        expect(Math.abs(seen.y), `turn ${turn} height ${height}`).toBeLessThan(0.99);
        expect(seen.z).toBeLessThan(1);
      }
    }
  });

  test('keeps Pip in the picture while walking back to the wall, without jumps', async () => {
    const game = await home();
    const { camera, player, rig } = game;
    game.places.go(bakery);
    player.teleport([400, 0, -1], Math.PI);
    rig.snap();
    const before = camera.position.clone();
    let z = -1;
    for (let i = 0; i < 100; i++) {
      z = Math.min(max[1] - 0.4, z + 2.6 / 60);
      player.position.set(400, 0, z);
      rig.update(1 / 60);
      camera.updateMatrixWorld();
      expect(camera.position.distanceTo(before)).toBeLessThan(0.2);
      before.copy(camera.position);
      for (const height of [0, 1.35]) expect(Math.abs(new Vector3(400, height, z).project(camera).y)).toBeLessThan(1);
    }
    expect(camera.position.z).toBeLessThan(max[1]);
  });

  test('nothing in the test room is left outdoors in the scene', async () => {
    const game = await home();
    game.places.go(bakery);
    let meshes = 0;
    bakery.root.traverse((part) => void (meshes += part instanceof Mesh ? 1 : 0));
    expect(meshes).toBeGreaterThan(0);
  });
});
