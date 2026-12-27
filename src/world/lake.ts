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
  root.add(smoke.mesh, steam(clock, bake.vents, seeded(848)));
  return { root, update(time: number) {
    clock.time.value = time;
    smoke.update(time);
  } };
}
