import { clamp, fbm2, lerp, noise2, smoothstep, steps } from './kit/math';
import { ALLEY, BENCH_RING, BENCHES, CLEARED, COURT, inCourt, inRow, LANE_CLEARED, MARKET_CLEARED, streetX, WALKS, wallDistance } from './layout';
import { doorOf, gardenAt, gateOf, inLane, LANE, LANE_FIELD, LANE_HALF, LANE_HOMES, laneRise, laneWalk, YARD } from './lanePlan';
import { BRANCHES, CAROUSEL, FIELD, inField, levelled, marketWalk, SWEPT, WAY } from './marketPlan';
import { hillFloor, hillKind, onHill } from './hillPlan';
import { lakeFloor, lakeKind, lakeSnow, worn } from './lakePlan';
import { Traces } from './traces';

/**
 * The height of the ground. Under everything lie the setts, level at `SETT_TOP`. Packed snow of a few centimetres
 * covers them: carts have pressed ruts into it, feet have made it lumpy, and in ragged patches it is worn through.
 * Loose snow lies on top beside the ways. The city floor for walking is flat at zero, so all of this stays near it.
 */

export const SETT_TOP = -0.006;
/** Slush between bare setts. */
const SLUSH = -0.031;

/** Height of the drift that lies against the walls. */
function bank(x: number, z: number, d: number): number {
  if (d > 2) return 0;
  const reach = 0.95 + 0.9 * noise2(x * 0.4, z * 0.4, 61);
  // Level at the wall and rounded at the foot, so that mouldings do not cut a stair into its edge.
  return (0.13 + 0.42 * fbm2(x * 0.45, z * 0.45, 62)) * (0.5 + 0.5 * Math.cos(Math.PI * clamp(d / reach, 0, 1)));
}

/** 1 where nobody shovels, down to 0 in front of doors and shop windows. */
function uncleared(x: number, z: number, places: readonly { x: number; z: number; r: number; core: number }[] = CLEARED): number {
  let k = 1;
  for (let i = 0; i < places.length; i++) {
    const c = places[i], dx = x - c.x, dz = z - c.z, r2 = dx * dx + dz * dz;
    if (r2 < c.r * c.r * 2.25) k *= smoothstep(c.r * c.core, c.r * 1.5, Math.sqrt(r2)) * 0.94 + 0.06;
  }
  return k;
}

/** Distance from the edge of the swept walks on the plaza, negative on them. Shovels leave no straight edge. */
export function walkDistance(x: number, z: number): number {
  const r = Math.hypot(x, z);
  let d = Math.abs(r - 10.7) - 2.1;
  for (let i = 0; i < WALKS.length; i++) {
    const dx = WALKS[i][0], dz = WALKS[i][1];
    // Only the southern walk goes on through the fence to the foot of the tree.
    if (x * dx + z * dz > (i ? 10 : 5)) d = Math.min(d, Math.abs(x * dz - z * dx) - (i || r > 9 ? 1.75 : 1.3));
  }
  return d < 1.8 ? d + (fbm2(x * 0.75, z * 0.75, 91) - 0.46) * 0.7 : d;
}

const RUTS = [[-0.78, 1], [0.78, 1], [2.35, 0.6]] as const;

/**
 * Cart ruts by position: depth 0..1, the low shoulder that wheels press up beside them, and how much they wear the
 * snow away. Wear is even across a rut and ends quickly beside it, so setts show several abreast or not at all.
 */
const rutted = { depth: 0, berm: 0, wear: 0 };
function ruts(x: number, z: number): typeof rutted {
  rutted.depth = rutted.berm = rutted.wear = 0;
  const u = x - streetX(z);
  if (!inRow(z) || Math.abs(u) > 4.2) return rutted;
  const ends = smoothstep(30, 34, z) * smoothstep(96, 92, z);
  for (let i = 0; i < RUTS.length; i++) {
    const [c, strength] = RUTS[i];
    // Every wheel wanders a little on its own, and its rut opens and closes.
    const weave = Math.sin(z * 0.16) * 0.35 + (noise2(z * 0.12, 3, 63) - 0.5) * 0.8 + (noise2(z * 0.45, i * 9, 92) - 0.5) * 0.24;
    const half = 0.4 + 0.26 * noise2(z * 0.7, i * 7 + 2, 93);
    const d = Math.abs(u - c - weave);
    if (d > half * 1.9) continue;
    const force = strength * ends * (0.62 + 0.38 * noise2(z * 0.5, i * 5, 94));
    rutted.depth = Math.max(rutted.depth, smoothstep(half, half * 0.18, d) * force);
    rutted.wear = Math.max(rutted.wear, smoothstep(half * 1.45, half * 0.95, d) * force);
    rutted.berm = Math.max(rutted.berm, smoothstep(half * 0.72, half * 1.08, d) * smoothstep(half * 1.8, half * 1.1, d) * force);
  }
  return rutted;
}

