import type { Vec3 } from '../../contracts';
import { BEACONS, FLAME, HALF, HILL_FIELD, hillFloor, hillRise, hillSnow, LAKE_WAY, LOOKOUT, nearWay, OBSERVATORY, rim, ringRadius, SHELTERS, STAIRS, TERRACE, terraceSnow, TOP_GRID } from '../hillPlan';
import { lightPlace, wakesAt } from '../kit/address';
import { linearRgb } from '../kit/builder';
import { fbm2, lerp, noise2, seeded, smoothstep } from '../kit/math';
import { Assembly, type Baked } from '../kit/scene';
import { box, hang, lathe, surface, tube } from '../kit/shapes';
import { SNOW, snowDome, snowMound, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { LOTS } from '../layout';
import { IRON, LIGHT, SPARK, STONE, TIMBER } from '../palette';
import { firSet, lightsOnSnow } from '../parts/fir';
import { curvedWall, pier } from '../parts/garden';
import { anchorsOf, house, type HouseSpec } from '../parts/house';
import { sparkString } from '../parts/houseLights';
import { lanternBody, windowUnit } from '../parts/openings';
import { observatory, ROCK } from '../parts/observatory';
import { bench, streetLamp } from '../parts/props';
import { Site, WorldData } from '../site';
import { cityHeight, groundHeight, groundKind } from '../terrain';
import { clockTower } from './square';

/** Observatory Hill: the stairs from the lane, the path from the lake, the terrace with its four beacons, and the city as it looks from up there. */
export function buildHill(detail: number) {
  const data = new WorldData(), assembly = new Assembly();
  let stream = 1700;
  const site = (name: string) => new Site(assembly, data, 'hill', name, seeded(stream++), detail);
  ground(site);
  // From the lake and from above all of it is seen together, so it shares its draw calls.
  stairs(site('hill-works'));
  terrace(site('hill-works'));
  const top = site('hill-works'), wash = new Wash(top.b, 2.2);
  top.b.at({ x: OBSERVATORY.x, y: TERRACE.y, z: OBSERVATORY.z, ry: OBSERVATORY.door }, () => observatory(top, OBSERVATORY.slit - OBSERVATORY.door, wash));
  wash.apply();
  data.colliders.push({ shape: 'cylinder', position: [OBSERVATORY.x, TERRACE.y + 5, OBSERVATORY.z], radius: OBSERVATORY.radius + 0.34, halfHeight: 5 });
  const [px, pz] = fromDoor(0, OBSERVATORY.radius + 0.6);
  data.colliders.push({ shape: 'box', position: [px, TERRACE.y + 2, pz], halfSize: [1.5, 2, 1.0], rotationY: OBSERVATORY.door });
  beacons(site('hill-works'));
  furniture(site('hill-works'));
  forest(site('hill-works'));
  borders(data);
  walk(data);
  story(data);
  for (const b of assembly.drawn('-ground')) {
    const glow = new Wash(b, 4.2, true);
    for (const { at: [x, y, z], colors, strength } of data.shines) glow.add([x, y, z], [x, y + 0.5, z], colors, strength);
    glow.apply();
  }
  return {
    town: assembly.bake({ min: [-112, -0.5, -130], max: [-36, 26, -32] }, floorOf()),
    far: farTown(detail),
    colliders: data.colliders, lamps: data.lamps, spots: [...data.spots.values()], paths: [...data.paths], smoke: data.smoke,
  };
}

type Point = readonly [number, number];
type MakeSite = (name: string) => Site;

/** A point in front of the observatory: `across` from the middle of its door, `out` from its centre. */
const fromDoor = (across: number, out: number): Point => {
  const s = Math.sin(OBSERVATORY.door), c = Math.cos(OBSERVATORY.door);
  return [OBSERVATORY.x + across * c + out * s, OBSERVATORY.z - across * s + out * c];
};

/** The height of the bare ground, read from a grid, because shading asks for it a million times. */
function floorOf(): (x: number, z: number) => number {
  const cell = 0.4, x0 = -113, z0 = -131, nx = 196, nz = 250, grid = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = hillRise(x0 + i * cell, z0 + j * cell);
  return (x, z) => {
    const i = Math.round((x - x0) / cell), j = Math.round((z - z0) / cell);
    return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : grid[j * nx + i];
  };
}

// ---- ground

/** Within this distance of a way the snow is drawn finely. */
const FINE = 5;

function ground(site: MakeSite): void {
  const step = 0.25, tile = 10, r = (x: number, z: number) => Math.hypot(x - TERRACE.x, z - TERRACE.z);
  const patch = (part: Site, name: string, x0: number, z1: number, size: number, cell: number, height: (x: number, z: number) => number, skip: (x: number, z: number) => boolean) => {
    const n = Math.round(size / cell), at = (i: number, j: number): Point => [x0 + i * cell, z1 - j * cell];
    let any = false;
    for (let j = 0; j < n && !any; j += 2) for (let i = 0; i < n && !any; i += 2) any = !skip(...at(i, j));
    if (any) part.b.part(name, () => {
      part.b.use('snow', SNOW);
      surface(part.b, n + 1, n + 1, (i, j, out) => { [out[0], out[2]] = at(i, j); out[1] = height(out[0], out[2]); }, { uv: at, coarse: true, skip: (i, j) => skip(...at(i, j)) });
    });
  };
  // The ways and what lies beside them, finely.
  const fine = (x: number, z: number) => hillSnow(x, z, true) - 0.4 * smoothstep(FINE - 0.2, FINE + 0.5, nearWay(x, z).d);
  const wide = site('hill-slope-ground');
  for (let x0 = -112; x0 < -42; x0 += tile) for (let z1 = -33; z1 > -130; z1 -= tile) {
    patch(wide,`ways-${x0}-${z1}`, x0, z1, tile, step, fine, (x, z) => x > -41.9 || nearWay(x, z).d > FINE + 0.9 || r(x, z) < TERRACE.radius - 0.6);
  }
  // The slopes between them and the fields around, down to the horizon.
  const field = 25;
  for (let x0 = HILL_FIELD.x0; x0 < HILL_FIELD.x1; x0 += field) for (let z1 = HILL_FIELD.z1 + 0.8; z1 > HILL_FIELD.z0; z1 -= field) {
    patch(wide, `slope-${x0}-${z1}`, x0, z1, field, 1, (x, z) => {
      const edge = smoothstep(-34.2, -33, z) + smoothstep(-43, -42, x);
      return hillSnow(x, z, true) - 0.4 * smoothstep(FINE, FINE - 0.8, nearWay(x, z).d) - 0.35 * edge;
    }, (x, z) => x > -42.5 || (nearWay(x, z).d < FINE - 2.2 && z < -36) || r(x, z) < TERRACE.radius - 1.2);
  }
  // The terrace, whose snow ends at its wall.
  const flat = site('hill-top-ground'), { size, cell } = TOP_GRID;
  // Everywhere but in the opening where the stairs come up.
  const away = (x: number, z: number) => (Math.cos(Math.atan2(x - TERRACE.x, z - TERRACE.z) - (MOUTH.at * Math.PI) / 180) > Math.cos(((MOUTH.half + 1) * Math.PI) / 180) ? 0 : 1);
  for (let u = 0; u < 4; u++) for (let v = 0; v < 4; v++) {
    const x0 = TOP_GRID.x + u * size, z1 = TOP_GRID.z - v * size;
    patch(flat, `top-${u}-${v}`, x0, z1, size, cell, (x, z) => TERRACE.y + terraceSnow(x, z) - 0.6 * smoothstep(13.7, 14.0, r(x, z)) * away(x, z), (x, z) => r(x, z) > (away(x, z) ? 13.8 : 14.3) || Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < OBSERVATORY.radius - 0.5);
  }
  flags(site('hill-top-ground'));
}

const FLAG = ['#667490', '#5b6883', '#728094', '#626f8c', '#7a8094'] as const;

/** Old paving: rings round the terrace and rows across the ways. The snow has kept most of it. */
function flags(site: Site): void {
  const { b, dice } = site;
  const lay = (x: number, y: number, z: number, ry: number, w: number, d: number, tilt = 0) => {
    b.use(ROCK, dice.pick(FLAG), dice.range(1.05, 1.45));
    b.at({ x, y: y + dice.spread(0.007), z, ry, rx: tilt }, () => box(b, 0, -0.06, 0, w - 0.035, 0.12, d - 0.035, 0.022));
  };
  for (let r = 0.9, d = 0.6; r < 13.5; r += d) {
    d = dice.range(0.46, 0.66);
    for (let s = 0, end = Math.PI * 2 * r; s < end - 0.2;) {
      const w = Math.min(dice.range(0.42, 0.95), end - s), a = (s + w / 2) / r, x = TERRACE.x + Math.sin(a) * (r + d / 2), z = TERRACE.z + Math.cos(a) * (r + d / 2);
      s += w;
      if (terraceSnow(x, z) > 0.045 || Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < OBSERVATORY.radius + 0.3) continue;
      b.part(`flags-${Math.floor(x / 7)}-${Math.floor(z / 7)}`, () => lay(x, TERRACE.y, z, a, w, d));
    }
  }
  for (let i = 1; i < STAIRS.length; i++) {
    const [px, pz, py, flight] = STAIRS[i - 1], [qx, qz, qy] = STAIRS[i], l = Math.hypot(qx - px, qz - pz), ry = Math.atan2(qx - px, qz - pz), slope = Math.atan2(qy - py, l);
    if (flight || i === 1) continue;
    b.part(`flags-way-${i}`, () => {
      for (let s = 0.2; s < l - 0.2;) {
        const d = dice.range(0.42, 0.62), t = (s + d / 2) / l;
        for (let u = -1.45; u < 1.35;) {
          const w = Math.min(dice.range(0.42, 0.9), 1.5 - u), x = px + (qx - px) * t + Math.cos(ry) * (u + w / 2), z = pz + (qz - pz) * t - Math.sin(ry) * (u + w / 2), y = py + (qy - py) * t;
          u += w;
          if (Math.hypot(x - TERRACE.x, z - TERRACE.z) > TERRACE.radius && hillSnow(x, z) - y < 0.05) lay(x, y + 0.02, z, ry, w, d, -slope);
        }
        s += d;
      }
    });
  }
}

// ---- stairs

/** A line beside a way, `off` to the right of it, with its height. */
function beside(line: readonly (readonly [number, number, number, ...unknown[]])[], off: number, every: number): { x: number; z: number; y: number; ry: number }[] {
  const out: { x: number; z: number; y: number; ry: number }[] = [];
  const heading = (i: number) => { const p = line[Math.max(0, i)], q = line[Math.min(line.length - 1, i + 1)]; return Math.atan2(q[0] - p[0], q[1] - p[1]); };
  let next = 0;
  for (let i = 1; i < line.length; i++) {
    const [px, pz, py] = line[i - 1], [qx, qz, qy] = line[i], l = Math.hypot(qx - px, qz - pz), here = heading(i - 1);
    const near = (a: number) => Math.atan2(Math.sin(a - here), Math.cos(a - here));
    const before = i > 1 ? near(heading(i - 2)) / 2 : 0, after = i < line.length - 1 ? near(heading(i)) / 2 : 0;
    for (; next < l; next += every) {
      const t = next / l, turn = here + before * Math.max(0, 1 - next / 1.6) + after * Math.max(0, 1 - (l - next) / 1.6);
      out.push({ x: px + (qx - px) * t - Math.cos(turn) * off, z: pz + (qz - pz) * t + Math.sin(turn) * off, y: py + (qy - py) * t, ry: turn });
    }
    next -= l;
  }
  return out;
}

const lantern = (site: Site, s: number, power: number, always: boolean) => {
  lanternBody(site, s);
  site.lamp(0, 0.25 * s, 0, power, 9, { alwaysOn: always });
};

function stairs(site: Site): void {
  const { b, dice, data } = site;
  for (let i = 1; i < STAIRS.length; i++) {
    const [px, pz, py, flight] = STAIRS[i - 1], [qx, qz, qy] = STAIRS[i];
    if (!flight) continue;
    const l = Math.hypot(qx - px, qz - pz), n = Math.round((qy - py) / 0.165), ry = Math.atan2(qx - px, qz - pz), d = l / n;
    const last = i === STAIRS.length - 2;
    b.part(`flight-${i}`, () => {
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        b.at({ x: px + (qx - px) * t, y: py + (qy - py) * t + 0.02, z: pz + (qz - pz) * t, ry }, () => {
          // Two to four worn stones make a step, none quite in line with the next.
          for (let u = -HALF - 0.06; u < HALF;) {
            let w = dice.range(0.7, 1.45);
            if (HALF + 0.06 - u - w < 0.55) w = HALF + 0.06 - u;
            b.use(ROCK, dice.pick(FLAG), dice.range(0.84, 1.14));
            box(b, u + w / 2, -0.12 + dice.spread(0.008), dice.spread(0.02) - 0.03, w - 0.018, 0.24, d + 0.12, 0.035, 2);
            u += w;
          }
          // Snow has stayed at both ends, and in a thin line below each riser.
          for (const side of [-1, 1]) if (dice.chance(0.8)) b.at({ x: side * (HALF - dice.range(0.05, 0.24)), y: -0.01, z: 0.02 }, () => snowPad(b, dice.range(0.34, 0.8), d + 0.04, dice.range(0.06, 0.14), { step: 0.16, seed: k * 3 + side, over: 0.03, rough: 0.7 }));
          if (dice.chance(0.5)) b.at({ x: dice.spread(0.7), y: -0.008, z: d * 0.34 }, () => snowPad(b, dice.range(0.7, 1.5), 0.13, 0.045, { step: 0.2, seed: k, over: 0.015 }));
        });
      }
    });
    // A wall on either side, and piers with a lantern at its ends.
    for (const side of [-1, 1]) {
      const off = side * (HALF + 0.32), s = Math.sin(ry), c = Math.cos(ry), at = (along: number): Point => [px + s * along - c * off, pz + c * along + s * off];
      const from = at(last && side < 0 ? 0.2 : -0.35), to = at(l + (last ? -0.4 : 0.3));
      const height = (x: number, z: number) => { const t = Math.min(1.06, Math.max(-0.06, ((x - px) * s + (z - pz) * c) / l)); return py + (qy - py) * t; };
      b.part(`stair-wall-${i}-${side}`, () => curvedWall(site, [from, at(l / 2), to], (x, z) => height(x, z) + 0.66, (x, z) => Math.min(hillSnow(x, z), height(x, z)) - 0.1));
      for (const [k, [x, z]] of [from, to].entries()) {
        const lit = (k + (side > 0 ? 1 : 0)) % 2 === 0, y = height(x, z);
        b.part(`stair-pier-${i}-${side}-${k}`, () => b.at({ x, y: y - 0.54, z, ry }, () => {
          pier(site, 1.58, 0.56);
          if (lit) b.at({ y: 1.84 }, () => lantern(site, 1.25, 11, i === 3 || last));
        }));
        if (lit) data.shines.push({ at: [x + c * side * 0.8, y + 0.6, z - s * side * 0.8], colors: [SPARK.warm, SPARK.gold], strength: 3.2 });
      }
    }
  }
  // Lamps along the ramps between the flights, and along the path from the lake.
  const along = beside(STAIRS, HALF + 0.75, 1), round = beside(LAKE_WAY, HALF + 0.7, 1), left = beside(LAKE_WAY, -HALF - 0.7, 1);
  for (const [i, { x, z, y, ry }] of [along[13], along[27], along[43], along[52], round[9], left[23], round[37], left[51], round[65], left[79]].entries()) {
    b.part(`lamp-${i}`, () => b.at({ x, y: Math.min(y, hillSnow(x, z)) - 0.02, z, ry }, () => streetLamp(site, { wreath: i % 2 === 0, intensity: 22, range: 11, alwaysOn: i % 3 === 0 })));
    data.colliders.push({ shape: 'cylinder', position: [x, y + 1.5, z], radius: 0.2, halfHeight: 1.6 });
    data.shines.push({ at: [x, y + 0.5, z], colors: [SPARK.warm, SPARK.white], strength: 3.4 });
  }
  // The brazier where Pip takes the flame: an iron basket on three legs beside the first step.
  const [fx, fz] = FLAME, y = hillFloor(fx, fz);
  b.part('flame-lantern', () => b.at({ x: fx, y: y - 0.2, z: fz }, () => {
    b.use('metal', IRON);
    for (let k = 0; k < 3; k++) b.at({ ry: (k / 3) * Math.PI * 2 }, () => tube(b, [[0, 0, 0.36], [0, 0.4, 0.2], [0, 0.72, 0.3]], 0.028, 6));
    lathe(b, [[0.1, 0.6], [0.3, 0.66], [0.38, 0.86], [0.42, 0.88], [0.42, 0.92], [0.36, 0.92], [0.28, 0.74], [0, 0.7]], { segments: 22, crease: 0.6 });
    for (let k = 0; k < 10; k++) b.at({ ry: (k / 10) * Math.PI * 2 }, () => tube(b, [[0, 0.88, 0.4], [0, 1.02, 0.43]], 0.014, 5));
    tube(b, Array.from({ length: 24 }, (_, k): Vec3 => [Math.sin((k / 24) * Math.PI * 2) * 0.43, 1.02, Math.cos((k / 24) * Math.PI * 2) * 0.43]), 0.018, 5, true);
    coals(site, 0.33, 0.82, true);
    snowMound(b, 0.7, 0.62, 0.14, 4, 6, 20);
    site.lamp(0, 1.25, 0, 14, 8, { alwaysOn: true });
  }));
  data.colliders.push({ shape: 'cylinder', position: [fx, y + 0.5, fz], radius: 0.4, halfHeight: 0.6 });
  data.shines.push({ at: [fx, y + 0.8, fz], colors: [SPARK.orange, SPARK.gold], strength: 6 });
}

