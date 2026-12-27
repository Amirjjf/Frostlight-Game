import type { Vec3 } from '../../contracts';
import type { InstanceSet } from '../kit/instances';
import { seeded } from '../kit/math';
import { Assembly } from '../kit/scene';
import { hang, lathe, surface } from '../kit/shapes';
import { SNOW, snowDome, snowMound } from '../kit/snow';
import { Wash } from '../kit/wash';
import { besideEast, EAST_LENGTH, EAST_PATH, EAST_START, eastWay, HUT, LAKE, lakeFloor, lakeSnow, middleEast, pier, shore, worn } from '../lakePlan';
import { LOTS } from '../layout';
import { house } from '../parts/house';
import { clockTower } from './square';
import { BRANCHES } from '../marketPlan';
import { LIGHT, PAINT, PARTY_MIX, SPARK, TIMBER, type BulbColor, type LightMix } from '../palette';
import { boathouse } from '../parts/boathouse';
import { FIR_REACH, firSet, lightsOnSnow } from '../parts/fir';
import { garland } from '../parts/greenery';
import { wornSetts } from '../parts/ground';
import { sparkString } from '../parts/houseLights';
import { caneOfLight, reindeer, sleighOfLight, snowmanOfLight, stand, starOfLight, swan } from '../parts/lightFigures';
import { lanternBody } from '../parts/openings';
import { bench, festoon, sledge, streetLamp } from '../parts/props';
import { gift } from '../parts/shop';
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
      // Below the way the two sheets are one surface, and a bigger step would show in its light.
      p[1] = lakeSnow(p[0], p[2]) - (p[2] <= -22 ? 0 : p[0] > 80 && p[0] < 89 ? 0.015 : 0.28);
    }, {
      uv: (i, j) => [x(i), z(j)], coarse: true,
      shade: (i, j) => 1 - 0.26 * worn(x(i), z(j)),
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
    p[1] = farSnow(i, j);
  }, { coarse: true, skip: (i, j) => Math.hypot(i * 6 - 177, 40 - j * 6) < 40 });
}

type Point = readonly [number, number];
/** An unseen wall. The light on the ground takes anything up to three metres for a thing that stands there, and shades its foot. */
function close(site: Site, [x, z]: Point, [u, v]: Point, width = 0.4, height = 3.2) {
  site.data.colliders.push({ shape: 'box', position: [(x + u) / 2, height / 2, (z + v) / 2],
    halfSize: [Math.hypot(u - x, v - z) / 2 + 0.14, height / 2, width], rotationY: Math.atan2(z - v, u - x) });
}

/** The far snow, on a grid of six metres. It stays below everything that is drawn finely. */
const farSnow = (i: number, j: number) => {
  const x = i * 6 - 170, z = -52 - j * 6;
  return Math.hypot(x - LAKE.x, z - LAKE.z) < 50 || (x > 42 && z > -96) ? -0.5 : 1.1 + 0.6 * Math.sin(i + j);
};

/** The snow that is seen at a place, for whatever grows out of it. */
function seen(x: number, z: number): number {
  const i = Math.floor((x + 170) / 6), j = Math.floor((-52 - z) / 6);
  const far = z > -52 ? -1 : Math.min(farSnow(i, j), farSnow(i + 1, j), farSnow(i, j + 1), farSnow(i + 1, j + 1));
  const drawn = (x < 62 ? x > -42 && z < -44 && z > -148 : x < 92 && z > -94 && z < -44) || (x > 58 && x < 92 && z >= -44 && z < -21.5);
  return drawn ? Math.max(far, lakeSnow(x, z)) : far;
}

/** A fir whose trunk comes out of the snow. No bough of one beside the way reaches over it: there it stays smaller, or away. */
function plant(site: Site, set: InstanceSet, x: number, z: number, tall: number, turn: number): number {
  const h = Math.min(tall, (eastWay(x, z).out - 0.05) / FIR_REACH);
  if (h < 2.2) return 0;
  set.add([x, seen(x, z) - 0.02, z], h, turn);
  site.assembly.shade(x, z, h * 0.3, 0.7);
  return h;
}

/** A fir full of light. The lights follow a tree that has not been turned. */
function lit(site: Site, x: number, z: number, tall: number, mix: LightMix, glow = 5): void {
  const h = plant(site, firSet(site), x, z, tall, 0);
  if (!h) return;
  site.b.at({ y: seen(x, z) - 0.02 }, () => lightsOnSnow(site, x, z, h, mix));
  site.shine(x, z, [mix[0], mix[2], SPARK.white], glow);
}

