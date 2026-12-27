import type { ColliderDesc, LampDesc, Spot, Vec3 } from '../../contracts';
import { turnOf } from '../kit/address';
import type { MatKey } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { Dice, seeded } from '../kit/math';
import { linearRgb } from '../kit/builder';
import { Assembly, memoryOf, type Baked } from '../kit/scene';
import { box, hang, tube } from '../kit/shapes';
import { snowMound, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { nearWay } from '../hillPlan';
import { doorOf, doorX, gateOf, homePoint, HUM, LANE, LANE_FIELD, LANE_HOMES, laneRise, slope, YARD, type LaneHome } from '../lanePlan';
import { LIGHT, PAINT, SPARK, TIMBER, WOOD, type LightMix } from '../palette';
import { bareTree } from '../parts/bareTree';
import { firSet } from '../parts/fir';
import { broadPorch, brassBell, CAT_PORCH, curvedWall, gablePorch, gateLeaf, hedge, hollyDoor, letterBox, musicBox, pier, sleepingCat, softLine, windowCandles, type GateKind } from '../parts/garden';
import { clods, laneGround, quietSnow } from '../parts/ground';
import { house } from '../parts/house';
import { reindeer, snowmanOfLight } from '../parts/lightFigures';
import { LANTERN_SHAPES, PAPER, type LanternShape, type PaperLantern } from '../parts/paperLantern';
import { gardenGate } from '../parts/plaza';
import { barrel, bench, crate, gardenFir, gardenShrub, handcart, robin, sledge, stoneWall, streetLamp, woodpile } from '../parts/props';
import { gift } from '../parts/shop';
import { Site, WorldData, type SmokeDesc } from '../site';
import { groundHeight } from '../terrain';
import { townhouse } from './skyline';

/**
 * Lantern Lane, west of the arch: a trodden way that climbs between small crooked houses, each in its own walled garden, under
 * ropes full of paper lanterns. Pure building without materials, so that it can run in a worker beside the city.
 */

export const PARCELS = ['sled', 'musicbox', 'cat'] as const;
export type Parcel = (typeof PARCELS)[number];

export interface LaneBake {
  town: Baked;
  /** The three lost parcels, each once where it lies and once at its door. */
  parcels: Baked;
  lanterns: PaperLantern[];
  colliders: ColliderDesc[];
  spots: Spot[];
  paths: [string, readonly Vec3[]][];
  lamps: LampDesc[];
  smoke: SmokeDesc[];
}

type Point = readonly [number, number];

const homeOf = (id: string) => LANE_HOMES.find((lot) => lot.id === id)!;
/** The house in whose gate and door each parcel belongs. */
const DOORS: Record<Parcel, { door: string; home: string }> = { sled: { door: 'door.holly', home: 'holly' }, musicbox: { door: 'door.bell', home: 'bell' }, cat: { door: 'door.candle', home: 'candle' } };

/** The way up to the cat, in the frame of its cottage: two crates, a third on top, the log store and the porch. */
const CLIMB = {
  low: { x: 6.95, z: 0.72, half: 0.46, top: 0.72 }, high: { x: 5.98, z: 0.72, half: 0.46, top: 1.4 },
  store: { x: 4.93, z: 0.7, half: 0.6, top: 2.06 }, porch: 2.8,
} as const;

export function buildLane(detail: number): LaneBake {
  const data = new WorldData(), assembly = new Assembly(), lanterns: PaperLantern[] = [];
  let stream = 900;
  const site = (chunk: string) => new Site(assembly, data, 'lane', chunk, new Dice(seeded(stream++).next), detail);

  laneGround(site('lane-00-ground'));
  for (const lot of LANE_HOMES) homestead(site(lot.chunk), lot);
  gardens(site('lane-left'));
  post(site('lane-right'));
  trees(site('lane-trees'), lanterns);
  ropes(site('lane-trees'), lanterns);
  life(site('lane-left'));
  edges(site('lane-left'));
  beyond(site('lane-beyond'));
  story(data);
  hill(data);
  const lit = lanternLight(lanterns);

  const wash: Wash[] = assembly.drawn('-ground').map((ground) => new Wash(ground, 3.1, true, LIT_GROUND));
  for (const each of wash) {
    for (const { at: [x, y, z], colors, strength } of data.shines) each.add([x, y, z], [x, y + 0.5, z], colors, strength);
    each.apply();
  }
  // The paper lanterns hang high, so their light lies wide and soft on the snow.
  for (const ground of assembly.drawn('-ground')) {
    const glow = new Wash(ground, 5.2, true, LIT_GROUND);
    for (const { at: [x, y, z], strength } of lit) glow.add([x, y, z], [x, y + 0.5, z], [SPARK.orange, SPARK.gold], strength);
    glow.apply();
  }
  shineOnStones(assembly, wash[0]);
  for (const [id, spot] of data.spots) {
    const [x, y, z] = spot.position;
    // The one on the roof already knows how high it is.
    if (id !== 'parcel.cat') data.spots.set(id, { ...spot, position: [x, y + groundHeight(x, z), z] });
  }

  const floor = floorOf();
  return {
    town: assembly.bake({ min: [-106, -0.6, -35], max: [-38, 17, 20] }, floor),
    parcels: parcels(detail).bake({ min: [-100, -0.6, -20], max: [-48, 6, 12] }, floor),
    lanterns, colliders: data.colliders, spots: [...data.spots.values()], paths: [...data.paths], lamps: data.lamps, smoke: data.smoke,
  };
}

const LIT_GROUND: readonly MatKey[] = ['snow', 'snowPacked'];

/** The setts are instances, so the shine goes into their tint. */
function shineOnStones(assembly: Assembly, wash: Wash): void {
  const hex = (v: number) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0');
  for (let kind = 0; kind < 3; kind++) {
    const { matrices, tints } = assembly.set(`sett-lane-${kind}`, () => new InstanceSet(`sett-lane-${kind}`, 'lane', []));
    matrices.forEach(({ elements }, i) => {
      const [r, g, b] = linearRgb(tints[i] ?? '#ffffff'), [x, y, z] = wash.on(elements[12], elements[13], elements[14]);
      tints[i] = `#${hex(Math.min(1, r * 1.12 * (1 + x)))}${hex(Math.min(1, g * (1 + y)))}${hex(Math.min(1, b * 0.9 * (1 + z)))}`;
    });
  }
}

/** What can be handed over to another thread instead of being copied. */
export const laneMemory = ({ town, parcels: found }: LaneBake): ArrayBuffer[] => [...new Set([...memoryOf(town), ...memoryOf(found)])];

/** The height of the bare ground, read from a fine grid, because shading asks for it a million times. */
function floorOf(): (x: number, z: number) => number {
  const cell = 0.2, x0 = -106, z0 = -36, nx = 340, nz = 290, grid = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = laneRise(x0 + i * cell, z0 + j * cell);
  return (x, z) => {
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
    return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : grid[j * nx + i];
  };
}

// ---- solid things, on ground that is not level

const stake = (data: WorldData, x: number, z: number, radius: number, height: number, y = laneRise(x, z)) => data.colliders.push({ shape: 'cylinder', position: [x, y + height / 2, z], radius, halfHeight: height / 2 });
const block = (data: WorldData, x: number, z: number, hx: number, hz: number, height: number, ry = 0, y = laneRise(x, z)) => data.colliders.push({ shape: 'box', position: [x, y + height / 2, z], halfSize: [hx, height / 2, hz], rotationY: ry });

/** The hill as one surface to walk on. It starts where the ground leaves the level floor of the city. */
function hill(data: WorldData): void {
  const cell = 0.5, x0 = LANE_FIELD.x0 - 0.4, z0 = LANE_FIELD.z0 - 0.4, nx = Math.round((-42 - x0) / cell) + 1, nz = Math.round((LANE_FIELD.z1 + 0.4 - z0) / cell) + 1;
  const vertices = new Float32Array(nx * nz * 3), indices = new Uint32Array((nx - 1) * (nz - 1) * 6);
  for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 3) {
    const x = x0 + i * cell, z = z0 + j * cell;
    vertices[k] = x;
    vertices[k + 1] = laneRise(x, z);
    vertices[k + 2] = z;
  }
  for (let j = 0, k = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++, k += 6) {
    const a = j * nx + i;
    indices.set([a, a + nx, a + 1, a + 1, a + nx, a + nx + 1], k);
  }
  data.colliders.push({ shape: 'mesh', vertices, indices });
}