/** Those that are not `lit` from the start may only glow in places that wake up later. */
const coals = (site: Site, r: number, y: number, lit = false) => {
  const { b, dice } = site;
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4, d = r * Math.sqrt((i + 0.4) / 16), [x, , z] = b.toWorld(Math.sin(a) * d, y, Math.cos(a) * d);
    b.use(i % 3 || !(lit || wakesAt(x, z) > 0) ? 'coal' : 'glow/#ff8a3c', '#4a3432');
    b.at({ x: Math.sin(a) * d, y: y + dice.range(0, 0.05), z: Math.cos(a) * d, ry: a, rx: dice.spread(0.6) }, () => box(b, 0, 0, 0, r * 0.42, r * 0.3, r * 0.36, 0.02));
  }
};

// ---- terrace

/** Heading of the opening where the stairs arrive, and half of its width in degrees. */
const MOUTH = { at: (Math.atan2(STAIRS[12][0] - TERRACE.x, STAIRS[12][1] - TERRACE.z) * 180) / Math.PI + 360, half: 8.8 } as const;
function terrace(site: Site): void {
  const { b, dice, data } = site, R = TERRACE.radius + 0.16, top = TERRACE.y + 0.26;
  const at = (deg: number, r: number) => { const [x, z] = rim(deg, r); return { x, z, ry: (deg * Math.PI) / 180 }; };
  // The retaining wall leans in a little, course by course, down to the slope outside.
  const course = 0.36;
  for (let row = 0; row < 11; row++) {
    const y = top - 0.16 - course * (row + 0.5), r = R + row * 0.035;
    for (let deg = MOUTH.at + MOUTH.half - 1 + (row % 2) * 1.4; deg < MOUTH.at + 360 - MOUTH.half + 1;) {
      const w = dice.range(0.5, 1.15), wide = (w / r) * (180 / Math.PI), mid = deg + wide / 2, [gx, gz] = rim(mid, R + 0.55);
      deg += wide;
      if (y + course < hillSnow(gx, gz, true) - 0.15) continue;
      b.part(`rampart-${Math.floor(((mid + 360) % 360) / 24)}`, () => b.at({ ...at(mid, r - 0.2), y }, () => {
        b.use(ROCK, dice.chance(0.3) ? '#93857a' : dice.chance(0.5) ? '#7d7880' : '#8a8389', dice.range(0.76, 1.14));
        box(b, 0, 0, dice.spread(0.02), w - 0.014, course - 0.014, 0.42, 0.026, 2);
      }));
    }
  }
  b.part('rampart-core', () => b.at({ x: TERRACE.x, z: TERRACE.z }, () => { b.use(ROCK, '#7d787c', 0.75); lathe(b, [[R + 0.3, TERRACE.y - 4.6], [R - 0.04, top - 0.1]], { segments: 60, from: ((MOUTH.at + MOUTH.half) * Math.PI) / 180, to: ((MOUTH.at + 360 - MOUTH.half) * Math.PI) / 180 }); }));
  // Coping with its roll of snow.
  const from = MOUTH.at + MOUTH.half, to = MOUTH.at + 360 - MOUTH.half, n = 58;
  for (let i = 0; i < n; i++) {
    const deg = from + ((to - from) * (i + 0.5)) / n;
    b.part(`coping-${Math.floor(i / 6)}`, () => b.at({ ...at(deg, R - 0.2), y: top - 0.08 }, () => {
      b.use(ROCK, STONE.light, dice.range(0.84, 1.06));
      box(b, 0, 0, 0, (((to - from) / n) * Math.PI * R) / 180 - 0.02, 0.17, 0.62, 0.035, 2);
    }));
  }
  const roll = [[-0.36, -0.06], [-0.4, 0.05], [-0.28, 0.17], [0, 0.23], [0.27, 0.17], [0.38, 0.03], [0.33, -0.08]] as const, m = 260;
  for (let part = 0; part < 10; part++) b.part(`roll-${part}`, () => {
    b.use('snow', SNOW);
    surface(b, roll.length, m / 10 + 1, (i, j, out) => {
      const deg = from + ((to - from) * (part * (m / 10) + (m / 10 - j))) / m, [u, v] = roll[i], swell = 0.55 + 1.1 * fbm2(deg * 0.16, 3.3, 461), [x, z] = rim(deg, R - 0.2 + u * (0.88 + 0.24 * swell));
      out[0] = x;
      out[1] = top + v * swell;
      out[2] = z;
    }, { coarse: true });
  });
  // Low piers with a rope between them. The rope is heavy with frost.
  const posts = 26, span = (to - from) / posts;
  let last: Vec3 | null = null;
  for (let i = 0; i <= posts; i++) {
    const deg = from + span * i, { x, z, ry } = at(deg, R - 0.2), big = i === 0 || i === posts;
    b.part(`post-${i}`, () => b.at({ x, y: top - 0.1, z, ry }, () => {
      pier(site, big ? 1.05 : 0.62, big ? 0.6 : 0.46);
      if (big) b.at({ y: 1.3 }, () => lantern(site, 1.25, 14, true));
      // Lanterns along the look over the city. They wake with the hill.
      else if (i % 4 === 1) b.at({ y: 0.86 }, () => lantern(site, 1.15, 12, false));
    }));
    if (big) data.shines.push({ at: [rim(deg, R - 0.9)[0], TERRACE.y + 0.6, rim(deg, R - 0.9)[1]], colors: [SPARK.warm, SPARK.gold], strength: 3.4 });
    const hook: Vec3 = [x, top + (big ? 0.55 : 0.36), z];
    if (last) {
      const rope = hang(last, hook, 0.26, 10);
      b.part(`rope-${Math.floor(i / 5)}`, () => {
        b.use('cloth', '#a58a63');
        tube(b, rope, 0.036, 6);
        b.use('snow', SNOW);
        tube(b, rope.map(([u, v, w]): Vec3 => [u, v + 0.026, w]), (t) => 0.026 + 0.016 * noise2(t * 9 + i, 2, 462), 5);
      });
    }
    last = hook;
  }
  // Solid all round, but for the way in.
  for (let deg = from; deg < to; deg += 6) {
    const mid = Math.min(deg + 3, to - 1.5), { x, z, ry } = at(mid, R - 0.2);
    data.colliders.push({ shape: 'box', position: [x, TERRACE.y + 0.9, z], halfSize: [0.78, 1.1, 0.3], rotationY: ry });
  }
}

