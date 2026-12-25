import { Vector3, type Object3D } from 'three';
import { snowfolkImpactBone } from '../character';
import type { WorldBuild } from '../contracts';
import type { SnowballTarget, SnowballThrowing } from './snowballs';

interface Person { x: number; z: number; body?: Object3D }

/** The small ones, with targets to match. */
const CHILDREN: ReadonlySet<string> = new Set(['pim', 'dot', 'button', 'wren', 'tuck']);

/** Height and radius of the two balls a snowman is built of, and how far each centre is above its bone. */
const PARTS = [
  { height: 0.52, radius: 0.43, above: 0.21, head: false },
  { height: 1.01, radius: 0.36, above: 0.275, head: true },
] as const;

/**
 * Use the live roster so the colliders follow the poses the NPC system has placed. Where the roster
 * names the model, its own bones carry the targets: sitting, hopping or bowing all come out right,
 * and nobody still indoors can be hit. Without a model the person stands on the ground.
 */
export function trackSnowfolk(
  thrower: Pick<SnowballThrowing, 'addTarget'>,
  roster: ReadonlyMap<string, Person>,
  groundHeight: WorldBuild['groundHeight'],
): () => void {
  const targets: { person: Person; target: SnowballTarget; bone?: Object3D; height: number; above: number }[] = [];
  const place = ({ person, target, bone, height, above }: (typeof targets)[number]) => {
    if (bone) {
      bone.updateWorldMatrix(true, false);
      bone.localToWorld(target.position.set(0, above, 0));
    } else if (target.position.x !== person.x || target.position.z !== person.z) {
      target.position.set(person.x, groundHeight(person.x, person.z) + height, person.z);
    }
  };
  for (const [id, person] of roster) {
    const scale = CHILDREN.has(id) ? 0.72 : 1;
    for (const { height, radius, above, head } of PARTS) {
      const bone = person.body && snowfolkImpactBone(person.body, head);
      const target = { id, position: new Vector3(NaN), previous: new Vector3(), radius: radius * scale,
        active: !person.body || person.body.parent !== null, anchor: bone };
      const entry = { person, target, bone, height: height * scale, above };
      place(entry);
      target.previous.copy(target.position);
      thrower.addTarget(target);
      targets.push(entry);
    }
  }
  return () => {
    for (const entry of targets) {
      const { person, target } = entry;
      const there = !person.body || person.body.parent !== null;
      const appeared = there && !target.active;
      target.active = there;
      if (!there) continue;
      target.previous!.copy(target.position);
      place(entry);
      // Someone stepping out of a door did not sweep there across the city.
      if (appeared) target.previous!.copy(target.position);
    }
  };
}
