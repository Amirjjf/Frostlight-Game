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
  const blocked = [...world.spots.values()].filter(({ position: [x, , z] }) => nearest(x, z) <= 0.2);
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
  for (let x = -4; x <= 4; x += 0.1) kinds.add(world.groundKind(streetX(60) + x, 60));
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
    triangles += (mesh.geometry.index!.count / 3) * (mesh.count ?? 1);
    size += mesh.geometry.boundingSphere!.radius;
  });
  return { triangles, size };
}

test('geometry is finite and repeatable, and distant chunks switch to their coarse version', async () => {
  const gate = drawn(world, world.views.get('menu')!.position);
  expect(Number.isFinite(gate.size)).toBe(true);
  expect(gate.triangles).toBeLessThan(1_100_000);
  expect(drawn(world, [0, 2, 400]).triangles).toBeLessThan(gate.triangles * 0.8);
  const again = await build();
  expect(drawn(again, again.views.get('menu')!.position)).toEqual(gate);
}, 20_000);