const shineAt = (data: WorldData, x: number, z: number, colors: readonly string[], strength: number) => data.shines.push({ at: [x, laneRise(x, z) + 0.35, z], colors, strength: strength * 0.5 });

/** How each family has decorated its door and its gate. */
const STYLE: Record<string, { gate: GateKind; paint: string; porch: { w: number; d: number; eaves: number; posts: boolean } | null; mix: LightMix }> = {
  cat: { gate: 'iron', paint: '', porch: null, mix: LIGHT.classic },
  bell: { gate: 'picket', paint: PAINT.pine, porch: { w: 2.0, d: 1.05, eaves: 2.66, posts: false }, mix: LIGHT.white },
  baker: { gate: 'picket', paint: PAINT.cream, porch: { w: 2.1, d: 1.3, eaves: 2.62, posts: true }, mix: LIGHT.rose },
  candle: { gate: 'iron', paint: '', porch: { w: 1.9, d: 1.0, eaves: 2.62, posts: false }, mix: LIGHT.gold },
  painter: { gate: 'plank', paint: PAINT.teal, porch: { w: 2.2, d: 1.35, eaves: 2.6, posts: true }, mix: LIGHT.party },
  sexton: { gate: 'picket', paint: WOOD.pale, porch: { w: 1.9, d: 1.0, eaves: 2.6, posts: false }, mix: LIGHT.gold },
  post: { gate: 'picket', paint: WOOD.pale, porch: { w: 2.3, d: 1.45, eaves: 2.6, posts: true }, mix: LIGHT.white },
  holly: { gate: 'iron', paint: '', porch: { w: 2.2, d: 1.1, eaves: 2.72, posts: false }, mix: LIGHT.ruby },
  fiddler: { gate: 'plank', paint: PAINT.mustard, porch: { w: 2.0, d: 1.05, eaves: 2.62, posts: false }, mix: LIGHT.ice },
};

