/** The snowfolk module among the real streets: shadows, slow frames and the reduced motion setting. */
import { Mesh, type Scene, SkinnedMesh, Vector3 } from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { STREET, streetX } from '../world/layout';
import { cast } from './cast';
import { dialogue } from './dialogue';
import { Folk, type Surroundings } from './folk';
import { createNpcs } from './index';
import { roster } from './roster';
import { createObstacles } from './steering';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';

// The whole town is made and lived in here, which takes longer than the usual limit on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

afterEach(() => {
  dialogue.abandon();
  gameStore.getState().updateSettings({ reducedMotion: false });
  vi.restoreAllMocks();
});

async function street() {
  const context = await createContext(world);
  gameStore.setState({ phase: 'playing' });
  const player = createStandingPip(40, 40);
  const npcs = createNpcs(context, world, player, noInteractions);
  return { ...context, npcs, player };
}

test('moving snowfolk never join the cached moon shadow, however the camera comes and goes', async () => {
  const { scene, camera, npcs, physics } = await street();
  const casting = () => {
    let count = 0;
    for (const root of scene.children.filter((child) => child.name === 'Snowfolk')) {
      root.traverse((part) => void (count += part instanceof Mesh && part.castShadow ? 1 : 0));
    }
    return count;
  };
  for (const z of [90, 200, 90, -200, 60, 30]) {
    camera.position.set(0, 2, z);
    for (let i = 0; i < 8; i++) npcs.update(1 / 60, i / 60);
    expect(casting()).toBe(0);
  }
  npcs.dispose();
  physics.dispose();
});

test('at ten frames a second, walkers updated every fourth frame still report their speed', async () => {
  const { camera, npcs, physics } = await street();
  const original = Folk.prototype.update;
  const steps: Array<{ id: string; dt: number; speed: number }> = [];
  vi.spyOn(Folk.prototype, 'update').mockImplementation(function (this: Folk, dt: number, around: Surroundings) {
    original.call(this, dt, around);
    steps.push({ id: this.id, dt, speed: this.motion.speed });
  });
  // Far off, so that everyone takes a turn every fourth frame.
  camera.position.set(0, 2, 300);
  for (let i = 0; i < 40; i++) npcs.update(0.1, i * 0.1);
  expect(Math.min(...steps.map((step) => step.dt))).toBeGreaterThan(0.05);
  expect(Math.max(...steps.map((step) => step.dt))).toBeLessThanOrEqual(0.1 + 1e-9);
  // The speed the legs see is that of the last step of a turn.
  expect(steps.filter((step) => step.id === 'posy').at(-1)!.speed).toBeGreaterThan(0.3);
  npcs.dispose();
  physics.dispose();
});

test('waiting on the title screen leaves a clear opening and a courier already on the delivery', async () => {
  const { npcs, player, physics } = await street();
  const spawn = world.spots.get('start')!.position;
  player.teleport(spawn);
  const openingZ = roster.get('posy')!.z;

  gameStore.setState({ phase: 'menu' });
  for (let frame = 1; frame <= 140; frame++) npcs.update(0.1, frame * 0.1);
  expect(Math.abs(roster.get('posy')!.z - openingZ)).toBeGreaterThan(3);

  gameStore.setState({ phase: 'playing' });
  npcs.update(1 / 60, 14 + 1 / 60);
  expect(roster.get('posy')!.z).toBeCloseTo(openingZ, 0);
  for (const person of roster.values()) {
    expect(Math.hypot(person.x - spawn[0], person.z - spawn[2]), person.name).toBeGreaterThanOrEqual(1.5);
  }
  npcs.dispose();
  physics.dispose();
});

test('turning reduced motion on mid-conversation shows this line and the next ones at once', async () => {
  const { events, npcs, physics, player } = await street();
  player.teleport([-5.67, 0, 88.24]);
  events.emit('interact', { id: 'npc.baker' });
  npcs.update(0.05, 0);
  const talk = () => dialogue.store.getState().talk!;
  expect(talk().shown).toBeLessThan(talk().text.length);

  gameStore.getState().updateSettings({ reducedMotion: true });
  npcs.update(0.016, 0);
  expect(talk().shown).toBe(talk().text.length);
  dialogue.press();
  expect(talk().line).toBe(1);
  expect(talk().shown).toBe(talk().text.length);

  // And typing comes back when it is turned off again.
  gameStore.getState().updateSettings({ reducedMotion: false });
  dialogue.press();
  if (dialogue.store.getState().talk) expect(talk().shown).toBe(0);
  npcs.dispose();
  physics.dispose();
});

