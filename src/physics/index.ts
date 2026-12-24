import type { PhysicsWorld } from '../contracts';

// Placeholder physics, replaced by task P1.
export async function createPhysics(): Promise<PhysicsWorld> {
  return { addColliders: () => () => {}, addTrigger: () => () => {}, raycast: () => null, update() {}, dispose() {} };
}