/** One house with its porch, its wall and its gate. */
function homestead(site: Site, lot: LaneHome): void {
  const { b, data } = site, { spec, y, wall, gate } = lot, style = STYLE[lot.id], place = { x: lot.x, y, z: lot.z, ry: lot.ry }, half = spec.width / 2;
  house(site, spec, place);
  b.part(`porch-${lot.id}`, () => b.at(place, () => b.at({ x: doorX(lot) }, () => {
    if (style.porch) gablePorch(site, style.porch.w, style.porch.d, style.porch.eaves, spec.roofColor, style.mix, style.porch.posts, spec.seed);
    else broadPorch(site, style.mix);
    // Light from the door falls on the steps.
    site.lamp(0, 2.0, 1.25, 7, 5.5, { alwaysOn: true });
  })));
  if (style.porch?.posts) for (const side of [-1, 1]) { const [x, z] = homePoint(lot, doorX(lot) + side * (style.porch.w / 2 - 0.1), style.porch.d - 0.1); stake(data, x, z, 0.12, 2.5, y); }
  for (const across of [-0.32, 0.05, 0.36]) { const [x, z] = homePoint(lot, across * spec.width, 1.0); shineAt(data, x, z, [SPARK.gold, SPARK.warm], 3.2); }

  // The wall, in two halves with the gate between them.
  const top = (x: number, z: number) => Math.max(y, slope(x, z)) + 0.6, foot = (x: number, z: number) => Math.min(y, slope(x, z));
  for (const [name, line] of [['a', wall.slice(0, gate + 1)], ['b', wall.slice(gate + 1)]] as const) {
    b.part(`wall-${lot.id}-${name}`, () => curvedWall(site, line, top, foot));
    const path = softLine(line, 0.8);
    for (let i = 1; i < path.length; i++) {
      const p = path[i - 1], q = path[i], x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, low = foot(x, z) - 0.3;
      block(data, x, z, Math.hypot(q.x - p.x, q.z - p.z) / 2 + 0.06, 0.2, top(x, z) + 0.12 - low, Math.atan2(-(q.z - p.z), q.x - p.x), low);
    }
  }
  const way = gateOf(lot);
  b.part(`gate-${lot.id}`, () => {
    for (const side of [-1, 1]) {
      const x = way.x + side * (way.width / 2) * Math.cos(way.ry), z = way.z - side * (way.width / 2) * Math.sin(way.ry);
      b.at({ x, y: y - 0.02, z, ry: way.ry }, () => pier(site));
      stake(data, x, z, 0.3, 1.4, y);
    }
    // It stands open towards the house.
    const [hx, hz] = homePoint(lot, 0, 0), inward = Math.sin(way.ry) * (hx - way.x) + Math.cos(way.ry) * (hz - way.z) > 0 ? -1 : 1;
    b.at({ x: way.x - (way.width / 2 - 0.27) * Math.cos(way.ry), y, z: way.z + (way.width / 2 - 0.27) * Math.sin(way.ry), ry: way.ry + inward * 1.35 }, () => gateLeaf(site, way.width - 0.56, style.gate, style.paint));
  });
  const [dx, dz] = doorOf(lot, 1.5);
  data.spot(`lane-door-${lot.id}`, dx, dz, lot.ry, 'lane');
  shineAt(data, way.x, way.z, [SPARK.warm], 2.4);
  if (half < 0) return;
}

/** In a garden, on its level ground. */
const within = (site: Site, id: string, across: number, along: number, turn: number, name: string, draw: () => void) => {
  const lot = homeOf(id), [x, z] = homePoint(lot, across, along);
  site.b.part(`${id}-${name}`, () => site.b.at({ x, y: groundHeight(x, z) - 0.04, z, ry: lot.ry + turn }, draw));
  return [x, z] as const;
};

function gardens(site: Site): void {
  const { data } = site, right = site.chunk('lane-right'), far = site.chunk('lane-far'), top = site.chunk('lane-top');
  const figure = (s: Site, name: string, x: number, z: number, ry: number, colors: readonly string[], draw: () => void) => {
    s.b.part(`light-${name}`, () => s.b.at({ x, y: groundHeight(x, z) - 0.02, z, ry }, draw));
    shineAt(data, x, z, colors, 6.5);
    stake(data, x, z, 0.42, 1.5);
  };
  // The cat's cottage: a deer and a snowman of light, and hedges under a net of lights.
  figure(site, 'deer', -51.3, 5.6, 0.75, [SPARK.gold, SPARK.white], () => reindeer(site, 'stand'));
  figure(site, 'snowman', -55.0, 3.5, 1.25, [SPARK.gold, SPARK.white], () => snowmanOfLight(site, { hat: SPARK.gold, scarf: SPARK.ruby }));
  figure(right, 'deer-2', -55.7, -7.8, 0.55, [SPARK.gold, SPARK.white], () => reindeer(right, 'stand', { body: SPARK.warm }));
  figure(top, 'snowman-2', -93.6, -14.7, 1.5, [SPARK.white, SPARK.blue], () => snowmanOfLight(top, { hat: SPARK.blue, scarf: SPARK.green }));

  const row = (s: Site, id: string, from: Point, to: Point, height: number, mix: LightMix) => {
    const lot = homeOf(id), p = homePoint(lot, ...from), q = homePoint(lot, ...to), mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const;
    s.b.part(`hedge-${id}-${from[0]}`, () => hedge(s, [p, mid, q], height, () => lot.y, mix));
    block(data, mid[0], mid[1], Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, 0.3, height + 0.1, Math.atan2(-(q[1] - p[1]), q[0] - p[0]), lot.y);
  };
  row(site, 'cat', [-4.9, 1.15], [-1.3, 1.1], 0.62, LIGHT.white);
  row(site, 'cat', [4.6, 3.8], [6.5, 3.1], 0.6, LIGHT.gold);
  row(right, 'post', [0.6, 1.0], [4.8, 1.0], 0.62, LIGHT.white);
  row(far, 'candle', [-3.5, 1.1], [-1.9, 1.1], 0.5, LIGHT.gold);
  row(top, 'fiddler', [-3.8, 1.0], [-0.4, 1.0], 0.55, LIGHT.ice);
  row(far, 'baker', [-0.4, 1.0], [-3.9, 1.0], 0.55, LIGHT.classic);

  for (const [s, x, z, h, mix] of [
    [site, -65.3, 2.3, 3.1, LIGHT.classic], [right, -51.2, -8.6, 3.4, LIGHT.classic], [far, -93.0, -2.0, 2.6, LIGHT.white], [far, -84.2, 1.0, 2.3, LIGHT.gold], [top, -92.4, -20.4, 3.4, LIGHT.party], [top, -78.6, -18.4, 2.8, LIGHT.ice], [top, -89.4, -24.2, 2.4, LIGHT.white],
    [right, -69.9, -8.0, 2.1, LIGHT.ruby], [site, -48.6, 8.4, 4.6, LIGHT.white],
  ] as const) garden(s, x, z, h, mix);
  for (const [s, x, z, r, mix] of [
    [site, -48.0, 6.3, 0.62, LIGHT.classic], [right, -47.4, -7.2, 0.62, LIGHT.classic], [right, -62.1, -7.9, 0.42, LIGHT.white], [site, -67.0, 0.4, 0.42, LIGHT.white], [site, -70.6, -0.1, 0.44, LIGHT.gold], [far, -77.6, 1.3, 0.46, LIGHT.rose],
    [far, -92.4, -7.6, 0.5, LIGHT.gold], [right, -76.4, -6.6, 0.4, LIGHT.ruby], [top, -95.4, -15.6, 0.5, LIGHT.blue], [top, -83.8, -27.4, 0.45, LIGHT.gold], [top, -76.6, -22.2, 0.44, LIGHT.ice], [far, -85.6, -10.4, 0.5, LIGHT.white],
  ] as const) shrub(s, x, z, r, mix);
}

