import { Color } from 'three';
import type { ColliderDesc, LampDesc, Spot, Vec3 } from '../../contracts';
import { Dice, seeded } from '../kit/math';
import { linearRgb, type Builder, type MatKey } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { Assembly, memoryOf, type Baked } from '../kit/scene';
import { ball, box, curve, lathe, tube } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { lotPoint } from '../layout';
import { BRANCHES, CAROUSEL, GAMES, HOMES, STALLS, WAY } from '../marketPlan';
import { IRON, LIGHT, MOODS, PAINT, PARTY_MIX, SPARK, TIMBER, WOOD, type BulbColor } from '../palette';
import { cabin, cabinMood, cabinRidge } from '../parts/cabin';
import { carouselBody, carouselSteps, mounts, type Mount } from '../parts/carousel';
import { giantBauble } from '../parts/festive';
import { firSet } from '../parts/fir';
import { bow, garland } from '../parts/greenery';
import { clods, marketGround } from '../parts/ground';
import { anchorsOf, house } from '../parts/house';
import { lightString, sparkString } from '../parts/houseLights';
import { bowOfLight, caneOfLight, giftOfLight, reindeer, sleighOfLight, snowmanOfLight, starOfLight } from '../parts/lightFigures';
import { lanternBody } from '../parts/openings';
import { barrel, bench, crate, festoon, gardenFir, gardenShrub, handcart, pottedFir, robin, sledge, stoneWall, streetLamp, woodpile } from '../parts/props';
import { gift } from '../parts/shop';
import { Site, WorldData, type SmokeDesc, type Vent } from '../site';
import { groundHeight } from '../terrain';
import { townhouse } from './skyline';

/**
 * Merry Market, east of the arch: huts on both sides of a cobbled way, the carousel at its end, crooked houses around it and
 * strings of light over everything. Pure building without materials, so that it can run in a worker beside the city.
 */

export interface MarketBake {
  /** Everything that stands still. */
  town: Baked;
  /** The turning part of the carousel around its own middle. */
  body: Baked;
  mounts: Record<Mount, { near: Pick<Builder, 'buffers'>; far: Pick<Builder, 'buffers'> }>;
  colliders: ColliderDesc[];
  spots: Spot[];
  paths: [string, readonly Vec3[]][];
  lamps: LampDesc[];
  smoke: SmokeDesc[];
  vents: Vent[];
  fires: Vec3[];
}

/** Posts that carry the strings of light, with the height of their tops. */
const POSTS = { gate: [49.2, 4.3, 5.7], mid: [57.0, 4.75, 6.3], far: [66.6, 7.0, 5.9] } as const;
const FENCE_X = 47.6;

export function buildMarket(detail: number): MarketBake {
  const data = new WorldData(), assembly = new Assembly();
  let stream = 700;
  const site = (chunk: string) => new Site(assembly, data, 'market', chunk, new Dice(seeded(stream++).next), detail);
  const fires: Vec3[] = [];

  marketGround(site('market-00-ground'));
  homes(site('market-north'));
  huts(site('market-left'));
  entrance(site('market-gate'));
  carousel(site('carousel-steps'));
  lights(site('market-lights'));
  life(site('market-life'), fires);
  borders(site('market-north'));
  strings(site('market-lights'));
  beyond(site('market-beyond'));
  story(data);
  paths(data);

  const wash: Wash[] = assembly.drawn('-ground').map((ground) => new Wash(ground, 2.9, true, LIT_GROUND));
  for (const each of wash) {
    for (const { at: [x, y, z], colors, strength } of data.shines) each.add([x, y, z], [x, y + 0.5, z], colors, strength);
    each.apply();
  }
  shineOnStones(assembly, wash[0]);
  for (const [id, spot] of data.spots) data.spots.set(id, { ...spot, position: [spot.position[0], groundHeight(spot.position[0], spot.position[2]), spot.position[2]] });

  const rotor = new Assembly();
  carouselBody(new Site(rotor, new WorldData(), 'market', 'carousel-body', new Dice(seeded(740).next), detail));
  const animals = mounts();
  for (const { near, far } of Object.values(animals)) for (const model of [near, far]) for (const buffer of model.buffers.values()) buffer.trim();
  const plain = ({ near, far }: { near: Builder; far: Builder }) => ({ near: { buffers: near.buffers }, far: { buffers: far.buffers } });
  return {
    town: assembly.bake({ min: [38, -0.6, -31], max: [107, 15, 34] }),
    body: rotor.bake({ min: [-6, 0, -6], max: [6, 10, 6] }),
    mounts: { horse: plain(animals.horse), deer: plain(animals.deer), sleigh: plain(animals.sleigh) },
    colliders: data.colliders, spots: [...data.spots.values()], paths: [...data.paths], lamps: data.lamps, smoke: data.smoke, vents: data.vents, fires,
  };
}

const LIT_GROUND: readonly MatKey[] = ['snow', 'snowPacked', 'paint', 'planks', 'timber', 'stone', 'cloth'];

/** The setts are instances, so the shine of the strings goes into their tint. */
function shineOnStones(assembly: Assembly, wash: Wash): void {
  const colour = new Color();
  for (let kind = 0; kind < 3; kind++) {
    const { matrices, tints } = assembly.set(`sett-market-${kind}`, () => new InstanceSet(`sett-market-${kind}`, 'market', []));
    matrices.forEach(({ elements }, i) => {
      const [r, g, b] = linearRgb(tints[i] ?? '#ffffff'), [x, y, z] = wash.on(elements[12], 0, elements[14]);
      // Dry stone under warm lamps, not the wet blue of the open street.
      tints[i] = `#${colour.setRGB(Math.min(1, r * 1.12 * (1 + x)), Math.min(1, g * (1 + y)), Math.min(1, b * 0.9 * (1 + z))).getHexString()}`;
    });
  }
}