/** How much a place invites wear: above about 0.6 the setts lie bare. Large ragged islands, joined along the ways. */
function patchiness(x: number, z: number, seed: number): number {
  return fbm2(x * 0.52, z * 0.36, seed) * 0.8 + fbm2(x * 2.3, z * 2.1, seed + 7) * 0.2;
}

/** How far the setts of the Row are worn free at a place, 0..1. */
function streetWear(x: number, z: number, clearing: number, track: typeof rutted): number {
  const side = Math.abs(x - streetX(z));
  const invite = track.wear * 0.14 + (1 - clearing) * 0.12 - smoothstep(2.6, 4, side) * 0.14 * clearing - track.berm * 0.03;
  return smoothstep(0.585, 0.645, patchiness(x, z, 81) + invite) * smoothstep(33, 36, z) * smoothstep(96.5, 94, z);
}

/**
 * Tells real worn patches from slivers one stone wide. The wear is sampled on a grid along the street and opened: only
 * places that hold a square of `2 * SPAN + 1` worn cells count. From there a patch grows back a few steps inside its
 * own ragged outline, so it keeps its shape but loses long thin tails.
 */
class WornPatches {
  private static readonly CELL = 0.12;
  private static readonly SPAN = 2;
  private static readonly GROW = 5;
  private static readonly HALF = 4.8;
  private readonly across = Math.round((WornPatches.HALF * 2) / WornPatches.CELL) + 1;
  private readonly along = Math.round((97 - 32.5) / WornPatches.CELL) + 1;
  private readonly mask: Float32Array;

  constructor() {
    const { across, along } = this, { CELL, SPAN, GROW, HALF } = WornPatches;
    const worn = new Float32Array(across * along);
    for (let j = 0; j < along; j++) {
      const z = 32.5 + j * CELL, middle = streetX(z);
      for (let i = 0; i < across; i++) {
        const x = middle - HALF + i * CELL;
        worn[j * across + i] = streetWear(x, z, wallDistance(x, z) < 3.5 ? uncleared(x, z) : 1, ruts(x, z)) > 0.5 ? 1 : 0;
      }
    }
    const spread = (from: Float32Array, reach: number, di: number, dj: number, pick: (a: number, b: number) => number) => {
      const next = new Float32Array(from.length);
      for (let j = 0; j < along; j++) {
        for (let i = 0; i < across; i++) {
          let value = from[j * across + i];
          for (let k = -reach; k <= reach; k++) value = pick(value, from[clamp(j + k * dj, 0, along - 1) * across + clamp(i + k * di, 0, across - 1)]);
          next[j * across + i] = value;
        }
      }
      return next;
    };
    const grow = (from: Float32Array) => spread(spread(from, 1, 1, 0, Math.max), 1, 0, 1, Math.max);
    // Rows and columns can take turns, because the probe is a square.
    let cells = spread(spread(worn, SPAN, 1, 0, Math.min), SPAN, 0, 1, Math.min);
    for (let step = 0; step < SPAN + GROW; step++) cells = grow(cells).map((value, k) => value * worn[k]);
    // A margin of one cell leaves the outline itself to the soft edge of the wear.
    this.mask = grow(cells);
  }

  at(x: number, z: number): number {
    const { across, along, mask } = this, { CELL, HALF } = WornPatches;
    const u = clamp((x - streetX(z) + HALF) / CELL, 0, across - 1.001), v = clamp((z - 32.5) / CELL, 0, along - 1.001);
    const i = Math.floor(u), j = Math.floor(v), k = j * across + i;
    return lerp(lerp(mask[k], mask[k + 1], u - i), lerp(mask[k + across], mask[k + across + 1], u - i), v - j);
  }
}

