/**
 * The neighbours who fill the square and the middle of the Row: a chestnut seller, a parcel courier, and, once
 * the square has its light back, three carollers and an old couple on a bench. Their places come from the
 * world's spots, with the same numbers to fall back on.
 */
import type { Speech } from '../quests/lines';
import type { WorldBuild } from '../contracts';
import type { CastMember } from './cast';
import type { Task } from './folk';
import type { Point } from './steering';

const at = (x: number, z: number): Point => ({ x, z });
const go = (...points: Point[]): Task => ({ go: points });

interface Place extends Point {
  facing: number;
}

function place(spots: WorldBuild['spots'], id: string, x: number, z: number, facing: number): Place {
  const spot = spots.get(id);
  return spot ? { x: spot.position[0], z: spot.position[2], facing: spot.facing } : { x, z, facing };
}

/** A point given in the frame of something that stands at `origin` turned by `turn`: x to its side, z to its front. */
const local = (origin: Point, turn: number, x: number, z: number): Point =>
  at(origin.x + x * Math.cos(turn) + z * Math.sin(turn), origin.z - x * Math.sin(turn) + z * Math.cos(turn));

/** One short line at a time. The first is heard first. */
const lines = (...each: string[]): readonly Speech[] => each.map((line) => [line]);

// ---------------------------------------------------------------- the carollers

interface Singer {
  id: string;
  name: string;
  spot: number;
  fallback: readonly [number, number, number];
  look: CastMember['look'];
  gestures: NonNullable<Extract<Task, { do: string }>['gestures']>;
  /** Where they come from, a step behind one another. */
  from: Point;
  lines: readonly Speech[];
}

