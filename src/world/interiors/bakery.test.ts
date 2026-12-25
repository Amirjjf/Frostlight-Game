/** The bakery as a place to be in: nothing in the way, nothing to get stuck in, room for the camera, and its budget. */
import { InstancedMesh, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { ColliderDesc, InteriorBuild } from '../../contracts';
import { createRandom } from '../../core/random';
import { keepInside } from '../../interiors';
import { createPhysics } from '../../physics';
import { CameraOrbit, FollowCamera } from '../../player/camera';
import { bakeryRoom } from './bakery';

/** Pip's body, and how high a step Pip walks over. */
const RADIUS = 0.39;
const HEAD = 1.3;
const CELL = 0.05;

const material = new MeshBasicMaterial();
let room: InteriorBuild;
let physics: Awaited<ReturnType<typeof createPhysics>>;
beforeAll(async () => {
  room = bakeryRoom({
    quality: 'high', random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
  physics = await createPhysics();
  physics.addColliders(room.colliders);
}, 30_000);
afterAll(() => physics.dispose());

/** Distance over the floor from a point to a collider that stands in a snowman's way, negative inside. */
function clearance(collider: ColliderDesc, x: number, z: number): number {
  if (collider.shape === 'mesh') return Infinity;
  const [cx, cy, cz] = collider.position, tall = collider.shape === 'box' ? collider.halfSize[1] : collider.halfHeight;
  if (cy + tall < 0.05 || cy - tall > HEAD) return Infinity;
  const dx = x - cx, dz = z - cz;
  if (collider.shape === 'cylinder') return Math.hypot(dx, dz) - collider.radius;
  const a = collider.rotationY ?? 0;
  const lx = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - collider.halfSize[0], lz = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - collider.halfSize[2];
  return lx > 0 || lz > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz);
}
const nearest = (x: number, z: number) => Math.min(...room.colliders.map((collider) => clearance(collider, x, z)));

/** Every place Pip can walk to from the entry, as cells of the floor. */
function reachable(): { has(x: number, z: number): boolean; open: number; count: number } {
  const { min, max } = room.bounds, nx = Math.round((max[0] - min[0]) / CELL) + 1, nz = Math.round((max[1] - min[1]) / CELL) + 1;
  const free = new Uint8Array(nx * nz);
  let open = 0;
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (nearest(min[0] + i * CELL, min[1] + k * CELL) > RADIUS) { free[k * nx + i] = 1; open++; }
  const cell = (x: number, z: number) => Math.round((z - min[1]) / CELL) * nx + Math.round((x - min[0]) / CELL);
  const seen = new Uint8Array(nx * nz), queue = [cell(room.entry[0], room.entry[2])];
  seen[queue[0]!] = 1;
  let count = 0;
  while (queue.length) {
    const at = queue.pop()!;
    count++;
    for (const next of [at - 1, at + 1, at - nx, at + nx]) if (free[next] && !seen[next]) { seen[next] = 1; queue.push(next); }
  }
  return { has: (x, z) => seen[cell(x, z)] === 1, open, count };
}

describe('walking about', () => {
  test('entry, exit, host and fire are inside, and whoever stands there stands free', () => {
    const { min, max } = room.bounds;
    for (const [x, , z] of [room.entry, room.exit, room.host.position, room.fire!]) {
      expect(x).toBeGreaterThan(min[0]);
      expect(x).toBeLessThan(max[0]);
      expect(z).toBeGreaterThan(min[1]);
      expect(z).toBeLessThan(max[1]);
    }
    expect(nearest(room.entry[0], room.entry[2])).toBeGreaterThan(0.8);
    expect(nearest(room.host.position[0], room.host.position[2])).toBeGreaterThan(0.42);
    // The exit is a point at the door. Pip stands before it.
    expect(nearest(room.exit[0], room.exit[2] - 0.3)).toBeGreaterThan(RADIUS);
    expect(max[1] - room.entry[2]).toBeGreaterThanOrEqual(2.6);
  });

  test('ways lead from the entry to the door, the fire and the baker', () => {
    const ways = reachable();
    expect(ways.has(room.exit[0], room.exit[2] - 0.35)).toBe(true);
    const near = ([px, , pz]: readonly [number, number, number], distance: number) => {
      for (let a = 0; a < Math.PI * 2; a += 0.1) if (ways.has(px + Math.sin(a) * distance, pz + Math.cos(a) * distance)) return true;
      return false;
    };
    expect(near(room.fire!, 1.5), 'a warm place at the fire').toBe(true);
    expect(near(room.host.position, 1), 'beside the baker').toBe(true);
    // Straight on as well, not only round about.
    for (const [x, z] of [[400.35, -1.0], [401.6, -1.15]] as const) {
      for (let t = 0; t <= 1; t += 0.05) expect(nearest(400 + (x - 400) * t, 0.8 + (z - 0.8) * t), `${x} at ${t.toFixed(2)}`).toBeGreaterThan(RADIUS);
    }
  });

  test('no corner is open but cut off, where Pip could be shut in', () => {
    const ways = reachable();
    expect(ways.open - ways.count).toBe(0);
    expect(ways.count * CELL * CELL).toBeGreaterThan(9);
  });

  test('three metres by three are free in the middle', () => {
    for (let x = -1.5; x <= 1.5; x += 0.1) for (let z = -0.7; z <= 2.3; z += 0.1) expect(nearest(400 + x, z), `${x.toFixed(1)} ${z.toFixed(1)}`).toBeGreaterThan(0);
  });
});

describe('the camera behind Pip', () => {
  const spots: [string, number, number][] = [
    ['the entry', 400, 0.8], ['the doorway', 400, 2.95], ['the middle', 400, 0], ['at the fire', 401.7, -1.2], ['beside the baker', 400.1, -1.5],
    ['by the dough table', 397.5, 0.9], ['at the counter', 397.6, -0.5], ['by the chair', 402.2, -0.3], ['by the dresser', 403.1, 1.7], ['right of the door', 403.5, 2.95], ['left of the door', 397.9, 2.6],
  ];

  test.each(spots)('has room, and sees Pip and the floor: %s', (_, x, z) => {
    expect(nearest(x, z), 'a place to stand').toBeGreaterThan(RADIUS - 0.02);
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 100), position = new Vector3(x, 0, z);
    const player = { position, heading: 0, motion: { speed: 0, grounded: true, stride: 0 } };
    const rig = new FollowCamera(camera, player as unknown as ConstructorParameters<typeof FollowCamera>[1], physics, new CameraOrbit());
    rig.setInterior(room);
    for (let turn = 0; turn < 8; turn++) {
      player.heading = (turn / 8) * Math.PI * 2;
      rig.snap();
      for (let i = 0; i < 30; i++) rig.update(1 / 30, 0);
      keepInside(camera, room);
      camera.updateMatrixWorld();
      expect(camera.position.distanceTo(new Vector3(x, 0.8, z)), `turn ${turn}`).toBeGreaterThan(1.1);
      for (const height of [0, 0.75, 1.35]) {
        const seen = new Vector3(x, height, z).project(camera);
        expect(Math.max(Math.abs(seen.x), Math.abs(seen.y)), `turn ${turn} height ${height}`).toBeLessThan(1);
      }
    }
  });
});

describe('light and cost', () => {
  test('is lit by six to eight lamps that never go out, all inside', () => {
    expect(room.lamps.length).toBeGreaterThanOrEqual(6);
    expect(room.lamps.length).toBeLessThanOrEqual(8);
    for (const lamp of room.lamps) {
      expect(lamp.alwaysOn).toBe(true);
      expect(Math.abs(lamp.position[0] - 400)).toBeLessThan(4);
      expect(Math.abs(lamp.position[2])).toBeLessThan(3.4);
      // The director treats this range as the spill of a shop window.
      expect(lamp.range).not.toBe(5.5);
    }
  });

  test('stays within its share of draw calls and triangles, with sound numbers', () => {
    let calls = 0, triangles = 0;
    room.root.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      const { index, attributes } = part.geometry;
      calls++;
      triangles += ((index?.count ?? attributes.position!.count) / 3) * (part instanceof InstancedMesh ? part.count : 1);
      expect((attributes.position!.array as Float32Array).every(Number.isFinite), part.name).toBe(true);
    });
    expect(calls).toBeLessThanOrEqual(180);
    expect(triangles).toBeLessThanOrEqual(600_000);
  });

  test('has a fire that is called fire, and moves without making anything new', () => {
    const fire = room.root.getObjectByName('fire')!;
    expect(fire.children.length).toBeGreaterThanOrEqual(2);
    const cat = room.root.getObjectByName('cat')!, bob = room.root.getObjectByName('pendulum')!;
    room.update(0.016, 1);
    const before = [cat.scale.y, bob.rotation.z];
    room.update(0.016, 1.4);
    expect(cat.scale.y).not.toBe(before[0]);
    expect(bob.rotation.z).not.toBe(before[1]);
  });

  test('offers the two pictures the review asks for', () => {
    expect([...room.views.keys()]).toEqual(['bakery-inside', 'bakery-fire']);
  });
});