export interface Ground {
  packed: number;
  loose: number;
  /** 1 where the setts lie bare. */
  bare: number;
  /** Distance to the nearest house wall, negative inside. */
  wall: number;
}
export const ground = (): Ground => ({ packed: 0, loose: 0, bare: 0, wall: 0 });

/** All there is to know about one place. Writes into `out`, because building asks a few hundred thousand times. */
export function survey(x: number, z: number, out: Ground): Ground {
  const r = Math.hypot(x, z), wall = wallDistance(x, z);
  out.wall = wall;
  out.packed = 0.034;
  out.loose = -0.012;
  out.bare = 0;
  // Nobody sees the ground deep inside a house.
  if (wall < -0.5) return out;
  if (inField(x, z)) return market(x, z, wall, out);
  if (inLane(x, z)) return lane(x, z, wall, out);

  // ---- how the snow is worn
  let bare = 0, hollow = 0, berm = 0, walk = 0;
  if (r < 34) {
    walk = walkDistance(x, z);
    const way = smoothstep(-0.1, -1.1, walk);
    hollow = way * 0.4;
    bare = smoothstep(0.575, 0.635, patchiness(x, z, 65) + way * 0.13 - 0.05) * smoothstep(0, -0.4, walk);
  }
  const clearing = wall < 3.5 || (r > 10 && r < 23.5) ? uncleared(x, z) : 1;
  if (inRow(z)) {
    const track = ruts(x, z);
    hollow = Math.max(hollow, track.depth);
    berm = track.berm;
    const wear = streetWear(x, z, clearing, track);
    if (wear > 0) bare = Math.max(bare, wear * PATCHES.at(x, z));
  }
  const court = inCourt(x, z);
  if (court) {
    const lane = x < COURT.x0 + 1 ? Math.abs(z - ALLEY.z) - 0.5 : Math.min(Math.abs(Math.hypot(x - 20.6, z - 75.6) - 1.7) - 0.3, x < 19.4 ? Math.abs(z - ALLEY.z) - 0.35 : 9);
    const way = smoothstep(0.9, -0.3, lane);
    hollow = Math.max(hollow, way * 0.5);
    // Fine noise frays the patches, but must not wear out single stones of its own.
    const worn = Math.min(patchiness(x * 1.3, z * 1.5, 83), fbm2(x * 0.676, z * 0.54, 83) * 0.8 + 0.11);
    bare = Math.max(bare, smoothstep(0.585, 0.645, worn + way * 0.16) * smoothstep(0.1, 0.4, way));
  }

  // ---- packed snow
  const lumps = lumpy(x, z);
  const cover = 0.043 + lumps - hollow * 0.046 + berm * 0.016;
  const packed = lerp(Math.max(cover, 0.001), SLUSH + lumps * 0.12, bare);

  // ---- loose snow
  let loose = bank(x, z, wall) * clearing;
  if (inRow(z) && !court) {
    // The street rises softly towards the houses, where nobody drives.
    const shoulder = smoothstep(2.7, 4.1, Math.abs(x - streetX(z)) + (noise2(x * 0.7, z * 0.7, 95) - 0.5) * 1.1);
    loose = Math.max(loose, shoulder * (0.045 + 0.055 * fbm2(x * 0.6, z * 0.5, 96)) * (0.3 + 0.7 * clearing));
  }
  // On the plaza, too, somebody has shovelled the steps free.
  if (r < 34) loose = plaza(x, z, r, walk, loose) * (0.12 + 0.88 * clearing);
  if (court) {
    const edge = Math.min(x - ALLEY.x0, COURT.x1 - x, x > COURT.x0 ? Math.min(z - COURT.z0, COURT.z1 - z) : 9);
    const drift = (0.22 + 0.34 * fbm2(x * 0.5, z * 0.5, 84)) * (0.5 + 0.5 * Math.cos(Math.PI * clamp((edge - 0.2) / 1.5, 0, 1))) * smoothstep(6, 8, x);
    loose = Math.max(loose, 0.05 + 0.05 * fbm2(x * 0.7, z * 0.7, 68) - 0.08 * Math.max(hollow * 2, bare) + drift);
  }
  return layers(x, z, packed, loose, bare, out);
}