/** Things that already know how to stand in the snow, lifted onto the hill. */
function garden(site: Site, x: number, z: number, height: number, mix: LightMix): void {
  site.b.at({ y: groundHeight(x, z) - 0.06 }, () => gardenFir(site, x, z, height, mix));
  shineAt(site.data, x, z, mix, 3.4);
  stake(site.data, x, z, Math.min(0.9, height * 0.2), 1.6);
}
function shrub(site: Site, x: number, z: number, size: number, mix: LightMix): void {
  site.b.at({ y: groundHeight(x, z) - 0.04 }, () => gardenShrub(site, x, z, size, mix));
  shineAt(site.data, x, z, mix, 3);
  stake(site.data, x, z, size * 0.95, 0.9);
}

/** The post office, the letter box, and the three doors that wait for a parcel. */
function post(site: Site): void {
  const { b, data } = site, lot = homeOf('post');
  const box0 = { x: -49.3, z: -3.15 };
  b.part('letter-box', () => b.at({ ...box0, y: laneRise(box0.x, box0.z) + 0.02, ry: 0.95 }, () => {
    letterBox(site);
    snowMound(b, 0.6, 0.52, 0.14, 3, 6, 22);
  }));
  stake(data, box0.x, box0.z, 0.34, 1.7);
  shineAt(data, box0.x + 0.3, box0.z + 0.5, [SPARK.gold, SPARK.warm], 4);
  // A board with a sealed letter hangs from the front of the porch.
  b.part('post-sign', () => b.at({ x: lot.x, y: lot.y, z: lot.z, ry: lot.ry }, () => b.at({ x: doorX(lot), y: 2.34, z: 1.52 }, () => {
    b.use('planks', PAINT.wine, 1.2);
    box(b, 0, 0, 0, 1.15, 0.36, 0.05, 0.016, 3);
    b.use('metal', '#d9a441', 1.3);
    for (const [y, h] of [[0.165, 0.02], [-0.165, 0.02]] as const) box(b, 0, y, 0.02, 1.13, h, 0.03, 0.005);
    b.use('paint', '#f0e6d0', 1.15);
    box(b, 0, 0, 0.035, 0.36, 0.23, 0.02, 0.006);
    b.use('paint', '#8a7a68');
    tube(b, [[-0.17, 0.1, 0.05], [0, -0.02, 0.052], [0.17, 0.1, 0.05]], 0.006, 4);
    b.use('paint', PAINT.red, 1.4);
    b.at({ y: -0.02, z: 0.052, rx: Math.PI / 2 }, () => b.at({}, () => tube(b, [[0, 0, 0], [0, 0.012, 0]], 0.03, 12)));
    b.use('metal', '#d9a441', 1.3);
    for (const side of [-1, 1]) {
      tube(b, Array.from({ length: 13 }, (_, i): Vec3 => { const a = (i / 12) * Math.PI * 2; return [side * 0.38 + Math.cos(a) * 0.065, Math.sin(a) * 0.065, 0.04]; }), 0.011, 6);
      tube(b, [[side * 0.38 - 0.06, 0.02, 0.045], [side * 0.38 - 0.14, 0.08, 0.05]], (t) => 0.01 + t * 0.022, 8);
    }
    b.at({ y: 0.18 }, () => snowPad(b, 1.12, 0.07, 0.06, { step: 0.14, seed: 3 }));
  })));
  // Today's post, on its cart and beside the door.
  const [cx, cz] = within(site, 'post', 2.4, 2.7, 1.3, 'cart', () => handcart(site, () => { for (const [i, z] of [-0.38, 0.02, 0.4].entries()) gift(site, (i % 2) * 0.24 - 0.12, 0, z, 0.42); gift(site, 0.02, 0.36, -0.1, 0.34); }));
  block(data, cx, cz, 0.62, 0.95, 1.1, lot.ry + 1.3);
  const [px, pz] = within(site, 'post', doorX(lot) + 1.55, 0.62, 0, 'pile', () => { gift(site, 0, 0, 0, 0.52, [PAINT.mustard, PAINT.wine]); gift(site, 0.5, 0, 0.12, 0.38, [PAINT.cream, PAINT.red]); gift(site, 0.05, 0.42, 0, 0.32, [PAINT.green, PAINT.gold]); });
  block(data, px, pz, 0.5, 0.35, 0.7, lot.ry);

  const at = (id: string, name: string, x: number, y: number, z: number, draw: (s: Site) => void) => {
    const home = homeOf(id), s = site.chunk(home.chunk);
    s.b.part(`${name}-${id}`, () => s.b.at({ x: home.x, y: home.y, z: home.z, ry: home.ry }, () => s.b.at({ x: doorX(home) + x, y, z }, () => draw(s))));
  };
  at('holly', 'holly', 0, 0.32, 0, (s) => hollyDoor(s, 1.06, 2.12));
  at('bell', 'bell', 0, 3.2, 1.42, (s) => brassBell(s.b, 0.82));
  const candle = homeOf('candle'), free = candle.spec.width / 2 + Math.abs(doorX(candle)) - 0.9;
  at('candle', 'candles', -Math.sign(doorX(candle)) * (0.9 + free / 4), 1.0, 0.04, (s) => windowCandles(s, 1.1));
}

