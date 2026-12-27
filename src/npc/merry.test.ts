/** Merry Market's people: the sellers' trade, the carousel, the two halves of the city and the way between them. */
import { Quaternion, type Scene, Vector3 } from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { gameStore } from '../state';
import { createBoard } from './board';
import { seatAt, seatPlace } from './carouselSeats';
import { cast, type CastMember } from './cast';
import { dialogue } from './dialogue';
import { Folk, type Surroundings } from './folk';
import { createNpcs } from './index';
import { huts } from './merry';
import { roster } from './roster';
import { SOLIDS } from './places';
import { createObstacles } from './steering';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';
import { inPicture, mayRest, zoneOf } from './zones';

vi.setConfig({ testTimeout: 60_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

afterEach(() => {
  dialogue.abandon();
  vi.restoreAllMocks();
});

const MARKET = [
  'tilda', 'ginger', 'wickett', 'laurel', 'simmer', 'satsuma', 'agnes', 'gus', 'humbug', 'oswin', 'merribel', 'cosmo', 'winnie',
  'birdie', 'tansy', 'rufus', 'clara', 'lottie', 'jasper', 'mossy', 'mrs-tumble', 'mr-tumble', 'sprout', 'bram', 'juniper',
];
const RIDERS = ['lottie', 'jasper', 'mossy'];

async function town() {
  const context = await createContext(world);
  gameStore.setState({ phase: 'playing' });
  const player = createStandingPip(200, 200);
  const npcs = createNpcs(context, world, player, noInteractions);
  return { ...context, npcs, player };
}

/** Who has a body in the scene just now. */
const drawn = (scene: Scene) => {
  const bodies = new Set(scene.children);
  return [...roster].flatMap(([id, person]) => (person.body && bodies.has(person.body) ? [id] : []));
};

test('the riders sit where the carousel puts its seats', () => {
  const ride = world.rides!.get('market-carousel')!;
  const position = new Vector3();
  const turn = new Quaternion();
  const place = seatPlace();
  for (const time of [0, 3.3, 17, 41.5, 200]) {
    world.update(0, time);
    ride.seat(position, turn);
    seatAt(0, time, 0, place);
    expect(place.x).toBeCloseTo(position.x, 4);
    expect(place.y).toBeCloseTo(position.y, 4);
    expect(place.z).toBeCloseTo(position.z, 4);
    const facing = new Vector3(0, 0, 1).applyQuaternion(turn);
    expect(Math.sin(place.heading)).toBeCloseTo(facing.x, 4);
    expect(Math.cos(place.heading)).toBeCloseTo(facing.z, 4);
  }
});

test('the riders go round with their seats, out of reach of prompts, also in a frozen picture', async () => {
  const { camera, npcs, physics } = await town();
  camera.position.set(64, 3, 0);
  const where = () => RIDERS.map((id) => ({ x: roster.get(id)!.x, z: roster.get(id)!.z }));
  npcs.update(1 / 30, 1);
  const before = where();
  npcs.update(1 / 30, 9);
  for (const [i, now] of where().entries()) expect(Math.hypot(now.x - before[i]!.x, now.z - before[i]!.z), RIDERS[i]).toBeGreaterThan(2);
  // Frozen time, as for screenshots: still on their seats.
  npcs.update(0, 30);
  const place = seatPlace();
  seatAt(2, 30, 0.24, place);
  expect(roster.get('lottie')!.x).toBeCloseTo(place.x, 5);
  expect(roster.get('lottie')!.body!.position.y).toBeCloseTo(place.y - 0.1, 5);
  npcs.dispose();
  physics.dispose();
});

test('nobody of the market is drawn or updated from the Row, and nobody of the Row from the market', async () => {
  const { scene, camera, npcs, physics } = await town();
  const original = Folk.prototype.update;
  let updated: string[] = [];
  vi.spyOn(Folk.prototype, 'update').mockImplementation(function (this: Folk, dt: number, around: Surroundings) {
    updated.push(this.id);
    original.call(this, dt, around);
  });
  const look = (x: number, y: number, z: number) => {
    camera.position.set(x, y, z);
    updated = [];
    for (let i = 0; i < 8; i++) npcs.update(1 / 30, i / 30);
    return { seen: drawn(scene), moved: new Set(updated) };
  };
  const row = look(0, 2.5, 80);
  // Rufus starts out on the square, which is this side of the arch.
  for (const id of MARKET.filter((id) => id !== 'rufus')) {
    expect(row.seen, id).not.toContain(id);
    expect(row.moved, id).not.toContain(id);
  }
  expect(row.seen).toContain('baker');

  const market = look(62, 3, 0);
  for (const id of MARKET.filter((id) => id !== 'rufus')) expect(market.seen, id).toContain(id);
  for (const id of ['baker', 'cocoa', 'lamplighter', 'mirabel', 'hazel']) {
    expect(market.seen, id).not.toContain(id);
    expect(market.moved, id).not.toContain(id);
  }

  // And back again: everybody takes up where they left off.
  const home = look(0, 2.5, 80);
  expect(home.seen).toContain('baker');
  expect(home.seen).not.toContain('tilda');
  npcs.dispose();
  physics.dispose();
});

test('across the arch only what the passage shows counts', () => {
  const square = { x: 20, y: 2, z: 0 };
  expect(inPicture(65, -1, square)).toBe(true);
  expect(inPicture(65, -14, square)).toBe(false);
  expect(inPicture(65, -1, { x: 20, y: 9, z: 0 })).toBe(false);
  // Down the middle of the way from the market, the square behind the arch.
  expect(inPicture(12, 0, { x: 55, y: 2, z: 0 })).toBe(true);
  expect(inPicture(-6, 14, { x: 55, y: 2, z: 0 })).toBe(false);
  // Walkers carry on while the camera is near either end, and rest when it is in the Row.
  expect(mayRest(65, -14, square, false)).toBe(true);
  expect(mayRest(65, -14, square, true)).toBe(false);
  expect(mayRest(65, -14, { x: 0, y: 2, z: 80 }, true)).toBe(true);
  expect(zoneOf(65, 0)).toBe('market');
});

test('twelve minutes at the market: every seller serves, everybody buys, and the walkers go to and fro', () => {
  const leaves = new Set([...world.doors!.values()].map((door) => door.leaf));
  const obstacles = createObstacles([...world.colliders.filter((solid) => !leaves.has(solid)), ...SOLIDS]);
  const board = createBoard();
  const own: CastMember[] = cast(world, world.colliders, obstacles, board).filter((member) => MARKET.includes(member.id));
  const chance = createRandom(1224);
  const folk = own.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  // A `Folk` knows only how somebody behaves; the seat and the look round belong to the cast.
  const extra = new Map(own.map((member) => [member.id, member]));
  const around: Surroundings = { pip: null, folk: [], obstacles };
  const carried = new Map(folk.map((f) => [f.id, new Set<string>()]));
  const served = new Set<string>();
  const rufus = folk.find((f) => f.id === 'rufus')!;
  const clara = folk.find((f) => f.id === 'clara')!;
  let squareVisits = 0;
  let inSquare = false;
  let cheers = 0;
  let together = false;
  let throws = 0;
  let worst = Infinity;
  for (let frame = 0; frame < 12 * 60 * 30; frame++) {
    board.time += 1 / 30;
    board.clock = board.time;
    around.folk = folk;
    for (const f of folk) {
      const member = extra.get(f.id)!;
      member.watch?.(f);
      f.update(1 / 30, around);
      member.seat?.(f);
      if (f.hold) carried.get(f.id)!.add(f.hold);
      if (!member.seat && f.config.perch === undefined) worst = Math.min(worst, obstacles.clearance(f.position.x, f.position.z));
    }
    for (const hut of huts(world.spots)) if (board.fair.waiting(hut.k)) served.add(String(hut.k));
    const out = rufus.position.x < 20;
    if (out && !inSquare) squareVisits++;
    inSquare = out;
    cheers += clara.hold === 'oranges' && clara.position.x < 20 ? 1 : 0;
    together ||= board.has('cocoa-0') && board.has('cocoa-1');
    if (board.flings.some((fling) => board.time - fling.start < 0.02)) throws++;
  }
  expect(worst).toBeGreaterThan(0.25);
  expect(served.size).toBe(9);
  const wares: Record<string, string[]> = {
    oswin: ['horse', 'candle'], merribel: ['gingerbread', 'wreath'], cosmo: ['oranges', 'scarf'], winnie: ['bauble', 'cane'],
    birdie: ['mug'], tansy: ['mug'], rufus: ['gingerbread'], clara: ['oranges'],
    tilda: ['gift', 'horse'], ginger: ['gingerbread'], wickett: ['wicks', 'candle'], laurel: ['wreath'], simmer: ['pouring', 'mug'],
    satsuma: ['orange', 'oranges'], agnes: ['knitting', 'scarf'], gus: ['polish', 'bauble'], humbug: ['sweetbag', 'cane'],
  };
  for (const [id, things] of Object.entries(wares)) for (const thing of things) expect([...carried.get(id)!], id).toContain(thing);
  expect(squareVisits).toBeGreaterThanOrEqual(3);
  expect(cheers).toBeGreaterThan(0);
  expect(together).toBe(true);
  expect(throws).toBeGreaterThan(10);
}, 120_000);