/** The strings over the way: plain and warm behind the market, and more colours the nearer the lake. */
const STAGES: readonly { bulbs: readonly BulbColor[]; every: number; mix: LightMix }[] = [
  { bulbs: ['gold', 'amber', 'gold'], every: 0.72, mix: LIGHT.white },
  { bulbs: ['gold', 'ruby', 'amber'], every: 0.6, mix: LIGHT.gold },
  { bulbs: ['ruby', 'gold', 'green', 'gold'], every: 0.5, mix: LIGHT.classic },
  { bulbs: PARTY_MIX, every: 0.4, mix: LIGHT.party },
];
const stageAt = (s: number) => STAGES[Math.min(3, Math.floor(s / 17))];

/** Behind the foot of the bank Pip meets an unseen wall of this half thickness. */
const BANK = 0.4;
/** Street lamps: how far from the market, and on which side. */
const LAMPS = [[2.4, 1], [14, -1], [28, 1], [40, -1], [54, -1], [68, -1], [79, 1]] as const;
/** Where the strings are tied to the trees, and the gate of candy canes in front of the lake. */
const MAST = { first: 5, every: 5.6, count: 11, height: 5.3 }, GATE = 60.6;

/** A place beside the way with the height of its snow. `ahead` turns something that looks along +X towards the lake. */
const beside = (s: number, side: -1 | 1, out: number) => {
  const { x, z, dx, dz } = besideEast(s, side, out);
  return { x, z, y: lakeSnow(x, z), ahead: Math.atan2(-dz, dx) };
};

/**
 * The way to the lake. Everything on it leads there: the figures of light all walk the same way, and with every bend there
 * are more lights and more colours, up to the gate of candy canes where the ice comes into view.
 */
function road(site: Site) {
  const { b, dice } = site;
  wornSetts(site, EAST_START, 74, 1.7, middleEast, worn);
  // What is solid: the foot of the bank on either side, from the walls of the market to the trees round the lake.
  for (const [side, start, end] of [[-1, [[82.6, -17.8], [81.9, -21.6]], 70], [1, [[87.8, -17.9], [88.3, -21.6]], 100]] as const) {
    const line: Point[] = [...start];
    for (let s = 1.2; s < EAST_LENGTH; s += 2.4) {
      const { x, z } = besideEast(s, side, BANK);
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < 41.7) break;
      line.push([x, z]);
    }
    line.push(shore(end, 41.5));
    for (let i = 1; i < line.length; i++) close(site, line[i - 1], line[i], BANK);
  }
  wood(site);

  for (const [i, [s, side]] of LAMPS.entries()) {
    const { x, z } = beside(s, side, 0.12);
    b.part('lamp-' + i, () => b.at({ x, z }, () => streetLamp(site, { wreath: i % 2 === 0, intensity: 30, range: 11, alwaysOn: i % 2 === 0 })));
    site.shine(x, z, [SPARK.white], 2.8);
  }
  // Lanterns in the snow on both sides, closer together with every bend.
  for (let s = 6, i = 0; s < 82; s += 4.6 - s * 0.03, i++) {
    const { x, y, z } = beside(s, i % 2 ? 1 : -1, 0.22), lean = dice.spread(0.05);
    if (LAMPS.some(([lamp]) => Math.abs(lamp - s) < 1.1)) continue;
    b.part('lantern-' + i, () => b.at({ x, y: y - 0.08, z, ry: i, rz: lean }, () => lanternBody(site, 1.3)));
    site.assembly.shade(x, z, 0.42, 0.7);
    // Every second one burns from the start, the others wake with the lake.
    if (i % 2 === 0) site.lamp(x, y + 0.36, z, 8, 6, { alwaysOn: true });
    site.shine(x, z, [SPARK.gold, SPARK.warm], 3.6);
  }
  travellers(site);

  // A sledge that somebody has left behind, and a bench with the first look over the ice.
  const left = beside(10.5, 1, 0.15);
  b.part('sledge', () => b.at({ x: left.x, y: left.y + 0.02, z: left.z, ry: left.ahead + 1.2, rx: -0.12 }, () => {
    sledge(site, PAINT.red, true);
    gift(site, 0, 0.28, -0.1, 0.42, [PAINT.green, PAINT.gold]);
  }));
  const seat = beside(72.5, 1, -0.5), look = Math.atan2(HUT.x - seat.x, HUT.z - seat.z);
  b.part('bench', () => b.at({ x: seat.x, y: seat.y - 0.03, z: seat.z, ry: look }, () => bench(site)));
  site.data.colliders.push({ shape: 'box', position: [seat.x, 0.4, seat.z], halfSize: [0.85, 0.4, 0.3], rotationY: look });
}