function beacons(site: Site): void {
  const { b, data, dice } = site;
  for (const [i, [x, z]] of BEACONS.entries()) {
    const ry = Math.atan2(x - TERRACE.x, z - TERRACE.z);
    b.part(`beacon-${i}`, () => b.at({ x, y: TERRACE.y - 0.04, z, ry }, () => {
      b.use(ROCK, '#8a8389');
      box(b, 0, 0.17, 0, 1.75, 0.36, 1.75, 0.05, 3);
      b.use(ROCK, '#93897f');
      box(b, 0, 0.43, 0, 1.5, 0.2, 1.5, 0.05, 3);
      // The shaft narrows towards the top. Its corners are dressed, and each face carries a carved lattice.
      const low = 0.62, high = 0.45, y0 = 0.52, y1 = 2.32, half = (y: number) => low + ((high - low) * (y - y0)) / (y1 - y0);
      for (let k = 0; k < 4; k++) b.at({ ry: (k * Math.PI) / 2 }, () => {
        const face = (u: number, y: number, out: number): Vec3 => [u * half(y), y, half(y) + out];
        const slab = (p: Vec3, q: Vec3, r: Vec3, s: Vec3, shade: number) => { b.use(ROCK, '#7d7780', shade); const l = (low - high) / (y1 - y0), ids = [p, q, r, s].map(([px, py, pz]) => b.v(px, py, pz, 0, l, 1, px, py)); b.quad(ids[0], ids[1], ids[2], ids[3]); };
        slab(face(-1, y0, 0), face(1, y0, 0), face(1, y1, 0), face(-1, y1, 0), 0.72);
        const rail = (u0: number, v0: number, u1: number, v1: number, w: number, shade: number) => {
          b.use(ROCK, '#9a9197', shade);
          const p = face(u0, v0, 0.025), q = face(u1, v1, 0.025), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = (-(q[1] - p[1]) / l) * (w / 2), ny = ((q[0] - p[0]) / l) * (w / 2), t: Vec3 = [0, 0.09, 1];
          const f = [[p, 1], [p, -1], [q, -1], [q, 1]].map(([v, sign]) => { const [vx, vy, vz] = v as Vec3, k2 = sign as number; return [b.v(vx + nx * k2 * 1.5, vy + ny * k2 * 1.5, vz - 0.03, nx * k2, ny * k2, 0.03, 0, 0, 0.8), b.v(vx + nx * k2, vy + ny * k2, vz + 0.02, ...t, vx, vy)] as const; });
          b.quad(f[1][1], f[2][1], f[3][1], f[0][1]);
          b.quad(f[0][1], f[3][1], f[3][0], f[0][0]);
          b.quad(f[1][0], f[2][0], f[2][1], f[1][1]);
        };
        for (const u of [-0.87, 0.87]) rail(u, y0, u, y1, 0.13, dice.range(0.94, 1.1));
        for (const v of [y0 + 0.08, y1 - 0.08]) rail(-0.9, v, 0.9, v, 0.14, dice.range(0.94, 1.1));
        for (let c = 0; c < 2; c++) {
          const a = y0 + 0.2 + c * 0.7, e = a + 0.7;
          rail(-0.72, a, 0.72, e, 0.085, 1);
          rail(0.72, a, -0.72, e, 0.085, 1);
        }
      });
      b.use(ROCK, '#93897f');
      box(b, 0, 2.38, 0, 1.12, 0.16, 1.12, 0.04, 2);
      b.use(ROCK, STONE.light);
      box(b, 0, 2.5, 0, 1.3, 0.12, 1.3, 0.035, 2);
      for (const [sx, sz] of [[-1, 0.4], [1, -0.3]] as const) b.at({ x: sx * 0.46, y: 2.55, z: sz * 0.5 }, () => snowPad(b, 0.42, 0.86, 0.13, { step: 0.14, seed: i + sx, over: 0.05 }));
      for (const [sx, sz, w] of [[-0.55, 0.62, 0.7], [0.66, -0.2, 0.36], [0.2, 0.7, 0.4]] as const) b.at({ x: sx, y: 0.34, z: sz }, () => snowPad(b, w, 0.34, 0.15, { step: 0.14, seed: i * 2 + sx, over: 0.04 }));
      // The great iron bowl on four claws, wide enough for the brass dish that the game sets into it.
      b.use('metal', '#4a3f3c');
      for (let k = 0; k < 4; k++) b.at({ ry: (k * Math.PI) / 2 + Math.PI / 4 }, () => tube(b, [[0, 2.54, 0.4], [0, 2.68, 0.5], [0, 2.9, 0.66], [0, 3.06, 0.8]], 0.045, 6));
      lathe(b, [[0.12, 2.55], [0.34, 2.57], [0.52, 2.68], [0.66, 2.86], [0.72, 3.0], [0.78, 3.02], [0.78, 3.07], [0.7, 3.08], [0.6, 2.9], [0.42, 2.76], [0, 2.7]], { segments: 30, crease: 0.6 });
      coals(site, 0.5, 2.86);
    }));
    // Its light sits where it is dark until somebody lights the fire.
    const [lx, lz] = lightPlace([x, z], [x, z], 0.03);
    site.lamp(lx, TERRACE.y + 3.66, lz, 26, 14);
    data.colliders.push({ shape: 'box', position: [x, TERRACE.y + 1.6, z], halfSize: [0.8, 1.6, 0.8], rotationY: ry });
  }
}

