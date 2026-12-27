import { ColliderDesc, RigidBodyDesc, type Collider, type KinematicCharacterController, type RigidBody } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { createSnowfolk } from '../character';
import type { Motion, Player, Snowfolk, Vec3, WorldBuild } from '../contracts';
import { STATIC_SOLIDS, type PhysicsPlayer, type RapierWorld } from '../physics/world';
import type { MovementInput } from './input';
import { angleDifference } from './spring';
import type { CarouselPassenger } from './carousel';

const CAPSULE_HEIGHT = 1.35;
const CAPSULE_RADIUS = 0.39;
const HALF_HEIGHT = CAPSULE_HEIGHT / 2;
const SKIN = 0.02;
const CENTER_HEIGHT = HALF_HEIGHT + SKIN;
const WALK_SPEED = 2.6;
const RUN_SPEED = 5.4;
const GRAVITY = 21;
const JUMP_SPEED = Math.sqrt(2 * GRAVITY * 1.1);
const COYOTE_TIME = 0.12;
const JUMP_BUFFER = 0.13;
const FALL_LIMIT = -25;
const CAT_CLIMB_RADIUS = 6;
const CAT_CLIMB_TAKEOFF = 0.15;
const CAT_CLIMB_FALL_SPEED = 6;

type Terrain = Pick<WorldBuild, 'groundKind' | 'spots'> & Partial<Pick<WorldBuild, 'groundHeight'>>;
export type PlayerModel = Snowfolk & Partial<Pick<ReturnType<typeof createSnowfolk>, 'poseSnowball' | 'snowballHand'>>;

export class SnowmanController implements Player, PhysicsPlayer {
  readonly position = new Vector3();
  readonly feet = new Vector3();
  readonly capsuleHeight = CAPSULE_HEIGHT;
  readonly capsuleRadius = CAPSULE_RADIUS;
  readonly motion: Motion = { speed: 0, turn: 0, grounded: false, verticalSpeed: 0, skating: false };
  heading = 0;
  movementHeading = 0;
  teleportCount = 0;

  private readonly origin: Vec3;
  private readonly originHeading: number;
  private readonly catClimb: Vec3 | undefined;
  private readonly body: RigidBody;
  private readonly collider: Collider;
  private readonly controller: KinematicCharacterController;
  private readonly previousFeet = new Vector3();
  private readonly nextCenter = new Vector3();
  private readonly desired = new Vector3();
  private readonly displacement = new Vector3();
  private facing = 0;
  private previousFacing = 0;
  private aiming = false;
  private velocityX = 0;
  private velocityZ = 0;
  private verticalVelocity = 0;
  private coyote = 0;
  private jumpBuffer = 0;
  private takeoff = 0;
  private enabled = true;
  private held = false;
  private passenger: CarouselPassenger | null = null;
  private disposed = false;

