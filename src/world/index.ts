import type { Vec3, WorldBuild, WorldInput } from '../contracts';
import { festiveRow, festiveSquare } from './districts/festive';
import { rowLights, squareLights } from './districts/lightGarden';
import { buildRow } from './districts/row';
import { buildSkyline } from './districts/skyline';
import { buildSquare } from './districts/square';
import { Dice, steps } from './kit/math';
import type { DetailBake } from './kit/detailBake';
import { Assembly } from './kit/scene';
import { Wash } from './kit/wash';
import { ALLEY, districtAt, doorCollider, hallFloor, houseColliders, inHall, LOTS, STREET, streetX } from './layout';
import { createDoors } from './parts/door';
import { outerGround } from './parts/ground';
import { createSmoke } from './parts/smoke';
import { buildInteriors, roomAt } from './interiors';
import { raiseMarket, requestMarket } from './market';
import { AfterSight, Sight, Upload } from './sight';
import { DETAIL, Site, WorldData } from './site';
import { groundHeight, groundKind } from './terrain';

export async function buildWorld({ materials, lights, quality, random }: WorldInput, detailBake?: DetailBake): Promise<WorldBuild> {
  const data = new WorldData();
  const assembly = new Assembly();
  const detail = DETAIL[quality];
  const market = await requestMarket(detail);
  const site = (district: 'row' | 'square', chunk: string, stream: string) => new Site(assembly, data, district, chunk, new Dice(random(stream)), detail);

  data.colliders.push({ shape: 'box', position: [0, -0.5, 15], halfSize: [110, 0.5, 115] }, ...houseColliders(), ...borders());
  data.spot('start', 0, 88, Math.PI, 'row');

  outerGround(site('row', 'outer', 'world:outer'));
  buildRow(site('row', 'row-mid', 'world:row'));
  buildSquare(site('square', 'square-ground', 'world:square'));
  festiveRow(site('row', 'row-mid', 'world:festive-row'));
  festiveSquare(site('square', 'square-props', 'world:festive-square'));
  rowLights(site('row', 'row-mid', 'world:row-lights'));
  squareLights(site('square', 'square-props', 'world:square-lights'));
  buildSkyline(site('row', 'skyline-south','world:skyline'));
  // The snow takes the colours of whatever is full of light on it.
  for (const ground of assembly.drawn('-ground')) {
    const wash = new Wash(ground, 2.7, true);
    for (const { at: [x, y, z], colors, strength } of data.shines) wash.add([x, y, z], [x, y + 0.5, z], colors, strength);
    wash.apply();
  }
  walks(data);
  cameras(data);

  story(data);

  // NPCs and collectibles stand on the visible snow, not on the flat collider.
  for (const [id, spot] of data.spots) {
    const [x, , z] = spot.position;
    data.spots.set(id, { ...spot, position: [x, groundHeight(x, z), z] });
  }
  const menu = data.views.get('menu')!;
  const root = assembly.finish(materials, { min: [-46, -0.6, -44], max: [46, 30, 101] },
    detailBake && { eye: menu.position, sway: Math.hypot(0.6, 0.15), detail: detailBake });
  root.name = 'world';
  for (const lamp of data.lamps) lights.addLamp(lamp);
  const doors = createDoors(data.doors, assembly.geometries, (id) => doorCollider(LOTS.find((lot) => lot.spec.id === id)!), root);
  for (const door of doors.values()) {
    data.colliders.push(door.leaf);
    lights.addLamp(door.lamp);
  }
  const smoke = createSmoke(data.smoke, random('world:smoke'), lights);
  root.add(smoke.mesh);

  const interiors = buildInteriors({ materials, lights, quality, random });
  for (const room of interiors.values()) for (const lamp of room.lamps) lights.addLamp(lamp);

  // The market has been built beside all this. It is the same in every run, whoever finishes first.
  const bake = await market(), east = raiseMarket(bake, { materials, lights });
  data.colliders.push(...bake.colliders);
  for (const spot of bake.spots) data.spots.set(spot.id, spot);
  for (const [name, points] of bake.paths) data.paths.set(name, points);
  for (const lamp of bake.lamps) lights.addLamp(lamp);
  const sight = new Sight(root, east.root);
  root.add(east.root, new Upload(east.root), new AfterSight(sight));
  // First in line, because it decides about the others.
  root.children.unshift(sight);
  sight.parent = root;

  return {
    root, interiors, doors, rides: east.rides, spots: data.spots, paths: data.paths, views: data.views, districtAt,
    colliders: [...data.colliders, ...[...interiors.values()].flatMap((room) => room.colliders)],
    groundHeight: (x, z) => (roomAt(interiors, x, z) ? 0 : hallFloor(x, z, groundHeight(x, z))),
    groundKind: (x, z) => (roomAt(interiors, x, z) || inHall(x, z) ? 'wood' : groundKind(x, z)),
    update(dt, time) {
      smoke.update(time);
      east.update(time);
      for (const room of interiors.values()) if (room.root.visible) room.update(dt, time);
    },
  };
}

