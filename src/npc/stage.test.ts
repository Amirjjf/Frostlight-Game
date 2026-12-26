/** The conversation camera among the real walls, posts and the Great Tree. */
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { PhysicsWorld, Snowfolk, WorldBuild } from '../contracts';
import { CameraOrbit, FollowCamera } from '../player/camera';
import { gameStore } from '../state';
import { dialogue } from './dialogue';
import { createNpcs, type SpeakerPlace } from './index';
import { createDialogueStage } from './stage';
import { buildStreet, createContext, createStandingPip, noInteractions, outside } from './testStreet';

// The whole town is made here, which takes longer than the usual limit on a busy machine.
vi.setConfig({ testTimeout: 30_000 });

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 90_000);

beforeEach(() => {
  vi.stubGlobal('document', { pointerLockElement: null });
  gameStore.setState({ phase: 'playing' });
});
afterEach(() => {
  dialogue.abandon();
  vi.unstubAllGlobals();
});

const pip = { lookAt() {}, play() {} } as unknown as Snowfolk;
const canvas = {} as HTMLCanvasElement;

describe('beside the walls of Gingerbread Row', () => {
  test('the lens stays out of every collider while talking to the baker, and after', async () => {
    const context = await createContext(world);
    const { camera, physics, events } = context;
    const player = createStandingPip(-5.67, 88.24, 2.71);
    const npcs = createNpcs(context, world, player, noInteractions);
    const orbit = new CameraOrbit();
    const rig = new FollowCamera(camera, player, physics, orbit);
    rig.snap();
    const stage = createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs });
    events.emit('interact', { id: 'npc.baker' });
    expect(npcs.speaker).not.toBeNull();

    let closest = Infinity;
    const frame = () => {
      npcs.update(1 / 60, 0);
      rig.update(1 / 60);
      stage.update(1 / 60, 0);
      closest = Math.min(closest, outside(camera.position, world.colliders));
    };
    for (let i = 0; i < 240; i++) frame();
    // About a metre is free at the usual angle, and the follow camera is up against Pip's hat: another angle
    // has to show them both.
    camera.updateMatrixWorld();
    const speaker = npcs.speaker!;
    for (const head of [new Vector3(speaker.x, speaker.height * 0.75, speaker.z), new Vector3(player.position.x, 1, player.position.z)]) {
      expect(camera.position.distanceTo(head)).toBeGreaterThan(1.5);
      const seen = head.project(camera);
      expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(0.9);
    }
    while (dialogue.store.getState().talk) dialogue.press();
    expect(npcs.speaker).toBeNull();
    for (let i = 0; i < 60; i++) frame();
    // Further than the near plane, so no wall is ever cut open.
    expect(closest).toBeGreaterThan(0.1);
    npcs.dispose();
    physics.dispose();
  });

  test('nor anywhere else along the street, from any side, going in and coming out', async () => {
    const context = await createContext(world);
    const { camera, physics } = context;
    const doors = [...world.spots.values()].filter((spot) => spot.id.startsWith('row-door-') || spot.id.startsWith('row-shop-'));
    expect(doors.length).toBeGreaterThan(4);
    let shots = 0;
    let closest = Infinity;
    for (const door of doors) {
      // A speaker standing before the door, and Pip around them.
      const sx = door.position[0] + Math.sin(door.facing) * 0.4;
      const sz = door.position[2] + Math.cos(door.facing) * 0.4;
      for (let angle = 0; angle < 8; angle++) {
        const x = sx + Math.sin((angle * Math.PI) / 4) * 1.1;
        const z = sz + Math.cos((angle * Math.PI) / 4) * 1.1;
        if (outside(new Vector3(x, 0.7, z), world.colliders) < 0.3) continue;
        const player = createStandingPip(x, z, angle);
        const rig = new FollowCamera(camera, player, physics, new CameraOrbit());
        const npcs: { speaker: SpeakerPlace | null } = { speaker: { x: sx, y: 0, z: sz, height: 1.4 } };
        const stage = createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs });
        rig.setEnabled(true);
        rig.snap();
        const before = camera.position.clone();
        // A follow camera already against something is the rig's business.
        if (outside(before, world.colliders) <= 0.1) continue;
        for (let i = 0; i < 100; i++) {
          if (i === 60) npcs.speaker = null;
          rig.update(1 / 60);
          stage.update(1 / 60, 0);
          closest = Math.min(closest, outside(camera.position, world.colliders));
          if (i === 59 && camera.position.distanceTo(before) > 1) shots++;
        }
      }
    }
    expect(closest).toBeGreaterThan(0.1);
    // The check means something only if many of these did move the camera.
    expect(shots).toBeGreaterThan(20);
    physics.dispose();
  });
});

