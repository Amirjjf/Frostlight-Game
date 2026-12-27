/** The cast in the real streets: every route is clear, and twenty minutes of errands pass without trouble. */
import { MeshBasicMaterial } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { buildWorld } from '../world';
import { createBoard } from './board';
import { cast, type CastMember } from './cast';
import { mingle } from './crowd';
import { BODY_RADIUS, Folk, type Surroundings } from './folk';
import { stalls } from './market';
import { SOLIDS } from './places';
import { createObstacles, type Obstacles } from './steering';
import { tow } from './tow';

const material = new MeshBasicMaterial();
let world: WorldBuild;
let obstacles: Obstacles;
let members: CastMember[];

beforeAll(async () => {
  world = await buildWorld({
    quality: 'high',
    random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
  // The doors on the way are open while anyone goes through them.
  const leaves = new Set([...world.doors!.values()].map((door) => door.leaf));
  obstacles = createObstacles([...world.colliders.filter((solid) => !leaves.has(solid)), ...SOLIDS], undefined, (x, z) => (x < -37 ? world.groundHeight(x, z) : 0));
  members = street();
}, 90_000);

/** Those with a day out of doors: the hosts only ever met at home have none. */
const street = (board?: Parameters<typeof cast>[3]) =>
  cast(world, world.colliders, obstacles, board).filter((member) => !member.atHome);

/** Every point a member walks to, in order, round the whole loop. */
const round = ({ home, routine, startAt = 0 }: CastMember) => {
  const points = [...routine.slice(startAt), ...routine.slice(0, startAt)]
    .flatMap((task) => ('go' in task ? [...task.go] : []));
  return points.length ? [home, ...points, points[0]!] : [home];
};

/** Somebody sitting is inside the bench's collider, and somebody carried does not walk: only the way there counts. */
const walked = (member: CastMember) => [
  ...(member.perch === undefined && !member.mount ? [round(member)] : []),
  ...(member.arrives ? [member.arrives] : []),
];

test('ninety-four out from the first evening, two more by the light, each with a name and a look of their own', () => {
  expect(members.length).toBe(96);
  expect(members.filter((m) => !m.arrives).length).toBe(94);
  expect(new Set(members.map((m) => m.id)).size).toBe(96);
  expect(new Set(members.map((m) => m.name)).size).toBe(96);
  expect(new Set(members.map((m) => JSON.stringify(m.look))).size).toBe(96);
});

test('nobody waits with nothing to do', () => {
  const still = members.flatMap(({ id, routine }) =>
    routine.flatMap((task) => ('do' in task && task.until && !task.hidden && !task.fidget && !task.pose ? [id] : [])),
  );
  expect(still).toEqual([]);
});

test('the market: a seller who stays in at every stall, and somebody in front of four or more', () => {
  const board = createBoard();
  // Lantern Lane has a test of its own, in lane.test.ts.
  const own = street(board).filter((member) => member.home.x > -37);
  const chance = createRandom(1224);
  const folk = own.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  const around: Surroundings = { pip: null, folk: [], obstacles };
  const puller = folk.find((f) => f.id === 'hazel')!;
  const mingling = chance('npc:mingle');
  const market = stalls(world.spots);
  const sellers = ['mirabel', 'hattie', 'whittle', 'clementine', 'purl', 'tallow'].map((id) => folk.find((f) => f.id === id)!);
  const shoppers = folk.filter((f) => !sellers.includes(f));
  const fronts = market.map((stall) => stall.spot(0, 1.85));
  const bought = new Map<string, Set<string>>();
  const visited = new Map<string, Set<number>>();
  let strayed = 0;
  let frames = 0;
  let busy = 0;
  let fewest = 6;

  for (let frame = 0; frame < 20 * 60 * 30; frame++) {
    board.time += 1 / 30;
    tow(board, puller);
    around.folk = folk.filter((f) => !f.hidden);
    mingle(around.folk, null, mingling);
    for (const f of folk) f.update(1 / 30, around);
    sellers.forEach((f, k) => {
      strayed = Math.max(strayed, Math.hypot(f.position.x - market[k]!.home.x, f.position.z - market[k]!.home.z));
    });
    let covered = 0;
    fronts.forEach((front, k) => {
      let here = false;
      for (const f of shoppers) {
        if (Math.hypot(f.position.x - front.x, f.position.z - front.z) > 1.7) continue;
        here = true;
        (visited.get(f.id) ?? visited.set(f.id, new Set()).get(f.id)!).add(k);
        if (f.hold) (bought.get(f.id) ?? bought.set(f.id, new Set()).get(f.id)!).add(f.hold);
      }
      if (here) covered++;
    });
    frames++;
    if (covered >= 4) busy++;
    fewest = Math.min(fewest, covered);
  }

  console.log(`market: four or more stalls busy ${((busy / frames) * 100).toFixed(1)}% of the time, fewest ${fewest}`);
  // Sellers step along their own counter and no further.
  expect(strayed).toBeLessThan(0.7);
  expect(busy / frames).toBeGreaterThan(0.97);
  for (const id of ['bramwell', 'drift', 'sleet', 'plume', 'hugo']) expect(visited.get(id)!.size, id).toBeGreaterThanOrEqual(2);
  for (const id of ['stroller', 'rosa']) expect(visited.get(id)!.size, id).toBeGreaterThanOrEqual(1);
  // Each of the buyers really gets the goods of both their stalls, and the child is given them too.
  const wares = { bramwell: ['horse', 'pretzel'], nib: ['horse', 'pretzel'], drift: ['candle', 'horse'], sleet: ['bauble', 'pretzel'], plume: ['cane', 'scarf'], hugo: ['scarf', 'cane'] };
  for (const [id, things] of Object.entries(wares)) for (const thing of things) expect([...(bought.get(id) ?? [])], id).toContain(thing);
}, 90_000);

test('the newcomers each have two or three short lines of their own', () => {
  // The rest are known to the story's lines.
  const story = ['baker', 'lamplighter', 'mayor', 'pim', 'dot', 'cocoa', 'stroller', 'bram', 'juniper', 'clove', 'nettle'];
  // Those on the carousel and the ice go by too fast to be asked anything, and the walkers to the lake only wave.
  for (const { id, lines } of members.filter((m) => !m.seat && !m.quiet)) {
    if (story.includes(id)) {
      expect(lines, id).toBeUndefined();
      continue;
    }
    expect(lines!.length, id).toBeGreaterThanOrEqual(2);
    expect(lines!.length, id).toBeLessThanOrEqual(3);
    for (const line of lines!.flat()) expect((typeof line === 'string' ? line : line[0]).length, id).toBeLessThanOrEqual(110);
  }
});

test('the old couple come out with the light', () => {
  expect(members.filter((m) => m.arrives).map((m) => m.id).sort()).toEqual(['fennel', 'sage']);
});

test('every route and way in keeps clear of walls and furniture', () => {
  const blocked: string[] = [];
  for (const member of members) {
    for (const points of walked(member)) for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!;
      const b = points[i]!;
      for (let t = 0; t <= 1; t += 0.05) {
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const gap = obstacles.clearance(x, z);
        if (gap < BODY_RADIUS) {
          blocked.push(`${member.id} ${x.toFixed(2)},${z.toFixed(2)} gap ${gap.toFixed(2)}`);
          break;
        }
      }
    }
  }
  expect(blocked).toEqual([]);
});

test('the lamplighter visits lamps on both sides of the street', () => {
  const lamps = members.find((m) => m.id === 'lamplighter')!.routine.filter((task) => 'pose' in task && task.pose === 'reach');
  expect(lamps.length).toBeGreaterThanOrEqual(8);
});

test('twenty minutes of errands: all of them go round, and nobody ends up inside anything', () => {
  const board = createBoard();
  // Merry Market and Mirror Lake have tests of their own, in merry.test.ts and lake.test.ts; with their people too this one outlasts its limit.
  const own = street(board).filter((member) => Math.abs(member.home.x) < 37 && member.home.z > -50 && !member.roams);
  const chance = createRandom(1224);
  const folk = own.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  const around: Surroundings = { pip: null, folk: [], obstacles };
  const mingling = chance('npc:mingle');
  const puller = folk.find((f) => f.id === 'hazel')!;
  const travelled = folk.map(() => 0);
  const last = folk.map((f) => ({ ...f.position }));
  const carried = folk.map(() => new Set<string>());
  /** How often each thing that should change did. */
  const changes = { bread: 0, baubles: 0, path: 0, stack: 0, turn: 0, lamps: 0 };
  const now = () => ({ bread: board.bread, baubles: board.baubles, path: board.path, stack: board.stack, turn: board.turn, lamps: Math.max(...board.tended) });
  const seen = now();
  /** The longest anyone stood on one step, outside the few who have a reason to stay. */
  let idle = 0;
  let longest = '';
  let worst = Infinity;

  for (let frame = 0; frame < 20 * 60 * 30; frame++) {
    board.time += 1 / 30;
    tow(board, puller);
    around.folk = folk.filter((f) => !f.hidden);
    mingle(around.folk, null, mingling);
    folk.forEach((f, i) => {
      f.update(1 / 30, around);
      travelled[i]! += Math.hypot(f.position.x - last[i]!.x, f.position.z - last[i]!.z);
      last[i]!.x = f.position.x;
      last[i]!.z = f.position.z;
      if (f.config.perch === undefined && !f.config.mount && !f.hidden) worst = Math.min(worst, obstacles.clearance(f.position.x, f.position.z));
      if (f.hold) carried[i]!.add(f.hold);
      const singer = ['holly', 'bellamy', 'ivy', 'button', 'marjoram'].includes(f.id);
      if (!singer && f.activity === 'stand' && f.stepTime > idle) {
        idle = f.stepTime;
        longest = f.id;
      }
    });
    const current = now();
    for (const key of Object.keys(changes) as (keyof typeof changes)[]) {
      if (current[key] !== seen[key]) changes[key]++;
      seen[key] = current[key];
    }
  }

  expect(worst).toBeGreaterThan(BODY_RADIUS - 0.03);
  for (const [key, count] of Object.entries(changes)) expect(count, key).toBeGreaterThan(20);
  const things: [string, string][] = [
    ['baker', 'tray'], ['plum', 'loaf'], ['pudding', 'mug'], ['tilly', 'mug'], ['rosa', 'cone'], ['stroller', 'cone'],
    ['posy', 'parcel'], ['marjoram', 'parcel'], ['barnaby', 'shovel'], ['fern', 'bauble'], ['noel', 'bauble'],
    ['wren', 'snowball'], ['tuck', 'snowball'], ['lamplighter', 'pole'], ['dot', 'hat'],
  ];
  for (const [id, thing] of things) expect([...carried[own.findIndex((m) => m.id === id)]!], id).toContain(thing);
  for (const id of ['lamplighter', 'hazel', 'posy', 'baker', 'plum', 'pudding', 'rosa', 'noel', 'barnaby', 'pim']) {
    expect(travelled[own.findIndex((m) => m.id === id)], id).toBeGreaterThan(100);
  }
  expect(idle, longest).toBeLessThan(45);
}, 180_000);