  constructor(
    private readonly physics: RapierWorld,
    private readonly terrain: Terrain,
    private readonly model: PlayerModel,
    private readonly input: MovementInput,
  ) {
    const spawn = terrain.spots.get('start');
    this.origin = spawn?.position ?? [0, 0, 0];
    this.originHeading = spawn?.facing ?? 0;
    this.catClimb = terrain.spots.get('parcel.cat')?.position;
    physics.attachPlayer(this);
    this.body = physics.rapier.createRigidBody(RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.rapier.createCollider(ColliderDesc.capsule(HALF_HEIGHT - CAPSULE_RADIUS, CAPSULE_RADIUS), this.body);
    this.controller = physics.rapier.createCharacterController(SKIN);
    this.controller.setNormalNudgeFactor(0.001);
    this.controller.enableAutostep(0.35, 0.18, false);
    this.controller.setSlideEnabled(true);
    // Allow exact 45-degree faces despite f32 mesh normal rounding.
    this.controller.setMaxSlopeClimbAngle(Math.PI / 4 + 0.001);
    this.controller.setMinSlopeSlideAngle(Math.PI / 4 + 0.001);
    this.controller.enableSnapToGround(0.22);
    this.reset(this.origin, this.originHeading);
  }

  get modelRoot() { return this.model.root; }
  get riding() { return this.passenger; }

  standClear(x: number, y: number, z: number): boolean {
    return this.physics.capsuleClear(x, y, z, CAPSULE_HEIGHT, CAPSULE_RADIUS);
  }

  mount(passenger: CarouselPassenger): void {
    this.reset(passenger.landing, this.heading);
    this.passenger = passenger;
    this.model.setMood('happy');
    this.model.play('cheer');
    this.interpolate(1);
  }

  dismount(hop: boolean): void {
    const passenger = this.passenger;
    if (!passenger) return;
    this.teleport(passenger.landing, Math.PI / 2);
    if (hop) this.verticalVelocity = 2.7;
  }

  poseSnowball(heading: number, weight: number, stroke: number, dt: number): void {
    if (this.passenger) return;
    if (weight > 0) {
      const turn = angleDifference(heading, this.heading) * (1 - Math.exp(-23 * dt));
      this.heading += turn;
      this.previousFacing = this.facing = this.heading;
      this.model.root.rotation.y = this.heading;
      this.motion.turn = dt > 0 ? turn / dt : 0;
    }
    if (weight > 0 || this.aiming) this.model.poseSnowball?.(weight, stroke);
    this.aiming = weight > 0;
  }

  snowballHand(out: Vector3, predictRelease = false): boolean {
    if (!this.model.snowballHand) return false;
    this.model.snowballHand(out, predictRelease);
    return true;
  }

  snowballContact(from: Vector3, direction: Vector3, distance: number, radius: number,
    normal?: Vector3, point?: Vector3): number {
    return this.physics.sphereCast(from, direction, distance, radius, normal, point);
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.previousFeet.copy(this.feet);
    this.previousFacing = this.facing;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.motion.speed = 0;
    this.motion.turn = 0;
    this.motion.verticalSpeed = 0;
    this.motion.skating = false;
    this.interpolate(1);
  }

  /**
   * Pip stands and ignores the controls, as during the fade at a door. Unlike `setEnabled`, the mouse stays
   * captured, so letting go of it is not mistaken for a pause.
   */
  setHeld(held: boolean): void {
    if (this.held === held) return;
    this.held = held;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.jumpBuffer = 0;
  }

  get isHeld(): boolean {
    return this.held;
  }

  teleport(position: Vec3, heading = this.facing): void {
    if (this.passenger) {
      this.passenger = null;
      this.model.setMood('neutral');
      this.model.poseSnowball?.(0, 0);
    }
    this.reset(position, heading);
  }

  private reset(position: Vec3, heading: number): void {
    this.teleportCount++;
    this.poseSnowball(heading, 0, 0, 0);
    this.feet.set(position[0], position[1], position[2]);
    this.previousFeet.copy(this.feet);
    this.facing = heading;
    this.previousFacing = heading;
    this.movementHeading = heading;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.verticalVelocity = 0;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.takeoff = 0;
    this.motion.speed = 0;
    this.motion.turn = 0;
    this.motion.grounded = false;
    this.motion.verticalSpeed = 0;
    this.motion.skating = false;
    // Keep a collision skin beneath the capsule while the model's origin sits at ground level.
    this.nextCenter.set(this.feet.x, this.feet.y + CENTER_HEIGHT, this.feet.z);
    this.body.setTranslation(this.nextCenter, true);
    this.body.setNextKinematicTranslation(this.nextCenter);
    this.physics.rapier.propagateModifiedBodyPositionsToColliders();
    this.interpolate(1);
  }

  // Physics owns fixed-step timing. The canvas subclass samples look input at display rate.
  update(_dt: number, _time?: number): void {}

  private onIce(): boolean {
    const { x, y, z } = this.feet;
    return this.terrain.groundKind(x, z) === 'ice'
      && Math.abs(y - (this.terrain.groundHeight?.(x, z) ?? y)) < 0.12;
  }

  step(dt: number): void {
    if (!this.enabled) return;
    if (this.passenger) {
      this.input.takeJump();
      return;
    }
    this.previousFeet.copy(this.feet);
    this.previousFacing = this.facing;

    const moveX = this.held ? 0 : this.input.moveX;
    const moveZ = this.held ? 0 : this.input.moveZ;
    const inputLength = Math.hypot(moveX, moveZ);
    const ice = this.motion.grounded && this.onIce();
    const speed = this.input.running ? RUN_SPEED : WALK_SPEED;
    const scale = speed / Math.max(1, inputLength);
    const sin = Math.sin(this.movementHeading);
    const cos = Math.cos(this.movementHeading);
    const targetX = (sin * moveZ - cos * moveX) * scale;
    const targetZ = (cos * moveZ + sin * moveX) * scale;
    let rate = inputLength > 0 ? 12 : 16;
    if (ice) {
      // Steering carries speed through a turn. An opposite push is also a reliable brake.
      if (inputLength > 0) rate = targetX * this.velocityX + targetZ * this.velocityZ < 0 ? 6.4 : 3.2;
      else rate = Math.hypot(this.velocityX, this.velocityZ) > 1.2 ? 0.95 : 2.8;
    }
    const blend = 1 - Math.exp(-rate * dt);
    this.velocityX += (targetX - this.velocityX) * blend;
    this.velocityZ += (targetZ - this.velocityZ) * blend;
    if (ice && inputLength === 0 && Math.hypot(this.velocityX, this.velocityZ) < 0.045) {
      this.velocityX = this.velocityZ = 0;
    }

    // Taken even while held, so a press made then does not make Pip hop later.
    const atCatClimb = this.catClimb !== undefined
      && (this.feet.x - this.catClimb[0]) ** 2 + (this.feet.z - this.catClimb[2]) ** 2 <= CAT_CLIMB_RADIUS ** 2;
    if (this.input.takeJump() && !this.held) this.jumpBuffer = JUMP_BUFFER;
    if (this.motion.grounded) this.coyote = COYOTE_TIME;
    if (this.jumpBuffer > 0 && this.coyote > 0) {
      this.verticalVelocity = JUMP_SPEED;
      this.takeoff = atCatClimb ? CAT_CLIMB_TAKEOFF : 0;
      this.jumpBuffer = 0;
      this.coyote = 0;
    }
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.coyote = Math.max(0, this.coyote - dt);

    // A quick tap still clears the crate lips, and a fall into the snowy
    // yard is gentle enough to jump straight back onto the crates.
    const rising = this.input.jumpHeld || this.takeoff > 0;
    const gravity = this.verticalVelocity > 0 && !rising ? GRAVITY * 2.8 : GRAVITY;
    const falling = this.verticalVelocity - gravity * dt;
    const nextVerticalVelocity = atCatClimb ? Math.max(falling, -CAT_CLIMB_FALL_SPEED) : falling;
    this.takeoff = Math.max(0, this.takeoff - dt);
    const dy = (this.verticalVelocity + nextVerticalVelocity) * 0.5 * dt;
    this.desired.set(this.velocityX * dt, dy, this.velocityZ * dt);
    this.controller.computeColliderMovement(this.collider, this.desired, STATIC_SOLIDS);
    this.controller.computedMovement(this.displacement);
    this.feet.add(this.displacement);
    if (this.feet.y < FALL_LIMIT || !Number.isFinite(this.feet.lengthSq())) {
      this.reset(this.origin, this.originHeading);
      return;
    }

    const grounded = dy <= 0 && this.controller.computedGrounded();
    const hitCeiling = dy > 0 && this.displacement.y < dy - 0.002;
    this.verticalVelocity = grounded || hitCeiling ? 0 : nextVerticalVelocity;
    this.motion.grounded = grounded;
    this.motion.verticalSpeed = grounded ? 0 : this.displacement.y / dt;
    this.motion.skating = grounded && this.onIce();
    this.motion.speed = Math.hypot(this.displacement.x, this.displacement.z) / dt;
    if (!this.aiming && this.motion.speed > 0.08 && (inputLength > 0 || ice)) {
      const desiredHeading = Math.atan2(this.displacement.x, this.displacement.z);
      this.facing += angleDifference(desiredHeading, this.facing) * (1 - Math.exp(-13 * dt));
    }
    this.motion.turn = (this.facing - this.previousFacing) / dt;
    this.nextCenter.set(this.feet.x, this.feet.y + CENTER_HEIGHT, this.feet.z);
    this.body.setNextKinematicTranslation(this.nextCenter);
  }

  interpolate(alpha: number): void {
    if (this.passenger) {
      this.position.copy(this.passenger.position);
      this.heading = this.passenger.heading;
      this.model.root.position.copy(this.position);
      this.model.root.rotation.y = this.heading;
      // Reuse the forward part of the existing two-mitten pose.
      this.model.poseSnowball?.(0.68, 0.72);
      return;
    }
    this.position.lerpVectors(this.previousFeet, this.feet, alpha);
    this.heading = this.previousFacing + (this.facing - this.previousFacing) * alpha;
    this.model.root.position.copy(this.position);
    this.model.root.rotation.y = this.heading;
    this.model.setMotion(this.motion);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.physics.removePlayer(this, this.body, this.controller);
  }
}
