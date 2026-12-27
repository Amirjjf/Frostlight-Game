import type { Vec3 } from '../../contracts';
import { seeded } from '../kit/math';
import { Assembly } from '../kit/scene';
import { hang, lathe, surface } from '../kit/shapes';
import { SNOW, snowDome, snowMound } from '../kit/snow';
import { Wash } from '../kit/wash';
import { EAST_PATH, HUT, lakeFloor, lakeSnow, pier, shore } from '../lakePlan';
import { LOTS } from '../layout';
import { house } from '../parts/house';
import { clockTower } from './square';
import { BRANCHES } from '../marketPlan';
import { LIGHT, SPARK, TIMBER } from '../palette';
import { boathouse } from '../parts/boathouse';
import { firSet, lightsOnSnow } from '../parts/fir';
import { garland } from '../parts/greenery';
import { sparkString } from '../parts/houseLights';
import { reindeer, stand, swan } from '../parts/lightFigures';
import { gardenFir, streetLamp } from '../parts/props';
import { Site, WorldData } from '../site';
import { groundHeight } from '../terrain';
import { townhouse } from './skyline';

export function buildLake(detail: number) {
  const data = new WorldData(), assembly = new Assembly();
  let stream = 840;
  const site = (name: string) => new Site(assembly, data, 'lake', name, seeded(stream++), detail);
  ground(site('lake-ground'));
  road(site('lake-path'));
  // All round the ice, and always in the picture together, so they share their draw calls.
  forest(site('lake-shore'));
  rail(site('lake-shore'));
  figures(site('lake-shore'));
  boathouse(site('lake-hut'));
  waterfront(site('lake-hall'));
  story(data);
  for (const b of assembly.drawn('-ground')) {
    const wash = new Wash(b, 3.45, true);
    for (const { at: [x, y, z], colors, strength } of data.shines) wash.add([x, y, z], [x, y + 0.55, z], colors, strength);
    wash.apply();
  }
  return {
    town: assembly.bake({ min: [-36, -0.5, -142], max: [93, 18, -21] }),
    colliders: data.colliders, lamps: data.lamps, spots: [...data.spots.values()], paths: [...data.paths],
    smoke: data.smoke, vents: data.vents,
  };
}

/** A single skin runs down the banks and dips under the ice. Keep a little overlap at the shovelled edge of the market. */
function ground(site: Site) {
  const { b } = site;
  b.use('snow', SNOW);
  const step = site.detail < 0.6 ? 0.5 : 0.25;
  const patch = (part: Site, x0: number, x1: number, z0: number, z1: number) => {
    const { b } = part;
    b.use('snow', SNOW);
    const x = (i: number) => x0 + i * step, z = (j: number) => z0 - j * step;
    surface(b, 1 + (x1 - x0) / step, 1 + (z0 - z1) / step, (i, j, p) => {
      p[0] = x(i);
      p[2] = z(j);
      p[1] = lakeSnow(p[0], p[2]) - (p[2] > -22 ? 0.28 : 0);
    }, {
      uv: (i, j) => [x(i), z(j)], coarse: true,
      skip: (i, j) => (x(i) - 10) ** 2 + (z(j) + 95) ** 2 < 32 ** 2,
    });
  };
  patch(site.chunk('lake-rink-ground'), -42, 62, -44, -148);
  patch(site, 62, 92, -44, -94);
  patch(site, 58, 92, -21.5, -44);
  // The far snow continues under the forest to the horizon, including in the aerial view.
  surface(b, 61, 35, (i, j, p) => {
    p[0] = i * 6 - 170;
    p[2] = -52 - j * 6;
    const r = Math.hypot(p[0] - 10, p[2] + 95);
    p[1] = r < 50 || (p[0] > 42 && p[2] > -106) ? -0.5 : 1.1 + 0.6 * Math.sin(i + j);
  }, { coarse: true, skip: (i, j) => Math.hypot(i * 6 - 177, 40 - j * 6) < 40 });
}

type Point = readonly [number, number];
function close(site: Site, [x, z]: Point, [u, v]: Point, width = 0.4, height = 3) {
  site.data.colliders.push({ shape: 'box', position: [(x + u) / 2, height / 2, (z + v) / 2],
    halfSize: [Math.hypot(u - x, v - z) / 2 + 0.14, height / 2, width], rotationY: Math.atan2(z - v, u - x) });
}

