import {
  Ball, Capsule, ColliderDesc as RapierColliderDesc, ColliderShapeCastHit, QueryFilterFlags, Ray, World,
  type Collider, type KinematicCharacterController, type RigidBody,
} from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { ColliderDesc, PhysicsWorld, Vec3 } from '../contracts';

export const FIXED_STEP = 1 / 60;
export const STATIC_SOLIDS = QueryFilterFlags.ONLY_FIXED | QueryFilterFlags.EXCLUDE_SENSORS;

export interface PhysicsPlayer {
  readonly feet: Vector3;
  readonly capsuleRadius: number;
  readonly capsuleHeight: number;
  step(dt: number): void;
  interpolate(alpha: number): void;
}

interface SphereTrigger {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly onChange: (inside: boolean) => void;
  inside: boolean;
}

function staticCollider(desc: ColliderDesc): RapierColliderDesc {
  if (desc.shape === 'mesh') return RapierColliderDesc.trimesh(desc.vertices, desc.indices);
  const collider = desc.shape === 'box'
    ? RapierColliderDesc.cuboid(...desc.halfSize)
    : RapierColliderDesc.cylinder(desc.halfHeight, desc.radius);
  collider.setTranslation(...desc.position);
  if (desc.shape === 'box' && desc.rotationY !== undefined) {
    const halfAngle = desc.rotationY / 2;
    collider.setRotation({ x: 0, y: Math.sin(halfAngle), z: 0, w: Math.cos(halfAngle) });
  }
  return collider;
}

export class RapierWorld implements PhysicsWorld {
  readonly rapier = new World({ x: 0, y: -9.81, z: 0 });
  private readonly rayOrigin = new Vector3();
  private readonly rayDirection = new Vector3();
  private readonly ray = new Ray(this.rayOrigin, this.rayDirection);
  private readonly sphere = new Ball(0.25);
  private readonly standing = new Capsule(0.285, 0.39);
  private readonly landing = new Vector3();
  private readonly sphereRotation = { x: 0, y: 0, z: 0, w: 1 };
  private sphereHit?: ColliderShapeCastHit;
  private readonly triggers = new Set<SphereTrigger>();
  private player: PhysicsPlayer | null = null;
  private remainder = 0;
  private staticChanged = false;
  private disposed = false;

  constructor() {
    this.rapier.timestep = FIXED_STEP;
  }

  attachPlayer(player: PhysicsPlayer): void {
    if (this.player) throw new Error('Physics already has a player.');
    this.player = player;
  }

  addColliders(colliders: readonly ColliderDesc[]): () => void {
    const added: Collider[] = [];
    const remove = () => {
      if (!this.disposed && added.length) {
        for (const collider of added) this.rapier.removeCollider(collider, false);
        this.staticChanged = true;
        if (this.sphereHit && added.includes(this.sphereHit.collider)) {
          this.sphereHit = undefined;
          this.rapier.colliders.forEach((collider) => {
            if (!collider.parent() && !collider.isSensor()) this.prepareSphereHit(collider);
          });
        }
      }
      added.length = 0;
    };
    try {
      for (const desc of colliders) {
        const collider = this.rapier.createCollider(staticCollider(desc));
        added.push(collider);
        this.prepareSphereHit(collider);
      }
    } catch (error) {
      remove();
      throw error;
    }
    if (added.length) this.staticChanged = true;
    return remove;
  }

  addTrigger([x, y, z]: Vec3, radius: number, onChange: (inside: boolean) => void): () => void {
    const trigger = { x, y, z, radius, onChange, inside: false };
    this.triggers.add(trigger);
    return () => void this.triggers.delete(trigger);
  }

  raycast(from: Vector3, direction: Vector3, maxDistance: number) {
    if (this.disposed || maxDistance < 0 || direction.lengthSq() === 0) return null;
    this.syncStaticQueries();
    this.rayOrigin.copy(from);
    this.rayDirection.copy(direction).normalize();
    const hit = this.rapier.castRayAndGetNormal(this.ray, maxDistance, true, STATIC_SOLIDS);
    if (!hit) return null;
    return {
      point: from.clone().addScaledVector(this.rayDirection, hit.timeOfImpact),
      normal: new Vector3(hit.normal.x, hit.normal.y, hit.normal.z),
      distance: hit.timeOfImpact,
    };
  }