/** What can be handed over to another thread instead of being copied. */
export const marketMemory = ({ town, body, mounts: animals }: MarketBake): ArrayBuffer[] => [...new Set([
  ...memoryOf(town), ...memoryOf(body),
  ...memoryOf({ chunks: [], sparks: [], sets: Object.values(animals).map(({ near, far }) => ({ name: '', district: 'market', options: {}, source: new Float32Array(0), tints: null, levels: [near, far].map((model) => ({ until: 0, model })) })) }),
])];

const post = (site: Site, x: number, z: number, radius: number, half: number) => site.data.colliders.push({ shape: 'cylinder', position: [x, half, z], radius, halfHeight: half });
const block = (site: Site, x: number, z: number, hx: number, hz: number, height: number, ry = 0) => site.data.colliders.push({ shape: 'box', position: [x, height / 2, z], halfSize: [hx, height / 2, hz], rotationY: ry });

function homes(site: Site): void {
  for (const home of HOMES) {
    const s = site.chunk(home.chunk), glow = new Wash(s.b, 6.5), half = home.spec.width / 2;
    house(s, home.spec, home);
    // The market throws its light on the lower floors.
    s.b.part(home.spec.id, () => {
      s.b.at(home, () => glow.add(s.b.toWorld(-half, 2.8, 3.2), s.b.toWorld(half, 2.8, 3.2), ['#ffc27a'], 2.3));
      glow.apply();
    });
    const [x, z] = lotPoint(home, anchorsOf(home.spec).doorX, 1.4);
    site.data.spot(`market-door-${home.spec.id.slice(7)}`, x, z, home.ry, 'market');
    for (const across of [-0.3, 0.3]) { const [sx, sz] = lotPoint(home, across * home.spec.width, 0.9); site.shine(sx, sz, [SPARK.gold, SPARK.warm], 3); }
  }
}

function huts(site: Site): void {
  const right = site.chunk('market-right');
  STALLS.forEach((stall, i) => {
    const s = stall.z < 0 ? site : right, { x, z, ry, w, d } = stall, { b, data } = s;
    b.part(`hut-${i}`, () => b.at({ x, z, ry }, () => {
      cabin(s, stall);
      const solid = (lx: number, lz: number, hx: number, hz: number) => { const [px, , pz] = b.toWorld(lx, 0, lz); block(s, px, pz, hx, hz, 2.4, ry); };
      solid(0, d / 2 - 0.22, w / 2 + 0.08, 0.3);
      solid(0, -d / 2, w / 2 + 0.08, 0.1);
      for (const side of [-1, 1]) solid((side * w) / 2, 0, 0.1, d / 2);
      const place = (name: string, lx: number, lz: number, facing: number) => { const [px, , pz] = b.toWorld(lx, 0, lz); data.spot(`market-stall-${i + 1}-${name}`, px, pz, facing, 'market'); };
      place('seller', 0, -0.2, ry);
      place('buyer', -0.42, d / 2 + 0.72, ry + Math.PI);
      place('buyer-2', 0.78, d / 2 + 0.86, ry + Math.PI + 0.25);
      s.shine(-w * 0.25, d / 2 + 1.0, [SPARK.warm], 3.2);
      s.shine(w * 0.25, d / 2 + 1.0, [SPARK.warm], 3.2);
    }));
  });
}

/** Thick timber post with a cap of snow. */
function timberPost(site: Site, height: number, thick: number): void {
  const { b } = site;
  b.use('timber', TIMBER.warm, 0.95);
  box(b, 0, height / 2, 0, thick, height, thick, 0.022, 3);
  b.use('timber', TIMBER.dark);
  box(b, 0, 0.16, 0, thick + 0.1, 0.34, thick + 0.1, 0.03);
  b.at({ y: height - 0.015 }, () => snowDome(b, thick * 0.78, thick * 0.62, height, 14, 0.05));
  snowMound(b, 0.5, 0.46, 0.16, height * 3, 5, 16);
}

/** Large iron lantern on a bracket that reaches towards +X. */
function bracket(site: Site, y: number, reach: number): void {
  const { b } = site;
  b.use('metal', IRON);
  tube(b, [[0.08, y, 0], [reach + 0.1, y, 0]], 0.024, 6);
  tube(b, curve([[0.1, y - 0.62, 0], [0.16, y - 0.3, 0], [reach * 0.55, y - 0.22, 0], [reach * 0.86, y - 0.02, 0]], 5), 0.018, 5);
  tube(b, Array.from({ length: 14 }, (_, i): Vec3 => { const a = i * 0.5, r = 0.1 * (1 - i / 17); return [0.27 + Math.cos(a) * r, y - 0.17 + Math.sin(a) * r, 0]; }), 0.011, 4);
  b.at({ x: reach * 0.55, y: y + 0.02 }, () => snowPad(b, reach * 0.9, 0.09, 0.07, { step: 0.13, seed: y }));
  tube(b, [[reach, y, 0], [reach, y - 0.17, 0]], 0.01, 4);
  b.at({ x: reach, y: y - 0.84, s: 1.32 }, () => lanternBody(site));
}

