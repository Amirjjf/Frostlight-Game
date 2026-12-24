import { DodecahedronGeometry, Group, Mesh, MeshBasicMaterial, Raycaster, SphereGeometry, Vector2, Vector3 } from 'three';
import type { Camera, Mesh as MeshType } from 'three';
import type { GameEvents, Player, System } from '../contracts';
import type { ActivityContext } from './activity';
import {
  flightPoint, SNOWBALL_GRAVITY, SNOWBALL_RADIUS, SnowballFlight,
  type SnowballCast, type SnowballImpact, type SnowballTarget,
} from './ballistics';
import { ActivityProps } from './props';

const POOL_SIZE = 12;
const SPEED = 16;
const UP = new Vector3(0, 1, 0);

export interface SnowballThrowing extends System {
  start(): void;
  stop(): void;
  replay(): void;
  addTarget(target: SnowballTarget): () => void;
  /** Clear stray shots before starting or changing a range round. */
  clear(): void;
}

export type { SnowballCast, SnowballTarget };

export interface SnowballOptions {
  canvas: HTMLCanvasElement;
  camera: Camera;
  player: Pick<Player, 'position' | 'heading'>;
  /** If supplied, share the live player's stationary hold gesture outside pointer lock. */
  aimingFreely?(): boolean;
  castStatic: SnowballCast;
  groundHeight?(x: number, z: number): number;
  onThrow?(): void;
  onHit?(hit: GameEvents['snowball:hit']): void;
}

function snowEffects(context: ActivityContext, props: ActivityProps) {
  const snow = context.materials.surface('snow');
  const flake = props.geometry(new DodecahedronGeometry(1, 0));
  const oval = props.geometry(new SphereGeometry(1, 14, 8));
  const cloud = Array.from({ length: 8 }, () => {
    const root = new Group();
    const splat = new Group();
    const tint = props.material(new MeshBasicMaterial({
      color: '#b8cde7', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
    }));
    root.add(splat);
    for (let i = 0; i < 4; i++) {
      const patch = new Mesh(oval, tint);
      const angle = i * 2.4;
      patch.position.set(Math.sin(angle) * 0.051, 0, Math.cos(angle) * 0.051);
      patch.scale.set(0.083 - i * 0.012, 0.009, 0.071 - i * 0.009);
      splat.add(patch);
    }
    const chips = Array.from({ length: 7 }, (_, i) => {
      const mesh = new Mesh(flake, snow);
      root.add(mesh);
      const angle = i * 2.4;
      return { mesh, x: Math.cos(angle) * (0.32 + i * 0.09), z: Math.sin(angle) * (0.32 + i * 0.09),
        y: 1.08 + i * 0.09, size: 0.025 + (i % 3) * 0.009 };
    });
    props.root.add(root);
    root.visible = false;
    return { root, splat, tint, chips, age: 0 };
  });
  let cursor = 0;
  return {
    hit(centre: Vector3, normal: Vector3) {
      const item = cloud[cursor++ % cloud.length];
      item.age = 0;
      item.root.visible = true;
      item.root.position.copy(centre).addScaledVector(normal, -SNOWBALL_RADIUS + 0.014);
      item.root.quaternion.setFromUnitVectors(UP, normal);
      item.tint.opacity = 0.92;
    },
    update(dt: number) {
      const reduced = context.reducedMotion?.() ?? false;
      for (const item of cloud) {
        if (!item.root.visible) continue;
        const age = item.age += dt;
        item.root.visible = age < 1.9;
        item.tint.opacity = 0.92 * Math.min(1, (1.9 - age) / 0.9);
        for (const { mesh, x, y, z, size } of item.chips) {
          mesh.visible = !reduced && age < 0.37;
          if (!mesh.visible) continue;
          mesh.position.set(x * age, 0.05 + y * age - 2.8 * age * age, z * age);
          mesh.scale.setScalar(size * (1 - age / 0.42));
        }
      }
    },
    clear() { for (const item of cloud) item.root.visible = false; },
  };
}

