import { beforeAll, expect, test } from 'vitest';
import type { Vec3 } from '../contracts';
import { buildLane, type LaneBake } from './districts/lane';
import { doorOf, gateOf, LANE, LANE_HOMES, laneRise } from './lanePlan';

let lane: LaneBake;
beforeAll(() => { lane = buildLane(1); }, 40_000);

const spot = (id: string) => lane.spots.find((s) => s.id === id)!;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]);

test('the lane climbs four metres without a step', () => {
  expect(laneRise(-38, 0)).toBe(0);
  expect(laneRise(LANE[LANE.length - 1][0], LANE[LANE.length - 1][1])).toBeCloseTo(4, 1);
  for (let i = 1; i < LANE.length; i++) {
    const [px, pz] = LANE[i - 1], [qx, qz] = LANE[i], length = Math.hypot(qx - px, qz - pz);
    let before = laneRise(px, pz);
    for (let s = 0.25; s <= length; s += 0.25) {
      const now = laneRise(px + ((qx - px) * s) / length, pz + ((qz - pz) * s) / length);
      expect(Math.abs(now - before), `near ${qx}, ${qz}`).toBeLessThan(0.08);
      before = now;
    }
  }
});

test('every home can be reached from the lane through its gate', () => {
  for (const lot of LANE_HOMES) {
    const gate = gateOf(lot), [dx, dz] = doorOf(lot, 1.2);
    expect(gate.width, lot.id).toBeGreaterThan(1.5);
    // The ground just outside the gate and just inside it is one step at most.
    expect(Math.abs(laneRise(gate.x, gate.z) - laneRise(dx, dz)), lot.id).toBeLessThan(0.35);
  }
});

/** Distance to the nearest thing that Pip cannot step on or walk under, on the hill. */
function clearance(x: number, z: number): number {
  const ground = laneRise(x, z);
  let best = Infinity;
  for (const c of lane.colliders) {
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

test('nothing stands in the way, on the lane and from every gate to its door', () => {
  // Straight through the gate, and then to the door.
  const ways = LANE_HOMES.flatMap((lot): [string, number, number, number, number][] => {
    const gate = gateOf(lot), [x, z] = doorOf(lot, 1.4), sin = Math.sin(gate.ry), cos = Math.cos(gate.ry), inward = sin * (x - gate.x) + cos * (z - gate.z) > 0 ? 1 : -1;
    const ix = gate.x + sin * inward * 0.9, iz = gate.z + cos * inward * 0.9;
    return [[`${lot.id} gate`, gate.x - sin * inward * 0.6, gate.z - cos * inward * 0.6, ix, iz], [lot.id, ix, iz, x, z]];
  });
  for (let i = 2; i < LANE.length - 2; i++) ways.push([`lane ${i}`, LANE[i - 1][0], LANE[i - 1][1], LANE[i][0], LANE[i][1]]);
  const tight = ways.flatMap(([id, ax, az, bx, bz]) => [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].flatMap((t) => {
    const x = ax + (bx - ax) * t, z = az + (bz - az) * t, d = clearance(x, z);
    return d < 0.45 ? [`${id} at ${x.toFixed(1)}, ${z.toFixed(1)}: ${d.toFixed(2)}`] : [];
  }));
  expect(tight).toEqual([]);
});

test('the missing parcels have their places', () => {
  for (const id of ['npc.clove', 'wave.lane', 'clue.sledTracks', 'parcel.sled', 'clue.musicbox', 'parcel.musicbox', 'clue.cat', 'parcel.cat', 'door.holly', 'door.bell', 'door.candle']) expect(spot(id), id).toMatchObject({ district: 'lane' });
  expect(spot('wave.lane').position[0]).toBe(-50);
  // The cat sleeps on a roof, out of reach from the ground.
  const [x, y, z] = spot('parcel.cat').position;
  expect(y - laneRise(x, z)).toBeGreaterThan(2.2);
  for (const id of ['sled', 'musicbox', 'cat']) for (const k of [0, 1]) expect(lane.parcels.chunks.some(({ name }) => name === `parcel-${id}-${k}`), `${id} ${k}`).toBe(true);
  for (const door of ['door.holly', 'door.bell', 'door.candle']) for (const other of ['npc.clove', 'parcel.sled', 'parcel.musicbox', 'parcel.cat']) expect(flat(spot(door).position, spot(other).position), `${door} ${other}`).toBeGreaterThan(3);
});

test('paper lanterns hang well above everybody and glow before the restoration', () => {
  expect(lane.lanterns.length).toBeGreaterThan(60);
  for (const { at: [x, y, z], size } of lane.lanterns) expect(y - size * 1.4 - laneRise(x, z), `${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(1.7);
  expect(lane.lamps.filter((l) => l.alwaysOn).length).toBeGreaterThan(10);
});
