import { Box3, Group, Mesh, type BufferGeometry } from 'three';
import type { DistrictId, MaterialLibrary, Vec3 } from '../../contracts';
import { BoxLevels } from './boxLevels';
import { Builder, castCoarseShadow, isLit, type MatKey } from './builder';
import { resolveMaterial, type InstanceSet } from './instances';
import { OcclusionGrid } from './occlusion';

/** Small or flat parts whose shadows nobody would miss. */
const NO_SHADOW: ReadonlySet<string> = new Set(['cobble', 'snowPacked', 'ice', 'paint', 'pine']);

/** Distance from the box of a chunk beyond which its coarse version is drawn. */
const FAR_FROM_EDGE = 15.5;

/** Beyond this distance parts in these materials are only a few pixels large and are left out. */
const MINOR_UNTIL = 44;
const MINOR: ReadonlySet<string> = new Set(['cloth', 'metal', 'ice', 'felt', 'knit', 'coal', 'carrot', 'bark']);

/** Everything static, split into chunks that can be culled separately. */
export class Assembly {
  private readonly chunks = new Map<string, { builder: Builder; district: DistrictId }>();
  private readonly instances = new Map<string, InstanceSet>();
  private readonly models = new Map<string, Builder>();

  /** Template shared by several instance sets of this build. */
  model(name: string, make: () => Builder): Builder {
    let found = this.models.get(name);
    if (!found) this.models.set(name, (found = make()));
    return found;
  }

  chunk(name: string, district: DistrictId): Builder {
    let found = this.chunks.get(name);
    if (!found) this.chunks.set(name, (found = { builder: new Builder(), district }));
    return found.builder;
  }

  set(name: string, make: () => InstanceSet): InstanceSet {
    let found = this.instances.get(name);
    if (!found) this.instances.set(name, (found = make()));
    return found;
  }

  finish(materials: MaterialLibrary, region: { min: Vec3; max: Vec3 }): Group {
    const grid = new OcclusionGrid(region.min, region.max);
    const root = new Group();
    for (const { builder } of this.chunks.values()) {
      for (const [key, buffer] of builder.buffers) if (!isLit(key)) grid.add(buffer);
    }
    for (const [name, { builder, district }] of this.chunks) {
      const near = new Group(), far = new Group(), minor: Mesh[] = [];
      const bounds = new Box3();
      const put = (group: Group, key: MatKey, geometry: BufferGeometry) => {
        const mesh = new Mesh(geometry, resolveMaterial(materials, key, district));
        mesh.name = `${name}:${key}`;
        mesh.castShadow = !isLit(key) && !NO_SHADOW.has(key) && !name.endsWith('ground') && name !== 'outer' && !builder.backdrop;
        mesh.receiveShadow = !isLit(key);
        group.add(mesh);
        return mesh;
      };
      for (const [key, buffer] of builder.buffers) {
        if (buffer.vertices === 0) continue;
        if (!isLit(key)) grid.apply(buffer);
        const layered = !builder.backdrop && buffer.indices > 0 && buffer.farIndices > 0;
        const geometry = buffer.toGeometry(!isLit(key), layered);
        geometry.computeBoundingBox();
        bounds.union(geometry.boundingBox!);
        if (buffer.indices) {
          const mesh = put(near, key, geometry);
          if (layered && mesh.castShadow) castCoarseShadow(mesh, buffer);
        }
        if (!builder.backdrop && buffer.farIndices) {
          const mesh = put(far, key, buffer.toFarGeometry(geometry));
          if (MINOR.has(key)) minor.push(mesh);
        }
      }
      if (builder.backdrop || name === 'outer') {
        near.name = name;
        root.add(near);
        continue;
      }
      const levels = new BoxLevels(near, far, bounds, FAR_FROM_EDGE, minor, MINOR_UNTIL);
      levels.name = name;
      root.add(levels);
    }
    for (const set of this.instances.values()) if (set.matrices.length) root.add(set.build(materials));
    root.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    return root;
  }
}
