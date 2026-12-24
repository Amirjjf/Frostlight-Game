import { Group, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import type { ColliderDesc, Motion, Snowfolk, Spot, Vec3, WorldBuild } from '../../src/contracts';
import { createPhysics } from '../../src/physics';
import { FIXED_STEP } from '../../src/physics/world';
import { CameraOrbit, FollowCamera } from '../../src/player/camera';
import { SnowmanController } from '../../src/player/controller';

const box = (position: Vec3, halfSize: Vec3): ColliderDesc => ({ shape: 'box', position, halfSize });
const floor = box([0, -0.5, 0], [30, 0.5, 30]);
const cleanup: Array<() => void> = [];

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose();
});

async function course(
  colliders: ColliderDesc[] = [floor],
  groundKind: WorldBuild['groundKind'] = () => 'snow',
  start: Vec3 = [0, 0, 0],
) {
  const physics = await createPhysics();
  cleanup.push(() => physics.dispose());
  const removeColliders = physics.addColliders(colliders);
  const root = new Group();
  let animationMotion: Motion | undefined;
  const model: Snowfolk = {
    root, setMotion: (motion) => { animationMotion = { ...motion }; },
    play() {}, setMood() {}, lookAt() {}, setLook() {}, update() {}, dispose() {},
  };
  const input = {
    moveX: 0, moveZ: 0, running: false, jumpHeld: false, jump: false,
    takeJump() {
      const pressed = this.jump;
      this.jump = false;
      return pressed;
    },
  };
  const spots = new Map<string, Spot>([['start', { id: 'start', position: start, facing: 0, district: 'row' }]]);
  const player = new SnowmanController(physics, { groundKind, spots }, model, input);
  cleanup.push(() => player.dispose());
  const advance = (frames: number, dt = FIXED_STEP) => {
    for (let frame = 0; frame < frames; frame++) {
      player.update(dt);
      physics.update(dt);
    }
  };
  advance(6);
  return { physics, player, input, advance, root, animation: () => animationMotion, removeColliders };
}

function ramp(rise: number, run: number): ColliderDesc {
  return {
    shape: 'mesh',
    vertices: new Float32Array([-3, 0, 1, 3, 0, 1, -3, rise, run + 1, 3, rise, run + 1]),
    indices: new Uint32Array([0, 2, 1, 1, 2, 3]),
  };
}

