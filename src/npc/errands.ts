/**
 * The townsfolk who came for the errands: customers at the stand, the cocoa cart and the chestnut hut, the woman
 * who gets the parcel, a shoveller, a sledge with a child on it, two at a fir, two behind snow walls and two who
 * dance. Each routine reads from top to bottom as what a passer-by sees.
 */
import type { Speech } from '../quests/lines';
import type { Task } from './folk';
import { type Board, BAUBLES, PATH_STEPS } from './board';
import type { CastMember } from './cast';
import { comeOut, type Doorway, goIn } from './doorways';
import { type Hut, nutService } from './neighbours';
import {
  at, AURORA, BAUBLE_BOX, BREAD_STAND, busy, carry, DANCE_FLOOR, eye, FIGHTERS, FIR, gestures, go, LOOKING,
  PARCEL_POST, PARCEL_STEP, PATH, PEEKING, SLEDGE_SEAT, stay, toward, WARMING,
} from './places';
import { browse, ROSA, SECOND, type Stall, THIMBLE, THIRD } from './market';
import type { Point } from './steering';
import { streetX } from '../world/layout';

/** One short line at a time. The first is heard first. */
export const lines = (...each: string[]): readonly Speech[] => each.map((line) => [line]);

/** Those the story's own lines know come without `lines`. */
type Who = Pick<CastMember, 'id' | 'name' | 'greeting' | 'look' | 'lines'>

const member = (who: Who, rest: Omit<CastMember, keyof Who | 'height' | 'heading'> & { heading?: number }): CastMember => ({
  height: who.look.height,
  heading: 0,
  greets: true,
  busy: true,
  mood: 'happy',
  ...who,
  ...rest,
});

// ---------------------------------------------------------------- the loaf that goes home

