import { expect, test } from 'vitest';
import type { ColliderDesc, Door } from '../contracts';
import { acrossDoor, alongDoor, createDoors, SWING_SECONDS } from './doors';

/** A door in a wall that faces +Z, at the origin. */
function make() {
  const leaf: ColliderDesc = { shape: 'box', position: [0, 1, -0.23], halfSize: [0.5, 1, 0.03] };
  const state = { open: 0 };
  const door: Door = {
    position: [0, 0, 0], facing: 0, width: 0.98, depth: 1.6, inside: [2.1, 0, -1.6], leaf,
    setOpen: (amount) => void (state.open = amount),
  };
  let solid = 0;
  const doors = createDoors(new Map([['door', door]]), {
    addColliders: () => {
      solid++;
      return () => void solid--;
    },
  });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 1 / 60) doors.update(1 / 60);
  };
  return { door, doors, state, run, leafThere: () => solid === 1 };
}

test('swings open while anyone holds it, and shut when the last lets go', () => {
  const { doors, state, run, leafThere } = make();
  expect(leafThere()).toBe(true);
  const first = doors.hold('door');
  const second = doors.hold('door');
  run(SWING_SECONDS / 2);
  expect(state.open).toBeGreaterThan(0.3);
  expect(state.open).toBeLessThan(0.7);
  expect(leafThere()).toBe(false);
  run(SWING_SECONDS);
  expect(state.open).toBe(1);
  first();
  first();
  run(1);
  expect(state.open).toBe(1);
  second();
  run(1);
  expect(state.open).toBe(0);
  expect(leafThere()).toBe(true);
});

test('never closes on somebody who stands in it', () => {
  const { doors, state, run } = make();
  let at: { x: number; z: number } | null = { x: 0, z: -0.5 };
  doors.watch(() => at);
  const release = doors.hold('door');
  run(1);
  release();
  run(1);
  expect(state.open).toBe(1);
  // Round the corner they are out of its way.
  at = { x: 2.1, z: -1.6 };
  run(1);
  expect(state.open).toBe(0);
});

test('stays open for Pip anywhere in the hallway', () => {
  const { doors, state, run } = make();
  doors.watch(() => ({ x: 2.1, z: -1.6 }), true);
  const release = doors.hold('door', true);
  expect(state.open).toBe(1);
  release();
  run(1);
  expect(state.open).toBe(1);
});

test('a reset shuts it at once and forgets who held it', () => {
  const { doors, state, run, leafThere } = make();
  const release = doors.hold('door', true);
  doors.reset();
  expect(state.open).toBe(0);
  expect(leafThere()).toBe(true);
  release();
  run(1);
  expect(state.open).toBe(0);
});

test('along and across are seen from the street', () => {
  const { door } = make();
  expect(alongDoor(door, 0, 2)).toBeCloseTo(2);
  expect(acrossDoor(door, 1, 0)).toBeCloseTo(1);
});