function furniture(site: Site): void {
  const { b, data } = site;
  for (const [i, [x, z, ry]] of ([[...rim(56, 11.4), (56 * Math.PI) / 180], [...rim(302, 11.6), (122 * Math.PI) / 180], [OBSERVATORY.x + 6.2, OBSERVATORY.z + 1.7, 1.1]] as const).entries()) {
    b.part(`bench-${i}`, () => b.at({ x, y: TERRACE.y + 0.02, z, ry }, () => bench(site)));
    data.colliders.push({ shape: 'box', position: [x, TERRACE.y + 0.4, z], halfSize: [0.85, 0.4, 0.3], rotationY: ry });
    const [sx, sz] = [x + Math.sin(ry) * 0.85, z + Math.cos(ry) * 0.85];
    data.spot(`hill-bench-${i + 1}`, sx, sz, ry, 'hill', hillFloor(sx, sz));
  }
  // Rocks on the edge of the slope, and beside the walk where they keep off the wind.
  const { dice } = site;
  const rock = (x: number, z: number, size: number, seed: number, solid = false) => b.part(`rock-${seed}`, () => {
    const y = groundHeight(x, z) - size * 0.3;
    // Broken slabs that lean against each other, the tallest in the middle. Snow has filled what lies flat.
    for (const [u, v, grow] of [[0, 0, 1], [0.95, 0.3, 0.66], [-0.75, 0.55, 0.52]] as const) b.at({ x, y, z, ry: seed * 1.3 }, () => b.at({ x: u * size, z: v * size, ry: u * 2, rz: -0.2 - u * 0.16, rx: 0.16 + v * 0.2 }, () => {
      const s = size * grow, k = seed + u * 5;
      b.use(ROCK, '#565a6e', dice.range(0.78, 1.0));
      lathe(b, [[s * 1.02, -s * 0.7], [s * 0.98, s * 0.25], [s * 0.8, s * 0.86], [s * 0.42, s * 1.16], [0, s * 1.22]], { segments: 7, facets: true, shape: (a, h) => 0.62 + 0.72 * noise2(Math.sin(a) * 1.7 + k, Math.cos(a) * 1.7 + h * 0.22, 471) });
      b.at({ x: s * 0.06, y: s * 0.98 }, () => snowDome(b, s * 0.68, s * 0.34, k, 16, 0.12));
    }));
    if (solid) data.colliders.push({ shape: 'cylinder', position: [x, y + size * 0.6, z], radius: size * 0.85, halfHeight: size * 0.6 });
  });
  for (const [i, [deg, r, size]] of ([[344, 17.4, 1.9], [352, 19.6, 1.3], [10, 18.2, 2.3], [17, 20.8, 1.5], [30, 18.6, 1.4], [62, 18.4, 2.1], [70, 21, 1.4], [96, 18, 1.8], [330, 18.8, 1.0]] as const).entries()) rock(...rim(deg, r), size, i + 1);
  for (const [i, [x, z]] of SHELTERS.slice(1, 3).entries()) { const a = Math.atan2(x - TERRACE.x, z - TERRACE.z); rock(x + Math.sin(a) * 1.25, z + Math.cos(a) * 1.25, 0.62, 20 + i, true); }
}