/** Bare trees with snow on their boughs. Paper lanterns hang where the branches fork. */
function trees(site: Site, lanterns: PaperLantern[]): void {
  const { b, data } = site;
  for (const [i, [x, z, height, count]] of ([[-48.9, 5.5, 7.4, 6], [-49.6, -5.7, 7.2, 6], [-87.0, 2.0, 7.0, 5], [-83.4, -10.6, 6.4, 5], [-91.9, -21.6, 6.6, 4], [-79.6, -16.6, 6.0, 4]] as const).entries()) {
    const y = laneRise(x, z), hooks: Vec3[] = [];
    b.part(`tree-${i}`, () => b.at({ y }, () => bareTree(site, x, z, height, null, 1210 + i * 7, hooks)));
    stake(data, x, z, 0.3, 3);
    // Spread them round the crown, none too low for a head and none close to another.
    const taken: Vec3[] = [], dice = new Dice(seeded(1300 + i).next);
    // Those that already burn before the restoration come first.
    const late = (p: Vec3) => (turnOf(p[0], p[2]) < 0.6 ? 0 : 3);
    for (const hook of [...hooks].sort((p, q) => p[1] + late(p) - q[1] - late(q))) {
      if (taken.length >= count) break;
      if (hook[1] - y < 2.75 || taken.some((t) => Math.hypot(t[0] - hook[0], t[1] - hook[1], t[2] - hook[2]) < 1.25)) continue;
      taken.push(hook);
      lanterns.push({ shape: LANTERN_SHAPES[(taken.length + i) % 3], at: hook, size: dice.range(0.46, 0.6), tint: PAPER[(taken.length * 2 + i) % PAPER.length] });
    }
    // Their light stands between the tree and the house behind it, so it warms the wall and not only the bark.
    data.lamps.push({ position: [x - 2.6, y + 2.7, z - Math.sign(z + 5) * (i ? 0 : 1.6)], color: '#ffa05a', intensity: i ? 9 : 14, range: i ? 8 : 10, district: 'lane', alwaysOn: true });
  }
  // One is full of small lights instead, between the post office and the holly house.
  b.part('tree-lit', () => b.at({ y: laneRise(-70.6, -9.9) }, () => bareTree(site, -70.6, -9.9, 5.6, LIGHT.white, 1290)));
  stake(data, -70.6, -9.9, 0.25, 3);
  shineAt(data, -70.6, -9.9, LIGHT.white, 5);
}

/** A hook in the front of a house, `across` its width and `up` from its garden. */
const hook = (id: string, across: number, up: number): Vec3 => {
  const lot = homeOf(id), [x, z] = homePoint(lot, across, lot.spec.jetty + 0.12);
  return [x, lot.y + up, z];
};

/** Ropes from house to house, from the arch to the top of the lane, with the number of their lanterns. */
const ROPES: readonly (readonly [Vec3, Vec3, sag: number, count: number, size: number])[] = [
  [hook('bell', 0.7, 8.4), [-40.5, 8.3, -6.4], 1.1, 13, 0.6],
  [hook('cat', 4.4, 4.9), hook('post', -4.2, 5.0), 0.75, 8, 0.5],
  [hook('bell', 3.1, 5.9), hook('holly', 2.4, 6.0), 0.85, 8, 0.5],
  [hook('holly', -3.2, 5.9), hook('baker', -3.4, 5.0), 0.8, 7, 0.5],
  [hook('baker', 3.8, 5.0), hook('candle', -3.0, 5.9), 0.9, 9, 0.5],
  [hook('fiddler', 3.4, 4.9), hook('painter', -3.4, 5.0), 1.1, 14, 0.5],
  [hook('fiddler', -3.4, 4.9), hook('sexton', 2.6, 5.8), 0.8, 8, 0.5],
];

function ropes(site: Site, lanterns: PaperLantern[]): void {
  const { b, data } = site;
  for (const [k, [from, to, sag, count, size]] of ROPES.entries()) {
    b.part(`rope-${k}`, () => {
      b.use('cloth', '#6e5846');
      tube(b, hang(from, to, sag, 26), 0.013, 6);
      b.use('metal', '#4a4d58');
      for (const end of [from, to]) box(b, end[0], end[1], end[2], 0.09, 0.09, 0.09, 0.02);
    });
    const dice = new Dice(seeded(1400 + k).next);
    for (let i = 0; i < count; i++) {
      const span = Math.hypot(to[0] - from[0], to[2] - from[2]), dx = (to[0] - from[0]) / span, dz = (to[2] - from[2]) / span, near = (i + 0.5 + dice.spread(0.14)) / count;
      const t = near + burning(from[0] + dx * span * near, from[2] + dz * span * near, dx, dz, (0.3 * span) / count) / span;
      lanterns.push({
        shape: LANTERN_SHAPES[(i * 2 + k) % 3] satisfies LanternShape, size: size * dice.range(0.84, 1.18), tint: PAPER[(i * 3 + k) % PAPER.length],
        at: [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t],
      });
    }
    // A few real lights for all of them.
    for (const t of k ? [0.5] : [0.3, 0.62]) data.lamps.push({ position: [from[0] + (to[0] - from[0]) * t, from[1] - sag - 1.3, from[2] + (to[2] - from[2]) * t], color: '#ff9a4c', intensity: 11, range: 11, district: 'lane', alwaysOn: true });
  }
}

