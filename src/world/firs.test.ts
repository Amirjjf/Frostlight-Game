import { beforeAll, describe, expect, test } from 'vitest';
import type { ColliderDesc } from '../contracts';
import { seeded } from './kit/math';
import { Assembly } from './kit/scene';
import { EAST_LENGTH, middleEast } from './lakePlan';
import { OUTER } from './outer';
import type { DistrictBake } from './outerFacts';
import { outerGround } from './parts/ground';
import { Site, WorldData } from './site';

/** What the pictures cannot promise for every place: no fir hangs into a way, none hovers, and there is room to walk to the lake. */

interface Fir {
  name: string;
  x: number;
  z: number;
  height: number;
  /** How far its lowest boughs reach, and where its trunk begins. */
  reach: number;
  foot: number;
  /** The highest snow that is drawn around it. */
  snow: number;
}

/** Firs in pots are smaller than this. */
const POTTED = 1.9;

const bakes = new Map<string, DistrictBake>();
let firs: Fir[];

/** Every fir of a district, from the matrices and the finest model that the game draws. */
function firsOf({ town }: DistrictBake): Fir[] {
  return town.sets.filter(({ name }) => name.startsWith('fir-')).flatMap(({ name, levels, source }) => {
    let reach = 0, foot = 0;
    for (const { pos, vertices } of levels[0].model.buffers.values()) for (let i = 0; i < vertices * 3; i += 3) {
      foot = Math.min(foot, pos[i + 1]);
      if (pos[i + 1] < 0.4) reach = Math.max(reach, Math.hypot(pos[i], pos[i + 2]));
    }
    return Array.from({ length: source.length / 16 }, (_, i): Fir => {
      const m = source.subarray(i * 16, i * 16 + 16), height = Math.hypot(m[4], m[5], m[6]), wide = Math.hypot(m[0], m[1], m[2]);
      return { name, x: m[12], z: m[14], height, reach: reach * wide, foot: m[13] + foot * height, snow: -Infinity };
    });
  });
}

/** Finds the height of the drawn snow at every fir. */
function layGround({ town }: Pick<DistrictBake, 'town'>): void {
  const cells = new Map<string, Fir[]>();
  for (const fir of firs) {
    const key = `${Math.floor(fir.x)},${Math.floor(fir.z)}`;
    cells.set(key, [...(cells.get(key) ?? []), fir]);
  }
  for (const { name, buffers } of town.chunks) {
    if (!name.endsWith('-ground')) continue;
    for (const [, { pos, idx, indices }] of buffers) for (let t = 0; t < indices; t += 3) {
      const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
      const ax = pos[a], az = pos[a + 2], ux = pos[b] - ax, uz = pos[b + 2] - az, vx = pos[c] - ax, vz = pos[c + 2] - az, area = ux * vz - uz * vx;
      if (Math.abs(area) < 1e-9) continue;
      const x1 = Math.floor(ax + Math.max(0, ux, vx)), z1 = Math.floor(az + Math.max(0, uz, vz));
      for (let i = Math.floor(ax + Math.min(0, ux, vx)); i <= x1; i++) for (let j = Math.floor(az + Math.min(0, uz, vz)); j <= z1; j++) {
        const here = cells.get(`${i},${j}`);
        if (!here) continue;
        for (const fir of here) {
          const px = fir.x - ax, pz = fir.z - az, p = (px * vz - pz * vx) / area, q = (ux * pz - uz * px) / area;
          if (p >= 0 && q >= 0 && p + q <= 1) fir.snow = Math.max(fir.snow, pos[a + 1] + p * (pos[b + 1] - pos[a + 1]) + q * (pos[c + 1] - pos[a + 1]));
        }
      }
    }
  }
}

beforeAll(async () => {
  for (const { id, request } of OUTER) bakes.set(id, await (await request(0.5))());
  firs = [...bakes.values()].flatMap(firsOf);
  for (const bake of bakes.values()) layGround(bake);
  // The quiet snow between and behind the districts belongs to the city.
  const assembly = new Assembly();
  outerGround(new Site(assembly, new WorldData(), 'row', 'outer-ground', seeded(1), 0.5));
  layGround({ town: assembly.bake({ min: [-1, 0, -1], max: [1, 1, 1] }) });
}, 120_000);

