/**
 * Pip walks through a door, with the camera close behind. Each way has two halves, one in the street and one in
 * the room, and in both the camera stands the same way to Pip, so that the picture can melt from one into the other
 * without a jump. Nothing here allocates once a passage is under way.
 */
import { type PerspectiveCamera, Vector3 } from 'three';
import type { Door, InteriorBuild, Motion, Player, Snowfolk, Vec3 } from '../contracts';
import { alongDoor, acrossDoor, type Doors } from '../core/doors';

/** How strong the gold is as the picture changes. */
const GOLD = 0.62;
const GOLD_IN = 0.3;
const GOLD_OUT = 0.6;
const MELT_SECONDS = 0.55;
/** Going in: how long the camera takes to come in behind Pip, and the pace at least and at most. */
const GATHER = 0.6;
const PACE = 2.1;
const STREET_SECONDS = 1.3;
/** Where Pip walks to before the door, and how far in the picture changes. */
const PORCH = 0.75;
const DEEP = 0.95;
/** In the room: the last steps in, and the steps to the door going out. */
const LAST_STEPS = 1.1;
const LAST_SECONDS = 0.9;
const SHORT_OF_DOOR = 0.45;
const TO_DOOR = 0.6;
/** Going out: where in the hallway Pip is first seen, and how long the camera takes to fall back at the end. */
const FROM = 0.65;
const SETTLE = 0.5;
/** The hallway's back wall, which the camera stays clear of. */
const BACK = 1.95;

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const smooth = (value: number) => {
  const x = clamp(value);
  return x * x * (3 - 2 * x);
};

/** A camera: where it is, what it looks at, and how wide. */
interface Shot {
  position: Vector3;
  target: Vector3;
  fov: number;
}
const shot = (): Shot => ({ position: new Vector3(), target: new Vector3(), fov: 50 });

export interface PassageDeps {
  doors: Doors;
  camera: PerspectiveCamera;
  player: Pick<Player, 'position' | 'heading' | 'teleport'> & { setHeld(held: boolean): void };
  pip: Pick<Snowfolk, 'setMotion'>;
  rig: { snap(yaw?: number): void; setEnabled(enabled: boolean): void };
  groundHeight(x: number, z: number): number;
}

export interface Way {
  /** The name of the door in the street. */
  door: string;
  room: InteriorBuild;
  /** True on the way into the room. */
  inward: boolean;
  /** Where Pip ends up in the street, and how far the camera is swung from straight behind them there. */
  outside: { position: Vec3; facing: number; turn: number };
  /** Draws the other side. Pip has been put where the camera should be worked out from. */
  change(room: InteriorBuild | null): void;
  done(): void;
}

export class Passage {
  /** The veil of gold, and how much of the old picture still lies over the new one. */
  glow = 0;
  still = 0;
  private way: Way | null = null;
  private door: Door | null = null;
  private release: (() => void) | null = null;
  private time = 0;
  /** False before the picture changes, true after. */
  private across = false;
  private waitingToChange = false;
  /** Metres walked on this side. */
  private walked = 0;
  private pace = PACE;
  private heading = 0;
  private settleAt = -1;
  private readonly from = new Vector3();
  private readonly via = new Vector3();
  private readonly to = new Vector3();
  private readonly at = new Vector3();
  private readonly motion: Motion = { speed: 0, turn: 0, grounded: true, verticalSpeed: 0, skating: false };
  private readonly first = shot();
  private readonly last = shot();
  private readonly follow = shot();
  private readonly aim = new Vector3();
  private readonly bend = new Vector3();
  private readonly spot: [number, number, number] = [0, 0, 0];

  constructor(private readonly deps: PassageDeps) {}

  get busy(): boolean {
    return this.way !== null;
  }

  /** The room of the passage under way. */
  get room(): InteriorBuild | null {
    return this.way?.room ?? null;
  }

  /** True when the picture is about to change and the last one of this side should be kept. */
  get turning(): boolean {
    return this.waitingToChange;
  }