/** Places the story asks for in the Row and on the square, see docs/STORY_IDS.md. */
function story(data: WorldData): void {
  // The mayor stands just inside the fence and looks up at the dark tree. The star is set right at its foot.
  data.spot('npc.mayor', 1.9, 6.7, Math.atan2(-1.9, -6.7), 'square');
  data.spot('tree.star', 0, 5.5, Math.PI, 'square');
  // Here the children build their snowman.
  data.spot('square-play', -5.5, 13.8, 0, 'square');
  data.spot('wave.row', 0, 31, 0, 'row');
  data.spot('wave.square', 0, 5.6, 0, 'square');
  const places: [string, number, number, 'row' | 'square'][] = [
    ['present.01', 22.9, 71.0, 'row'], ['present.02', -3.4, 77.9, 'row'], ['present.03', 12.6, 76.2, 'row'], ['present.04', -13.2, 25.2, 'square'], ['present.05', 21.6, -14.8, 'square'],
    ['candy.01', 1.9, 86.8, 'row'], ['candy.02', -2.6, 80.2, 'row'], ['candy.03', 16.0, 78.3, 'row'], ['candy.04', 3.6, 64.0, 'row'], ['candy.05', -0.6, 55.6, 'row'], ['candy.06', 1.8, 42.6, 'row'],
    ['candy.07', 8.8, 18.0, 'square'], ['candy.08', -20.4, 11.2, 'square'], ['candy.09', 18.6, -4.4, 'square'], ['candy.10', -15.6, -14.2, 'square'], ['candy.11', 7.8, -22.6, 'square'], ['candy.12', -12.6, 5.8, 'square'],
  ];
  for (const [id, x, z, district] of places) data.spot(id, x, z, 0, district);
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
  // The title card covers the left third. Pip stands in front of the open lane to the tree.
  view('menu', [0.25, 1.68, 93.5], [-1.65, 3.45, 70], 45);
  view('row-start', [0.35, 1.95, 94.0], [-0.4, 4.3, 62], 50);
  view('row-mid', [1.6, 1.9, 69.5], [0.4, 4.4, 40], 50);
  view('row-shopfront', [-3.1, 1.6, 90.6], [-5.6, 1.45, 90.0], 58);
  view('row-back', [1.2, 2.1, 60], [-0.6, 4.6, 92], 50);
  view('row-roofs', [1.0, 18.5, 97.5], [-0.6, 1.5, 62], 56);
  view('row-court', [15.4, 2.0, 75.0], [21.6, 1.7, 76.2], 62);
  view('square-south', [0.6, 2.2, 29.5], [0, 8.6, 0], 58);
  view('square-tree-up', [5.4, 1.4, 10.6], [0.2, 11.5, 0], 66);
  view('square-wide', [-21, 9, 25], [1.8, 12.4, -4], 62);
  // Out of the arch, and the whole market at once.
  view('market-entrance', [42.3, 2.35, -0.25], [75, 3.75, 0.1], 48);
  view('market-carousel', [68.7, 1.75, 3.9], [75.2, 2.75, 0.3], 62);
  view('market-stalls', [51.5, 1.65, 2.9], [53.7, 1.42, 6.6], 58);
  view('market-wide', [43.2, 15.5, 1.5], [70.5, 0.4, -0.4], 60);
}
