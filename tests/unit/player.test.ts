import { BoxGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three';
import { afterEach, describe, expect, it, test } from 'vitest';
import type { ColliderDesc, Motion, Snowfolk, Spot, Vec3, WorldBuild } from '../../src/contracts';
import { buildStreet, createContext, createStandingPip, outside } from '../../src/npc/testStreet';
import { createPhysics } from '../../src/physics';
import { FIXED_STEP } from '../../src/physics/world';
import { CameraOrbit, FollowCamera } from '../../src/player/camera';
import { SnowmanController } from '../../src/player/controller';
import lakeFacts from '../../src/world/facts/lake.json' with { type: 'json' };
import marketFacts from '../../src/world/facts/market.json' with { type: 'json' };
import { pier, shore } from '../../src/world/lakePlan';
import { LANE } from '../../src/world/lanePlan';
import type { Facts } from '../../src/world/outerFacts';
import { groundHeight, groundKind } from '../../src/world/terrain';

const box = (position: Vec3, halfSize: Vec3): ColliderDesc => ({ shape: 'box', position, halfSize });
const floor = box([0, -0.5, 0], [30, 0.5, 30]);
const cleanup: Array<() => void> = [];
const lake = lakeFacts as unknown as Pick<Facts, 'paths' | 'colliders'>;
const market = marketFacts as unknown as Pick<Facts, 'colliders'>;
let city: Promise<WorldBuild> | undefined;
const cityForPlayerTests = () => city ??= buildStreet();

afterEach(() => {
  for (const dispose of cleanup.splice(0).reverse()) dispose();
});

async function course(
  colliders: ColliderDesc[] = [floor],
  groundKind: WorldBuild['groundKind'] = () => 'snow',
  start: Vec3 = [0, 0, 0],
  extraSpots: readonly Spot[] = [],
  height?: WorldBuild['groundHeight'],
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
  for (const spot of extraSpots) spots.set(spot.id, spot);
  const player = new SnowmanController(physics, { groundKind, spots, groundHeight: height }, model, input);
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

  it('lets a tap clear a cat-yard crate and buffers the next jump after a soft fall', async () => {
    const crate = box([0, 0.36, 1], [0.46, 0.36, 0.46]);
    const cat: Spot = { id: 'parcel.cat', position: [0, 2.8, 1], facing: 0, district: 'lane' };
    const { player, input, advance } = await course([floor, crate], () => 'snow', [0, 0, 0], [cat]);
    input.moveZ = 1;
    input.jump = true;
    advance(27);
    input.moveZ = 0;
    advance(18);
    expect(player.motion.grounded).toBe(true);
    expect(player.position.y).toBeCloseTo(0.72, 1);

    player.teleport([1.5, 2.8, 1]);
    let fastestFall = 0;
    for (let frame = 0; frame < 60 && player.feet.y > 0.4; frame++) {
      advance(1);
      fastestFall = Math.max(fastestFall, -player.motion.verticalSpeed);
    }
    expect(fastestFall).toBeGreaterThan(4);
    expect(fastestFall).toBeLessThan(6.01);
    expect(player.motion.grounded).toBe(false);
    input.jump = true;
    advance(10);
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
    ice.advance(210);
    expect(ice.player.motion.speed).toBeLessThan(0.05);
  });

  it('carries forward momentum into a turn and can push back to brake', async () => {
    const { player, input, advance } = await course([floor], () => 'ice');
    input.moveZ = 1;
    advance(80);
    const before = player.position.clone();
    player.movementHeading = Math.PI / 2;
    advance(18);
    expect(player.position.x - before.x).toBeGreaterThan(0.2);
    expect(player.position.z - before.z).toBeGreaterThan(0.4);
    advance(62);
    input.moveZ = -1;
    advance(7);
    expect(player.motion.speed).toBeLessThan(0.4);
    advance(22);
    expect(Math.sin(player.heading)).toBeLessThan(-0.65);
  });

  it('walks from the market to the lake, follows the shore and returns via the ice and the jetty', async () => {
    const paths = new Map(lake.paths);
    const road = paths.get('market-to-lake')!;
    const ground = box([0, -0.5, -10], [110, 0.5, 140]);
    const { player, input, advance } = await course([
      ground, ...lake.colliders, ...market.colliders,
    ], groundKind, road[0], [], groundHeight);
    const go = (x: number, z: number) => {
      input.moveZ = 1;
      for (let frames = 0; frames < 720; frames++) {
        const dx = x - player.feet.x, dz = z - player.feet.z;
        if (Math.hypot(dx, dz) < 0.43) return;
        player.movementHeading = Math.atan2(dx, dz);
        advance(1);
      }
      expect.fail(`Blocked en route to ${x},${z} at ${player.feet.toArray()}`);
    };
    for (const [x, , z] of road.slice(1, -3)) go(x, z);
    // The snowy lane outside the railing leads to the first swan on the southern bank.
    for (let a = 100; a >= 60; a -= 5) go(...shore(a, 37));
    for (let a = 65; a <= 100; a += 5) go(...shore(a, 37));
    for (const [x, , z] of road.slice(-3)) go(x, z);
    expect(player.motion.skating).toBe(true);
    const ring = paths.get('lake-ring')!;
    for (const [x, , z] of [...ring.slice(12), ...ring.slice(1, 13)]) go(x, z);
    expect(player.motion.skating).toBe(true);
    const jetty = paths.get('lake-jetty')!;
    for (const [x, , z] of jetty.slice(1)) go(x, z);
    expect(player.motion.skating).toBe(false);
    expect(player.feet.y).toBeCloseTo(0.16, 1);
    go(...pier(0, 13));
    expect(player.motion.skating).toBe(true);
    for (const [x, , z] of [jetty[1], ...road.slice().reverse()]) go(x, z);
    expect(player.motion.skating).toBe(false);
  });

  it('walks the city loop from the square through the market, lake, hill and lane in both directions', async () => {
    const world = await cityForPlayerTests();
    const path = (id: string) => world.paths.get(id)!;
    const squareRing = [270, 300, 330, 0, 30, 60, 90].map((degrees): Vec3 => {
      const angle = degrees * Math.PI / 180;
      return [16.5 * Math.sin(angle), 0, 16.5 * Math.cos(angle)];
    });
    const plaza: readonly Vec3[] = [[-22, 0, 0], ...squareRing];
    const stair = path('lane-to-hill');
    const lakePath = path('lake-to-hill');
    const route: Vec3[] = [
      ...plaza,
      ...path('market-way').slice(2),
      ...[35, 30, 25].map((i) => path('market-ring')[i]),
      ...path('market-to-bram').slice(1, -1),
      ...path('market-to-lake'),
      [10, 0, -96], [-18, 0, -97], [-23, 0, -96],
      ...lakePath,
      ...stair.slice(11),
      ...stair.slice(0, -1).reverse(),
      ...LANE.slice(19, 21).reverse().map(([x, z, y]): Vec3 => [x, y, z]),
      ...path('lane-way').slice().reverse(),
    ];
    const { player, input, advance } = await course(
      [...world.colliders], world.groundKind, plaza[0], [], world.groundHeight,
    );
    function walkTo([x, y, z]: Vec3) {
      input.moveZ = 1;
      for (let frame = 0; frame < 1100; frame++) {
        const dx = x - player.feet.x, dz = z - player.feet.z;
        if (Math.hypot(dx, dz) < 0.38) {
          expect(Math.abs(player.feet.y - y), `ground height at ${x},${z}`).toBeLessThan(0.65);
          return;
        }
        player.movementHeading = Math.atan2(dx, dz);
        advance(1);
      }
      expect.fail(`Blocked en route to ${x},${z} at ${player.feet.toArray()}`);
    }

    for (const point of route.slice(1)) walkTo(point);
    for (const point of route.slice(0, -1).reverse()) walkTo(point);
  }, 120_000);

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

/** A course with Pip wearing something, and the follow camera behind them. */
async function followed(colliders: ColliderDesc[]) {
  const stage = await course(colliders);
  const material = new MeshStandardMaterial();
  material.customProgramCacheKey = () => 'test/pip';
  const body = new Mesh(new BoxGeometry(), material);
  stage.root.add(body);
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 600);
  const rig = new FollowCamera(camera, stage.player, stage.physics, new CameraOrbit(), stage.player.modelRoot);
  cleanup.push(() => rig.dispose());
  rig.snap();
  const head = () => new Vector3(stage.player.position.x, stage.player.position.y + 1, stage.player.position.z);
  /** Where Pip's head is in the picture: 0 is the middle, -1 the bottom edge. */
  const framed = () => {
    camera.updateMatrixWorld();
    return head().project(camera).y;
  };
  return { ...stage, camera, rig, body, material, head, framed };
}

describe('the camera with Pip close to a wall', () => {
  const wall = box([0, 2.5, -2.5], [8, 2.5, 0.15]);

  test.each([
    ['a jump on the spot', 0, 0, false],
    ['a running jump', 0, 1, true],
    ['a fall from high up', 3, 1, true],
  ] as const)('keeps all of Pip and some ground in the picture through %s', async (_name, height, forward, running) => {
    const { player, input, physics, camera, rig } = await followed([floor]);
    if (height) {
      player.teleport([0, height, 0]);
      rig.snap();
    }
    input.moveZ = forward;
    input.running = running;
    const point = new Vector3();
    const ahead = new Vector3();
    let lowest = Infinity;
    let highest = -Infinity;
    let last = camera.position.y;
    let fastest = 0;
    let landed = -1;
    let rebound = 0;
    for (let frame = 0; frame < 180; frame++) {
      if (!height && frame === 30) input.jump = input.jumpHeld = true;
      player.update(FIXED_STEP);
      physics.update(FIXED_STEP);
      const before = camera.position.y;
      rig.update(FIXED_STEP);
      camera.updateMatrixWorld();
      // The ground a little nearer the lens than Pip stands: the strip under them in the picture.
      camera.getWorldDirection(ahead).setY(0).normalize();
      point.copy(player.position).addScaledVector(ahead, -0.4).setY(0);
      // Far above it, the floor is out of sight until Pip is nearly down.
      if (!height || player.position.y < 0.6) lowest = Math.min(lowest, point.project(camera).y);
      lowest = Math.min(lowest, point.copy(player.position).project(camera).y);
      highest = Math.max(highest, point.copy(player.position).setY(player.position.y + 1.5).project(camera).y);
      fastest = Math.max(fastest, Math.abs(camera.position.y - before));
      if (landed < 0 && frame > 35 && player.motion.grounded && player.position.y < 0.05) landed = frame;
      // After the landing the camera comes to rest, without dipping and bobbing back.
      if (landed >= 0 && frame > landed) rebound = Math.max(rebound, camera.position.y - last);
      last = camera.position.y;
    }
    expect(landed).toBeGreaterThan(0);
    expect(lowest).toBeGreaterThan(-0.96);
    expect(highest).toBeLessThan(0.96);
    // Under a centimetre a frame: the boom's own small adjustments, not a bob.
    expect(rebound).toBeLessThan(0.01);
    // Never faster than Pip can fall.
    expect(fastest).toBeLessThan(0.25);
  });

  test('rises over their hat while they back into it, without a jump', async () => {
    const { player, input, physics, camera, rig, root, body, head } = await followed([floor, wall]);
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    const last = camera.position.clone();
    let worst = 0;
    let deepest = Infinity;
    input.moveZ = -1;
    for (let frame = 0; frame < 150; frame++) {
      player.update(FIXED_STEP);
      physics.update(FIXED_STEP);
      rig.update(FIXED_STEP);
      worst = Math.max(worst, camera.position.distanceTo(last));
      deepest = Math.min(deepest, camera.position.z);
      last.copy(camera.position);
    }
    expect(player.position.z).toBeLessThan(-1.85);
    expect(worst).toBeLessThan(0.25);
    expect(deepest).toBeGreaterThan(-2.25);
    // Over the hat, and still under the height of an awning.
    expect(camera.position.y).toBeGreaterThan(1.7);
    expect(camera.position.y).toBeLessThan(1.85);
    expect(camera.position.distanceTo(head())).toBeGreaterThan(0.6);
    // A wall straight behind gives neither shoulder an advantage.
    expect(camera.position.x).toBeCloseTo(player.position.x, 3);
    // Flat against it the hat is right under the lens: nothing else helps, so Pip is all but gone.
    expect(root.visible ? (body.material as MeshStandardMaterial).opacity : 0).toBeLessThan(0.3);

    // Standing there, the picture is still.
    input.moveZ = 0;
    for (let frame = 0; frame < 90; frame++) rig.update(FIXED_STEP);
    last.copy(camera.position);
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    expect(camera.position.distanceTo(last)).toBeLessThan(1e-4);
  });

  test('fades Pip out when something overhead leaves no way up, and brings them back', async () => {
    const behind = box([0, 2.5, -1.6], [8, 2.5, 0.15]);
    const { physics, camera, rig, root, body, material } = await followed([floor, behind]);
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    // With a little room behind and air above, rising is enough.
    expect(body.material).toBe(material);
    expect(camera.position.y).toBeGreaterThan(1.7);

    const removeCeiling = physics.addColliders([box([0, 1.8, 0], [3, 0.2, 3]), box([0, 2.5, -0.57], [8, 2.5, 0.15])]);
    let last = 1;
    let fastest = 0;
    for (let frame = 0; frame < 60; frame++) {
      rig.update(FIXED_STEP);
      const opacity = root.visible ? (body.material as MeshStandardMaterial).opacity : 0;
      fastest = Math.max(fastest, Math.abs(opacity - last));
      last = opacity;
    }
    expect(root.visible).toBe(false);
    // Softly: never more than a fraction of the way in one frame.
    expect(fastest).toBeLessThan(0.2);
    const worn = body.material as MeshStandardMaterial;
    expect(worn).not.toBe(material);
    expect(worn.transparent).toBe(true);
    expect(worn.customProgramCacheKey()).toBe('test/pip');
    expect(material.transparent).toBe(false);

    // Whoever takes the camera over finds Pip there.
    rig.setEnabled(false);
    expect(root.visible).toBe(true);
    expect(body.material).toBe(material);

    rig.setEnabled(true);
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    expect(root.visible).toBe(false);
    removeCeiling();
    for (let frame = 0; frame < 180; frame++) rig.update(FIXED_STEP);
    expect(root.visible).toBe(true);
    expect(body.material).toBe(material);
  });

  test('looks over the open shoulder beside a slanting wall, and Pip stays solid', async () => {
    // A long wall running back and to the right of Pip, passing 0.8 m from them.
    const slant: ColliderDesc = { shape: 'box', position: [0.95, 2.5, 0], halfSize: [0.15, 2.5, 8], rotationY: 0.5 };
    const { player, camera, rig, body, material, framed } = await followed([floor, slant]);
    for (let frame = 0; frame < 90; frame++) rig.update(FIXED_STEP);
    // Facing +Z, the camera is behind at -Z, and has moved away from the wall.
    expect(camera.position.x).toBeLessThan(player.position.x - 0.3);
    expect(body.material).toBe(material);
    expect(camera.position.y).toBeLessThan(1.9);
    expect(Math.abs(framed())).toBeLessThan(0.85);
  });

  test('stays level for a lamp post, which is no wall', async () => {
    const post: ColliderDesc = { shape: 'cylinder', position: [0, 1.5, -1.6], radius: 0.18, halfHeight: 1.5 };
    const { camera, rig } = await followed([floor, post]);
    for (let frame = 0; frame < 60; frame++) rig.update(FIXED_STEP);
    // The boom is shortened along its usual slope.
    expect(camera.position.z).toBeGreaterThan(-1.3);
    expect(camera.position.y).toBeCloseTo(1.1 - camera.position.z * Math.tan(0.21), 2);
  });

  test('keeps Pip in view beside the bakery door, and takes the corners gently as it turns', async () => {
    const world = await cityForPlayerTests();
    const { physics } = await createContext(world);
    cleanup.push(() => physics.dispose());
    const player = createStandingPip(-5.67, 88.24, 2.71);
    const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 600);
    const orbit = new CameraOrbit();
    const rig = new FollowCamera(camera, player, physics, orbit);
    rig.snap();
    const head = new Vector3(-5.67, 1, 88.24);
    // Clear of the hat, and under the bakery's awning.
    expect(camera.position.distanceTo(head)).toBeGreaterThan(0.75);
    expect(camera.position.y).toBeGreaterThan(1.65);
    expect(camera.position.y).toBeLessThan(1.85);
    camera.updateMatrixWorld();
    expect(Math.abs(head.clone().project(camera).y)).toBeLessThan(0.85);

    const last = camera.position.clone();
    let worst = 0;
    let closest = Infinity;
    for (let frame = 0; frame < 600; frame++) {
      orbit.yaw.snap(2.71 + (frame / 600) * Math.PI * 2);
      rig.update(FIXED_STEP);
      worst = Math.max(worst, camera.position.distanceTo(last));
      closest = Math.min(closest, outside(camera.position, world.colliders));
      last.copy(camera.position);
    }
    // One house corner still has to be stepped round at once.
    expect(worst).toBeLessThan(1);
    expect(closest).toBeGreaterThan(0.1);
  }, 90_000);
});
