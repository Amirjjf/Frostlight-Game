/**
 * The neighbours who were here before the errands: a chestnut seller, a parcel courier, three carollers who sing
 * from the first evening, and an old couple who come to their bench once the square has its light back. Their
 * places come from the world's spots, with the same numbers to fall back on.
 */
import type { Speech } from '../quests/lines';
import type { WorldBuild } from '../contracts';
import type { Board } from './board';
import type { CastMember } from './cast';
import type { Task } from './folk';
import { at, AURORA, busy, carry, eye, gestures, go, LOOKING, PARCEL_DOOR, PARCEL_POST, PARCEL_STEP, stay, toward } from './places';
import type { Point } from './steering';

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
  greeting: string;
  spot: number;
  fallback: readonly [number, number, number];
  look: CastMember['look'];
  gestures: NonNullable<Extract<Task, { do: string }>['gestures']>;
  lines: readonly Speech[];
}

const SINGERS: readonly Singer[] = [
  {
    id: 'holly',
    name: 'Holly Berrywell',
    greeting: 'Holly',
    spot: 1,
    fallback: [-6.1, 18.9, 0.62],
    look: { height: 1.36, roundness: 0.7, hat: 'bonnet', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8', prop: 'lantern' },
    gestures: ['talk', 'talk', 'nod'],
    lines: lines('Shh. This is the quiet verse. All our verses are quiet.', 'The snow does the music. We only do the faces.', 'Stay for the next one. It looks much like this one.'),
  },
  {
    id: 'bellamy',
    name: 'Mr. Bellamy',
    greeting: 'Bellamy',
    spot: 2,
    fallback: [-5.0, 18.25, 0.42],
    look: { height: 1.6, roundness: 0.3, hat: 'tophat', hatColor: '#4A2F22', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#1F5B43' },
    gestures: ['talk', 'cheer', 'talk', 'wave'],
    lines: lines('I conduct. Mostly I wave my mittens and hope.', 'A tree that tall deserves a very long note.', 'The carousel has no tune. I conduct it anyway. It is very obedient.'),
  },
  {
    id: 'ivy',
    name: 'Ivy',
    greeting: 'Ivy',
    spot: 3,
    fallback: [-3.8, 17.95, 0.2],
    look: { height: 1.14, roundness: 0.65, hat: 'pompom', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#EFE3C8', mittenColor: '#6B3A4A', prop: 'lantern' },
    gestures: ['talk', 'talk', 'cheer'],
    lines: lines('I know all the words. I am saving them.', 'My lantern sings tenor. You cannot hear it either.'),
  },
];

function caroller(spots: WorldBuild['spots'], singer: Singer): CastMember {
  const post = place(spots, `square-carol-${singer.spot}`, ...singer.fallback);
  // Follow the lit tree walk, with a clear view of the children's snowman in front.
  const home = at(post.x - 2.15, post.z - 7.15);
  return {
    id: singer.id,
    name: singer.name,
    greeting: singer.greeting,
    busy: true,
    height: singer.look.height,
    speed: 0.95,
    home,
    heading: post.facing,
    mood: 'happy',
    look: singer.look,
    lines: singer.lines,
    routine: [
      stay(20, 30, {
        heading: post.facing,
        // Chin up, to the back row.
        look: [home.x + Math.sin(post.facing) * 4, 2.3, home.z + Math.cos(post.facing) * 4],
        gesture: singer.gestures[singer.spot - 1],
        gestures: singer.gestures,
        every: 1.6,
        sweep: 0.14,
      }),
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

  const sitter = (side: 0 | 1, rest: Pick<CastMember, 'id' | 'name' | 'greeting' | 'look' | 'lines'>, spot: Place, from: Point, routine: (other: Point) => Task[]): CastMember => {
    const home = seats[side];
    // Half turned to each other.
    const heading = turn + (side ? -0.32 : 0.32);
    return {
      ...rest,
      busy: true,
      height: rest.look.height,
      speed: 0.7,
      home,
      heading,
      perch: SEAT,
      mood: 'happy',
      // In from the south, and round to the front of the bench.
      arrives: [from, at(9.2, 23.5), at(9, 18), at(7.0, 13.75), at(spot.x + Math.sin(turn) * 1.6, spot.z + Math.cos(turn) * 1.6), at(spot.x, spot.z)],
      routine: routine(seats[side ? 0 : 1]),
    };
  };

  return [
    sitter(0, {
      id: 'fennel',
      name: 'Grandpa Fennel',
      greeting: 'Fennel',
      look: { height: 1.3, roundness: 0.75, hat: 'earmuffs', hatColor: '#1F5B43', wrap: 'scarf', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#4A2F22' },
      lines: lines('Sixty winters on this bench. It has not improved.', 'We came for the tree. We stay because standing up is work.'),
    }, a, at(9.4, 27.6), (other) => [
      // Chestnuts, shared with a great deal of pointing.
      stay(7, 9, { hold: 'cone', look: eye(other, 1.2), gestures: gestures('talk', 'nod') }),
      stay(4, 6, { hold: null, look: AURORA, gestures: gestures('point', 'think') }),
    ]),
    sitter(1, {
      id: 'sage',
      name: 'Granny Sage',
      greeting: 'Sage',
      look: { height: 1.2, roundness: 0.85, hat: 'bonnet', hatColor: '#5E7391', wrap: 'shawl', wrapColor: '#E2B04A', wrapAccent: '#6B3A4A', mittenColor: '#5E7391', prop: 'mug' },
      lines: lines('He says the tree was taller once. He was shorter once.', 'Sit a while, dear. Well. Stand a while, dear.', 'He wants the white horse at the market. At his age. I am going first.'),
    }, b, at(9.9, 29), (other) => [
      stay(7, 9, { look: eye(other, 1.2), gestures: gestures('work', 'nod', 'talk') }),
      stay(4, 6, { look: AURORA, gestures: gestures('think', 'nod') }),
    ]),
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

/** The inner end of the chestnut apron faces the entrance and leaves room to see both sets of hands. */
export function nutService({ centre, turn }: Hut) {
  const seller = local(centre, turn, -0.6, 4.55);
  const front = local(centre, turn, -0.6, 5.75);
  const queue = local(centre, turn, 0.2, 6.35);
  return { seller, front, queue };
}

function seller(hut: Hut, board: Board): CastMember {
  const { centre, turn } = hut;
  const { seller: home, front } = nutService(hut);
  const pan = local(centre, turn, -0.6, 1.62);
  const serving = toward(home, front);
  /** A cone held out until somebody takes it, then a wave to the passers-by. */
  const handOut = () => [
    stay(0.7, 0.9, {
      hold: 'cone', pose: 'offer', heading: serving, look: eye(front, 0.9), say: 'Hot chestnuts!',
      until: () => !board.has('nuts-ready'), patience: 2.5,
      start: () => board.raise('nuts-ready'), end: () => void board.take('nuts-ready'), gestures: gestures('nod'),
    }),
    stay(2.5, 3, { hold: null, heading: serving - 0.45, look: eye(front, 1.2), gestures: gestures('wave', 'talk') }),
  ];
  return {
    id: 'conker',
    name: 'Old Conker',
    greeting: 'Conker',
    busy: true,
    height: 1.42,
    speed: 0.6,
    home,
    heading: serving,
    mood: 'happy',
    look: { height: 1.42, roundness: 0.9, hat: 'pompom', hatColor: '#6B3A4A', wrap: 'apron', wrapColor: '#4A2F22', wrapAccent: '#E2B04A', mittenColor: '#E2B04A' },
    lines: lines('Hot chestnuts! Do not hold them too long. You are snow.', 'I roast them, I sell them, I stand well back.', 'One paper cone, very warm. Carry it at arm’s length.'),
    routine: [
      // Twice over before the pan: whoever is second in line is served while the first is still in sight.
      ...handOut(),
      ...handOut(),
      go(pan),
      busy(4, 6, { heading: turn + Math.PI - 0.6, gestures: gestures('work') }),
      go(home),
    ],
  };
}

// ---------------------------------------------------------------- the courier

/** A parcel off the post cart, a knock, a hand-over, a wave, and back for the next. */
function courier(board: Board): CastMember {
  const cart = at(-1.36, 48.6);
  const pick = at(-0.15, 49.05);
  const delivery = at(1.35, 55.65);
  const bend = at(2.0, 60.6);
  const door = toward(PARCEL_STEP, PARCEL_DOOR);
  const back = toward(PARCEL_POST, PARCEL_STEP);
  return {
    id: 'posy',
    name: 'Posy Pennyfarthing',
    greeting: 'Posy',
    greets: true,
    busy: true,
    height: 1.34,
    speed: 1.05,
    home: delivery,
    heading: toward(delivery, bend),
    startAt: 2,
    mood: 'happy',
    look: { height: 1.34, roundness: 0.63, hat: 'postal', hatColor: '#425B88', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#6B3A4A', mittenColor: '#B3262E' },
    lines: lines('Special delivery. Very special. I have forgotten for whom.', 'Up the Row, down the Row. My base is wearing thin.'),
    routine: [
      busy(2, 2.4, { hold: null, heading: toward(pick, cart), look: eye(cart, 0.8), gestures: gestures('pickup') }),
      carry({ hold: 'parcel' }, at(0.15, 52), delivery),
      go(bend, PARCEL_STEP),
      stay(2.2, 2.4, { pose: 'knock', heading: door }),
      go(PARCEL_POST),
      stay(0.3, 0.4, { heading: back, look: eye(PARCEL_DOOR, 1), start: () => board.raise('knock'), until: () => board.take('answered'), patience: 14, fidget: LOOKING }),
      stay(1.2, 1.3, { pose: 'offer', heading: back, look: eye(PARCEL_STEP, 1), end: () => board.raise('given') }),
      stay(2.4, 2.8, { hold: null, heading: back, look: eye(PARCEL_STEP, 1), gestures: gestures('wave', 'nod') }),
      go(bend, delivery, at(0.15, 52), pick),
    ],
  };
}

export function neighbours(spots: WorldBuild['spots'], board: Board): CastMember[] {
  return [seller(hut(spots), board), courier(board), ...SINGERS.map((singer) => caroller(spots, singer)), ...couple(spots)];
}
