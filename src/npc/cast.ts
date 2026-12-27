/**
 * The snowfolk of Gingerbread Row and Star Square: looks, temper and errands. Places come from the world's spots
 * and paths where it has them; the rest are chosen on open ground (tests check every route). Everybody does
 * something a passer-by can follow: it starts somewhere, something is carried or changed, and it ends.
 */
import type { SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import type { Speech } from '../quests/lines';
import { admirers } from './admirers';
import { type Board, createBoard, LOAVES } from './board';
import { comeOut, type Doorway, doorway, goIn } from './doorways';
import { errands } from './errands';
import type { Folk, FolkConfig, Task } from './folk';
import { hosts } from './hosts';
import { lakePeople } from './lake';
import { lanePeople } from './lane';
import { market, stalls } from './market';
import { merry } from './merry';
import { hut, neighbours } from './neighbours';
import { at, BREAD_STAND, busy, carry, CHILD, eye, gestures, go, SNOWMAN, SNOWPAL, stay, toward } from './places';
import type { Obstacles, Point } from './steering';

export { SNOWPAL };

export interface CastMember extends FolkConfig {
  name: string;
  look: SnowfolkLook;
  /** What they say, for those the story's own lines do not know. */
  lines?: readonly Speech[];
  /**
   * Only about once the square has its light back, and this is the way they walk in. The last point is their
   * place, or, for those who sit, the spot they sit down from.
   */
  arrives?: readonly Point[];
  /** Called out on coming home to find Pip there. */
  comesIn?: string;
  /** Where their greeting and call cards hang, from where they stand: stallholders' clear the awning. */
  card?: Point;
  /** Never in the street: the host of a room, met only there. */
  atHome?: boolean;
  /** How close Pip must be to talk, where something stands between. */
  reach?: number;
  /** Walks between the square and the market, and carries on while Pip is near either. */
  roams?: boolean;
  /**
   * Sits on something that moves: puts them where it now is, with `lift` as the height in the world. Such a one is
   * not there to be talked to.
   */
  seat?: (brain: Folk) => void;
  /** How far forward the body is bent over just now, in radians, as after a tumble. Asked after `seat`. */
  tip?: () => number;
  /** Only passes by: waves, but is not there to be talked to. */
  quiet?: boolean;
  /** A look round of their own, every time they are updated. */
  watch?: (brain: Folk) => void;
  /** Wears a post bag. */
  satchel?: boolean;
  /** Tows a sledge of their own. */
  trails?: boolean;
}

type Places = Pick<WorldBuild, 'spots' | 'paths' | 'doors' | 'interiors'>;

/** Out of the shop with a full tray, set it on the stand, back in for more. */
function baker(board: Board, shop: Doorway): CastMember {
  const door = at(-4.9, 88.6);
  // Behind the stand, facing whoever comes up the street; the way there goes round its end.
  const serve = at(-2.75, 85.75);
  const round = [at(-4.2, 86.6), at(-3.45, 85.65)];
  const down = toward(serve, BREAD_STAND);
  const loaves = eye(BREAD_STAND, 0.85);
  return {
    id: 'baker',
    name: 'Baker Crumble',
    greeting: 'Crumble',
    comesIn: 'Oh, a guest! Welcome!',
    greets: true,
    busy: true,
    height: 1.45,
    speed: 0.7,
    home: door,
    heading: toward(door, at(0, 88.4)),
    mood: 'happy',
    look: { height: 1.45, roundness: 0.95, hat: 'baker', hatColor: '#EFE3C8', wrap: 'apron', wrapColor: '#D9C7A3', wrapAccent: '#B3262E', mittenColor: '#C98F4E' },
    routine: [
      stay(2.2, 2.8, { hold: 'tray', heading: toward(door, at(0, 88.4)), gestures: gestures('talk', 'nod') }),
      go(...round, serve),
      stay(1.2, 1.4, { heading: down, look: loaves, pose: 'offer', end: () => void (board.bread = LOAVES) }),
      stay(3, 4, { hold: null, heading: down, look: loaves, gestures: gestures('point', 'nod', 'cheer') }),
      ...goIn(shop, [...round].reverse(), [3, 3.5]),
      ...comeOut(shop, { hold: 'tray' }),
      go(door),
    ],
  };
}

/** The point of a walking path level with `z`. Paths of the Row run one way along Z. */
function level(path: readonly Vec3[], z: number): Point {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    if ((a[2] - z) * (b[2] - z) <= 0 && a[2] !== b[2]) return at(a[0] + ((b[0] - a[0]) * (z - a[2])) / (b[2] - a[2]), z);
  }
  const end = path[Math.abs(path[0]![2] - z) < Math.abs(path[path.length - 1]![2] - z) ? 0 : path.length - 1]!;
  return at(end[0], end[2]);
}

