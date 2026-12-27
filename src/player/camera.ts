import { Mesh, Vector3, type Material, type Object3D, type PerspectiveCamera } from 'three';
import type { CameraRig, Player, Settings } from '../contracts';
import type { RapierWorld } from '../physics/world';
import type { CanvasInput } from './input';
import type { CarouselPassenger } from './carousel';
import { IndoorBoom, type Room } from './indoor';
import { angleDifference, Spring } from './spring';

const DEFAULT_PITCH = 0.21;
const DEFAULT_ZOOM = 4.6;
const ANCHOR_HEIGHT = 1.10;
const MIN_PITCH = -0.22;
const MAX_PITCH = 1.05;
const PITCH_FEATHER = 0.22;
const AUTO_ALIGN_DELAY = 2.2;
const MOUSE_RADIANS = 0.003;
const RADIUS = 0.26;
const MARGIN = 0.035;
/** Less level room than this behind Pip, and the camera starts to rise. */
const CROWDED = 2.6;
/**
 * The height above Pip's feet that a crowded camera rises to: over the hat, and no higher, because shop awnings
 * and door canopies hang from about 1.8 m and have no colliders to feel them by.
 */
const RISEN_HEIGHT = 1.8;
const STEEPEST = 1.45;
/** A risen boom is no longer than this, so that it never swoops out over a low wall. */
const RISEN_BOOM = 2.4;
/** Metres to each side that tell a wall from a post. */
const WALL_PROBE = 0.9;
/**
 * With more room behind one side than the other, as beside a slanting wall, a crowded camera looks over that
 * shoulder. All the way over when the two sides differ by this much room.
 */
const SHOULDER = 0.55;
const SHOULDER_GAIN = 0.8;
/** The most sideways step for each metre of room behind, so that Pip stays in the picture. */
const SHOULDER_PER_METRE = 0.6;
/** Radians to each side of the boom that are felt for corners, and the angle beyond which one does not count. */
const WHISKERS = [0.1, 0.22, 0.36, 0.52] as const;
const WHISKER_REACH = 0.68;
/** Risen, the camera looks this far past Pip and this much lower, so that the way ahead stays in view. */
const LOOK_AHEAD = 1.2;
const LOOK_DROP = 0.3;
const LOOK_HEIGHT = 1.48;
/**
 * Over a hop the picture stays at the height Pip jumped from, rising with only this share of the jump, so that
 * the ground stays in it. Higher than `HOP_ROOM` metres the camera goes up with them all the way.
 */
const HOP_SHARE = 0.12;
const HOP_ROOM = 1.3;
/**
 * Falling below where they stood, the camera aims this many seconds ahead of Pip, which makes up most of its
 * own lag. It never trails above them by more than `FALL_LAG` metres.
 */
const FALL_LEAD = 0.14;
const FALL_LAG = 0.2;
/** Metres a second the camera may still be sinking as Pip lands: it comes to rest softly, with no bob. */
const SETTLE_SPEED = 1;
const HEIGHT_FREQUENCY = 13;
/** Pip is gone when the lens is this close to their body or hat, and solid again this far from it. */
const FADE_GONE = 0.35;
const FADE_SOLID = 1.05;

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

export class CameraOrbit {
  readonly yaw = new Spring(0);
  readonly pitch = new Spring(DEFAULT_PITCH);
  readonly zoom = new Spring(DEFAULT_ZOOM);
  private targetYaw = 0;
  private targetPitch = DEFAULT_PITCH;
  private targetZoom = DEFAULT_ZOOM;
  private quietTime = 0;
  /** Set by `snap`: the camera does not swing round behind Pip until the player has done something. */
  private resting = false;
  private sensitivity = 1;
  private invertY = false;

  applySettings(settings: Settings): void {
    this.sensitivity = settings.mouseSensitivity;
    this.invertY = settings.invertY;
  }

  snap(heading: number, resting = false, pitch = DEFAULT_PITCH): void {
    this.resting = resting;
    this.targetYaw = heading;
    this.targetPitch = pitch;
    this.quietTime = 0;
    this.yaw.snap(heading);
    this.pitch.snap(pitch);
    this.zoom.snap(this.targetZoom);
  }

