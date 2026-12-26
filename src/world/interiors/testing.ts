import { MeshBasicMaterial } from 'three';
import type { ColliderDesc, InteriorBuild, WorldInput } from '../../contracts';
import { createRandom } from '../../core/random';

/** For the tests of the rooms: a room without a renderer, and the floor as Pip can walk it. */

/** Pip's body, and how high a step Pip walks over. */
export const RADIUS = 0.39;
const HEAD = 1.3;
export const CELL = 0.05;

export function roomInput(): WorldInput {
  const material = new MeshBasicMaterial();
  return {
    quality: 'high', random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  };
}

/** Distance over the floor from a point to a collider that stands in a snowman's way, negative inside. */
function clearance(collider: ColliderDesc, x: number, z: number): number {
  if (collider.shape === 'mesh') return Infinity;
  const [cx, cy, cz] = collider.position, tall = collider.shape === 'box' ? collider.halfSize[1] : collider.halfHeight;
  if (cy + tall < 0.05 || cy - tall > HEAD) return Infinity;
  const dx = x - cx, dz = z - cz;
  if (collider.shape === 'cylinder') return Math.hypot(dx, dz) - collider.radius;
  const a = collider.rotationY ?? 0;
  const lx = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - collider.halfSize[0], lz = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - collider.halfSize[2];
  return lx > 0 || lz > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz);
}

export const nearest = (room: InteriorBuild, x: number, z: number) => Math.min(...room.colliders.map((collider) => clearance(collider, x, z)));

/** Every place Pip can walk to from the entry, as cells of the floor. `cutOff` lists open places that no way leads to. */
export function reachable(room: InteriorBuild): { has(x: number, z: number): boolean; area: number; cutOff: string[] } {
  const { min, max } = room.bounds, nx = Math.round((max[0] - min[0]) / CELL) + 1, nz = Math.round((max[1] - min[1]) / CELL) + 1;
  const free = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) if (nearest(room, min[0] + i * CELL, min[1] + k * CELL) > RADIUS) free[k * nx + i] = 1;
  const cell = (x: number, z: number) => Math.round((z - min[1]) / CELL) * nx + Math.round((x - min[0]) / CELL);
  const queue = [cell(room.entry[0], room.entry[2])];
  seen[queue[0]!] = 1;
  let count = 0;
  while (queue.length) {
    const at = queue.pop()!;
    count++;
    for (const next of [at - 1, at + 1, at - nx, at + nx]) if (free[next] && !seen[next]) { seen[next] = 1; queue.push(next); }
  }
  const cutOff: string[] = [];
  free.forEach((open, i) => { if (open && !seen[i]) cutOff.push(`${(min[0] + (i % nx) * CELL).toFixed(2)} ${(min[1] + Math.floor(i / nx) * CELL).toFixed(2)}`); });
  return { has: (x, z) => seen[cell(x, z)] === 1, area: count * CELL * CELL, cutOff };
}
