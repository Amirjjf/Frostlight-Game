/** Flat-ground maths for the snowfolk: angles and keeping bodies out of static colliders. */
import type { ColliderDesc } from '../contracts';

export interface Point {
  x: number;
  z: number;
}

/** The angle brought into -π..π. */
export const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Heading from one point to another. 0 faces +Z, as everywhere in the game. */
export const headingTo = (fromX: number, fromZ: number, toX: number, toZ: number) => Math.atan2(toX - fromX, toZ - fromZ);

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Colliders lower than this are floor, not obstacle. */
const STEP_HEIGHT = 0.2;

interface Box {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
  cos: number;
  sin: number;
  reach: number;
}

interface Circle {
  x: number;
  z: number;
  radius: number;
}

export interface Obstacles {
  /** Moves the point out of every obstacle closer than `radius`. */
  resolve(point: Point, radius: number): void;
  /** Distance to the nearest obstacle; negative inside one. */
  clearance(x: number, z: number): number;
}

export function createObstacles(colliders: readonly ColliderDesc[]): Obstacles {
  const boxes: Box[] = [];
  const circles: Circle[] = [];
  for (const collider of colliders) {
    if (collider.shape === 'mesh') continue;
    const [x, y, z] = collider.position;
    if (collider.shape === 'cylinder') {
      if (y + collider.halfHeight >= STEP_HEIGHT) circles.push({ x, z, radius: collider.radius });
      continue;
    }
    const [halfX, halfY, halfZ] = collider.halfSize;
    if (y + halfY < STEP_HEIGHT) continue;
    const turn = collider.rotationY ?? 0;
    boxes.push({ x, z, halfX, halfZ, cos: Math.cos(turn), sin: Math.sin(turn), reach: Math.hypot(halfX, halfZ) });
  }

  return {
    resolve(point, radius) {
      for (const circle of circles) {
        const dx = point.x - circle.x;
        const dz = point.z - circle.z;
        const min = circle.radius + radius;
        const squared = dx * dx + dz * dz;
        if (squared >= min * min || squared === 0) continue;
        const scale = min / Math.sqrt(squared);
        point.x = circle.x + dx * scale;
        point.z = circle.z + dz * scale;
      }
      for (const box of boxes) {
        const dx = point.x - box.x;
        const dz = point.z - box.z;
        const bound = box.reach + radius;
        if (dx * dx + dz * dz >= bound * bound) continue;
        let x = dx * box.cos - dz * box.sin;
        let z = dx * box.sin + dz * box.cos;
        const overX = Math.abs(x) - box.halfX;
        const overZ = Math.abs(z) - box.halfZ;
        if (overX >= radius || overZ >= radius) continue;
        if (overX > 0 || overZ > 0) {
          const nearX = clamp(x, -box.halfX, box.halfX);
          const nearZ = clamp(z, -box.halfZ, box.halfZ);
          const distance = Math.hypot(x - nearX, z - nearZ);
          if (distance >= radius) continue;
          x = nearX + ((x - nearX) / distance) * radius;
          z = nearZ + ((z - nearZ) / distance) * radius;
        } else if (overX > overZ) {
          x = (x < 0 ? -1 : 1) * (box.halfX + radius);
        } else {
          z = (z < 0 ? -1 : 1) * (box.halfZ + radius);
        }
        point.x = box.x + x * box.cos + z * box.sin;
        point.z = box.z - x * box.sin + z * box.cos;
      }
    },
    clearance(px, pz) {
      let best = Infinity;
      for (const circle of circles) best = Math.min(best, Math.hypot(px - circle.x, pz - circle.z) - circle.radius);
      for (const box of boxes) {
        const dx = px - box.x;
        const dz = pz - box.z;
        const x = Math.abs(dx * box.cos - dz * box.sin) - box.halfX;
        const z = Math.abs(dx * box.sin + dz * box.cos) - box.halfZ;
        best = Math.min(best, x > 0 || z > 0 ? Math.hypot(Math.max(0, x), Math.max(0, z)) : Math.max(x, z));
      }
      return best;
    },
  };
}
