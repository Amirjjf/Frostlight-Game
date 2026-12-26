/**
 * What the errands have in common: the loaves on the stand, who is next at a counter, the baubles already on the
 * fir. The routines write it, the props draw it. Plain data, so the errands run in tests without a screen.
 */
import type { Point } from './steering';

/** Something carried. Each has a model in `props/items.ts`. */
export type Item =
  | 'tray' | 'loaf' | 'mug' | 'cone' | 'parcel' | 'bauble' | 'shovel' | 'pole' | 'snowball' | 'hat'
  | 'pretzel' | 'horse' | 'cane' | 'scarf' | 'candle';

/** How the arms are held. Null leaves them to the character's own gestures. */
export type Pose = 'carry' | 'cradle' | 'cup' | 'offer' | 'shovel' | 'rest' | 'pole' | 'knock' | 'clap' | 'reach' | 'dance' | 'tow' | 'push' | 'hold' | 'free' | 'aim' | 'embraceR' | 'embraceL';

export const POSE_FOR: Record<Item, Pose> = {
  tray: 'carry', loaf: 'cradle', mug: 'cup', cone: 'cup', parcel: 'carry', bauble: 'offer', shovel: 'shovel', pole: 'pole',
  snowball: 'hold', hat: 'offer', pretzel: 'cradle', horse: 'cradle', cane: 'cup', scarf: 'carry', candle: 'rest',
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
export const STALLS = 6;
/** Those who count as somebody in front of a stall; a parent and child count once. */
export const SHOPPERS = 7;
/** Stalls that should have somebody in front of them before anybody else walks away. */
export const BUSY_STALLS = 4;

export function createBoard() {
  const claims = new Map<string, string>();
  const signals = new Set<string>();
  const flings: Fling[] = Array.from({ length: 8 }, () => ({ kind: 'clod', from: [0, 0, 0], to: [0, 0, 0], start: -100, seconds: 1 }));
  let next = 0;
  const opening = {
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
  };
  const board = {
    ...opening,
    /** Lamps the lamplighter looks after, and when each was last tended. */
    lamps: [] as Point[],
    tended: [] as number[],
    sledge: { x: 0, z: 0, heading: 0 },
    flings,

    // The market. Stalls and shoppers are numbered from 0.
    /** The stall each shopper is in front of, or -1 on the way. */
    at: new Int8Array(SHOPPERS).fill(-1),
    /** Who each seller is serving: the shopper's number plus 1, or 0 for nobody. */
    till: new Int8Array(STALLS),
    /** True while a seller holds something out. */
    offered: new Array<boolean>(STALLS).fill(false),
    /** 1 for a shopper with something just bought in their hands. */
    bought: new Uint8Array(SHOPPERS),

    reset() {
      Object.assign(board, opening);
      board.tended.fill(-1000);
      board.at.fill(-1);
      board.till.fill(0);
      board.offered.fill(false);
      board.bought.fill(0);
      for (const fling of flings) fling.start = -100;
      claims.clear();
      signals.clear();
      next = 0;
    },

    /** Asks at the counter, waiting a turn if need be. True once something is held out for this shopper. */
    order(stall: number, shopper: number): boolean {
      if (board.till[stall] === 0) board.till[stall] = shopper + 1;
      return board.served(stall, shopper);
    },
    served(stall: number, shopper: number): boolean {
      return board.till[stall] === shopper + 1 && board.offered[stall]!;
    },
    /** Leaves the counter, served or not. */
    done(stall: number, shopper: number): void {
      if (board.till[stall] !== shopper + 1) return;
      board.till[stall] = 0;
      board.offered[stall] = false;
    },
    /** True when going costs nothing, somebody else being at the same stall, or enough stalls stay busy without them. */
    mayLeave(shopper: number): boolean {
      const mine = board.at[shopper]!;
      let covered = 0;
      let count = 0;
      for (let i = 0; i < SHOPPERS; i++) {
        const stall = board.at[i]!;
        if (i === shopper || stall < 0) continue;
        if (stall === mine) return true;
        if (covered & (1 << stall)) continue;
        covered |= 1 << stall;
        count++;
      }
      return count >= BUSY_STALLS;
    },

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
    has(signal: string): boolean {
      return signals.has(signal);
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