  start(way: Way): boolean {
    const door = this.deps.doors.get(way.door);
    if (this.way || !door) return false;
    const { camera, player, rig } = this.deps;
    this.way = way;
    this.door = door;
    this.time = this.walked = this.glow = this.still = 0;
    this.across = this.waitingToChange = false;
    this.settleAt = -1;
    this.heading = player.heading;
    this.from.copy(player.position);
    this.at.copy(this.from);
    this.first.position.copy(camera.position);
    camera.getWorldDirection(this.first.target);
    this.first.target.multiplyScalar(Math.max(1, camera.position.distanceTo(player.position))).add(camera.position);
    this.first.fov = camera.fov;
    player.setHeld(true);
    rig.setEnabled(false);
    if (way.inward) {
      this.release = this.deps.doors.hold(way.door);
      this.toStreet(this.via, 0, PORCH);
      this.toStreet(this.to, 0, -DEEP);
      const length = this.from.distanceTo(this.via) + this.via.distanceTo(this.to);
      this.pace = Math.max(PACE, length / STREET_SECONDS);
    } else {
      // Up to the door of the room, stopping short of it.
      const [x, y, z] = way.room.exit;
      const out = way.room.entryFacing + Math.PI;
      this.to.set(x - Math.sin(out) * SHORT_OF_DOOR, y, z - Math.cos(out) * SHORT_OF_DOOR);
      this.via.copy(this.to);
      this.pace = Math.max(0.6, this.from.distanceTo(this.to) / (TO_DOOR - 0.1));
    }
    return true;
  }

  update(dt: number): void {
    const { way } = this;
    if (!way || dt <= 0 || this.waitingToChange) return;
    this.time += dt;
    let pace = this.pace;
    const toVia = this.from.distanceTo(this.via);
    const length = toVia + this.via.distanceTo(this.to);
    // Not into a door that is still swinging.
    const limit = way.inward && !this.across && this.deps.doors.amount(way.door) < 0.7 ? Math.min(length, toVia + 0.25) : length;
    const before = this.walked;
    if (way.inward && this.across) pace = LAST_STEPS / LAST_SECONDS * (1.25 - 0.5 * clamp(this.time / LAST_SECONDS));
    this.walked = Math.min(limit, this.walked + pace * dt);
    this.motion.speed = (this.walked - before) / dt;
    this.place(toVia);

    if (!this.across) {
      if (way.inward) {
        this.glow = GOLD * smooth(1 - (length - this.walked) / (this.pace * GOLD_IN));
        this.waitingToChange = this.walked >= length - 1e-3;
      } else {
        this.glow = GOLD * smooth((this.time - (TO_DOOR - GOLD_IN)) / GOLD_IN);
        this.waitingToChange = this.time >= TO_DOOR;
      }
      return;
    }
    this.still = 1 - smooth(this.time / MELT_SECONDS);
    this.glow = GOLD * (1 - smooth(this.time / GOLD_OUT));
    if (way.inward) {
      if (this.time >= LAST_SECONDS) this.finish();
      return;
    }
    const along = alongDoor(this.door!, this.at.x, this.at.z);
    // The door shuts behind them.
    if (along > 0.6 && this.release) {
      this.release();
      this.release = null;
    }
    if (this.settleAt < 0 && along > 1.6) this.settleAt = this.time;
    if (this.settleAt >= 0 && this.walked >= length && this.time - this.settleAt >= SETTLE) this.finish();
  }

  /** The other side of the door, once the last picture of this one has been kept. */
  change(): void {
    const { way } = this;
    if (!way || !this.waitingToChange) return;
    const { player, rig, camera } = this.deps;
    this.waitingToChange = false;
    this.across = true;
    this.time = this.walked = 0;
    this.still = 1;
    // First where Pip will end up, so that the follow camera can say how that looks.
    if (way.inward) {
      const { entry, entryFacing } = way.room;
      player.teleport(entry, entryFacing);
      way.change(way.room);
      rig.snap();
      this.to.set(...entry);
      this.from.set(entry[0] - Math.sin(entryFacing) * LAST_STEPS, entry[1], entry[2] - Math.cos(entryFacing) * LAST_STEPS);
      this.heading = entryFacing;
      this.release?.();
      this.release = null;
    } else {
      const { position, facing, turn } = way.outside;
      player.teleport(position, facing);
      way.change(null);
      rig.snap(facing + turn);
      this.to.set(...position);
      this.toStreet(this.from, 0, -FROM);
      this.heading = facing;
      this.pace = PACE;
      this.release = this.deps.doors.hold(way.door, true);
    }
    this.last.position.copy(camera.position);
    camera.getWorldDirection(this.last.target);
    this.last.target.multiplyScalar(Math.max(1, camera.position.distanceTo(player.position))).add(camera.position);
    this.last.fov = camera.fov;
    this.via.copy(this.from);
    this.at.copy(this.from);
    this.motion.speed = this.pace;
    this.pose();
  }

