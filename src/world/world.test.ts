import { LOD, Matrix4, MeshBasicMaterial, PerspectiveCamera, Quaternion, Vector3, type InstancedMesh, type Mesh } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { ColliderDesc, LampDesc, Vec3, WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { lampPower, lampSeed } from '../render/restoration';
import { buildWorld } from './index';
import { displayWakesAt, lightPlace, turnOf, wakesAt } from './kit/address';
import { hillRise } from './hillPlan';
import { laneRise } from './lanePlan';
import { STREET, streetX } from './layout';

const material = new MeshBasicMaterial();
const lamps: LampDesc[] = [];

function build(target: LampDesc[] = []): Promise<WorldBuild> {
  return buildWorld({
    quality: 'high',
    random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp: (lamp) => void target.push(lamp), setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
}

let world: WorldBuild;
beforeAll(async () => {
  // Without workers the districts are built one after the other here.
  world = await build(lamps);
}, 120_000);

/** Horizontal distance from a point to a collider that reaches above step height; negative inside. */
function clearance(collider: ColliderDesc, x: number, z: number): number {
  if (collider.shape === 'mesh') return Infinity;
  const [cx, cy, cz] = collider.position;
  const top = cy + (collider.shape === 'box' ? collider.halfSize[1] : collider.halfHeight);
  // Low enough to step on, or high enough to walk under, like the rooms above an arch.
  if (top < 0.2 || cy * 2 - top > 1.8) return Infinity;
  const dx = x - cx, dz = z - cz;
  if (collider.shape === 'cylinder') return Math.hypot(dx, dz) - collider.radius;
  const a = collider.rotationY ?? 0;
  const lx = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - collider.halfSize[0];
  const lz = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - collider.halfSize[2];
  return lx > 0 || lz > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz);
}
const nearest = (x: number, z: number) => Math.min(...world.colliders.map((c) => clearance(c, x, z)));

test('the street stays open from the gate to the square', () => {
  for (let z = 92; z > STREET.north - 6; z -= 0.5) {
    for (const offset of [-1.7, 0, 1.7]) expect(nearest(streetX(z) + offset, z), `z ${z}, offset ${offset}`).toBeGreaterThan(0.4);
  }
});

test('every spot is on open, walkable ground', () => {
  // Sounds come from the thing itself, nobody stands there.
  const blocked = [...world.spots.values()].filter(({ id, position: [x, , z] }) => !id.startsWith('audio.') && nearest(x, z) <= 0.2);
  expect(blocked.map((s) => `${s.id} ${nearest(s.position[0], s.position[2]).toFixed(2)}`)).toEqual([]);
  for (const spot of world.spots.values()) {
    const [x, y, z] = spot.position;
    // This parcel lies on a roof, the fires burn on their pillars, and the light of the hill starts from its bare stones.
    if (/^(parcel\.cat|beacon\.\d|wave\.hill)$/.test(spot.id)) continue;
    expect(y, spot.id).toBeCloseTo(world.groundHeight(x, z), 5);
    // Lantern Lane climbs four metres and the hill fourteen, everything else is level. Up there the snow lies deeper.
    const [bare, deep] = spot.district === 'lane' ? [laneRise(x, z), 0.3] : spot.district === 'hill' ? [hillRise(x, z), 0.6] : [0, 0.3];
    expect(Math.abs(y - bare), spot.id).toBeLessThan(deep);
  }
});

test('every market stall has a seller behind the counter and two buyers in front of it', () => {
  for (let i = 1; i <= 6; i++) {
    const [seller, buyer, second] = ['seller', 'buyer', 'buyer-2'].map((who) => world.spots.get(`square-stall-${i}-${who}`)!);
    for (const other of [buyer, second]) {
      const dx = other.position[0] - seller.position[0], dz = other.position[2] - seller.position[2], l = Math.hypot(dx, dz);
      expect(l, other.id).toBeLessThan(2.5);
      expect((Math.sin(seller.facing) * dx + Math.cos(seller.facing) * dz) / l, other.id).toBeGreaterThan(0.9);
      expect((Math.sin(other.facing) * dx + Math.cos(other.facing) * dz) / l, other.id).toBeLessThan(-0.9);
      // The counter stands between them.
      expect(Math.min(...[0.3, 0.4, 0.5].map((t) => nearest(seller.position[0] + dx * t, seller.position[2] + dz * t))), other.id).toBeLessThan(0);
    }
  }
});

test('every path is free of colliders', () => {
  for (const [name, points] of world.paths) {
    for (let i = 1; i < points.length; i++) {
      for (let t = 0; t <= 1; t += 0.125) {
        const x = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t;
        const z = points[i - 1][2] + (points[i][2] - points[i - 1][2]) * t;
        expect(nearest(x, z), `${name} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBeGreaterThan(0.25);
      }
    }
  }
});

test('the story finds its places in the Row and on the square', () => {
  for (const id of ['npc.mayor', 'tree.star', 'wave.row', 'wave.square', 'present.01', 'candy.01', 'square-play', 'row-cocoa-stall', 'row-lamp-1', 'row-lamp-14', 'square-carol-1', 'square-carol-2', 'square-carol-3', 'square-chestnut', 'square-bench-pair-1', 'square-bench-pair-2']) expect(world.spots.has(id), id).toBe(true);
  // The mayor stands on the tree's south side, out of arm's reach of the place where the star is set.
  const [mx, , mz] = world.spots.get('npc.mayor')!.position, [sx, , sz] = world.spots.get('tree.star')!.position;
  expect(mz).toBeGreaterThan(6);
  expect(Math.hypot(mx - sx, mz - sz)).toBeGreaterThan(2);
  // From the Row a player can walk to the tree without leaving the middle of the way.
  for (let z = 30; z > sz; z -= 0.25) expect(nearest(0, z), `z ${z}`).toBeGreaterThan(0.6);
});

test('the snowfolk can walk their daily rounds', () => {
  // Fixed places from src/npc/cast.ts; that module has a fuller test of its own.
  const rounds: Record<string, [number, number][]> = {
    baker: [[-4.9, 88.6], [-4.3, 89.7], [-3.8, 90.6], [-3.6, 91.1]],
    mayor: [[1.9, 6.7], [0, 7.3], [-1.9, 6.8]],
    pim: [[-6.45, 14.15], [-7.3, 15.3]],
    dot: [[-4.55, 14.3], [-3.7, 15.5]],
    cocoa: [[0.85, 79.7], [0.75, 82.1]],
    stroller: [
      [0.4, 68.5], [1.6, 66.3], [3.26, 64.69], [2.3, 61], [2.9, 57], [3.4, 54], [5.15, 52.27], [3.6, 49], [3.7, 43], [2.8, 37.5], [0.3, 37], [-0.4, 42], [-1.25, 46.87],
      [0, 47.4], [0, 50], [-1.36, 53.46], [-0.7, 58.5], [-2, 64.5], [-3.4, 69], [-5.33, 70.04], [-4.1, 73], [-4, 78], [-5.34, 80.19], [-3, 81.5], [-0.9, 80.3], [-0.6, 75], [0.4, 68.5],
    ],
  };
  for (const [name, points] of Object.entries(rounds)) {
    for (let i = 1; i < points.length; i++) {
      for (let t = 0; t <= 1; t += 0.05) {
        const x = points[i - 1][0] + (points[i][0] - points[i - 1][0]) * t, z = points[i - 1][1] + (points[i][1] - points[i - 1][1]) * t;
        expect(nearest(x, z), `${name} at ${x.toFixed(2)}, ${z.toFixed(2)}`).toBeGreaterThan(0.3);
      }
    }
  }
});

test('views, start and lamps match the task', () => {
  for (const name of ['menu', 'row-start', 'row-mid', 'row-shopfront', 'row-back', 'row-roofs', 'square-south', 'square-tree-up', 'square-wide']) {
    expect(world.views.has(name), name).toBe(true);
  }
  expect(world.spots.get('start')).toMatchObject({ facing: Math.PI, district: 'row' });
  expect(world.spots.get('start')!.position[0]).toBe(0);
  expect(world.spots.get('start')!.position[2]).toBe(88);
  expect(lamps.filter((l) => l.district === 'row').length).toBeGreaterThanOrEqual(14);
  expect(lamps.some((l) => l.district === 'square')).toBe(true);
});

test('districts and ground follow the city map', () => {
  expect(world.districtAt(0, 0)).toBe('square');
  expect(world.districtAt(0, 60)).toBe('row');
  expect(world.districtAt(70, 0)).toBe('market');
  expect(world.districtAt(-70, 0)).toBe('lane');
  expect(world.districtAt(10, -95)).toBe('lake');
  expect(world.districtAt(-70, -95)).toBe('hill');
  const kinds = new Set<string>();
  for (let z = 50; z <= 80; z += 2) for (let x = -4; x <= 4; x += 0.1) kinds.add(world.groundKind(streetX(z) + x, z));
  expect([...kinds].sort()).toEqual(['cobble', 'snow']);
});

test('people who stand together leave each other room', () => {
  const at = (id: string) => world.spots.get(id)!.position;
  for (const [a, b] of [['square-carol-1', 'square-carol-2'], ['square-carol-2', 'square-carol-3'], ['square-chestnut', 'square-chestnuts'], ['square-bench-pair-1', 'square-bench-pair-2']]) {
    const gap = Math.hypot(at(a)[0] - at(b)[0], at(a)[2] - at(b)[2]);
    expect(gap, `${a} to ${b}`).toBeGreaterThan(1.1);
    expect(gap, `${a} to ${b}`).toBeLessThan(1.8);
  }
});

test('lights take their turn in the same order as in the renderer', () => {
  for (let i = 0; i < 400; i++) {
    const x = Math.sin(i * 7.1) * 60, z = Math.cos(i * 3.7) * 100;
    expect(turnOf(x, z)).toBe(lampSeed([x, 0, z]));
  }
});

test('a light never wakes before the lantern it comes from', () => {
  const lanterns: [number, number][] = [], stars: [number, number][] = [];
  const matrix = new Matrix4();
  world.root.traverse((o) => {
    const mesh = o as InstancedMesh;
    if (!mesh.isInstancedMesh || !/^(lantern|star)-/.test(mesh.name)) return;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      (mesh.name.startsWith('star-') ? stars : lanterns).push([matrix.elements[12], matrix.elements[14]]);
    }
  });
  expect(lanterns.length).toBeGreaterThan(40);
  // A few things stand on their own under a paper star, right beside their light. Shop displays (range 5.5) and the lights of the Great Tree (range 18) follow other fixtures, and so do the beacons on the hill (range 14), see its own test.
  const thrown = lamps.filter((l) => !l.alwaysOn && l.range !== 5.5 && l.range !== 18 && l.range !== 14 && l.intensity > 1);
  expect(thrown.length).toBeGreaterThan(20);
  const early = thrown.filter(({ position: [x, , z] }) => {
    const seed = lampSeed([x, 0, z]), within = (reach: number) => ([lx, lz]: [number, number]) => Math.hypot(lx - x, lz - z) < reach, near = [...lanterns.filter(within(2.6)), ...stars.filter(within(1.1))];
    return !near.some(([lx, lz]) => [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].every((v) => lampPower(seed, v) <= lampPower(lampSeed([lx, 0, lz]), v) + 1e-6));
  });
  expect(early.map((l) => l.position)).toEqual([]);
});

test('a place for a light is found beside every fixture', () => {
  for (let i = 0; i < 200; i++) {
    const fixture = [Math.sin(i * 2.3) * 30, Math.cos(i * 1.7) * 80] as const, a = i * 0.7;
    const target = [fixture[0] + Math.sin(a) * 1.1, fixture[1] + Math.cos(a) * 1.1] as const;
    for (const start of [wakesAt(...fixture), displayWakesAt(...fixture, Math.sin(a), Math.cos(a))]) {
      const place = lightPlace(target, fixture, start);
      const found = place[0] !== fixture[0] || place[1] !== fixture[1];
      if (found) expect(wakesAt(...place)).toBeGreaterThanOrEqual(start);
      expect(Math.hypot(place[0] - fixture[0], place[1] - fixture[1])).toBeLessThan(2.2);
    }
  }
});

const flat = (from: Vec3, to: Vec3) => Math.hypot(from[0] - to[0], from[2] - to[2]);

test('every hut of Merry Market has a seller inside and two buyers in front, face to face', () => {
  for (let i = 1; i <= 9; i++) {
    const [seller, buyer, second] = ['seller', 'buyer', 'buyer-2'].map((who) => world.spots.get(`market-stall-${i}-${who}`)!);
    expect(flat(buyer.position, second.position), `stall ${i}`).toBeGreaterThan(0.9);
    for (const other of [buyer, second]) {
      const dx = other.position[0] - seller.position[0], dz = other.position[2] - seller.position[2], l = Math.hypot(dx, dz);
      expect(l, other.id).toBeLessThan(3.2);
      expect(Math.sin(seller.facing) * dx + Math.cos(seller.facing) * dz, other.id).toBeGreaterThan(0);
      expect(Math.sin(other.facing) * dx + Math.cos(other.facing) * dz, other.id).toBeLessThan(0);
    }
  }
});

test('the story finds its places on Merry Market', () => {
  const ids = ['npc.bram', 'npc.juniper', 'activity.lightPuzzle', 'activity.snowballRange', 'wave.market', 'present.06', 'present.07', 'present.08', 'present.09', 'market-carousel-entry', 'market-carousel-1', 'market-bench-1', 'market-fire-1'];
  for (const id of ids) expect(world.spots.get(id), id).toMatchObject({ district: 'market' });
  for (const name of ['market-way', 'market-ring', 'market-to-bram', 'market-to-range']) expect(world.paths.has(name), name).toBe(true);
  for (const name of ['market-entrance', 'market-carousel', 'market-stalls', 'market-wide']) expect(world.views.has(name), name).toBe(true);
  // The way through the arch is open, wide enough for Pip, and the lights and lamps before the restoration are enough to invite.
  for (let x = 30; x < 62; x += 0.25) expect(nearest(x, -0.35), `x ${x}`).toBeGreaterThan(0.6);
  expect(lamps.filter((l) => l.district === 'market' && l.alwaysOn).length).toBeGreaterThan(3);
});

test('Pip can ride the carousel', () => {
  const ride = world.rides!.get('market-carousel')!, position = new Vector3(), rotation = new Quaternion(), before = new Vector3();
  world.update(0.016, 3);
  ride.seat(before, rotation);
  world.update(0.016, 8);
  ride.seat(position, rotation);
  // It turns, the seat stays above the deck, and Pip looks where the animal goes.
  const step = position.clone().sub(before).setY(0), ahead = new Vector3(0, 0, 1).applyQuaternion(rotation);
  expect(step.length()).toBeGreaterThan(1);
  expect(position.y).toBeGreaterThan(0.8);
  expect(step.normalize().dot(ahead)).toBeGreaterThan(0.8);
  expect(flat(ride.entry, [position.x, 0, position.z])).toBeLessThan(10);
});

test('the market is only drawn where the arch shows it', () => {
  const sight = world.root.getObjectByName('sight') as LOD, market = world.root.getObjectByName('market')!;
  const shown = (from: Vec3, to: Vec3) => {
    const eye = new PerspectiveCamera(50, 16 / 9, 0.1, 400);
    eye.position.set(...from);
    eye.lookAt(...to);
    eye.updateMatrixWorld();
    sight.update(eye);
    return market.visible ? market.children.filter((o) => o.visible).length : 0;
  };
  const all = market.children.length;
  expect(shown([0, 2, 90], [0, 2, 0])).toBe(0);
  expect(shown([10, 2, 0], [-30, 2, 0])).toBe(0);
  const through = shown([14, 2.4, -0.4], [40, 2.2, -0.4]);
  expect(through).toBeGreaterThan(0);
  expect(through).toBeLessThan(all);
  expect(shown([43, 2.4, 0], [75, 3, 0])).toBe(all);
});

/** Triangles drawn from a camera position without any frustum culling, so never fewer than on screen. */
function drawn(target: WorldBuild, [x, y, z]: Vec3) {
  const eye = new PerspectiveCamera();
  eye.position.set(x, y, z);
  eye.updateMatrixWorld();
  target.root.updateMatrixWorld(true);
  let triangles = 0, size = 0;
  target.root.traverse((o) => { if (o instanceof LOD) o.update(eye); });
  // At the end everything is revealed for the shadows. The picture is made of what was chosen before.
  (target.root.getObjectByName('sight') as LOD).update(eye);
  target.root.traverseVisible((o) => {
    const mesh = o as Mesh & Partial<InstancedMesh>;
    if (!mesh.isMesh || mesh.name === 'upload') return;
    // Fine meshes carry their shadow version behind the drawn part of the index.
    triangles += (Math.min(mesh.geometry.index!.count, mesh.geometry.drawRange.count) / 3) * (mesh.count ?? 1);
    size += mesh.geometry.boundingSphere!.radius;
  });
  return { triangles, size };
}

test('geometry is finite and repeatable, and distant chunks switch to their coarse version', async () => {
  const gate = drawn(world, world.views.get('menu')!.position);
  expect(Number.isFinite(gate.size)).toBe(true);
  // The whole city without culling. What a view really draws is measured in the game, shadows included.
  expect(gate.triangles).toBeLessThan(2_000_000);
  expect(drawn(world, [0, 2, 400]).triangles).toBeLessThan(gate.triangles * 0.8);
  const again = await build();
  expect(drawn(again, again.views.get('menu')!.position)).toEqual(gate);
}, 120_000);
