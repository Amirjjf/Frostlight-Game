/**
 * The city has two halves that only see each other through the arch: Gingerbread Row with Star Square, and Merry
 * Market. Whoever is on the far side of that wall from the camera is neither drawn nor, unless they are on the way
 * over, updated, so the people of one half cost nothing in the other. The camera goes where Pip goes; taking the
 * camera rather than Pip also gets the fixed views right.
 */
export type Zone = 'row' | 'square' | 'market';

/** The two ends of the passage and its walls, as the world's `sight` has them. */
const WEST = 33.7, EAST = 40.3, LEFT = -2.75, RIGHT = 1.95;
/** Half a body, so that nobody pops in at the edge of the opening. */
const MARGIN = 0.6;
/** From higher than this the arch shows nothing of the other side. */
const HIGH_UP = 6;
const MIDWAY = (WEST + EAST) / 2;
/** The Row begins here, and a camera is only in it a few steps further on. */
const ROW = 31, DOWN_THE_ROW = 34;

export const zoneOf = (x: number, z: number): Zone => (x > MIDWAY ? 'market' : z > ROW ? 'row' : 'square');

export const viewerZone = (eye: { x: number; z: number }): Zone => (eye.x > MIDWAY ? 'market' : eye.z > DOWN_THE_ROW ? 'row' : 'square');

/** True when the line from the eye to the point passes the arch inside its walls. */
function throughArch(eye: { x: number; z: number }, x: number, z: number): boolean {
  for (let end = 0; end < 2; end++) {
    const plane = end ? EAST : WEST;
    // Only the ends that lie between the two count: under the vault one of them is behind.
    if ((eye.x - plane) * (x - plane) >= 0) continue;
    const at = eye.z + ((z - eye.z) * (plane - eye.x)) / (x - eye.x);
    if (at < LEFT - MARGIN || at > RIGHT + MARGIN) return false;
  }
  return true;
}

/** Whether the wall between the halves leaves somebody at `x`, `z` in the picture. Distance is judged elsewhere. */
export function inPicture(x: number, z: number, eye: { x: number; y: number; z: number }): boolean {
  const far = x > MIDWAY, here = eye.x > MIDWAY;
  if (far === here) return true;
  if (eye.y > HIGH_UP) return here;
  return viewerZone(eye) !== 'row' && zoneOf(x, z) !== 'row' && throughArch(eye, x, z);
}

/**
 * Whether somebody may rest: out of the picture and nothing to be on time for. The Row and the market never have
 * anything to do with each other. Those who `roam` between square and market carry on while Pip is near either.
 */
export function mayRest(x: number, z: number, eye: { x: number; y: number; z: number }, roams: boolean): boolean {
  if (inPicture(x, z, eye)) return false;
  const theirs = zoneOf(x, z), mine = viewerZone(eye);
  return !roams || theirs === 'row' || mine === 'row';
}