/** Path points strictly between two heights, in walking order. */
function between(path: readonly Vec3[], from: number, to: number): Point[] {
  const low = Math.min(from, to);
  const high = Math.max(from, to);
  return path
    .filter((point) => point[2] > low + 0.6 && point[2] < high - 0.6)
    .sort((a, b) => (from > to ? b[2] - a[2] : a[2] - b[2]))
    .map((point) => at(point[0], point[2]));
}

function clear(obstacles: Obstacles, from: Point, to: Point): boolean {
  for (let t = 0; t <= 1; t += 0.1) {
    if (obstacles.clearance(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t) < 0.32) return false;
  }
  return true;
}

/**
 * The lamplighter goes north up one side and south down the other, pole in hand, stepping over to each lamp, which
 * then burns brighter for a while. The world has no lamp spots, so the posts are recognised by their colliders.
 */
function lamplighter(places: Places, colliders: WorldBuild['colliders'], obstacles: Obstacles, board: Board): CastMember {
  const east = places.paths.get('row-east') ?? [[0, 0, 92], [0, 0, 32]];
  const west = places.paths.get('row-west') ?? [[-3, 0, 92], [-3, 0, 32]];
  const posts = colliders.flatMap((c) =>
    c.shape === 'cylinder' && c.radius > 0.15 && c.radius < 0.2 && c.halfHeight >= 1.4 ? [at(c.position[0], c.position[2])] : [],
  );
  const beside = (z: number) => (level(east, z).x + level(west, z).x) / 2;
  const onRow = posts.filter((post) => post.z > 30 && post.z < 95 && Math.abs(post.x - beside(post.z)) < 6);
  board.lamps = onRow;
  board.tended = onRow.map(() => -1000);

  const routine: Task[] = [];
  let here = level(east, 86);
  let home = here;
  let heading = Math.PI;
  let startAt = 0;
  const walkSide = (path: readonly Vec3[], side: 1 | -1, start: number, end: number) => {
    const northward = start > end;
    const lamps = onRow
      .filter((post) => (post.x - beside(post.z)) * side > 0 && post.z < Math.max(start, end) && post.z > Math.min(start, end))
      .sort((a, b) => (northward ? b.z - a.z : a.z - b.z));
    for (const post of lamps) {
      const off = level(path, post.z);
      const gap = Math.hypot(off.x - post.x, off.z - post.z);
      const stop = at(post.x + ((off.x - post.x) / gap) * 0.95, post.z + ((off.z - post.z) / gap) * 0.95);
      if (!clear(obstacles, off, stop)) continue;
      const index = onRow.indexOf(post);
      if (startAt === 0 && side === 1 && post.z <= 80) {
        home = stop;
        heading = toward(stop, post);
        startAt = routine.length + 1;
      }
      routine.push(
        go(...between(path, here.z, off.z), off, stop),
        stay(3.2, 3.8, { pose: 'reach', heading: toward(stop, post), look: [post.x, 3.1, post.z], end: () => board.tend(index) }),
        stay(1.4, 1.8, { heading: toward(stop, post), look: [post.x, 3.1, post.z], gestures: gestures('nod') }),
        go(off),
      );
      here = off;
    }
    const last = level(path, end);
    routine.push(go(...between(path, here.z, end), last));
    here = last;
  };

  walkSide(east, 1, 86, 34);
  const north = level(west, 34);
  routine.push(go(north));
  here = north;
  walkSide(west, -1, 34, 91);
  const south = level(east, 91);
  routine.push(go(south));
  here = south;
  walkSide(east, 1, 91, 86);
  // The pole goes into the hands at the start of the day and stays there.
  routine[0] = { ...routine[0]!, hold: 'pole' };

  return {
    id: 'lamplighter',
    name: 'Wick the Lamplighter',
    greeting: 'Wick',
    greets: true,
    busy: true,
    height: 1.62,
    speed: 1.05,
    home,
    heading,
    startAt,
    look: { height: 1.62, roundness: 0.2, hat: 'tophat', hatColor: '#2B2F4A', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#4A2F22', mittenColor: '#2B2F4A', prop: 'lantern' },
    routine,
  };
}

function mayor(): CastMember {
  // About nine metres out: clear of the Great Tree's low boughs, on the swept walk towards the Row.
  const right = at(2.3, 8.75);
  const left = at(-2.3, 8.75);
  const across = at(0, 9.3);
  const tree = at(0, 0);
  return {
    id: 'mayor',
    name: 'Mayor Marzipan',
    greeting: 'Mayor',
    height: 1.55,
    speed: 0.65,
    home: right,
    heading: toward(right, tree),
    mood: 'sad',
    look: { height: 1.55, roundness: 1, hat: 'tophat', hatColor: '#1F5B43', wrap: 'bowtie', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#5E7391' },
    routine: [
      stay(5, 7, { heading: toward(right, tree), look: [0, 22, 0], gestures: gestures('think') }),
      go(across, left),
      stay(5, 7, { heading: toward(left, tree), look: [0, 24, 0], gestures: gestures('think', 'nod') }),
      // Looking down the Row for somebody who could help.
      stay(3, 5, { heading: toward(left, at(0, 40)), gestures: gestures('think'), mood: 'curious' }),
      go(across, right),
    ],
  };
}

const SNOWMAN_SIDE = at(-2.75, 13.0);

/** Pim rolls snowballs for the new snowman, one after another. */
function pim(board: Board): CastMember {
  const start = at(-2.9, 15.6);
  const facing = toward(SNOWMAN_SIDE, SNOWMAN);
  return {
    id: 'pim',
    name: 'Pim',
    greeting: 'Pim',
    greets: true,
    busy: true,
    child: true,
    height: 0.92,
    speed: 0.95,
    home: start,
    startAt: 1,
    heading: toward(start, SNOWMAN_SIDE),
    mood: 'happy',
    look: { height: 0.92, roundness: 0.55, hat: 'earmuffs', hatColor: '#5E7391', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#1F5B43', mittenColor: '#B3262E' },
    routine: [
      busy(1.1, 1.3, {
        heading: toward(start, SNOWMAN_SIDE),
        gestures: gestures('pickup'),
        start: () => {
          if (!board.hatted) return;
          board.hatted = false;
          board.stack = 0;
        },
      }),
      carry({ pose: 'push' }, at(-2.35, 14.3), SNOWMAN_SIDE),
      busy(2, 2.4, { pose: 'push', heading: facing, look: eye(SNOWMAN, 0.5), end: () => void (board.stack = Math.min(3, board.stack + 1)) }),
      stay(1.2, 1.4, { heading: facing, look: eye(SNOWMAN, 0.9), gestures: gestures('cheer') }),
      go(at(-2.35, 14.3), start),
    ],
  };
}

/** Dot pats the little one, looks after the new one and gives it its hat. */
function dot(board: Board): CastMember {
  const beside = at(-4.05, 11.55);
  const pal = at(-4.55, 14.3);
  const facing = toward(beside, SNOWMAN);
  const look = eye(SNOWMAN, 0.7);
  return {
    id: 'dot',
    name: 'Dot',
    greeting: 'Dot',
    greets: true,
    busy: true,
    child: true,
    height: 0.82,
    speed: 1,
    home: beside,
    startAt: 4,
    heading: facing,
    mood: 'curious',
    look: { height: 0.82, roundness: 0.8, hat: 'pompom', hatColor: '#B9695E', wrap: 'scarf', wrapColor: '#5E7391', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
    routine: [
      busy(4, 6, { heading: facing, look, gestures: gestures('work', 'think') }),
      go(at(-4.8, 12.75), pal),
      busy(3, 4, { heading: toward(pal, SNOWPAL), look: eye(SNOWPAL, 0.6), gestures: gestures('work') }),
      go(at(-4.8, 12.75), beside),
      // Waiting with the hat ready, cheering Pim on: the hat says what Dot is waiting for.
      stay(1, 1.2, { hold: 'hat', heading: facing, look, until: () => board.stack >= 3, patience: 30, fidget: CHILD }),
      stay(1.6, 1.8, { hold: 'hat', heading: facing, look: eye(SNOWMAN, 1.1), end: () => void (board.hatted = board.stack >= 3) }),
      stay(3, 4, { hold: null, heading: facing, look, gestures: gestures('cheer', 'wave'), mood: 'happy' }),
    ],
  };
}

/** At her cart, filling mugs for whoever is next. */
function cocoa(): CastMember {
  const stall = at(0.85, 79.7);
  const street = toward(stall, at(-2, 80));
  return {
    id: 'cocoa',
    name: 'Mrs. Nutmeg',
    greeting: 'Nutmeg',
    busy: true,
    height: 1.3,
    speed: 0.6,
    home: stall,
    startAt: 1,
    heading: street,
    mood: 'happy',
    look: { height: 1.3, roundness: 0.85, hat: 'bonnet', hatColor: '#B9695E', wrap: 'shawl', wrapColor: '#6B3A4A', wrapAccent: '#EFE3C8', mittenColor: '#B3262E', prop: 'mug' },
    routine: [
      busy(6, 8, { heading: street, look: [-0.2, 1, 79.75], gestures: gestures('work', 'talk') }),
      stay(4, 5, { heading: toward(stall, at(-2, 82.5)), gestures: gestures('wave', 'nod') }),
    ],
  };
}

export function cast(places: Places, colliders: WorldBuild['colliders'], obstacles: Obstacles, board: Board = createBoard()): CastMember[] {
  const parcel = doorway(places, 'row-door-guild');
  return [
    baker(board, doorway(places, 'row-door-bakery')), lamplighter(places, colliders, obstacles, board), mayor(), pim(board), dot(board), cocoa(),
    ...neighbours(places.spots, board),
    ...errands(board, hut(places.spots), stalls(places.spots), { bread: doorway(places, 'row-door-clockmaker'), parcel }),
    ...market(places.spots, board),
    ...admirers(board),
    ...merry(places.spots, board),
    ...lanePeople(places.spots),
    ...lakePeople(places.spots, board),
    ...hosts(places.interiors),
  ];
}