const place = ({ name, x, z, height }: Fir) => `${name} ${height.toFixed(1)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`;

function toLine(points: readonly (readonly number[])[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [px, , pz] = points[i - 1], ux = points[i][0] - px, uz = points[i][2] - pz;
    const t = Math.min(1, Math.max(0, ((x - px) * ux + (z - pz) * uz) / (ux * ux + uz * uz || 1)));
    best = Math.min(best, Math.hypot(x - px - ux * t, z - pz - uz * t));
  }
  return best;
}

test('no fir stands closer to a way than its lowest boughs reach', () => {
  expect(firs.length).toBeGreaterThan(300);
  const ways = [...bakes.values()].flatMap(({ paths }) => paths);
  expect(ways.map(([id]) => id)).toEqual(expect.arrayContaining(['market-to-lake', 'lane-to-hill', 'lake-to-hill', 'lane-way', 'market-way']));
  expect(ways.flatMap(([id, line]) => firs.flatMap((fir) => {
    const free = toLine(line, fir.x, fir.z) - fir.reach;
    return free < 0 ? [`${place(fir)} reaches ${(-free).toFixed(2)} m over ${id}`] : [];
  }))).toEqual([]);
});

test('every trunk begins below the snow', () => {
  expect(firs.filter(({ height }) => height > POTTED).flatMap((fir) => (fir.foot > fir.snow - 0.02 ? [`${place(fir)}: foot ${fir.foot.toFixed(2)}, snow ${fir.snow.toFixed(2)}`] : []))).toEqual([]);
});

test('firs and shrubs cast the same shadow at every level', () => {
  const sets = [...bakes.values()].flatMap(({ town }) => town.sets).filter(({ name, options }) => /^(fir|shrub)-/.test(name) && options.shadow);
  expect(sets.length).toBeGreaterThan(4);
  for (const { name, levels } of sets) {
    const shadows = levels.map(({ model }) => {
      const { pos, far, farIndices } = model.buffers.get('pine')!;
      return Array.from({ length: farIndices }, (_, i) => [0, 1, 2].map((k) => pos[far[i] * 3 + k].toFixed(4)).join()).join(' ');
    });
    expect(shadows[0].length, name).toBeGreaterThan(100);
    expect(new Set(shadows).size, name).toBe(1);
  }
});

describe('the way from the market to the lake', () => {
  /** Whether something solid between the knees and the hat of Pip covers this place. */
  const covered = (c: ColliderDesc, x: number, z: number): boolean => {
    if (c.shape === 'mesh') return false;
    const [cx, cy, cz] = c.position, half = c.shape === 'box' ? c.halfSize[1] : c.halfHeight, dx = x - cx, dz = z - cz;
    if (cy + half < 0.35 || cy - half > 1.7) return false;
    if (c.shape === 'cylinder') return Math.hypot(dx, dz) < c.radius;
    const a = c.rotationY ?? 0;
    return Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < c.halfSize[0] && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < c.halfSize[2];
  };

  test('is at least five metres wide between its banks, and wider at its end', () => {
    const solid = [...bakes.values()].flatMap(({ colliders }) => colliders), width = (s: number) => {
      const { x, z, dx, dz } = middleEast(s);
      return [-1, 1].reduce((sum, side) => {
        let off = 0;
        while (off < 14 && !solid.some((c) => covered(c, x - dz * side * off, z + dx * side * off))) off += 0.1;
        return sum + off;
      }, 0);
    };
    const tight: string[] = [];
    for (let s = 1; s < EAST_LENGTH; s += 0.5) if (width(s) < 5) tight.push(`${width(s).toFixed(1)} m wide after ${s} m, at ${middleEast(s).x.toFixed(1)}, ${middleEast(s).z.toFixed(1)}`);
    expect(tight).toEqual([]);
    expect(width(EAST_LENGTH - 8)).toBeGreaterThan(10);
  });

  test('no bough hangs over it', () => {
    const over: string[] = [];
    for (let s = 0; s < EAST_LENGTH; s += 0.5) {
      const { x, z } = middleEast(s);
      for (const fir of firs) if (Math.hypot(fir.x - x, fir.z - z) - fir.reach < 2.3) over.push(`${place(fir)} after ${s} m`);
    }
    expect(over).toEqual([]);
  });
});
