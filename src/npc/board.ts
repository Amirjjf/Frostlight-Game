/**
 * What the errands have in common: the loaves on the stand, who is next at a counter, the baubles already on the
 * fir. The routines write it, the props draw it. Plain data, so the errands run in tests without a screen.
 */
import type { Point } from './steering';

/** Something carried. Each has a model in `props/items.ts`. */
export type Item = 'tray' | 'loaf' | 'mug' | 'cone' | 'parcel' | 'bauble' | 'shovel' | 'pole' | 'snowball' | 'hat';

/** How the arms are held. Null leaves them to the character's own gestures. */
export type Pose = 'carry' | 'cradle' | 'cup' | 'offer' | 'shovel' | 'rest' | 'pole' | 'knock' | 'clap' | 'reach' | 'dance' | 'tow' | 'push' | 'hold' | 'free';

export const POSE_FOR: Record<Item, Pose> = {
  tray: 'carry', loaf: 'cradle', mug: 'cup', cone: 'cup', parcel: 'carry', bauble: 'offer', shovel: 'shovel', pole: 'pole',
  snowball: 'hold', hat: 'offer',
};

export type FlingKind = 'snowball' | 'clod';

/** A lump of snow in the air. Once over, it stays in the pool for the next one. */
export interface Fling {
  kind: FlingKind;
  from: [number, number, number];
  to: [number, number, number];
  start: number;
  seconds: number;
}

export const BAUBLES = 14;
export const PATH_STEPS = 4;
export const LOAVES = 4;

export function createBoard() {
  const claims = new Map<string, string>();
  const signals = new Set<string>();
  const flings: Fling[] = Array.from({ length: 8 }, () => ({ kind: 'clod', from: [0, 0, 0], to: [0, 0, 0], start: -100, seconds: 1 }));
  let next = 0;
  const board = {
    /** Seconds the street has been living. */
    time: 0,
    bread: LOAVES,
    baubles: 5,
    /** Stretches of the path already shovelled. */
    path: 1,
    /** Balls of the second snowman in place, and whether it has its hat. */
    stack: 1,
    hatted: false,
    /** Whose turn it is in the snowball fight. */
    turn: 0,
    /** Lamps the lamplighter looks after, and when each was last tended. */
    lamps: [] as Point[],
    tended: [] as number[],
    sledge: { x: 0, z: 0, heading: 0 },
    flings,

    /** True when `who` has the place, taking it if nobody does. */
    claim(key: string, who: string): boolean {
      const holder = claims.get(key);
      if (holder !== undefined) return holder === who;
      claims.set(key, who);
      return true;
    },
    release(key: string, who: string): void {
      if (claims.get(key) === who) claims.delete(key);
    },
    raise(signal: string): void {
      signals.add(signal);
    },
    /** True once for each time the signal was raised. */
    take(signal: string): boolean {
      return signals.delete(signal);
    },
    tend(lamp: number): void {
      board.tended[lamp] = board.time;
    },
    fling(kind: FlingKind, seconds: number, from: readonly [number, number, number], to: readonly [number, number, number]): void {
      const one = flings[(next = (next + 1) % flings.length)]!;
      one.kind = kind;
      one.seconds = seconds;
      one.start = board.time;
      for (let i = 0; i < 3; i++) {
        one.from[i] = from[i]!;
        one.to[i] = to[i]!;
      }
    },
  };
  return board;
}

export type Board = ReturnType<typeof createBoard>;