const bodies = (scene: Scene) => scene.children.filter((child) => child.name === 'Snowfolk').length;
const LATER = ['fennel', 'sage'];
const where = (id: string) => ({ ...roster.get(id)! });
/** How far each of the later neighbours is from their place. */
const fromHome = () => LATER.map((id) => {
  const home = cast(world, world.colliders, createObstacles(world.colliders)).find((m) => m.id === id)!.home;
  return Math.hypot(where(id).x - home.x, where(id).z - home.z);
});
const settled = () => {
  for (const [i, gap] of fromHome().entries()) expect(gap, LATER[i]).toBeLessThan(0.3);
};

test('as the light spreads over the square, the later neighbours walk in to their places', async () => {
  const { scene, camera, npcs, physics, restoration } = await street();
  // At the mouth of the Row, from where nobody of Merry Market is drawn, looking away from the square.
  camera.position.set(0, 2, 40);
  camera.lookAt(0, 2, 100);
  npcs.update(1 / 20, 0);
  // Forty-six on this side of the arch from the first evening, one of them behind her door waiting for a knock.
  expect(bodies(scene)).toBe(45);
  // Out of reach until then.
  for (const id of LATER) expect(where(id).z, id).toBeLessThan(-500);

  // The wave of light: a little more every frame.
  for (let i = 1; i <= 120; i++) {
    restoration.square = 0.3 + 0.7 * (i / 120);
    npcs.update(1 / 20, i / 20);
  }
  for (const id of LATER) expect(where(id).z, id).toBeGreaterThan(-500);
  expect(Math.min(...fromHome())).toBeGreaterThan(2);
  for (let i = 0; i < 50 * 20; i++) npcs.update(1 / 20, 6 + i / 20);
  settled();
  // Sitting, the old couple are up on the bench, where snow and walls do not push them off.
  for (const body of scene.children.filter((child) => child.name === 'Snowfolk')) {
    if (Math.hypot(body.position.x - where('sage').x, body.position.z - where('sage').z) > 0.01) continue;
    expect(body.position.y - world.groundHeight(body.position.x, body.position.z)).toBeCloseTo(0.5, 3);
  }
  npcs.dispose();
  physics.dispose();
}, 30_000);

test('somebody stopped or snowballed on the way in carries on to their place', async () => {
  const { events, npcs, physics, player, restoration } = await street();
  for (let i = 1; i <= 120; i++) {
    restoration.square = 0.3 + 0.7 * (i / 120);
    npcs.update(1 / 20, i / 20);
  }
  player.teleport([where('fennel').x, 0, where('fennel').z + 1.2]);
  events.emit('snowball:hit', { target: 'fennel', position: [0, 0, 0] });
  events.emit('interact', { id: 'npc.fennel' });
  for (let i = 0; i < 60; i++) npcs.update(1 / 20, i / 20);
  expect(npcs.speaker).not.toBeNull();
  while (dialogue.store.getState().talk) dialogue.press();
  player.teleport([40, 0, 40]);
  for (let i = 0; i < 60 * 20; i++) npcs.update(1 / 20, i / 20);
  settled();
  npcs.dispose();
  physics.dispose();
}, 30_000);

test('a lit square that is simply loaded has everyone in place at once, and a new game empties it', async () => {
  const { scene, camera, npcs, physics, restoration } = await street();
  camera.position.set(0, 2, 40);
  restoration.square = 1;
  // Frozen time, as for screenshots.
  npcs.update(0, 0);
  expect(bodies(scene)).toBe(47);
  for (const [i, gap] of fromHome().entries()) expect(gap, LATER[i]).toBeLessThan(0.05);

  restoration.square = 0.3;
  npcs.update(0, 0);
  expect(bodies(scene)).toBe(45);
  for (const id of LATER) expect(where(id).z, id).toBeLessThan(-500);
  npcs.dispose();
  expect(roster.size).toBe(0);
  physics.dispose();
});

test('a townsperson is one mesh, coarser the further the camera is', async () => {
  const { scene, camera, npcs, physics } = await street();
  const home = roster.get('baker')!;
  const meshes = () => {
    const found: SkinnedMesh[] = [];
    const body = scene.children.find((child) => child.name === 'Snowfolk' && Math.hypot(child.position.x - home.x, child.position.z - home.z) < 0.01)!;
    body.traverse((part) => void (part instanceof SkinnedMesh && found.push(part)));
    return found;
  };
  const triangles: number[] = [];
  for (const distance of [2, 11, 22, 60]) {
    camera.position.set(home.x, 2, home.z + distance);
    npcs.update(0, 0);
    expect(meshes()).toHaveLength(1);
    triangles.push(meshes()[0]!.geometry.index!.count / 3);
  }
  for (let i = 1; i < triangles.length; i++) expect(triangles[i]).toBeLessThan(triangles[i - 1]!);
  expect(triangles.at(-1)).toBeLessThan(triangles[0]! * 0.4);
  // And the whole model again up close.
  camera.position.set(home.x, 2, home.z + 2);
  npcs.update(0, 0);
  expect(meshes()[0]!.geometry.index!.count / 3).toBe(triangles[0]);
  npcs.dispose();
  physics.dispose();
});

