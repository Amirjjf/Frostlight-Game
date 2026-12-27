import { beforeAll, expect, test } from 'vitest';
import { buildHill } from './districts/hill';
import { wakesAt } from './kit/address';
import { BEACONS, FLAME, hillFloor, hillRise, LAKE_WAY, ringRadius, SHELTERS, STAIRS, TERRACE } from './hillPlan';

let hill: ReturnType<typeof buildHill>;
beforeAll(() => { hill = buildHill(0.5); }, 90_000);

const spot = (id: string) => hill.spots.find((s) => s.id === id)!;
const ways = { stairs: STAIRS.map(([x, z]) => [x, z] as const), lake: LAKE_WAY.map(([x, z]) => [x, z] as const) };

/** Every quarter of a metre along a line. */
function* along(line: readonly (readonly [number, number])[]): Generator<readonly [x: number, z: number]> {
  for (let i = 1; i < line.length; i++) {
    const [px, pz] = line[i - 1], [qx, qz] = line[i], n = Math.ceil(Math.hypot(qx - px, qz - pz) / 0.25);
    for (let k = 0; k <= n; k++) yield [px + ((qx - px) * k) / n, pz + ((qz - pz) * k) / n];
  }
}

/** Distance to the nearest thing that Pip cannot step on or walk under. */
function clearance(x: number, z: number): number {
  const ground = hillRise(x, z);
  let best = Infinity;
  for (const c of hill.colliders) {
    if (c.shape === 'mesh') continue;
    const [cx, cy, cz] = c.position, half = c.shape === 'box' ? c.halfSize[1] : c.halfHeight;
    if (cy + half < ground + 0.3 || cy - half > ground + 1.7) continue;
    if (c.shape === 'cylinder') {
      best = Math.min(best, Math.hypot(x - cx, z - cz) - c.radius);
      continue;
    }
    const a = c.rotationY ?? 0, dx = x - cx, dz = z - cz, lx = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - c.halfSize[0], lz = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - c.halfSize[2];
    best = Math.min(best, lx > 0 || lz > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz));
  }
  return best;
}

test('both ways climb to the terrace without a step', () => {
  for (const [name, line] of Object.entries(ways)) {
    let before: number | null = null;
    for (const [x, z] of along(line)) {
      const now = hillRise(x, z);
      // A slope of 35 degrees. Pip can climb 45.
      if (before !== null) expect(Math.abs(now - before), `${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeLessThan(0.18);
      before = now;
    }
  }
  expect(hillRise(...ways.stairs.at(-1)!)).toBe(TERRACE.y);
});

test('nothing stands in the way, on both ways and all round the terrace', () => {
  const ring = Array.from({ length: 73 }, (_, i): readonly [number, number] => {
    const a = (i / 72) * Math.PI * 2, r = ringRadius(a);
    return [TERRACE.x + Math.sin(a) * r, TERRACE.z + Math.cos(a) * r];
  });
  const tight = Object.entries({ ...ways, ring }).flatMap(([name, line]) => [...along(line)].flatMap(([x, z]) => {
    const d = clearance(x, z);
    return d < 0.45 ? [`${name} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${d.toFixed(2)}`] : [];
  }));
  expect(tight).toEqual([]);
});

test('The Last Fragment has its places', () => {
  expect(spot('wave.hill').position).toEqual([-70, 14, -95]);
  for (const id of ['flame.lantern', 'activity.beacons', 'fragment.hill', 'beacon.1', 'beacon.2', 'beacon.3', 'beacon.4']) expect(spot(id), id).toMatchObject({ district: 'hill' });
  for (const id of ['wave.hill', 'flame.lantern', 'activity.beacons', 'fragment.hill']) {
    const [x, , z] = spot(id).position;
    expect(clearance(x, z), id).toBeGreaterThan(0.4);
  }
  const [x, y, z] = spot('flame.lantern').position;
  expect(Math.hypot(x - FLAME[0], z - FLAME[1])).toBeLessThan(1.7);
  expect(y).toBeCloseTo(hillFloor(x, z), 1);
});

test('no beacon throws light before it burns', () => {
  const fires = hill.lamps.filter(({ range }) => range === 14);
  expect(fires).toHaveLength(BEACONS.length);
  for (const { position: [x, , z], alwaysOn } of fires) {
    expect(alwaysOn).toBeFalsy();
    expect(wakesAt(x, z)).toBeGreaterThan(0);
    expect(Math.min(...BEACONS.map(([bx, bz]) => Math.hypot(x - bx, z - bz)))).toBeLessThan(1.01);
  }
});

test('Pip can reach every beacon and rest between them', () => {
  for (const [i, [x, z]] of BEACONS.entries()) {
    const near = Array.from({ length: 24 }, (_, k) => (k / 24) * Math.PI * 2).some((a) => clearance(x + Math.sin(a) * 1.5, z + Math.cos(a) * 1.5) > 0.35);
    expect(near, `beacon ${i + 1}`).toBe(true);
  }
  for (const [x, z, r] of SHELTERS) {
    const free = Array.from({ length: 24 }, (_, k) => (k / 24) * Math.PI * 2).some((a) => clearance(x + Math.sin(a) * r * 0.7, z + Math.cos(a) * r * 0.7) > 0.4);
    expect(free, `shelter at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
  }
});
