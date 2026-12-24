/** The cast in the real streets: every route is clear, and an hour of the day passes without trouble. */
import { MeshBasicMaterial } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { buildWorld } from '../world';
import { cast, SNOWPAL, type CastMember } from './cast';
import { mingle } from './crowd';
import { BODY_RADIUS, Folk, type Surroundings } from './folk';
import { createObstacles, type Obstacles } from './steering';

const material = new MeshBasicMaterial();
let world: WorldBuild;
let obstacles: Obstacles;
let members: CastMember[];

beforeAll(async () => {
  world = await buildWorld({
    quality: 'high',
    random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
  obstacles = createObstacles([...world.colliders, { shape: 'cylinder', position: [SNOWPAL.x, 0.5, SNOWPAL.z], radius: SNOWPAL.radius, halfHeight: 0.5 }]);
  members = cast(world, world.colliders, obstacles);
}, 30_000);

/** Every point a member walks to, in order, round the whole loop. */
const round = (member: CastMember) => [member.home, ...member.routine.flatMap((task) => ('go' in task ? [...task.go] : [])), member.home];

test('seven snowfolk, each with a name and a look of their own', () => {
  expect(members.length).toBe(7);
  expect(new Set(members.map((m) => m.id)).size).toBe(7);
  expect(new Set(members.map((m) => m.name)).size).toBe(7);
  expect(new Set(members.map((m) => JSON.stringify(m.look))).size).toBe(7);
});

test('every route keeps clear of walls and furniture', () => {
  const blocked: string[] = [];
  for (const member of members) {
    const points = round(member);
    for (let i = 1; i < points.length; i++) {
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
  const lamps = members.find((m) => m.id === 'lamplighter')!.routine.filter((task) => 'look' in task && task.look);
  expect(lamps.length).toBeGreaterThanOrEqual(8);
});

test('twenty minutes of street life: everyone keeps going, and nobody ends up inside anything', () => {
  const chance = createRandom(1224);
  const folk = members.map((member) => new Folk(member, chance(`npc:${member.id}`)));
  const around: Surroundings = { pip: null, folk, obstacles };
  const mingling = chance('npc:mingle');
  const travelled = folk.map(() => 0);
  const last = folk.map((f) => ({ ...f.position }));
  const strayed = folk.map(() => 0);
  const activities = new Set<string>();
  let worst = Infinity;

  for (let frame = 0; frame < 20 * 60 * 30; frame++) {
    mingle(folk, null, mingling);
    folk.forEach((f, i) => {
      f.update(1 / 30, around);
      const step = Math.hypot(f.position.x - last[i]!.x, f.position.z - last[i]!.z);
      travelled[i]! += step;
      last[i]!.x = f.position.x;
      last[i]!.z = f.position.z;
      worst = Math.min(worst, obstacles.clearance(f.position.x, f.position.z));
      strayed[i] = Math.max(strayed[i]!, Math.hypot(f.position.x - members[i]!.home.x, f.position.z - members[i]!.home.z));
      activities.add(f.activity);
    });
  }

  expect(worst).toBeGreaterThan(BODY_RADIUS - 0.03);
  for (const id of ['lamplighter', 'stroller']) {
    const i = members.findIndex((m) => m.id === id);
    // Far round the Row, several times over.
    expect(travelled[i], id).toBeGreaterThan(400);
    expect(strayed[i], id).toBeGreaterThan(20);
  }
  for (const id of ['baker', 'mayor', 'pim', 'dot', 'cocoa']) {
    const i = members.findIndex((m) => m.id === id);
    expect(travelled[i], id).toBeGreaterThan(20);
    expect(strayed[i], id).toBeLessThan(5);
  }
  expect(activities).toContain('walk');
  expect(activities).toContain('work');
  expect(activities).toContain('stand');
  expect(activities).toContain('chat');
}, 30_000);
