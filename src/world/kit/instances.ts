import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, LOD, Matrix4, Quaternion, Vector3, type Camera, type Material, type Object3D, type Sphere } from 'three';
import type { DistrictId, MaterialLibrary, SurfaceId, Vec3 } from '../../contracts';
import { castCoarseShadow, isLit, linearRgb, type Builder, type MatKey } from './builder';
import type { ContactMap } from './contact';
import { BEHIND, BLEND, levelEye, levelMaterial } from './fade';

const GLOW: Record<string, { intensity: number; twinkle?: number }> = {
  '#ffb65c': { intensity: 3 },
  // Festive bulbs, coloured per instance.
  '#ffffff': { intensity: 3.4, twinkle: 0.6 },
  '#ffd58a': { intensity: 3.4, twinkle: 0.5 },
  // Lantern glass is far brighter than a bulb and blooms.
  '#ffcc70': { intensity: 7 },
  // Back-lit clock faces must stay readable. Flicker varies by place and would show as patches on them.
  '#ffe2b0': { intensity: 0.8, twinkle: 0 },
};

export function resolveMaterial(materials: MaterialLibrary, key: MatKey, district: DistrictId): Material {
  if (key.startsWith('glow/')) return materials.glow(key.slice(5), district, GLOW[key.slice(5)] ?? { intensity: 3 });
  if (key.startsWith('window/')) return materials.window(district, Number(key.slice(7)));
  // White base: all colour comes from the vertices, so one draw covers every plaster tone.
  return materials.surface(key as SurfaceId, { color: '#ffffff', vertexColors: true });
}

/** Model used up to a distance from the camera in metres. `coarse` takes the distant index of the same model. */
export interface Level {
  until: number;
  model: Pick<Builder, 'buffers'>;
  coarse?: boolean;
}

export interface InstanceOptions {
  shadow?: boolean;
  /** Level distances count in instance scales instead of metres, for one model in many sizes. */
  relative?: boolean;
  /** Lies on the ground and takes the shade of what stands beside it. */
  grounded?: boolean;
  /** Centre of a tall core. Parts behind it, seen from the camera, take the last level. */
  around?: Vec3;
  /** Share of the distance to a border over which two levels fade. Short for small things that lie close together. */
  blend?: number;
}

interface LevelMeshes {
  until: number;
  matrices: InstancedBufferAttribute;
  colors: InstancedBufferAttribute | null;
  meshes: readonly InstancedMesh[];
}

const eye = new Vector3();
let sets = 0;
/** A set is sorted again before the eye has moved this far. Until then its instances may be this much nearer or farther. */
const STALE = 0.62;

/** Only the part in use goes to the graphics card. */
function send(attribute: InstancedBufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  if (!count) return;
  attribute.addUpdateRange(0, count * attribute.itemSize);
  attribute.needsUpdate = true;
}

/**
 * Sorts instances into detail levels one by one, so that only the bulbs, twigs and firs next to the camera
 * cost triangles. Near a border an instance is in both levels, and `fade.ts` shares the pixels between them.
 * It is an LOD, because the renderer hands those the camera before drawing.
 */
class ScatterLevels extends LOD {
  private readonly last = new Vector3(Infinity, Infinity, Infinity);
  private readonly counts: Uint32Array;
  /** Square of the way after which it sorts again, 0.45 to 0.6 m. Every set has its own, so that they do not all do it in the same frame. */
  private readonly stride = (0.45 + 0.15 * ((sets++ * 0.618034) % 1)) ** 2;

  constructor(
    private readonly source: Float32Array,
    private readonly tints: Float32Array | null,
    private readonly groups: readonly LevelMeshes[],
    private readonly around: Vec3 | null,
    private readonly relative: boolean,
    private readonly blend: number,
  ) {
    super();
    this.counts = new Uint32Array(groups.length);
    for (const group of groups) for (const mesh of group.meshes) this.add(mesh);
  }

  override update(camera: Camera): void {
    eye.setFromMatrixPosition(camera.matrixWorld);
    levelEye.value.copy(eye);
    if (eye.distanceToSquared(this.last) < this.stride) return;
    this.last.copy(eye);
    const { source, tints, groups, counts, around } = this;
    const top = groups.length - 1;
    counts.fill(0);
    let ax = 0, az = 0;
    if (around) {
      const l = Math.hypot(eye.x - around[0], eye.z - around[2]) || 1;
      ax = (eye.x - around[0]) / l;
      az = (eye.z - around[2]) / l;
    }
    for (let o = 0; o < source.length; o += 16) {
      let dx = source[o + 12] - eye.x, dy = source[o + 13] - eye.y, dz = source[o + 14] - eye.z;
      if (around) {
        // Such a part reaches out along its local Z axis. What counts is its nearest point.
        const zx = source[o + 8], zy = source[o + 9], zz = source[o + 10];
        const t = Math.min(1, Math.max(0, -(dx * zx + dy * zy + dz * zz) / (zx * zx + zy * zy + zz * zz)));
        dx += zx * t;
        dy += zy * t;
        dz += zz * t;
      }
      let d = Math.sqrt(dx * dx + dy * dy + dz * dz), slack = STALE;
      if (this.relative) {
        const size = Math.hypot(source[o + 4], source[o + 5], source[o + 6]);
        d /= size;
        slack /= size;
      }
      // The local Z axis of such a part points away from the core. Both limits lie a little beyond those in `fade.ts`, for the way until the next sorting.
      const facing = around ? (source[o + 8] * ax + source[o + 10] * az) / Math.hypot(source[o + 8], source[o + 10]) : 1;
      for (let level = 0; level <= top; level++) {
        const own = facing > BEHIND.to - 0.1 && d <= groups[level].until + slack && (level === 0 || d >= groups[level - 1].until * (1 - this.blend) - slack);
        if (!own && !(level === top && facing < BEHIND.from + 0.1)) continue;
        const group = groups[level], at = counts[level]++, to = group.matrices.array;
        for (let k = 0; k < 16; k++) to[at * 16 + k] = source[o + k];
        if (tints && group.colors) for (let k = 0; k < 3; k++) group.colors.array[at * 3 + k] = tints[(o / 16) * 3 + k];
      }
    }
    for (let i = 0; i <= top; i++) {
      const group = groups[i];
      send(group.matrices, counts[i]);
      if (group.colors) send(group.colors, counts[i]);
      for (let k = 0; k < group.meshes.length; k++) group.meshes[k].count = counts[i];
    }
  }
}

