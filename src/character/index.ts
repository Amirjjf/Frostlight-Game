import { Group, type Object3D, type Vector3 } from 'three';
import type { MaterialLibrary, Snowfolk, SnowfolkLook } from '../contracts';
import { Movement } from './movement';
import { makeModel } from './model';
import { Meltwater } from './meltwater';
import { clamp } from './sculpt';
import { WinterMaterials } from '../render/materials';
export { PIP } from './looks';

const impactBones = new WeakMap<Object3D, (head: boolean) => Object3D>();

export function snowfolkImpactBone(root: Object3D, head: boolean): Object3D | undefined {
  return impactBones.get(root)?.(head);
}

/** Choose 'npc' at construction for the shared lower-poly wardrobe. */
export function createSnowfolk(library: MaterialLibrary, look: SnowfolkLook, detail: 'hero' | 'npc' = 'hero') {
  const root = new Group();
  root.name = detail === 'hero' ? 'Pip' : 'Snowfolk';
  let model = makeModel(library, look, detail === 'npc');
  root.add(model.group);
  const movement = new Movement();
  const hearth = library instanceof WinterMaterials ? library.hearth : null;
  const water = detail === 'hero' ? new Meltwater(root) : null;
  if (detail === 'npc') impactBones.set(root, head => model.rig.bones[head ? model.rig.head : model.rig.chest]);
  let current = look;
  let disposed = false;
  let timeNow = 0;
  function update(dt: number, time: number) {
    timeNow = time;
    movement.indoors = !!hearth?.value.w;
    movement.update(root, model.rig, current, dt, time);
    if (water && model.wetness) {
      model.wetness.value = movement.melt;
      water.update(model.rig, movement.melt, movement.motion, dt, time);
    }
  }
  update(0, 0);
  return {
    root,
    setMelt(amount: number) {
      if (water) movement.melt = clamp(amount);
    },
    setMotion(motion) { movement.motion = motion; },
    play(gesture) { movement.play(gesture); },
    setMood(mood) { movement.expression.mood = mood; },
    lookAt(target) { movement.target = target; },
    poseSnowball(weight: number, stroke: number) {
      movement.throwWeight = weight;
      movement.throwStroke = stroke;
      movement.update(root, model.rig, current, 0, timeNow);
    },
    snowballHand(out: Vector3, predictRelease = false) {
      const hand = model.rig.bones[model.rig.snowball];
      if (!predictRelease) return hand.getWorldPosition(out);
      const weight = movement.throwWeight, stroke = movement.throwStroke;
      movement.throwWeight = 1;
      movement.throwStroke = 0.5;
      movement.update(root, model.rig, current, 0, timeNow);
      hand.getWorldPosition(out);
      movement.throwWeight = weight;
      movement.throwStroke = stroke;
      movement.update(root, model.rig, current, 0, timeNow);
      return out;
    },
    setLook(next) {
      const previous = model;
      current = next;
      model = makeModel(library, next, detail === 'npc');
      previous.dispose();
      root.add(model.group);
      if (water) root.add(water.mesh);
      update(0, 0);
    },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      impactBones.delete(root);
      root.removeFromParent();
      water?.dispose();
      model.dispose();
    },
  } satisfies Snowfolk & {
    poseSnowball(weight: number, stroke: number): void;
    snowballHand(out: Vector3, predictRelease?: boolean): Vector3;
  };
}
