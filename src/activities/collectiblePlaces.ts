import type { Vector3 } from 'three';
import type { DistrictId, GameEvents, Vec3, WorldBuild } from '../contracts';
import { middleEast } from '../world/lakePlan';
import { rim } from '../world/hillPlan';

type Pickup = GameEvents['item:collected'];
type Approach = readonly [dx: number, dz: number, jump?: true];

export interface CollectiblePlace {
  readonly pickup: Pickup;
  readonly district: DistrictId;
  /** Bottom of the model before its hover animation. */
  readonly base: Vec3;
  /** A point on the path from which Pip can approach the item. */
  readonly approach: Approach;
}

interface Placement {
  /** Override the world spot where a prop or quest needs the original space. */
  at?: readonly [x: number, z: number];
  support?: number;
  district?: DistrictId;
}

// Keep the path items in the cleared width if the market-to-lake route moves.
function pathSide(metres: number, offset: number): readonly [number, number] {
  const { x, z, dx, dz } = middleEast(metres);
  return [x - dz * offset, z + dx * offset];
}

// Approaches are local offsets into free space. Positive Z is south.
const presents: readonly (readonly [Approach, Placement?])[] = [
  [[-1.4, 1.4, true], { at: [16.6, 69.4], support: 1.15 }], // Snow-capped woodpile in the Row's courtyard.
  [[2, 0]],
  [[2, 0]],
  [[1, -2]],
  [[-2, 0]],
  [[-2, 0]],
  [[-2, 0], { at: [80, 14.6] }], // Behind the sweets stall, clear of the range.
  [[0, 2], { at: [91.2, -15.85] }],
  [[-2, 0], { at: pathSide(37, 0.9), district: 'lake' }],
  [[0, -2]],
  [[1, 2], { at: rim(167, 10.4) }], // A quiet pocket behind the observatory.
  [[0, -2]],
];

const candy: readonly (readonly [Approach, Placement?])[] = [
  [[-2, 0]], [[2, 0]], [[0, -2]], [[-2, 0], { at: [1.55, 64] }], [[0, 2]], [[0, 2]],
  [[0, 2]], [[1, -2]], [[0, -2]], [[2, 0]], [[0, 2]], [[-2, 0]],
  [[-2, 0]], [[-2, 0]], [[-2, 0]], [[-2, 0]], [[-2, 0]], [[0, 2]], [[-1, -2]],
  [[0, 2], { at: rim(40, 8.6), district: 'hill' }],
  [[0, -2], { at: pathSide(15, -1.55) }], [[0, 2], { at: pathSide(56, 1.65) }],
  [[2, 0]], [[0, -2]], [[2, 0]],
  [[-1.4, -1.8], { at: [-90.7, -57.45] }], [[2, 0]], [[2, 0]], [[2, 0]], [[2, 0]],
];

export function collectiblePlaces(world: Pick<WorldBuild, 'spots' | 'groundHeight'>): CollectiblePlace[] {
  const places: CollectiblePlace[] = [];
  function add(kind: Pickup['kind'], index: number, approach: Approach, placement?: Placement) {
    const id = `${kind}.${String(index + 1).padStart(2, '0')}`;
    const spot = world.spots.get(id);
    if (!spot) return; // Isolated controller courses only supply the start and their own props.
    const [x, z] = placement?.at ?? [spot.position[0], spot.position[2]];
    const support = placement?.support ?? world.groundHeight(x, z);
    const hover = kind === 'present' ? 0.19 : 0.14;
    places.push({ pickup: { kind, id }, district: placement?.district ?? spot.district, base: [x, support + hover, z], approach });
  }
  presents.forEach(([approach, placement], index) => add('present', index, approach, placement));
  candy.forEach(([approach, placement], index) => add('candy', index, approach, placement));
  return places;
}

/** Test the middle of the object against the vertical segment of Pip's capsule. */
export function touchesCollectible(place: CollectiblePlace, feet: Vector3, height: number, radius: number): boolean {
  const [x, y, z] = place.base;
  const mid = y + (place.pickup.kind === 'present' ? 0.28 : 0.54);
  const gap = Math.max(0, feet.y + radius - mid, mid - (feet.y + height - radius));
  const reach = radius + 0.23;
  return (feet.x - x) ** 2 + (feet.z - z) ** 2 + gap * gap <= reach * reach;
}