const quaternion = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** Repeated small models drawn in one call per material and detail level. */
export class InstanceSet {
  readonly matrices: Matrix4[] = [];
  readonly tints: (string | null)[] = [];
  constructor(
    readonly name: string,
    readonly district: DistrictId,
    /** Finer to coarser. Beyond the last `until` nothing is drawn. */
    readonly levels: readonly Level[],
    readonly options: InstanceOptions = {},
  ) {}

  add(position: Vec3, scale: number | Vec3 = 1, turn = 0, tint: string | null = null): void {
    const s = typeof scale === 'number' ? new Vector3(scale, scale, scale) : new Vector3(...scale);
    this.addMatrix(new Matrix4().compose(new Vector3(...position), quaternion.setFromAxisAngle(UP, turn), s), tint);
  }

  addMatrix(matrix: Matrix4, tint: string | null = null): void {
    this.matrices.push(matrix);
    this.tints.push(tint);
  }

  build(materials: MaterialLibrary, contact: ContactMap): Object3D {
    return scatter(materials, this.flat(contact));
  }

  /** Everything about the set as plain numbers, so that it can also come from a worker. */
  flat(contact: ContactMap): FlatSet {
    const n = this.matrices.length;
    const source = new Float32Array(n * 16);
    this.matrices.forEach((m, i) => m.toArray(source, i * 16));
    let tints: Float32Array | null = null;
    if (this.tints.some((t) => t !== null)) {
      tints = new Float32Array(n * 3).fill(1);
      for (const [i, t] of this.tints.entries()) if (t) tints.set(linearRgb(t), i * 3);
      if (this.options.grounded) for (let i = 0; i < n; i++) contact.tint(source[i * 16 + 12], source[i * 16 + 14], tints, i * 3);
    }
    const { name, district, levels, options } = this;
    return { name, district, levels, options, source, tints };
  }
}

/** An instance set as plain numbers. */
export interface FlatSet {
  name: string;
  district: DistrictId;
  levels: readonly Level[];
  options: InstanceOptions;
  source: Float32Array;
  tints: Float32Array | null;
}

/** Meshes for a set, one per material and level. */
export function scatter(materials: MaterialLibrary, { name, district, levels, options, source, tints }: FlatSet): Object3D {
  const n = source.length / 16;
  const spheres = new Map<string, Sphere>();
  // Without a border there is nothing to fade.
  const { around, relative = false, blend = BLEND } = options, fades = levels.length > 1 || levels[0]?.until < Infinity;
  const groups = levels.map(({ until, model, coarse }: Level, level): LevelMeshes => {
    // All materials of a level share one set of matrices.
    const matrices = new InstancedBufferAttribute(source.slice(), 16);
    const colors = tints ? new InstancedBufferAttribute(tints.slice(), 3) : null;
    matrices.setUsage(DynamicDrawUsage);
    colors?.setUsage(DynamicDrawUsage);
    const meshes: InstancedMesh[] = [];
    for (const [key, buffer] of model.buffers) {
      if (coarse ? !buffer.farIndices : !buffer.indices) continue;
      const lit = isLit(key);
      // Snow on a bough casts the same shadow as the bough, so a model with needles casts only theirs.
      const casts = !lit && (options.shadow ?? false) && (key === 'pine' || !model.buffers.has('pine'));
      const layered = casts && !coarse && buffer.farIndices > 0;
      const full = buffer.toGeometry(!lit, layered);
      const plain = resolveMaterial(materials, key, district);
      const span = { from: level ? levels[level - 1].until : 0, until, relative, blend, around: around ? { x: around[0], z: around[2], last: level === levels.length - 1 } : null };
      const mesh = new InstancedMesh(coarse ? buffer.toFarGeometry(full) : full, fades ? levelMaterial(plain, span, key === 'pine') : plain, 0);
      mesh.name = `${name}:${key}`;
      mesh.instanceMatrix = matrices;
      mesh.count = n;
      if (!key.startsWith('window/')) mesh.instanceColor = colors;
      mesh.castShadow = casts;
      if (layered) castCoarseShadow(mesh, buffer);
      mesh.receiveShadow = !lit;
      // Covers every instance, whichever level it is in later.
      if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
      const { center, radius } = mesh.geometry.boundingSphere!;
      const signature = `${center.x},${center.y},${center.z},${radius}`;
      const sphere = spheres.get(signature);
      if (sphere) mesh.boundingSphere = sphere.clone();
      else {
        mesh.computeBoundingSphere();
        spheres.set(signature, mesh.boundingSphere!);
      }
      meshes.push(mesh);
    }
    return { until, matrices, colors, meshes };
  });
  const set = new ScatterLevels(source, tints, groups, around ?? null, relative, blend);
  set.name = name;
  return set;
}
