import { describe, expect, test, vi } from 'vitest';
import { CLOSE_SECONDS, Curtain, HOLD_SECONDS, OPEN_SECONDS } from './curtain';
import { closeness, FREEZE_SECONDS, GRACE_SECONDS, Melt, MELT_SECONDS } from './melt';

const room = { indoors: true, fireDistance: 10, held: false };
const street = { indoors: false, fireDistance: Infinity, held: false };

function run(melt: Melt, seconds: number, warmth = room, dt = 0.1) {
  for (let i = 0; i < Math.round(seconds / dt); i++) melt.update(dt, warmth);
}

describe('melting', () => {
  test('nothing happens for the grace, then Pip softens over about ninety seconds', () => {
    const melt = new Melt();
    run(melt, GRACE_SECONDS - 0.1);
    expect(melt.amount).toBe(0);
    expect(melt.melting).toBe(false);
    run(melt, 0.1 + MELT_SECONDS / 2);
    expect(melt.amount).toBeCloseTo(0.5, 2);
    expect(melt.melting).toBe(true);
    run(melt, MELT_SECONDS);
    expect(melt.amount).toBe(1);
    expect(melt.melting).toBe(false);
  });

  test('close to the fire it goes three times as fast, but the grace is the same', () => {
    const near = { ...room, fireDistance: 0.4 };
    const melt = new Melt();
    run(melt, GRACE_SECONDS, near);
    expect(melt.amount).toBe(0);
    run(melt, 10, near);
    expect(melt.amount).toBeCloseTo((3 * 10) / MELT_SECONDS, 3);
    expect(closeness(0)).toBe(1);
    expect(closeness(2)).toBeCloseTo(0.5);
    expect(closeness(9)).toBe(0);
  });

  test('outside it freezes back in about fifteen seconds, and the next visit starts with the grace', () => {
    const melt = new Melt();
    run(melt, GRACE_SECONDS + MELT_SECONDS);
    run(melt, FREEZE_SECONDS / 2, street);
    expect(melt.amount).toBeCloseTo(0.5, 2);
    // Back in before it is over: no second grace.
    run(melt, 1);
    expect(melt.amount).toBeGreaterThan(0.5);
    run(melt, FREEZE_SECONDS, street);
    expect(melt.amount).toBe(0);
    run(melt, GRACE_SECONDS - 0.1);
    expect(melt.amount).toBe(0);
  });

  test('talking and a stopped clock hold it where it is', () => {
    const melt = new Melt();
    run(melt, GRACE_SECONDS + 9);
    const before = melt.amount;
    run(melt, 30, { ...room, held: true });
    melt.update(0, room);
    expect(melt.amount).toBe(before);
  });

  test('the stages do not flicker at their edges', () => {
    const melt = new Melt();
    const seen: number[] = [];
    let last = 0;
    const watch = (seconds: number, warmth = room) => {
      for (let i = 0; i < seconds * 20; i++) {
        melt.update(0.05, warmth);
        if (melt.stage !== last) seen.push((last = melt.stage));
      }
    };
    watch(GRACE_SECONDS + MELT_SECONDS * 0.21);
    // In and out around the first threshold.
    for (let i = 0; i < 6; i++) {
      watch(0.5, street);
      watch(3);
    }
    expect(seen).toEqual([1]);
    watch(MELT_SECONDS);
    watch(FREEZE_SECONDS, street);
    expect(seen).toEqual([1, 2, 1, 0]);
  });
});

describe('the fade at a door', () => {
  test('closes, changes everything once while closed, opens again in about a second', () => {
    const curtain = new Curtain();
    const change = vi.fn(() => expect(curtain.amount).toBe(1));
    const done = vi.fn();
    expect(curtain.start(change, done)).toBe(true);
    expect(curtain.start(change, done)).toBe(false);
    curtain.update(CLOSE_SECONDS / 2);
    expect(curtain.amount).toBeCloseTo(0.5);
    // A pause.
    for (let i = 0; i < 100; i++) curtain.update(0);
    expect(curtain.amount).toBeCloseTo(0.5);
    expect(change).not.toHaveBeenCalled();
    curtain.update(CLOSE_SECONDS);
    expect(change).toHaveBeenCalledTimes(1);
    expect(curtain.amount).toBe(1);
    curtain.update(HOLD_SECONDS + OPEN_SECONDS / 2);
    expect(curtain.amount).toBeCloseTo(0.5);
    curtain.update(OPEN_SECONDS);
    expect(done).toHaveBeenCalledTimes(1);
    expect(change).toHaveBeenCalledTimes(1);
    expect(curtain.amount).toBe(0);
    expect(curtain.busy).toBe(false);
    expect(CLOSE_SECONDS + HOLD_SECONDS + OPEN_SECONDS).toBeCloseTo(1);
  });

  test('can be dropped half way', () => {
    const curtain = new Curtain();
    const change = vi.fn();
    curtain.start(change, change);
    curtain.update(0.1);
    curtain.cancel();
    curtain.update(2);
    expect(change).not.toHaveBeenCalled();
    expect([curtain.busy, curtain.amount]).toEqual([false, 0]);
  });
});
