/** The gathering at the ending, among the real streets: who comes, where they stand and how they get home. */
import { beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { createGathering, planGathering } from './celebration';
import { createNpcs } from './index';
import { roster } from './roster';
import { createObstacles } from './steering';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';

vi.setConfig({ testTimeout: 30_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

test('the mayor comes first, a rooted stallholder stays, and nobody shares a place or walks through a wall', () => {
  const wall = createObstacles([{ shape: 'box', position: [20, 1, 6], halfSize: [0.2, 1, 6] }]);
  const parts = planGathering([
    { id: 'far', x: 0, z: 70, rooted: false },
    { id: 'seller', x: 0, z: 20, rooted: true },
    { id: 'walled', x: 24, z: 6, rooted: false },
    { id: 'one', x: -8, z: 18, rooted: false },
    { id: 'two', x: -9, z: 18, rooted: false },
    { id: 'mayor', x: 2.3, z: 8.75, rooted: false },
  ], wall);
  const by = new Map(parts.map((part) => [part.id, part]));
  expect(parts[0]!.id).toBe('mayor');
  expect(by.has('far')).toBe(false);
  expect(by.get('seller')!.home).toEqual([]);
  expect(by.get('walled')!.spot).toEqual({ x: 24, z: 6 });
  const spots = ['one', 'two', 'mayor'].map((id) => by.get(id)!.spot);
  expect(new Set(spots.map(({ x, z }) => `${x},${z}`)).size).toBe(3);
  for (const id of ['one', 'two']) {
    const { start, spot } = by.get(id)!;
    expect(Math.hypot(start.x - spot.x, start.z - spot.z)).toBeLessThanOrEqual(2.41);
  }
  expect(createGathering().cue).toBe(0);
});

test('the near ones gather round the tree, and after the celebration go back where they were', async () => {
  const context = await createContext(world);
  context.restoration.square = 0.3;
  gameStore.setState({ phase: 'playing' });
  context.camera.position.set(0, 3, 20);
  const npcs = createNpcs(context, world, createStandingPip(0, 5.5), noInteractions);
  const live = (seconds: number) => {
    for (let i = 0; i < seconds * 20; i++) npcs.update(0.05, i * 0.05);
  };
  live(2);
  const before = new Map([...roster].map(([id, { x, z }]) => [id, { x, z }]));

  npcs.festival.gather();
  npcs.festival.cheer();
  live(8);
  const mayor = roster.get('mayor')!;
  expect(Math.hypot(mayor.x - 1.4, mayor.z - 6.75)).toBeLessThan(0.6);
  for (const person of roster.values()) {
    if (person.x > -900) expect(Math.hypot(person.x, person.z - 5.5), person.name).toBeGreaterThan(0.8);
  }

  const gathered = new Map([...roster].map(([id, { x, z }]) => [id, { x, z }]));
  const moved = [...before.keys()].filter((id) => Math.hypot(gathered.get(id)!.x - before.get(id)!.x, gathered.get(id)!.z - before.get(id)!.z) > 3);
  // A crowd has walked over to stand round the south of the tree.
  const crowd = moved.filter((id) => {
    const { x, z } = gathered.get(id)!;
    return z > 3 && Math.hypot(x, z) > 9.5 && Math.hypot(x, z) < 15;
  });
  expect(crowd.length).toBeGreaterThan(5);
  npcs.festival.release(0);
  live(40);
  const stillThere = crowd.filter((id) => {
    const now = roster.get(id)!;
    return Math.hypot(now.x - gathered.get(id)!.x, now.z - gathered.get(id)!.z) < 0.5;
  });
  expect(stillThere).toEqual([]);

  // Quitting to the title in the middle of it gives everybody their own day back at once.
  npcs.festival.gather();
  gameStore.setState({ phase: 'menu' });
  gameStore.setState({ phase: 'playing' });
  npcs.update(0.05, 100);
  npcs.dispose();
  context.physics.dispose();
});