const SINGERS: readonly Singer[] = [
  {
    id: 'holly',
    name: 'Holly Berrywell',
    spot: 1,
    fallback: [-6.1, 18.9, 0.62],
    look: { height: 1.36, roundness: 0.7, hat: 'bonnet', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8', prop: 'lantern' },
    gestures: ['talk', 'talk', 'nod'],
    from: at(-9.6, 26.4),
    lines: lines('Shh. This is the quiet verse. All our verses are quiet.', 'The snow does the music. We only do the faces.', 'Stay for the next one. It looks much like this one.'),
  },
  {
    id: 'bellamy',
    name: 'Mr. Bellamy',
    spot: 2,
    fallback: [-5.0, 18.25, 0.42],
    look: { height: 1.6, roundness: 0.3, hat: 'tophat', hatColor: '#4A2F22', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#1F5B43' },
    gestures: ['talk', 'cheer', 'talk', 'wave'],
    from: at(-10.7, 27.6),
    lines: lines('I conduct. Mostly I wave my mittens and hope.', 'A tree that tall deserves a very long note.'),
  },
  {
    id: 'ivy',
    name: 'Ivy',
    spot: 3,
    fallback: [-3.8, 17.95, 0.2],
    look: { height: 1.14, roundness: 0.65, hat: 'pompom', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#EFE3C8', mittenColor: '#6B3A4A', prop: 'lantern' },
    gestures: ['talk', 'talk', 'cheer'],
    from: at(-11.8, 28.8),
    lines: lines('I know all the words. I am saving them.', 'My lantern sings tenor. You cannot hear it either.'),
  },
];

/** The choir stands this far west of its spots, or it hides the children from whoever comes from the Row. */
const CHOIR_WEST = 1.2;

function caroller(spots: WorldBuild['spots'], singer: Singer): CastMember {
  const post = place(spots, `square-carol-${singer.spot}`, ...singer.fallback);
  const home = at(post.x - CHOIR_WEST, post.z);
  return {
    id: singer.id,
    name: singer.name,
    height: singer.look.height,
    speed: 0.95,
    home,
    heading: post.facing,
    mood: 'happy',
    look: singer.look,
    lines: singer.lines,
    arrives: [singer.from, at(-7.2, 24.4), home],
    routine: [
      {
        do: 'stand',
        time: [20, 30],
        heading: post.facing,
        // Chin up, to the back row.
        look: [home.x + Math.sin(post.facing) * 4, 2.3, home.z + Math.cos(post.facing) * 4],
        gestures: singer.gestures,
        every: 1.9,
        sweep: 0.14,
      },
    ],
  };
}

// ---------------------------------------------------------------- the old couple on the front bench

/** The seat of a bench, above the ground. */
const SEAT = 0.5;

function couple(spots: WorldBuild['spots']): CastMember[] {
  const a = place(spots, 'square-bench-pair-1', 8.38, 9.09, 4.29);
  const b = place(spots, 'square-bench-pair-2', 7.49, 9.83, 3.39);
  // The two spots are in front of the bench, facing the way it does.
  const turn = Math.atan2(Math.sin(a.facing) + Math.sin(b.facing), Math.cos(a.facing) + Math.cos(b.facing));
  const bench = local(at((a.x + b.x) / 2, (a.z + b.z) / 2), turn, 0, -0.85);
  const seats = [local(bench, turn, -0.43, 0.06), local(bench, turn, 0.43, 0.06)] as const;

  const sitter = (side: 0 | 1, rest: Pick<CastMember, 'id' | 'name' | 'look' | 'lines'>, spot: Place, from: Point, gestures: Singer['gestures']): CastMember => {
    const home = seats[side];
    const other = seats[side ? 0 : 1];
    // Half turned to each other.
    const heading = turn + (side ? -0.32 : 0.32);
    return {
      ...rest,
      height: rest.look.height,
      speed: 0.7,
      home,
      heading,
      perch: SEAT,
      mood: 'happy',
      // In from the south, and round to the front of the bench.
      arrives: [from, at(9.2, 23.5), at(9, 18), at(6.2, 13.8), at(spot.x + Math.sin(turn) * 1.6, spot.z + Math.cos(turn) * 1.6), at(spot.x, spot.z)],
      routine: [
        { do: 'stand', time: [9, 14], look: [other.x, 1.2, other.z], gestures },
        // Both of them look up at the tree now and then.
        { do: 'stand', time: [5, 8], look: [0, 9, 0], gestures: ['think', 'nod'] },
      ],
    };
  };

  return [
    sitter(0, {
      id: 'fennel',
      name: 'Grandpa Fennel',
      look: { height: 1.3, roundness: 0.75, hat: 'earmuffs', hatColor: '#1F5B43', wrap: 'scarf', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#4A2F22' },
      lines: lines('Sixty winters on this bench. It has not improved.', 'We came for the tree. We stay because standing up is work.'),
    }, a, at(9.4, 27.6), ['talk', 'point', 'nod']),
    sitter(1, {
      id: 'sage',
      name: 'Granny Sage',
      look: { height: 1.2, roundness: 0.85, hat: 'bonnet', hatColor: '#5E7391', wrap: 'shawl', wrapColor: '#E2B04A', wrapAccent: '#6B3A4A', mittenColor: '#5E7391', prop: 'mug' },
      lines: lines('He says the tree was taller once. He was shorter once.', 'Sit a while, dear. Well. Stand a while, dear.'),
    }, b, at(9.9, 29), ['work', 'nod', 'talk']),
  ];
}

// ---------------------------------------------------------------- the chestnut hut

export interface Hut {
  /** Where the first and second customer stand, facing the counter. */
  counter: Place;
  beside: Place;
  /** Turn of the hut; its front faces this way. */
  turn: number;
  centre: Point;
}

export function hut(spots: WorldBuild['spots']): Hut {
  const counter = place(spots, 'square-chestnuts', -8.96, 20.78, 5.49);
  const beside = place(spots, 'square-chestnut', -9.95, 20, 5.49);
  const turn = counter.facing - Math.PI;
  return { counter, beside, turn, centre: at(counter.x - Math.sin(turn) * 2.3, counter.z - Math.cos(turn) * 2.3) };
}

function seller({ centre, turn, counter }: Hut): CastMember {
  // Out in front, at the end of the counter: behind it the awning would hide the face.
  const home = local(centre, turn, -1.3, 1.65);
  const pan = local(centre, turn, -0.6, 1.62);
  return {
    id: 'conker',
    name: 'Old Conker',
    height: 1.42,
    speed: 0.6,
    home,
    heading: turn + 0.6,
    mood: 'happy',
    look: { height: 1.42, roundness: 0.9, hat: 'pompom', hatColor: '#6B3A4A', wrap: 'apron', wrapColor: '#4A2F22', wrapAccent: '#E2B04A', mittenColor: '#E2B04A' },
    lines: lines('Hot chestnuts! Do not hold them too long. You are snow.', 'I roast them, I sell them, I stand well back.', 'One paper cone, very warm. Carry it at arm’s length.'),
    routine: [
      // Calling to whoever is at the counter or passing, then a step along to shake the pan.
      { do: 'stand', time: [8, 12], heading: turn + 0.6, look: [counter.x, 1.2, counter.z], gestures: ['talk', 'wave', 'nod'] },
      go(pan),
      { do: 'work', time: [5, 8], heading: turn + Math.PI - 0.6, gestures: ['work'] },
      go(home),
    ],
  };
}

// ---------------------------------------------------------------- the courier

/**
 * Parcels between the toyshop and the square, up and down the middle of the Row, with chestnuts on the way. The
 * first leg goes north, so that there is soon a customer at the hut.
 */
function courier({ beside }: Hut): CastMember {
  const home = at(0.3, 54.5);
  const stall = at(beside.x, beside.z);
  const toyshop = at(-5.33, 70.04);
  return {
    id: 'posy',
    name: 'Posy Pennyfarthing',
    height: 1.34,
    speed: 1.15,
    home,
    heading: 0,
    greets: true,
    mood: 'happy',
    look: { height: 1.34, roundness: 0.55, hat: 'beret', hatColor: '#1F5B43', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#6B3A4A', mittenColor: '#B3262E', prop: 'parcel' },
    lines: lines('Special delivery. Very special. I have forgotten for whom.', 'Up the Row, down the Row. My base is wearing thin.'),
    routine: [
      { do: 'stand', time: [3, 4], heading: 0, gestures: ['wave'] },
      go(at(0, 50), at(0, 47.4), at(-0.4, 42), at(0.3, 37), at(-0.6, 31), at(-1.2, 27), at(-1.2, 24.1), at(-3.6, 24.1), at(-7, 23.2), stall),
      { do: 'stand', time: [40, 55], heading: beside.facing, gestures: ['talk', 'nod', 'think', 'nod'] },
      go(at(-7, 23.2), at(-3.6, 24.1), at(-1.2, 24.1), at(-1.2, 27), at(-0.6, 31), at(0.3, 37), at(-0.4, 42), at(0, 47.4), at(0, 50), at(-0.7, 58.5), at(-2, 64.5), at(-3.4, 69), toyshop),
      { do: 'stand', time: [5, 7], heading: 4.59, look: [-6.8, 1.3, 69.8], gestures: ['point', 'nod'] },
      go(at(-3.4, 69), at(-2, 64.5), at(-0.7, 58.5), home),
    ],
  };
}

export function neighbours(spots: WorldBuild['spots']): CastMember[] {
  const stall = hut(spots);
  return [seller(stall), courier(stall), ...SINGERS.map((singer) => caroller(spots, singer)), ...couple(spots)];
}
