/** Lantern Lane's people: clear ways on the slope, eyes that meet there, resting behind the arch, and the three doors. */
import type { Object3D } from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { gameStore } from '../state';
import { cast } from './cast';
import { BODY_RADIUS, Folk, type Surroundings } from './folk';
import { createNpcs } from './index';
import { lanePeople } from './lane';
import { SOLIDS } from './places';
import { laneSolids } from './props/lane';
import { createObstacles } from './steering';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';
import { inPicture, mayRest, zoneOf } from './zones';

vi.setConfig({ testTimeout: 60_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 120_000);

const floor = (x: number, z: number) => (x < -37 ? world.groundHeight(x, z) : 0);
const obstacles = () => createObstacles([...world.colliders, ...SOLIDS, ...laneSolids(world.groundHeight)], undefined, floor);

test('ten live on the lane, Clove at the place the world keeps for Clove', () => {
  const lane = lanePeople(world.spots);
  expect(lane).toHaveLength(10);
  const clove = lane.find((each) => each.id === 'clove')!;
  const spot = world.spots.get('npc.clove')!.position;
  expect([clove.home.x, clove.home.z]).toEqual([spot[0], spot[2]]);
  expect(clove.lines).toBeUndefined();
  const all = cast(world, world.colliders, obstacles());
  expect(new Set(all.map((each) => each.id)).size).toBe(all.length);
});

test('every way on the lane keeps clear of what stands on the slope', () => {
  const solid = obstacles();
  const tight: string[] = [];
  for (const member of lanePeople(world.spots)) {
    const walks = member.routine.flatMap((task) => ('go' in task ? [...task.go] : []));
    const loop = [member.home, ...walks, member.home];
    for (let i = 1; i < loop.length; i++) for (let t = 0; t <= 1; t += 0.04) {
      const x = loop[i - 1]!.x + (loop[i]!.x - loop[i - 1]!.x) * t, z = loop[i - 1]!.z + (loop[i]!.z - loop[i - 1]!.z) * t;
      const gap = solid.clearance(x, z);
      if (gap < BODY_RADIUS) {
        tight.push(`${member.id} ${x.toFixed(2)},${z.toFixed(2)} gap ${gap.toFixed(2)}`);
        break;
      }
    }
  }
  expect(tight).toEqual([]);
});

test('ninety seconds of days: the walkers walk', () => {
  const lane = lanePeople(world.spots);
  const chance = createRandom(1);
  const folk = lane.map((member) => new Folk(member, chance(member.id)));
  const around: Surroundings = { pip: null, folk, obstacles: obstacles(), floor };
  const travelled = folk.map(() => 0);
  for (let frame = 0; frame < 90 * 30; frame++) {
    folk.forEach((each, i) => {
      const { x, z } = each.position;
      each.update(1 / 30, around);
      travelled[i]! += Math.hypot(each.position.x - x, each.position.z - z);
    });
  }
  const walked = (id: string) => travelled[folk.findIndex((each) => each.config.id === id)]!;
  expect(walked('wilf')).toBeGreaterThan(20);
  for (const id of ['clove', 'minnow', 'bristow']) expect(walked(id), id).toBeGreaterThan(1);
});

test('eyes meet on the slope', () => {
  expect(world.groundHeight(-72, -4)).toBeGreaterThan(1.5);
  const member = lanePeople(world.spots).find((each) => each.id === 'cobb')!;
  const cobb = new Folk(member, createRandom(1)('cobb'));
  cobb.beginTalk();
  const x = cobb.position.x + 1;
  cobb.update(0.1, { pip: { x, z: cobb.position.z, speed: 0 }, folk: [], obstacles: obstacles(), floor });
  expect(cobb.look.y).toBeCloseTo(floor(x, cobb.position.z) + 0.95, 1);
});

test('the lane rests out of sight of the square and the market, and shows through its arch', () => {
  expect(zoneOf(-57, -4)).toBe('lane');
  expect(inPicture(-50, 0, { x: -20, y: 2, z: 0 })).toBe(true);
  expect(inPicture(-57, -9, { x: -20, y: 2, z: 20 })).toBe(false);
  expect(inPicture(-50, 0, { x: 55, y: 2, z: 0 })).toBe(false);
  expect(inPicture(0, 0, { x: -50, y: 2, z: 0 })).toBe(true);
  expect(inPicture(0, 80, { x: -50, y: 2, z: 0 })).toBe(false);
  expect(mayRest(-57, -4, { x: 55, y: 2, z: 0 }, false)).toBe(true);
  expect(mayRest(20, 20, { x: -60, y: 3, z: -3 }, true)).toBe(true);
});

test('a delivered parcel opens its door once, and the door shuts when Pip has gone', async () => {
  const context = await createContext(world);
  const player = createStandingPip(-70, -6);
  gameStore.setState({ phase: 'playing' });
  context.camera.position.set(-66, 4, -4);
  const npcs = createNpcs(context, world, player, noInteractions);
  // Stands in for what the world leaves on the step.
  const step = { name: 'parcel-sled-1', visible: true } as unknown as Object3D;
  const real = context.scene.traverse.bind(context.scene);
  context.scene.traverse = (visit) => {
    real(visit);
    visit(step);
  };
  const doors = () => context.scene.children.filter((each) => each.name === 'lane-doorstep').length;
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 30) npcs.update(1 / 30, t);
  };
  run(0.2);
  expect(doors()).toBe(0);
  gameStore.setState(({ save }) => ({
    save: { ...save, quests: { ...save.quests, parcels: { status: 'active' as const, step: 1, flags: { 'deliver.sled.0': true, 'deliver.sled.1': true } } } },
  }));
  run(1);
  expect(doors()).toBe(1);
  expect(step.visible).toBe(true);
  run(4);
  expect(step.visible).toBe(false);
  player.position.set(-40, 0, 0);
  run(0.2);
  expect(doors()).toBe(0);
  run(1);
  expect(doors()).toBe(0);
  npcs.dispose();
});