const lumpy = (x: number, z: number) => (fbm2(x * 1.15, z * 0.85, 64) - 0.48) * 0.04 + (noise2(x * 2.9, z * 2.4, 90) - 0.5) * 0.022 + (noise2(x * 5.3, z * 5.1, 88) - 0.5) * 0.011;

/** Lays loose snow on packed snow and presses the traces of today into both. */
function layers(x: number, z: number, packed: number, loose: number, bare: number, out: Ground): Ground {
  // Worn places lose this layer too, otherwise it would cover the setts again.
  loose -= 0.012 + bare * 0.06;

  // Both layers share one rounded surface, so a drift flows out of the packed snow without a crease. They only
  // separate by a hair, which lets their materials meet along a soft wandering line.
  const k = 0.05, mix = clamp(0.5 + (loose - packed) / (2 * k), 0, 1);
  const top = packed + (loose - packed) * mix + k * mix * (1 - mix) * 0.6;
  out.packed = top;
  out.loose = top + clamp((loose - packed) * 0.16, -0.03, 0.012);
  out.bare = bare;

  // ---- what passed here today; deep in deep snow, and nothing on bare stone
  const trace = TRACES.at(x, z);
  if (trace !== 0) {
    const press = trace * (0.018 + 0.034 * smoothstep(0, 0.09, top)) * smoothstep(-0.012, 0.02, top);
    out.packed -= press;
    out.loose -= press;
  }
  return out;
}

/** Merry Market: a cobbled way with much of its stone bare, swept places before the counters, and billowing snow that nobody has touched. */
function market(x: number, z: number, wall: number, out: Ground): Ground {
  const edge = marketWalk(x, z), d = edge < 1.8 ? edge + (fbm2(x * 0.75, z * 0.75, 191) - 0.46) * 0.75 : edge;
  const way = smoothstep(-0.05, -0.9, d), swept = 1 - uncleared(x, z, SWEPT), flat = levelled(x, z);
  const clearing = wall < 3.5 ? uncleared(x, z, MARKET_CLEARED) : 1;
  const wear = Math.max(way, swept * 0.75);
  // On the way the snow only holds in islands; before the stalls it is the other way round.
  const bare = smoothstep(0.52, 0.58, patchiness(x, z, 165) + way * 0.37 + swept * 0.1 - 0.04) * Math.max(smoothstep(0, -0.35, d), smoothstep(0.5, 0.8, swept));
  const lumps = lumpy(x, z), packed = lerp(Math.max(0.043 + lumps - wear * 0.02, 0.001), SLUSH + lumps * 0.12, bare);
  // Long soft waves, higher towards the houses and level where children play.
  const wave = 0.055 + 0.17 * fbm2(x * 0.24, z * 0.24, 166) + 0.035 * noise2(x * 0.9, z * 0.9, 197);
  const ridge = smoothstep(-0.15, 0.45, d) * smoothstep(1.5, 0.5, d) * (0.05 + 0.13 * noise2(x * 0.7, z * 0.7, 170));
  let loose = lerp(-0.05, wave, smoothstep(-0.4, 0.55, d)) + ridge;
  loose = Math.max(loose, bank(x, z, wall) * clearing);
  loose *= (0.12 + 0.88 * clearing) * (1 - 0.94 * swept) * (1 - 0.85 * flat);
  // It rises at the rim of the market, where the quiet snow outside begins.
  const rim = Math.min(FIELD.x1 - x, z - FIELD.z0, FIELD.z1 - z);
  if (rim < 3 && (z > -18 || Math.abs(x - 85) > 2.4)) loose = Math.max(loose, (0.16 + 0.3 * fbm2(x * 0.4, z * 0.4, 171)) * smoothstep(3, 0.5, rim));
  // From the sign on it is already the way to the lake, so its snow and its setts run through where the two sheets meet.
  const lake = x > 77 ? smoothstep(-17.2, -20.6, z) * smoothstep(77, 80, x) * smoothstep(92, 89, x) : 0;
  if (lake === 0) return layers(x, z, packed, loose, bare, out);
  const snow = lakeSnow(x, z), stones = lerp(bare, worn(x, z), lake);
  return layers(x, z, lerp(packed, snow - 0.03 * (1 - stones), lake), lerp(loose, snow + 0.012 - stones * 0.05, lake), stones, out);
}

