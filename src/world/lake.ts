import type { WorldInput } from '../contracts';
import { buildLake } from './districts/lake';
import { districtWorker } from './districtWorker';
import { steam } from './interiors/steam';
import { seeded } from './kit/math';
import { raise } from './kit/scene';
import { createSmoke } from './parts/smoke';
import type { WorldData } from './site';

export const requestLake = districtWorker(
  () => new Worker(new URL('./lake.worker.ts', import.meta.url), { type: 'module' }), buildLake,
);

export function raiseLake(bake: ReturnType<typeof buildLake>, data: WorldData, { materials, lights }: WorldInput) {
  const root = raise(materials, bake.town);
  root.name = 'lake';
  const clock = { time: { value: 0 } };
  const smoke = createSmoke(bake.smoke, seeded(847).next, lights);
  root.add(smoke.mesh, steam(clock, bake.vents, seeded(848)));
  for (const lamp of bake.lamps) lights.addLamp(lamp);
  for (const spot of bake.spots) data.spots.set(spot.id, spot);
  for (const [name, points] of bake.paths) data.paths.set(name, points);
  data.views.set('lake-shore', { position: [54, 14, -151], target: [11, 6.4, -95], fov: 46 });
  data.views.set('lake-ice', { position: [23, 1.15, -107], target: [-8, 3.2, -89], fov: 52 });
  data.views.set('lake-boathouse', { position: [-9, 3.8, -104.7], target: [-22, 3.3, -91], fov: 38 });
  data.views.set('lake-wide', { position: [17, 47, -51], target: [10, 0, -97], fov: 62 });
  return { root, update(time: number) {
    clock.time.value = time;
    smoke.update(time);
  } };
}