// ---- trees

function forest(site: Site): void {
  const { assembly, data } = site, set = firSet(site), dice = seeded(1777);
  const shown = new Set<string>();
  const stand = (x: number, z: number, tall: number, mix?: readonly string[]) => {
    // No bough reaches over a way.
    const y = hillRise(x, z), h = Math.min(tall, (nearWay(x, z).d - 1.8) / 0.3);
    set.add([x, y + 0.05, z], h, x * 3);
    assembly.shade(x, z, h * 0.3, 0.75);
    if (!mix) return;
    site.b.at({ y: y + 0.05 }, () => lightsOnSnow(site, x, z, h, mix, x * 3));
    data.shines.push({ at: [x, y + 0.6, z], colors: [SPARK.white, SPARK.warm], strength: 6 });
  };
  // Trees full of light at the bends, so that the way up is a string of them.
  for (const [x, z, h, mix] of [
    [-74.6, -42.2, 6.4, LIGHT.classic], [-86.4, -41.8, 7.4, LIGHT.white], [-82.8, -53.6, 5.6, LIGHT.gold], [-94.6, -54.8, 8, LIGHT.classic], [-88.6, -66, 5.4, LIGHT.white], [-101.4, -72, 7.6, LIGHT.gold],
    [-91.4, -79.4, 4.6, LIGHT.classic], [-100.6, -86, 8.4, LIGHT.white], [-92.2, -105.6, 5.4, LIGHT.gold], [-62, -65.5, 5, LIGHT.gold], [-47.6, -76, 5, LIGHT.white], [-45, -98.6, 4.6, LIGHT.classic], [-59, -124, 7.4, LIGHT.white], [-84, -122.4, 7, LIGHT.classic], [-99, -110, 7.6, LIGHT.gold],
  ] as const) {
    stand(x, z, h, mix);
    shown.add(`${Math.round(x / 5)},${Math.round(z / 5)}`);
  }
  // Two thickets hide the city where `HillWing` changes from the real one to the one of the hill: beside the first flight, and on the path from the lake.
  for (const [x, z, h] of [
    [-73.6, -40.2, 7.6], [-74.4, -45.4, 9], [-71.4, -43.2, 9.6], [-76, -46.9, 9.4], [-76.2, -49.6, 8.4], [-71, -47.4, 9.2], [-76.4, -52, 7.8], [-72, -51.4, 8.6], [-67.4, -45.2, 9],
    [-36.6, -93.6, 6.6], [-39.8, -94.4, 6.8], [-33.4, -91.6, 6.8], [-37.4, -89.8, 7.6], [-42.6, -93.4, 7], [-41.2, -89, 7.6], [-34, -87.4, 7.4],
  ] as const) {
    stand(x, z, h);
    shown.add(`${Math.round(x / 5)},${Math.round(z / 5)}`);
  }
  // Dark ones everywhere else, dense in the north and west, low where they would stand in the view.
  for (let gx = -134; gx < -38; gx += 5) for (let gz = -146; gz < -37; gz += 5) {
    const x = gx + dice.spread(2.1), z = gz + dice.spread(2.1), size = dice.next(), here = noise2(x * 0.06, z * 0.06, 481), r = Math.hypot(x - TERRACE.x, z - TERRACE.z);
    const heading = (Math.atan2(x - TERRACE.x, z - TERRACE.z) * 180) / Math.PI, view = heading > -58 && heading < 112;
    if (r < 18.5 || shown.has(`${Math.round(x / 5)},${Math.round(z / 5)}`) || here + (view ? -0.16 : 0.18) + dice.spread(0.2) < 0.42) continue;
    const d = nearWay(x, z).d;
    if (d < 4.4) continue;
    let h = 6 + size * 8;
    if (d < 7) h *= 0.72;
    // Nothing may rise over the line from the terrace down to the lake and the square.
    if (view) h = Math.min(h, TERRACE.y + 1.2 - 0.26 * (r - 13) - hillRise(x, z));
    if (h > 2.4) stand(x, z, h);
  }
}

