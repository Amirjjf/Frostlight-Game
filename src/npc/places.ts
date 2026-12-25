/** Where the errands happen, and the few words their scripts are written with. */
import type { ColliderDesc, Gesture, Vec3 } from '../contracts';
import { SEAT_HEIGHT } from './props/sizes';
import type { Errand, Fidget, Task } from './folk';
import { headingTo, type Point } from './steering';

export const at = (x: number, z: number): Point => ({ x, z });
export const toward = (from: Point, to: Point) => headingTo(from.x, from.z, to.x, to.z);
/** Something to look at, `height` above the ground there. */
export const eye = (point: Point, height: number): Vec3 => [point.x, height, point.z];
/** High in the north, where the lights move. */
export const AURORA: Vec3 = [-6, 34, -70];

export const go = (...points: Point[]): Task => ({ go: points });
export const carry = (errand: Errand, ...points: Point[]): Task => ({ go: points, ...errand });

type Stay = Extract<Task, { do: string }>;
type Extra = Omit<Stay, 'do' | 'time'>;
export const stay = (min: number, max: number, extra: Extra = {}): Task => ({ do: 'stand', time: [min, max], ...extra });
export const busy = (min: number, max: number, extra: Extra = {}): Task => ({ do: 'work', time: [min, max], ...extra });
export const gestures = (...list: Gesture[]) => list;

/** What people do while they wait: warm their mittens, look about, hop. */
export const WARMING: readonly Fidget[] = [{ pose: 'clap' }, { turn: 0.6, gesture: 'think' }, { hop: true }, { turn: -0.5, gesture: 'nod' }];
/** The same for somebody whose hands are spoken for. */
export const LOOKING: readonly Fidget[] = [{ turn: 0.45, gesture: 'think' }, { hop: true }, { turn: -0.45, gesture: 'nod' }, { gesture: 'talk' }];
/** A child cannot stand still at all. */
export const CHILD: readonly Fidget[] = [{ hop: true }, { turn: 0.8, gesture: 'point' }, { pose: 'clap', hop: true }, { turn: -0.8, gesture: 'cheer' }];
/** Down behind a snow wall: patting, with a peep to either side. */
export const PEEKING: readonly Fidget[] = [{ gesture: 'work' }, { turn: 0.5 }, { gesture: 'work' }, { turn: -0.5 }];

/** The stand the baker fills, out in front of the bakery. */
export const BREAD_STAND = at(-2.65, 86.6);
/** The little snowman the children have built. */
export const SNOWPAL = { x: -5.5, z: 13.8, radius: 0.34 } as const;
/** The one they are building now. */
export const SNOWMAN = at(-3.4, 12.4);
export const FIR = at(-3.27, 65.45);
export const BAUBLE_BOX = at(-2.75, 67.15);
/** The two snow walls, each between a child and the other side. */
export const WALLS = [at(3.6, 15.5), at(6.0, 13.5)] as const;
/** Turn of both walls, to stand across the line between the two children. */
export const WALL_TURN = 0.695;
export const FIGHTERS = [at(3.0, 16.0), at(6.6, 13.0)] as const;
export const DANCE_FLOOR = at(-0.9, 17.2);
export const SLEDGE_SEAT = SEAT_HEIGHT;
/** The door a parcel is for: inside it, on the step, and where the courier waits. */
export const PARCEL_DOOR = at(4.6, 62.26);
export const PARCEL_STEP = at(3.85, 62.1);
export const PARCEL_POST = at(2.85, 61.9);
/** Where the shoveller stands for each stretch, working from the lamplighter's side out to the street. */
export const PATH = [at(2.15, 86.1), at(1.65, 86.1), at(1.15, 86.1), at(0.65, 86.1)] as const;
/** Where the shovelled snow is thrown. */
export const HEAP = at(1.55, 85.25);

/** What stands in the way among the things the errands use. */
export const SOLIDS: readonly ColliderDesc[] = [
  { shape: 'cylinder', position: [SNOWPAL.x, 0.5, SNOWPAL.z], radius: SNOWPAL.radius, halfHeight: 0.5 },
  { shape: 'cylinder', position: [SNOWMAN.x, 0.5, SNOWMAN.z], radius: 0.32, halfHeight: 0.5 },
  { shape: 'cylinder', position: [BREAD_STAND.x, 0.4, BREAD_STAND.z], radius: 0.38, halfHeight: 0.4 },
  { shape: 'cylinder', position: [FIR.x, 0.9, FIR.z], radius: 0.55, halfHeight: 0.9 },
  ...WALLS.map((wall): ColliderDesc => ({ shape: 'box', position: [wall.x, 0.28, wall.z], halfSize: [0.14, 0.28, 0.6], rotationY: WALL_TURN })),
];
