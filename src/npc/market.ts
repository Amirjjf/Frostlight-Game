/**
 * The Christmas market on Star Square: somebody behind every counter, and shoppers who come, look, point, buy
 * something, carry it off or give it away, and go on to another stall. A seller never leaves the stall. A shopper
 * stays at a counter until enough other stalls have somebody in front, so the market always looks busy.
 */
import type { SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import { MARKET, type StallGoods } from '../world/layout';
import { type Board, type Item } from './board';
import type { CastMember } from './cast';
import type { Fidget, Task } from './folk';
import { at, carry, CHILD, eye, gestures, go, stay, toward, WARMING } from './places';
import type { Point } from './steering';

/** What each kind of stall hands over the counter. */
const WARE: Record<StallGoods, Item> = {
  baubles: 'bauble', bakery: 'pretzel', toys: 'horse', sweets: 'cane', knits: 'scarf', candles: 'candle',
};

/** How far behind the middle of the stall the seller's spot is, as the world places it. */
const SELLER_BACK = 0.22;

/** Places in front of a counter, to the side and out from the middle of the stall: two to browse, one further off. */
const FIRST = [-0.35, 1.85] as const;
export const SECOND = [0.75, 2.0] as const;
export const THIRD = [-1.2, 2.2] as const;
/** Where the child stands, close by whoever stands at the first. */
const BESIDE = [0.45, 1.95] as const;
/** Up against the counter. */
const COUNTER_Z = 1.38;

export interface Stall {
  /** Which of the six, from 0. */
  k: number;
  ware: Item;
  /** Where the seller stands, and the way they face. */
  home: Point;
  facing: number;
  /** A point in the stall's own frame: x along the counter, z out in front of the middle. */
  spot(x: number, z: number): Point;
}

export function stalls(spots: WorldBuild['spots']): Stall[] {
  return MARKET.map(({ x, z, ry, goods }, k) => {
    const known = spots.get(`square-stall-${k + 1}-seller`);
    const home = known
      ? at(known.position[0], known.position[2])
      : at(x - Math.sin(ry) * SELLER_BACK, z - Math.cos(ry) * SELLER_BACK);
    const facing = known?.facing ?? ry;
    const sin = Math.sin(facing);
    const cos = Math.cos(facing);
    return {
      k,
      ware: WARE[goods],
      home,
      facing,
      spot: (lx, lz) => at(home.x + lx * cos + (lz + SELLER_BACK) * sin, home.z - lx * sin + (lz + SELLER_BACK) * cos),
    };
  });
}

// ---------------------------------------------------------------- the sellers

interface Keeper {
  id: string;
  name: string;
  greeting: string;
  look: SnowfolkLook;
  calls: readonly [string, string];
  lines: readonly string[];
}

const KEEPERS: readonly Keeper[] = [
  {
    id: 'mirabel', name: 'Mirabel Glim', greeting: 'Mirabel',
    look: { height: 1.54, roundness: 0.45, hat: 'beret', hatColor: '#6B3A4A', wrap: 'shawl', wrapColor: '#3F7C76', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
    calls: ['Baubles! Round ones!', 'Shiny and unbroken!'],
    lines: ['Every bauble is round. I checked them all, twice.', 'Careful with the red one. It thinks it is the best.', 'Look in it. That is you, only much wider.'],
  },
  {
    id: 'hattie', name: 'Hattie Kneadwell', greeting: 'Hattie',
    look: { height: 1.5, roundness: 0.95, hat: 'baker', hatColor: '#EFE3C8', wrap: 'apron', wrapColor: '#3F7C76', wrapAccent: '#E2B04A', mittenColor: '#B9695E' },
    calls: ['Warm pretzels!', 'Cakes with holes!'],
    lines: ['Warm pretzels. I keep them warm. I keep myself well back.', 'Three holes in every pretzel. No extra charge.'],
  },
  {
    id: 'whittle', name: 'Mr. Whittle', greeting: 'Whittle',
    look: { height: 1.58, roundness: 0.35, hat: 'earmuffs', hatColor: '#B3262E', wrap: 'apron', wrapColor: '#4A2F22', wrapAccent: '#D9C7A3', mittenColor: '#5E7391' },
    calls: ['Wooden horses!', 'Very quiet toys!'],
    lines: ['Every horse is tested. By me. After closing.', 'This one rocks. That one also rocks. That one is a block.', 'No batteries. The child provides the noises.'],
  },
  {
    id: 'clementine', name: 'Clementine Drop', greeting: 'Clementine',
    look: { height: 1.5, roundness: 0.75, hat: 'bonnet', hatColor: '#B3262E', wrap: 'scarf', wrapColor: '#EFE3C8', wrapAccent: '#B3262E', mittenColor: '#B3262E' },
    calls: ['Candy canes!', 'Sweets! Nearly all!'],
    lines: ['One for you, one for the jar, one for quality.', 'Candy canes: hooked at one end, gone at the other.'],
  },
  {
    id: 'purl', name: 'Nan Purl', greeting: 'Nan',
    look: { height: 1.48, roundness: 0.85, hat: 'pompom', hatColor: '#E2B04A', wrap: 'shawl', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#6B3A4A' },
    calls: ['Scarves! Warm ones!', 'Mittens, in pairs!'],
    lines: ['I knit for snowfolk. No feet. Saves so much wool.', 'That scarf took a week. The second half took longer.', 'Is it too warm? Good. Wear it in small amounts.'],
  },
  {
    id: 'tallow', name: 'Ambrose Tallow', greeting: 'Ambrose',
    look: { height: 1.6, roundness: 0.55, hat: 'tophat', hatColor: '#6B3A4A', wrap: 'bowtie', wrapColor: '#E2B04A', wrapAccent: '#1F5B43', mittenColor: '#4A2F22' },
    calls: ['Candles! Hand dipped!', 'Light the long night!'],
    lines: ['We stand behind the tree. The candles do not mind.', 'A candle in the window. Not too close, if you are me.'],
  },
];

const BACK = -SELLER_BACK;
/** How far before the seller a card must hang to be in front of the awning. */
const CARD_AHEAD = 2.2;

/** Serves whoever is at the counter, and between customers calls out, sets things straight and shows them off. */
function seller(board: Board, stall: Stall, keeper: Keeper): CastMember {
  const { k, ware, home, facing, spot } = stall;
  const frontSide = Math.sign(-Math.sin(facing));
  const till = spot(frontSide * 0.48, 1.6);
  const faceTill = toward(home, till);
  const customer = eye(till, 1.1);
  const left = spot(-0.45, BACK);
  const right = spot(0.45, BACK);
  /** Holds it out across the counter until it is taken. */
  const serve = (): Task =>
    stay(0.3, 0.4, {
      when: () => board.till[k] !== 0,
      hold: ware,
      pose: 'offer',
      heading: faceTill,
      look: customer,
      gestures: gestures('nod'),
      start: () => void (board.offered[k] = true),
      until: () => board.till[k] === 0,
      patience: 6,
      end: () => void (board.offered[k] = false),
    });
  const call = (say: string): Task =>
    stay(3, 3.6, { hold: null, say, heading: facing, look: customer, gestures: gestures('wave', 'talk'), every: 1.4 });
  return {
    id: keeper.id,
    name: keeper.name,
    greeting: keeper.greeting,
    look: keeper.look,
    lines: keeper.lines.map((line) => [line]),
    height: keeper.look.height,
    speed: 0.6,
    home,
    heading: facing,
    busy: true,
    mood: 'happy',
    card: at(Math.sin(facing) * CARD_AHEAD, Math.cos(facing) * CARD_AHEAD),
    // Each starts somewhere else in the same day, so that the market does not move as one.
    startAt: [7, 1, 9, 4, 3, 8][k]!,
    routine: onTheStep([
      serve(),
      call(keeper.calls[0]),
      serve(),
      go(left),
      // Side on, so that the face still shows while the shelf is seen to.
      stay(2.6, 3.4, { hold: null, heading: facing - 1.7, pose: 'reach', look: eye(spot(-1.2, -0.3), 1.35) }),
      go(home),
      serve(),
      // Showing one off.
      stay(2.4, 3, { hold: ware, heading: faceTill + frontSide * 0.24, look: customer, gestures: gestures('talk', 'nod'), every: 1.5 }),
      serve(),
      call(keeper.calls[1]),
      go(right),
      stay(2.6, 3.4, { hold: null, heading: facing, pose: 'push', look: eye(spot(0.55, 0.66), 1) }),
      go(home),
    ]),
  };
}

/** Sellers stand on a step behind the counter, or only their hats would show over the goods. */
const STEP = 0.26;
const onTheStep = (routine: readonly Task[]): Task[] => routine.map((task) => ('do' in task ? { ...task, lift: STEP } : task));

// ---------------------------------------------------------------- the shoppers

/** While there is nothing to do but wait at a counter. */
const BROWSING: readonly Fidget[] = [
  { turn: 0.5, gesture: 'point' },
  { pose: 'clap' },
  { turn: -0.55, gesture: 'think' },
  { gesture: 'talk' },
  { hop: true },
];

/** One call at one stall. */
interface Visit {
  stall: Stall;
  /** How far along the counter from the middle they stand. */
  x: number;
  /** Where they stand to look, and where they go up to pay. */
  place: Point;
  counter: Point;
  /** Well back from that place: the way in and out, clear of whoever else is at the counter. */
  out: Point;
}

/** How far out from the middle of a stall those pass who are only walking by. */
const PASSING_Z = 3.3;

const visit = (stall: Stall, [x, z]: readonly [number, number]): Visit => ({
  stall,
  x,
  place: stall.spot(x, z),
  counter: stall.spot(Math.sign(x) * 0.48, COUNTER_Z),
  out: stall.spot(x, PASSING_Z),
});

/** Looks, asks, takes it, and admires it from where they stood. `me` is this shopper's number on the board. */
function buying(board: Board, me: number, { stall, place, counter }: Visit): Task[] {
  const { k, ware, home } = stall;
  const face = toward(place, stall.spot(0, 0));
  const shelves: Vec3 = eye(stall.spot(0, 0.4), 1.25);
  const keeper = eye(home, 1.3);
  const up = toward(counter, home);
  return [
    stay(2.6, 3.4, { start: () => void (board.at[me] = k), heading: face, look: shelves, gestures: gestures('think', 'point'), every: 1.3 }),
    carry({ hold: null }, counter),
    stay(0.7, 1, {
      heading: up, look: keeper, gestures: gestures('point'), until: () => board.order(k, me), patience: 16, fidget: BROWSING,
      start: () => {
        board.at[me] = k;
        board.order(k, me);
      },
    }),
    stay(1.3, 1.6, {
      when: () => board.served(k, me),
      start: () => {
        board.done(k, me);
        board.bought[me] = 1;
      },
      hold: ware,
      heading: up,
      look: keeper,
      gestures: gestures('nod'),
    }),
    carry({ start: () => board.done(k, me) }, place),
  ];
}

/** Stays on, chatting at the goods, until the others have enough stalls covered; then on to the next. */
function leaving(board: Board, me: number, from: Visit, to: Visit): Task[] {
  const face = toward(from.place, from.stall.spot(0, 0));
  // A step along the counter, towards its other end.
  const along = from.stall.spot(from.x > 0 ? from.x - 0.65 : from.x + 0.65, 2.45);
  const there = toward(along, from.stall.spot(0, 0));
  return [
    stay(4, 5, { start: () => void (board.at[me] = from.stall.k), heading: face + 0.35, look: eye(from.stall.home, 1.3), gestures: gestures('nod', 'talk'), every: 1.6 }),
    // Turned round, to show the whole square what they have got.
    stay(5, 6, { start: () => void (board.at[me] = from.stall.k), heading: face + 2.5, look: eye(from.stall.spot(from.x * 3, 5), 1), gestures: gestures('cheer', 'wave', 'talk'), every: 1.6 }),
    // One more thing catches the eye.
    go(along),
    stay(5, 6, { heading: there - 0.4, look: eye(from.stall.spot(-0.6, 0.66), 1.2), gestures: gestures('point', 'think', 'nod'), every: 1.5 }),
    stay(3, 4, { heading: there + 1.5, look: eye(from.stall.home, 1.3), gestures: gestures('talk', 'nod'), every: 1.4 }),
    go(from.place),
    stay(0.6, 1, { heading: face, look: eye(from.stall.spot(0, 0.4), 1.2), until: () => board.mayLeave(me), patience: 43, fidget: BROWSING }),
    carry({ start: () => void (board.at[me] = -1) }, from.out, to.out, to.place),
  ];
}

interface Who {
  id: string;
  name: string;
  greeting: string;
  look: SnowfolkLook;
  lines: readonly string[];
}

const member = (who: Who, speed: number, home: Point, heading: number, routine: readonly Task[], startAt = 0): CastMember => ({
  id: who.id,
  name: who.name,
  greeting: who.greeting,
  look: who.look,
  lines: who.lines.map((line) => [line]),
  height: who.look.height,
  speed,
  home,
  heading,
  greets: true,
  busy: true,
  mood: 'happy',
  routine,
  startAt,
});

/** Round and round between their stalls, beginning at the first. */
function shopper(board: Board, who: Who, me: number, speed: number, visits: readonly Visit[], startAt = 0): CastMember {
  const routine = visits.flatMap((each, i) => [...buying(board, me, each), ...leaving(board, me, each, visits[(i + 1) % visits.length]!)]);
  const first = visits[0]!;
  const home = startAt === 2 ? first.counter : first.place;
  return member(who, speed, home, toward(home, first.stall.spot(0, 0)), routine, startAt);
}

/** A parent who buys, and the child who is given what was bought. */
function family(board: Board, me: number, parent: Who, child: Who, visits: readonly Visit[]): CastMember[] {
  const beside = visits.map(({ stall, x }) => stall.spot(x > 0 ? x - 1.15 : BESIDE[0], BESIDE[1]));
  const grownUp = visits.flatMap((each, i) => {
    const little = beside[i]!;
    const turned = toward(each.place, little);
    const offered = eye(little, 0.7);
    return [
      ...buying(board, me, each),
      // Down to the little one with it.
      stay(1.4, 1.6, { when: () => board.bought[me] === 1, pose: 'offer', heading: turned, look: offered, gestures: gestures('nod', 'talk'), end: () => board.raise('gift') }),
      stay(0.6, 0.8, { hold: null, heading: turned, look: offered, gestures: gestures('cheer'), start: () => void (board.bought[me] = 0) }),
      ...leaving(board, me, each, visits[(i + 1) % visits.length]!),
    ];
  });
  const out = visits.map(({ stall }) => stall.spot(BESIDE[0], PASSING_Z));
  const small = visits.flatMap(({ stall, place }, i): Task[] => {
    const here = beside[i]!;
    const face = toward(here, stall.spot(0, 0));
    const up = toward(here, place);
    const after = (i + 1) % beside.length;
    return [
      stay(2.6, 3.4, { heading: face, look: eye(stall.spot(0, 0.5), 1), gestures: gestures('point', 'cheer'), every: 1.2 }),
      // A take from a time before is stale.
      stay(0.5, 0.7, { hold: null, start: () => void board.take('gift'), heading: up, look: eye(place, 1.1), until: () => board.take('gift'), patience: 24, fidget: CHILD }),
      stay(3, 3.6, { hold: stall.ware, heading: up, look: eye(place, 1.2), gestures: gestures('cheer', 'talk') }),
      // Showing it to the stallholder, and to anybody else.
      stay(7, 9, { heading: face + 0.4, look: eye(stall.home, 1.3), gestures: gestures('cheer', 'wave', 'point'), every: 1.8 }),
      stay(7, 9, { heading: face - 0.5, look: eye(stall.spot(-1, 0.66), 1), gestures: gestures('point', 'cheer', 'nod'), every: 1.8 }),
      stay(0.6, 0.9, { heading: face, look: eye(stall.home, 1.2), until: () => board.at[me] !== stall.k, patience: 40, fidget: CHILD }),
      go(out[i]!, out[after]!, beside[after]!),
    ];
  });
  const first = visits[0]!;
  const home = beside[0]!;
  return [
    { ...member(parent, 0.8, first.counter, toward(first.counter, first.stall.home), grownUp, 2), group: 'family' },
    { ...member(child, 0.85, home, toward(home, first.counter), small, 1), group: 'family', child: true },
  ];
}

/** Where somebody who came for something else looks in at a stall on the way, for `long` seconds or more. */
export function browse(board: Board, me: number, stall: Stall, place: Point, long: number): Task[] {
  const face = toward(place, stall.spot(0, 0));
  return [
    stay(long, long + 2, { start: () => void (board.at[me] = stall.k), heading: face, look: eye(stall.spot(0, 0.4), 1.25), gestures: gestures('think', 'point', 'nod'), every: 1.4 }),
    stay(long, long + 2, { heading: face + 0.3, look: eye(stall.home, 1.3), gestures: gestures('talk', 'nod', 'wave'), until: () => board.mayLeave(me), patience: 30, fidget: WARMING }),
  ];
}

/** Each shopper's number on the board. The child has none: the parent covers the stall for both. */
const FAMILY = 0;
const DRIFT = 1;
const SLEET = 2;
const PLUME = 3;
const MITTS = 4;
/** And those who only look in: the two who came for chestnuts. */
export const THIMBLE = 5;
export const ROSA = 6;

export function market(spots: WorldBuild['spots'], board: Board): CastMember[] {
  const all = stalls(spots);
  const [baubles, bakery, toys, sweets, knits, candles] = all as [Stall, Stall, Stall, Stall, Stall, Stall];
  return [
    ...all.map((stall) => seller(board, stall, KEEPERS[stall.k]!)),
    ...family(board, FAMILY, {
      id: 'bramwell', name: 'Mrs. Bramwell', greeting: 'Bramwell',
      look: { height: 1.54, roundness: 0.78, hat: 'bonnet', hatColor: '#6A3E6E', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#1F5B43', mittenColor: '#1F5B43' },
      lines: ['We are only looking. We have been only looking all evening.', 'Nib wants the horse. Nib wanted the pretzel. Nib wants.'],
    }, {
      id: 'nib', name: 'Nib Bramwell', greeting: 'Nib',
      look: { height: 0.8, roundness: 0.6, hat: 'earmuffs', hatColor: '#3F7C76', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
      lines: ['I am not asking for anything. I am pointing at it.', 'This is for me. I checked. Twice.'],
    }, [visit(bakery, [1.05, 2.05]), visit(toys, FIRST)]),
    shopper(board, {
      id: 'drift', name: 'Percy Drift', greeting: 'Percy',
      look: { height: 1.56, roundness: 0.5, hat: 'beret', hatColor: '#4A2F22', wrap: 'scarf', wrapColor: '#5E7391', wrapAccent: '#D9C7A3', mittenColor: '#B9695E' },
      lines: ['A candle for my aunt. She has many. She is very bright.', 'It is a long way round the tree. I do it for the horses.'],
    }, DRIFT, 1.2, [visit(candles, FIRST), visit(toys, THIRD)], 6),
    shopper(board, {
      id: 'sleet', name: 'Olive Sleet', greeting: 'Olive',
      look: { height: 1.25, roundness: 0.28, hat: 'earmuffs', hatColor: '#5E7391', wrap: 'shawl', wrapColor: '#6A3E6E', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
      lines: ['A bauble, then a pretzel. In that order. Never the other.', 'I have a list. I have lost the list. I remember “list”.'],
    }, SLEET, 0.9, [visit(baubles, [1, 1.95]), visit(bakery, THIRD)], 1),
    shopper(board, {
      id: 'plume', name: 'Dorrit Plume', greeting: 'Dorrit',
      look: { height: 1.4, roundness: 0.4, hat: 'pompom', hatColor: '#6A3E6E', wrap: 'scarf', wrapColor: '#EFE3C8', wrapAccent: '#6B3A4A', mittenColor: '#3F7C76' },
      lines: ['The scarf is for my neighbour. Unless it suits me.', 'I came for one sweet. This is the fourth coming.'],
    }, PLUME, 1.1, [visit(sweets, [-0.85, 2.05]), visit(knits, FIRST)], 5),
    shopper(board, {
      id: 'hugo', name: 'Hugo Button-Hale', greeting: 'Hugo',
      look: { height: 1.44, roundness: 0.9, hat: 'earmuffs', hatColor: '#3F7C76', wrap: 'bowtie', wrapColor: '#6B3A4A', wrapAccent: '#E2B04A', mittenColor: '#4A2F22' },
      lines: ['I am choosing carefully. I began on Tuesday.', 'Do I need a second scarf? I have one neck. Probably.'],
    }, MITTS, 1.05, [visit(knits, SECOND), visit(sweets, SECOND)]),
  ];
}