/** Ways from the gates of the lane to the doors, as start, direction and length. */
const GARDEN_WAYS = LANE_HOMES.map((lot) => {
  const gate = gateOf(lot), [x, z] = doorOf(lot, 1.1), dx = x - gate.x, dz = z - gate.z, length = Math.hypot(dx, dz);
  return { x: gate.x, z: gate.z, dx: dx / length, dz: dz / length, length };
});

/** Distance from the edge of the nearest way to a door, negative on it. */
function gardenWay(x: number, z: number): number {
  let best = 9;
  for (let i = 0; i < GARDEN_WAYS.length; i++) {
    const w = GARDEN_WAYS[i], px = x - w.x, pz = z - w.z, t = clamp(px * w.dx + pz * w.dz, -1.2, w.length);
    best = Math.min(best, Math.hypot(px - w.dx * t, pz - w.dz * t) - 0.55);
  }
  return best;
}

/**
 * Lantern Lane: a trodden way with two ruts, worn through to the stones here and there, and deep quiet snow in the gardens.
 * All heights count from `laneRise`.
 */
function lane(x: number, z: number, wall: number, out: Ground): Ground {
  const edge = laneWalk(x, z), door = gardenWay(x, z);
  const d = Math.min(edge < 1.8 ? edge + (fbm2(x * 0.7, z * 0.7, 291) - 0.46) * 0.6 : edge, door + (noise2(x * 1.6, z * 1.6, 292) - 0.5) * 0.3);
  const way = smoothstep(0.05, -0.8, d), clearing = wall < 3.5 ? uncleared(x, z, LANE_CLEARED) : 1;
  // The runners of the sledges have cut two ruts into it, which wander a little.
  const side = edge + LANE_HALF, off = Math.abs(side - 0.68 - (noise2(x * 0.35, z * 0.35, 293) - 0.5) * 0.3);
  const rut = edge < 0.4 ? smoothstep(0.27, 0.07, off) : 0, berm = edge < 0.4 ? smoothstep(0.2, 0.32, off) * smoothstep(0.62, 0.36, off) : 0;
  // Stones show in a few large islands: where the lane begins, and before the gates.
  const invite = 0.13 * smoothstep(-51, -45, x) + 0.17 * smoothstep(0.35, -0.3, door) + 0.05 * rut;
  const bare = smoothstep(0.57, 0.63, patchiness(x, z, 265) + invite - 0.02) * smoothstep(0.05, -0.35, d);
  const lumps = lumpy(x, z), packed = lerp(Math.max(0.115 + lumps * (1 - way * 0.7) - way * 0.012 - rut * 0.1 + berm * 0.026, 0.001), SLUSH + lumps * 0.12, bare);
  // Long soft waves beside it, thrown up along the edge by shovels, and deeper in the gardens.
  const { share, depth } = gardenAt(x, z), garden = share * smoothstep(0.1, 1, depth);
  const wave = 0.1 + 0.09 * fbm2(x * 0.26, z * 0.26, 266) + 0.025 * noise2(x * 0.9, z * 0.9, 297) + garden * 0.07;
  const ridge = smoothstep(-0.2, 0.4, d) * smoothstep(1.4, 0.45, d) * (0.03 + 0.1 * noise2(x * 0.65, z * 0.65, 270)) * (1 - share * 0.7);
  let loose = lerp(-0.05, wave, smoothstep(-0.45, 0.6, d)) + ridge;
  loose = Math.max(loose, bank(x, z, wall) * clearing) * (0.12 + 0.88 * clearing);
  const rim = Math.min(x - LANE_FIELD.x0, z - LANE_FIELD.z0, LANE_FIELD.z1 - z);
  if (rim < 3) loose = Math.max(loose, (0.16 + 0.3 * fbm2(x * 0.4, z * 0.4, 271)) * smoothstep(3, 0.5, rim));
  return layers(x, z, packed, loose, bare, out);
}

