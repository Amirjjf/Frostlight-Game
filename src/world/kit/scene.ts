import { Box3, Group, Mesh, Vector3, type BufferGeometry } from 'three';
import type { DistrictId, MaterialLibrary, Vec3 } from '../../contracts';
import { BoxLevels } from './boxLevels';
import { Builder, castCoarseShadow, isLit, type MatKey, type ShadeBuffer } from './builder';
import { ContactMap } from './contact';
import type { DetailBake } from './detailBake';
import { resolveMaterial, type InstanceSet } from './instances';
import { OcclusionGrid } from './occlusion';

/** Small or flat parts whose shadows nobody would miss. */
const NO_SHADOW: ReadonlySet<string> = new Set(['cobble', 'snowPacked', 'ice', 'paint', 'pine']);

/** Distance from the box of a chunk beyond which its coarse version is drawn. */
const FAR_FROM_EDGE = 13;

/** Beyond this distance parts in these materials are only a few pixels large and are left out. */
const MINOR_UNTIL = 44;
const MINOR: ReadonlySet<string> = new Set(['cloth', 'metal', 'ice', 'felt', 'knit', 'coal', 'carrot', 'bark']);

/** Snow and paving receive the shade of things and do not count as things. */
const GROUND: ReadonlySet<string> = new Set(['snow', 'snowPacked', 'cobble', 'ice']);

/** Everything static, split into chunks that can be culled separately. */
export class Assembly {
  private readonly chunks = new Map<string, { builder: Builder; district: DistrictId; reach: number }>();
  private readonly instances = new Map<string, InstanceSet>();
  private readonly models = new Map<string, Builder>();
  private readonly shades: (readonly [number, number, number, number])[] = [];

  /** Soft shade on the ground below something instanced: place, radius and strength 0..1. */
  shade(x: number, z: number, radius: number, strength = 0.8): void {
    this.shades.push([x, z, radius, strength]);
  }

  /** Template shared by several instance sets of this build. */
  model(name: string, make: () => Builder): Builder {
    let found = this.models.get(name);
    if (!found) this.models.set(name, (found = make()));
    return found;
  }

  /** `reach` is the distance from the box of the chunk within which it is drawn finely. */
  chunk(name: string, district: DistrictId, reach = FAR_FROM_EDGE): Builder {
    let found = this.chunks.get(name);
    if (!found) this.chunks.set(name, (found = { builder: new Builder(), district, reach }));
    return found.builder;
  }

  set(name: string, make: () => InstanceSet): InstanceSet {
    let found = this.instances.get(name);
    if (!found) this.instances.set(name, (found = make()));
    return found;
  }

  finish(
    materials: MaterialLibrary,
    region: { min: Vec3; max: Vec3 },
    menu?: { eye: Vec3; sway: number; detail: DetailBake },
  ): Group {
    const grid = new OcclusionGrid(region.min, region.max);
    const contact = new ContactMap(region.min, region.max);
    const root = new Group();
    for (const { builder } of this.chunks.values()) {
      for (const [key, buffer] of builder.buffers) {
        if (isLit(key)) continue;
        grid.add(buffer);
        if (!builder.backdrop && !GROUND.has(key)) contact.add(buffer);
      }
    }
    for (const [x, z, radius, strength] of this.shades) contact.disc(x, z, radius, strength);
    contact.soften();
    const eye = menu && new Vector3(...menu.eye);
    for (const [name, { builder, district, reach }] of this.chunks) {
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
      const meshes = [];
      for (const [key, buffer] of builder.buffers) {
        if (buffer.vertices === 0) continue;
        const layered = !builder.backdrop && buffer.indices > 0 && buffer.farIndices > 0;
        const geometry = buffer.toGeometry(!isLit(key), layered);
        bounds.union(geometry.boundingBox!);
        meshes.push({ key, buffer, geometry, layered });
      }
      // The title camera can only sway within this distance. Its far meshes use the same
      // indices, attributes and shadow casters as a fully baked scene.
      const distant = menu && eye && !builder.backdrop && name !== 'outer' && bounds.distanceToPoint(eye) > reach + menu.sway;
      for (const { key, buffer, geometry, layered } of meshes) {
        if (!isLit(key)) {
          const ground = GROUND.has(key);
          const color = geometry.getAttribute('color');
          // Keep the final attribute arrays for background shading, so the build buffers
          // and their spare capacity can be released as soon as the meshes are made.
          const vertices = buffer.vertices;
          const shade: ShadeBuffer = {
            pos: geometry.getAttribute('position').array as Float32Array,
            nor: geometry.getAttribute('normal').array as Float32Array,
            col: color.array as Float32Array,
            vertices,
          };
          const bake = (from: number, to: number, mask?: Uint8Array, selected = 1) => {
            grid.apply(shade, 1, from, to, mask, selected);
            contact.apply(shade, ground, from, to, mask, selected);
          };
          if (distant) {
            const coarse = new Uint8Array(vertices);
            for (let i = 0; i < buffer.farIndices; i++) coarse[buffer.far[i]] = 1;
            bake(0, vertices, coarse);
            menu.detail.add(vertices, (from, to) => {
              bake(from, to, coarse, 0);
              if (to === vertices) color.needsUpdate = true;
            });
          } else bake(0, vertices);
        }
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
      const levels = new BoxLevels(near, far, bounds, reach, minor, MINOR_UNTIL);
      levels.name = name;
      root.add(levels);
    }
    for (const set of this.instances.values()) if (set.matrices.length) root.add(set.build(materials, contact));
    root.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    return root;
  }
}