// ---- what is solid

/** Banks and trees on both sides of the ways. Where two ways meet, and on the terrace, it stays open. */
function borders(data: WorldData): void {
  for (const line of [STAIRS, LAKE_WAY]) for (const side of [-1, 1]) {
    const points = beside(line, side * (HALF + 0.42), 1.2);
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i], x = (p.x + q.x) / 2, z = (p.z + q.z) / 2, l = Math.hypot(q.x - p.x, q.z - p.z);
      if (z > -32.4 || x > -31.6 || Math.hypot(x - TERRACE.x, z - TERRACE.z) < TERRACE.radius + 0.3 || nearWay(x, z).d < HALF + 0.2) continue;
      data.colliders.push({ shape: 'box', position: [x, (p.y + q.y) / 2 + 1, z], halfSize: [l / 2 + 0.12, 1.6, 0.22], rotationY: Math.atan2(p.z - q.z, q.x - p.x) });
    }
  }
}

/** The surface that carries Pip, wherever Pip can get to. */
function walk(data: WorldData): void {
  const cell = 0.5, x0 = -103, z0 = -127, nx = 126, nz = 187, ids = new Int32Array(nx * nz).fill(-1), vertices: number[] = [], indices: number[] = [];
  const near = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + i * cell, z = z0 + j * cell; near[j * nx + i] = z < -33.3 && (Math.hypot(x - TERRACE.x, z - TERRACE.z) < 16 || nearWay(x, z).d < 3.6) ? 1 : 0; }
  const vertex = (k: number) => {
    if (ids[k] < 0) { const x = x0 + (k % nx) * cell, z = z0 + Math.floor(k / nx) * cell; ids[k] = vertices.length / 3; vertices.push(x, hillRise(x, z), z); }
    return ids[k];
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i;
    if (!(near[a] && near[a + 1] && near[a + nx] && near[a + nx + 1])) continue;
    const p = vertex(a), q = vertex(a + 1), r = vertex(a + nx), s = vertex(a + nx + 1);
    indices.push(p, r, q, q, r, s);
  }
  data.colliders.push({ shape: 'mesh', vertices: new Float32Array(vertices), indices: new Uint32Array(indices) });
}

