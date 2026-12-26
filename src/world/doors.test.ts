import { LOD, Mesh, MeshBasicMaterial, type BufferAttribute } from 'three';
import { beforeAll, expect, test } from 'vitest';
import type { ColliderDesc, LampDesc, Vec3, WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import { buildWorld } from './index';
import type { HingedDoor } from './parts/door';

const material = new MeshBasicMaterial(), lamps: LampDesc[] = [];
let world: WorldBuild, doors: [string, HingedDoor][];
/** Every vertex buffer of the world once, with the places it had while all doors were shut. */
const buffers = new Map<BufferAttribute, Float32Array>();

beforeAll(async () => {
  world = await buildWorld({
    quality: 'high', random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp: (lamp) => void lamps.push(lamp), setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
  doors = [...world.doors!] as [string, HingedDoor][];
  world.root.traverse((o) => {
    if (!(o instanceof Mesh) || o instanceof LOD || o.name.startsWith('hall-')) return;
    const position = o.geometry.getAttribute('position') as BufferAttribute;
    if (!buffers.has(position)) buffers.set(position, (position.array as Float32Array).slice());
  });
}, 40_000);

/** A place seen from a door: across to the right, up from the threshold, and out into the street. */
function from(door: HingedDoor, x: number, y: number, z: number): Vec3 {
  const dx = x - door.position[0], dz = z - door.position[2], s = Math.sin(door.facing), c = Math.cos(door.facing);
  return [dx * c - dz * s, y - door.position[1], dx * s + dz * c];
}

/** The leaf at some opening, found by what moves when the door does. */
function leafAt(door: HingedDoor, amount: number): Vec3[] {
  const points: Vec3[] = [];
  door.setOpen(0.5);
  const moved = [...buffers].map(([attribute, shut]) => {
    const now = attribute.array, out: number[] = [];
    for (let i = 0; i < shut.length; i += 3) if (now[i] !== shut[i] || now[i + 1] !== shut[i + 1] || now[i + 2] !== shut[i + 2]) out.push(i);
    return [attribute, out] as const;
  });
  door.setOpen(amount);
  for (const [attribute, list] of moved) for (const i of list) points.push(from(door, attribute.array[i], attribute.array[i + 1], attribute.array[i + 2]));
  door.setOpen(0);
  return points;
}

/** Room for somebody of height 1.35 whose feet stand at `y` and who climbs a step; negative inside a solid thing. */
function room(colliders: readonly ColliderDesc[], x: number, y: number, z: number): number {
  let best = Infinity;
  for (const c of colliders) {
    if (c.shape === 'mesh') continue;
    const [cx, cy, cz] = c.position, tall = c.shape === 'box' ? c.halfSize[1] : c.halfHeight;
    if (cy + tall < y + 0.3 || cy - tall > y + 1.35) continue;
    const dx = x - cx, dz = z - cz;
    if (c.shape === 'cylinder') { best = Math.min(best, Math.hypot(dx, dz) - c.radius); continue; }
    const a = c.rotationY ?? 0;
    const lx = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) - c.halfSize[0], lz = Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) - c.halfSize[2];
    best = Math.min(best, lx > 0 || lz > 0 ? Math.hypot(Math.max(0, lx), Math.max(0, lz)) : Math.max(lx, lz));
  }
  return best;
}

test('the doors of the shops and of the townsfolk open, and each has its spot', () => {
  expect([...world.doors!.keys()].sort()).toEqual(['row-door-bakery', 'row-door-clockmaker', 'row-door-cocoa', 'row-door-guild', 'row-door-toymaker']);
  for (const [id, door] of doors) {
    const spot = world.spots.get(id)!;
    expect(spot, id).toBeDefined();
    const [across, , out] = from(door, ...spot.position);
    expect(Math.abs(across), id).toBeLessThan(0.1);
    expect(out, id).toBeGreaterThan(0.8);
    expect(Math.cos(spot.facing - door.facing), id).toBeGreaterThan(0.99);
  }
});

test('a door swings inwards without cutting through its frame, and then leaves its way clear', () => {
  for (const [id, door] of doors) {
    const half = door.width / 2 + 0.04, shut = leafAt(door, 0), front = Math.max(...shut.map((p) => p[2]));
    expect(shut.length, id).toBeGreaterThan(500);
    for (const amount of [0.05, 0.15, 0.3, 0.5, 0.7, 0.85, 1]) {
      const leaf = leafAt(door, amount);
      // Never further out than it was, and within the opening as long as it is between the posts.
      expect(Math.max(...leaf.map((p) => p[2])), `${id} at ${amount}`).toBeLessThan(front + 0.012);
      const between = leaf.filter((p) => p[2] > -0.24);
      expect(Math.max(0, ...between.map((p) => Math.abs(p[0]))), `${id} at ${amount}`).toBeLessThan(half + 0.03);
    }
    const open = leafAt(door, 1), left = Math.max(-half, ...open.filter((p) => p[0] < 0).map((p) => p[0])), right = Math.min(half, ...open.filter((p) => p[0] >= 0).map((p) => p[0]));
    expect(right - left, `${id} clear width`).toBeGreaterThan(0.8);
  }
});

test('a shut door is part of the wall, an open one lets people in and round the corner', () => {
  for (const [id, door] of doors) {
    expect(world.colliders, id).toContain(door.leaf);
    const open = world.colliders.filter((c) => c !== door.leaf), [sx, , sz] = door.position, s = Math.sin(door.facing), c = Math.cos(door.facing);
    let last: [number, number] = [sx, sz];
    for (let v = 1.2; v >= -door.depth - 1e-6; v -= 0.1) {
      const x = sx + s * v, z = sz + c * v, floor = world.groundHeight(x, z);
      expect(room(open, x, Math.max(floor, 0), z), `${id}, ${v.toFixed(1)} m`).toBeGreaterThan(0.39);
      if (v < 0.2) expect(room(world.colliders, x, Math.max(floor, 0), z), `${id} shut, ${v.toFixed(1)} m`).toBeLessThan(v > -1.4 ? 0 : 1);
      if (v < 0) {
        // Boards under the feet, and no snow through them.
        expect(world.groundKind(x, z), id).toBe('wood');
        expect(floor, id).toBeCloseTo(door.position[1], 1);
      }
      last = [x, z];
    }
    for (let t = 0; t <= 1; t += 0.1) {
      const x = last[0] + (door.inside[0] - last[0]) * t, z = last[1] + (door.inside[2] - last[1]) * t;
      expect(room(open, x, world.groundHeight(x, z), z), `${id} to the corner, ${t.toFixed(1)}`).toBeGreaterThan(0.39);
    }
    // Nobody in the street sees who stands there: the wall beside the door hides them.
    expect(Math.abs(from(door, ...door.inside)[0]), id).toBeGreaterThan(door.width / 2 + 0.8);
  }
});

test('hallway and light are there only while the door is open', () => {
  for (const [id, door] of doors) {
    const hall = world.root.getObjectByName(`hall-${id.slice('row-door-'.length)}`)!;
    expect(lamps, id).toContain(door.lamp);
    for (const [amount, visible] of [[0, false], [0.3, true], [1, true], [0, false]] as const) {
      door.setOpen(amount);
      expect(hall.visible, id).toBe(visible);
      expect(door.lamp.intensity > 0, id).toBe(visible);
    }
  }
  // Shut again, every leaf is exactly where it was.
  for (const [attribute, shut] of buffers) expect(shut.every((v, i) => v === attribute.array[i])).toBe(true);
});
