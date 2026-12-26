/** The Christmas shop as a place to be in: full to the ceiling, yet with room for Pip and the camera, and within its budget. */
import { InstancedMesh, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { InteriorBuild } from '../../contracts';
import { keepInside } from '../../interiors';
import { createPhysics } from '../../physics';
import { CameraOrbit, FollowCamera } from '../../player/camera';
import { christmasRoom } from './christmas';
import { nearest, RADIUS, reachable, roomInput } from './testing';

const X = 440;
let room: InteriorBuild;
let physics: Awaited<ReturnType<typeof createPhysics>>;
let ways: ReturnType<typeof reachable>;
beforeAll(async () => {
  room = christmasRoom(roomInput());
  ways = reachable(room);
  physics = await createPhysics();
  physics.addColliders(room.colliders);
}, 30_000);
afterAll(() => physics.dispose());

const near = ([px, , pz]: readonly [number, number, number], distance: number) => {
  for (let a = 0; a < Math.PI * 2; a += 0.1) if (ways.has(px + Math.sin(a) * distance, pz + Math.cos(a) * distance)) return true;
  return false;
};

describe('walking about', () => {
  test('entry, exit, host and fire are inside, and whoever stands there stands free', () => {
    const { min, max } = room.bounds;
    for (const [x, , z] of [room.entry, room.exit, room.host.position, room.fire!]) {
      expect(x).toBeGreaterThan(min[0]);
      expect(x).toBeLessThan(max[0]);
      expect(z).toBeGreaterThan(min[1]);
      expect(z).toBeLessThan(max[1]);
    }
    expect(nearest(room, room.entry[0], room.entry[2])).toBeGreaterThan(0.8);
    expect(nearest(room, room.host.position[0], room.host.position[2])).toBeGreaterThan(0.42);
    expect(nearest(room, room.exit[0], room.exit[2] - 0.3)).toBeGreaterThan(RADIUS);
    expect(max[1] - room.entry[2]).toBeGreaterThanOrEqual(2.6);
  });

  test('ways lead to the door, the fire, the shopkeeper, and everything worth a closer look', () => {
    expect(ways.has(room.exit[0], room.exit[2] - 0.35)).toBe(true);
    expect(near(room.fire!, 1.5), 'a warm place at the fire').toBe(true);
    // Over the counter, within the distance at which people talk.
    expect(near(room.host.position, 1.6), 'before the counter').toBe(true);
    for (const [what, x, z] of [['horse', -0.62, -2.62], ['tree', 0.98, -2.12], ['globe', 2.33, 0.18], ['music box', 3.0, 2.62], ['toys', -3.6, 2.36], ['chair', -3.3, -0.12]] as const) expect(near([X + x, 0, z], 1.3), what).toBe(true);
  });

  test('no corner is open but cut off, where Pip could be shut in', () => {
    expect(ways.cutOff).toEqual([]);
    expect(ways.area).toBeGreaterThan(9);
  });

  test('three metres by three are free in the middle', () => {
    for (let x = -1.6; x <= 1.4; x += 0.1) for (let z = -0.6; z <= 2.4; z += 0.1) expect(nearest(room, X + x, z), `${x.toFixed(1)} ${z.toFixed(1)}`).toBeGreaterThan(0);
  });
});

describe('the camera behind Pip', () => {
  const spots: [string, number, number][] = [
    ['the entry', 0, 1.0], ['the doorway', 0, 2.95], ['the middle', 0, 0], ['at the fire', -1.5, -1.15], ['by the horse', -0.4, -1.5], ['by the tree', 0.5, -0.6],
    ['before the counter', 1.55, -0.6], ['by the great globe', 1.64, 0.5], ['by the music box', 2.2, 2.1], ['by the toys', -2.7, 2.2], ['by the chair', -2.3, 0.1],
  ];

  test.each(spots)('has room, and sees Pip and the floor: %s', (_, dx, z) => {
    const x = X + dx;
    expect(nearest(room, x, z), 'a place to stand').toBeGreaterThan(RADIUS - 0.02);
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

describe('light, cost and life', () => {
  test('is lit by six to eight lamps that never go out, all inside', () => {
    expect(room.lamps.length).toBeGreaterThanOrEqual(6);
    expect(room.lamps.length).toBeLessThanOrEqual(8);
    for (const lamp of room.lamps) {
      expect(lamp.alwaysOn).toBe(true);
      expect(Math.abs(lamp.position[0] - X)).toBeLessThan(4);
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
    // Shelves are full of instances, and the city is not drawn while Pip is inside.
    expect(triangles).toBeLessThanOrEqual(950_000);
  });

  test('has a fire that is called fire, a train that stays on its board, a horse that rocks and a dancer that turns', () => {
    expect(room.root.getObjectByName('fire')!.children.length).toBeGreaterThanOrEqual(2);
    const cars = Array.from({ length: 6 }, (_, i) => room.root.getObjectByName(`train ${i}`)!), rocker = room.root.getObjectByName('rocking horse')!.children[0]!, dancer = room.root.getObjectByName('dancer')!;
    room.update(0.016, 1);
    const before = [cars[0]!.position.x, rocker.rotation.x, dancer.rotation.y];
    room.update(0.016, 1.4);
    expect([cars[0]!.position.x, rocker.rotation.x, dancer.rotation.y].every((value, i) => value !== before[i])).toBe(true);
    for (let time = 0; time < 80; time += 1.7) {
      room.update(0.016, time);
      for (const [i, car] of cars.entries()) {
        expect(Math.abs(car.position.x), `car ${i} at ${time}`).toBeLessThan(3.85);
        expect(Math.abs(car.position.z), `car ${i} at ${time}`).toBeLessThan(3.45);
        // No car runs into the next one.
        if (i) expect(car.position.distanceTo(cars[i - 1]!.position), `car ${i} at ${time}`).toBeGreaterThan(0.36);
      }
    }
  });

  test('offers the two pictures the review asks for', () => {
    expect([...room.views.keys()]).toEqual(['christmas-inside', 'christmas-fire']);
  });
});