describe('fixed-step snowman controller', () => {
  it('walks and runs at the target speeds with normalized camera-relative input', async () => {
    const { player, input, advance, root, animation } = await course();
    player.movementHeading = Math.PI;
    input.moveZ = 1;
    input.moveX = 1;
    advance(1);
    expect(player.motion.speed).toBeLessThan(1);
    advance(59);
    expect(player.motion.speed).toBeCloseTo(2.6, 2);
    expect(player.position.x).toBeGreaterThan(1);
    expect(player.position.z).toBeLessThan(-1);
    input.running = true;
    advance(60);
    expect(player.motion.speed).toBeCloseTo(5.4, 2);
    expect(player.heading).toBeCloseTo(3 * Math.PI / 4, 2);
    expect(root.position).toEqual(player.position);
    expect(root.rotation.y).toBe(player.heading);
    expect(animation()).toEqual(player.motion);
    input.moveX = 0;
    input.moveZ = 0;
    advance(1);
    expect(player.motion.speed).toBeGreaterThan(3);
    advance(30);
    expect(player.motion.speed).toBeLessThan(0.01);
  });

  it('interpolates between fixed poses and produces the same physics at 60 and 120 fps', async () => {
    const regular = await course();
    const fast = await course();
    const stalled = await course();
    regular.input.moveZ = fast.input.moveZ = stalled.input.moveZ = 1;
    regular.advance(60);
    fast.advance(120, FIXED_STEP / 2);
    stalled.advance(10, 0.1);
    expect(fast.player.position.z).toBeCloseTo(regular.player.position.z, 7);
    expect(stalled.player.position.z).toBeCloseTo(regular.player.position.z, 7);
    fast.advance(1, FIXED_STEP / 2);
    expect(fast.player.position.z).toBeGreaterThan(regular.player.position.z);
    expect(fast.player.position.z).toBeLessThan(regular.player.feet.z);
    fast.player.setEnabled(false);
    const stopped = fast.player.position.clone();
    fast.advance(30);
    expect(fast.player.position).toEqual(stopped);
  });

  it('jumps about 1.1 m and releasing Space shortens the jump', async () => {
    const { player, input, advance } = await course();
    const measureJump = (releaseAfter: number) => {
      input.jump = input.jumpHeld = true;
      const launchY = player.position.y;
      let apex = launchY;
      for (let frame = 0; frame < 70; frame++) {
        if (frame === releaseAfter) input.jumpHeld = false;
        advance(1);
        apex = Math.max(apex, player.position.y);
      }
      expect(player.motion.grounded).toBe(true);
      return apex - launchY;
    };
    const high = measureJump(50);
    const low = measureJump(4);
    expect(high).toBeCloseTo(1.1, 1);
    expect(low).toBeGreaterThan(0.35);
    expect(low).toBeLessThan(high - 0.2);
  });

  it('honors coyote time after leaving an edge and buffers a jump before landing', async () => {
    const { player, input, advance } = await course([box([0, -0.5, -0.65], [8, 0.5, 1.35])]);
    input.moveZ = 1;
    for (let frame = 0; frame < 60 && player.motion.grounded; frame++) advance(1);
    expect(player.motion.grounded).toBe(false);
    advance(2);
    input.jump = input.jumpHeld = true;
    advance(3);
    expect(player.motion.verticalSpeed).toBeGreaterThan(4);

    input.moveZ = 0;
    input.jumpHeld = false;
    player.teleport([0, 0.36, 0]);
    advance(8);
    expect(player.motion.grounded).toBe(false);
    input.jump = input.jumpHeld = true;
    advance(11);
    expect(player.motion.verticalSpeed).toBeGreaterThan(3);
  });

  it('steps up a 0.35 m curb and snaps onto the descending curb', async () => {
    const { player, input, advance } = await course([floor, box([0, 0.175, 2], [3, 0.175, 0.8])]);
    input.moveZ = 1;
    advance(58);
    expect(player.position.z).toBeGreaterThan(1.5);
    expect(player.position.y).toBeCloseTo(0.35, 1);
    expect(player.motion.grounded).toBe(true);
    advance(42);
    expect(player.position.z).toBeGreaterThan(3.2);
    expect(player.position.y).toBeCloseTo(0, 1);
    expect(player.motion.grounded).toBe(true);
  });

  it('cannot climb a taller ledge without jumping', async () => {
    const { player, input, advance } = await course([floor, box([0, 0.275, 2], [3, 0.275, 0.8])]);
    input.moveZ = 1;
    advance(100);
    expect(player.position.y).toBeLessThan(0.06);
    expect(player.position.z).toBeLessThan(0.9);
  });

  it('climbs a 45-degree slope and cannot walk up a steeper face', async () => {
    const walkable = await course([floor, ramp(3, 3)]);
    walkable.input.moveZ = 1;
    walkable.advance(95);
    expect(walkable.player.position.y).toBeGreaterThan(1);
    expect(walkable.player.motion.grounded).toBe(true);

    const steep = await course([floor, ramp(5, 2)]);
    steep.input.moveZ = 1;
    steep.advance(95);
    expect(steep.player.position.y).toBeLessThan(0.15);
  });

  it('slides along a wall without passing through it', async () => {
    const { player, input, advance } = await course([floor, box([0, 1, 1.5], [12, 1, 0.15])]);
    input.moveX = 1;
    input.moveZ = 1;
    advance(100);
    expect(player.position.z).toBeLessThan(1.01);
    expect(player.position.z).toBeGreaterThan(0.85);
    expect(player.position.x).toBeLessThan(-2.6);
    expect(player.motion.speed).toBeGreaterThan(1.6);
  });

  it('retains more speed on ice after releasing movement', async () => {
    const ice = await course([floor], () => 'ice');
    const snow = await course();
    ice.input.moveZ = snow.input.moveZ = 1;
    ice.advance(120);
    snow.advance(120);
    ice.input.moveZ = snow.input.moveZ = 0;
    ice.advance(30);
    snow.advance(30);
    expect(ice.player.motion.skating).toBe(true);
    expect(snow.player.motion.skating).toBe(false);
    expect(ice.player.motion.speed).toBeGreaterThan(1.5);
    expect(snow.player.motion.speed).toBeLessThan(0.01);
  });

  it('recovers at the start without interpolating from below the world', async () => {
    const { player, advance } = await course([box([2, -0.5, 3], [3, 0.5, 3])], () => 'snow', [2, 0, 3]);
    player.teleport([12, 0, 0], Math.PI);
    advance(130);
    expect(player.position.x).toBeCloseTo(2, 4);
    expect(player.position.y).toBeCloseTo(0, 1);
    expect(player.position.z).toBeCloseTo(3, 4);
    expect(player.heading).toBe(0);
    expect(player.motion.grounded).toBe(true);
  });
});