// ---- story

/** So high above the terrace stands what `createBeacons` builds: inside the pillar, with its dish in the great bowl. */
const DISH = 1.72;

function story(data: WorldData): void {
  const spot = (id: string, x: number, z: number, facing = 0, y = hillFloor(x, z)) => data.spot(id, x, z, facing, 'hill', y);
  spot('wave.hill', -70, -95, 0, TERRACE.y);
  spot('flame.lantern', FLAME[0] - 0.9, FLAME[1] + 0.35, Math.PI / 2);
  spot('activity.beacons', ...rim(296, 9.4), 2.2);
  spot('fragment.hill', ...LOOKOUT, 0.63);
  for (const [i, [x, z]] of BEACONS.entries()) spot(`beacon.${i + 1}`, x, z, Math.atan2(TERRACE.x - x, TERRACE.z - z), TERRACE.y + DISH);
  for (const [i, [x, z]] of SHELTERS.entries()) spot(`hill-shelter-${i + 1}`, x, z);
  spot('hill-door', ...fromDoor(0, 8.6), OBSERVATORY.door + Math.PI);
  spot('present.11', ...rim(204, 11.9));
  spot('candy.26', -89.8, -59.2);
  const on = ([x, z]: readonly [number, number, ...unknown[]]): Vec3 => [x, hillFloor(x, z), z];
  data.paths.set('lane-to-hill', STAIRS.map(on));
  data.paths.set('lake-to-hill', LAKE_WAY.map(on));
  data.paths.set('hill-ring', Array.from({ length: 37 }, (_, i) => on(rim(i * 10, ringRadius((i * Math.PI) / 18)))));
}

// ---- the city from above

