import { Box3, Color, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, LOD, Sphere, Vector3, type Camera, type Object3D } from 'three';
import type { LightDirector, MaterialLibrary } from '../contracts';
import { gameStore } from '../state';
import { buildLane, PARCELS, type LaneBake } from './districts/lane';
import { isLit, MeshBuffer } from './kit/builder';
import { BLEND, levelMaterial } from './kit/fade';
import { resolveMaterial } from './kit/instances';
import { seeded } from './kit/math';
import { raising } from './kit/scene';
import { frameModel, LANTERN_SHAPES, paperModel, type PaperLantern } from './parts/paperLantern';
import { createSmoke } from './parts/smoke';
import { workshop } from './workshop';

/** Lantern Lane in the running game. */
export const requestLane = workshop('lane', () => new Worker(new URL('./lane.worker.ts', import.meta.url), { type: 'module' }), buildLane);

/** Up to this distance the paper shows its pleats and hoops. */
const CLOSE_UP = 15;
/** The light behind the paper is brighter than its colour, but not so bright that the round shape goes flat. */
const GLOW = 1.35;

/** Lanterns of one shape in one version. Every mesh has room for all of them and draws the first `count`. */
interface Batch {
  meshes: InstancedMesh[];
  matrices: InstancedBufferAttribute;
  colors: InstancedBufferAttribute;
}

/** All paper lanterns. They swing on their cords; each picture sorts them into a fine and a plain version by distance. Near the border they are in both, and the materials fade. */
class Lanterns extends LOD {
  private readonly shapes: { near: Batch; far: Batch; own: number[] }[] = [];
  private readonly eye = new Vector3();
  private readonly tints: Float32Array;
  time = 0;

  constructor(materials: MaterialLibrary, private readonly lanterns: readonly PaperLantern[]) {
    super();
    this.name = 'paper-lanterns';
    const colour = new Color(), points = lanterns.map(({ at }) => new Vector3(...at)), bounds = new Sphere().setFromPoints(points), room = new Box3().setFromPoints(points).expandByScalar(1.5);
    bounds.radius += 1.5;
    this.tints = new Float32Array(lanterns.flatMap(({ tint }) => colour.set(tint).multiplyScalar(GLOW).toArray()));
    const paper = materials.glow('#ffffff', 'lane', { intensity: 1, twinkle: 0.35 });
    for (const shape of LANTERN_SHAPES) {
      const own = lanterns.flatMap((lantern, i) => (lantern.shape === shape ? [i] : []));
      const batch = (fine: boolean): Batch => {
        const span = { from: fine ? 0 : CLOSE_UP, until: fine ? CLOSE_UP : Infinity, relative: false };
        const matrices = new InstancedBufferAttribute(new Float32Array(own.length * 16), 16).setUsage(DynamicDrawUsage);
        const colors = new InstancedBufferAttribute(new Float32Array(own.length * 3), 3).setUsage(DynamicDrawUsage);
        const meshes = [paperModel(shape, fine), frameModel(shape, fine)].flatMap((model) => [...model.buffers].map(([key, buffer]) => {
          const lit = isLit(key), mesh = new InstancedMesh(MeshBuffer.revive(buffer).toGeometry(!lit), levelMaterial(lit ? paper : resolveMaterial(materials, key, 'lane'), span, false), own.length);
          mesh.name = `lantern-${shape}-${key}`;
          mesh.instanceMatrix = matrices;
          if (lit) mesh.instanceColor = colors;
          mesh.boundingSphere = bounds;
          mesh.boundingBox = room;
          mesh.castShadow = false;
          mesh.matrixAutoUpdate = false;
          this.add(mesh);
          return mesh;
        }));
        return { meshes, matrices, colors };
      };
      this.shapes.push({ near: batch(true), far: batch(false), own });
    }
  }

