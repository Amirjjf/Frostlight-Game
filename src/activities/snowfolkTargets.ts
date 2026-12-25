import { Vector3, type Scene } from 'three';
import { snowfolkImpactBone } from '../character';
import type { WorldBuild } from '../contracts';
import type { SnowballTarget, SnowballThrowing } from './snowballs';

/** Use the live roster so the colliders follow the poses the NPC system has placed. */
export function trackSnowfolk(
  thrower: SnowballThrowing,
  roster: ReadonlyMap<string, { x: number; z: number }>,
  groundHeight: WorldBuild['groundHeight'],
  scene?: Scene,
): () => void {
  const targets: { person: { x: number; z: number }; target: SnowballTarget; height: number }[] = [];
  for (const [id, person] of roster) {
    const scale = id === 'pim' || id === 'dot' ? 0.72 : 1;
    // NPCs have already placed their models at the roster positions. Match
    // once, before they can start walking, and carry the snow on a posed bone.
    const root = scene?.children.find(node => node.position.x === person.x && node.position.z === person.z
      && snowfolkImpactBone(node, false));
    for (const [height, radius] of [[0.52, 0.43], [1.01, 0.36]]) {
      const y = height * scale;
      const position = new Vector3(person.x, groundHeight(person.x, person.z) + y, person.z);
      const target = { id, position, previous: position.clone(), radius: radius * scale, active: true,
        anchor: root && snowfolkImpactBone(root, height > 0.8) };
      thrower.addTarget(target);
      targets.push({ person, target, height: y });
    }
  }
  return () => {
    for (const { person, target, height } of targets) {
      target.previous!.copy(target.position);
      if (target.position.x !== person.x || target.position.z !== person.z) {
        target.position.set(person.x, groundHeight(person.x, person.z) + height, person.z);
      }
    }
  };
}
