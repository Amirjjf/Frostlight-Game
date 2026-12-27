/**
 * The people of Mirror Lake: skaters who glide in curves (one of them still learning, one pair hand in hand), two
 * warming themselves with cocoa at the boathouse hatch, Nettle the boatkeeper on the deck, and a few on the way from
 * the market. A skater's place is a function of the clock alone, like a seat on the carousel, so nothing drifts and
 * a frozen picture shows them mid-glide. They give way to Pip and take no room from the walkers.
 */
import type { SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import { HUT, LAKE, pier } from '../world/lakePlan';
import type { Board } from './board';
import type { CastMember } from './cast';
import type { Folk, Task } from './folk';
import { at, busy, eye, gestures, go, stay, toward } from './places';
import { headingTo, type Point, wrapAngle } from './steering';

interface Who {
  id: string;
  name: string;
  greeting: string;
  look: SnowfolkLook;
  /** Four between the two at the hatch; the story has Nettle's, and the others only wave. */
  lines?: readonly string[];
}

const member = (who: Who, rest: Omit<CastMember, 'id' | 'name' | 'greeting' | 'look' | 'lines' | 'height'>): CastMember => ({
  id: who.id,
  name: who.name,
  greeting: who.greeting,
  look: who.look,
  height: who.look.height,
  lines: who.lines?.map((line) => [line]),
  busy: true,
  mood: 'happy',
  ...rest,
});

// ---------------------------------------------------------------- on the ice

/** A skater gives way to Pip from this far, to the side of their own way. */
const GIVE_WAY = 1.9;

/** A closed curve on the ice: an oval, or with `eight` a figure of eight. */
export interface Curve {
  x: number;
  z: number;
  rx: number;
  rz: number;
  /** Seconds once round; below zero the other way. */
  period: number;
  /** Where on the way round they are at time zero, in turns. */
  start: number;
  eight?: boolean;
}

export function curvePoint(curve: Curve, time: number, out: Point): Point {
  const a = (time / curve.period + curve.start) * Math.PI * 2;
  out.x = curve.x + Math.sin(a) * curve.rx;
  out.z = curve.z + (curve.eight ? Math.sin(a * 2) : Math.cos(a)) * curve.rz;
  return out;
}

/** Sideways step round Pip, eased, so that nobody jumps. */
interface Swerve {
  x: number;
  z: number;
  last: number;
}

function swerve(state: Swerve, board: Board, x: number, z: number, vx: number, vz: number, reach: number): void {
  const dt = Math.min(0.1, Math.max(0, board.time - state.last));
  state.last = board.time;
  const speed = Math.hypot(vx, vz) || 1;
  const dx = x - board.pip.x, dz = z - board.pip.z;
  // A little ahead counts too, so that they begin to lean out before they arrive.
  const gap = Math.min(Math.hypot(dx, dz), Math.hypot(dx + (vx / speed) * 1.2, dz + (vz / speed) * 1.2));
  let wantX = 0, wantZ = 0;
  if (gap < reach) {
    // Across their own way, on the side away from Pip.
    const side = dx * (vz / speed) - dz * (vx / speed) >= 0 ? 1 : -1;
    const push = reach - gap;
    wantX = (vz / speed) * side * push;
    wantZ = -(vx / speed) * side * push;
  }
  const blend = 1 - Math.exp(-4 * dt);
  state.x += (wantX - state.x) * blend;
  state.z += (wantZ - state.z) * blend;
}

/** Puts one skater on the ice, `aside` metres to the left of the curve's way. */
function skate(board: Board, curve: Curve, aside: number): (brain: Folk) => void {
  const now = at(0, 0), ahead = at(0, 0), behind = at(0, 0);
  const give: Swerve = { x: 0, z: 0, last: 0 };
  return (brain) => {
    const t = board.time;
    curvePoint(curve, t, now);
    curvePoint(curve, t + 0.1, ahead);
    curvePoint(curve, t - 0.1, behind);
    const vx = (ahead.x - behind.x) / 0.2, vz = (ahead.z - behind.z) / 0.2;
    const heading = Math.atan2(vx, vz);
    swerve(give, board, now.x, now.z, vx, vz, GIVE_WAY + Math.abs(aside));
    brain.position.x = now.x + Math.cos(heading) * aside + give.x;
    brain.position.z = now.z - Math.sin(heading) * aside + give.z;
    brain.heading = heading;
    brain.lift = 0;
    const turn = wrapAngle(headingTo(now.x, now.z, ahead.x, ahead.z) - headingTo(behind.x, behind.z, now.x, now.z)) / 0.1;
    brain.motion.speed = Math.hypot(vx, vz);
    brain.motion.turn = turn;
    brain.motion.skating = true;
  };
}

/** Somebody who only ever skates: the routine is for the arms and the face. */
function skater(board: Board, who: Who, curve: Curve, aside: number, extra: Partial<CastMember> = {}): CastMember {
  const home = curvePoint(curve, 0, at(0, 0));
  return member(who, {
    speed: 1,
    home,
    heading: 0,
    perch: 0,
    seat: skate(board, curve, aside),
    routine: [stay(8, 12, { gestures: gestures('nod', 'cheer'), every: 4 })],
    ...extra,
  });
}

/** Where the swept snow lies, that the learner ends up in. */
export const DRIFT: Point = { x: 8.4, z: -106.6 };
/** Where the learner sets off from. */
const SET_OFF: Point = { x: 13.6, z: -100.6 };
/** Seconds: the wobbly way there, lying in the snow, getting up, and the careful way back. */
const THERE = 5.5, LYING = 2.6, UP = 1.4, BACK = 8.5;
export const LEARNING = THERE + LYING + UP + BACK;
/** How far short of the middle of the drift the feet stop, and how far forward the body goes over. */
const SHORT = 0.95;
const FLAT = 1.25;

/** Off with arms going, a soft landing face first in the drift, up again laughing, and back to try once more. */
function learner(board: Board): CastMember {
  const way = headingTo(SET_OFF.x, SET_OFF.z, DRIFT.x, DRIFT.z);
  const length = Math.hypot(DRIFT.x - SET_OFF.x, DRIFT.z - SET_OFF.z) - SHORT;
  const sin = Math.sin(way), cos = Math.cos(way);
  const give: Swerve = { x: 0, z: 0, last: 0 };
  /** How far over, for the body. */
  let tipped = 0;
  let stage = 0;
  /** Moves them `along` the way and `side` of it. */
  const stand = (brain: Folk, along: number, side: number, heading: number) => {
    brain.position.x = SET_OFF.x + sin * along + cos * side + give.x;
    brain.position.z = SET_OFF.z + cos * along - sin * side + give.z;
    brain.heading = heading;
  };
  const seat = (brain: Folk) => {
    // They start half way, so that the first look already shows somebody trying.
    const t = (board.time + 3) % LEARNING;
    const next = t < THERE ? 0 : t < THERE + LYING ? 1 : t < THERE + LYING + UP ? 2 : 3;
    brain.motion.turn = 0;
    brain.motion.skating = next === 0 || next === 3;
    if (next === 0) {
      const k = t / THERE;
      // Faster than meant.
      const wobble = Math.sin(t * 5.2) * 0.22 * k;
      stand(brain, length * k * k, wobble, way + Math.sin(t * 5.2 + 1.2) * 0.35 * k);
      brain.motion.speed = 0.3 + 2 * k;
      brain.motion.turn = Math.cos(t * 5.2) * 2.5 * k;
      swerve(give, board, brain.position.x, brain.position.z, sin, cos, GIVE_WAY);
      tipped = Math.sin(t * 7) * 0.12 * k;
      brain.mood = k > 0.6 ? 'surprised' : 'curious';
    } else if (next === 1) {
      const k = Math.min(1, (t - THERE) / 0.45);
      stand(brain, length + 0.15 * k, 0, way);
      brain.motion.speed = 0;
      tipped = FLAT * k * k;
      brain.mood = 'surprised';
    } else if (next === 2) {
      const k = (t - THERE - LYING) / UP;
      stand(brain, length + 0.15 * (1 - k), 0, way);
      brain.motion.speed = 0;
      tipped = FLAT * (1 - k * k * (3 - 2 * k));
      brain.mood = 'happy';
    } else {
      const k = (t - THERE - LYING - UP) / BACK;
      // A second to turn about, then back in a wide, careful curve.
      const gone = Math.max(0, (k - 0.12) / 0.88);
      const eased = gone * gone * (3 - 2 * gone);
      const heading = way + Math.PI * Math.min(1, k / 0.12);
      stand(brain, length * (1 - eased), Math.sin(eased * Math.PI) * 2.2, heading - Math.cos(eased * Math.PI) * 0.5 * Math.min(1, gone * 4) * (1 - eased));
      brain.motion.speed = k < 0.12 ? 0.4 : (6 * gone * (1 - gone) * length) / (BACK * 0.88);
      tipped = 0;
      brain.mood = 'happy';
    }
    // Over on their front they rest a little higher, or half of them would be under the ice.
    brain.lift = Math.max(0, tipped) * 0.2;
    if (next !== stage) {
      stage = next;
      if (next === 2) brain.play('cheer');
    }
  };
  return member({
    id: 'nim', name: 'Nim Tumblewhite', greeting: 'Nim',
    look: { height: 0.94, roundness: 0.75, hat: 'pompom', hatColor: '#F0732C', wrap: 'scarf', wrapColor: '#3C78D8', wrapAccent: '#EFE3C8', mittenColor: '#F0732C' },
  }, {
    speed: 1,
    home: at(SET_OFF.x, SET_OFF.z),
    heading: way,
    perch: 0,
    child: true,
    seat,
    tip: () => tipped,
    // Arms out for balance from beginning to end.
    routine: [busy(8, 8, { pose: 'balance' })],
  });
}

// Each has a patch of ice to themselves, most of them before the eyes of whoever looks across to the boathouse.
const PAIR: Curve = { x: 11, z: -89.5, rx: 6.5, rz: 3, period: 24, start: 0.3 };
/** Half the distance between two who hold hands. */
export const HAND_IN_HAND = 0.54;

function skaters(board: Board): CastMember[] {
  return [
    skater(board, {
      id: 'isla', name: 'Isla Frost', greeting: 'Isla',
      look: { height: 1.42, roundness: 0.4, hat: 'pompom', hatColor: '#A8243A', wrap: 'scarf', wrapColor: '#C8303A', wrapAccent: '#EFE3C8', mittenColor: '#C8303A' },
    }, { x: 17, z: -112, rx: 4.5, rz: 2.4, period: 14, start: 0.1, eight: true }, 0),
    skater(board, {
      id: 'bix', name: 'Bix Pebble', greeting: 'Bix',
      look: { height: 0.86, roundness: 0.65, hat: 'pompom', hatColor: '#3F9E8A', wrap: 'scarf', wrapColor: '#3C78D8', wrapAccent: '#EFE3C8', mittenColor: '#3C78D8' },
    }, { x: 18.4, z: -101.6, rx: 2.1, rz: 2.1, period: -8, start: 0.6 }, 0, { child: true }),
    skater(board, {
      id: 'alder', name: 'Alder Glide', greeting: 'Alder',
      look: { height: 1.55, roundness: 0.55, hat: 'pompom', hatColor: '#2F7A4A', wrap: 'scarf', wrapColor: '#2F7A4A', wrapAccent: '#8FD0A0', mittenColor: '#8A5A34' },
    }, { x: 24, z: -89, rx: 3.5, rz: 4.5, period: 16, start: 0.6 }, 0),
    skater(board, {
      id: 'lark', name: 'Lark Willow', greeting: 'Lark',
      look: { height: 1.08, roundness: 0.5, hat: 'beret', hatColor: '#6A3E6E', wrap: 'scarf', wrapColor: '#8A2F5E', wrapAccent: '#E87FA8', mittenColor: '#E87FA8' },
    }, { x: 14, z: -96.2, rx: 3.5, rz: 1.8, period: -13, start: 0.15, eight: true }, 0, { child: true }),
    skater(board, {
      id: 'barley', name: 'Old Barley', greeting: 'Barley',
      look: { height: 1.36, roundness: 1, hat: 'tophat', hatColor: '#4A2F22', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#4A2F22', mittenColor: '#4A2F22' },
    }, { x: 0.5, z: -99, rx: 4.5, rz: 3.2, period: 30, start: 0.75 }, 0),
    skater(board, {
      id: 'hollis', name: 'Hollis Reed', greeting: 'Hollis',
      look: { height: 1.46, roundness: 0.6, hat: 'earmuffs', hatColor: '#E8842C', wrap: 'scarf', wrapColor: '#E8842C', wrapAccent: '#EFE3C8', mittenColor: '#486388' },
    }, PAIR, HAND_IN_HAND, { group: 'pair', routine: [busy(8, 8, { pose: 'handL' })] }),
    skater(board, {
      id: 'merle', name: 'Merle Reed', greeting: 'Merle',
      look: { height: 1.38, roundness: 0.6, hat: 'bonnet', hatColor: '#486388', wrap: 'shawl', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#E8842C' },
    }, PAIR, -HAND_IN_HAND, { group: 'pair', routine: [busy(8, 8, { pose: 'handR' })] }),
    learner(board),
  ];
}

// ---------------------------------------------------------------- ashore

/** A point of the pier, `u` along the deck and `v` out from the front of the boathouse. */
const deck = (u: number, v: number) => {
  const [x, z] = pier(u, v);
  return at(x, z);
};

/** Two with their mugs at the hatch, one talking while the other sips. */
function cocoaDrinkers(): CastMember[] {
  const window = deck(-1, 0);
  const one = deck(-1.75, 1.3), other = deck(-0.35, 1.3);
  const drinker = (who: Who, here: Point, there: Point, startAt: number) => {
    // Half to each other, half to the warm window.
    const side = toward(here, there);
    const facing = side + wrapAngle(toward(here, window) - side) * 0.4;
    return member(who, {
      speed: 0.5,
      home: here,
      heading: facing,
      startAt,
      group: 'hatch',
      reach: 2.1,
      routine: [
        stay(5, 6, { hold: 'mug', heading: facing, look: eye(there, 1.2), gestures: gestures('talk', 'nod'), every: 1.8 }),
        stay(3, 4, { heading: toward(here, window), look: eye(window, 1.5), gestures: gestures('nod', 'think'), every: 1.8 }),
        stay(4, 5, { heading: facing, look: eye(there, 1.2), gestures: gestures('nod') }),
        stay(3, 4, { heading: toward(here, deck(-1, 8)), look: eye(at(LAKE.x, LAKE.z), 0.8), gestures: gestures('point', 'talk'), every: 1.8 }),
      ],
    });
  };
  return [
    drinker({
      id: 'sorrel', name: 'Sorrel Thistle', greeting: 'Sorrel',
      look: { height: 1.4, roundness: 0.8, hat: 'bonnet', hatColor: '#8A4A1C', wrap: 'shawl', wrapColor: '#2F6A8A', wrapAccent: '#E2B04A', mittenColor: '#C8303A' },
      lines: ['Skate first, cocoa after. I have skipped to the after.', 'The ice sings at night. Low, like it is humming to the fish.'],
    }, one, other, 0),
    drinker({
      id: 'bramble', name: 'Bramble Hatch', greeting: 'Bramble',
      look: { height: 1.56, roundness: 0.5, hat: 'earmuffs', hatColor: '#1F5B43', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
      lines: ['I warm my mittens at the hatch. Not too long. I like having mittens.', 'From out on the lake the window looks like a lantern.'],
    }, other, one, 2),
  ];
}

/** Keeps the boats that are not going anywhere, and an eye on the light under the ice. */
function nettle(spots: WorldBuild['spots']): CastMember {
  const known = spots.get('npc.nettle');
  const home = known ? at(known.position[0], known.position[2]) : deck(2.6, 2.1);
  const facing = known?.facing ?? HUT.ry;
  const trail = spots.get('activity.iceTrail');
  const light = trail ? at(trail.position[0], trail.position[2]) : deck(0, 13);
  const edge = deck(1.6, 2.6);
  const look = eye(light, 0);
  return member({
    id: 'nettle', name: 'Nettle', greeting: 'Nettle',
    look: { height: 1.66, roundness: 0.25, hat: 'beret', hatColor: '#1F3A5B', wrap: 'shawl', wrapColor: '#4F6B3A', wrapAccent: '#E2B04A', mittenColor: '#A8552A' },
  }, {
    speed: 0.5,
    home,
    heading: facing,
    mood: 'curious',
    greets: true,
    routine: [
      stay(6, 8, { hold: 'boathook', heading: toward(home, light), look, gestures: gestures('think', 'nod'), every: 2.8 }),
      stay(3, 4, { heading: facing, look: eye(at(LAKE.x, LAKE.z - 8), 1), gestures: gestures('wave', 'nod') }),
      go(edge),
      stay(4, 5, { heading: toward(edge, light), look, gestures: gestures('point', 'think'), every: 2.4 }),
      go(home),
    ],
  });
}

// ---------------------------------------------------------------- the way from the market

/** Walks a stretch of the path and back, stopping to look at what each end has to offer. */
function stroller(who: Who, way: readonly Point[], views: readonly [Vec3, Vec3], speed: number, startAt: number, extra: Partial<CastMember> = {}): CastMember {
  const start = way[0]!, end = way[way.length - 1]!;
  const back = [...way].reverse().slice(1);
  const pause = (here: Point, view: Vec3): Task =>
    stay(4, 6, { heading: toward(here, at(view[0], view[2])), look: view, gestures: gestures('point', 'nod', 'think'), every: 2.2 });
  return member(who, {
    speed,
    home: start,
    heading: toward(start, way[1]!),
    greets: true,
    // On their way: they wave, and have nothing to stop and say.
    quiet: true,
    startAt,
    routine: [pause(start, views[0]), go(...way.slice(1)), pause(end, views[1]), go(...back)],
    ...extra,
  });
}

function path(): CastMember[] {
  const tree: Vec3 = [0, 14, 0], hut: Vec3 = [HUT.x, 2, HUT.z], ice: Vec3 = [LAKE.x, 1, LAKE.z];
  return [
    stroller({
      id: 'quill', name: 'Quill Amberly', greeting: 'Quill',
      look: { height: 1.52, roundness: 0.55, hat: 'tophat', hatColor: '#1F3A5B', wrap: 'scarf', wrapColor: '#6B3A4A', wrapAccent: '#D9C7A3', mittenColor: '#6B3A4A' },
    }, [at(70.8, -35.6), at(69.4, -40), at(69.1, -46), at(69.8, -53)], [tree, hut], 0.75, 0),
    stroller({
      id: 'clemmie', name: 'Clemmie Crisp', greeting: 'Clemmie',
      look: { height: 1.34, roundness: 0.85, hat: 'pompom', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#E2B04A', wrapAccent: '#B3262E', mittenColor: '#1F5B43' },
    }, [at(66.2, -67), at(62.4, -73.6), at(59.1, -79.5), at(55.2, -84.3), at(51.2, -87.5)], [ice, tree], 0.65, 1, { group: 'crisps' }),
    stroller({
      id: 'sprig', name: 'Sprig Crisp', greeting: 'Sprig',
      look: { height: 0.92, roundness: 0.7, hat: 'earmuffs', hatColor: '#3C78D8', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#B3262E' },
    }, [at(67, -67.5), at(63.3, -74), at(60, -80), at(55.9, -85.1), at(51.8, -88.4)], [ice, tree], 0.65, 1, { child: true, group: 'crisps' }),
  ];
}

export function lakePeople(spots: WorldBuild['spots'], board: Board): CastMember[] {
  return [...skaters(board), ...cocoaDrinkers(), nettle(spots), ...path()];
}
