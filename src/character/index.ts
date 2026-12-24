import { Group } from 'three';
import type { MaterialLibrary, Snowfolk, SnowfolkLook } from '../contracts';
import { Movement } from './movement';
import { makeModel } from './model';
export { PIP } from './looks';

/** Choose 'npc' at construction for the shared lower-poly wardrobe. */
export function createSnowfolk(library: MaterialLibrary, look: SnowfolkLook, detail: 'hero' | 'npc' = 'hero'): Snowfolk {
  const root = new Group();
  root.name = detail === 'hero' ? 'Pip' : 'Snowfolk';
  let model = makeModel(library, look, detail === 'npc');
  root.add(model.group);
  const movement = new Movement();
  let current = look;
  let disposed = false;
  function update(dt: number, time: number) {
    movement.update(root, model.rig, current, dt, time);
  }
  update(0, 0);
  return {
    root,
    setMotion(motion) { movement.motion = motion; },
    play(gesture) { movement.play(gesture); },
    setMood(mood) { movement.expression.mood = mood; },
    lookAt(target) { movement.target = target; },
    setLook(next) {
      const previous = model;
      current = next;
      model = makeModel(library, next, detail === 'npc');
      previous.dispose();
      root.add(model.group);
      update(0, 0);
    },
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      model.dispose();
    },
  };
}