  override update(camera: Camera): void {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    for (let s = 0; s < this.shapes.length; s++) {
      const { near, far, own } = this.shapes[s];
      let a = 0, b = 0;
      for (let k = 0; k < own.length; k++) {
        const i = own[k], { at, size } = this.lanterns[i];
        const d = Math.hypot(at[0] - this.eye.x, at[1] - this.eye.y, at[2] - this.eye.z);
        if (d <= CLOSE_UP) this.put(near, a++, i, at, size);
        if (d >= CLOSE_UP * (1 - BLEND)) this.put(far, b++, i, at, size);
      }
      this.show(near, a);
      this.show(far, b);
    }
  }

  private put({ matrices, colors }: Batch, slot: number, i: number, at: readonly number[], size: number): void {
    this.swing(matrices.array as Float32Array, slot * 16, i, at, size);
    for (let c = 0; c < 3; c++) colors.array[slot * 3 + c] = this.tints[i * 3 + c];
  }

  private show(batch: Batch, count: number): void {
    for (let m = 0; m < batch.meshes.length; m++) {
      batch.meshes[m].count = count;
      batch.meshes[m].visible = count > 0;
    }
    batch.matrices.needsUpdate = batch.colors.needsUpdate = true;
  }

  /** Slow gusts run down the lane, and every lantern answers with its own small sway. */
  private swing(out: Float32Array, o: number, i: number, at: readonly number[], size: number): void {
    const t = this.time, own = i * 2.399, gust = 0.55 + 0.45 * Math.sin(t * 0.31 + at[0] * 0.09);
    const a = 0.075 * gust * Math.sin(t * 1.15 + own) + 0.02 * Math.sin(t * 2.3 + own * 1.7), b = 0.06 * gust * Math.sin(t * 0.97 + own * 1.3 + 1) + 0.03 * gust;
    const ca = Math.cos(a) * size, sa = Math.sin(a) * size, cb = Math.cos(b), sb = Math.sin(b);
    out[o] = cb * size; out[o + 1] = sb * size; out[o + 2] = 0; out[o + 3] = 0;
    out[o + 4] = -sb * ca; out[o + 5] = cb * ca; out[o + 6] = sa; out[o + 7] = 0;
    out[o + 8] = sb * sa; out[o + 9] = -cb * sa; out[o + 10] = ca; out[o + 11] = 0;
    out[o + 12] = at[0]; out[o + 13] = at[1]; out[o + 14] = at[2]; out[o + 15] = 1;
  }
}

export interface Lane {
  root: Group;
  update(time: number): void;
}

export function* raiseLane(bake: LaneBake, { materials, lights }: { materials: MaterialLibrary; lights: Pick<LightDirector, 'getRestoration'> }): Generator<void, Lane> {
  const root = yield* raising(materials, bake.town), found = yield* raising(materials, bake.parcels), lanterns = new Lanterns(materials, bake.lanterns), smoke = createSmoke(bake.smoke, seeded(981).next, lights);
  root.name = 'lane';
  found.name = 'lane-parcels';
  root.add(found, lanterns, smoke.mesh);
  for (const o of [lanterns, smoke.mesh]) {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  }

  // A parcel lies where it was lost, then nowhere, because Pip carries it, and at last at its door.
  const pieces = PARCELS.map((id) => [0, 1].map((k) => found.children.filter(({ name }) => name === `parcel-${id}-${k}`)));
  const show = (list: readonly Object3D[], visible: boolean) => { for (const o of list) o.visible = visible; };
  let seen: unknown = null;
  const follow = () => {
    const quest = gameStore.getState().save.quests.parcels;
    if (quest === seen) return;
    seen = quest;
    PARCELS.forEach((id, i) => {
      const home = quest?.status === 'done' || quest?.flags[`deliver.${id}.1`] === true, taken = home || quest?.flags[`deliver.${id}.0`] === true;
      show(pieces[i][0], !taken);
      show(pieces[i][1], home);
    });
  };
  follow();
  return {
    root,
    update(time) {
      lanterns.time = time;
      smoke.update(time);
      follow();
    },
  };
}
