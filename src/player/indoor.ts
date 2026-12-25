/**
 * The follow camera in a small room: a shorter boom that never leaves it. With a wall behind Pip it goes up and
 * widens instead of coming closer, and tips the view just far enough that Pip and the floor at their feet stay in.
 */
import { type PerspectiveCamera, Vector3 } from 'three';
import type { InteriorBuild } from '../contracts';
import { Spring } from './spring';

export type Room = Pick<InteriorBuild, 'bounds' | 'height'>;

/** The space between the lens and the walls, and under the ceiling. */
const WALL_GAP = 0.22;
const CEILING_GAP = 0.3;
const ANCHOR_HEIGHT = 1.1;
const RADIUS = 0.2;
/** The boom for each metre of the player's chosen zoom, and its limits. */
const ZOOM_SHARE = 0.62;
const SHORTEST = 1.9;
const LONGEST = 3.1;
/** Indoors the camera looks down a little more than outside. */
const EXTRA_PITCH = 0.12;
const MAX_PITCH = 0.95;
/** The highest a crowded camera goes above Pip's feet. */
const CROWDED_HEIGHT = 2.75;
const FOV = 56;
const CROWDED_FOV = 72;
/** The view aims this far past Pip, at this height over their feet. */
const AHEAD = 1.4;
const AIM_HEIGHT = 0.8;
/** Pip's height, and the margins kept from the bottom and top edges of the picture, in radians. */
const TALL = 1.45;
const FOOT_MARGIN = 0.08;
const HEAD_MARGIN = 0.1;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export interface Sweep {
  sphereCastDistance(from: Vector3, direction: Vector3, distance: number, radius: number): number;
}

/** Level distance from a point to the walls, less the gap, going the given way. */
export function wallDistance(x: number, z: number, dirX: number, dirZ: number, { bounds }: Room): number {
  const axis = (at: number, dir: number, low: number, high: number) =>
    Math.abs(dir) < 1e-6 ? Infinity : ((dir > 0 ? high - WALL_GAP : low + WALL_GAP) - at) / dir;
  return Math.max(0, Math.min(axis(x, dirX, bounds.min[0], bounds.max[0]), axis(z, dirZ, bounds.min[1], bounds.max[1])));
}

export interface Behind {
  /** Where the camera follows, smoothed, and where Pip really is. */
  smooth: Vector3;
  feet: Vector3;
  yaw: number;
  pitch: number;
  zoom: number;
}

export class IndoorBoom {
  private readonly back = new Spring(0);
  private readonly rise = new Spring(0);
  private readonly anchor = new Vector3();
  private readonly direction = new Vector3();
  private readonly aim = new Vector3();

  /** `dt` of 0 puts everything where it belongs at once. */
  place(camera: PerspectiveCamera, room: Room, physics: Sweep, { smooth, feet, yaw, pitch: own, zoom }: Behind, dt: number): void {
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const boom = clamp(zoom * ZOOM_SHARE, SHORTEST, LONGEST);
    const pitch = clamp(own + EXTRA_PITCH, 0.04, MAX_PITCH);
    const wanted = boom * Math.cos(pitch);
    const free = wallDistance(feet.x, feet.z, -sin, -cos, room);
    const back = Math.min(wanted, free);
    const crowd = 1 - back / wanted;
    const ceiling = room.height - CEILING_GAP;
    const easy = feet.y + ANCHOR_HEIGHT + boom * Math.sin(pitch);
    const rise = Math.min(ceiling, easy + (Math.min(ceiling, feet.y + CROWDED_HEIGHT) - easy) * crowd) - feet.y;

    if (dt === 0) {
      this.back.snap(back);
      this.rise.snap(rise);
    } else {
      this.back.update(back, 9, dt);
      this.rise.update(rise, 7, dt);
    }

    // Crowded, the camera follows Pip exactly: its lag would put them outside the picture.
    const x = smooth.x + (feet.x - smooth.x) * crowd;
    const z = smooth.z + (feet.z - smooth.z) * crowd;
    const reach = Math.min(this.back.value, free);
    const { position } = camera;
    position.set(
      clamp(x - sin * reach, room.bounds.min[0] + WALL_GAP, room.bounds.max[0] - WALL_GAP),
      Math.min(ceiling, smooth.y + this.rise.value),
      clamp(z - cos * reach, room.bounds.min[1] + WALL_GAP, room.bounds.max[1] - WALL_GAP),
    );
    this.clearFurniture(position, feet, physics, ceiling);

    // Level distance to Pip, along the way the camera looks.
    const gap = Math.max(0.05, (feet.x - position.x) * sin + (feet.z - position.z) * cos);
    const fov = FOV + (CROWDED_FOV - FOV) * crowd;
    const half = (fov * Math.PI) / 360;
    const low = Math.atan2(position.y - feet.y, gap) - half + FOOT_MARGIN;
    const high = Math.atan2(position.y - feet.y - TALL, gap) + half - HEAD_MARGIN;
    const gentle = Math.atan2(position.y - feet.y - AIM_HEIGHT, gap + AHEAD);
    const down = low <= high ? clamp(gentle, low, high) : (low + high) / 2;
    this.aim.set(position.x + sin * Math.cos(down), position.y - Math.sin(down), position.z + cos * Math.cos(down));
    camera.lookAt(this.aim);
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  /** Something tall between Pip and the lens: look over it, or failing that come in front of it. */
  private clearFurniture(position: Vector3, feet: Vector3, physics: Sweep, ceiling: number): void {
    this.anchor.set(feet.x, feet.y + ANCHOR_HEIGHT, feet.z);
    for (let attempt = 0; attempt < 2; attempt++) {
      this.direction.copy(position).sub(this.anchor);
      const distance = this.direction.length();
      if (distance === 0) return;
      this.direction.divideScalar(distance);
      const clear = physics.sphereCastDistance(this.anchor, this.direction, distance, RADIUS);
      if (clear >= distance - 0.05) return;
      if (attempt === 0 && position.y < ceiling - 0.05) position.y = ceiling;
      else {
        position.copy(this.anchor).addScaledVector(this.direction, Math.max(0, clear - 0.03));
        return;
      }
    }
  }
}
