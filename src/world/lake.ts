import { Box3, Sphere, Vector3 } from 'three';
import type { LightDirector, MaterialLibrary } from '../contracts';
import { buildLake } from './districts/lake';
import { steam } from './interiors/steam';
import { seeded } from './kit/math';
import { raising } from './kit/scene';
import { createSmoke } from './parts/smoke';
import { workshop } from './workshop';

export const requestLake = workshop('lake', () => new Worker(new URL('./lake.worker.ts', import.meta.url), { type: 'module' }), buildLake);

export function* raiseLake(bake: ReturnType<typeof buildLake>, { materials, lights }: { materials: MaterialLibrary; lights: Pick<LightDirector, 'getRestoration'> }) {
  const root = yield* raising(materials, bake.town);
  root.name = 'lake';
  const clock = { time: { value: 0 } };
  const smoke = createSmoke(bake.smoke, seeded(847).next, lights);
  const air = steam(clock, bake.vents, seeded(848));
  // Indoor steam is always drawn. Outdoors only the cocoa hatch needs it.
  const bounds = new Box3().setFromPoints(bake.vents.map(({ position }) => new Vector3(...position))).expandByScalar(2);
  air.geometry.boundingBox = bounds;
  air.geometry.boundingSphere = bounds.getBoundingSphere(new Sphere());
  air.frustumCulled = true;
  root.add(smoke.mesh, air);
  return { root, update(time: number) {
    clock.time.value = time;
    smoke.update(time);
  } };
}