  /** Cast along a unit direction. Returns the unobstructed distance for the camera's center. */
  sphereCastDistance(from: Vector3, direction: Vector3, distance: number, radius: number): number {
    return this.sphereCast(from, direction, distance, radius);
  }

  /** Room for a standing player, with the controller's skin above the snow. */
  capsuleClear(x: number, y: number, z: number, height: number, radius: number): boolean {
    this.syncStaticQueries();
    this.standing.halfHeight = height / 2 - radius;
    this.standing.radius = radius;
    this.landing.set(x, y + height / 2 + 0.02, z);
    return this.rapier.intersectionWithShape(this.landing, this.sphereRotation, this.standing, STATIC_SOLIDS) == null;
  }

  /** Sweep with optional caller-owned outputs in world space, on the struck collider. */
  sphereCast(from: Vector3, direction: Vector3, distance: number, radius: number,
    normal?: Vector3, point?: Vector3): number {
    if (this.disposed || distance <= 0) return 0;
    this.syncStaticQueries();
    this.sphere.radius = radius;
    const { broadPhase, narrowPhase, bodies, colliders } = this.rapier;
    const hit = broadPhase.castShape(narrowPhase, bodies, colliders, from, this.sphereRotation,
      direction, this.sphere, 0, distance, true, STATIC_SOLIDS,
      undefined, undefined, undefined, undefined, this.sphereHit);
    if (!hit) return distance;
    this.sphereHit = hit;
    normal?.copy(hit.normal1).normalize();
    point?.copy(hit.witness1);
    return hit.time_of_impact;
  }

  update(dt: number, _time?: number): void {
    if (this.disposed || dt <= 0) return;
    this.remainder += Math.min(dt, 0.1);
    while (this.remainder + 1e-10 >= FIXED_STEP) {
      this.remainder = Math.max(0, this.remainder - FIXED_STEP);
      this.syncStaticQueries();
      this.player?.step(FIXED_STEP);
      this.rapier.step();
      this.triggers.forEach(this.checkTrigger);
      if (this.disposed) return;
    }
    this.player?.interpolate(this.remainder / FIXED_STEP);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.player = null;
    this.sphereHit = undefined;
    this.triggers.clear();
    this.rapier.free();
  }

  removePlayer(player: PhysicsPlayer, body: RigidBody, controller: KinematicCharacterController): void {
    if (this.player !== player) return;
    this.player = null;
    this.rapier.removeCharacterController(controller);
    this.rapier.removeRigidBody(body);
  }

  private prepareSphereHit(collider: Collider): void {
    this.sphereHit ??= new ColliderShapeCastHit(collider, 0,
      new Vector3(), new Vector3(), new Vector3(), new Vector3());
  }

  private syncStaticQueries(): void {
    if (!this.staticChanged) return;
    // Rapier 0.21 updates the broad phase in step(). Refresh it without advancing
    // simulation so a camera snap or a raycast can see newly registered terrain.
    this.rapier.timestep = 0;
    this.rapier.step();
    this.rapier.timestep = FIXED_STEP;
    this.staticChanged = false;
  }

  private readonly checkTrigger = (trigger: SphereTrigger): void => {
    const player = this.player;
    let inside = false;
    if (player) {
      const { feet, capsuleRadius, capsuleHeight } = player;
      const nearestY = Math.max(feet.y + capsuleRadius, Math.min(trigger.y, feet.y + capsuleHeight - capsuleRadius));
      const dx = feet.x - trigger.x;
      const dy = nearestY - trigger.y;
      const dz = feet.z - trigger.z;
      inside = dx * dx + dy * dy + dz * dz <= (trigger.radius + capsuleRadius) ** 2;
    }
    if (inside === trigger.inside) return;
    trigger.inside = inside;
    trigger.onChange(inside);
  };
}