/** What frames the first look: a snowed-in fence, two posts with lanterns, firs with stars, presents and a barrel. */
function entrance(site: Site): void {
  const { b } = site;
  for (const side of [-1, 1]) {
    // Fence with a stout post on either side of the way in.
    const from = 1.95, to = 8.6, length = to - from, mid = (side * (from + to)) / 2;
    b.at({ x: FENCE_X, z: side * from }, () => {
      b.use('timber', TIMBER.warm);
      box(b, 0, 0.55, 0, 0.44, 1.1, 0.44, 0.03, 2);
      b.use('timber', TIMBER.dark);
      box(b, 0, 1.08, 0, 0.56, 0.1, 0.56, 0.025);
      box(b, 0, 0.12, 0, 0.54, 0.24, 0.54, 0.03);
      b.at({ y: 1.12 }, () => snowDome(b, 0.36, 0.25, side * 4, 16, 0.07));
      b.at({ ry: -Math.PI / 2 }, () => bow(b, 0, 0.8, 0.27, 0.2));
    });
    b.at({ x: FENCE_X, z: mid, ry: Math.PI / 2 }, () => {
      b.use('planks', TIMBER.warm, 1.05);
      for (const y of [0.3, 0.74]) box(b, 0, y, 0, length, 0.11, 0.06, 0.012, 3);
      const n = Math.round(length / 0.26);
      for (let i = 0; i < n; i++) { b.use('planks', TIMBER.warm, 0.85 + ((i * 7) % 5) * 0.07); box(b, -length / 2 + (length * (i + 0.5)) / n, 0.44, 0.05, 0.13, 0.86, 0.035, 0.01); }
      b.use('timber', TIMBER.dark);
      box(b, 0, 0.9, 0.01, length, 0.07, 0.2, 0.014, 3);
      b.at({ y: 0.93 }, () => snowPad(b, length + 0.04, 0.24, 0.2, { step: 0.17, seed: 5 + side, over: 0.07, rough: 0.9 }));
      const swag: Vec3[] = [];
      for (let i = 0; i < 5; i++) for (let k = i ? 1 : 0; k <= 6; k++) swag.push([-length / 2 + (length * (i + k / 6)) / 5, 0.72 - 0.2 * Math.sin((k / 6) * Math.PI), -0.1]);
      garland(site, swag, { radius: 0.09, bulbs: null });
      lightString(site, swag.map(([x, y, z]): Vec3 => [x, y - 0.02, z - 0.08]), PARTY_MIX, { every: 0.2, size: 0.04 });
      for (let i = 1; i < 5; i++) b.at({ x: -length / 2 + (length * i) / 5, y: 0.66, z: -0.16 }, () => { b.use('paint', i % 2 ? PAINT.red : '#d9a441', 1.15); ball(b, 0, 0, 0, 0.075, 12, 8); });
    });
    block(site, FENCE_X, mid, 0.2, length / 2, 1.1);
    block(site, FENCE_X, side * from, 0.26, 0.26, 1.3);

    const [gx, gz, gh] = POSTS.gate;
    b.at({ x: gx, z: side * gz, ry: (side * Math.PI) / 2 }, () => {
      timberPost(site, gh, 0.26);
      bracket(site, 3.95, 0.6);
      site.spill(1.5, 3.0, 0.25, [0.6, 0], { intensity: 26, range: 10, alwaysOn: true });
    });
    post(site, gx, side * gz, 0.2, 2.3);
    gardenFir(site, 48.75, side * 5.35, 2.35, side < 0 ? LIGHT.party : LIGHT.classic);
    b.at({ x: 48.75, y: 2.4, z: side * 5.35, ry: -Math.PI / 2, s: 0.3 }, () => starOfLight(site, 0.62));
    post(site, 48.75, side * 5.35, 0.55, 1.2);
    gardenFir(site, 45.2, side * 9.9, 5.2, side < 0 ? LIGHT.white : LIGHT.party);
    post(site, 45.2, side * 9.9, 0.9, 1.5);
  }
  // Crates and a barrel beside the first huts.
  b.at({ x: 50.9, z: -4.9, ry: 0.3 }, () => {
    b.at({ x: -0.1, z: 0.1 }, () => crate(site, 0.66, 'snow'));
    b.at({ x: 0.66, z: 0.42, ry: 0.35 }, () => crate(site, 0.52, 'apples'));
    b.at({ x: -0.08, y: 0.62, z: 0.08, ry: 0.2 }, () => crate(site, 0.5, 'snow'));
  });
  block(site, 51.05, -4.75, 0.75, 0.55, 0.9, 0.3);
  b.at({ x: 50.9, z: 5.1 }, () => {
    barrel(site);
    gift(site, -0.65, 0.02, -0.55, 0.46, [PAINT.red, PAINT.gold]);
    gift(site, -0.1, 0.02, -0.85, 0.36, [PAINT.blue, PAINT.red]);
  });
  post(site, 50.9, 5.1, 0.45, 0.5);
  post(site, 50.5, 4.45, 0.5, 0.25);
  b.at({ x: 48.3, z: 3.0, ry: 1.2 }, () => woodpile(site, 0.9, 3));
  block(site, 48.3, 3.0, 0.5, 0.25, 0.5, 1.2);
}