/** Fields between the walks, their shovelled ridges, and the round bed of the Great Tree. */
function plaza(x: number, z: number, r: number, d: number, under: number): number {
  const field = 0.07 + 0.1 * fbm2(x * 0.3, z * 0.3, 66) + 0.03 * noise2(x * 1.1, z * 1.1, 97);
  // Shovelled ridge along the walks, worn through where people cross and beside the benches.
  let ridge = smoothstep(-0.15, 0.42, d) * smoothstep(1.35, 0.5, d) * (0.11 + 0.2 * noise2(x * 0.8, z * 0.8, 70)) * smoothstep(0.7, 1.7, Math.abs(r - 17)) * smoothstep(30.5, 28, r);
  if (r < 8.6) ridge *= 0.3;
  if (ridge > 0 && r > 11 && r < 16) {
    const a = (Math.atan2(x, z) * 180) / Math.PI;
    for (let i = 0; i < BENCHES.length; i++) {
      const off = Math.abs(((a - BENCHES[i] + 540) % 360) - 180) * (Math.PI / 180) * BENCH_RING;
      ridge *= smoothstep(0.9, 1.7, off);
    }
  }
  let h = Math.max(under, lerp(-0.05, field, smoothstep(-0.35, 0.35, d)) + ridge);
  if (r < 8.4 && d > 0) h = Math.max(h, (0.1 + 0.16 * smoothstep(6.4, 4.4, r)) * (0.7 + 0.6 * noise2(x * 0.8, z * 0.8, 67)) * smoothstep(0, 0.5, d));
  return h;
}

const TRACES = tracks();
const PATCHES = new WornPatches();

function tracks(): Traces {
  const traces = new Traces();
  type Way = readonly (readonly [number, number])[];
  const line = (z0: number, z1: number, off: (t: number) => number): Way =>
    steps(0, 1, 1 / Math.max(8, Math.abs(z1 - z0) / 0.8)).map((t) => {
      const z = z0 + (z1 - z0) * t;
      return [streetX(z) + off(t), z] as const;
    });
  // People went from door to window today, and somebody pulled a sled up to the square.
  for (const [z0, z1, from, to] of [
    [95, 83, 0.1, -2.9], [86, 70, 3.0, 3.0], [83, 74.6, -2.9, -3.0], [72, 60, -2.8, -3.2], [66, 52, 3.1, 2.8], [58, 44, -3.1, -2.9], [50, 34, 3.0, 1.2], [79, 73, 0.3, 3.4], [47, 33, -1.4, -0.4],
    [96, 76, 1.5, -0.2], [90, 78, -1.7, 1.6], [77, 62, -0.2, 1.7], [70, 57, 1.9, -1.9], [60, 46, 0.2, 0.1], [88, 82, -3.2, 2.9],
  ] as const) {
    traces.waddle(line(z0, z1, (t) => from + (to - from) * t + Math.sin(t * 7 + z0) * 0.24));
  }
  traces.sled(line(75, 58, (t) => -2.9 + t * 0.7 + Math.sin(t * 6) * 0.35));
  traces.sled(line(45, 32, (t) => 3.0 - t * 1.6 + Math.sin(t * 5) * 0.2));
  // The hidden courtyard has had few visitors.
  traces.waddle([[8.6, 75.0], [12.4, 75.2], [15.6, 75.5], [17.2, 74.6], [18.6, 73.5], [21, 72.4], [22.9, 70.9]]);
  traces.waddle([[22.7, 71], [22.8, 74], [22.4, 76.6], [21.4, 78.2], [18.8, 79.9]]);
  // Star Square: to the board, the hut, the benches and the houses.
  const polar = (deg: number, r: number) => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r] as const;
  const round = (from: number, to: number, r: number): Way => steps(from, to, 4).map((deg) => polar(deg, r + Math.sin(deg * 0.07) * 0.5));
  const ways: Way[] = [
    [[2.4, 26.6], [4.2, 25.2], [6.2, 23.4], [8, 21.6], [9.6, 20.6], [11.2, 20]], [[1.4, 24.6], [2.6, 23.9], [3.9, 23.2], [5.2, 22.8]],
    [[-1.6, 24], [-3.2, 22.4], [-5, 21.2], [-8, 20.4], [-11, 19.9], [-14, 19], [-17, 16.6]],
    [polar(40, 12.8), [12.2, 13.6], [15.6, 17.2], [21, 21]], [polar(285, 12.8), [-17, 6.4], [-24, 9.6], [-28.6, 10.6]],
    [polar(240, 13.6), [-17, -10.6], [-24, -14.8]], [polar(122, 13.6), [17, -9.6], [23.4, -11]],
    [[6.4, -9], [7.4, -16], [5, -24], [2, -28]], [[24, 3], [27, 8], [28.8, 10]],
    [[0.6, 30], [0.3, 25], [-0.5, 20], [0.2, 15], [-0.6, 11.6], [-0.2, 7.6]], round(-70, 10, 10.2), round(24, 110, 11.2),
    // Merry Market: from counter to counter, once round the carousel, and across the untouched snow to the lights.
    WAY.map(([x, z], i) => [x, z + 0.5 * Math.sin(i * 1.3)] as const), [[49, 0.4], [51.4, -1.6], [54, -3.6]], [[49.6, 1.4], [51.4, 3], [52.6, 4.2]], [[57, 0.2], [57.6, -2.8], [58.4, -4.8]], [[57.4, 1.6], [57.8, 4], [58.4, 5.2]],
    steps(-160, 170, 6).map((deg) => [CAROUSEL.x + Math.sin((deg * Math.PI) / 180) * 7.2, CAROUSEL.z + Math.cos((deg * Math.PI) / 180) * 7.2] as const), BRANCHES[0], BRANCHES[1],
    [[64.4, 0.8], [63.4, 3.6], [64, 7]], [[64.4, -1.6], [63.6, -4.6], [64.2, -7]],
    // Lantern Lane: up and down, and from the letter box to the post office.
    LANE.map(([x, z], i) => [x, z + 0.35 + 0.35 * Math.sin(i * 1.7)] as const), LANE.slice(3, 16).map(([x, z], i) => [x, z - 0.6 + 0.3 * Math.sin(i * 1.1)] as const),
    [[-47.4, -1.2], [-49.8, -2.6], [-52.0, -2.4], [-53.6, -3.4]],
  ];
  for (const way of ways) traces.waddle(way);
  traces.sled(steps(0, 1, 0.03).map((t) => [16.4 - 9 * t, 21.2 - 6.6 * t + Math.sin(t * 5) * 1.1]));
  traces.sled(steps(0, 1, 0.03).map((t) => [-16.9 - 5.6 * t, 17.6 - 9.4 * t + Math.sin(t * 6) * 0.7]));
  traces.sled(steps(0, 1, 0.03).map((t) => [24.4 - 3.4 * t + Math.sin(t * 5) * 0.8, 5.4 - 12 * t]));
  // The sledge with the lost parcel came up the lane from the post office and slid off into the yard.
  // Another one went all the way up, beside the ruts.
  traces.sled(LANE.slice(1).map(([x, z], i) => [x + (i > 11 ? 0.9 : 0), z + (i > 11 ? 0.3 : 1.15) + 0.2 * Math.sin(i * 1.4)] as const));
  traces.sled([[-50.6, -1.6], [-54, -2.2], [-58, -3.3], [-61.6, -4.3], [-64, -4.9], ...YARD]);
  return traces;
}

