import type { Scene } from 'three';
import type { FinaleShow } from '../contracts';
import { createFinaleShow } from '../render/finale';

export function createShow(scene: Scene): FinaleShow {
  // Attach even the hidden effects before core's compileAsync traverses the scene.
  const show = createFinaleShow(scene);
  scene.add(show.root);
  return show;
}