/** Firs with the strings between them, a row of small ones in front, and tall dark ones behind. */
function wood(site: Site) {
  const { b, dice } = site, dark = firSet(site, true);
  // Beside the first ones of the market.
  const taken: Point[] = [[79.9, -19.3], [79.2, -22.3], [90.6, -21.4]];
  const free = (x: number, z: number, room: number) => {
    const house = x < 65 && z > -44 && z < -30;
    if (house || Math.hypot(x - LAKE.x, z - LAKE.z) < 43.4 || taken.some(([u, v]) => Math.hypot(u - x, v - z) < room)) return false;
    taken.push([x, z]);
    return true;
  };
  const masts = Array.from({ length: MAST.count }, (_, k) => ([-1, 1] as const).map((side): Vec3 | null => {
    const s = MAST.first + k * MAST.every, h = dice.range(8.2, 9.4), { x, z } = beside(s, side, FIR_REACH * h + 0.1);
    if (!free(x, z, 2)) return null;
    if ((k + (side > 0 ? 1 : 0)) % 3 === 1 || k > 8) lit(site, x, z, h, stageAt(s).mix);
    else plant(site, dark, x, z, h, x);
    return [x, MAST.height, z];
  }));
  for (let k = 1; k < masts.length; k++) {
    const { bulbs, every } = stageAt(MAST.first + k * MAST.every), [p, q] = [masts[k - 1], masts[k]];
    const over = [[p[0], q[1]], [p[1], q[0]]] as const;
    // From side to side, and from the middle on across each other.
    for (const [from, to] of k < 5 ? [over[(k + 1) % 2]] : over) {
      if (from && to) b.part('string-' + k, () => festoon(site, from, to, 1.15, bulbs, { every, size: 0.1 }));
    }
  }
  // The corner of a house comes close to the first bend. These hide it.
  for (const [x, z, h] of [[64.9, -32.4, 7.4], [64.2, -35.4, 8.6], [64.6, -38.6, 8], [63.6, -41.6, 9.4]]) if (plant(site, dark, x, z, h, z)) taken.push([x, z]);
  for (const side of [-1, 1] as const) {
    for (let s = 2.2; s < 78; s += 2.8) {
      const h = dice.range(3.2, 5.6), { x, z } = beside(s, side, FIR_REACH * h + dice.range(0.1, 0.5)), bright = dice.chance(0.12 + s / 160);
      if (!free(x, z, 2.1)) continue;
      if (bright) lit(site, x, z, h, stageAt(s).mix, 3.4);
      else plant(site, dark, x, z, h, s);
    }
    for (let s = 1; s < 84; s += 3.1) {
      const { x, z } = beside(s + dice.spread(0.8), side, dice.range(5.4, 8.8)), h = dice.range(9.5, 14.5);
      if (free(x, z, 2.4)) plant(site, dark, x, z, h, s);
    }
  }
}

/** Figures of light on their way to the lake, and the gate that they are walking to. */
function travellers(site: Site) {
  const { b } = site;
  const figure = (name: string, s: number, side: -1 | 1, out: number, turn: number, half: Point, colors: readonly string[], draw: () => void) => {
    const { x, y, z, ahead } = beside(s, side, out);
    b.part('figure-' + name, () => b.at({ x, y: y - 0.02, z, ry: ahead + turn }, draw));
    site.shine(x, z, colors, 7);
    site.data.colliders.push({ shape: 'box', position: [x, 1, z], halfSize: [half[0], 1, half[1]], rotationY: ahead + turn });
  };
  // Close to the bank, so that nobody gets stuck behind them.
  const warm = [SPARK.gold, SPARK.white];
  figure('deer', 21.4, -1, -0.45, 0.15, [0.9, 0.32], warm, () => b.at({ s: 1.15 }, () => reindeer(site, 'stand')));
  figure('fawn', 23.8, -1, -0.35, -0.35, [0.6, 0.25], warm, () => b.at({ s: 0.72 }, () => reindeer(site, 'graze', { body: SPARK.warm, young: true })));
  figure('snowman', 35.6, 1, -0.2, 0.55, [0.45, 0.45], [SPARK.white, SPARK.ruby], () => snowmanOfLight(site, { hat: SPARK.ruby, scarf: SPARK.green }));
  figure('snowchild', 37.3, 1, -0.3, 0.95, [0.35, 0.35], [SPARK.white, SPARK.blue], () => b.at({ s: 0.68 }, () => snowmanOfLight(site, { hat: SPARK.blue, scarf: SPARK.pink })));
  figure('sleigh', 45.2, 1, -0.65, 0.1, [1.35, 0.5], [SPARK.ruby, SPARK.gold], () => sleighOfLight(site));
  figure('leader', 48.6, 1, -0.55, 0.1, [1.2, 0.35], warm, () => {
    reindeer(site, 'leap', { nose: true });
    stand(site, -0.7, 0.65, 0.7);
    stand(site, 0.42, 1.32, 1.35);
  });
  // The canes bend towards each other over the way.
  for (const side of [-1, 1] as const) figure('cane' + side, GATE, side, 0.25, (side * Math.PI) / 2, [0.3, 0.3], [SPARK.ruby, SPARK.white], () => caneOfLight(site, 4.6, 0.15));
  const hook = (side: -1 | 1): Vec3 => { const { x, z } = beside(GATE, side, -0.9); return [x, 4.5, z]; }, p = hook(-1), q = hook(1);
  b.part('gate-star', () => {
    festoon(site, p, q, 0.45, PARTY_MIX, { every: 0.3, size: 0.09 });
    b.at({ x: (p[0] + q[0]) / 2, y: 4.15, z: (p[2] + q[2]) / 2, ry: beside(GATE, 1, 0).ahead + Math.PI / 2 }, () => starOfLight(site, 0.5));
  });
}

