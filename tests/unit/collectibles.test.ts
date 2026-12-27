import { Cylinder } from '@dimforge/rapier3d-compat';
import { Group, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { collectiblePlaces, touchesCollectible } from '../../src/activities/collectiblePlaces';
import type { Snowfolk } from '../../src/contracts';
import { buildStreet } from '../../src/npc/testStreet';
import { createPhysics } from '../../src/physics';
import { FIXED_STEP, STATIC_SOLIDS } from '../../src/physics/world';
import { SnowmanController } from '../../src/player/controller';
import { TOTALS } from '../../src/state/progress';

test('every city collectible is clear of solids and can be approached with Pip’s controller', async () => {
  const world = await buildStreet();
  const physics = await createPhysics();
  physics.addColliders(world.colliders);
  const model: Snowfolk = {
    root: new Group(), setMotion() {}, play() {}, setMood() {}, lookAt() {}, setLook() {}, update() {}, dispose() {},
  };
  const input = {
    moveX: 0, moveZ: 0, running: false, jumpHeld: false, jump: false,
    takeJump() {
      const jump = this.jump;
      this.jump = false;
      return jump;
    },
  };
  const player = new SnowmanController(physics, world, model, input);
  const places = collectiblePlaces(world);
  const ids = places.map(({ pickup }) => pickup.id);
  const expected = (kind: string, count: number) => Array.from({ length: count },
    (_, i) => `${kind}.${String(i + 1).padStart(2, '0')}`);
  expect(ids).toEqual([...expected('present', TOTALS.presents), ...expected('candy', TOTALS.candy)]);
  for (const district of ['row', 'square', 'market', 'lake', 'lane', 'hill']) {
    expect(new Set(places.filter((place) => place.district === district).map(({ pickup }) => pickup.kind)), district)
      .toEqual(new Set(['present', 'candy']));
  }
  const lakePath = places.filter(({ district, base: [x, , z] }) => district === 'lake' && x > 54 && z > -80);
  expect(new Set(lakePath.map(({ pickup }) => pickup.kind))).toEqual(new Set(['present', 'candy']));

  const down = new Vector3(0, -1, 0), origin = new Vector3();
  const rotation = { x: 0, y: 0, z: 0, w: 1 };
  const failures: string[] = [];
  try {
    physics.update(FIXED_STEP);
    for (const place of places) {
      const { pickup, base: [x, y, z], approach: [dx, dz, jump] } = place;
      for (const { id, position: [sx, , sz] } of world.spots.values()) {
        if (/^(npc\.|activity\.|parcel\.|clue\.|beacon\.|fragment\.|flame\.)|-door-/.test(id)
          && Math.hypot(sx - x, sz - z) < 1.55) failures.push(`${pickup.id} crowds ${id}`);
      }
      const isPresent = pickup.kind === 'present';
      // Enclose a full turn of the model, including its lean and both ends of the bob.
      const halfHeight = isPresent ? 0.39 : 0.71;
      const shape = new Cylinder(halfHeight, isPresent ? 0.44 : 0.51);
      origin.set(x, y + halfHeight - 0.075, z);
      if (physics.rapier.intersectionWithShape(origin, rotation, shape, STATIC_SOLIDS)) {
        failures.push(`${pickup.id} intersects a solid`);
      }

      const startX = x + dx, startZ = z + dz;
      origin.set(startX, world.groundHeight(startX, startZ) + 0.5, startZ);
      const ground = physics.raycast(origin, down, 1.15);
      if (!ground || !player.standClear(startX, ground.point.y, startZ)) {
        failures.push(`${pickup.id} has no free approach at ${startX.toFixed(2)}, ${startZ.toFixed(2)}`);
        continue;
      }
      const heading = Math.atan2(-dx, -dz);
      input.moveZ = 0;
      input.jump = input.jumpHeld = false;
      player.teleport([startX, ground.point.y, startZ], heading);
      for (let frame = 0; frame < 8; frame++) physics.update(FIXED_STEP);
      if (!player.motion.grounded || touchesCollectible(place, player.feet, player.capsuleHeight, player.capsuleRadius)) {
        failures.push(`${pickup.id} starts off the ground or already touching Pip`);
        continue;
      }

      input.moveZ = 1;
      let reached = false;
      for (let frame = 0; frame < 115; frame++) {
        if (jump && frame === 18) input.jump = input.jumpHeld = true;
        physics.update(FIXED_STEP);
        if (!touchesCollectible(place, player.feet, player.capsuleHeight, player.capsuleRadius)) continue;
        reached = !jump || !player.motion.grounded;
        break;
      }
      if (!reached) failures.push(`${pickup.id} cannot be reached from its approach (Pip ends at ${player.feet.toArray().map((n) => n.toFixed(2))})`);
    }
    expect(failures).toEqual([]);
  } finally {
    player.dispose();
    physics.dispose();
  }
}, 60_000);
