/**
 * The ending as plain time: what happens when, where the camera is, and holding to skip. No scene, no DOM, so the
 * whole course runs in a unit test.
 */
import type { Vec3 } from '../contracts';

/** Seconds. */
export const COURSE = {
  /** The picture dips to warm dark while everybody takes their place. */
  dip: 0.6,
  /** Pip has raised the star, and it leaves their mittens. */
  lift: 2.4,
  /** It sits on top of the tree. The light and the cheering start here. */
  arrive: 12,
  /** The wide view of the square, with everybody. */
  wide: 18.5,
  end: 30,
} as const;

/** How long the light takes to run down the tree and across the square, from the moment the star arrives. */
export const LIGHT_SECONDS = 6;
/** Esc or E held this long skips to the end. */
export const SKIP_HOLD = 0.8;

/** Where the wave of light starts: the top of the Great Tree. */
export const TREE_TOP: Vec3 = [0, 25.4, 0];
/** Where Pip stands, facing whoever has come, with the tree behind. */
export const PIP_PLACE: readonly [x: number, z: number] = [0, 5.5];
/**
 * Where Pip is left for free play, and what a save made during the ending remembers: out between the gate
 * lanterns, where the camera behind has room and the whole tree stands ahead.
 */
export const AFTER_PLACE: readonly [x: number, z: number] = [0, 8.6];

export type Moment = 'gather' | 'lift' | 'arrive' | 'end';

export interface Course {
  /** Seconds into the scene. */
  readonly time: number;
  /** 0 to 1 of the skip hold. */
  readonly hold: number;
  readonly done: boolean;
  /**
   * Moves on, and calls `on` once for each moment reached, in order. A skip passes over the moments in between
   * and reports only the end.
   */
  update(dt: number, holding: boolean, on: (moment: Moment) => void): void;
}

const MOMENTS: readonly (readonly [Moment, number])[] = [
  ['gather', COURSE.dip / 2], ['lift', COURSE.lift], ['arrive', COURSE.arrive], ['end', COURSE.end],
];

export function createCourse(): Course {
  let time = 0;
  let held = 0;
  let next = 0;
  let done = false;
  return {
    get time() {
      return time;
    },
    get hold() {
      return Math.min(1, held / SKIP_HOLD);
    },
    get done() {
      return done;
    },
    update(dt, holding, on) {
      if (done || dt <= 0) return;
      // Letting go empties the ring quickly, so that two taps do not add up.
      held = holding ? held + dt : Math.max(0, held - dt * 3);
      if (held >= SKIP_HOLD) {
        time = COURSE.end;
        next = MOMENTS.length;
        done = true;
        on('end');
        return;
      }
      time = Math.min(COURSE.end, time + dt);
      while (next < MOMENTS.length && time >= MOMENTS[next]![1]) {
        const [moment] = MOMENTS[next++]!;
        if (moment === 'end') done = true;
        on(moment);
      }
    },
  };
}

/** How dark the picture is, 0 to 1: a dip at the start, behind which everybody is put in place. */
export function dipAt(time: number): number {
  const half = COURSE.dip / 2;
  if (time < half) return time / half;
  return Math.max(0, 1 - (time - half) / (COURSE.dip - half + 0.3));
}

export interface Shot {
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
}

interface Key extends Shot {
  at: number;
}

/**
 * The camera, as places to be at set seconds: close on Pip, up along the tree with the star, then out to the whole
 * square. Between two it eases; two keys at the same second are a cut.
 */
const KEYS: readonly Key[] = [
  // Close: Pip from in front, between the two lanterns of the gate, the tree behind.
  { at: 0, position: [-0.9, 1.55, 8.7], target: [0.05, 1.15, 5.5], fov: 44 },
  { at: 3.1, position: [-0.7, 1.45, 8.4], target: [0, 1.4, 5.5], fov: 44 },
  // Back over the lanterns as the star leaves, and up with it.
  { at: 4.8, position: [-0.7, 2.6, 11], target: [0, 4.4, 5], fov: 54 },
  { at: 6.8, position: [-0.6, 3.6, 13.5], target: [0, 9, 1], fov: 56 },
  { at: 9.6, position: [-0.8, 4.4, 19], target: [0, 16, 0], fov: 58 },
  { at: 12.6, position: [-1, 5, 24], target: [0, 21.5, 0], fov: 54 },
  { at: 14, position: [-1.4, 5.2, 24.5], target: [0, 21.5, 0], fov: 54 },
  // Down with the light, and out to the square.
  { at: COURSE.wide, position: [-12.5, 6.5, 21.5], target: [0.6, 9.2, 0], fov: 66 },
  { at: COURSE.end, position: [-15.5, 7.2, 22.5], target: [1.2, 9.6, -1], fov: 66 },
];

/** Stills to cut between for those who ask for less movement. */
const STILLS: readonly Key[] = [
  { at: 0, position: [-0.8, 1.5, 8.5], target: [0, 1.25, 5.5], fov: 44 },
  { at: 4.5, position: [-1, 5, 24], target: [0, 14, 0], fov: 68 },
  { at: 15.5, position: [-15, 7, 22.5], target: [1, 9.5, -1], fov: 66 },
];

const smooth = (k: number) => k * k * (3 - 2 * k);

/** Writes the view of this second into `out`. */
export function shotAt(time: number, still: boolean, out: Shot): Shot {
  const keys = still ? STILLS : KEYS;
  let i = 0;
  while (i < keys.length - 1 && keys[i + 1]!.at <= time) i++;
  const from = keys[i]!;
  const to = still ? from : (keys[i + 1] ?? from);
  const k = to.at > from.at ? smooth(Math.max(0, Math.min(1, (time - from.at) / (to.at - from.at)))) : 0;
  for (let axis = 0; axis < 3; axis++) {
    out.position[axis] = from.position[axis]! + (to.position[axis]! - from.position[axis]!) * k;
    out.target[axis] = from.target[axis]! + (to.target[axis]! - from.target[axis]!) * k;
  }
  out.fov = from.fov + (to.fov - from.fov) * k;
  return out;
}
