import type { Vec3, WorldBuild } from '../contracts';
import type { RangeRounds } from './range-rules';

/** Targets stand in front of the fort and face across the rope toward Pip. */
export function marketRounds(world: Pick<WorldBuild, 'groundHeight'>, origin: Vec3): RangeRounds {
  const at = (east: number, along: number): Vec3 => {
    const x = origin[0] + east, z = origin[2] + along;
    return [x, world.groundHeight(x, z), z];
  };
  return [
    { seconds: 12, targets: [{ kind: 'standing', position: at(6.7, -1.65) }, { kind: 'standing', position: at(7.85, 1.65) }] },
    { seconds: 13, targets: [{ kind: 'moving', position: at(7, -1.65), travel: [0, 0, 1.35] },
      { kind: 'moving', position: at(8.15, 2.15), travel: [0, 0, -0.95], period: 5.6 }] },
    { seconds: 14, targets: [{ kind: 'surprise', position: at(6.6, -2.65), delay: 0.8 },
      { kind: 'surprise', position: at(7.65, 0), delay: 2 },
      { kind: 'surprise', position: at(8.15, 2.75), delay: 3.2 }] },
  ];
}