/** Every lantern lets a round of orange light fall on the snow below it, weaker the higher it hangs. */
const lanternLight = (lanterns: readonly PaperLantern[]) => lanterns.map(({ at: [x, y, z], size }) => {
  const ground = laneRise(x, z);
  return { at: [x, ground + 1.5, z] as Vec3, strength: (size / 0.5) * Math.max(1.7, 4.4 - (y - size - ground) * 0.4) };
});

/** The place next to `(x, z)` on a line in direction `(dx, dz)` whose lamp already burns before the restoration, at most `reach` metres along it. */
function burning(x: number, z: number, dx: number, dz: number, reach: number): number {
  for (let s = 0; s <= reach; s += 0.08) for (const side of [s, -s]) if (turnOf(x + dx * side, z + dz * side) < 0.6) return side;
  return 0;
}

/** Lamps, benches, and the small things that show that people live here. */
function life(site: Site): void {
  const { b, data } = site, far = site.chunk('lane-far'), top = site.chunk('lane-top'), right = site.chunk('lane-right');
  for (const [i, [s, x, z, on]] of ([[site, -44.2, 3.3, 1], [right, -57.2, -4.55, 1], [site, -72.6, -1.75, 0], [right, -82.3, -6.1, 1], [far, -90.1, -11.7, 0], [top, -84.9, -22.0, 1]] as const).entries()) {
    s.b.part(`lamp-${i}`, () => s.b.at({ x, y: laneRise(x, z) + 0.02, z, ry: i }, () => streetLamp(s, { wreath: i % 2 === 0, intensity: 13, range: 10, alwaysOn: on === 1 })));
    stake(data, x, z, 0.18, 3);
    shineAt(data, x, z, [SPARK.orange, SPARK.gold], 3.4);
  }
  for (const [i, [s, x, z, ry]] of ([[far, -89.4, 1.5, 2.75], [right, -81.4, -8.2, -0.35], [top, -86.7, -21.2, 0.55]] as const).entries()) {
    s.b.part(`bench-${i}`, () => s.b.at({ x, y: groundHeight(x, z) - 0.04, z, ry }, () => bench(s)));
    block(data, x, z, 0.85, 0.3, 0.8, ry);
    data.spot(`lane-bench-${i + 1}`, x + Math.sin(ry) * 0.85, z + Math.cos(ry) * 0.85, ry, 'lane');
  }

  // The way up to the cat: crates, a store full of logs, and the porch.
  const cat = homeOf('cat'), place = { x: cat.x, y: cat.y, z: cat.z, ry: cat.ry }, { low, high, store } = CLIMB;
  b.part('climb', () => b.at(place, () => {
    b.at({ x: low.x, z: low.z, ry: 0.08 }, () => crate(site, 0.86, 'snow'));
    b.at({ x: high.x, z: high.z, ry: -0.05 }, () => { crate(site, 0.86, 'snow'); b.at({ y: 0.67, ry: 0.12 }, () => crate(site, 0.86, 'snow')); });
    b.at({ x: store.x, z: store.z }, () => {
      const w = 1.14, d = 1.1, h = store.top - 0.16;
      b.use('timber', TIMBER.brown);
      for (const x of [-w / 2 + 0.05, w / 2 - 0.05]) for (const z of [-d / 2 + 0.05, d / 2 - 0.05]) box(b, x, h / 2, z, 0.1, h, 0.1, 0.016, 2);
      for (const side of [-1, 1]) for (let i = 0; i < 6; i++) { b.use('planks', WOOD.old, 0.85 + ((i * 5) % 4) * 0.08); box(b, side * (w / 2 - 0.02), 0.22 + i * 0.29, 0, 0.03, 0.24, d - 0.06, 0.008); }
      b.at({ y: 0.08, z: 0.08 }, () => woodpile(site, w - 0.2, 8));
      b.use('planks', WOOD.old, 0.9);
      box(b, 0, h, 0, w + 0.14, 0.07, d + 0.14, 0.014, 2);
      b.at({ y: h + 0.03 }, () => snowPad(b, w + 0.14, d + 0.14, 0.19, { step: 0.2, seed: 6.1, over: 0.07 }));
    });
    b.at({ x: doorX(cat) - 0.72, y: CLIMB.porch + 0.08, z: 0.72, ry: 0.5, s: 1.25 }, () => sleepingCat(b));
  }));
  const solid = (x: number, z: number, hx: number, hz: number, from: number, to: number) => { const [wx, wz] = homePoint(cat, x, z); block(data, wx, wz, hx, hz, to - from, cat.ry, cat.y + from); };
  solid(low.x, low.z, low.half, low.half, -0.3, low.top);
  solid(high.x, high.z, high.half, high.half, -0.3, high.top);
  solid(store.x, store.z, store.half, 0.58, -0.3, store.top);
  solid(doorX(cat), CAT_PORCH.d / 2, CAT_PORCH.w / 2 + 0.05, CAT_PORCH.d / 2, 2.3, CLIMB.porch);
  for (const side of [-1, 1]) solid(doorX(cat) + side * (CAT_PORCH.w / 2 - 0.16), CAT_PORCH.d / 2 + 0.1, 0.09, CAT_PORCH.d / 2 - 0.14, -0.3, 2.3);

  // The lost sledge has tipped over at the end of its tracks.
  const [sx, sz] = YARD[YARD.length - 1];
  right.b.part('lost-sledge', () => right.b.at({ x: sx + 0.35, y: groundHeight(sx, sz) + 0.12, z: sz - 0.95, ry: 0.9, rz: 0.5 }, () => sledge(right, PAINT.red, true)));
  block(data, sx + 0.35, sz - 0.95, 0.3, 0.55, 0.5, 0.9);
  far.b.part('music-box', () => far.b.at({ x: HUM.x, y: groundHeight(HUM.x, HUM.z) - 0.03, z: HUM.z, ry: -2.0 }, () => musicBox(far)));
  stake(data, HUM.x, HUM.z, 0.32, 0.6);
  data.lamps.push({ position: [HUM.x - 0.3, laneRise(HUM.x, HUM.z) + 1.2, HUM.z + 0.4], color: '#ffc27a', intensity: 6, range: 5.5, district: 'lane', alwaysOn: true });

  const thing = (s: Site, name: string, x: number, z: number, ry: number, half: Point, height: number, draw: () => void) => {
    s.b.part(name, () => s.b.at({ x, y: groundHeight(x, z) - 0.04, z, ry }, draw));
    block(data, x, z, half[0], half[1], height, ry);
  };
  thing(right, 'sledge-2', -52.9, -7.6, 2.2, [0.3, 0.6], 0.35, () => sledge(right, PAINT.green));
  thing(far, 'barrel', -78.0, 2.8, 0, [0.34, 0.34], 1, () => barrel(far));
  thing(top, 'logs', -94.9, -21.4, 0.9, [0.6, 0.32], 0.7, () => woodpile(top, 1.2, 4));
  thing(far, 'crates', -94.6, -.4, 0.4, [0.4, 0.35], 0.6, () => crate(far, 0.62, 'fir'));
  b.part('robin', () => { const lot = homeOf('cat'), [x, z] = lot.wall[lot.gate]; b.at({ x, y: lot.y + 1.44, z, ry: 1.9, s: 1.2 }, () => robin(b)); });
  clods(site, LANE.slice(3).map(([x, z]) => [x, z + 1.9] as const), 0.25, 1.6);
  clods(site, LANE.slice(3).map(([x, z]) => [x, z - 1.9] as const), 0.25, 1.6);
}

