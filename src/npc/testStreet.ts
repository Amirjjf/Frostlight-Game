/** The running street for tests: the real world, its colliders and physics, and a Pip who only stands. */
import { MeshBasicMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import type { ColliderDesc, GameContext, Player, Vec3, WorldBuild } from '../contracts';
import { createEventBus } from '../core/events';
import { createRandom } from '../core/random';
import { createPhysics } from '../physics';
import { WinterMaterials } from '../render/materials';
import { buildWorld } from '../world';

const material = new MeshBasicMaterial();

export function buildStreet(): Promise<WorldBuild> {
  return buildWorld({
    quality: 'high',
    random: createRandom(1224),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  });
}

export async function createContext(world: WorldBuild) {
  const physics = await createPhysics();
  physics.addColliders(world.colliders);
  const materials = new WinterMaterials();
  /** Set `square` to light it, as the story or a load would. */
  const restoration = { square: 0 };
  const context = {
    scene: new Scene(),
    camera: new PerspectiveCamera(50, 16 / 9, 0.1, 600),
    events: createEventBus(),
    materials,
    lights: { getRestoration: (district: string) => (district === 'square' ? restoration.square : 1) },
    physics,
    random: createRandom(1224),
  } as unknown as GameContext & { physics: typeof physics };
  return Object.assign(context, { restoration });
}

export const noInteractions = { add: () => () => {}, update() {}, dispose() {} };

export function createStandingPip(x: number, z: number, heading = 0) {
  const state = { heading, teleports: 0, enabled: true };
  const position = new Vector3(x, 0, z);
  const player: Player & { readonly teleportCount: number } = {
    position,
    get heading() {
      return state.heading;
    },
    get teleportCount() {
      return state.teleports;
    },
    motion: { speed: 0, turn: 0, grounded: true, verticalSpeed: 0, skating: false },
    teleport(to: Vec3, facing = state.heading) {
      position.set(...to);
      state.heading = facing;
      state.teleports++;
    },
    setEnabled(enabled) {
      state.enabled = enabled;
    },
    update() {},
    dispose() {},
  };
  return player;
}

/** How far a point is outside the nearest solid: zero or less means inside one. */
export function outside(point: Vector3, colliders: readonly ColliderDesc[]): number {
  let nearest = Infinity;
  for (const solid of colliders) {
    if (solid.shape === 'mesh') continue;
    const dx = point.x - solid.position[0];
    const dy = point.y - solid.position[1];
    const dz = point.z - solid.position[2];
    let gap: number;
    if (solid.shape === 'cylinder') {
      gap = Math.max(Math.hypot(dx, dz) - solid.radius, Math.abs(dy) - solid.halfHeight);
    } else {
      const sin = Math.sin(solid.rotationY ?? 0);
      const cos = Math.cos(solid.rotationY ?? 0);
      const [hx, hy, hz] = solid.halfSize;
      gap = Math.max(Math.abs(dx * cos - dz * sin) - hx, Math.abs(dy) - hy, Math.abs(dx * sin + dz * cos) - hz);
    }
    nearest = Math.min(nearest, gap);
  }
  return nearest;
}
