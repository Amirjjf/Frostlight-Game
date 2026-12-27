import type { Vec3, WorldBuild } from '../contracts';

/** Offsets in metres along and across the heading from the end of the jetty. */
const BENDS = [[0, 0], [2.4, -0.5], [5, -0.8], [7.6, 0], [10, 1.8], [12.4, 3.3],
  [15, 3.7], [17.6, 2.9], [20.4, 1.3]] as const;

export function lakeTrailPattern(origin: Vec3, facing: number): Vec3[] {
  const sin = Math.sin(facing), cos = Math.cos(facing);
  return BENDS.map(([forward, across]) => [
    origin[0] + forward * sin + across * cos,
    origin[1],
    origin[2] + forward * cos - across * sin,
  ]);
}

export interface IcePatch {
  center: Vec3;
  radius: number;
}

/** Reuse the controller's existing grounded ice drag and skating animation on a supplied patch. */
export function iceTrailGroundKind(ground: WorldBuild['groundKind'], patches: readonly IcePatch[]): WorldBuild['groundKind'] {
  return (x, z) => {
    for (const { center, radius } of patches) {
      if ((x - center[0]) ** 2 + (z - center[2]) ** 2 <= radius ** 2) return 'ice';
    }
    return ground(x, z);
  };
}

/** Insert checkpoints along the pattern so the player follows legs as well as turns. */
export function iceCheckpoints(pattern: readonly Vec3[], spacing = 1.35): Vec3[] {
  if (!Number.isFinite(spacing) || spacing <= 0 || pattern.length < 2) throw new Error('Invalid ice pattern');
  const checkpoints: Vec3[] = [pattern[0]];
  for (let i = 1; i < pattern.length; i++) {
    const [x, y, z] = pattern[i - 1];
    const [toX, toY, toZ] = pattern[i];
    const pieces = Math.ceil(Math.hypot(toX - x, toZ - z) / spacing);
    for (let j = 1; j <= pieces; j++) {
      const t = j / pieces;
      checkpoints.push([x + (toX - x) * t, y + (toY - y) * t, z + (toZ - z) * t]);
    }
  }
  if (checkpoints.length < 2) throw new Error('Ice pattern needs some distance');
  return checkpoints;
}

export class IceTrace {
  readonly checkpoints: readonly Vec3[];
  done = 0;
  private x = 0;
  private z = 0;
  private hadContact = false;

  constructor(pattern: readonly Vec3[], readonly tolerance = 0.9) {
    if (!Number.isFinite(tolerance) || tolerance <= 0) throw new Error('Invalid ice trace tolerance');
    this.checkpoints = iceCheckpoints(pattern);
  }

  get complete() { return this.done === this.checkpoints.length; }

  reset(done = 0): void {
    this.done = Number.isInteger(done) ? Math.max(0, Math.min(this.checkpoints.length, done)) : 0;
    this.hadContact = false;
  }

  update(dt: number, x: number, y: number, z: number, onIce: boolean, sweepFromPrevious = true): void {
    if (dt <= 0 || this.complete) return;
    const dx = x - this.x;
    const dz = z - this.z;
    const lengthSq = dx * dx + dz * dz;
    const sweep = sweepFromPrevious && onIce && this.hadContact && lengthSq > 0 && lengthSq <= Math.max(0.9, dt * 8) ** 2;
    const oldX = this.x;
    const oldZ = this.z;
    this.x = x;
    this.z = z;
    this.hadContact = onIce;
    if (!onIce) return;
    let t = 0;
    while (!this.complete) {
      const [goalX, goalY, goalZ] = this.checkpoints[this.done];
      if (Math.abs(y - goalY) > 0.55) return;
      if (!sweep) {
        if ((x - goalX) ** 2 + (z - goalZ) ** 2 <= this.tolerance ** 2) this.done++;
        return;
      }
      const closest = Math.max(t, Math.min(1, ((goalX - oldX) * dx + (goalZ - oldZ) * dz) / lengthSq));
      if ((oldX + closest * dx - goalX) ** 2 + (oldZ + closest * dz - goalZ) ** 2 > this.tolerance ** 2) return;
      this.done++;
      t = closest;
    }
  }
}