/** Taller walls, firs and deep snow close the gaps between the houses. Only the gate to the hill stands open. */
function edges(site: Site): void {
  const { data } = site, right = site.chunk('lane-right'), far = site.chunk('lane-far'), top = site.chunk('lane-top');
  const wall = (s: Site, line: readonly Point[]) => {
    for (let i = 1; i < line.length; i++) {
      const [p, q] = [line[i - 1], line[i]], length = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(length / 3.2), ry = Math.atan2(-(q[1] - p[1]), q[0] - p[0]);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, y = laneRise(x, z);
        s.b.part(`edge-${x.toFixed(1)}`, () => s.b.at({ x, y: y - 0.12, z, ry }, () => stoneWall(s, length / n, 1.7)));
        block(data, x, z, length / n / 2 + 0.12, 0.3, 3, ry, y - 0.3);
      }
    }
  };
  wall(site, [[-40.2, 5.5], [-42.8, 9.8], [-46.6, 11.8], [-51.4, 12.2]]);
  wall(right, [[-40.2, -5.5], [-42.6, -9.6], [-47.2, -13.2], [-54.6, -14.6]]);
  wall(site, [[-60.2, 6.6], [-66.2, 7.0]]);
  wall(site, [[-75.4, 5.0], [-77.4, 6.2]]);
  wall(far, [[-84.6, 4.6], [-88.4, 3.7], [-93.6, 2.9], [-98.2, -0.4]]);
  wall(far, [[-97.4, -8.6], [-95.6, -11.2], [-98.2, -13.4]]);
  wall(top, [[-97.6, -21.6], [-94.8, -24.8], [-90.9, -26.8]]);
  wall(top, [[-85.2, -30.2], [-81.6, -30.6], [-78.3, -29.9]]);
  wall(top, [[-73.2, -31.6], [-70.0, -30.4]]);
  wall(right, [[-67.0, -14.6], [-70.8, -17.4], [-75.4, -17.9]]);
  wall(right, [[-75.4, -17.2], [-77.9, -15.4], [-81.8, -13.4]]);
  for (const [s, x, z, h] of [
    [site, -42.4, 11.9, 6.4], [site, -45.6, 13.6, 7.2], [right, -44.2, -13.0, 6.8], [right, -48.6, -15.4, 7.4], [site, -63.2, 9.0, 6.2], [site, -74.4, 3.4, 4.2], [far, -90.2, 5.6, 6.8], [far, -95.4, 4.4, 7.4], [far, -99.6, -10.8, 6.6],
    [top, -98.4, -25.2, 7.2], [top, -94.2, -28.4, 6.4], [top, -81.2, -32.6, 7.0], [top, -71.2, -32.6, 6.4], [right, -69.0, -18.4, 6.2], [right, -67.9, -16.0, 3.0],
  ] as const) garden(s, x, z, h, [LIGHT.white, LIGHT.classic, LIGHT.gold, LIGHT.party][Math.abs(Math.round(x)) % 4]);

  // The gate to the stairs of Observatory Hill. Its leaves stand open, away from the lane.
  const gate = { x: -75.7, z: -30.6, ry: -0.41 }, y = laneRise(gate.x, gate.z), { b } = top;
  // The wall on its left runs on up to the pier and ends inside it. The one on the right is built by `activities/lane-wall.ts`.
  const pier: Point = [gate.x - 1.63 * Math.cos(gate.ry), gate.z + 1.63 * Math.sin(gate.ry)], last: Point = [-78.3, -29.9], reach = Math.hypot(pier[0] - last[0], pier[1] - last[1]), stop = 1 - 0.26 / reach;
  wall(top, [last, [last[0] + (pier[0] - last[0]) * stop, last[1] + (pier[1] - last[1]) * stop]]);
  b.part('hill-gate', () => b.at({ ...gate, y }, () => gardenGate(top, 2.6, 1.35)));
  for (const side of [-1, 1]) stake(data, gate.x + side * 1.63 * Math.cos(gate.ry), gate.z - side * 1.63 * Math.sin(gate.ry), 0.42, 2.6, y);
}

