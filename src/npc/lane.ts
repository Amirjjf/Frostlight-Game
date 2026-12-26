/**
 * The people of Lantern Lane: Postmistress Clove before the post office, a child towing a sledge, a family trimming a
 * fir in their garden, a sweeper at the baker's steps, two neighbours talking over a wall and two carollers under a
 * lamp. The lane climbs, so whatever they look at is given above the ground there.
 */
import type { SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import { doorOf, doorX, homePoint, LANE_HOMES, laneRise } from '../world/lanePlan';
import type { CastMember } from './cast';
import type { Task } from './folk';
import { at, busy, CHILD, gestures, go, stay, toward } from './places';
import { LANE_BOX, LANE_FIR } from './props/lane';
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

/** Something to look at, `height` above the lane or the garden there. */
const see = (point: Point, height: number): Vec3 => [point.x, laneRise(point.x, point.z) + height, point.z];

function clove(spots: WorldBuild['spots']): CastMember {
  const spot = spots.get('npc.clove');
  const home = spot ? at(spot.position[0], spot.position[2]) : at(-51, -2.55);
  const facing = spot?.facing ?? 1.1;
  // Beside the letter box.
  const box = at(-49.3, -3.15);
  const post = at(-50.0, -2.7);
  return member({
    id: 'clove', name: 'Postmistress Clove', greeting: 'Clove',
    look: { height: 1.52, roundness: 0.7, hat: 'postal', hatColor: '#2C4C8C', wrap: 'scarf', wrapColor: '#C8303A', wrapAccent: '#E2B04A', mittenColor: '#2C4C8C' },
  }, {
    speed: 0.55,
    home,
    heading: facing,
    satchel: true,
    routine: [
      stay(4, 6, { hold: null, heading: facing, look: see(at(-42, 0), 1.2), gestures: gestures('nod', 'think', 'wave'), every: 2.4 }),
      stay(4, 5, { hold: 'letters', heading: facing - 0.3, look: see(at(-50.2, -2.2), 0.8), gestures: gestures('nod', 'think') }),
      go(post),
      stay(1.6, 2, { hold: 'letters', pose: 'offer', heading: toward(post, box), look: see(box, 1.2), gestures: gestures('nod') }),
      go(home),
      stay(5, 7, { hold: null, heading: facing, look: see(at(-44, 0.5), 1), gestures: gestures('talk', 'nod'), every: 2.2 }),
    ],
  });
}

/** Up the near side of the lane with the sledge behind, round at the top and down the far side. */
function sledger(): CastMember {
  const start = at(-46.6, 0.7);
  const up = [at(-49.5, 0.6), at(-53, -0.1), at(-57, -1.3), at(-60.2, -2.4)];
  const turn = [at(-61.6, -3.4), at(-60.6, -4.1)];
  const down = [at(-57, -2.9), at(-53, -1.6), at(-49.5, -1.0), at(-46.6, -0.9)];
  const tasks: Task[] = [
    stay(2.5, 3.5, { heading: toward(start, up[0]!), look: see(at(-56, -2), 3.5), gestures: gestures('point', 'nod'), every: 1.4 }),
    go(...up, turn[0]!),
    stay(3, 4, { heading: toward(turn[0]!, at(-50, 0)), look: see(at(-52, 0), 3), gestures: gestures('cheer', 'talk'), every: 1.5 }),
    go(turn[1]!, ...down, start),
  ];
  return member({
    id: 'wilf', name: 'Wilf Runner', greeting: 'Wilf',
    look: { height: 0.94, roundness: 0.55, hat: 'pompom', hatColor: '#3C78D8', wrap: 'scarf', wrapColor: '#E8842C', wrapAccent: '#EFE3C8', mittenColor: '#3C78D8' },
    lines: ['I pull it up so it can carry me down. We have not agreed on the second part.', 'Those tracks further up are not mine. Honest.'],
  }, {
    speed: 0.8,
    home: start,
    heading: toward(start, up[0]!),
    child: true,
    trails: true,
    routine: tasks.map((task) => ({ ...task, pose: 'tow' as const })),
  });
}

/** Mum hangs, Dad untangles the lights, and the smallest fetches baubles from the box one at a time. */
function family(): CastMember[] {
  const tree = at(LANE_FIR.x, LANE_FIR.z);
  // Round the tree's far sides, so that from the lane nobody's face is behind it.
  const mum = at(-53.95, 4.15), dad = at(-52.15, 5.05), child = at(-52.3, 4.05), fetch = at(-51.62, 4.12);
  const crown = see(tree, 1.3);
  const lane = see(at(-52, -1), 1);
  return [
    member({
      id: 'mrs-marrowby', name: 'Mrs. Marrowby', greeting: 'Marrowby',
      look: { height: 1.46, roundness: 0.75, hat: 'bonnet', hatColor: '#8A2F5E', wrap: 'apron', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#B3262E' },
      lines: ['We put the baubles up. The cat takes them down. Teamwork.', 'Not all on one side, dear. The tree will tip.'],
    }, {
      speed: 0.6,
      home: mum,
      heading: toward(mum, tree),
      routine: [
        busy(4, 5, { hold: 'bauble', pose: 'reach', heading: toward(mum, tree), look: crown }),
        stay(2, 2.6, { hold: null, heading: toward(mum, child), look: see(child, 0.8), gestures: gestures('talk', 'nod') }),
        busy(3, 4, { hold: 'bauble', pose: 'offer', heading: toward(mum, tree), look: see(tree, 0.9) }),
        stay(3, 4, { hold: null, heading: toward(mum, tree), look: crown, gestures: gestures('think', 'point'), every: 1.7 }),
      ],
    }),
    member({
      id: 'mr-marrowby', name: 'Mr. Marrowby', greeting: 'Marrowby',
      look: { height: 1.66, roundness: 0.4, hat: 'earmuffs', hatColor: '#E8842C', wrap: 'scarf', wrapColor: '#486388', wrapAccent: '#E2B04A', mittenColor: '#486388' },
      lines: ['This string had no knots when it went into the box.', 'One bulb is out. I will find it by spring.'],
    }, {
      speed: 0.6,
      home: dad,
      heading: Math.PI,
      routine: [
        busy(5, 7, { hold: 'lights', heading: Math.PI + 0.25, look: see(at(-53, 4.2), 0.9), gestures: gestures('think') }),
        stay(2.5, 3, { hold: 'lights', pose: 'reach', heading: toward(dad, tree), look: crown }),
        stay(2.5, 3.5, { hold: 'lights', heading: Math.PI - 0.4, look: lane, gestures: gestures('talk', 'nod') }),
      ],
    }),
    member({
      id: 'minnow', name: 'Minnow Marrowby', greeting: 'Minnow',
      look: { height: 0.84, roundness: 0.85, hat: 'pompom', hatColor: '#2F9E62', wrap: 'scarf', wrapColor: '#C8303A', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
      lines: ['I hung six on one twig. It is a very strong twig.', 'The snowman made of lights is watching. I am being careful.'],
    }, {
      speed: 0.75,
      home: child,
      heading: toward(child, tree),
      child: true,
      routine: [
        stay(2.5, 3.5, { hold: null, heading: toward(child, tree), look: crown, fidget: CHILD }),
        go(fetch),
        stay(0.9, 1, { heading: toward(fetch, at(LANE_BOX.x, LANE_BOX.z)), look: see(at(LANE_BOX.x, LANE_BOX.z), 0.2), gesture: 'pickup' }),
        go(child),
        stay(1.6, 2.2, { hold: 'bauble', pose: 'offer', heading: toward(child, mum), look: see(mum, 1.1), gestures: gestures('talk') }),
        stay(1.2, 1.6, { pose: 'reach', heading: toward(child, tree), look: see(tree, 0.8) }),
      ],
    }),
  ];
}

const lot = (id: string) => LANE_HOMES.find((home) => home.id === id)!;

/** Sweeps the snow off the baker's step, from one end to the other, and leans on the broom to look about. */
function sweeper(): CastMember {
  const home = lot('baker');
  const place = (across: number, out: number) => {
    const [x, z] = homePoint(home, doorX(home) + across, out);
    return at(x, z);
  };
  const left = place(-0.45, 1.75), right = place(0.5, 1.85);
  const [dx, dz] = doorOf(home, 0.3);
  const door = at(dx, dz);
  const sweep = (from: Point): Task => busy(4, 5, { heading: toward(from, door), look: see(at((from.x + door.x) / 2, (from.z + door.z) / 2), 0.1), sweep: 0.55, gestures: gestures('work') });
  return member({
    id: 'bristow', name: 'Old Bristow', greeting: 'Bristow',
    look: { height: 1.4, roundness: 0.9, hat: 'beret', hatColor: '#2F6A5A', wrap: 'scarf', wrapColor: '#B9695E', wrapAccent: '#EFE3C8', mittenColor: '#5A3A26', prop: 'broom' },
    lines: ['I sweep, it snows, I sweep. We have an understanding.', 'Wipe your base before you go in. Everybody forgets the base.'],
  }, {
    speed: 0.45,
    home: left,
    heading: toward(left, door),
    routine: [
      sweep(left),
      go(right),
      sweep(right),
      stay(3, 4, { heading: toward(right, at(-78, -3)), look: see(at(-74, -3.5), 1.3), gestures: gestures('nod', 'think') }),
      go(left),
    ],
  });
}

/** Over the wall of the house with the bell: one in the garden, one in the lane, turn and turn about. */
function neighbours(): CastMember[] {
  const inside = at(-65.6, -0.1), outside = at(-66.0, -2.25);
  const chat = (from: Point, to: Point, first: boolean): Task[] => {
    const talk = stay(3.6, 3.6, { heading: toward(from, to), look: see(to, 1.15), gestures: gestures('talk', 'talk', 'nod'), every: 1.1 });
    const listen = stay(3.6, 3.6, { heading: toward(from, to), look: see(to, 1.15), gestures: gestures('nod', 'think'), every: 1.8 });
    const marvel = stay(2.4, 2.4, { heading: toward(from, to), look: see(at(-63, -3), 4.5), gestures: gestures(first ? 'point' : 'nod') });
    return first ? [talk, listen, talk, listen, marvel] : [listen, talk, listen, talk, marvel];
  };
  return [
    member({
      id: 'mrs-hollins', name: 'Mrs. Hollins', greeting: 'Hollins',
      look: { height: 1.5, roundness: 0.8, hat: 'earmuffs', hatColor: '#8A2F5E', wrap: 'shawl', wrapColor: '#E2B04A', wrapAccent: '#8A2F5E', mittenColor: '#8A2F5E' },
      lines: ['He says my hedge is crooked. His whole house is crooked.', 'Count the lanterns with me. No, you will make me start again.'],
    }, { speed: 0.6, home: inside, heading: toward(inside, outside), routine: chat(inside, outside, true) }),
    member({
      id: 'cobb', name: 'Mr. Cobb', greeting: 'Cobb',
      look: { height: 1.62, roundness: 0.55, hat: 'tophat', hatColor: '#2F4A3A', wrap: 'scarf', wrapColor: '#7A4A8A', wrapAccent: '#E2B04A', mittenColor: '#E2B04A' },
      lines: ['There is a gate. We have talked over the wall for years. We ignore the gate.', 'I only came out to say good evening. That was at tea time.'],
    }, { speed: 0.6, home: outside, heading: toward(outside, inside), routine: chat(outside, inside, false) }),
  ];
}

/** Two who sing under the lamp by the post office garden. Nothing is heard: the faces do all of it. */
function carollers(): CastMember[] {
  const lamp = at(-57.2, -4.55);
  const sing = (home: Point, heading: number): Task[] => {
    const book = see(at(home.x + Math.sin(heading) * 0.5, home.z + Math.cos(heading) * 0.5), 0.75);
    const out = see(at(home.x + Math.sin(heading) * 5, home.z + Math.cos(heading) * 5), 1.6);
    return [
      stay(5, 5, { hold: 'songbook', heading, look: book, gestures: gestures('talk'), every: 0.4 }),
      stay(5, 5, { hold: 'songbook', heading, look: out, gestures: gestures('talk', 'talk', 'nod'), every: 0.5 }),
      stay(2, 2, { hold: 'songbook', heading, look: see(lamp, 3), gestures: gestures('cheer') }),
      stay(2.5, 2.5, { hold: 'songbook', heading: heading + (home.x < lamp.x ? 0.45 : -0.45), look: book, gestures: gestures('nod') }),
    ];
  };
  const one = at(-57.85, -4.15), two = at(-56.6, -3.95);
  return [
    member({
      id: 'carola', name: 'Carola Reed', greeting: 'Carola',
      look: { height: 1.44, roundness: 0.6, hat: 'bonnet', hatColor: '#1F5B43', wrap: 'shawl', wrapColor: '#C8303A', wrapAccent: '#E2B04A', mittenColor: '#EFE3C8' },
      lines: ['We sing without a band. The lanterns keep time.', 'The high note is up by the old gate. We are working our way there.'],
    }, { speed: 0.6, home: one, heading: 0.25, routine: sing(one, 0.25) }),
    member({
      id: 'tenny', name: 'Tenny Low', greeting: 'Tenny',
      look: { height: 1.2, roundness: 0.75, hat: 'pompom', hatColor: '#E2B04A', wrap: 'scarf', wrapColor: '#1F5B43', wrapAccent: '#EFE3C8', mittenColor: '#C8303A' },
      lines: ['I turn the page when she does. I am on a different song.', 'Shh. We are at the quiet part. It is all the quiet part.'],
    }, { speed: 0.6, home: two, heading: -0.15, routine: sing(two, -0.15) }),
  ];
}

export function lanePeople(spots: WorldBuild['spots']): CastMember[] {
  return [clove(spots), sledger(), ...family(), sweeper(), ...neighbours(), ...carollers()];
}