/** Update after the player, camera and moving range targets. Static sweeps should ignore Pip. */
export function createSnowballThrowing(context: ActivityContext, options: SnowballOptions): SnowballThrowing {
  const { canvas, camera, player } = options;
  const document = canvas.ownerDocument;
  const window = document.defaultView!;
  const props = new ActivityProps(context.scene);
  props.root.name = 'Pip snowballs';
  const effects = snowEffects(context, props);
  const targets: SnowballTarget[] = [];
  const normal = new Vector3();
  const flight = new SnowballFlight(POOL_SIZE, targets, options.castStatic, impact);
  const shape = props.geometry(new SphereGeometry(SNOWBALL_RADIUS, 16, 10));
  const snow = context.materials.surface('snow');
  const balls = flight.balls.map(() => {
    const mesh = new Mesh(shape, snow);
    mesh.scale.set(1, 0.91, 1.04);
    mesh.visible = false;
    props.root.add(mesh);
    return mesh;
  });
  const dot = props.geometry(new SphereGeometry(1, 8, 6));
  const guide = props.material(new MeshBasicMaterial({
    color: '#ffe9bb', transparent: true, opacity: 0.55, depthWrite: false,
  }));
  const arc: MeshType[] = Array.from({ length: 24 }, (_, i) => {
    const mesh = new Mesh(dot, guide);
    mesh.scale.setScalar(0.039 - i * 0.0007);
    mesh.visible = false;
    props.root.add(mesh);
    return mesh;
  });
  const origin = new Vector3();
  const ray = new Raycaster();
  const cursor = new Vector2();
  const direction = new Vector3();
  const target = new Vector3();
  const velocity = new Vector3();
  const previous = new Vector3();
  const next = new Vector3();
  let paused = false;
  let enabled = false;
  let disposed = false;
  let pointer: number | null = null;
  let free = false;
  let released = false;

  function impact(hit: SnowballImpact, from: Vector3, centre: Vector3) {
    normal.subVectors(from, centre).normalize();
    if (normal.lengthSq() === 0 || (hit.target === null
      && Math.abs(centre.y - (options.groundHeight?.(centre.x, centre.z) ?? Infinity)) <= SNOWBALL_RADIUS + 0.06)) {
      normal.copy(UP);
    }
    effects.hit(centre, normal);
    context.events.emit('snowball:hit', hit);
    options.onHit?.(hit);
  }

  function permitted() { return enabled && !paused && (context.canPlay?.() ?? true); }

  function hideArc() { for (const mesh of arc) mesh.visible = false; }

  function cancel() {
    pointer = null;
    released = false;
    hideArc();
  }

  function down(event: PointerEvent) {
    if (event.button !== 0 || event.pointerType !== 'mouse' || !permitted() || pointer !== null || released) return;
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
    released = permitted() && (!free || options.aimingFreely!());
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
    if (paused) cancel();
  });

  function aim() {
    if (free) {
      camera.updateWorldMatrix(true, false);
      ray.setFromCamera(cursor, camera);
      direction.copy(ray.ray.direction);
    } else camera.getWorldDirection(direction);
    origin.copy(player.position);
    const heading = Math.hypot(direction.x, direction.z) < 0.0001
      ? player.heading : Math.atan2(direction.x, direction.z);
    origin.x += 0.30 * Math.cos(heading) + 0.13 * Math.sin(heading);
    origin.z += -0.30 * Math.sin(heading) + 0.13 * Math.cos(heading);
    origin.y += 0.95;
    flight.aimPoint(target, camera.position, direction, camera.position.distanceTo(origin) + 12);
    velocity.subVectors(target, origin);
    const horizontal = Math.hypot(velocity.x, velocity.z);
    if (horizontal < 0.25 || velocity.x * direction.x + velocity.z * direction.z < 0) {
      velocity.copy(direction).multiplyScalar(SPEED);
      return;
    }
    const travel = horizontal / SPEED;
    velocity.multiplyScalar(1 / travel);
    velocity.y = Math.max(-12, Math.min(12, velocity.y + 0.5 * SNOWBALL_GRAVITY * travel));
  }

  function drawArc() {
    const reduced = context.reducedMotion?.() ?? false;
    previous.copy(origin);
    let ended = false;
    for (let i = 0; i < arc.length; i++) {
      const mesh = arc[i];
      mesh.visible = !ended && (!reduced || i % 2 === 0);
      if (ended) continue;
      flightPoint(next, origin, velocity, (i + 1) * 0.046);
      const fraction = flight.preview(mesh.position, previous, next);
      previous.copy(next);
      ended = fraction < 1;
    }
  }

  function clear() {
    cancel();
    flight.clear();
    effects.clear();
    for (const mesh of balls) mesh.visible = false;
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

  return {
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
      // Old shots use the full preceding frame's target motion. A release launches at the new pose.
      flight.update(dt);
      const aiming = pointer !== null && (!free || options.aimingFreely!());
      if (aiming || released) aim();
      if (aiming) drawArc();
      else hideArc();
      if (released) {
        released = false;
        if (flight.launch(origin, velocity)) options.onThrow?.();
      }
      for (let i = 0; i < balls.length; i++) {
        const ball = flight.balls[i];
        balls[i].visible = ball.active;
        if (ball.active) balls[i].position.copy(ball.position);
      }
      effects.update(dt);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      offPause();
      targets.length = 0;
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('blur', cancel);
      document.removeEventListener('pointerlockchange', lostLock);
      props.dispose();
    },
  };
}