  /** Puts Pip and the camera where this moment has them. Runs after the physics, which would put Pip back. */
  pose(): void {
    const { way } = this;
    if (!way) return;
    const { player, pip, rig, camera } = this.deps;
    rig.setEnabled(false);
    this.spot[0] = this.at.x;
    this.spot[1] = this.at.y;
    this.spot[2] = this.at.z;
    player.teleport(this.spot, this.heading);
    pip.setMotion(this.motion);

    const inStreet = way.inward !== this.across;
    const { follow, at } = this;
    const sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    let from = follow, to = follow, blend = 0;
    if (way.inward && inStreet) {
      // Behind Pip on the line of the way in, seen from the door and not from how Pip happens to face.
      const door = this.door!;
      const along = alongDoor(door, at.x, at.z);
      this.toStreet(follow.position, acrossDoor(door, at.x, at.z) * 0.4, along + 2);
      follow.position.y = door.position[1] + 1.66;
      this.toStreet(follow.target, 0, along - 0.9);
      follow.target.y = door.position[1] + 0.86;
      follow.fov = 54;
      from = this.first;
      blend = smooth(this.time / GATHER);
    } else if (way.inward) {
      follow.position.set(at.x - sin * 1.25, at.y + 1.8, at.z - cos * 1.25);
      follow.target.set(at.x + sin * 0.9, at.y + 0.75, at.z + cos * 0.9);
      follow.fov = 62;
      to = this.last;
      blend = smooth(this.time / LAST_SECONDS);
    } else if (!inStreet) {
      follow.position.set(at.x - sin * 1.9, at.y + 1.8, at.z - cos * 1.9);
      follow.target.set(at.x + sin * 0.8, at.y + 0.9, at.z + cos * 0.8);
      follow.fov = 62;
      from = this.first;
      blend = smooth(this.time / (TO_DOOR - 0.1));
    } else {
      const door = this.door!;
      const along = alongDoor(door, at.x, at.z);
      this.toStreet(follow.position, 0, Math.max(-BACK, along - 1.45));
      follow.position.y = door.position[1] + 1.58;
      this.toStreet(follow.target, 0, along + 1.2);
      follow.target.y = door.position[1] + 0.82;
      follow.fov = 64;
      to = this.last;
      blend = this.settleAt < 0 ? 0 : smooth((this.time - this.settleAt) / SETTLE);
    }
    camera.position.lerpVectors(from.position, to.position, blend);
    if (!way.inward && inStreet && blend > 0) {
      // Round and not straight across, out from the wall and rising late, so as to pass clear of the shop's awning.
      const door = this.door!;
      this.toStreet(this.bend, acrossDoor(door, to.position.x, to.position.z) * 0.25,
        alongDoor(door, to.position.x, to.position.z) + 0.9);
      this.bend.y = from.position.y;
      camera.position.copy(from.position).multiplyScalar((1 - blend) * (1 - blend))
        .addScaledVector(this.bend, 2 * blend * (1 - blend)).addScaledVector(to.position, blend * blend);
    }
    this.aim.lerpVectors(from.target, to.target, blend);
    camera.lookAt(this.aim);
    const fov = from.fov + (to.fov - from.fov) * blend;
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /** Drops the passage where it is. Pip stays put and is given back the controls. */
  cancel(): void {
    if (!this.way) return;
    this.way = this.door = null;
    this.release?.();
    this.release = null;
    this.waitingToChange = false;
    this.glow = this.still = 0;
    this.deps.player.setHeld(false);
    this.deps.rig.setEnabled(true);
  }

  private finish(): void {
    const { way } = this;
    const { player, rig, pip } = this.deps;
    if (!way) return;
    this.spot[0] = this.to.x;
    this.spot[1] = this.to.y;
    this.spot[2] = this.to.z;
    player.teleport(this.spot, this.heading);
    this.motion.speed = 0;
    pip.setMotion(this.motion);
    if (way.inward) rig.snap();
    else rig.snap(way.outside.facing + way.outside.turn);
    this.cancel();
    way.done();
  }

  /** Moves `at` to where `walked` metres of the way are, facing along it. */
  private place(toVia: number): void {
    const first = this.walked < toVia || this.via.distanceTo(this.to) < 1e-3;
    const a = first ? this.from : this.via;
    const b = first ? this.via : this.to;
    const leg = a.distanceTo(b);
    if (leg < 1e-3) return;
    this.at.lerpVectors(a, b, clamp((this.walked - (first ? 0 : toVia)) / leg));
    if (this.way!.inward !== this.across) this.at.y = this.deps.groundHeight(this.at.x, this.at.z);
    const wanted = Math.atan2(b.x - a.x, b.z - a.z);
    this.heading += Math.atan2(Math.sin(wanted - this.heading), Math.cos(wanted - this.heading)) * 0.3;
  }

  /** A point of the street seen from the door: to the side of its middle line, and out from the threshold. */
  private toStreet(out: Vector3, across: number, along: number): void {
    const { position: [x, y, z], facing } = this.door!;
    const sin = Math.sin(facing), cos = Math.cos(facing);
    out.set(x + sin * along + cos * across, 0, z + cos * along - sin * across);
    out.y = along > 0 ? this.deps.groundHeight(out.x, out.z) : y;
  }
}
