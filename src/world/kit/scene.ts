import { Color, Group, InstancedMesh, LOD, Matrix4, Mesh, Quaternion, Sphere, Vector3, type BufferGeometry, type Material } from 'three';
import type { DistrictId, MaterialLibrary, SurfaceId, Vec3 } from '../../contracts';
import { Builder, isLit, linearRgb, type MatKey } from './builder';
import { OcclusionGrid } from './occlusion';

/** Small or flat parts whose shadows nobody would miss. */
const NO_SHADOW: ReadonlySet<string> = new Set(['cobble', 'snowPacked', 'ice', 'paint', 'pine']);

const GLOW: Record<string, { intensity: number; twinkle?: number }> = {
  '#ffb65c': { intensity: 3 },
  '#ff8a3c': { intensity: 3, twinkle: 0.25 },
  '#ff5a3c': { intensity: 3, twinkle: 0.25 },
  '#ffd58a': { intensity: 3.4, twinkle: 0.5 },
  // Back-lit clock faces must stay readable.
  '#ffe2b0': { intensity: 0.8 },
};

export function resolveMaterial(materials: MaterialLibrary, key: MatKey, district: DistrictId): Material {
  if (key.startsWith('glow/')) return materials.glow(key.slice(5), district, GLOW[key.slice(5)] ?? { intensity: 3 });
  if (key.startsWith('window/')) return materials.window(district, Number(key.slice(7)));
  // White base: all colour comes from the vertices, so one draw covers every plaster tone.
  return materials.surface(key as SurfaceId, { color: '#ffffff', vertexColors: true });
}

const quaternion = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** Repeated small models drawn in one call per material. */
export class InstanceSet {
  readonly matrices: Matrix4[] = [];
  readonly tints: (string | null)[] = [];
  constructor(
    readonly name: string,
    readonly model: Builder,
    readonly district: DistrictId,
    /** `farFrom` switches to `far`, or to the model's own coarse version, at that distance from `center`. */
    readonly options: { shadow?: boolean; far?: Builder; farFrom?: number; center?: Vec3 } = {},
  ) {}

  add(position: Vec3, scale: number | Vec3 = 1, turn = 0, tint: string | null = null): void {
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    this.addMatrix(new Matrix4().compose(new Vector3(...position), quaternion.setFromAxisAngle(UP, turn), s), tint);
  }

  addMatrix(matrix: Matrix4, tint: string | null = null): void {
    this.matrices.push(matrix);
    this.tints.push(tint);
  }

  private meshes(model: Builder, materials: MaterialLibrary, coarse = false): Group {
    const group = new Group();
    for (const [key, buffer] of model.buffers) {
      if (coarse && !buffer.farIndices) continue;
      const lit = isLit(key);
      const full = buffer.toGeometry(!lit);
      const mesh = new InstancedMesh(coarse ? buffer.toFarGeometry(full) : full, resolveMaterial(materials, key, this.district), this.matrices.length);
      mesh.name = `${this.name}:${key}`;
      this.matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      if (!lit && this.tints.some((t) => t !== null)) {
        const color = new Color();
        this.tints.forEach((t, i) => mesh.setColorAt(i, t ? color.setRGB(...linearRgb(t)) : color.setRGB(1, 1, 1)));
      }
      mesh.castShadow = !lit && (this.options.shadow ?? false);
      mesh.receiveShadow = !lit;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }

  build(materials: MaterialLibrary): Group {
    const near = this.meshes(this.model, materials);
    const { far, farFrom, center = [0, 0, 0] } = this.options;
    if (farFrom === undefined) return near;
    // The matrices are in world space, so the level group sits at the centre and undoes its own offset.
    const lod = new LOD();
    lod.position.set(...center);
    const distant = this.meshes(far ?? this.model, materials, !far);
    for (const level of [near, distant]) level.position.set(-center[0], -center[1], -center[2]);
    lod.addLevel(near, 0);
    lod.addLevel(distant, farFrom, 0.05);
    const group = new Group();
    group.add(lod);
    return group;
  }
}

/** Distance from the edge of a chunk beyond which its coarse version is drawn. */
const FAR_FROM_EDGE = 25;

/** Everything static, split into chunks that can be culled separately. */
export class Assembly {
  private readonly chunks = new Map<string, { builder: Builder; district: DistrictId }>();
  private readonly instances = new Map<string, InstanceSet>();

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
      const near = new Group(), far = new Group();
      const bounds = new Sphere().makeEmpty();
      const put = (group: Group, key: MatKey, geometry: BufferGeometry) => {
        const mesh = new Mesh(geometry, resolveMaterial(materials, key, district));
        mesh.name = `${name}:${key}`;
        mesh.castShadow = !isLit(key) && !NO_SHADOW.has(key) && !name.endsWith('ground') && name !== 'outer';
        mesh.receiveShadow = !isLit(key);
        group.add(mesh);
      };
      for (const [key, buffer] of builder.buffers) {
        if (buffer.indices === 0) continue;
        if (!isLit(key)) grid.apply(buffer);
        const geometry = buffer.toGeometry(!isLit(key));
        bounds.union(geometry.boundingSphere!);
        put(near, key, geometry);
        if (!builder.backdrop && buffer.farIndices) put(far, key, buffer.toFarGeometry(geometry));
      }
      if (builder.backdrop || name === 'outer') {
        near.name = name;
        root.add(near);
        continue;
      }
      const lod = new LOD();
      lod.name = name;
      lod.position.copy(bounds.center);
      for (const level of [near, far]) level.position.copy(bounds.center).negate();
      lod.addLevel(near, 0);
      lod.addLevel(far, bounds.radius + FAR_FROM_EDGE, 0.05);
      root.add(lod);
    }
    for (const set of this.instances.values()) if (set.matrices.length) root.add(set.build(materials));
    root.traverse((o) => {
      o.updateMatrix();
      o.matrixAutoUpdate = false;
    });
    return root;
  }
}
