/**
 * The snowfolk of Gingerbread Row and Star Square: looks, temper and daily round. Places come from the world's
 * spots and paths where it has them; the rest are chosen on open ground (tests check every route).
 */
import type { Gesture, Mood, SnowfolkLook, Vec3, WorldBuild } from '../contracts';
import type { Speech } from '../quests/lines';
import type { FolkConfig, Task } from './folk';
import { hut, neighbours } from './neighbours';
import { headingTo, type Obstacles, type Point } from './steering';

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
}

/** The little snowman the children are building. */
export const SNOWPAL = { x: -5.5, z: 13.8, radius: 0.34 } as const;

const at = (x: number, z: number): Point => ({ x, z });
const go = (...points: Point[]): Task => ({ go: points });
const toward = (from: Point, to: Point) => headingTo(from.x, from.z, to.x, to.z);

type Extra = { heading?: number; look?: Vec3; gestures?: readonly Gesture[]; mood?: Mood; sweep?: number };
const stand = (min: number, max: number, extra: Extra = {}): Task => ({ do: 'stand', time: [min, max], ...extra });
const work = (min: number, max: number, extra: Extra = {}): Task => ({ do: 'work', time: [min, max], ...extra });

type Places = Pick<WorldBuild, 'spots' | 'paths'>;

