/**
 * The people of Merry Market: a seller busy in every hut, customers who look, buy and carry off, two friends over a
 * cocoa, walkers between the square and the market, three riders on the carousel and the family that waits for one of
 * them, Tinker Bram at his generator and Juniper at her snowball range. Each routine reads from top to bottom as
 * what a passer-by sees.
 */
import type { SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import { CAROUSEL, STALLS } from '../world/marketPlan';
import { type Board, type Item, type Pose } from './board';
import { seatAt, seatPlace } from './carouselSeats';
import type { CastMember } from './cast';
import type { Fidget, Folk, Task } from './folk';
import { at, busy, carry, CHILD, eye, gestures, go, stay, toward } from './places';
import type { Point } from './steering';

interface Who {
  id: string;
  name: string;
  greeting: string;
  look: SnowfolkLook;
  /** Left out for those the story's own lines know. */
  lines?: readonly string[];
}

const member = (who: Who, rest: Omit<CastMember, 'id' | 'name' | 'greeting' | 'look' | 'lines' | 'height'>): CastMember => ({
  id: who.id,
  name: who.name,
  greeting: who.greeting,
  look: who.look,
  height: who.look.height,
  lines: who.lines?.map((line) => [line]),
  greets: true,
  busy: true,
  mood: 'happy',
  ...rest,
});

// ---------------------------------------------------------------- the huts

/** How far in front of the middle of a hut its seller stands: close up to the counter, out from under the shadow. */
const BEHIND = 0.08;
/** Sellers stand on a step behind the counter, or only their hats would show over the goods. */
const STEP = 0.4;
/** How far in front of a seller a card must hang to clear the awning. */
const CARD_AHEAD = 2.4;

export interface Hut {
  /** Which hut, from 0. */
  k: number;
  /** The way the counter faces. */
  facing: number;
  /** A point in the hut's own frame: x along the counter, z out from the middle. */
  spot(x: number, z: number): Point;
  /** Where the first customer pays, and where a second one stands, as the world places them. */
  counter: Point;
  beside: Point;
  /** Where one stands back to look at the goods. */
  browse: Point;
  /** Half the depth of the hut. */
  half: number;
}

/** Where along each hut one stands back, clear of the crates, lamps and barrels before some of them. */
const STAND_BACK = [0.15, -0.75, -0.75, -0.75, -0.75, -0.75, -0.75, 0.6, -0.75];

export function huts(spots: WorldBuild['spots']): Hut[] {
  return STALLS.map(({ x, z, ry, d }, k) => {
    const spot = (lx: number, lz: number) => at(x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry));
    const known = (name: string, fallback: Point) => {
      const found = spots.get(`market-stall-${k + 1}-${name}`);
      return found ? at(found.position[0], found.position[2]) : fallback;
    };
    return {
      k,
      facing: ry,
      spot,
      counter: known('buyer', spot(-0.42, d / 2 + 0.72)),
      beside: known('buyer-2', spot(0.78, d / 2 + 0.86)),
      browse: spot(STAND_BACK[k]!, d / 2 + 1.35),
      half: d / 2,
    };
  });
}

interface Keeper extends Who {
  /** What they are busy with, and how they hold it. */
  tool: Item;
  pose: Pose;
  /** What goes over the counter. */
  ware: Item;
  /** Where along the counter they stand, clear of what is piled on it. */
  along: number;
  call: string;
}