function road(site: Site) {
  const { b, dice } = site;
  const edges: Point[][] = [
    [[82.6, -17.6], [82, -21.8], [77.6, -24.4], [70.6, -28], [66.1, -33.2], [64.3, -42], [65.6, -55], [64.5, -61], [61.6, -65.8], [55.6, -71.6], [51.5, -78], [50, -86.5], shore(90, 41.5)],
    [[87.8, -17.9], [89.3, -23], [86.4, -28], [81.7, -31.4], [76.3, -34.4], [74.4, -37.5], [73.1, -42], [74.4, -55], [72.9, -63], [68.9, -70.8], [62.6, -77.2], [59.9, -81.4], [58.6, -90], [59, -98], [56.4, -105], [52, -106], shore(105, 41.5)],
  ];
  const firs = firSet(site, true);
  for (const [side, line] of edges.entries()) {
    for (let i = 1; i < line.length; i++) {
      const [x, z] = line[i], [u, v] = line[i - 1];
      close(site, line[i - 1], line[i]);
      const n = Math.ceil(Math.hypot(x - u, z - v) / 3.8);
      for (let j = 0; j < n; j++) {
        const a = x + (u - x) * j / n, d = z + (v - z) * j / n;
        if (d > -22) continue;
        b.at({ x: a, z: d }, () => snowMound(b, 2.8, 2.7, dice.range(1.45, 2.55), a, 7, 18));
        // Keep the low branches clear of the path and its lamps.
        const offset = (side ? 1 : -1) * 1.25 / Math.hypot(x - u, z - v);
        const tx = a + (v - z) * offset, tz = d + (x - u) * offset;
        if (j === 0 && (i + side * 2) % 4 === 2) gardenFir(site, tx, tz, 8.6, LIGHT.classic);
        else firs.add([tx, 0.4, tz], dice.range(6.7, 12.5), dice.range(0, 6));
      }
    }
  }
  for (const [i, [x, z]] of [[87.25, -23.6], [72.3, -29], [71.1, -42.3], [67.5, -55.4], [66.9, -69.2], [53.5, -81.5], [57.4, -97]].entries()) {
    b.part('lamp-' + i, () => b.at({ x, z }, () => streetLamp(site, { wreath: i % 2 === 0, intensity: 30, range: 11, alwaysOn: i % 2 === 0 })));
    site.data.colliders.push({ shape: 'cylinder', position: [x, 1.6, z], radius: 0.22, halfHeight: 1.6 });
    site.shine(x, z, [SPARK.white], 2.8);
  }
}

/** A snowy ridge with a gap for the path to the hill. Keep the southern sight line down to roof height. */
function forest(site: Site) {
  const { b, dice, assembly } = site, firs = firSet(site, true);
  for (let a = 0; a < 360; a += 5) {
    if (a >= 90 && a < 105) continue;
    if (a !== 265) close(site, shore(a, 41.5), shore(a + 5, 41.5));
    // The hill brings its own trees to its path.
    if (a > 255 && a < 280) continue;
    const [x, z] = shore(a, 42.6);
    b.at({ x, z }, () => snowMound(b, dice.range(3.2, 4.9), dice.range(3.2, 4.9), dice.range(1.8, 3.25), a, 6, 18));
    if ((a < 22 || a > 320) || (a > 114 && a < 184)) continue;
    const [tx, tz] = shore(a + dice.spread(1.6), dice.range(42, 46));
    // Low in the west, where the hill looks over them at the ice.
    const h = dice.range(7.7, 16.8) * (a > 230 && a < 310 ? 0.55 : 1);
    firs.add([tx, 1.1, tz], h, a);
    assembly.shade(tx, tz, 3.2, 0.84);
    if (a % 10 === 0) {
      const [u, v] = shore(a + 1, 49);
      firs.add([u, 2.1, v], dice.range(11, 18) * (a > 230 && a < 310 ? 0.45 : 1), a);
    }
  }
  for (let a = 115; a < 185; a += 4) {
    const [x, z] = shore(a, dice.range(63, 68));
    firs.add([x, 1, z], dice.range(8, 15), a);
    if (a < 127 || a > 148) {
      const [u, v] = shore(a + 1, dice.range(44, 49));
      firs.add([u, 1, v], dice.range(7, 13), a);
    }
  }
  for (const [a, h] of [[39, 16], [55, 15], [72, 10], [109, 14], [187, 12], [217, 14], [256, 8.5], [306, 9], [326, 7]]) {
    const [x, z] = shore(a, 39.5);
    firSet(site).add([x, 0, z], h);
    lightsOnSnow(site, x, z, h, a % 2 ? LIGHT.classic : LIGHT.white);
    assembly.shade(x, z, h * 0.32, 0.75);
    site.shine(x, z, [SPARK.white], 7);
    site.data.colliders.push({ shape: 'cylinder', position: [x, 2, z], radius: h * 0.16, halfHeight: 2 });
  }
}

