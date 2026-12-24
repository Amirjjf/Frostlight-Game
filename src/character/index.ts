import { Group, Mesh, SphereGeometry } from 'three';
import type { MaterialLibrary, Snowfolk, SnowfolkLook } from '../contracts';
export { PIP } from './looks';

// Placeholder body, replaced by task C1.
export function createSnowfolk(materials: MaterialLibrary, _look: SnowfolkLook): Snowfolk {
  const root = new Group();
  for (const [radius, y] of [[0.42, 0.36], [0.32, 0.92]] as const) {
    const ball = new Mesh(new SphereGeometry(radius, 32, 24), materials.surface('snow'));
    ball.position.y = y;
    ball.castShadow = true;
    root.add(ball);
  }
  return { root, setMotion() {}, play() {}, setMood() {}, lookAt() {}, setLook() {}, update() {}, dispose() {} };
}