function carousel(site: Site): void {
  const { b, data } = site, { x, z, base, ring } = CAROUSEL;
  b.at({ x, z }, () => carouselSteps(site, base));
  data.colliders.push({ shape: 'cylinder', position: [x, 2, z], radius: base + 0.08, halfHeight: 2 });
  // The light of a few hundred lamps, thrown by a handful of real ones.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.6;
    data.lamps.push({ position: [x + Math.sin(a) * 2.9, 2.7, z + Math.cos(a) * 2.9], color: '#ffcf94', intensity: 3.4, range: 8.5, district: 'market', alwaysOn: true });
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    site.shine(x + Math.sin(a) * 6.0, z + Math.cos(a) * 6.0, [SPARK.warm, SPARK.gold], 8);
  }
  // And that of the strings over the way.
  for (const [i, [px, pz]] of WAY.entries()) if (i > 1) for (const t of [0, 0.5]) {
    const [qx, qz] = WAY[Math.min(i + 1, WAY.length - 1)];
    site.shine(px + (qx - px) * t, pz + (qz - pz) * t, [SPARK.warm, SPARK.gold], px < 57 ? 3.6 : px < 61 ? 6 : 10);
  }
  // From here people watch it turn. The place to get on lies where the way arrives.
  for (const [i, deg] of [-122, -62, -18, 28, 64, 118, 152].entries()) {
    const a = (deg * Math.PI) / 180;
    data.spot(`market-carousel-${i + 1}`, x + Math.sin(a) * (ring + 0.7), z + Math.cos(a) * (ring + 0.7), a + Math.PI, 'market');
  }
  data.spot('market-carousel-entry', x - base - 0.75, z + 0.9, Math.PI / 2, 'market');
}

/** Something that can be walked around. */
function put(site: Site, name: string, x: number, z: number, ry: number, half: readonly [number, number], height: number, draw: () => void, colors: readonly string[] = [SPARK.gold, SPARK.white]): void {
  if (half[0] === half[1]) site.shine(x, z, colors, 5);
  else for (const k of [-0.7, 0.7]) site.shine(x + Math.cos(ry) * half[0] * k, z - Math.sin(ry) * half[0] * k, colors, 4.5);
  site.b.part(`light-${name}`, () => site.b.at({ x, y: groundHeight(x, z) - 0.02, z, ry }, draw));
  if (half[0] === half[1]) post(site, x, z, half[0], height / 2);
  else block(site, x, z, half[0], half[1], height, ry);
}

function lights(site: Site): void {
  const { b } = site;
  put(site, 'snowman', 56.4, -3.0, -Math.PI / 2 + 0.25, [0.55, 0.55], 2.3, () => b.at({ s: 1.08 }, () => snowmanOfLight(site, { hat: SPARK.white, scarf: SPARK.ruby })));
  put(site, 'cane', 61.6, -3.3, -Math.PI / 2 + 0.2, [0.16, 0.16], 2.5, () => caneOfLight(site, 2.5, 0.12, SPARK.ruby), [SPARK.ruby, SPARK.white]);
  put(site, 'cane-2', 66.0, 4.6, -Math.PI / 2 - 0.5, [0.16, 0.16], 2.2, () => caneOfLight(site, 2.2, 0.1, SPARK.green), [SPARK.green, SPARK.white]);
  put(site, 'sleigh', 60.7, 3.4, 0.34, [1.35, 0.5], 1.5, () => sleighOfLight(site), [SPARK.gold, SPARK.ruby]);
  put(site, 'gift', 58.4, 2.9, 0.3, [0.34, 0.34], 0.7, () => giftOfLight(site, 0.6, 0.54, 0.6, SPARK.blue, SPARK.gold), [SPARK.blue, SPARK.gold]);
  put(site, 'deer', 83.0, 5.4, 2.7, [0.95, 0.25], 1.7, () => reindeer(site, 'stand', { nose: true }));
  put(site, 'fawn', 84.6, 6.6, 2.2, [0.95, 0.25], 1.4, () => reindeer(site, 'graze', { body: SPARK.warm }));
}

