/**
 * The townsfolk at the ending: who comes round the Great Tree, where they stand, and the short day they live
 * meanwhile. Each is given that day in place of their own, which waits untouched until they are back where they
 * left it. Plain data, so the gathering runs in tests without a screen.
 */
import type { CastMember } from './cast';
import type { Fidget, FolkConfig, Task } from './folk';
import { at, toward } from './places';
import type { Obstacles, Point } from './steering';

const TREE = at(0, 0);
/** Who counts as near: the whole square, and not the Row. */
const NEAR = 31;
/** The most who walk over. The rest cheer from where they are. */
const WALKERS = 20;
/** Metres still to walk when the picture opens. */
const LAST_STEPS = 2.4;
/** Mayor Marzipan in front of everybody, just inside the gate, and the way there. */
const MAYOR_SPOT = at(1.4, 6.75);
const MAYOR_GATE = at(1.15, 8.7);

export interface Gathering {
  /** 0 while the star is on its way, 1 once it is up, 2 when it is time to go home. */
  cue: number;
  /** Where everybody looks. The ending moves it with the star. */
  readonly look: [number, number, number];
}

export const createGathering = (): Gathering => ({ cue: 0, look: [0, 2.4, 5.5] });

/** Places to stand, loosely round the south of the tree and clear of the way the camera looks. */
function places(): Point[] {
  const list: Point[] = [];
  const ring = (radius: number, angles: readonly number[]) => {
    for (const degrees of angles) {
      const a = (degrees * Math.PI) / 180;
      list.push(at(Math.sin(a) * radius, Math.cos(a) * radius));
    }
  };
  ring(10.3, [16, -21, 31, -36, 46, -51, 61, -66]);
  ring(11.8, [8, -10, 24, -28, 39, -44, 54, -60, 70]);
  ring(13.6, [-10, 15, -21, 32, -36, 48, -52, 64]);
  return list;
}

function open(obstacles: Obstacles, from: Point, to: Point): boolean {
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.ceil(length / 0.35);
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    // People stand close to their own counters and benches, so the two ends are let be.
    if (k * length < 0.45 || (1 - k) * length < 0.45) continue;
    if (obstacles.clearance(from.x + (to.x - from.x) * k, from.z + (to.z - from.z) * k) < 0.22) return false;
  }
  return true;
}

export interface Candidate {
  id: string;
  x: number;
  z: number;
  /** Seated, carried or serving at a stall: they stay where they are. */
  rooted: boolean;
}

export interface Part {
  id: string;
  /** Where they are when the picture opens. */
  start: Point;
  /** Where they stop and look up. */
  spot: Point;
  /** The way back to where their own day waits. Empty for those who never left. */
  home: readonly Point[];
}

/** Everybody near, the mayor first. Those with a clear way to a free place walk over, nearest first. */
export function planGathering(people: readonly Candidate[], obstacles: Obstacles): Part[] {
  const free = places();
  const parts: Part[] = [];
  let walkers = 0;
  const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
  const near = people
    .filter((person) => person.id === 'mayor' || distance(person, TREE) <= NEAR)
    .sort((a, b) => Number(b.id === 'mayor') - Number(a.id === 'mayor') || distance(a, TREE) - distance(b, TREE));
  for (const person of near) {
    const from = at(person.x, person.z);
    if (person.id === 'mayor') {
      parts.push({ id: person.id, start: MAYOR_GATE, spot: MAYOR_SPOT, home: [MAYOR_GATE, from] });
      continue;
    }
    let spot: Point | null = null;
    if (!person.rooted && walkers < WALKERS) {
      let best = -1;
      for (let i = 0; i < free.length; i++) {
        if (best >= 0 && distance(from, free[i]!) >= distance(from, free[best]!)) continue;
        if (open(obstacles, from, free[i]!)) best = i;
      }
      if (best >= 0) spot = free.splice(best, 1)[0]!;
    }
    if (!spot) {
      parts.push({ id: person.id, start: from, spot: from, home: [] });
      continue;
    }
    walkers++;
    const k = Math.min(1, LAST_STEPS / Math.max(distance(from, spot), 0.01));
    parts.push({ id: person.id, start: at(spot.x + (from.x - spot.x) * k, spot.z + (from.z - spot.z) * k), spot, home: [from] });
  }
  return parts;
}

/** Ways of being glad. They are dealt out in turn, so that neighbours differ. */
const CHEERS: readonly (readonly Fidget[])[] = [
  [{ gesture: 'cheer', hop: 0.14 }, { pose: 'clap' }, { gesture: 'cheer' }, { turn: 0.5, gesture: 'talk' }],
  // Dancing on the spot, round and back.
  [{ pose: 'dance', turn: 0.9, hop: true }, { pose: 'dance', turn: -0.9, hop: true }, { pose: 'dance', turn: 0.4 }, { gesture: 'cheer', hop: 0.12 }],
  [{ pose: 'clap', hop: true }, { gesture: 'cheer', hop: 0.16 }, { turn: -0.5, gesture: 'nod' }],
  // Arm round a neighbour.
  [{ pose: 'embraceR', turn: -0.45 }, { pose: 'embraceR', turn: -0.45, gesture: 'nod' }, { gesture: 'cheer' }],
  [{ pose: 'embraceL', turn: 0.45 }, { pose: 'embraceL', turn: 0.45, gesture: 'nod' }, { gesture: 'wave' }],
];
const CHILDREN: readonly Fidget[] = [
  { gesture: 'cheer', hop: 0.22 }, { hop: 0.18, turn: 0.8 }, { pose: 'clap', hop: 0.2 }, { gesture: 'cheer', hop: 0.22, turn: -0.8 },
];
const WONDER: readonly Fidget[] = [{ gesture: 'think' }, {}, { gesture: 'point' }, {}];

/**
 * The celebration as a day: walk over, look up, be glad, walk back. `back` is called once they stand where their
 * own day can take over again.
 */
export function celebrationDay(member: CastMember, part: Part, index: number, gathering: Gathering, back: () => void): FolkConfig {
  const up = toward(part.spot, TREE);
  const walks = part.home.length > 0;
  const perched = member.perch !== undefined;
  const wait = (cue: number) => ({ time: [0, 0] as const, until: () => gathering.cue >= cue, patience: Infinity });
  const routine: Task[] = [
    ...(walks ? [{ go: [part.spot], hold: null, keep: false }] : []),
    { do: 'stand', ...wait(1), heading: up, look: gathering.look, fidget: WONDER, mood: 'surprised' },
    {
      do: 'stand', ...wait(2), heading: up, look: gathering.look, mood: 'happy',
      fidget: member.child ? CHILDREN : CHEERS[index % CHEERS.length]!,
    },
    ...(walks ? [{ go: part.home }] : []),
    { do: 'stand', time: [0, 0], start: back, until: () => false, patience: Infinity },
  ];
  return {
    id: member.id,
    height: member.height,
    speed: Math.max(member.speed, 1.15),
    home: walks ? part.start : part.spot,
    heading: walks ? toward(part.start, part.spot) : member.heading,
    child: member.child,
    mood: 'happy',
    busy: true,
    group: member.group,
    ...(perched ? { perch: member.perch } : {}),
    routine,
  };
}
