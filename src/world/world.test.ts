import { LOD, MeshBasicMaterial, PerspectiveCamera, type InstancedMesh, type Mesh } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { ColliderDesc, LampDesc, Vec3, WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { buildWorld } from './index';
import { STREET, streetX } from './layout';

const material = new MeshBasicMaterial();
const lamps: LampDesc[] = [];

function build(target: LampDesc[] = []): Promise<WorldBuild> {
  return buildWorld({
    quality: 'high',
    random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material },
    lights: { addLamp: (lamp) => void target.push(lamp), setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
}

let world: WorldBuild;
beforeAll(async () => {
  world = await build(lamps);
});

/** Horizontal distance from a point to a collider that reaches above step height; negative inside. */
function clearance(collider: ColliderDesc, x: number, z: number): number {
  if (collider.shape === 'mesh') return Infinity;
  const [cx, cy, cz] = collider.position;
  const top = cy + (collider.shape === 'box' ? collider.halfSize[1] : collider.halfHeight);
  if (top < 0.2) return Infinity;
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
    expect(y, spot.id).toBeCloseTo(world.groundHeight(x, z), 5);
    expect(Math.abs(y), spot.id).toBeLessThan(0.3);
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
  for (const id of ['npc.mayor', 'tree.star', 'wave.row', 'wave.square', 'present.01', 'candy.01', 'square-play', 'row-cocoa-stall', 'row-lamp-1', 'row-lamp-14']) expect(world.spots.has(id), id).toBe(true);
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

/** Triangles drawn from a camera position without any frustum culling, so never fewer than on screen. */
function drawn(target: WorldBuild, [x, y, z]: Vec3) {
  const eye = new PerspectiveCamera();
  eye.position.set(x, y, z);
  eye.updateMatrixWorld();
  target.root.updateMatrixWorld(true);
  let triangles = 0, size = 0;
  target.root.traverse((o) => { if (o instanceof LOD) o.update(eye); });
  target.root.traverseVisible((o) => {
    const mesh = o as Mesh & Partial<InstancedMesh>;
    if (!mesh.isMesh) return;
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
  expect(gate.triangles).toBeLessThan(1_700_000);
  expect(drawn(world, [0, 2, 400]).triangles).toBeLessThan(gate.triangles * 0.8);
  const again = await build();
  expect(drawn(again, again.views.get('menu')!.position)).toEqual(gate);
}, 20_000);