/** Lamps, benches and all the small things that show that people have been here. */
function life(site: Site, fires: Vec3[]): void {
  const { b, data } = site;
  for (const [i, [x, z, open]] of ([[62.0, -5.5, 1], [62.0, 5.8, 0], [68.2, -8.4, 0], [67.4, 8.5, 1], [76.6, -9.2, 1], [75.0, 9.5, 0], [84.6, -1.6, 0], [84.4, 2.6, 1]] as const).entries()) {
    b.part(`lamp-${i}`, () => b.at({ x, z, ry: Math.atan2(CAROUSEL.x - x, CAROUSEL.z - z) }, () => streetLamp(site, { wreath: i % 2 === 0, intensity: 26, range: 11, alwaysOn: open === 1 })));
    post(site, x, z, 0.18, 1.5);
  }
  for (const [i, [x, z, ry]] of ([[50.4, -2.5, 0.5], [64.4, -3.9, -0.1], [55.4, 3.7, Math.PI + 0.1], [70.6, 8.6, 2.55], [79.5, -9.5, -0.66]] as const).entries()) {
    b.part(`bench-${i}`, () => b.at({ x, y: 0.03, z, ry }, () => bench(site)));
    block(site, x, z, 0.85, 0.3, 0.7, ry);
    data.spot(`market-bench-${i + 1}`, x + Math.sin(ry) * 0.85, z + Math.cos(ry) * 0.85, ry, 'market');
  }
  // A fire in an iron basket between two huts, with wood beside it.
  const fire = { x: 68.4, z: 11.4 };
  b.part('fire', () => b.at(fire, () => {
    b.use('metal', IRON);
    for (const y of [0.42, 0.66, 0.92]) tube(b, Array.from({ length: 16 }, (_, i): Vec3 => { const a = (i / 16) * 6.283, r = 0.28 + (y - 0.42) * 0.22; return [Math.sin(a) * r, y, Math.cos(a) * r]; }), 0.016, 5, true);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283; tube(b, [[Math.sin(a) * 0.2, 0.4, Math.cos(a) * 0.2], [Math.sin(a) * 0.28, 0.42, Math.cos(a) * 0.28], [Math.sin(a) * 0.41, 0.98, Math.cos(a) * 0.41]], 0.014, 4); }
    for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283; tube(b, [[Math.sin(a) * 0.34, 0, Math.cos(a) * 0.34], [Math.sin(a) * 0.18, 0.44, Math.cos(a) * 0.18]], 0.022, 5); }
    lathe(b, [[0.3, 0.4], [0, 0.4]], { segments: 14 });
    for (let i = 0; i < 6; i++) { b.use('bark', '#5a3a26'); b.at({ y: 0.5 + i * 0.05, ry: i * 1.05, rz: 0.2 - (i % 3) * 0.2 }, () => tube(b, [[-0.3, 0, (i % 2) * 0.1 - 0.05], [0.3, 0, (i % 2) * 0.1 - 0.05]], 0.05, 7)); }
    b.use('glow/#ffb65c');
    for (let i = 0; i < 9; i++) ball(b, Math.sin(i * 2.4) * 0.15, 0.47 + (i % 3) * 0.05, Math.cos(i * 2.4) * 0.15, 0.05, 6, 4);
    site.lamp(0, 1.2, 0, 22, 7.5, { alwaysOn: true, color: '#ff9a48' });
    site.shine(0, 0, [SPARK.orange, SPARK.warm], 7);
    b.at({ x: 1.0, z: 0.75, ry: -0.8 }, () => woodpile(site, 0.8, 3));
  }));
  fires.push([fire.x, 0.5, fire.z]);
  data.vents.push({ position: [fire.x, 1.5, fire.z], rise: 1.9, width: 0.6, strength: 0.4 });
  post(site, fire.x, fire.z, 0.45, 0.5);
  block(site, fire.x + 1.0, fire.z + 0.75, 0.45, 0.25, 0.5, -0.8);
  for (const [i, deg] of [205, 262, 145].entries()) { const a = (deg * Math.PI) / 180; data.spot(`market-fire-${i + 1}`, fire.x + Math.sin(a) * 1.15, fire.z + Math.cos(a) * 1.15, a + Math.PI, 'market'); }
  data.spot('audio.fire.market', fire.x, fire.z, 0, 'market');

  // Between the huts and along the houses.
  const heap = (name: string, x: number, z: number, ry: number, half: readonly [number, number], height: number, draw: () => void) => {
    b.part(name, () => b.at({ x, y: Math.max(0, groundHeight(x, z) - 0.05), z, ry }, draw));
    block(site, x, z, half[0], half[1], height, ry);
  };
  const sack = (x: number, z: number, s: number, color = '#8a6a44') => b.at({ x, z, s }, () => {
    b.use('cloth', color);
    lathe(b, [[0.2, 0], [0.3, 0.06], [0.33, 0.24], [0.27, 0.44], [0.22, 0.5], [0.27, 0.57], [0.2, 0.54], [0, 0.5]], { segments: 18, crease: 9, shape: (a, y) => 1 + 0.06 * Math.sin(a * 4 + y * 5) + (y > 0.5 ? 0.12 * Math.sin(a * 6) : 0) });
    b.use('paint', '#b0382f');
    for (let i = 0; i < 7; i++) ball(b, Math.sin(i * 2.4) * 0.13, 0.55, Math.cos(i * 2.4) * 0.13, 0.055, 8, 5);
  });
  heap('sacks', 56.4, -6.4, 0.2, [0.55, 0.4], 0.6, () => { sack(-0.25, 0, 1); sack(0.3, 0.16, 0.86, '#9a7a52'); });
  heap('crates-2', 62.2, -8.4, 0.3, [0.6, 0.45], 0.7, () => { crate(site, 0.6, 'fir'); b.at({ x: 0.66, z: 0.1, ry: 0.4 }, () => crate(site, 0.48, 'apples')); });
  heap('barrel-2', 56.2, 6.9, 0, [0.4, 0.4], 0.9, () => barrel(site));
  heap('crates-3', 62.0, 8.3, -0.3, [0.55, 0.45], 0.7, () => { crate(site, 0.58, 'apples'); b.at({ x: 0.04, y: 0.56, ry: 0.5 }, () => crate(site, 0.42, 'fir')); });
  heap('gifts', 75.6, -10.6, 0, [0.6, 0.5], 0.7, () => { gift(site, -0.2, 0, 0, 0.6); gift(site, 0.35, 0, 0.2, 0.42); gift(site, -0.16, 0.5, 0.02, 0.32); });
  heap('cart', 71.4, 11.9, 1.9, [0.65, 1.0], 1.0, () => handcart(site, () => { for (const [i, z] of [-0.35, 0.05, 0.4].entries()) gift(site, (i % 2) * 0.2 - 0.1, 0, z, 0.44); }));
  heap('sledge', 47.2, 9.4, 0.7, [0.34, 0.62], 0.3, () => sledge(site, PAINT.red, true));
  heap('sledge-2', 86.2, 15.8, 2.2, [0.34, 0.62], 0.3, () => sledge(site, PAINT.green));
  for (const [i, [x, z, h]] of ([[54.6, -9.8, 2.0], [54.4, 10.0, 2.0], [62.6, 12.2, 1.8], [71.4, -12.2, 1.7], [83.0, 14.8, 1.9]] as const).entries()) {
    b.part(`tub-${i}`, () => b.at({ x, z }, () => pottedFir(site, h, i % 2 ? 'gold' : 'amber', { mix: [LIGHT.party, LIGHT.white, LIGHT.classic, LIGHT.gold, LIGHT.ruby][i] })));
    post(site, x, z, 0.36, 0.8);
  }
  // Baubles as large as snowballs lie in the untouched snow.
  for (const [x, z, r, color, band] of [[53.3, 3.0, 0.27, PAINT.red, '#d9a441'], [63.6, 3.5, 0.3, '#d9a441', PAINT.red], [69.4, -5.7, 0.24, '#2f7a63', '#d9a441']] as const) {
    b.at({ x, y: groundHeight(x, z) - 0.02, z }, () => giantBauble(b, r, color, band, 0.4));
    post(site, x, z, r + 0.02, r);
  }
  for (const [x, z, s, mix] of [[84.0, -3.6, 0.6, LIGHT.ruby], [84.2, 4.6, 0.55, LIGHT.blue], [62.2, -11.6, 0.55, LIGHT.classic], [52.6, 11.6, 0.55, LIGHT.green]] as const) {
    gardenShrub(site, x, z, s, mix);
    post(site, x, z, s * 0.95, 0.4);
  }
  b.part('robin', () => b.at({ x: FENCE_X, y: 1.33, z: -1.95, ry: -1.9, s: 1.15 }, () => robin(b)));

  // Juniper's range: a rope to throw from, baskets of snowballs, and a wall of snow behind the targets.
  const { range, puzzle } = GAMES;
  b.part('range', () => {
    for (const z of [10.4, 16.0]) b.at({ x: 85.6, z }, () => { timberPost(site, 1.05, 0.13); });
    b.use('cloth', '#c9a978');
    tube(b, Array.from({ length: 13 }, (_, i): Vec3 => { const t = i / 12; return [85.6, 0.9 - 0.22 * 4 * t * (1 - t), 10.4 + 5.6 * t]; }), 0.022, 6);
    for (const z of [11.6, 14.8]) b.at({ x: 85.35, z }, () => {
      b.use('planks', WOOD.plank);
      lathe(b, [[0.24, 0], [0.3, 0.3], [0.27, 0.3], [0, 0.24]], { segments: 12, facets: true });
      b.use('snow', '#eef3fb');
      for (let i = 0; i < 9; i++) ball(b, Math.sin(i * 2.4) * 0.05 * Math.sqrt(i) * 1.5, 0.33 + (i < 3 ? 0.09 : 0), Math.cos(i * 2.4) * 0.05 * Math.sqrt(i) * 1.5, 0.085, 9, 6);
    });
    // A fort of snow blocks with battlements, as children build it.
    const long = 10.4, course = 0.34, wide = 0.74, start = -long / 2;
    b.at({ x: range.x1 + 0.1, z: (range.z0 + range.z1) / 2, ry: -Math.PI / 2 }, () => {
      for (let row = 0; row < 5; row++) {
        const shift = (row % 2) * wide * 0.5, n = Math.floor((long - shift) / wide);
        for (let i = 0; i < n; i++) {
          if (row === 4 && i % 3 === 2) continue;
          const wobble = Math.sin(i * 12.9 + row * 7.7);
          b.use('snow', '#eef3fb', 0.93 + 0.07 * Math.sin(i * 5.3 + row * 3.1));
          b.at({ x: start + shift + (i + 0.5) * wide, y: 0.1 + (row + 0.5) * course, z: wobble * 0.025, ry: wobble * 0.035, rz: Math.sin(i * 7.1 + row) * 0.02 }, () => box(b, 0, 0, 0, wide - 0.015, course - 0.012, 0.62 - row * 0.035, 0.05, 2));
        }
      }
      for (let i = 0; i < 8; i++) b.at({ x: start + 0.5 + i * 1.33, z: 0.42 + 0.1 * Math.sin(i * 3) }, () => snowMound(b, 0.85, 0.5, 0.22 + 0.08 * Math.sin(i * 1.7), i, 6, 18));
    });
    for (const z of [range.z0 + 1.2, range.z1 - 1.2]) site.shine(range.x1 - 0.9, z, [SPARK.gold, SPARK.warm], 3.4);
  });
  for (const z of [10.4, 16.0]) post(site, 85.6, z, 0.12, 0.55);
  block(site, 85.6, 13.2, 0.06, 2.8, 0.9);
  for (const z of [11.6, 14.8]) post(site, 85.35, z, 0.3, 0.2);
  block(site, range.x1, (range.z0 + range.z1) / 2, 0.7, 5.3, 1.6);
  // Bram's corner is marked by small lanterns in the snow.
  for (const [x, z] of [[puzzle.x0 + 0.4, puzzle.z1 + 0.4], [puzzle.x1 - 0.3, puzzle.z1 + 0.3], [puzzle.x1 - 0.2, puzzle.z0 + 0.4]] as const) {
    b.at({ x, z }, () => { timberPost(site, 0.75, 0.13); b.at({ y: 0.82, s: 0.72 }, () => lanternBody(site)); });
    site.lamp(x, 1.0, z, 0.001, 1, { alwaysOn: true });
    site.shine(x - 0.3, z, [SPARK.gold, SPARK.warm], 4.5);
    post(site, x, z, 0.14, 0.5);
  }
  // One street lamp burns from the start, so that whoever looks for Bram finds the way.
  b.part('lamp-bram', () => b.at({ x: 81.3, z: -14.7, ry: 0.7 }, () => streetLamp(site, { wreath: true, intensity: 30, range: 11, alwaysOn: true })));
  site.shine(81.9, -13.8, [SPARK.gold, SPARK.warm], 6.5);
  post(site, 81.3, -14.7, 0.16, 2);
  clods(site, WAY.slice(3).map(([x, z]) => [x, z + 1.6] as const), 0.3, 2);
  clods(site, WAY.slice(3).map(([x, z]) => [x, z - 1.6] as const), 0.3, 2);
}