/** Lit windows, a beam at every floor and a string of lights below the eaves, on the walls of a house that look at the hill. */
function backs(site: Site, spec: HouseSpec, free: (u: number, v: number) => boolean, ahead: number, aside: number): void {
  const { b, dice } = site, { width: w, depth: d } = spec, floors = [spec.ground, ...spec.storeys], eaves = anchorsOf(spec).eaves, mix = dice.pick([LIGHT.gold, LIGHT.white, LIGHT.classic]);
  for (const [u, v, turn, span, seen] of [[0, -d - 0.02, Math.PI, w, ahead < 0], [w / 2 + 0.02, -d / 2, Math.PI / 2, d, aside > 0], [-w / 2 - 0.02, -d / 2, -Math.PI / 2, d, aside < 0]] as const) {
    if (!seen || !free(u + Math.sin(turn) * 1.6, v + Math.cos(turn) * 1.6)) continue;
    b.at({ x: u, z: v, ry: turn }, () => {
      const n = Math.max(2, Math.round(span / 2.3)), variant = dice.int(0, 3);
      let y = 0;
      for (const [f, h] of floors.entries()) {
        for (let i = 0; i < n; i++) if (!dice.chance(0.16)) b.at({ x: -span / 2 + (span * (i + 0.5)) / n, y: y + h * 0.3 }, () => windowUnit(site, { w: 1.05, h: Math.min(1.7, h * 0.5), variant: dice.chance(0.8) ? variant : variant + 1, frame: spec.frame, wall: spec.plaster, shutters: spec.shutters, applied: true }));
        y += h;
        b.use('timber', spec.timber ?? TIMBER.brown);
        if (f < floors.length - 1) box(b, 0, y, 0.04, span, 0.2, 0.1, 0.02);
        if (f && spec.timber) for (let i = 0; i <= n; i++) box(b, -span / 2 + 0.1 + ((span - 0.2) * i) / n, y - h / 2, 0.03, 0.17, h, 0.08, 0.02);
      }
      sparkString(site, [[-span / 2, eaves - 0.2, 0.3], [span / 2, eaves - 0.2, 0.3]], mix, { every: 0.3, size: 0.06, awake: 0.4 });
    });
  }
}

/** The ground of Star Square in one sheet: bare setts, trodden snow, and the gold that the Great Tree and the houses throw on both. */
function farSquare({ b }: Site): void {
  const reach = 34, n = 68, cell = (reach * 2) / n, snow = linearRgb(SNOW), stone = linearRgb('#94857d'), gold = linearRgb(SPARK.warm);
  const doors = LOTS.filter(({ district }) => district === 'square').map(({ x, z, ry }): Point => [x + Math.sin(ry) * 2.5, z + Math.cos(ry) * 2.5]);
  b.use('snow');
  surface(b, n + 1, n + 1, (i, j, out) => {
    out[0] = -reach + i * cell;
    out[2] = reach - j * cell;
    out[1] = cityHeight(out[0], out[2]);
  }, {
    uv: (i, j) => [i * cell, j * cell], skip: (i, j) => Math.hypot(-reach + (i + 0.5) * cell, reach - (j + 0.5) * cell) > reach,
    tone: (_i, _j, [x, , z]) => {
      const bare = groundKind(x, z) === 'cobble' ? 0.75 : 0, r = Math.hypot(x, z);
      let light = 5.2 * smoothstep(27, 3, r);
      for (const [dx, dz] of doors) light = Math.max(light, 3.4 * smoothstep(10, 0.5, Math.hypot(x - dx, z - dz)));
      const [red, green, blue] = [0, 1, 2].map((c) => lerp(snow[c], stone[c], bare) * (1 + (light * gold[c]) / gold[0]));
      b.rgb(red, green, blue);
    },
  });
}

/**
 * What the city looks like from the terrace: the same houses in their distant version, all in a few draw calls. Their backs, which
 * nobody sees from the streets, get windows here. Three houses in the corner towards the hill are left out, so that the square lies open.
 */
function farTown(detail: number): Baked {
  const assembly = new Assembly(), data = new WorldData();
  let stream = 1900;
  for (const district of ['square', 'row'] as const) {
    const site = new Site(assembly, data, district, `far-${district}`, seeded(stream++), detail);
    site.b.backdrop = true;
    for (const { spec, x, z, ry, district: home } of LOTS) {
      if (home !== district || /^square-(music|potter|chandlery)$/.test(spec.id)) continue;
      const passage = spec.base === 'passage' || spec.base === 'gate';
      house(site, { ...spec, opens: false }, { x, z, ry });
      if (!passage) site.b.at({ x, z, ry }, () => backs(site, spec, (u, v) => {
        // A wall that stands against a neighbour, or looks away from the hill, stays as it is.
        const s = Math.sin(ry), c = Math.cos(ry), wx = x + u * c + v * s, wz = z - u * s + v * c;
        return !LOTS.some((lot) => {
          const dx = wx - lot.x, dz = wz - lot.z, ls = Math.sin(lot.ry), lc = Math.cos(lot.ry), out = dx * ls + dz * lc;
          return Math.abs(dx * lc - dz * ls) < lot.spec.width / 2 && out < 0 && out > -lot.spec.depth;
        });
      }, Math.sin(ry) * (TERRACE.x - x) + Math.cos(ry) * (TERRACE.z - z), Math.cos(ry) * (TERRACE.x - x) - Math.sin(ry) * (TERRACE.z - z)));
    }
    if (district === 'square') clockTower(site);
  }
  farSquare(new Site(assembly, data, 'square', 'far-ground', seeded(stream), detail));
  const baked = assembly.bake({ min: [-46, -0.5, -46], max: [46, 34, 104] });
  // Too small to be seen from here.
  baked.sets = baked.sets.filter(({ name }) => /^bulb-|^dial-|^lantern-/.test(name));
  return baked;
}