/** Outside the walkable city the ground is a soft snow field. */
const field = (x: number, z: number) => 0.05 + 0.25 * fbm2(x * 0.08, z * 0.08, 69);

const onStreets = (x: number, z: number) => Math.hypot(x, z) < 34 || inField(x, z) || inLane(x, z) || (inRow(z) && Math.abs(x - streetX(z)) < 9) || inCourt(x, z);

const here = ground();

const byLake = (x: number, z: number) => z <= FIELD.z0 && z > -140 && x < 92 &&
  (x > 60 || (z < -50 && x > -34));

export function groundHeight(x: number, z: number): number {
  if (byLake(x, z)) return lakeFloor(x, z);
  if (onHill(x, z)) return hillFloor(x, z);
  return cityHeight(x, z);
}

/** The same without the hill and the lake. The quiet snow around the city is drawn from it. */
export function cityHeight(x: number, z: number): number {
  // The hill of Lantern Lane runs out softly into the fields around it.
  const hill = x < -40.5 ? laneRise(x, z) : 0;
  if (!onStreets(x, z)) return field(x, z) + hill * smoothstep(-54, -42, z) * smoothstep(40, 26, z);
  survey(x, z, here);
  return Math.max(here.packed, here.loose, SETT_TOP) + hill;
}

export function groundKind(x: number, z: number): 'snow' | 'cobble' | 'ice' | 'wood' {
  if (byLake(x, z)) return lakeKind(x, z);
  if (onHill(x, z)) return hillKind(x, z);
  return onStreets(x, z) && survey(x, z, here).bare > 0.5 ? 'cobble' : 'snow';
}