describe('world queries and camera', () => {
  it('raycasts the static world, including newly added colliders, and removes batches and triggers', async () => {
    const { physics, player, advance } = await course();
    const remove = physics.addColliders([
      { shape: 'cylinder', position: [1, 1, 0], radius: 0.4, halfHeight: 1 },
      { shape: 'box', position: [4, 1, 0], halfSize: [1, 1, 0.2], rotationY: Math.PI / 2 },
    ]);
    const from = new Vector3(-2, 1, 0);
    const direction = new Vector3(3, 0, 0);
    const hit = physics.raycast(from, direction, 8);
    expect(hit?.distance).toBeCloseTo(2.6);
    expect(hit?.point.x).toBeCloseTo(0.6);
    expect(hit?.normal.x).toBeCloseTo(-1);
    remove();
    remove();
    expect(physics.raycast(from, direction, 8)).toBeNull();

    const changes: boolean[] = [];
    const removeTrigger = physics.addTrigger([0, 1.35, 0], 0.2, (inside) => changes.push(inside));
    advance(2);
    player.teleport([2, 0, 0]);
    advance(2);
    expect(changes).toEqual([true, false]);
    removeTrigger();
    player.teleport([0, 0, 0]);
    advance(2);
    expect(changes).toEqual([true, false]);
  });

  it('keeps the camera sphere clear of a wall and extends slowly when it is removed', async () => {
    const { physics, player } = await course();
    const removeWall = physics.addColliders([box([0, 1.5, -2], [3, 1.5, 0.15])]);
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 600);
    const rig = new FollowCamera(camera, player, physics, new CameraOrbit());
    rig.snap();
    const clipped = camera.position.z;
    expect(clipped).toBeGreaterThan(-1.59);
    expect(clipped).toBeLessThan(-1.4);
    removeWall();
    rig.update(FIXED_STEP);
    expect(camera.position.z).toBeLessThan(clipped);
    expect(camera.position.z).toBeGreaterThan(clipped - 0.1);
    for (let frame = 0; frame < 120; frame++) rig.update(FIXED_STEP);
    expect(camera.position.z).toBeCloseTo(-4.6 * Math.cos(0.21), 2);

    player.motion.speed = 5.4;
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    expect(camera.fov).toBeGreaterThan(53);
    rig.applySettings({ quality: 'high', mouseSensitivity: 1, invertY: false, reducedMotion: true });
    rig.update(FIXED_STEP);
    expect(camera.fov).toBe(50);
  });
});
