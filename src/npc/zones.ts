/**
 * The districts beside the square, Merry Market to the east and Lantern Lane to the west, only see Gingerbread Row and
 * Star Square through an arch each, and Mirror Lake lies behind the town at the end of its own path. Whoever is on the
 * far side of such a wall from the camera is neither drawn nor, unless they are on the way over, updated, so the people
 * of one part cost nothing in another. The camera goes where Pip goes; taking the camera rather than Pip also gets the
 * fixed views right.
 */
export type Zone = 'row' | 'square' | 'market' | 'lane' | 'lake';

/** The two ends of each passage and its walls, as the world's `sight` has them. From higher than `highUp` the roofs are below. */
const EAST_ARCH = { ends: [33.7, 40.3], left: -2.75, right: 1.95, highUp: 6 } as const;
const WEST_ARCH = { ends: [-33.5, -40.3], left: -2.35, right: 2.35, highUp: 9 } as const;
/** Half a body, so that nobody pops in at the edge of the opening. */
const MARGIN = 0.6;
const EAST = (EAST_ARCH.ends[0] + EAST_ARCH.ends[1]) / 2;
const WEST = (WEST_ARCH.ends[0] + WEST_ARCH.ends[1]) / 2;
/** The Row begins here, and a camera is only in it a few steps further on. */
const ROW = 31, DOWN_THE_ROW = 34;

/** Mirror Lake lies north of the town's last houses, and the way there leaves the market northwards. */
const isLake = (x: number, z: number) => z < -50 || (x > EAST && z < -24);
/** Where that way leaves the market. From about here each side still sees a little of the other. */
const MOUTH = { x: 85, z: -21, reach: 16 } as const;

export const zoneOf = (x: number, z: number): Zone => (isLake(x, z) ? 'lake' : x > EAST ? 'market' : x < WEST ? 'lane' : z > ROW ? 'row' : 'square');

export const viewerZone = (eye: { x: number; z: number }): Zone =>
  isLake(eye.x, eye.z) ? 'lake' : eye.x > EAST ? 'market' : eye.x < WEST ? 'lane' : eye.z > DOWN_THE_ROW ? 'row' : 'square';

/** True when the line from the eye to the point passes the arch inside its walls. */
function throughArch({ ends, left, right }: typeof EAST_ARCH | typeof WEST_ARCH, eye: { x: number; z: number }, x: number, z: number): boolean {
  for (let end = 0; end < 2; end++) {
    const plane = ends[end]!;
    // Only the ends that lie between the two count: under the vault one of them is behind.
    if ((eye.x - plane) * (x - plane) >= 0) continue;
    const at = eye.z + ((z - eye.z) * (plane - eye.x)) / (x - eye.x);
    if (at < left - MARGIN || at > right + MARGIN) return false;
  }
  return true;
}

/** -1 in the lane, 1 in the market, 0 between the two arches. */
const sideOf = (x: number) => (x > EAST ? 1 : x < WEST ? -1 : 0);

/** Whether the walls between the parts leave somebody at `x`, `z` in the picture. Distance is judged elsewhere. */
export function inPicture(x: number, z: number, eye: { x: number; y: number; z: number }): boolean {
  const onLake = isLake(x, z);
  if (onLake !== isLake(eye.x, eye.z)) {
    const near = (atX: number, atZ: number, reach: number) => Math.hypot(atX - MOUTH.x, atZ - MOUTH.z) < reach;
    return near(eye.x, eye.z, MOUTH.reach) && near(x, z, MOUTH.reach * 2);
  }
  if (onLake) return true;
  const theirs = sideOf(x), mine = sideOf(eye.x);
  if (theirs === mine) return true;
  // The market and the lane have the whole square between them.
  if (theirs && mine) return false;
  const arch = (theirs || mine) > 0 ? EAST_ARCH : WEST_ARCH;
  if (eye.y > arch.highUp) return mine !== 0;
  return viewerZone(eye) !== 'row' && zoneOf(x, z) !== 'row' && throughArch(arch, eye, x, z);
}

/**
 * Whether somebody may rest: out of the picture and nothing to be on time for. The Row, the market and the lane never
 * have anything to do with each other. Those who `roam` between square and market carry on while Pip is near either.
 */
export function mayRest(x: number, z: number, eye: { x: number; y: number; z: number }, roams: boolean): boolean {
  if (inPicture(x, z, eye)) return false;
  const theirs = zoneOf(x, z), mine = viewerZone(eye);
  return !roams || theirs === 'row' || mine === 'row' || mine === 'lane' || mine === 'lake';
}
