/**
 * The townsfolk's way in and out of a house: up to the door, open it, through into the hallway and round the
 * corner, where nobody in the street can see. Only there are they hidden.
 */
import type { Door, WorldBuild } from '../contracts';
import type { Errand, Task } from './folk';
import { headingTo, type Point } from './steering';

/** Where somebody stands to open a door, this far in front of the threshold. */
const PORCH = 0.85;
/** This far to the side of the way in, the wall beside the door hides somebody from the street. */
const HIDDEN = 1.2;

export interface Doorway {
  /** The name of the spot outside, which the door goes by. */
  name: string;
  porch: Point;
  threshold: Point;
  /** Straight in from the threshold, where the hallway turns. */
  knee: Point;
  /** Round the corner, out of sight. */
  inside: Point;
  /** On the way round the corner, just hidden by the wall: far enough for the door to shut, or to be opened. */
  corner: Point;
  /** The heading of somebody going in. */
  into: number;
}

export function doorway(world: Pick<WorldBuild, 'doors'>, name: string): Doorway {
  const door: Door | undefined = world.doors?.get(name);
  if (!door) throw new Error(`No door ${name}`);
  const [x, , z] = door.position;
  const sin = Math.sin(door.facing), cos = Math.cos(door.facing);
  const out = (metres: number): Point => ({ x: x + sin * metres, z: z + cos * metres });
  const inside = { x: door.inside[0], z: door.inside[2] };
  const porch = out(PORCH), knee = out(-door.depth);
  const share = Math.min(1, HIDDEN / Math.hypot(inside.x - knee.x, inside.z - knee.z));
  const corner = { x: knee.x + (inside.x - knee.x) * share, z: knee.z + (inside.z - knee.z) * share };
  return { name, porch, threshold: out(0), knee, inside, corner, into: headingTo(porch.x, porch.z, x, z) };
}

/**
 * Walks up to the door by way of `before`, opens it, goes in and stays indoors. The door shuts behind them.
 * `errand` is what they carry on the way.
 */
export function goIn(way: Doorway, before: readonly Point[], rest: readonly [min: number, max: number], errand: Errand = {}): Task[] {
  const { name: door, porch, threshold, knee, corner, inside, into } = way;
  return [
    { go: [...before, porch], keep: true, within: true, ...errand },
    { do: 'stand', time: [0.15, 0.25], door, wait: true, heading: into, within: true },
    { go: [threshold, knee, corner], through: true, door, within: true },
    // The door shuts behind them.
    { go: [inside], through: true, within: true },
    { do: 'stand', time: rest, hidden: true, at: inside, within: true },
  ];
}

/** Comes to the door from inside, opens it and comes out to in front of it. `errand` is what they come out with. */
export function comeOut(way: Doorway, errand: Errand = {}): Task[] {
  const { name: door, porch, threshold, knee, corner, into } = way;
  return [
    { go: [corner], through: true, within: true, ...errand },
    { do: 'stand', time: [0, 0], door, wait: true, heading: into + Math.PI, within: true },
    { go: [knee, threshold, porch], through: true, door },
  ];
}