/** Bulbs from post to post, up to a bow of light over the way and on to the top of the carousel. */
function strings(site: Site): void {
  const { b } = site;
  const top = (name: keyof typeof POSTS, side: number, low = 0.2): Vec3 => [POSTS[name][0], POSTS[name][2] - low, side * POSTS[name][1]];
  const party = { every: 0.42, size: 0.066 } as const;
  for (const side of [-1, 1]) {
    for (const name of ['mid', 'far'] as const) {
      const [x, z, h] = POSTS[name];
      b.part(`post-${name}-${side}`, () => b.at({ x, z: side * z, ry: (side * Math.PI) / 2 }, () => timberPost(site, h, 0.22)));
      post(site, x, side * z, 0.17, 2.5);
    }
    festoon(site, top('gate', side), top('mid', side, 0.7), 0.42, PARTY_MIX, party);
    festoon(site, top('mid', side, 0.7), top('far', side), 0.45, PARTY_MIX, party);
    festoon(site, top('mid', side, 0.15), [POSTS.mid[0], 5.85, 0], 0.4, MOODS[2], { every: 0.3, size: 0.05 });
    // Garlands of light below the bow.
    const swag = (from: Vec3, to: Vec3, sag: number) => sparkString(site, Array.from({ length: 13 }, (_, i): Vec3 => { const t = i / 12; return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * 4 * t * (1 - t), from[2] + (to[2] - from[2]) * t]; }), LIGHT.white, { every: 0.075, size: 0.03, awake: 0.8 });
    swag(top('mid', side, 0.75), [POSTS.mid[0], 5.7, side * 0.5], 0.62);
    festoon(site, top('far', side), [CAROUSEL.x, 8.3, CAROUSEL.z], 0.9, PARTY_MIX, party);
    festoon(site, [POSTS.mid[0], 5.75, side * 0.4], top('far', side), 0.75, MOODS[0], { every: 0.34, size: 0.055 });
    // To the gables of the huts and across to the houses.
    const huts = STALLS.filter((stall) => stall.z * side > 0).slice(0, 4);
    for (let i = 1; i < huts.length; i++) {
      const p = huts[i - 1], q = huts[i], at = ({ x, z, ry, w, d }: (typeof huts)[number]): Vec3 => [x + Math.sin(ry) * d * 0.5, cabinRidge(w) + 0.42, z + Math.cos(ry) * d * 0.5];
      festoon(site, at(p), at(q), 0.5, cabinMood(q.goods) as readonly BulbColor[], { every: 0.36, size: 0.052 });
    }
  }
  festoon(site, top('gate', -1), top('gate', 1), 0.62, PARTY_MIX, { every: 0.4, size: 0.07 });
  festoon(site, top('far', -1), top('far', 1), 0.8, PARTY_MIX, party);
  b.part('bow', () => b.at({ x: POSTS.mid[0] - 0.12, y: 5.95, ry: -Math.PI / 2 }, () => bowOfLight(site, 0.92)));
  site.lamp(POSTS.mid[0], 4.4, 0, 22, 12, { alwaysOn: true });
  site.lamp(POSTS.far[0] - 0.6, 5.0, 0, 54, 14, { alwaysOn: true });
  // East of the carousel, from lamp to lamp and back to its top.
  for (const [x, z] of [[84.6, -1.6], [84.4, 2.6], [76.6, -9.2], [75.0, 9.5]] as const) festoon(site, [x, 3.4, z], [CAROUSEL.x, 8.3, CAROUSEL.z], 0.7, PARTY_MIX, party);
}