test('a snowball reaches the one it hit, and leaves an open conversation alone', async () => {
  const { events, npcs, physics, player } = await street();
  const hits: string[] = [];
  const original = Folk.prototype.hit;
  vi.spyOn(Folk.prototype, 'hit').mockImplementation(function (this: Folk) {
    hits.push(this.id);
    original.call(this);
  });
  events.emit('snowball:hit', { target: null, position: [0, 0, 0] });
  events.emit('snowball:hit', { target: 'nobody', position: [0, 0, 0] });
  expect(hits).toEqual([]);
  events.emit('snowball:hit', { target: 'baker', position: [0, 0, 0] });
  expect(hits).toEqual(['baker']);

  player.teleport([-5.67, 0, 88.24]);
  events.emit('interact', { id: 'npc.baker' });
  npcs.update(0.05, 0);
  const before = dialogue.store.getState().talk!;
  events.emit('snowball:hit', { target: 'baker', position: [0, 0, 0] });
  for (let i = 0; i < 60; i++) npcs.update(1 / 60, i / 60);
  expect(npcs.speaker).not.toBeNull();
  expect(dialogue.store.getState().talk?.line).toBe(before.line);
  // Nobody is listening once the module is gone.
  npcs.dispose();
  events.emit('snowball:hit', { target: 'baker', position: [0, 0, 0] });
  expect(hits).toEqual(['baker', 'baker']);
  physics.dispose();
});

const from = ([x, , z]: readonly [number, number, number]) => Math.hypot(where('baker').x - x, where('baker').z - z);
const run = (npcs: { update(dt: number, time: number): void }, seconds: number) => {
  for (let i = 0; i < seconds * 20; i++) npcs.update(1 / 20, i / 20);
};

test('a baker out in the street follows Pip into the bakery by the door, and goes back out by the shop door', async () => {
  const { scene, npcs, physics, player } = await street();
  const room = world.interiors.get('bakery')!;
  run(npcs, 0.5);
  player.teleport(room.entry, room.entryFacing);
  npcs.setInterior(room);
  // Not in the room yet: out of reach of ears and prompts.
  run(npcs, 2);
  expect(where('baker').z).toBeLessThan(-500);
  run(npcs, 1);
  expect(from(room.exit)).toBeLessThan(1.2);
  run(npcs, 11);
  expect(from(room.host.position)).toBeLessThan(0.05);
  expect(scene.children.filter((child) => child.name === 'Snowfolk' && child.visible)).toHaveLength(1);

  player.teleport([40, 0, 40]);
  npcs.setInterior(null);
  npcs.update(1 / 20, 0);
  expect(where('baker').z).toBeLessThan(-500);
  run(npcs, 9);
  expect(from(world.spots.get('row-door-bakery')!.position)).toBeLessThan(3.5);
  npcs.dispose();
  physics.dispose();
});

test('a baker indoors is at the counter at once, and so is one in a frozen picture', async () => {
  const { npcs, physics } = await street();
  const room = world.interiors.get('bakery')!;
  // Frozen time, with the baker out in the street.
  npcs.setInterior(room);
  npcs.update(0, 12);
  expect(from(room.host.position)).toBeLessThan(0.05);
  npcs.setInterior(null);
  // Six seconds after Pip leaves, the baker is still behind the shop door.
  run(npcs, 1);
  npcs.setInterior(room);
  expect(from(room.host.position)).toBeLessThan(0.05);
  npcs.dispose();
  physics.dispose();
});

test('the mayor stands clear of the Great Tree, in sight from the end of the Row', async () => {
  const { camera, npcs, physics } = await street();
  camera.position.set(0, 2, 30);
  let nearest = Infinity;
  let farthest = 0;
  const sight = new Vector3();
  const from = new Vector3(streetX(STREET.north), 1.6, STREET.north);
  const stood = new Set<string>();
  // Two minutes: both of the mayor's places and the walk between.
  for (let i = 0; i < 120 * 20; i++) {
    npcs.update(1 / 20, i / 20);
    const mayor = roster.get('mayor')!;
    const out = Math.hypot(mayor.x, mayor.z);
    nearest = Math.min(nearest, out);
    farthest = Math.max(farthest, out);
    if (mayor.activity === 'stand') stood.add(mayor.x > 0 ? 'right' : 'left');
    if (i % 40) continue;
    sight.set(mayor.x, 1.2, mayor.z).sub(from);
    expect(physics.raycast(from, sight, sight.length() - 0.5)).toBeNull();
  }
  expect(nearest).toBeGreaterThan(8.6);
  expect(farthest).toBeLessThan(9.6);
  expect([...stood].sort()).toEqual(['left', 'right']);
  npcs.dispose();
  physics.dispose();
}, 30_000);
