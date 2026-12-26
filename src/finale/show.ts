/**
 * The one place that chooses what the ending looks like. To use the real star and lights, call
 * `createFinaleShow` of `src/render/finale.ts` here and delete `standIn.ts`.
 */
import type { Scene } from 'three';
import type { FinaleShow } from '../contracts';
import { createStandInShow } from './standIn';

export function createShow(scene: Scene): FinaleShow {
  const show = createStandInShow();
  scene.add(show.root);
  return show;
}