/** Walls, firs and deep snow close the gaps. In the north-east a drift lies over the way to the lake. */
function borders(site: Site): void {
  const south = site.chunk('market-south'), east = site.chunk('market-east');
  const wall = (s: Site, x0: number, z0: number, x1: number, z1: number) => {
    const length = Math.hypot(x1 - x0, z1 - z0), x = (x0 + x1) / 2, z = (z0 + z1) / 2, ry = Math.atan2(-(z1 - z0), x1 - x0);
    s.b.part(`wall-${x0}-${z0}`, () => s.b.at({ x, z, ry }, () => stoneWall(s, length, 1.6)));
    block(s, x, z, length / 2 + 0.1, 0.3, 2.4, ry);
  };
  wall(site, 40.8, -7.6, 43.0, -12.2);
  wall(south, 40.0, 7.2, 44.2, 12.6);
  wall(site, 80.0, -15.6, 82.6, -17.6);
  wall(site, 87.8, -17.9, 93.6, -16.6);
  wall(east, 93.4, -16.7, 96.4, -13.0);
  wall(south, 82.2, 16.6, 85.0, 19.2);
  wall(south, 84.8, 19.2, 93.6, 19.6);
  wall(east, 93.4, 19.5, 96.4, 16.2);
  const firs: [Site, number, number, number][] = [
    [site, 42.6, -9.0, 4.6], [south, 41.6, 10.0, 4.8], [site, 80.4, -19.4, 5.6], [site, 82.2, -21.0, 7.0], [site, 88.8, -20.9, 6.6], [site, 91.6, -20.0, 5.2], [site, 95.8, -18.6, 6.8],
    [south, 84.0, 21.8, 6.4], [south, 88.4, 22.6, 7.4], [south, 91.8, 22.2, 5.8], [east, 97.2, 20.0, 6.6], [site, 85.2, -21.4, 7.6],
  ];
  for (const [s, x, z, h] of firs) {
    gardenFir(s, x, z, h, [LIGHT.white, LIGHT.classic, LIGHT.party, LIGHT.gold][Math.round(x) % 4]);
    post(s, x, z, 0.8, 1.5);
  }
  // The drift, small firs that bend under their load, and a sledge that did not get any further.
  const { b } = site;
  b.part('drift', () => {
    for (const [x, z, rx, rz, h] of [[85.2, -18.4, 3.0, 1.9, 1.35], [83.6, -17.8, 1.6, 1.2, 0.85], [86.9, -17.7, 1.7, 1.3, 1.0], [85.4, -20.4, 3.2, 1.8, 1.9]] as const) b.at({ x, z }, () => snowMound(b, rx, rz, h, x, 9, 28));
    b.at({ x: 84.3, y: 0.42, z: -16.5, ry: 0.5, rx: -0.3 }, () => sledge(site, PAINT.blue));
  });
  for (const [x, z, h] of [[83.4, -18.6, 2.6], [87.2, -18.8, 3.0], [85.6, -18.9, 2.2]] as const) gardenFir(site, x, z, h, LIGHT.gold);
  block(site, 85.2, -18.0, 3.0, 1.3, 2.4);
}