const KEEPERS: readonly Keeper[] = [
  {
    id: 'tilda', name: 'Tilda Tock', greeting: 'Tilda', tool: 'gift', pose: 'wrap', ware: 'horse', along: 0.1, call: 'Toys! Wrapped with love!',
    look: { height: 1.5, roundness: 0.55, hat: 'beret', hatColor: '#2F7A9E', wrap: 'apron', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#E2B04A' },
    lines: ['I wrap them so well that nobody can get in. Some say too well.', 'The train goes round my counter. It has no plans to stop.'],
  },
  {
    id: 'ginger', name: 'Ginger Crumbly', greeting: 'Ginger', tool: 'gingerbread', pose: 'reach', ware: 'gingerbread', along: -0.05, call: 'Fresh gingerbread!',
    look: { height: 1.48, roundness: 0.9, hat: 'baker', hatColor: '#EFE3C8', wrap: 'apron', wrapColor: '#8A4A1C', wrapAccent: '#EFE3C8', mittenColor: '#B3262E' },
    lines: ['I hang them up by their heads. They have never complained.', 'One broke a leg. He is on special offer. So is the leg.'],
  },
  {
    id: 'wickett', name: 'Barnabas Wickett', greeting: 'Wickett', tool: 'wicks', pose: 'dip', ware: 'candle', along: 0.05, call: 'Candles, dipped twice!',
    look: { height: 1.62, roundness: 0.3, hat: 'tophat', hatColor: '#4A2F22', wrap: 'apron', wrapColor: '#5E7391', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
    lines: ['Dip, lift, wait. Dip, lift, wait. I have been at it since Tuesday.', 'Never dip your own nose. I speak from experience.'],
  },
  {
    id: 'laurel', name: 'Laurel Pine', greeting: 'Laurel', tool: 'wreath', pose: 'wrap', ware: 'wreath', along: 0, call: 'Wreaths for every door!',
    look: { height: 1.52, roundness: 0.5, hat: 'earmuffs', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#1F5B43' },
    lines: ['A bow on top, and it is a wreath. Without, it is a hedge in a circle.', 'No two alike. I tried. My mittens would not have it.'],
  },
  {
    id: 'simmer', name: 'Mr. Simmer', greeting: 'Simmer', tool: 'pouring', pose: 'pour', ware: 'mug', along: -0.35, call: 'Hot cocoa! Very hot!',
    look: { height: 1.56, roundness: 0.8, hat: 'pompom', hatColor: '#B3262E', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#B3262E', mittenColor: '#B3262E' },
    lines: ['I pour it from far away. For the froth, and for my face.', 'Cocoa for snowfolk: wait, sip, wait, check your chin.'],
  },
  {
    id: 'satsuma', name: 'Satsuma Sal', greeting: 'Sal', tool: 'orange', pose: 'sort', ware: 'oranges', along: 0, call: 'Oranges! Round and jolly!',
    look: { height: 1.46, roundness: 0.85, hat: 'bonnet', hatColor: '#E8842C', wrap: 'apron', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#E8842C' },
    lines: ['Big ones left, small ones right. The middle ones confuse me.', 'Never use an orange for a nose. I did. It is a lot of nose.'],
  },
  {
    id: 'agnes', name: 'Woolly Agnes', greeting: 'Agnes', tool: 'knitting', pose: 'knit', ware: 'scarf', along: 0.05, call: 'Scarves, still warm!',
    look: { height: 1.42, roundness: 0.95, hat: 'bonnet', hatColor: '#6A3E6E', wrap: 'shawl', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#6A3E6E' },
    lines: ['I knit while I sell. Once I knitted a customer to the counter.', 'Knit one, purl one, wave at the nice person.'],
  },
  {
    id: 'gus', name: 'Glassy Gus', greeting: 'Gus', tool: 'polish', pose: 'wrap', ware: 'bauble', along: 0, call: 'Baubles! Shiny ones!',
    look: { height: 1.55, roundness: 0.65, hat: 'earmuffs', hatColor: '#3C78D8', wrap: 'bowtie', wrapColor: '#3C78D8', wrapAccent: '#EFE3C8', mittenColor: '#EFE3C8' },
    lines: ['Polished until I can see myself. Then I have to stop and admire.', 'Please point, do not tap. They remember.'],
  },
  {
    id: 'humbug', name: 'Harriet Humbug', greeting: 'Harriet', tool: 'sweetbag', pose: 'wrap', ware: 'cane', along: 0, call: 'Sweets by the cone!',
    look: { height: 1.5, roundness: 0.75, hat: 'pompom', hatColor: '#E87FA8', wrap: 'apron', wrapColor: '#C8172B', wrapAccent: '#EFE3C8', mittenColor: '#E87FA8' },
    lines: ['Twelve to a cone. Eleven, if I am nervous.', 'The striped ones taste of stripes. Very popular.'],
  },
];

/** Busy with their own thing, and across the counter as soon as somebody asks. */
function seller(board: Board, hut: Hut, keeper: Keeper): CastMember {
  const { k, facing, spot, counter } = hut;
  const home = spot(keeper.along, BEHIND);
  const faceTill = toward(home, counter);
  const customer = eye(counter, 1.1);
  const bench = eye(spot(keeper.along, hut.half), 1);
  const side = spot(keeper.along + (keeper.along > 0 ? -0.55 : 0.55), BEHIND);
  const serve = (): Task =>
    stay(0.3, 0.4, {
      when: () => board.fair.waiting(k), hold: keeper.ware, pose: 'offer', heading: faceTill, look: customer, gestures: gestures('nod'),
      start: () => board.fair.offer(k, true), until: () => !board.fair.waiting(k), patience: 6, fidget: [{ gesture: 'nod' }],
      end: () => board.fair.offer(k, false),
    });
  const work = (min: number, max: number, turn = 0): Task =>
    stay(min, max, { hold: keeper.tool, pose: keeper.pose, heading: facing + turn, look: bench, gestures: gestures('nod', 'think'), every: 2.6 });
  const routine: Task[] = [
    serve(),
    work(5, 7),
    serve(),
    stay(2.6, 3.2, { hold: null, say: keeper.call, heading: facing, look: customer, gestures: gestures('wave', 'talk'), every: 1.4 }),
    serve(),
    work(4, 6, keeper.along > 0 ? -0.35 : 0.35),
    go(side),
    serve(),
    // Side on for a moment, to see to the shelf.
    stay(2, 2.8, { hold: null, heading: facing + (keeper.along > 0 ? -1.5 : 1.5), pose: 'reach', look: eye(spot(keeper.along * 2, -0.8), 1.4) }),
    go(home),
    serve(),
    work(5, 7),
    // Holding up the work for whoever passes.
    stay(2, 2.6, { hold: keeper.tool, pose: 'offer', heading: facing, look: customer, gestures: gestures('nod', 'talk'), every: 1.5 }),
  ];
  return member(keeper, {
    speed: 0.6,
    home,
    heading: facing,
    card: at(Math.sin(facing) * CARD_AHEAD, Math.cos(facing) * CARD_AHEAD),
    // Across the counter.
    reach: 2.5,
    // Each begins somewhere else in the same day, so that the market does not move as one.
    startAt: [1, 5, 1, 3, 1, 11, 5, 11, 1][k]!,
    routine: routine.map((task) => ('do' in task ? { ...task, lift: STEP } : task)),
  });
}

// ---------------------------------------------------------------- the customers

/** While there is nothing to do but wait at a counter. */
const BROWSING: readonly Fidget[] = [{ turn: 0.5, gesture: 'point' }, { pose: 'clap' }, { turn: -0.55, gesture: 'think' }, { gesture: 'talk' }, { hop: true }];

/** Looks, goes up, asks, takes it and steps back. `me` is this customer's number at the counters. */
function buying(board: Board, me: number, hut: Hut, ware: Item, place: Point, back: Point): Task[] {
  const { k, spot } = hut;
  const up = toward(place, spot(0, 0));
  const keeper = eye(spot(0, BEHIND), 1.35);
  return [
    stay(2.6, 3.4, { heading: toward(back, spot(0, 0)), look: eye(spot(0, 0.4), 1.25), gestures: gestures('think', 'point'), every: 1.3 }),
    carry({ hold: null }, place),
    stay(0.7, 1, {
      heading: up, look: keeper, gestures: gestures('point'), start: () => void board.fair.order(k, me),
      until: () => board.fair.order(k, me), patience: 18, fidget: BROWSING,
    }),
    stay(1.3, 1.6, { when: () => board.fair.served(k, me), start: () => board.fair.done(k, me), hold: ware, heading: up, look: keeper, gestures: gestures('nod') }),
    carry({ start: () => board.fair.done(k, me) }, back),
  ];
}

/** One stop on a round: buy at a hut, then take it somewhere and be pleased with it. */
interface Call {
  hut: number;
  /** From the step back before the counter to the place where the thing is admired. */
  to: readonly Point[];
  /** What they look at there. */
  view: Vec3;
  /** From there to the step back before the next hut. */
  on: readonly Point[];
}

/** Round between two huts, each thing carried off, shown to the world and put away. */
function shopper(board: Board, halls: readonly Hut[], who: Who, me: number, speed: number, calls: readonly [Call, Call], startAt: number): CastMember {
  const routine = calls.flatMap(({ hut, to, view, on }): Task[] => {
    const here = halls[hut]!;
    const place = to[to.length - 1]!;
    const facing = toward(place, at(view[0], view[2]));
    return [
      ...buying(board, me, here, KEEPERS[hut]!.ware, here.counter, here.browse),
      go(...to),
      stay(6, 8, { heading: facing, look: view, gestures: gestures('cheer', 'nod', 'point'), every: 1.7 }),
      // Turned about, to show the market what they have got.
      stay(4, 6, { heading: facing + 2.4, look: eye(at(place.x - 8, place.z), 1.2), gestures: gestures('talk', 'wave'), every: 1.6 }),
      stay(1.2, 1.6, { hold: null, heading: facing, look: view, gestures: gestures('nod') }),
      go(...on),
    ];
  });
  const first = halls[calls[0].hut]!;
  return member(who, { speed, home: first.browse, heading: toward(first.browse, first.spot(0, 0)), startAt, routine });
}

function shoppers(board: Board, halls: readonly Hut[]): CastMember[] {
  const b = (k: number) => halls[k]!.browse;
  return [
    shopper(board, halls, {
      id: 'oswin', name: 'Oswin Flake', greeting: 'Oswin',
      look: { height: 1.45, roundness: 0.7, hat: 'pompom', hatColor: '#2F7A4A', wrap: 'scarf', wrapColor: '#486388', wrapAccent: '#EFE3C8', mittenColor: '#B3262E' },
      lines: ['A horse for my niece. A candle for me. We are both very pleased.', 'I only came to look. The horse looked back.'],
    }, 0, 0.9, [
      { hut: 0, to: [at(53.4, -2.6), at(55.6, -1.0)], view: [56.4, 1.3, -3], on: [at(59.8, -1.4), at(63.0, -2.4), at(63.2, -5.0), b(2)] },
      { hut: 2, to: [at(62.6, -5.1), at(63.6, -2.0)], view: [75.4, 4, 0.2], on: [at(58.5, -0.8), at(53.8, -1.6), b(0)] },
    ], 0),
    shopper(board, halls, {
      id: 'merribel', name: 'Merribel Dunn', greeting: 'Merribel',
      look: { height: 1.3, roundness: 0.85, hat: 'beret', hatColor: '#C8303A', wrap: 'shawl', wrapColor: '#EFE3C8', wrapAccent: '#2F7A4A', mittenColor: '#2F7A4A' },
      lines: ['Gingerbread for the visitors. If any visitors survive the walk home.', 'A wreath as big as me. Bigger, if I am being honest.'],
    }, 1, 0.85, [
      { hut: 1, to: [at(60.0, -3.9), at(65.0, -5.4)], view: [75.4, 4, 0.2], on: [at(67.6, -6.0), b(3)] },
      { hut: 3, to: [at(69.4, -7.2), at(66.0, -5.6)], view: [64.7, 2, -9.4], on: [at(63.0, -5.0), at(60.2, -4.0), b(1)] },
    ], 5),
    shopper(board, halls, {
      id: 'cosmo', name: 'Cosmo Quill', greeting: 'Cosmo',
      look: { height: 1.58, roundness: 0.4, hat: 'earmuffs', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#6B3A4A', wrapAccent: '#D9C7A3', mittenColor: '#486388' },
      lines: ['Oranges first. Then a scarf, so the oranges are not cold.', 'I am writing a poem about the market. So far it says “market”.'],
    }, 2, 1.05, [
      { hut: 5, to: [at(57.0, 3.7), at(57.5, 1.4), at(59.6, 1.4)], view: [60.7, 1, 3.4], on: [at(62.8, 1.6), at(62.7, 5.0), b(6)] },
      { hut: 6, to: [at(64.8, 5.4), at(64.6, 2.0)], view: [75.4, 4, 0.2], on: [at(62.6, 1.2), at(57.5, 1.3), at(57.0, 3.8), b(5)] },
    ], 2),
    shopper(board, halls, {
      id: 'winnie', name: 'Winnie Holloway', greeting: 'Winnie',
      look: { height: 1.18, roundness: 0.75, hat: 'pompom', hatColor: '#E87FA8', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
      lines: ['One bauble, one cane. The cane is for hanging the bauble. Or eating.', 'I have waved at the white horse nine times. It is shy.'],
    }, 3, 0.95, [
      { hut: 7, to: [at(73.4, 8.2), at(71.6, 6.6)], view: [75.4, 3, 0.2], on: [at(74.5, 8.0), at(78.0, 8.3), b(8)] },
      { hut: 8, to: [at(80.4, 8.0), at(77.0, 7.6)], view: [75.4, 3, 0.2], on: [at(75.6, 8.2), b(7)] },
    ], 0),
  ];
}

// ---------------------------------------------------------------- two friends and their cocoa

/** Where the two of them stand to drink, beside the way in. */
const MEET = [at(56.0, 1.7), at(57.15, 2.15)] as const;
const COCOA = 4;
const SIPPING = 14;

function friend(board: Board, halls: readonly Hut[], who: Who, side: 0 | 1): CastMember {
  const stall = halls[COCOA]!;
  const me = 4 + side;
  const order = side ? stall.spot(0.38, stall.half + 0.75) : stall.counter;
  const back = side ? stall.spot(0.45, stall.half + 1.6) : stall.browse;
  const here = MEET[side];
  const there = MEET[side ? 0 : 1];
  const facing = toward(here, there);
  const other = eye(there, 1.05);
  const mine = `cocoa-${side}`;
  const theirs = `cocoa-${side ? 0 : 1}`;
  // Round the great bauble that lies before the hut.
  const path = side ? [at(52.4, 2.3), at(54.2, 1.2), here] : [at(52.4, 2.3), at(54.0, 1.6), here];
  const home = [...path].reverse().slice(1);
  return member(who, {
    speed: 0.8,
    home: back,
    heading: toward(back, stall.spot(0, 0)),
    // One beat for both: who is first at the meeting place waits for the other.
    startAt: 0,
    group: 'cocoa',
    routine: [
      ...buying(board, me, stall, 'mug', order, back),
      go(...path),
      stay(0.5, 0.7, {
        heading: facing, look: other, start: () => board.raise(mine),
        until: () => board.has(theirs), patience: 40, fidget: [{ gesture: 'nod' }, { turn: 0.5 }, { turn: -0.4 }],
      }),
      // One talks while the other nods, and they swap.
      stay(SIPPING, SIPPING, {
        heading: facing, look: other, every: 1.9,
        gestures: side ? gestures('nod', 'talk', 'nod', 'cheer') : gestures('talk', 'nod', 'talk', 'nod'),
      }),
      stay(4, 4, { heading: toward(here, CAROUSEL), look: [CAROUSEL.x, 4, CAROUSEL.z], gestures: gestures('point', 'cheer'), every: 2 }),
      stay(0.3, 0.3, { heading: facing, look: other, start: () => void board.take(mine) }),
      // The mugs go back where they came from.
      go(...home, order),
      stay(1.4, 1.6, { heading: toward(order, stall.spot(0, 0)), pose: 'offer', look: eye(stall.spot(0, BEHIND), 1.3), gestures: gestures('nod') }),
      stay(0.3, 0.3, { hold: null }),
      stay(5, 7, { heading: toward(order, here), look: [CAROUSEL.x, 3, CAROUSEL.z], gestures: gestures('talk', 'think', 'nod'), every: 1.8 }),
      go(back),
    ],
  });
}

// ---------------------------------------------------------------- between the square and the market

/** Looks at the tree, strolls through the arch, buys something and brings it back to show the tree. */
function walker(board: Board, halls: readonly Hut[], who: Who, me: number, k: number, lane: number, between: readonly Point[], shopping: boolean): CastMember {
  const hut = halls[k]!;
  const tree = at(0, 0);
  const square = at(13.4, lane * 2);
  const back = hut.spot(0.1, hut.half + 1.75);
  // On the right of the way, going either way.
  const out = [at(22, lane + 0.3), at(33, lane * 0.6 + 0.3), at(41, lane * 0.6 + 0.3), at(50, lane * 0.5 + 1.1), ...between, back];
  const home = [...[...between].reverse(), at(50, lane * 0.5 - 0.2), at(41, lane * 0.6 - 0.9), at(33, lane * 0.6 - 0.9), at(22, lane - 0.4), square];
  return member(who, {
    speed: 1.05,
    // The other of the two starts over in the market, at the counter.
    home: shopping ? back : square,
    heading: shopping ? toward(back, hut.spot(0, 0)) : toward(square, tree),
    startAt: shopping ? 3 : 0,
    roams: true,
    routine: [
      stay(6, 8, { heading: toward(square, tree), look: [0, 18, 0], gestures: gestures('point', 'think', 'nod'), every: 2 }),
      stay(1, 1.2, { hold: null, heading: toward(square, tree), look: [0, 6, 0], gestures: gestures('nod') }),
      go(...out),
      ...buying(board, me, hut, KEEPERS[k]!.ware, hut.beside, back),
      go(...home),
    ],
  });
}

// ---------------------------------------------------------------- the carousel

/** The riders sit a little behind the pole. */
const BACK = 0.24;
/** A rider and the one waiting wave to each other from this close. */
const HAILING = 5.5;

interface Rider extends Who {
  seat: number;
  child?: boolean;
  /** How far back from the middle of the seat. */
  back: number;
  /** How far down from the saddle their base sits. */
  sink: number;
}

function rider(board: Board, who: Rider, startAt: number): CastMember {
  const place = seatPlace();
  /** Out past the lamps, to whoever is standing there. */
  const outward: [number, number, number] = [0, 1.6, 0];
  seatAt(who.seat, 0, who.back, place);
  return member(who, {
    speed: 1,
    home: at(place.x, place.z),
    heading: place.heading,
    perch: place.y - who.sink,
    child: who.child,
    startAt,
    seat: (brain: Folk) => {
      seatAt(who.seat, board.clock, who.back, place);
      brain.position.x = place.x;
      brain.position.z = place.z;
      brain.heading = place.heading;
      brain.lift = place.y - who.sink;
      outward[0] = place.x + Math.sin(place.angle) * 4 + Math.sin(place.heading) * 2;
      outward[2] = place.z + Math.cos(place.angle) * 4 + Math.cos(place.heading) * 2;
    },
    routine: [
      stay(3.5, 5, { pose: 'hail', look: outward, gestures: gestures('nod', 'talk'), every: 1.6 }),
      stay(2.5, 4, { pose: 'grip', look: outward, gestures: gestures('nod', 'cheer'), every: 1.8 }),
    ],
  });
}

const RIDERS: readonly Rider[] = [
  {
    id: 'lottie', name: 'Lottie Tumble', greeting: 'Lottie', seat: 2, child: true, back: BACK, sink: 0.1,
    look: { height: 0.9, roundness: 0.7, hat: 'pompom', hatColor: '#C8303A', wrap: 'scarf', wrapColor: '#EFE3C8', wrapAccent: '#C8303A', mittenColor: '#C8303A' },
  },
  {
    id: 'jasper', name: 'Jasper Jingle', greeting: 'Jasper', seat: 6, child: true, back: BACK, sink: 0.1,
    look: { height: 0.96, roundness: 0.45, hat: 'earmuffs', hatColor: '#2F7A4A', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#2F7A4A', mittenColor: '#486388' },
  },
  {
    id: 'mossy', name: 'Gran Mossy', greeting: 'Mossy', seat: 8, back: 0, sink: 0.12,
    look: { height: 1.2, roundness: 1, hat: 'bonnet', hatColor: '#3F7C76', wrap: 'shawl', wrapColor: '#6B3A4A', wrapAccent: '#E2B04A', mittenColor: '#E2B04A' },
  },
];

/** Mum, Dad and the littlest, watching Lottie go round and waving each time. */
function family(board: Board): CastMember[] {
  const centre = at(CAROUSEL.x, CAROUSEL.z);
  const lottie = seatPlace();
  /** Follows Lottie. */
  const watch: [number, number, number] = [CAROUSEL.x, 2, CAROUSEL.z];
  const lap = (spot: Point) => {
    let near = false;
    return (brain: Folk) => {
      seatAt(RIDERS[0]!.seat, board.clock, BACK, lottie);
      watch[0] = lottie.x;
      watch[1] = lottie.y + 0.6;
      watch[2] = lottie.z;
      const close = Math.hypot(lottie.x - spot.x, lottie.z - spot.z) < HAILING;
      if (close && !near) brain.play('wave');
      near = close;
    };
  };
  const waiting = (who: Who, spot: Point, routine: Task[], child = false): CastMember =>
    member(who, { speed: 0.7, home: spot, heading: toward(spot, centre), group: 'waiting', child, watch: lap(spot), routine });
  const look = watch as Vec3;
  // A few steps round from the entry, so nobody stands between Pip and the ride.
  const mum = at(70.53, 6.67), dad = at(71.44, 7.49), little = at(71.3, 4.85);
  return [
    waiting({
      id: 'mrs-tumble', name: 'Mrs. Tumble', greeting: 'Tumble',
      look: { height: 1.46, roundness: 0.75, hat: 'bonnet', hatColor: '#486388', wrap: 'shawl', wrapColor: '#C8303A', wrapAccent: '#EFE3C8', mittenColor: '#C8303A' },
      lines: ['One more turn, she said. That was seven turns ago.', 'I wave every time round. My mitten is getting thin.'],
    }, mum, [
      stay(8, 11, { heading: toward(mum, centre), look, gestures: gestures('nod', 'talk'), every: 2.6 }),
      stay(3, 4, { heading: toward(mum, dad), look: eye(dad, 1.2), gestures: gestures('talk', 'nod'), every: 1.5 }),
    ]),
    waiting({
      id: 'mr-tumble', name: 'Mr. Tumble', greeting: 'Tumble',
      look: { height: 1.66, roundness: 0.45, hat: 'tophat', hatColor: '#1F3A5B', wrap: 'scarf', wrapColor: '#2F7A4A', wrapAccent: '#EFE3C8', mittenColor: '#2F7A4A' },
      lines: ['I get dizzy just watching. I have stopped watching. Is she there?', 'We are waiting. We are extremely good at it by now.'],
    }, dad, [
      stay(6, 9, { heading: toward(dad, centre), look, gestures: gestures('think', 'nod'), every: 2.8 }),
      stay(3, 5, { heading: toward(dad, centre), look: [CAROUSEL.x, 5, CAROUSEL.z], gestures: gestures('point', 'talk'), every: 1.6 }),
    ]),
    waiting({
      id: 'sprout', name: 'Sprout Tumble', greeting: 'Sprout',
      look: { height: 0.76, roundness: 0.85, hat: 'pompom', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#486388', wrapAccent: '#EFE3C8', mittenColor: '#C8303A' },
      lines: ['My turn next! It has been my turn next for ages.', 'I want the horse with the horse on it.'],
    }, little, [
      stay(5, 7, { heading: toward(little, centre), look, fidget: CHILD }),
      stay(3, 4, { heading: toward(little, mum), look: eye(mum, 1.2), gestures: gestures('talk', 'point'), every: 1.2 }),
    ], true),
  ];
}

// ---------------------------------------------------------------- the two of the story

/** Tinkers at his generator, frets at the dark stalls, and never goes far. */
function bram(spots: WorldBuild['spots']): CastMember {
  const known = spots.get('npc.bram');
  const home = known ? at(known.position[0], known.position[2]) : at(83.3, -12.4);
  const facing = known?.facing ?? -2.2;
  // Where the generator stands.
  const machine = at(84.8, -13.4);
  const side = at(84.0, -11.95);
  return member({
    id: 'bram', name: 'Tinker Bram', greeting: 'Bram',
    look: { height: 1.5, roundness: 0.8, hat: 'earmuffs', hatColor: '#C78A4A', wrap: 'apron', wrapColor: '#5A3A26', wrapAccent: '#C9D2DE', mittenColor: '#8A5A34', prop: 'wrench' },
  }, {
    speed: 0.6,
    home,
    heading: facing,
    mood: 'curious',
    routine: [
      busy(5, 7, { heading: toward(home, machine), look: eye(machine, 0.6), gestures: gestures('work') }),
      stay(2.5, 3.5, { heading: facing, look: [66, 2, -2], gestures: gestures('think') }),
      go(side),
      busy(4, 6, { heading: toward(side, machine), look: eye(machine, 0.9), gestures: gestures('work', 'think') }),
      go(home),
      stay(3.5, 4.5, { heading: facing, look: [72, 6, 0], gestures: gestures('point', 'talk', 'nod'), every: 1.4 }),
    ],
  });
}

/** Waves for a challenger, then shows how it is done. */
function juniper(board: Board, spots: WorldBuild['spots']): CastMember {
  const known = spots.get('npc.juniper');
  const home = known ? at(known.position[0], known.position[2]) : at(84.2, 9.4);
  const facing = known?.facing ?? -2;
  const line = at(84.4, 11.1);
  const target = at(93.4, 12.4);
  const aim = toward(line, target);
  const hand: [number, number, number] = [line.x + Math.cos(aim) * 0.25, 1, line.z - Math.sin(aim) * 0.25];
  const throwing = (): Task[] => [
    stay(0.8, 1, { hold: null, heading: aim, gestures: gestures('pickup') }),
    stay(0.9, 1.2, { hold: 'snowball', heading: aim, look: eye(target, 1) }),
    stay(0.34, 0.34, { heading: aim, look: eye(target, 1), pose: 'free', gesture: 'throw', end: () => board.fling('snowball', 0.85, hand, [target.x, 1, target.z]) }),
    stay(1, 1.3, { hold: null, heading: aim, look: eye(target, 1) }),
  ];
  return member({
    id: 'juniper', name: 'Juniper', greeting: 'Juniper',
    look: { height: 1.2, roundness: 0.3, hat: 'pompom', hatColor: '#1F9E8A', wrap: 'scarf', wrapColor: '#F0732C', wrapAccent: '#1F9E8A', mittenColor: '#F0732C' },
  }, {
    speed: 1,
    home,
    heading: facing,
    child: true,
    routine: [
      stay(4, 5, { heading: facing, look: [70, 1.4, 2], gestures: gestures('wave', 'talk'), every: 1.6 }),
      go(line),
      ...throwing(),
      ...throwing(),
      stay(2, 2.4, { heading: aim, look: eye(target, 1), gestures: gestures('cheer') }),
      go(home),
      stay(3, 4, { heading: facing, look: [70, 1.4, 2], gestures: gestures('point', 'nod'), every: 1.5 }),
    ],
  });
}

export function merry(spots: WorldBuild['spots'], board: Board): CastMember[] {
  const halls = huts(spots);
  return [
    ...halls.map((hut) => seller(board, hut, KEEPERS[hut.k]!)),
    ...shoppers(board, halls),
    friend(board, halls, {
      id: 'birdie', name: 'Birdie Snow', greeting: 'Birdie',
      look: { height: 1.24, roundness: 0.8, hat: 'pompom', hatColor: '#8A2F5E', wrap: 'scarf', wrapColor: '#E8842C', wrapAccent: '#E87FA8', mittenColor: '#6A3E6E' },
      lines: ['We meet for one cocoa. This is the one. It is our fourth one.', 'Blow on it. No, not so hard, you will lose your mouth.'],
    }, 0),
    friend(board, halls, {
      id: 'tansy', name: 'Tansy Muffle', greeting: 'Tansy',
      look: { height: 1.42, roundness: 0.65, hat: 'pompom', hatColor: '#2F7A4A', wrap: 'scarf', wrapColor: '#2F7A4A', wrapAccent: '#8FD0A0', mittenColor: '#C8303A' },
      lines: ['I tell Birdie everything. Birdie tells me about cocoa.', 'Warm mug, cold mittens. Perfectly balanced.'],
    }, 1),
    walker(board, halls, {
      id: 'rufus', name: 'Rufus Bell', greeting: 'Rufus',
      look: { height: 1.5, roundness: 0.6, hat: 'pompom', hatColor: '#E8742C', wrap: 'scarf', wrapColor: '#C8303A', wrapAccent: '#EFE3C8', mittenColor: '#C8303A' },
      lines: ['I walk to the market for gingerbread and back to tell the tree.', 'The arch is exactly one snowman wide. I checked, sideways.'],
    }, 6, 1, 0.8, [at(55.4, 0.6), at(58.4, -3.6)], false),
    walker(board, halls, {
      id: 'clara', name: 'Clara Thaw', greeting: 'Clara',
      look: { height: 1.36, roundness: 0.7, hat: 'bonnet', hatColor: '#2F6A8A', wrap: 'shawl', wrapColor: '#E2B04A', wrapAccent: '#2F6A8A', mittenColor: '#2F6A8A' },
      lines: ['Tree, market, tree, market. My base has never been so smooth.', 'These oranges are for the tree. It has everything else.'],
    }, 7, 5, -0.8, [at(56.8, 1.4), at(57.0, 3.9)], true),
    ...RIDERS.map((who, i) => rider(board, who, i === 1 ? 1 : 0)),
    ...family(board),
    bram(spots),
    juniper(board, spots),
  ];
}