/** A stage with a speaker who stands still, and the follow camera's picture at a chosen place. */
function staged(physics: PhysicsWorld, from: [number, number], speaker: SpeakerPlace, camera: Vector3) {
  const player = createStandingPip(...from);
  const view = createContextCamera(camera);
  const rig = { setEnabled() {}, snap() {}, applySettings() {}, update() {}, dispose() {} };
  const npcs = { speaker };
  const stage = createDialogueStage({ camera: view, canvas, player, rig, pip, physics, npcs });
  return { stage, camera: view, player, npcs };
}

function createContextCamera(at: Vector3) {
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 600);
  camera.position.copy(at);
  return camera;
}

describe('under the Great Tree', () => {
  const mayor: SpeakerPlace = { x: 1.9, y: 0, z: 6.7, height: 1.55 };

  test.each([
    ['from behind Pip', 1.9, 8.15],
    ['from beside Pip', 0.42, 6.99],
  ])('%s, the camera takes the side away from the tree even when the other is nearer', async (_name, x, z) => {
    const context = await createContext(world);
    const middle = new Vector3((x + mayor.x) / 2, 0, (z + mayor.z) / 2);
    // The follow camera is on the tree's side, which used to decide it.
    for (const bias of [new Vector3(-3, 2, -1), new Vector3(-1, 2, -3), new Vector3(3, 2, -1)]) {
      const { stage, camera } = staged(context.physics, [x, z], mayor, middle.clone().add(bias));
      for (let i = 0; i < 90; i++) stage.update(1 / 60, 0);
      const mirrored = mirror(camera.position, middle, new Vector3(mayor.x - x, 0, mayor.z - z).normalize());
      expect(Math.hypot(camera.position.x, camera.position.z)).toBeGreaterThan(Math.hypot(mirrored.x, mirrored.z));
    }
    context.physics.dispose();
  });
});

/** The mayor's standing places, with Pip arriving from the Row and from either side. */
test.each([
  [2.3, 2.3, 10.2],
  [-2.3, -2.3, 10.2],
  [2.3, 0.85, 8.9],
  [-2.3, -3.75, 8.9],
])('talking to the mayor at x %s, the lens ends clear of the Great Tree (Pip at %s, %s)', async (at, x, z) => {
  const context = await createContext(world);
  const { stage, camera } = staged(context.physics, [x, z], { x: at, y: 0, z: 8.75, height: 1.55 }, new Vector3(x, 2.2, z + 4));
  for (let i = 0; i < 90; i++) stage.update(1 / 60, 0);
  expect(Math.hypot(camera.position.x, camera.position.z)).toBeGreaterThan(8.8);
  context.physics.dispose();
});

/** The same place on the other side of the line between the two. */
function mirror(point: Vector3, middle: Vector3, axis: Vector3): Vector3 {
  const offset = point.clone().sub(middle).setY(0);
  const along = axis.clone().multiplyScalar(offset.dot(axis));
  return middle.clone().add(along.multiplyScalar(2).sub(offset));
}

describe('with no room on either side', () => {
  /** Walls 0.6 m from whatever asks. */
  const cramped: PhysicsWorld = {
    raycast: (from, direction) => ({ point: from.clone().addScaledVector(direction, 0.6), normal: direction.clone().negate(), distance: 0.6 }),
    addColliders: () => () => {},
    addTrigger: () => () => {},
    update() {},
    dispose() {},
  };

  test('the follow camera keeps the picture it had', () => {
    const at = new Vector3(40, 2.1, 44);
    const { stage, camera } = staged(cramped, [40, 40], { x: 40, y: 0, z: 38.8, height: 1.4 }, at);
    for (let i = 0; i < 90; i++) {
      stage.update(1 / 60, 0);
      expect(camera.position.distanceTo(at)).toBeLessThan(1e-6);
    }
    expect(camera.fov).toBe(50);
  });
});