/** A snowy ridge with a gap for the path to the hill, and a wide one for the way from the market. Keep the southern sight line down to roof height. */
function forest(site: Site) {
  const { b, dice } = site, firs = firSet(site, true);
  for (let a = 0; a < 360; a += 5) {
    if (a >= 70 && a < 100) continue;
    if (a !== 265) close(site, shore(a, 41.5), shore(a + 5, 41.5));
    // The hill brings its own trees to its path.
    if (a > 255 && a < 280) continue;
    const [x, z] = shore(a, 42.6);
    if (a < 64 || a > 104) b.at({ x, z }, () => snowMound(b, dice.range(3.2, 4.9), dice.range(3.2, 4.9), dice.range(1.8, 3.25), a, 6, 18));
    if ((a < 22 || a > 320) || (a > 114 && a < 184)) continue;
    const [tx, tz] = shore(a + dice.spread(1.6), dice.range(43, 46.6));
    // Low in the west, where the hill looks over them at the ice.
    plant(site, firs, tx, tz, dice.range(7.7, 16.8) * (a > 230 && a < 310 ? 0.55 : 1), a);
    if (a % 10 === 0) plant(site, firs, ...shore(a + 1, 49.5), dice.range(11, 18) * (a > 230 && a < 310 ? 0.45 : 1), a);
  }
  for (let a = 115; a < 185; a += 4) {
    plant(site, firs, ...shore(a, dice.range(63, 68)), dice.range(8, 15), a);
    if (a < 127 || a > 148) plant(site, firs, ...shore(a + 1, dice.range(44, 49)), dice.range(7, 13), a);
  }
  for (const [a, h] of [[39, 16], [55, 15], [65, 9], [109, 14], [187, 12], [217, 14], [256, 8.5], [306, 9], [326, 7]]) {
    const [x, z] = shore(a, 39.5);
    lit(site, x, z, h, a % 2 ? LIGHT.classic : LIGHT.white, 7);
    site.data.colliders.push({ shape: 'cylinder', position: [x, 2, z], radius: h * 0.16, halfHeight: 2 });
  }
}

/** Leave gaps for skaters, the landing and the road. */
function rail(site: Site) {
  const { b, dice } = site;
  for (const [start, count] of [[-25, 6], [18, 5], [59, 3], [99, 5], [137, 2], [162, 2], [183, 6], [222, 2], [305, 4]]) {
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
    if (Math.abs(a - 278) < 11 || Math.abs(a - 88) < 10.5) continue;
    const [x, z] = shore(a, dice.range(34.15, 34.85));
    const r = dice.range(0.38, 1.4);
    b.at({ x, z, ry: a }, () => snowMound(b, r, r * 0.82, r * 0.39, a, 6, 18));
  }
}

function figures(site: Site) {
  const { b } = site;
  // Two of the swans wait on the ice, one on either side of the landing.
  for (const [a, ry, scale, r] of [[54, 3.08, 2.1, 34.86], [156, -1.02, 1.65, 34.86], [240, -1.22, 2.1, 34.86], [77, -1.9, 1.5, 33], [101, 1.5, 1.5, 33]]) {
    const [x, z] = shore(a, r);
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
  for (const [i, p] of ([[68.9, -44], [60.4, -78.4], [40, -95], [11, -65], [-14, -113]] as const).entries()) spot('candy.' + (21 + i), p);
  data.paths.set('market-to-lake', [...BRANCHES[0].slice(3, -1), ...EAST_PATH, [39, -95] as const].map(on));
  data.paths.set('lake-ring', Array.from({ length: 49 }, (_, i) => on(shore(i * 7.5, 19))));
  data.paths.set('lake-jetty', [[39, -95] as const, [10, -95] as const, pier(0, 13), pier(0, 10), pier(0, 2)].map(on));
}
