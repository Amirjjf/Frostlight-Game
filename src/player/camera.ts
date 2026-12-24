import { Vector3, type PerspectiveCamera } from 'three';
import type { CameraRig, Player, Settings } from '../contracts';
import type { RapierWorld } from '../physics/world';
import type { CanvasInput } from './input';
import { angleDifference, Spring } from './spring';

const DEFAULT_PITCH = 0.21;
const DEFAULT_ZOOM = 4.6;
const ANCHOR_HEIGHT = 1.10;
const MIN_PITCH = -0.22;
const MAX_PITCH = 1.05;
const PITCH_FEATHER = 0.22;
const AUTO_ALIGN_DELAY = 2.2;
const MOUSE_RADIANS = 0.003;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class CameraOrbit {
  readonly yaw = new Spring(0);
  readonly pitch = new Spring(DEFAULT_PITCH);
  readonly zoom = new Spring(DEFAULT_ZOOM);
  private targetYaw = 0;
  private targetPitch = DEFAULT_PITCH;
  private targetZoom = DEFAULT_ZOOM;
  private quietTime = 0;
  private sensitivity = 1;
  private invertY = false;

  applySettings(settings: Settings): void {
    this.sensitivity = settings.mouseSensitivity;
    this.invertY = settings.invertY;
  }

  snap(heading: number): void {
    this.targetYaw = heading;
    this.targetPitch = DEFAULT_PITCH;
    this.quietTime = 0;
    this.yaw.snap(heading);
    this.pitch.snap(DEFAULT_PITCH);
    this.zoom.snap(this.targetZoom);
  }

  update(dt: number, input: CanvasInput, player: Player): void {
    if (input.lookX !== 0 || input.lookY !== 0) {
      this.quietTime = 0;
      this.targetYaw -= input.lookX * MOUSE_RADIANS * this.sensitivity;
      const pitchDelta = input.lookY * MOUSE_RADIANS * this.sensitivity * (this.invertY ? -1 : 1);
      const room = pitchDelta > 0 ? MAX_PITCH - this.targetPitch : this.targetPitch - MIN_PITCH;
      this.targetPitch = clamp(this.targetPitch + pitchDelta * Math.min(1, room / PITCH_FEATHER), MIN_PITCH, MAX_PITCH);
    } else {
      this.quietTime += dt;
      // Avoid steering the player's movement while they strafe or back up.
      if (this.quietTime > AUTO_ALIGN_DELAY && input.moveX === 0 && input.moveZ >= 0) {
        this.targetYaw += angleDifference(player.heading, this.targetYaw) * (1 - Math.exp(-1.3 * dt));
      }
    }
    this.targetZoom = clamp(this.targetZoom * Math.exp(input.wheel * 0.001), 2.5, 8);
    input.clearLook();
    this.yaw.update(this.targetYaw, 26, dt);
    this.pitch.update(this.targetPitch, 26, dt);
    this.zoom.update(this.targetZoom, 13, dt);
  }
}

export class FollowCamera implements CameraRig {
  private readonly x = new Spring(0);
  private readonly y = new Spring(0);
  private readonly z = new Spring(0);
  private readonly arm = new Spring(DEFAULT_ZOOM);
  private readonly fov: Spring;
  private readonly defaultFov: number;
  private readonly anchor = new Vector3();
  private readonly direction = new Vector3();
  private enabled = true;
  private reducedMotion = false;
  private initialized = false;
  private lastTeleport = -1;

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly player: Player & { readonly teleportCount?: number },
    private readonly physics: RapierWorld,
    private readonly orbit: CameraOrbit,
  ) {
    this.defaultFov = camera.fov;
    this.fov = new Spring(this.defaultFov);
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  applySettings(settings: Settings): void {
    this.orbit.applySettings(settings);
    this.reducedMotion = settings.reducedMotion;
  }

  snap(): void {
    this.lastTeleport = this.player.teleportCount ?? 0;
    this.orbit.snap(this.player.heading);
    this.x.snap(this.player.position.x);
    this.y.snap(this.player.position.y);
    this.z.snap(this.player.position.z);
    this.arm.snap(this.orbit.zoom.value);
    this.fov.snap(this.defaultFov);
    this.initialized = true;
    this.place(0);
  }

  update(dt: number, _time?: number): void {
    if (!this.enabled || dt <= 0) return;
    if (!this.initialized || this.lastTeleport !== (this.player.teleportCount ?? 0)) {
      this.snap();
      return;
    }
    const position = this.player.position;
    this.x.update(position.x, 15, dt);
    this.y.update(position.y, 13, dt);
    this.z.update(position.z, 15, dt);
    this.place(dt);
  }

  private place(dt: number): void {
    const { position, motion } = this.player;
    const yaw = this.orbit.yaw.value;
    const pitch = clamp(this.orbit.pitch.value, MIN_PITCH, MAX_PITCH);
    const zoom = this.orbit.zoom.value;
    const horizontal = Math.cos(pitch) * zoom;
    this.anchor.set(position.x, position.y + ANCHOR_HEIGHT, position.z);
    this.direction.set(this.x.value - Math.sin(yaw) * horizontal, this.y.value + ANCHOR_HEIGHT + Math.sin(pitch) * zoom,
      this.z.value - Math.cos(yaw) * horizontal).sub(this.anchor);
    const distance = this.direction.length();
    if (distance > 0) this.direction.multiplyScalar(1 / distance);
    const clear = this.physics.sphereCastDistance(this.anchor, this.direction, distance, 0.26);
    const limit = clear < distance ? Math.max(0, clear - 0.035) : distance;
    // Clip immediately at the obstruction, then recover distance with a slower spring.
    if (this.arm.value > limit) this.arm.snap(limit);
    else this.arm.update(limit, 5, dt);
    this.camera.position.copy(this.anchor).addScaledVector(this.direction, Math.min(this.arm.value, limit));
    this.camera.lookAt(this.x.value, this.y.value + 1.48, this.z.value);
    const fov = this.reducedMotion
      ? this.defaultFov
      : this.fov.update(this.defaultFov + 3.5 * Math.min(1, motion.speed / 5.4), 5, dt);
    if (this.reducedMotion) this.fov.snap(fov);
    if (Math.abs(fov - this.camera.fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  dispose(): void {}
}