function plum(board: Board, house: Doorway): CastMember {
  const wait = at(-3.48, 87.18);
  const turn = at(-3.5, 85.65);
  const look = toward(wait, BREAD_STAND);
  return member(
    {
      id: 'plum',
      name: 'Mrs. Plum',
      greeting: 'Mrs. Plum',
      look: { height: 1.21, roundness: 1, hat: 'beret', hatColor: '#793D63', wrap: 'shawl', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#6B3A4A' },
      lines: lines('One loaf for supper. One for the walk home. I only took one.', 'Still warm. I must hurry, or I will not be.'),
    },
    {
      speed: 0.95,
      home: wait,
      heading: look,
      startAt: 1,
      routine: [
        stay(1.5, 2, { hold: null, heading: look, look: eye(BREAD_STAND, 0.85), until: () => board.bread > 0, fidget: WARMING }),
        stay(1.4, 1.6, { heading: look, look: eye(BREAD_STAND, 0.85), pose: 'offer', gestures: gestures('nod'), end: () => void (board.bread = Math.max(0, board.bread - 1)) }),
        stay(2.6, 3, { hold: 'loaf', heading: toward(wait, at(-2.75, 85.75)), look: [-2.75, 1.25, 85.75], gestures: gestures('cheer', 'nod') }),
        ...goIn(house, [turn, at(-2.9, 84.7), at(-3.9, 83.7)], [3.5, 4.5]),
        ...comeOut(house, { hold: null }),
        go(at(-3.9, 83.7), at(-2.9, 84.7)),
        stay(3.5, 4.5, { look: AURORA, heading: toward(at(-2.9, 84.7), at(-4, 40)), gestures: gestures('point', 'think'), mood: 'curious' }),
        go(turn, wait),
      ],
    },
  );
}

// ---------------------------------------------------------------- the cocoa queue

const COCOA_QUEUE = at(-1.25, 79.7);
const COCOA_COUNTER = at(-0.2, 79.75);
const COCOA_SELLER = at(0.85, 79.7);

/** Queue, take a mug, drink it with a friend, take the mug back. */
function cocoaGuest(board: Board, who: Who, home: Point, place: Point, friend: Point, startAt: number): CastMember {
  const window = at(-5.65, 72.9);
  const turn = at(-2.75, 75.4);
  const counterTurn = at(-1.45, 78.9);
  const facing = toward(place, window);
  return member(who, {
    speed: 0.85,
    home,
    heading: startAt === 4 ? toward(home, place) : facing,
    startAt,
    routine: [
      stay(0.5, 1, { hold: null, heading: Math.PI / 2, look: eye(COCOA_SELLER, 1), until: () => board.claim('cocoa', who.id), patience: 20, fidget: WARMING }),
      go(COCOA_COUNTER),
      stay(2.8, 3.4, { heading: Math.PI / 2, look: eye(COCOA_SELLER, 1), gestures: gestures('talk', 'nod') }),
      carry({ hold: 'mug', start: () => board.release('cocoa', who.id) }, counterTurn),
      go(turn, place),
      stay(5, 7, { heading: facing, look: eye(window, 1.4), gestures: gestures('think', 'nod'), every: 1.4 }),
      stay(8, 10, { heading: toward(place, friend), look: eye(friend, 1), gestures: gestures('talk', 'nod'), every: 1.6 }),
      go(turn, counterTurn, COCOA_QUEUE),
    ],
  });
}

function cocoaGuests(board: Board): CastMember[] {
  const first = at(-3.78, 73.55);
  // Both well clear of the toy shop door at (-5.86, 72.43), where Pip goes into the Christmas shop.
  const second = at(-3.4, 72.1);
  return [
    cocoaGuest(board, {
      id: 'pudding',
      name: 'Mr. Pudding',
      greeting: 'Pudding',
      look: { height: 1.58, roundness: 1, hat: 'earmuffs', hatColor: '#B3262E', wrap: 'scarf', wrapColor: '#5E7391', wrapAccent: '#E2B04A', mittenColor: '#1F5B43' },
      lines: lines('I queue, I sip, I queue again. It is a full life.', 'Cocoa makes me warm. Warm makes me nervous.', 'Mr. Simmer at the market pours from very high. I queue there too, to watch.'),
    }, first, first, second, 5),
    cocoaGuest(board, {
      id: 'tilly',
      name: 'Tilly Bramble',
      greeting: 'Tilly',
      look: { height: 1.18, roundness: 0.28, hat: 'beret', hatColor: '#486388', wrap: 'scarf', wrapColor: '#EFE3C8', wrapAccent: '#963849', mittenColor: '#5E7391' },
      lines: lines('I hold it close and drink it slowly. Mostly I hold it.', 'Mr. Pudding tells the same story. It improves with cocoa.'),
    }, at(-2.7, 75.95), second, first, 4),
  ];
}

// ---------------------------------------------------------------- chestnuts, eaten by the choir

const EAT_SPOT = at(-8.1, 15.5);
const CHOIR = at(-7.3, 12);

/** A look in at a stall of the market, and the way there and back to the queue. */
interface Outing {
  me: number;
  stall: Stall;
  place: Point;
  there: readonly Point[];
  back: readonly Point[];
}

/** Queue at the hut and buy a cone. */
function buyNuts(board: Board, id: string, hut: Hut): Task[] {
  const { seller, front, queue } = nutService(hut);
  const facing = toward(front, seller);
  return [
    stay(0.5, 1, { hold: null, heading: toward(queue, seller), until: () => board.claim('nuts', id), patience: 20, fidget: WARMING }),
    go(front),
    stay(0.9, 1.2, {
      heading: facing, pose: 'offer', look: eye(seller, 0.9), gestures: gestures('talk', 'nod'),
      start: () => void board.claim('nuts', id), until: () => board.take('nuts-ready'), patience: 18,
    }),
  ];
}

/** Queue at the hut, take a cone over to the singing, clap, look in at a stall, and go back for more. */
function chestnutGuest(board: Board, who: Who, hut: Hut, spot: Point, outing: Outing): CastMember {
  const facing = toward(spot, CHOIR);
  const { front, seller, queue } = nutService(hut);
  return member(who, {
    speed: 0.9,
    home: front,
    heading: toward(front, seller),
    startAt: 2,
    routine: [
      ...buyNuts(board, who.id, hut),
      carry({ hold: 'cone', start: () => board.release('nuts', who.id) }, at(-6.65, 18.4), spot),
      stay(9, 11, { heading: facing, look: eye(CHOIR, 1.2), gestures: gestures('nod', 'think') }),
      stay(3, 3.5, { hold: null, pose: 'clap', heading: facing, look: eye(CHOIR, 1.2), gestures: gestures('nod') }),
      go(...outing.there, outing.place),
      ...browse(board, outing.me, outing.stall, outing.place, 8),
      carry({ start: () => void (board.at[outing.me] = -1) }, ...outing.back, queue),
    ],
  });
}

/** The window shopper: a cone from the hut, and a long, happy look at the sweets while it lasts. */
function windowShopper(board: Board, who: Who, hut: Hut, outing: Outing): CastMember {
  const { me, stall, place, there, back } = outing;
  const routine = [
    ...buyNuts(board, who.id, hut),
    carry({ hold: 'cone', start: () => board.release('nuts', who.id) }, ...there, place),
    ...browse(board, me, stall, place, 17),
    carry({ hold: null, start: () => void (board.at[me] = -1) }, ...back, nutService(hut).queue),
  ];
  // The evening starts with him second in line, so that the south entrance sees one sale follow another.
  const { queue, seller } = nutService(hut);
  return member(who, { speed: 1, home: queue, heading: toward(queue, seller), routine });
}

function chestnutGuests(board: Board, hut: Hut, market: readonly Stall[]): CastMember[] {
  const baubles = market[0]!;
  const sweets = market[3]!;
  return [
    chestnutGuest(board, {
      id: 'rosa',
      name: 'Rosa Thistle',
      greeting: 'Rosa',
      look: { height: 1.3, roundness: 0.5, hat: 'bonnet', hatColor: '#486388', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
      lines: lines('Chestnuts and carols. I clap with my mouth full.', 'I come for the music. The chestnuts are a coincidence.'),
    }, hut, EAT_SPOT, {
      me: ROSA, stall: baubles, place: baubles.spot(...SECOND),
      there: [at(-6.5, 16.8), at(1.2, 18.1), at(6.5, 19.4)], back: [at(6.5, 19.4), at(1.2, 20.6), at(-6.6, 21.6)],
    }),
    windowShopper(board, {
      // The window shopper has found something he may taste.
      id: 'stroller',
      name: 'Mr. Thimble',
      greeting: 'Thimble',
      look: { height: 1.42, roundness: 0.45, hat: 'beret', hatColor: '#6A3E6E', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#D9C7A3', mittenColor: '#3F7C76' },
    }, hut, {
      me: THIMBLE, stall: sweets, place: sweets.spot(...THIRD),
      there: [at(-6.9, 18.05), at(-9.8, 17.6)], back: [at(-9.8, 17.6), at(-6.9, 18.05)],
    }),
  ];
}

// ---------------------------------------------------------------- whoever the parcel is for

function marjoram(board: Board, house: Doorway): CastMember {
  const facing = toward(PARCEL_STEP, PARCEL_POST);
  return member(
    {
      id: 'marjoram',
      name: 'Auntie Marjoram',
      greeting: 'Auntie',
      look: { height: 1.28, roundness: 0.9, hat: 'bonnet', hatColor: '#E2B04A', wrap: 'apron', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#B9695E' },
      lines: lines('A parcel! I know what it is. I sent it to myself.', 'Posy knocks so politely. I nearly did not hear.'),
    },
    {
      speed: 0.7,
      home: house.inside,
      heading: facing,
      busy: true,
      routine: [
        stay(0.5, 1, { hidden: true, at: house.inside, hold: null, until: () => board.take('knock'), patience: 60 }),
        ...comeOut(house),
        go(PARCEL_STEP),
        stay(0.4, 0.5, { heading: facing, look: eye(PARCEL_POST, 1), gestures: gestures('cheer'), end: () => board.raise('answered') }),
        stay(0.5, 0.6, { heading: facing, look: eye(PARCEL_POST, 1), pose: 'offer', until: () => board.take('given'), patience: 8, fidget: LOOKING }),
        stay(3, 3.6, { hold: 'parcel', heading: facing, look: eye(PARCEL_POST, 1), gestures: gestures('nod', 'talk') }),
        ...goIn(house, [], [0.5, 1]),
      ],
    },
  );
}

// ---------------------------------------------------------------- the path

function barnaby(board: Board): CastMember {
  const west = -Math.PI / 2;
  const check = at(1.6, 85.25);
  return member(
    {
      id: 'barnaby',
      name: 'Old Barnaby',
      greeting: 'Barnaby',
      look: { height: 1.57, roundness: 0.62, hat: 'postal', hatColor: '#9A5532', wrap: 'scarf', wrapColor: '#1F5B43', wrapAccent: '#B3262E', mittenColor: '#4A2F22' },
      lines: lines('I clear the path. The sky fills it in. We have an arrangement.', 'Mind the heap. It took me all evening to teach it to stand.'),
    },
    {
      speed: 0.55,
      home: PATH[1],
      heading: west,
      startAt: 3,
      routine: [
        ...Array.from({ length: PATH_STEPS }, (_, i) => [
          carry({ hold: 'shovel', start: i ? undefined : () => void (board.path = 0) }, PATH[i]!),
          busy(3.4, 3.8, { heading: west, end: () => void (board.path = i + 1) }),
        ]).flat(),
        go(check),
        stay(4, 5, { heading: toward(check, at(1, 60)), look: AURORA, pose: 'rest', gestures: gestures('nod', 'think') }),
        go(PATH[1], PATH[0]),
      ],
    },
  );
}

// ---------------------------------------------------------------- the sledge

/** Up one side of the middle of the Row and down the other. */
const lane = (from: number, to: number, side: number): Point[] => {
  const points: Point[] = [];
  const step = from < to ? 4 : -4;
  for (let z = from; step > 0 ? z <= to : z >= to; z += step) points.push(at(streetX(z) + side, z));
  return points;
};

function sledgers(board: Board): CastMember[] {
  const north = lane(72, 44, -1.55);
  const south = lane(44, 72, 0.85);
  const home = north[3]!;
  board.sledge.x = home.x;
  board.sledge.z = home.z + 1.15;
  board.sledge.heading = Math.PI;
  const hazel = member(
    {
      id: 'hazel',
      name: 'Hazel Quince',
      greeting: 'Hazel',
      look: { height: 1.52, roundness: 0.3, hat: 'postal', hatColor: '#695485', wrap: 'scarf', wrapColor: '#6B3A4A', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
      lines: lines('Faster, says Button. I am a snowman, says I.', 'We are going nowhere in particular, and we are nearly there.', 'Button wants the carousel. It goes round all by itself. I am jealous.'),
    },
    {
      speed: 0.95,
      home,
      heading: Math.PI,
      group: 'sledge',
      startAt: 1,
      routine: [
        carry({ pose: 'tow' }, ...north.slice(0, 4)),
        carry({ pose: 'tow' }, ...north.slice(4)),
        stay(3, 4, { pose: 'tow', heading: 0, look: [home.x, 0.7, home.z], gestures: gestures('nod', 'talk', 'wave') }),
        carry({ pose: 'tow' }, ...south),
        stay(3, 4, { pose: 'tow', heading: Math.PI, gestures: gestures('cheer', 'talk') }),
      ],
    },
  );
  const button = member(
    {
      id: 'button',
      name: 'Button',
      greeting: 'Button',
      look: { height: 0.78, roundness: 0.75, hat: 'pompom', hatColor: '#B3262E', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#B3262E', mittenColor: '#1F5B43' },
      lines: lines('I am the driver. Hazel is the engine.', 'Again! We have not finished the first go, but again!'),
    },
    {
      speed: 1,
      home: at(board.sledge.x, board.sledge.z),
      heading: Math.PI,
      child: true,
      group: 'sledge',
      mount: (ride) => {
        ride.x = board.sledge.x;
        ride.z = board.sledge.z;
        ride.heading = board.sledge.heading;
        ride.lift = SLEDGE_SEAT;
        ride.speed = 0;
      },
      routine: [stay(3, 4, { gestures: gestures('cheer', 'point', 'wave'), every: 2.2 })],
    },
  );
  return [hazel, button];
}

// ---------------------------------------------------------------- the fir

/** Where the helper stands, where the two hands meet, where the bauble is hung and where it is admired from. */
const HELPER = at(-1.46, 64.3);
const HANDOVER = at(-0.76, 63.53);
const HANGING = at(-2.22, 64.63);
const ADMIRING = at(-1.68, 63.25);

function decorators(board: Board): CastMember[] {
  const top: [number, number, number] = [FIR.x, 2.1, FIR.z];
  const fern = member(
    {
      id: 'fern',
      name: 'Fern',
      greeting: 'Fern',
      look: { height: 1.03, roundness: 0.94, hat: 'earmuffs', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#B3262E' },
      lines: lines('I hand them up. I have only dropped the ones that bounce.', 'Red, gold, red, gold. Do not tell Noel I put in a blue one.'),
    },
    {
      speed: 0.6,
      home: HELPER,
      heading: toward(HELPER, BAUBLE_BOX),
      group: 'fir',
      routine: [
        // A shallow dip with both mittens down: the full stoop reads as a fall on somebody this round.
        busy(2.1, 2.5, { hold: null, pose: 'push', lift: -0.1, heading: toward(HELPER, BAUBLE_BOX), look: eye(BAUBLE_BOX, 0.3) }),
        stay(0.8, 1, { hold: 'bauble', heading: toward(HELPER, HANDOVER), look: eye(HANDOVER, 1), start: () => board.raise('offer'), until: () => board.take('taken'), patience: 9, fidget: LOOKING }),
        stay(1.2, 1.6, { hold: null, heading: toward(HELPER, FIR), look: top, gestures: gestures('cheer', 'point') }),
      ],
    },
  );
  const noel = member(
    {
      id: 'noel',
      name: 'Noel Tinsel',
      greeting: 'Noel',
      look: { height: 1.62, roundness: 0.13, hat: 'beret', hatColor: '#B3262E', wrap: 'bowtie', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#5E7391' },
      lines: lines('Higher on the left. No, my left. The tree has no left.', 'Every bauble in its place. Its place changes nightly.'),
    },
    {
      speed: 0.7,
      home: HANGING,
      heading: toward(HANGING, FIR),
      startAt: 2,
      group: 'fir',
      routine: [
        stay(0.5, 0.7, { hold: null, heading: toward(HANDOVER, HELPER), look: eye(HELPER, 0.8), pose: 'offer', until: () => board.take('offer'), patience: 9, fidget: LOOKING, end: () => board.raise('taken') }),
        carry({ hold: 'bauble' }, HANGING),
        stay(1.8, 2.1, { pose: 'reach', heading: toward(HANGING, FIR), look: top, end: () => void (board.baubles = board.baubles >= BAUBLES ? 1 : board.baubles + 1) }),
        carry({ hold: null }, ADMIRING),
        stay(2.2, 2.6, { heading: toward(ADMIRING, FIR), look: top, gestures: gestures('think', 'nod') }),
        go(HANDOVER),
      ],
    },
  );
  return [fern, noel];
}

// ---------------------------------------------------------------- the snowball fight

function fighter(board: Board, who: Who, side: 0 | 1): CastMember {
  const here = FIGHTERS[side];
  const there = FIGHTERS[side ? 0 : 1];
  const facing = toward(here, there);
  const look = eye(there, 0.7);
  const hand: [number, number, number] = [here.x + Math.sin(facing) * 0.25, 0.75, here.z + Math.cos(facing) * 0.25];
  return member(who, {
    speed: 1,
    home: here,
    heading: facing,
    child: true,
    group: `fight${side}`,
    startAt: side === 0 ? 1 : 0,
    routine: [
      // Down behind the wall, patting the next one together until it is their turn.
      stay(1, 1.4, { hold: null, lift: -0.1, pose: 'push', heading: facing, until: () => board.turn === side, patience: 8, fidget: PEEKING }),
      stay(0.7, 0.9, { hold: 'snowball', lift: -0.1, heading: facing, look }),
      stay(0.34, 0.34, { heading: facing, look, pose: 'free', gesture: 'throw', end: () => {
        board.fling('snowball', 0.62, hand, [there.x, 0.55, there.z]);
        board.turn = side ? 0 : 1;
      } }),
      stay(1.5, 1.8, { hold: null, heading: facing, look, gestures: gestures('cheer') }),
    ],
  });
}

function fighters(board: Board): CastMember[] {
  return [
    fighter(board, {
      id: 'wren',
      name: 'Wren',
      greeting: 'Wren',
      look: { height: 0.94, roundness: 0.5, hat: 'pompom', hatColor: '#3F7C76', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
      lines: lines('I am winning. We do not count, so I am definitely winning.', 'Get behind the wall! Not that side. The other side.'),
    }, 0),
    fighter(board, {
      id: 'tuck',
      name: 'Tuck',
      greeting: 'Tuck',
      look: { height: 0.86, roundness: 0.85, hat: 'earmuffs', hatColor: '#6B3A4A', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#E2B04A', mittenColor: '#5E7391' },
      lines: lines('Truce! Truce! All right, truce is over.', 'My wall is taller. It is also more of a heap.'),
    }, 1),
  ];
}

// ---------------------------------------------------------------- the dancers

function dancer(board: Board, who: Who, side: 0 | 1): CastMember {
  const offset = side * Math.PI;
  const home = at(DANCE_FLOOR.x + Math.cos(offset) * 0.42, DANCE_FLOOR.z + Math.sin(offset) * 0.42);
  return member(who, {
    speed: 1,
    home,
    heading: toward(home, DANCE_FLOOR),
    group: 'dance',
    mount: (ride) => {
      // Round and round, faster for a few bars now and then.
      const turn = board.time * 0.75 + Math.sin(board.time * 0.35) * 1.4 + offset;
      ride.x = DANCE_FLOOR.x + Math.cos(turn) * 0.42;
      ride.z = DANCE_FLOOR.z + Math.sin(turn) * 0.42;
      ride.heading = toward(ride, DANCE_FLOOR);
      ride.lift = Math.abs(Math.sin(board.time * 3.4)) * 0.05;
      ride.speed = 0.7;
    },
    routine: [stay(9, 10, { pose: 'dance', look: [DANCE_FLOOR.x, 1.1, DANCE_FLOOR.z] })],
  });
}

function dancers(board: Board): CastMember[] {
  return [
    dancer(board, {
      id: 'pepper',
      name: 'Pepper Sprig',
      greeting: 'Pepper',
      look: { height: 1.61, roundness: 0.2, hat: 'tophat', hatColor: '#3F4A6B', wrap: 'bowtie', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#EFE3C8' },
      lines: lines('One two three, one two three, one two snowdrift.', 'I lead. That is, I fall over first.'),
    }, 0),
    dancer(board, {
      id: 'merry',
      name: 'Merry Sprig',
      greeting: 'Merry',
      look: { height: 1.22, roundness: 0.98, hat: 'earmuffs', hatColor: '#E2B04A', wrap: 'shawl', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#1F5B43' },
      lines: lines('We have danced to this carol before. It was also slow.', 'He counts aloud. It helps nobody.'),
    }, 1),
  ];
}

export function errands(board: Board, hut: Hut, market: readonly Stall[], houses: { bread: Doorway; parcel: Doorway }): CastMember[] {
  return [
    plum(board, houses.bread), ...cocoaGuests(board), ...chestnutGuests(board, hut, market), marjoram(board, houses.parcel), barnaby(board),
    ...sledgers(board), ...decorators(board), ...fighters(board), ...dancers(board),
  ];
}
