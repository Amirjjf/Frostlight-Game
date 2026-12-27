/** Mirror Lake's people: skaters who keep to the ice and out of each other's way, those ashore, and who sees whom. */
import type { Scene } from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { gameStore } from '../state';
import { LAKE, lakeKind } from '../world/lakePlan';
import { createBoard } from './board';
import { cast, type CastMember } from './cast';
import { dialogue } from './dialogue';
import { Folk, type Surroundings } from './folk';
import { createNpcs } from './index';
import { DRIFT, lakePeople, LEARNING } from './lake';
import { roster } from './roster';
import { SOLIDS } from './places';
import { createObstacles } from './steering';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';
import { inPicture, zoneOf } from './zones';

vi.setConfig({ testTimeout: 60_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

afterEach(() => {
  dialogue.abandon();
  vi.restoreAllMocks();
});

const SKATERS = ['isla', 'bix', 'alder', 'lark', 'barley', 'hollis', 'merle', 'nim'];
const ASHORE = ['sorrel', 'bramble', 'nettle', 'quill', 'clemmie', 'sprig'];
const LAKE_FOLK = [...SKATERS, ...ASHORE];

test('everybody of the lake is in the lake, and is drawn and updated only from there', async () => {
  const context = await createContext(world);
  gameStore.setState({ phase: 'playing' });
  const npcs = createNpcs(context, world, createStandingPip(200, 200), noInteractions);
  const original = Folk.prototype.update;
  let updated: string[] = [];
  vi.spyOn(Folk.prototype, 'update').mockImplementation(function (this: Folk, dt: number, around: Surroundings) {
    updated.push(this.id);
    original.call(this, dt, around);
  });
  const drawn = (scene: Scene) => {
    const bodies = new Set(scene.children);
    return [...roster].flatMap(([id, person]) => (person.body && bodies.has(person.body) ? [id] : []));
  };
  const look = (x: number, y: number, z: number) => {
    context.camera.position.set(x, y, z);
    updated = [];
    for (let i = 0; i < 8; i++) npcs.update(1 / 30, i / 30);
    return { seen: drawn(context.scene), moved: new Set(updated) };
  };

  for (const id of LAKE_FOLK) expect(zoneOf(roster.get(id)!.x, roster.get(id)!.z), id).toBe('lake');
  // The Row, the square, the market and the lane.
  for (const [x, y, z] of [[0, 2.5, 80], [0.6, 2.2, 29.5], [68.7, 1.75, 3.9], [-53, 3, -1.7]] as const) {
    const city = look(x, y, z);
    for (const id of LAKE_FOLK) {
      expect(city.seen, id).not.toContain(id);
      expect(city.moved, id).not.toContain(id);
    }
  }
  // The four views of the lake: on the ice, at the boathouse, from the far shore and from above.
  for (const [x, y, z] of [[23, 1.15, -107], [-9, 3.8, -104.7], [47, 11.6, -137], [14, 58, -75]] as const) {
    const lake = look(x, y, z);
    for (const id of ['baker', 'mayor', 'tilda', 'bram', 'clove']) {
      expect(lake.seen, id).not.toContain(id);
      expect(lake.moved, id).not.toContain(id);
    }
  }
  const ice = look(23, 1.15, -107);
  for (const id of SKATERS) expect(ice.seen, id).toContain(id);
  expect(inPicture(70, -38, { x: 84, y: 2, z: -16 })).toBe(true);
  npcs.dispose();
  context.physics.dispose();
});

test('three minutes on the ice: on it all along, apart from each other, round Pip, and one into the drift', () => {
  const board = createBoard();
  const members = lakePeople(world.spots, board).filter((member) => SKATERS.includes(member.id));
  const chance = createRandom(1224);
  const folk = members.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  const around: Surroundings = { pip: null, folk: [], obstacles: createObstacles(world.colliders) };
  const run = (seconds: number, each: () => void) => {
    for (let frame = 0; frame < seconds * 30; frame++) {
      board.time += 1 / 30;
      for (let i = 0; i < folk.length; i++) {
        folk[i]!.update(1 / 30, around);
        members[i]!.seat!(folk[i]!);
      }
      each();
    }
  };
  let closest = Infinity, fallen = 0, fastest = 0;
  const nim = folk.find((f) => f.id === 'nim')!;
  const tip = members.find((member) => member.id === 'nim')!.tip!;
  run(180, () => {
    for (let i = 0; i < folk.length; i++) {
      const { x, z } = folk[i]!.position;
      expect(lakeKind(x, z), folk[i]!.id).toBe('ice');
      expect(Math.hypot(x - LAKE.x, z - LAKE.z), folk[i]!.id).toBeLessThan(31);
      fastest = Math.max(fastest, folk[i]!.motion.speed);
      for (let j = i + 1; j < folk.length; j++) closest = Math.min(closest, Math.hypot(x - folk[j]!.position.x, z - folk[j]!.position.z));
    }
    if (tip() > 1.2) {
      fallen++;
      expect(Math.hypot(nim.position.x - DRIFT.x, nim.position.z - DRIFT.z)).toBeLessThan(1.2);
    }
  });
  expect(closest).toBeGreaterThan(0.8);
  expect(fastest).toBeLessThan(4);
  // Every round ends in the snow for a moment.
  expect(fallen / 30).toBeGreaterThan((180 / LEARNING - 1) * 1.5);

  // Pip stands in the way of one of them: they go round.
  const isla = folk[0]!;
  const spot = { x: isla.position.x, z: isla.position.z };
  run(6, () => {});
  Object.assign(board.pip, spot);
  let nearest = Infinity;
  run(34, () => void (nearest = Math.min(nearest, Math.hypot(isla.position.x - spot.x, isla.position.z - spot.z))));
  expect(nearest).toBeGreaterThan(0.75);
});

test('those ashore stay clear of rails, lamps and trees, and Nettle keeps to the deck', () => {
  const obstacles = createObstacles([...world.colliders, ...SOLIDS]);
  const board = createBoard();
  const own: CastMember[] = cast(world, world.colliders, obstacles, board).filter((member) => ASHORE.includes(member.id));
  expect(own).toHaveLength(ASHORE.length);
  const chance = createRandom(1224);
  const folk = own.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  const around: Surroundings = { pip: null, folk, obstacles };
  let worst = Infinity;
  let where = '';
  const farthest = new Map(folk.map((f) => [f.id, 0]));
  for (let frame = 0; frame < 3 * 60 * 30; frame++) {
    for (const f of folk) {
      f.update(1 / 30, around);
      const clear = obstacles.clearance(f.position.x, f.position.z);
      if (clear < worst) [worst, where] = [clear, f.id];
      farthest.set(f.id, Math.max(farthest.get(f.id)!, Math.hypot(f.position.x - f.config.home.x, f.position.z - f.config.home.z)));
    }
  }
  expect(worst, where).toBeGreaterThan(0.25);
  // The walkers get to the far end of their stretch.
  for (const id of ['quill', 'clemmie', 'sprig']) expect(farthest.get(id), id).toBeGreaterThan(12);
  const nettle = folk.find((f) => f.id === 'nettle')!;
  expect(lakeKind(nettle.position.x, nettle.position.z)).toBe('wood');
  expect(farthest.get('nettle')).toBeLessThan(2);
});
