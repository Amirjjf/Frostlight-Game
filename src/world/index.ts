import type { Vec3, WorldBuild, WorldInput } from '../contracts';
import { buildRow } from './districts/row';
import { buildSkyline } from './districts/skyline';
import { buildSquare } from './districts/square';
import { Dice, steps } from './kit/math';
import { Assembly } from './kit/scene';
import { ALLEY, districtAt, groundHeight, groundKind, houseColliders, STREET, streetX } from './layout';
import { outerGround } from './parts/ground';
import { DETAIL, Site, WorldData } from './site';

export async function buildWorld({ materials, lights, quality, random }: WorldInput): Promise<WorldBuild> {
  const data = new WorldData();
  const assembly = new Assembly();
  const detail = DETAIL[quality];
  const site = (district: 'row' | 'square', chunk: string, stream: string) => new Site(assembly, data, district, chunk, new Dice(random(stream)), detail);

  data.colliders.push({ shape: 'box', position: [0, -0.5, 15], halfSize: [110, 0.5, 115] }, ...houseColliders(), ...borders());
  data.spot('start', 0, 88, Math.PI, 'row');

  outerGround(site('row', 'outer', 'world:outer'));
  buildRow(site('row', 'row-mid', 'world:row'));
  buildSquare(site('square', 'square-ground', 'world:square'));
  buildSkyline(site('row', 'skyline-south','world:skyline'));
  walks(data);
  cameras(data);

  // NPCs and collectibles stand on the visible snow, not on the flat collider.
  for (const [id, spot] of data.spots) {
    const [x, , z] = spot.position;
    data.spots.set(id, { ...spot, position: [x, groundHeight(x, z), z] });
  }
  const root = assembly.finish(materials, { min: [-46, -0.6, -44], max: [46, 30, 101] });
  root.name = 'world';
  for (const lamp of data.lamps) lights.addLamp(lamp);

  return { root, colliders: data.colliders, spots: data.spots, paths: data.paths, views: data.views, groundHeight, groundKind, districtAt, update() {} };
}

/** Garden walls that close the gaps beside the gate and between the Row and the plaza. */
function borders(): { shape: 'box'; position: Vec3; halfSize: Vec3 }[] {
  return [
    { shape: 'box', position: [-7.4, 2, 95.4], halfSize: [1.6, 2, 1.4] },
    { shape: 'box', position: [7.4, 2, 95.4], halfSize: [1.6, 2, 1.4] },
    { shape: 'box', position: [-7.6, 2, 40.6], halfSize: [1.9, 2, 1.2] },
    { shape: 'box', position: [7.4, 2, 40.4], halfSize: [1.9, 2, 1.0] },
  ];
}

function walks(data: WorldData): void {
  const on = (x: number, z: number): Vec3 => [x, groundHeight(x, z), z];
  const along = (offset: number) => steps(92, STREET.north + 2, 3).map((z) => on(streetX(z) + offset, z));
  data.paths.set('row-west', along(-1.7));
  data.paths.set('row-east', along(1.7));
  data.paths.set('row-court', [on(streetX(ALLEY.z) + 1.7, ALLEY.z), on(7, ALLEY.z), on(11, ALLEY.z + 0.2), on(15.5, ALLEY.z), on(18.4, 73.2), on(21, 72.6), on(22.8, 74.4), on(21.2, 78.6), on(17.4, 78.4), on(15.5, ALLEY.z)]);
  const ring = (r: number) => Array.from({ length: 33 }, (_, i) => on(Math.sin((i / 32) * Math.PI * 2) * r, Math.cos((i / 32) * Math.PI * 2) * r));
  data.paths.set('square-ring', ring(9.6));
  data.paths.set('square-outer', ring(17));
}

function cameras(data: WorldData): void {
  const view = (name: string, position: Vec3, target: Vec3, fov?: number) => data.views.set(name, fov === undefined ? { position, target } : { position, target, fov });
  view('menu', [2.0, 1.55, 93.0], [-0.9, 3.5, 70], 46);
  view('row-start', [0.3, 2.3, 92.4], [-0.4, 3.9, 60], 50);
  view('row-mid', [1.6, 1.9, 69.5], [0.4, 4.4, 40], 50);
  view('row-shopfront', [-3.1, 1.6, 90.6], [-5.6, 1.45, 90.0], 58);
  view('row-back', [1.2, 2.1, 60], [-0.6, 4.6, 92], 50);
  view('row-roofs', [1.0, 18.5, 97.5], [-0.6, 1.5, 62], 56);
  view('row-court', [15.4, 2.0, 75.0], [21.6, 1.7, 76.2], 62);
  view('square-south', [0.6, 2.2, 29.5], [0, 8.6, 0], 58);
  view('square-tree-up', [5.4, 1.4, 10.6], [0.2, 11.5, 0], 66);
  view('square-wide', [-21, 9.5, 24], [3, 6.8, -5], 58);
}