/** Simple houses and the dark wood behind the first row. */
function beyond(site: Site): void {
  for (const [x, z, ry, row] of [
    [52, -30, 0.1, 1], [63, -32, -0.1, 0], [74, -33, 0.15, 1], [84, -36, -0.1, 0], [96, -33, -0.6, 1], [108, -21, -1.2, 0], [113, -6, -1.6, 1], [113, 8, -1.5, 0], [108, 22, -1.9, 1],
    [96, 32, -2.6, 0], [84, 32, 3.0, 1], [73, 33, 3.2, 0], [62, 31.5, 3.1, 1], [51, 31, 3.3, 0],
  ] as const) townhouse(site, x, z, ry, row);
  const firs = firSet(site, true), dice = new Dice(seeded(771).next);
  for (let i = 0; i < 46; i++) {
    const a = -0.35 + (i / 45) * (Math.PI + 0.7), r = dice.range(40, 52);
    firs.add([64 + Math.sin(a) * r * 1.05, 0, -Math.cos(a) * r], dice.range(6, 11), i);
  }
}

function story(data: WorldData): void {
  const spot = (id: string, x: number, z: number, facing = 0) => data.spot(id, x, z, facing, 'market');
  spot('wave.market', 70, -2);
  // Bram stands beside his generator, Juniper at the rope.
  spot('npc.bram', 83.3, -12.4, -2.2);
  spot('npc.juniper', 84.2, 9.4, -2.0);
  spot('activity.lightPuzzle', 84.8, -10.6);
  spot('activity.snowballRange', 84.6, 13.2, Math.PI / 2);
  for (const [id, x, z] of [
    ['present.06', 53.3, -9.6], ['present.07', 82.6, 12.6], ['present.08', 92.6, -15.0], ['present.09', 53.2, 9.6],
    ['candy.13', 43.2, 1.4], ['candy.14', 52.0, -0.6], ['candy.15', 65.0, 1.4], ['candy.16', 75.4, 7.8], ['candy.17', 80.6, -6.3], ['candy.18', 69.0, 5.4], ['candy.19', 82.6, 7.6], ['candy.20', 67.0, -4.0],
  ] as const) spot(id, x, z);
}

function paths(data: WorldData): void {
  const on = ([x, z]: readonly [number, number]): Vec3 => [x, groundHeight(x, z), z];
  data.paths.set('market-way', [[11.5, 0], [16, 0], [22, 0.2], [28, 0], ...WAY].map((p) => on(p as readonly [number, number])));
  data.paths.set('market-ring', Array.from({ length: 41 }, (_, i) => { const a = -Math.PI / 2 + (i / 40) * Math.PI * 2; return on([CAROUSEL.x + Math.sin(a) * CAROUSEL.ring, CAROUSEL.z + Math.cos(a) * CAROUSEL.ring]); }));
  data.paths.set('market-to-bram', [[80.2, -4.6] as const, ...BRANCHES[0].slice(0, 4)].map(on));
  data.paths.set('market-to-range', [[80.4, 5.0] as const, ...BRANCHES[1].slice(0, 3)].map(on));
}