function baker(): CastMember {
  const door = at(-4.9, 88.6);
  const step = at(-4.3, 89.7);
  const kerb = at(-3.8, 90.6);
  const window = at(-3.6, 91.1);
  return {
    id: 'baker',
    name: 'Baker Crumble',
    height: 1.45,
    speed: 0.75,
    home: door,
    heading: toward(door, at(0, 88.4)),
    mood: 'happy',
    look: { height: 1.45, roundness: 0.95, hat: 'baker', hatColor: '#EFE3C8', wrap: 'apron', wrapColor: '#D9C7A3', wrapAccent: '#B3262E', mittenColor: '#C98F4E', prop: 'broom' },
    routine: [
      // Out of the shop: a breath of cold air before the broom.
      stand(4, 6, { heading: toward(door, at(0, 88.4)), gestures: ['nod', 'think'] }),
      go(step),
      work(7, 9, { heading: toward(step, at(-2.4, 89.3)), sweep: 0.6, gestures: ['work'] }),
      go(kerb),
      work(6, 8, { heading: toward(kerb, at(-2.2, 90.1)), sweep: 0.6, gestures: ['work'] }),
      go(window),
      // Very proud of the window.
      stand(6, 8, { heading: toward(window, at(-5.6, 91.6)), look: [-5.6, 1.4, 91.6], gestures: ['think', 'nod', 'cheer'], mood: 'happy' }),
      go(step, door),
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
 * The lamplighter goes north up one side and south down the other, stepping over to each lamp. The world has
 * no lamp spots, so the posts are recognised by their colliders.
 */
function lamplighter(places: Places, colliders: WorldBuild['colliders'], obstacles: Obstacles): CastMember {
  const east = places.paths.get('row-east') ?? [[0, 0, 92], [0, 0, 32]];
  const west = places.paths.get('row-west') ?? [[-3, 0, 92], [-3, 0, 32]];
  const posts = colliders.flatMap((c) =>
    c.shape === 'cylinder' && c.radius > 0.15 && c.radius < 0.2 && c.halfHeight >= 1.4 ? [at(c.position[0], c.position[2])] : [],
  );
  const beside = (z: number) => (level(east, z).x + level(west, z).x) / 2;
  const onRow = posts.filter((post) => post.z > 30 && post.z < 95 && Math.abs(post.x - beside(post.z)) < 6);

  const routine: Task[] = [];
  let here = level(east, 76);
  const home = here;
  const walkSide = (path: readonly Vec3[], side: 1 | -1, start: number, end: number) => {
    const northward = start > end;
    const lamps = onRow
      .filter((post) => (post.x - beside(post.z)) * side > 0 && post.z < Math.max(start, end) && post.z > Math.min(start, end))
      .sort((a, b) => (northward ? b.z - a.z : a.z - b.z));
    for (const post of lamps) {
      const off = level(path, post.z);
      const gap = Math.hypot(off.x - post.x, off.z - post.z);
      const stop = at(post.x + ((off.x - post.x) / gap) * 0.8, post.z + ((off.z - post.z) / gap) * 0.8);
      if (!clear(obstacles, off, stop)) continue;
      routine.push(
        go(...between(path, here.z, off.z), off, stop),
        stand(3.5, 4.5, { heading: toward(stop, post), look: [post.x, 3.1, post.z], gestures: ['point', 'nod'], mood: 'curious' }),
        go(off),
      );
      here = off;
    }
    const last = level(path, end);
    routine.push(go(...between(path, here.z, end), last));
    here = last;
  };

  walkSide(east, 1, 76, 34);
  const north = level(west, 34);
  routine.push(go(north));
  here = north;
  walkSide(west, -1, 34, 91);
  const south = level(east, 91);
  routine.push(go(south));
  here = south;
  walkSide(east, 1, 91, 76);

  return {
    id: 'lamplighter',
    name: 'Wick the Lamplighter',
    height: 1.62,
    speed: 1.05,
    home,
    heading: Math.PI,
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
    height: 1.55,
    speed: 0.65,
    home: right,
    heading: toward(right, tree),
    mood: 'sad',
    look: { height: 1.55, roundness: 1, hat: 'tophat', hatColor: '#1F5B43', wrap: 'bowtie', wrapColor: '#B3262E', wrapAccent: '#E2B04A', mittenColor: '#5E7391' },
    routine: [
      stand(5, 7, { heading: toward(right, tree), look: [0, 22, 0], gestures: ['think'] }),
      go(across, left),
      stand(5, 7, { heading: toward(left, tree), look: [0, 24, 0], gestures: ['think', 'nod'] }),
      // Looking down the Row for somebody who could help.
      stand(3, 5, { heading: toward(left, at(0, 40)), gestures: ['think'], mood: 'curious' }),
      go(across, right),
    ],
  };
}

function pim(): CastMember {
  const place = at(-6.45, 14.15);
  const drift = at(-7.3, 15.3);
  const face = toward(place, SNOWPAL);
  return {
    id: 'pim',
    name: 'Pim',
    child: true,
    height: 0.92,
    speed: 1.2,
    home: place,
    heading: face,
    mood: 'happy',
    look: { height: 0.92, roundness: 0.55, hat: 'earmuffs', hatColor: '#5E7391', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#1F5B43', mittenColor: '#B3262E' },
    routine: [
      work(5, 7, { heading: face, look: [SNOWPAL.x, 0.6, SNOWPAL.z], gestures: ['work'] }),
      go(drift),
      work(1.6, 2, { heading: toward(drift, at(-8.2, 16.4)), gestures: ['pickup'] }),
      go(place),
      work(3, 4, { heading: face, look: [SNOWPAL.x, 0.6, SNOWPAL.z], gestures: ['work'] }),
      stand(3, 4, { heading: toward(place, at(-4.6, 14.25)), gestures: ['cheer', 'talk'] }),
    ],
  };
}

function dot(): CastMember {
  const place = at(-4.55, 14.3);
  const drift = at(-3.7, 15.5);
  const face = toward(place, SNOWPAL);
  return {
    id: 'dot',
    name: 'Dot',
    child: true,
    height: 0.82,
    speed: 1,
    home: place,
    heading: face,
    mood: 'curious',
    look: { height: 0.82, roundness: 0.8, hat: 'pompom', hatColor: '#B9695E', wrap: 'scarf', wrapColor: '#5E7391', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
    routine: [
      work(7, 10, { heading: face, look: [SNOWPAL.x, 0.55, SNOWPAL.z], gestures: ['work'] }),
      stand(3, 4, { heading: face, look: [SNOWPAL.x, 0.75, SNOWPAL.z], gestures: ['think'] }),
      go(drift),
      work(1.6, 2, { heading: toward(drift, at(-2.8, 16.6)), gestures: ['pickup'] }),
      go(place),
      stand(2.5, 3.5, { heading: face, gestures: ['cheer'], mood: 'happy' }),
    ],
  };
}

function cocoa(): CastMember {
  const stall = at(0.85, 79.7);
  const window = at(0.75, 82.1);
  const street = toward(stall, at(-2, 80));
  return {
    id: 'cocoa',
    name: 'Mrs. Nutmeg',
    height: 1.3,
    speed: 0.6,
    home: stall,
    heading: street,
    mood: 'happy',
    look: { height: 1.3, roundness: 0.85, hat: 'bonnet', hatColor: '#B9695E', wrap: 'shawl', wrapColor: '#6B3A4A', wrapAccent: '#EFE3C8', mittenColor: '#B3262E', prop: 'mug' },
    routine: [
      // Warming a mitten over the steaming mug.
      work(8, 11, { heading: street, gestures: ['work'] }),
      stand(4, 6, { heading: toward(stall, at(-2, 82.5)), gestures: ['wave', 'nod'] }),
      work(6, 8, { heading: street, gestures: ['work'] }),
      go(window),
      stand(3, 5, { heading: toward(window, at(3, 82.2)), look: [2.2, 1.4, 82.2], gestures: ['nod'] }),
      go(stall),
    ],
  };
}

function stroller(places: Places): CastMember {
  /** A shop window from the world, with where to stand if it has none. */
  const window = (id: string, x: number, z: number, heading: number, via: Point[]): Task[] => {
    const spot = places.spots.get(`row-shop-${id}`);
    const stop = spot ? at(spot.position[0], spot.position[2]) : at(x, z);
    const facing = spot?.facing ?? heading;
    const look: Vec3 = [stop.x + Math.sin(facing) * 1.5, 1.3, stop.z + Math.cos(facing) * 1.5];
    return [go(...via, stop), stand(5, 8, { heading: facing, look, gestures: ['think', 'nod'], mood: 'curious' })];
  };
  const home = at(0.4, 68.5);
  // Now and then up to the square, for chestnuts and a look at the tree.
  const { counter } = hut(places.spots);
  const stall = at(counter.x, counter.z);
  const north = [at(-0.7, 58.5), at(0, 50), at(0, 47.4), at(-0.4, 42), at(0.3, 37), at(-0.6, 31), at(-1.2, 27), at(-1.2, 24.1), at(-3.6, 24.1), at(-7, 23.2)];
  return {
    id: 'stroller',
    name: 'Mr. Thimble',
    height: 1.42,
    speed: 0.82,
    home,
    heading: Math.PI,
    greets: true,
    look: { height: 1.42, roundness: 0.45, hat: 'beret', hatColor: '#6A3E6E', wrap: 'scarf', wrapColor: '#3F7C76', wrapAccent: '#D9C7A3', mittenColor: '#3F7C76', prop: 'parcel' },
    routine: [
      ...window('guild', 3.26, 64.69, 1.35, [at(1.6, 66.3)]),
      ...window('gingerbread', 5.15, 52.27, 1.44, [at(2.3, 61), at(2.9, 57), at(3.4, 54)]),
      ...window('corner-west', -1.25, 46.87, 4.72, [at(3.6, 49), at(3.7, 43), at(2.8, 37.5), at(0.3, 37), at(-0.4, 42)]),
      // Round the handcart parked outside the sweet shop.
      ...window('chandler', -1.36, 53.46, 4.55, [at(0, 47.4), at(0, 50)]),
      ...window('toymaker', -5.33, 70.04, 4.59, [at(-0.7, 58.5), at(-2, 64.5), at(-3.4, 69)]),
      ...window('clockmaker', -5.34, 80.19, 4.76, [at(-4.1, 73), at(-4, 78)]),
      go(at(-3, 81.5), at(-0.9, 80.3)),
      stand(3, 4, { heading: toward(at(-0.9, 80.3), at(0.85, 79.7)), gestures: ['wave'], mood: 'happy' }),
      go(at(-0.6, 75), home),
      stand(3, 5, { heading: Math.PI, look: [0, 12, 0], gestures: ['think'], mood: 'curious' }),
      go(...north, stall),
      stand(35, 50, { heading: counter.facing, gestures: ['nod', 'talk', 'think'], mood: 'happy' }),
      go(...north.slice().reverse(), home),
    ],
  };
}

export function cast(places: Places, colliders: WorldBuild['colliders'], obstacles: Obstacles): CastMember[] {
  return [baker(), lamplighter(places, colliders, obstacles), mayor(), pim(), dot(), cocoa(), stroller(places), ...neighbours(places.spots)];
}