/** Leave gaps for skaters, the landing and the road. */
function rail(site: Site) {
  const { b, dice } = site;
  for (const [start, count] of [[-25, 6], [18, 5], [59, 4], [99, 5], [137, 2], [162, 2], [183, 6], [222, 2], [305, 4]]) {
    let last: Vec3 | undefined;
    for (let i = 0; i <= count; i++) {
      const [x, z] = shore(start + i * 5.7, 35.6 + dice.spread(0.18)), h = dice.range(1.33, 1.5);
      b.at({ x, z }, () => {
        b.use('timber', TIMBER.warm, dice.range(0.98, 1.22));
        lathe(b, [[0.145, -0.1], [0.127, h - 0.04], [0.119, h], [0, h]], { segments: 11, grainUp: true });
        b.at({ y: h - 0.03 }, () => snowDome(b, 0.16, 0.13, x, 12));
        snowMound(b, 0.43, 0.39, 0.24, z);
      });
      const top: Vec3 = [x, h - 0.2, z];
      if (last) {
        const swag = hang(last, top, 0.49, 12);
        garland(site, swag, { radius: 0.088, bulbs: null });
        sparkString(site, swag.map(([u, y, v]): Vec3 => [u, y - 0.095, v]), LIGHT.classic, { every: 0.23, size: 0.073, awake: 0.85 });
        close(site, [last[0], last[2]], [x, z], 0.095, 1.08);
      }
      last = top;
      site.shine(x, z, [SPARK.warm], 2.5);
    }
  }
  for (let a = 0; a < 360; a += dice.range(1.7, 5.6)) {
    if (Math.abs(a - 278) < 11 || Math.abs(a - 90) < 5) continue;
    const [x, z] = shore(a, dice.range(34.15, 34.85));
    const r = dice.range(0.38, 1.4);
    b.at({ x, z, ry: a }, () => snowMound(b, r, r * 0.82, r * 0.39, a, 6, 18));
  }
}

function figures(site: Site) {
  const { b } = site;
  for (const [a, ry, scale] of [[54, 3.08, 2.1], [156, -1.02, 1.65], [240, -1.22, 2.1]]) {
    const [x, z] = shore(a, 34.86);
    b.part('figure-' + a, () => b.at({ x, y: lakeFloor(x, z), z, ry, s: scale }, () => {
      if (a === 240) {
        reindeer(site, 'leap');
        stand(site, -0.7, 0.65, 0.7);
        stand(site, 0.42, 1.32, 1.35);
      } else swan(site);
    }));
    site.shine(x, z, [SPARK.white, SPARK.gold], 9);
    site.data.colliders.push({ shape: 'box', position: [x, 1.5, z], halfSize: [1.13 * scale, 1.5, 0.39], rotationY: ry });
  }
}

function waterfront(site: Site) {
  // The town hall's north elevation and the view through to the real Great Tree.
  const town = site.chunk('lake-hall');
  town.b.backdrop = true;
  clockTower(town);
  const wash = new Wash(town.b, 7);
  for (const [id, x, z] of [['town-hall', 1.8, -38], ['square-library', -14, -43], ['square-music', -28, -45], ['square-glass', 33, -44]] as const) {
    const { spec } = LOTS.find(l => l.spec.id === id)!;
    house(town, { ...spec, pitch: id === 'town-hall' ? 0.72 : spec.pitch }, { x, z, ry: Math.PI });
    wash.add([x - spec.width / 2, 6, z - 1], [x + spec.width / 2, 6, z - 1], [SPARK.white], 5);
  }
  wash.apply();
  for (const x of [-47, -38, 44, 54]) townhouse(site, x, -47 + site.dice.spread(1.7), Math.PI + site.dice.spread(0.08), 1);
}

function story(data: WorldData) {
  const on = ([x, z]: Point): Vec3 => [x, groundHeight(x, z), z];
  const spot = (id: string, [x, z]: Point, facing = 0) => data.spot(id, x, z, facing, 'lake', lakeFloor(x, z));
  spot('wave.lake', [10, -95]);
  spot('npc.nettle', pier(2.6, 2.1), HUT.ry);
  spot('activity.iceTrail', pier(0, 13), HUT.ry);
  spot('lake-cocoa', pier(-1, 1.4), HUT.ry + Math.PI);
  spot('lake-east', [45, -97.5], -0.91);
  spot('lake-overlook', shore(153, 38), -0.47);
  spot('present.10', pier(-4, 1.8));
  for (const [i, p] of ([[68.9, -44], [57, -78], [40, -95], [11, -65], [-14, -113]] as const).entries()) spot('candy.' + (21 + i), p);
  data.paths.set('market-to-lake', [...BRANCHES[0].slice(3, -1), ...EAST_PATH, [39, -95] as const].map(on));
  data.paths.set('lake-ring', Array.from({ length: 49 }, (_, i) => on(shore(i * 7.5, 19))));
  data.paths.set('lake-jetty', [[39, -95] as const, [10, -95] as const, pier(0, 13), pier(0, 10), pier(0, 2)].map(on));
}