/** Simple houses higher up the slope, and the dark wood behind them. */
function beyond(site: Site): void {
  const { b } = site;
  for (const [x, z, ry, row] of [
    [-52, 23, 3.05, 0], [-64, 21, 3.2, 1], [-77, 21, 3.05, 0], [-90, 17, 2.8, 1], [-103, 11, 2.3, 0], [-113, -3, 1.6, 1], [-114, -16, 1.5, 0], [-110, -29, 1.1, 1], [-98, -38, 0.6, 0], [-52, -26, -0.1, 1], [-62, -27, 0.1, 0],
  ] as const) b.at({ y: Math.max(0, laneRise(x, z)) - 0.1 }, () => townhouse(site, x, z, ry, row, x > -65 && z < 0));
  const firs = firSet(site, true), dice = new Dice(seeded(971).next);
  for (let i = 0; i < 60; i++) {
    const a = 0.35 + (i / 59) * (Math.PI * 2 - 1.5), r = dice.range(33, 47), x = -73 + Math.sin(a + Math.PI / 2) * r * 1.02, z = -7 + Math.cos(a + Math.PI / 2) * r * 0.86;
    if ((x > -47 && Math.abs(z) < 24) || nearWay(x, z).d < 5.5) continue;
    // They stand in the quiet snow behind the houses, which lies lower than the slope, and are taller by as much.
    const y = groundHeight(x, z) - 0.2, foot = Math.min(y, quietSnow(x, z) - 0.3);
    firs.add([x, foot, z], dice.range(6, 11) + y - foot, i);
  }
}

/** The three parcels, twice each. The game shows at most one of the two. */
function parcels(detail: number): Assembly {
  const assembly = new Assembly(), data = new WorldData();
  const wraps: Record<Parcel, readonly [string, string]> = { sled: [PAINT.blue, PAINT.gold], musicbox: [PAINT.cream, PAINT.red], cat: [PAINT.green, PAINT.gold] };
  const [ex, ez] = YARD[YARD.length - 1], cat = homeOf('cat'), [cx, cz] = homePoint(cat, doorX(cat) + 0.35, 0.6);
  const lost: Record<Parcel, Vec3> = {
    sled: [ex - 0.35, groundHeight(ex - 0.35, ez - 0.5) - 0.03, ez - 0.5],
    musicbox: [HUM.x + 0.5, groundHeight(HUM.x + 0.5, HUM.z - 0.6) - 0.03, HUM.z - 0.6],
    cat: [cx, cat.y + CLIMB.porch + 0.05, cz],
  };
  PARCELS.forEach((id, i) => {
    const lot = homeOf(DOORS[id].home), [dx, dz] = homePoint(lot, doorX(lot) + 0.95, 0.72);
    for (const [k, [x, y, z]] of [lost[id], [dx, groundHeight(dx, dz) - 0.03, dz] as Vec3].entries()) {
      const site = new Site(assembly, data, 'lane', `parcel-${id}-${k}`, new Dice(seeded(1500 + i).next), detail);
      gift(site, x, y, z, 0.46, wraps[id]);
    }
  });
  return assembly;
}

function story(data: WorldData): void {
  const spot = (id: string, x: number, z: number, facing = 0, y = 0) => data.spot(id, x, z, facing, 'lane', y);
  spot('wave.lane', -50, 0);
  spot('npc.clove', -51.0, -2.55, 1.1);
  spot('clue.sledTracks', YARD[0][0], YARD[0][1] + 0.2, Math.PI);
  const [ex, ez] = YARD[YARD.length - 1];
  spot('parcel.sled', ex, ez + 0.3);
  spot('clue.musicbox', HUM.x - 0.75, HUM.z + 0.2, 1.6);
  spot('parcel.musicbox', HUM.x + 0.2, HUM.z - 1.15);
  const cat = homeOf('cat'), [px, pz] = homePoint(cat, doorX(cat) + 0.7, 1.15), [qx, qz] = homePoint(cat, doorX(cat) + 0.3, 2.7);
  spot('parcel.cat', px, pz, cat.ry, cat.y + CLIMB.porch);
  spot('clue.cat', qx, qz, cat.ry + Math.PI);
  for (const id of PARCELS) {
    const lot = homeOf(DOORS[id].home), [x, z] = doorOf(lot, 1.45);
    spot(DOORS[id].door, x, z, lot.ry + Math.PI);
  }
  for (const [id, x, z] of [['present.12', -74.0, 1.2], ['candy.27', -53.4, 0.4], ['candy.28', -68.2, -5.6], ['candy.29', -88.0, -0.6], ['candy.30', -80.4, -26.8]] as const) spot(id, x, z);
  data.paths.set('lane-way', [[-22, 0] as const, [-28, 0] as const, ...LANE.slice(0, 19).map(([x, z]) => [x, z] as const)].map(([x, z]): Vec3 => [x, groundHeight(x, z), z]));
}