  update(dt: number, input: CanvasInput, player: Player, riding = false): void {
    if (this.resting && (input.lookX !== 0 || input.lookY !== 0 || input.moveX !== 0 || input.moveZ !== 0)) {
      this.resting = false;
      this.quietTime = 0;
    }
    if (input.lookX !== 0 || input.lookY !== 0) {
      this.quietTime = 0;
      this.targetYaw -= input.lookX * MOUSE_RADIANS * this.sensitivity;
      if (riding) this.targetYaw = clamp(this.targetYaw, -0.75, 0.75);
      const pitchDelta = input.lookY * MOUSE_RADIANS * this.sensitivity * (this.invertY ? -1 : 1);
      const room = pitchDelta > 0 ? MAX_PITCH - this.targetPitch : this.targetPitch - MIN_PITCH;
      this.targetPitch = clamp(this.targetPitch + pitchDelta * Math.min(1, room / PITCH_FEATHER), MIN_PITCH, MAX_PITCH);
    } else {
      this.quietTime = player.motion.skating ? 0 : this.quietTime + dt;
      // Avoid steering the player's movement while they strafe or back up.
      if (!riding && !this.resting && this.quietTime > AUTO_ALIGN_DELAY && input.moveX === 0 && input.moveZ >= 0) {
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

/**
 * Makes Pip see-through. The snowfolk share their materials, so while Pip is fading their meshes wear copies.
 */
class Fade {
  private readonly copies = new Map<Material, Material>();
  private readonly originals = new Map<Mesh, Material>();
  private opacity = 1;
  /** While the driver draws its first see-through picture, nobody takes the copies off. */
  private warming = false;

  constructor(private readonly root: Object3D) {}

  set(opacity: number): void {
    if (opacity > 0.995) {
      this.clear();
      return;
    }
    this.opacity = opacity;
    this.root.visible = opacity > 0.02;
    // Every time, as a change of clothes brings new meshes.
    this.root.traverse(this.wear);
  }

  /** Compiles the shaders, then draws Pip once with them: the driver only finishes them for a real picture. */
  async prepare(compile: (body: Object3D) => Promise<unknown>, drawn: () => Promise<unknown>): Promise<void> {
    this.set(0.99);
    const compiled = compile(this.root);
    this.clear();
    await compiled;
    this.warming = true;
    this.set(0.99);
    try {
      await drawn();
    } finally {
      this.warming = false;
      this.clear();
    }
  }

  clear(): void {
    if (this.warming || this.opacity === 1) return;
    this.opacity = 1;
    this.root.visible = true;
    for (const [mesh, material] of this.originals) mesh.material = material;
    this.originals.clear();
  }

  dispose(): void {
    this.clear();
    for (const copy of this.copies.values()) copy.dispose();
    this.copies.clear();
  }

  private readonly wear = (part: Object3D): void => {
    if (!(part instanceof Mesh) || Array.isArray(part.material)) return;
    const original = this.originals.get(part) ?? (part.material as Material);
    let copy = this.copies.get(original);
    if (!copy) {
      copy = original.clone();
      // Cloning leaves the shader patches behind.
      copy.onBeforeCompile = original.onBeforeCompile;
      copy.customProgramCacheKey = original.customProgramCacheKey;
      copy.transparent = true;
      this.copies.set(original, copy);
    }
    this.originals.set(part, original);
    copy.opacity = this.opacity;
    part.material = copy;
  };
}

export class FollowCamera implements CameraRig {
  private readonly x = new Spring(0);
  private readonly y = new Spring(0);
  private readonly z = new Spring(0);
  private readonly arm = new Spring(DEFAULT_ZOOM);
  /** Radians the boom has risen above the player's own pitch, and how much it is looking past Pip. */
  private readonly lift = new Spring(0);
  private readonly crowd = new Spring(0);
  /** Metres the camera has moved over Pip's shoulder, positive to the left. */
  private readonly shoulder = new Spring(0);
  private readonly opacity = new Spring(1);
  private readonly fov: Spring;
  private readonly defaultFov: number;
  private readonly anchor = new Vector3();
  private readonly direction = new Vector3();
  private readonly probe = new Vector3();
  private readonly side = new Vector3();
  private readonly fade: Fade | null;
  private enabled = true;
  private reducedMotion = false;
  private initialized = false;
  private lastTeleport = -1;
  private airborne = false;
  /** The height Pip last stood at. */
  private floor = 0;
  /** The room Pip is in, which has a calmer camera of its own. */
  private room: Room | null = null;
  private readonly indoors = new IndoorBoom();

  constructor(
    private readonly camera: PerspectiveCamera,
    private readonly player: Player & { readonly teleportCount?: number; readonly riding?: CarouselPassenger | null },
    private readonly physics: RapierWorld,
    private readonly orbit: CameraOrbit,
    body?: Object3D,
  ) {
    this.defaultFov = camera.fov;
    this.fov = new Spring(this.defaultFov);
    this.fade = body ? new Fade(body) : null;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    // Whoever takes the camera over must find Pip there.
    if (!enabled) {
      this.opacity.snap(1);
      this.fade?.clear();
    }
  }

  applySettings(settings: Settings): void {
    this.orbit.applySettings(settings);
    this.reducedMotion = settings.reducedMotion;
  }

  /** Null is outdoors. Call `snap` afterwards. */
  setInterior(room: Room | null): void {
    this.room = room;
  }

  /**
   * Behind Pip, or looking the way `yaw` says when behind them is no place for a camera. It then stays there
   * until the player moves or looks.
   */
  snap(yaw?: number): void {
    this.lastTeleport = this.player.teleportCount ?? 0;
    this.orbit.snap(yaw ?? this.player.heading, yaw !== undefined);
    this.x.snap(this.player.position.x);
    this.y.snap(this.player.position.y);
    this.z.snap(this.player.position.z);
    this.fov.snap(this.defaultFov);
    this.airborne = false;
    this.floor = this.player.position.y;
    this.initialized = true;
    this.place(0);
  }

  update(dt: number, _time?: number): void {
    if (!this.enabled || dt <= 0) return;
    if (this.player.riding) {
      this.rideView(this.player.riding);
      return;
    }
    if (!this.initialized || this.lastTeleport !== (this.player.teleportCount ?? 0)) {
      this.snap();
      return;
    }
    const position = this.player.position;
    this.x.update(position.x, 15, dt);
    this.follow(dt);
    this.z.update(position.z, 15, dt);
    this.place(dt);
  }

  private rideView(passenger: CarouselPassenger): void {
    const radial = passenger.outward;
    const look = this.orbit.yaw.value;
    // Keep the lens outside the deck and below the bunting. A level horizon and
    // steady height leave the horse's rise and fall visible within the picture.
    const boom = clamp(this.orbit.zoom.value - 1.6, 2.45, 3.45);
    this.anchor.set(passenger.saddle.x + radial.x * 1.7, 2.8, passenger.saddle.z + radial.z * 1.7);
    const tangent = 0.85 + look * 0.9;
    this.direction.set(radial.x * (boom - 1.7) + radial.z * tangent,
      clamp(this.orbit.pitch.value - DEFAULT_PITCH, -0.20, 0.28), radial.z * (boom - 1.7) - radial.x * tangent);
    const distance = this.direction.length();
    this.direction.multiplyScalar(1 / distance);
    const clear = this.physics.sphereCastDistance(this.anchor, this.direction, distance, 0.2);
    this.camera.position.copy(this.anchor).addScaledVector(this.direction, Math.max(0, Math.min(distance, clear - MARGIN)));
    const focus = 0.13 + look * 1.55;
    this.camera.lookAt(passenger.saddle.x - radial.z * focus,
      2.55 - 1.8 * (this.orbit.pitch.value - DEFAULT_PITCH), passenger.saddle.z + radial.x * focus);
    this.fade?.clear();
    if (this.camera.fov !== this.defaultFov) {
      this.camera.fov = this.defaultFov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Height. A hop happens within the picture; a fall the camera keeps up with. */
  private follow(dt: number): void {
    const { position, motion } = this.player;
    if (motion.grounded) this.floor = position.y;
    const rise = position.y - this.floor;
    // A little below is only the rounding of a landing.
    const falling = !motion.grounded && motion.verticalSpeed < 0 && rise < -0.1;
    const target = rise > 0
      ? this.floor + rise * HOP_SHARE + Math.max(0, rise - HOP_ROOM) * (1 - HOP_SHARE)
      : position.y + (falling ? motion.verticalSpeed * FALL_LEAD : 0);
    this.y.update(target, HEIGHT_FREQUENCY, dt);
    const behind = this.y.value > position.y + FALL_LAG;
    if (behind) this.y.value = position.y + FALL_LAG;
    if (behind || (this.airborne && motion.grounded)) {
      // No faster than a critically damped spring can stop from here, so it never dips and bobs back.
      const soft = Math.min(SETTLE_SPEED, HEIGHT_FREQUENCY * Math.max(0, this.y.value - position.y));
      this.y.velocity = Math.max(this.y.velocity, -soft);
    }
    this.airborne = !motion.grounded;
  }

  /** `dt` of 0 puts everything where it belongs at once. */
  private place(dt: number): void {
    const { position, motion } = this.player;
    const yaw = this.orbit.yaw.value;
    const own = clamp(this.orbit.pitch.value, MIN_PITCH, MAX_PITCH);
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    if (this.room) {
      this.probe.set(this.x.value, this.y.value, this.z.value);
      this.indoors.place(this.camera, this.room, this.physics,
        { smooth: this.probe, feet: position, yaw, pitch: own, zoom: this.orbit.zoom.value }, dt);
      this.showPip(dt);
      return;
    }
    this.anchor.set(position.x, position.y + ANCHOR_HEIGHT, position.z);
    this.rise(own, this.orbit.zoom.value, sin, cos, dt);
    const across = this.stepAside(sin, cos);

    const pitch = Math.min(STEEPEST, own + this.lift.value);
    const zoom = this.orbit.zoom.value;
    // Crowded, the boom is kept short, and short enough not to carry the camera above the risen height.
    const risen = Math.min(zoom, RISEN_BOOM, (RISEN_HEIGHT - ANCHOR_HEIGHT) / Math.max(0.01, Math.sin(pitch)));
    const boom = zoom + (risen - zoom) * Math.min(1, this.crowd.value * 2.5);
    const horizontal = Math.cos(pitch) * boom;
    this.direction.set(this.x.value + cos * across - sin * horizontal,
      this.y.value + ANCHOR_HEIGHT + Math.sin(pitch) * boom,
      this.z.value - sin * across - cos * horizontal).sub(this.anchor);
    const distance = this.direction.length();
    if (distance > 0) this.direction.multiplyScalar(1 / distance);
    const clear = this.physics.sphereCastDistance(this.anchor, this.direction, distance, RADIUS);
    const limit = clear < distance ? Math.max(0, clear - MARGIN) : distance;
    // Draw in ahead of a corner, clip at once on what is really in the way, and recover slowly.
    const wanted = Math.min(limit, this.foresee(distance));
    if (dt === 0) this.arm.snap(wanted);
    else this.arm.update(wanted, wanted < this.arm.value ? 10 : 5, dt);
    if (this.arm.value > limit) this.arm.snap(limit);
    this.camera.position.copy(this.anchor).addScaledVector(this.direction, Math.min(this.arm.value, limit));
    this.look(sin, cos, across);
    this.showPip(dt);

    const fov = this.reducedMotion || dt === 0
      ? this.defaultFov
      : this.fov.update(this.defaultFov + (motion.skating ? 1.3 : 3.5) * Math.min(1, motion.speed / 5.4), 5, dt);
    if (this.reducedMotion) this.fov.snap(fov);
    if (Math.abs(fov - this.camera.fov) > 0.001) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** With a wall close behind, the camera goes up over Pip's hat instead of into it. */
  private rise(own: number, zoom: number, sin: number, cos: number, dt: number): void {
    const level = Math.cos(own) * zoom;
    const near = Math.min(CROWDED, level);
    this.probe.set(-sin, 0, -cos);
    let free = this.physics.sphereCastDistance(this.anchor, this.probe, level, RADIUS);
    if (free < near) {
      // A wall also stands behind at least one side; a lamp post does not, and is left to the boom.
      free = Math.max(free, Math.min(this.beside(cos, sin, WALL_PROBE, level), this.beside(cos, sin, -WALL_PROBE, level)));
    }
    let lift = 0;
    let crowd = 0;
    let shoulder = 0;
    if (free < near) {
      crowd = 1 - Math.max(0, free - MARGIN) / near;
      const left = this.beside(cos, sin, WALL_PROBE, level);
      const right = this.beside(cos, sin, -WALL_PROBE, level);
      shoulder = SHOULDER * clamp((left - right) / SHOULDER_GAIN, -1, 1) * Math.min(1, crowd * 2);
      // What counts is the room behind where the camera is going. With little of it, a sideways step would
      // only push Pip out of the picture.
      const gained = Math.max(0, this.beside(cos, sin, this.within(cos, sin, shoulder), level) - MARGIN);
      shoulder = clamp(shoulder, -gained * SHOULDER_PER_METRE, gained * SHOULDER_PER_METRE);
      const room = Math.max(0, this.beside(cos, sin, this.within(cos, sin, shoulder), level) - MARGIN);
      // Under something low, going higher would only bring the camera closer again.
      this.probe.set(0, 1, 0);
      const climb = RISEN_HEIGHT - ANCHOR_HEIGHT;
      const headroom = this.physics.sphereCastDistance(this.anchor, this.probe, climb, RADIUS);
      const pitch = Math.min(STEEPEST, Math.atan2(headroom, room));
      // All the way up from halfway crowded, and from nothing where the crowding starts.
      lift = Math.max(0, pitch - own) * Math.min(1, crowd * 2);
    }
    if (dt === 0) {
      this.lift.snap(lift);
      this.crowd.snap(crowd);
      this.shoulder.snap(shoulder);
      return;
    }
    this.lift.update(lift, 9, dt);
    this.crowd.update(crowd, 9, dt);
    this.shoulder.update(shoulder, 7, dt);
  }

  /** As much of a sideways step as there is room for beside Pip. */
  private within(cos: number, sin: number, offset: number): number {
    const length = Math.abs(offset);
    if (length < 0.001) return 0;
    const side = Math.sign(offset);
    this.side.set(cos * side, 0, -sin * side);
    const free = this.physics.sphereCastDistance(this.anchor, this.side, length, RADIUS);
    return side * (free < length ? Math.max(0, free - MARGIN) : length);
  }

  /** Moves the boom's root over Pip's shoulder, and says how far it went. */
  private stepAside(sin: number, cos: number): number {
    const across = this.within(cos, sin, this.shoulder.value);
    this.anchor.x += cos * across;
    this.anchor.z -= sin * across;
    return across;
  }

  /** How long the boom should be, given what it would meet if it swung a little to either side. */
  private foresee(distance: number): number {
    const { x, y, z } = this.direction;
    let wanted = distance;
    for (const turn of WHISKERS) {
      const sin = Math.sin(turn);
      const cos = Math.cos(turn);
      for (let side = -1; side <= 1; side += 2) {
        this.side.set(x * cos + z * sin * side, y, z * cos - x * sin * side);
        const clear = this.physics.sphereCastDistance(this.anchor, this.side, distance, RADIUS);
        // The nearer to the boom's own line, the more it counts.
        if (clear < distance) wanted = Math.min(wanted, clear + (distance - clear) * (turn / WHISKER_REACH));
      }
    }
    return wanted;
  }

  /** Level room behind a point `offset` metres to the side of Pip. */
  private beside(cos: number, sin: number, offset: number, distance: number): number {
    this.side.set(this.anchor.x + cos * offset, this.anchor.y, this.anchor.z - sin * offset);
    return this.physics.sphereCastDistance(this.side, this.probe, distance, RADIUS);
  }

  private look(sin: number, cos: number, across: number): void {
    const crowd = this.crowd.value;
    const ahead = LOOK_AHEAD * crowd;
    this.camera.lookAt(this.x.value + cos * across + sin * ahead, this.y.value + LOOK_HEIGHT - LOOK_DROP * crowd,
      this.z.value - sin * across + cos * ahead);
  }

  /** Fades Pip out where the camera has ended up against them all the same. */
  private showPip(dt: number): void {
    if (!this.fade) return;
    const { position } = this.player;
    const eye = this.camera.position;
    const nearest = clamp(eye.y, position.y + 0.4, position.y + 1.35);
    const gap = Math.hypot(eye.x - position.x, eye.y - nearest, eye.z - position.z);
    const t = clamp((gap - FADE_GONE) / (FADE_SOLID - FADE_GONE), 0, 1);
    const wanted = t * t * (3 - 2 * t);
    if (dt === 0) this.opacity.snap(wanted);
    else this.opacity.update(wanted, 10, dt);
    this.fade.set(this.opacity.value);
  }

  /** Lets `compile` get the see-through Pip ready. Otherwise the game stops for a moment when the camera first comes close. */
  async prepareFade(compile: (body: Object3D) => Promise<unknown>, drawn: () => Promise<unknown>): Promise<void> {
    await this.fade?.prepare(compile, drawn);
  }

  dispose(): void {
    this.fade?.dispose();
  }
}
