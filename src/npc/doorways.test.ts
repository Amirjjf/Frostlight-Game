/** Townsfolk and doors: they are only ever hidden or shown where the street cannot see, behind an open door. */
import { beforeAll, expect, test } from 'vitest';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { acrossDoor, alongDoor } from '../core/doors';
import { createBoard } from './board';
import { cast } from './cast';
import { Folk, type Surroundings } from './folk';
import { SOLIDS } from './places';
import { createObstacles } from './steering';
import { buildStreet } from './testStreet';

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

/** The three whose days take them indoors. The parcel is delivered by a knock given here. */
function street(ready: (door: string) => boolean) {
  const board = createBoard();
  const leaves = new Set([...world.doors!.values()].map((door) => door.leaf));
  const obstacles = createObstacles([...world.colliders.filter((solid) => !leaves.has(solid)), ...SOLIDS]);
  const chance = createRandom(1224);
  const folk = cast(world, world.colliders, obstacles, board)
    .filter((member) => ['baker', 'plum', 'marjoram'].includes(member.id))
    .map((member) => new Folk(member, chance(member.id)));
  const around: Surroundings = { pip: null, folk: [], obstacles, ready };
  const run = (seconds: number, each: () => void) => {
    for (let frame = 0; frame < seconds * 30; frame++) {
      if (frame % 300 === 0) board.raise('knock');
      board.bread = 3;
      for (const person of folk) person.update(1 / 30, around);
      each();
    }
  };
  return { folk, run };
}

test('in and out of sight only round the corner, with nobody stepping through a shut door', () => {
  const { folk, run } = street(() => true);
  const was = folk.map((person) => person.hidden);
  const changes = folk.map(() => 0);
  const doors = [...world.doors!];
  run(300, () => {
    folk.forEach((person, i) => {
      const { x, z } = person.position;
      for (const [name, door] of doors) {
        const along = alongDoor(door, x, z), across = Math.abs(acrossDoor(door, x, z));
        // In the doorway itself only while the door is held.
        if (along < -0.05 && along > -1 && across < 0.45) expect(person.door, `${person.id} in ${name}`).toBe(name);
      }
      if (person.hidden === was[i]) return;
      was[i] = person.hidden;
      changes[i]!++;
      const behind = doors.some(([, door]) => alongDoor(door, x, z) < -1.2 && alongDoor(door, x, z) > -2.4
        && Math.abs(acrossDoor(door, x, z)) > door.width / 2 + 0.6 && Math.abs(acrossDoor(door, x, z)) < 3);
      expect(behind, `${person.id} ${person.hidden ? 'hidden' : 'shown'} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBe(true);
    });
  });
  folk.forEach((person, i) => expect(changes[i], person.id).toBeGreaterThanOrEqual(4));
});

test('with the way blocked they wait at the door, however long, and go through once it is clear', () => {
  let clear = false;
  const { folk, run } = street(() => clear);
  const plum = folk.find((person) => person.id === 'plum')!;
  const door = world.doors!.get('row-door-clockmaker')!;
  run(120, () => expect(alongDoor(door, plum.position.x, plum.position.z)).toBeGreaterThan(0.4));
  expect(plum.door).toBe('row-door-clockmaker');
  expect(plum.waitingAtDoor).toBe(true);
  clear = true;
  let inside = false;
  run(30, () => void (inside ||= plum.hidden));
  expect(inside).toBe(true);
});
