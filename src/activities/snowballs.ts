import { MeshBasicMaterial, Quaternion, Raycaster, SphereGeometry, Vector2, Vector3 } from 'three';
import type { Camera } from 'three';
import type { GameEvents, Player, System, WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import type { ActivityContext } from './activity';
import {
  flightPoint, SNOWBALL_GRAVITY, SNOWBALL_RADIUS, SnowballFlight, snowballImpact,
  type SnowballCast, type SnowballImpact, type SnowballTarget,
} from './ballistics';
import { ActivityProps } from './props';
import { SnowballEffects } from './snowballEffects';
import { packedBall, SnowBatch } from './snowballMeshes';

const POOL_SIZE = 12;
const GUIDE_SIZE = 22;
const SPEED = 14.5;
const WIND_UP = 0.167;
const RELEASE = 0.073;
const STROKE = 0.146;
const RECOVER = 0.33;
const IDENTITY = new Quaternion();
const smooth = (t: number) => t * t * (3 - 2 * t);

export interface SnowballThrowing extends System {
  start(): void;
  stop(): void;
  replay(): void;
  addTarget(target: SnowballTarget): () => void;
  /** Clear stray shots before starting or changing a range round. */
  clear(): void;
}

export type { SnowballCast, SnowballTarget };

export interface SnowballOptions extends Partial<Pick<WorldBuild, 'groundHeight' | 'groundKind'>> {
  canvas: HTMLCanvasElement;
  camera: Camera;
  player: Pick<Player, 'position' | 'heading'> & {
    readonly riding?: object | null;
    readonly isHeld?: boolean;
    setSnowballRangeThrower?(thrower: SnowballThrowing | null): void;
    poseSnowball?(heading: number, weight: number, stroke: number, dt: number): void;
    snowballHand?(out: Vector3, predictRelease?: boolean): boolean;
    snowballContact?: SnowballCast;
  };
  /** If supplied, share the live player's stationary hold gesture outside pointer lock. */
  aimingFreely?(): boolean;
  castStatic: SnowballCast;
  random?(): number;
  onThrow?(): void;
  onHit?(hit: GameEvents['snowball:hit']): void;
}

/** Update after the player, camera and moving range targets. Static sweeps should ignore Pip. */
export function createSnowballThrowing(context: ActivityContext, options: SnowballOptions): SnowballThrowing {
  const { canvas, camera, player } = options;
  const document = canvas.ownerDocument;
  const window = document.defaultView!;
  const props = new ActivityProps(context.scene);
  props.root.name = 'Pip snowballs';
  const random = options.random ?? createRandom(1224)('snowball-impact');
  const tumbleRandom = createRandom(random() * 0x100000000)('snowball tumble');
  const effects = new SnowballEffects(context, props, random, options);
  const targets: SnowballTarget[] = [];
  const cast: SnowballCast = (from, direction, distance, radius, normal, point) => {
    const contact = options.castStatic(from, direction, distance, radius, normal, point);
    // Older callers supply a distance-only sweep. Recover its detail on
    // contact from the same world the live player moves in.
    if (contact < distance && normal && normal.lengthSq() === 0) {
      player.snowballContact?.(from, direction, distance, radius, normal, point);
    }
    return contact;
  };
  const flight = new SnowballFlight(POOL_SIZE, targets, cast, impact);
  const balls = new SnowBatch(props, 'Packed snowballs', POOL_SIZE * 2 + 1, props.geometry(packedBall(SNOWBALL_RADIUS)),
    effects.packed);
  balls.mesh.receiveShadow = true;
  const arc = new SnowBatch(props, 'Throw preview', GUIDE_SIZE, props.geometry(new SphereGeometry(1, 7, 5)),
    props.material(new MeshBasicMaterial({ color: '#e8dabe', transparent: true, opacity: 0.36, depthWrite: false })));
  const roll = flight.balls.map(() => ({
    axis: new Vector3(), rotation: new Quaternion(), speed: 0, nextFlake: 0,
  }));
  const rotation = new Quaternion();
  const origin = new Vector3();
  const ray = new Raycaster();
  const cursor = new Vector2();
  const direction = new Vector3();
  const target = new Vector3();
  const velocity = new Vector3();
  const previous = new Vector3();
  const next = new Vector3();
  const dot = new Vector3();
  let paused = false;
  let enabled = false;
  let disposed = false;
  let pointer: number | null = null;
  let free = false;
  let pending: SnowballImpact | null = null;
  let lockAim = false;
  let charge = 0;
  let strokeTime = -1;
  let heading = 0;
  let reduced = false;

  function impact(hit: SnowballImpact, point: Vector3, normal: Vector3, incoming: Vector3, struck: SnowballTarget | null) {
    effects.hit(point, normal, incoming, struck, reduced);
    normal.toArray(hit.normal);
    context.events.emit('snowball:hit', hit);
    options.onHit?.(hit);
  }

  function permitted() { return enabled && !paused && !player.riding && !player.isHeld && (context.canPlay?.() ?? true); }

  function cancel() {
    pointer = null;
    pending = null;
    lockAim = false;
    charge = 0;
    strokeTime = -1;
    player.poseSnowball?.(heading, 0, 0, 0);
    arc.clear();
  }

  function down(event: PointerEvent) {
    if (event.button !== 0 || event.pointerType !== 'mouse' || !permitted() || pointer !== null || pending) return;
    if (strokeTime >= 0) cancel();
    pointer = event.pointerId;
    free = options.aimingFreely !== undefined && document.pointerLockElement !== canvas;
    if (free) {
      const bounds = canvas.getBoundingClientRect();
      cursor.set(2 * (event.clientX - bounds.left) / bounds.width - 1,
        1 - 2 * (event.clientY - bounds.top) / bounds.height);
    }
  }

  function up(event: PointerEvent) {
    if (pointer !== event.pointerId || event.button !== 0) return;
    pointer = null;
    if (permitted() && (!free || options.aimingFreely!())) pending = snowballImpact();
    else cancel();
  }

  function lostLock() {
    if (document.pointerLockElement !== canvas) cancel();
  }

  canvas.addEventListener('pointerdown', down);
  // Read the gesture before the canvas input clears its drag/hold state.
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('blur', cancel);
  document.addEventListener('pointerlockchange', lostLock);
  const offPause = context.events.on('pause', (event) => {
    paused = event.paused;
    if (paused) clear();
  });
  const offDialogue = context.events.on('dialogue:open', clear);

  function releaseEstimate() {
    const sin = Math.sin(heading), cos = Math.cos(heading);
    origin.copy(player.position);
    origin.x += -0.37 * cos + 0.23 * sin;
    origin.z += 0.37 * sin + 0.23 * cos;
    origin.y += 0.78;
  }

  function readAim() {
    if (free) {
      camera.updateWorldMatrix(true, false);
      ray.setFromCamera(cursor, camera);
      direction.copy(ray.ray.direction);
    } else camera.getWorldDirection(direction);
    const reach = camera.position.distanceTo(player.position) + 12;
    flight.aimPoint(target, camera.position, direction, reach);
  }

  function faceAim() {
    const horizontal = Math.hypot(direction.x, direction.z);
    next.subVectors(target, player.position);
    // A close obstruction behind Pip should not cause a 180-degree windup.
    heading = Math.hypot(next.x, next.z) > 0.25 && next.x * direction.x + next.z * direction.z > 0
      ? Math.atan2(next.x, next.z) : horizontal > 0.0001 ? Math.atan2(direction.x, direction.z) : player.heading;
  }

  function aimVelocity() {
    velocity.subVectors(target, origin);
    const horizontal = Math.hypot(velocity.x, velocity.z);
    if (velocity.lengthSq() < 0.0025 || velocity.x * direction.x + velocity.z * direction.z < -0.18) {
      velocity.copy(direction).multiplyScalar(SPEED);
      return;
    }
    // Drop horizontal speed on steep shots so a close target stays on the
    // parabola instead of clipping the vertical component off the launch.
    const travel = Math.hypot(horizontal, velocity.y * 0.84) / SPEED;
    velocity.multiplyScalar(1 / travel);
    velocity.y += 0.5 * SNOWBALL_GRAVITY * travel;
  }

  function drawArc() {
    releaseEstimate();
    player.snowballHand?.(origin, true);
    aimVelocity();
    previous.copy(origin);
    for (let i = 0; i < GUIDE_SIZE; i++) {
      flightPoint(next, origin, velocity, (i + 1) * 0.047);
      const fraction = flight.preview(dot, previous, next);
      const radius = 0.023 - i * 0.00042;
      if (!reduced || i % 2 === 0) arc.add(dot, IDENTITY, radius, radius, radius);
      if (fraction < 1) break;
      previous.copy(next);
    }
  }

  function throwBall() {
    releaseEstimate();
    player.snowballHand?.(origin);
    aimVelocity();
    if (pending && flight.launch(origin, velocity, pending)) options.onThrow?.();
    pending = null;
  }

  function pose(dt: number) {
    const holding = pointer !== null && (!free || options.aimingFreely!());
    if (holding || (pending && !lockAim)) readAim();
    if (holding || pending) faceAim();
    if (pending) lockAim = true;
    if (!(holding || pending || strokeTime >= 0)) return;
    if (strokeTime < 0) {
      const remaining = WIND_UP - charge;
      charge = Math.min(WIND_UP, charge + dt);
      if (pending && dt >= remaining) strokeTime = dt - remaining;
    } else strokeTime += dt;
    if (strokeTime >= RECOVER) {
      cancel();
      return;
    }
    const releasing = pending !== null && strokeTime >= RELEASE;
    const time = releasing ? RELEASE : Math.max(0, strokeTime);
    const push = smooth(Math.min(1, time / STROKE));
    const weight = smooth(charge / WIND_UP) * (1 - smooth(Math.max(0, time - STROKE) / (RECOVER - STROKE)));
    player.poseSnowball?.(heading, weight, push, dt);
    if (releasing) throwBall();
    if (holding) drawArc();
    if (holding || pending) {
      releaseEstimate();
      player.snowballHand?.(origin);
      const size = 0.65 + 0.35 * smooth(charge / WIND_UP);
      balls.add(origin, IDENTITY, size, size, size);
    }
  }

  function clear() {
    cancel();
    flight.clear();
    effects.clear();
    balls.clear();
  }

  function start() {
    if (disposed) return;
    enabled = true;
    props.root.visible = true;
  }

  function stop() {
    enabled = false;
    props.root.visible = false;
    clear();
  }

  const throwing: SnowballThrowing = {
    start, stop, clear,
    replay() { stop(); start(); },
    addTarget(target) {
      if (disposed) return () => {};
      targets.push(target);
      return () => {
        const index = targets.indexOf(target);
        if (index >= 0) targets.splice(index, 1);
      };
    },
    update(dt) {
      if (!enabled) return;
      if (!permitted()) { clear(); return; }
      if (dt <= 0) return;
      reduced = context.reducedMotion?.() ?? false;
      effects.update(dt);
      // Old shots use the full preceding frame's target motion. A release launches at the new pose.
      flight.update(dt);
      arc.clear();
      balls.clear();
      pose(dt);
      for (let i = 0; i < flight.balls.length; i++) {
        const ball = flight.balls[i], tumble = roll[i];
        if (!ball.active) continue;
        if (ball.age === 0) {
          tumble.axis.set(tumbleRandom() - 0.5, (tumbleRandom() - 0.5) * 0.7, tumbleRandom() - 0.5).normalize();
          tumble.rotation.identity();
          tumble.speed = 8 + tumbleRandom() * 6;
          tumble.nextFlake = 0.045;
        } else {
          tumble.rotation.multiply(rotation.setFromAxisAngle(tumble.axis, tumble.speed * dt));
          if (!reduced && ball.age >= tumble.nextFlake) {
            effects.shed(ball.position, ball.velocity);
            tumble.nextFlake = ball.age + 0.049;
          }
        }
        balls.add(ball.position, tumble.rotation, 1, 1, 1);
      }
      effects.draw(reduced, balls);
      balls.upload();
      arc.upload();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      player.setSnowballRangeThrower?.(null);
      stop();
      offPause();
      offDialogue();
      targets.length = 0;
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      document.removeEventListener('pointerlockchange', lostLock);
      arc.dispose();
      balls.dispose();
      effects.dispose();
      props.dispose();
    },
  };
  player.setSnowballRangeThrower?.(throwing);
  return throwing;
}
