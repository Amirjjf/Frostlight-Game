import { Box3, Group, Mesh, Vector3, type BufferGeometry } from 'three';
import type { DistrictId, MaterialLibrary, Vec3 } from '../../contracts';
import { Builder, isLit, MeshBuffer, type MatKey, type ShadeBuffer } from './builder';
import { ContactMap } from './contact';
import type { DetailBake } from './detailBake';
import { resolveMaterial, scatter, type FlatSet, type InstanceSet } from './instances';
import { OcclusionGrid } from './occlusion';
import { sparkPoints, SparkSet, type FlatSparks, type SparkOptions } from './sparks';
import { levelAt, partsOf, PartLevels, PartSheet, runsOf, type Part } from './partLevels';

/** Small or flat parts whose shadows nobody would miss. */
const NO_SHADOW: ReadonlySet<string> = new Set(['cobble', 'snowPacked', 'ice', 'paint', 'pine']);

/** Distances from the box of a part up to which it is drawn finely, and in its middle version. */
const FINE_UNTIL = 10;
const MIDDLE_UNTIL = 28;

/** Beyond this distance parts in these materials are only a few pixels large and are left out. */
const MINOR_UNTIL = 90;
const MINOR: ReadonlySet<string> = new Set(['cloth', 'metal', 'ice', 'felt', 'knit', 'coal', 'carrot', 'bark']);

/** Snow and paving receive the shade of things and do not count as things. */
const GROUND: ReadonlySet<string> = new Set(['snow', 'snowPacked', 'cobble', 'ice']);

/** Everything static, split into chunks that can be culled separately. */
export class Assembly {
  private readonly chunks = new Map<string, { builder: Builder; district: DistrictId; reach: number }>();
  private readonly instances = new Map<string, InstanceSet>();
  private readonly sparks = new Map<string, SparkSet>();
  private readonly models = new Map<string, Builder>();
  /** The finished geometry of every buffer, for the few things in it that move. */
  readonly geometries = new Map<MeshBuffer, BufferGeometry>();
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

  has(model: string): boolean {
    return this.models.has(model);
  }

  /** `reach` is the distance from the box of a part within which it is drawn finely. */
  chunk(name: string, district: DistrictId, reach = FINE_UNTIL): Builder {
    let found = this.chunks.get(name);
    if (!found) this.chunks.set(name, (found = { builder: new Builder(), district, reach }));
    return found.builder;
  }

  /** What has been drawn into the chunks whose name ends like this. */
  drawn(ending: string): Builder[] {
    return [...this.chunks].filter(([name]) => name.endsWith(ending)).map(([, { builder }]) => builder);
  }

  set(name: string, make: () => InstanceSet): InstanceSet {
    let found = this.instances.get(name);
    if (!found) this.instances.set(name, (found = make()));
    return found;
  }

  /** Tiny lights that are culled together. Keep one set to one street or one tree. */
  sparkSet(name: string, district: DistrictId, options?: SparkOptions): SparkSet {
    let found = this.sparks.get(name);
    if (!found) this.sparks.set(name, (found = new SparkSet(name, district, options)));
    return found;
  }

  finish(
    materials: MaterialLibrary,
    region: { min: Vec3; max: Vec3 },
    menu?: { eye: Vec3; sway: number; detail: DetailBake },
  ): Group {
    const { grid, contact } = this.shadeOf(region);
    const root = new Group();
    const eye = menu && new Vector3(...menu.eye);
    for (const [name, { builder, district, reach }] of this.chunks) {
      const parts = builder.backdrop || name === 'outer' ? null : partsOf(builder);
      const scenery = new Group(), sheets: PartSheet[] = [];
      const bounds = new Box3();
      const meshes = [];
      for (const [key, buffer] of builder.buffers) {
        if (buffer.vertices === 0) continue;
        const runs = parts && runsOf(buffer, parts);
        const geometry = buffer.toGeometry(!isLit(key), false, runs ? PartSheet.capacity(buffer, runs) : 0);
        bounds.union(geometry.boundingBox!);
        this.geometries.set(buffer, geometry);
        meshes.push({ key, buffer, geometry, runs });
      }
      for (const { key, buffer, geometry, runs } of meshes) {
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
          if (menu && eye && runs) {
            // The title camera can only sway a little, so only what it may show has to be ready before the first picture.
            // The shadow map takes the coarse triangles of everything.
            const first = new Uint8Array(vertices);
            const show = (from: Uint32Array, start: number, count: number) => { for (let i = start; i < start + count; i++) first[from[i]] = 1; };
            show(buffer.far, 0, buffer.farIndices);
            for (const { part, from, count } of runs) {
              const distance = part.box.distanceToPoint(eye);
              if (levelAt(distance - menu.sway, reach, MIDDLE_UNTIL) === 0) show(buffer.idx, from[0], count[0]);
              if (distance + menu.sway > reach && distance - menu.sway <= MIDDLE_UNTIL) show(buffer.mid, from[1], count[1]);
            }
            bake(0, vertices, first);
            menu.detail.add(vertices, (from, to) => {
              bake(from, to, first, 0);
              if (to === vertices) color.needsUpdate = true;
            });
          } else bake(0, vertices);
        }
        const mesh = meshOf(materials, name, key, geometry, district, builder.backdrop);
        if (runs) {
          const sheet = new PartSheet(mesh, buffer, runs);
          sheet.hiddenFar = MINOR.has(key);
          sheets.push(sheet);
        } else if (buffer.indices) scenery.add(mesh);
      }
      const object = parts ? new PartLevels([...parts.values()], sheets, bounds, reach, MIDDLE_UNTIL, MINOR_UNTIL) : scenery;
      object.name = name;
      root.add(object);
    }
    for (const set of this.instances.values()) if (set.matrices.length) root.add(set.build(materials, contact));
    for (const set of this.sparks.values()) if (set.count) root.add(set.build(materials));
    return still(root);
  }

  /** Where things stand and how much sky they take from each other. */
  private shadeOf(region: { min: Vec3; max: Vec3 }, floor?: (x: number, z: number) => number) {
    const grid = new OcclusionGrid(region.min, region.max);
    const contact = new ContactMap(region.min, region.max, undefined, floor);
    for (const { builder } of this.chunks.values()) {
      for (const [key, buffer] of builder.buffers) {
        if (isLit(key)) continue;
        grid.add(buffer);
        if (!builder.backdrop && !GROUND.has(key)) contact.add(buffer);
      }
    }
    for (const [x, z, radius, strength] of this.shades) contact.disc(x, z, radius, strength);
    contact.soften();
    return { grid, contact };
  }

  /**
   * The same as `finish`, but as plain numbers that a worker can hand over. `raise` makes the scene from them.
   * The builders cannot be used any more afterwards. On a hill, `floor` tells the height of the ground.
   */
  bake(region: { min: Vec3; max: Vec3 }, floor?: (x: number, z: number) => number): Baked {
    const { grid, contact } = this.shadeOf(region, floor);
    const chunks = [...this.chunks].map(([name, { builder, district, reach }]): BakedChunk => {
      const buffers = [...builder.buffers].filter(([, buffer]) => buffer.vertices);
      for (const [key, buffer] of buffers) {
        buffer.trim();
        if (isLit(key)) continue;
        grid.apply(buffer);
        contact.apply(buffer, GROUND.has(key));
      }
      const parts = builder.backdrop ? null : [...partsOf(builder)].map(([id, { box: { min, max } }]) => [id, [min.x, min.y, min.z, max.x, max.y, max.z]] as const);
      return { name, district, reach, backdrop: builder.backdrop, buffers, parts };
    });
    const sets = [...this.instances.values()].filter((set) => set.matrices.length).map((set) => {
      for (const { model } of set.levels) for (const buffer of model.buffers.values()) buffer.trim();
      const flat = set.flat(contact);
      // Only the buffers of a model cross over.
      return { ...flat, levels: flat.levels.map(({ until, model, coarse }) => ({ until, coarse, model: { buffers: model.buffers } })) };
    });
    return { chunks, sets, sparks: [...this.sparks.values()].filter((set) => set.count).map((set) => set.flat()) };
  }
}

interface BakedChunk {
  name: string;
  district: DistrictId;
  reach: number;
  backdrop: boolean;
  buffers: [MatKey, MeshBuffer][];
  /** Boxes of the parts by number, from the lowest to the highest corner. */
  parts: (readonly [number, readonly number[]])[] | null;
}

/** A finished assembly without any object of three.js in it. */
export interface Baked {
  chunks: BakedChunk[];
  sets: FlatSet[];
  sparks: FlatSparks[];
}

/** Memory that can change its owner instead of being copied. */
export function memoryOf({ chunks, sets, sparks }: Baked): ArrayBuffer[] {
  const found = new Set<ArrayBufferLike>();
  const add = (...arrays: (Float32Array | Uint32Array | null)[]) => { for (const array of arrays) if (array) found.add(array.buffer); };
  const buffer = ({ pos, nor, col, uv, idx, far, mid }: MeshBuffer) => add(pos, nor, col, uv, idx, far, mid);
  for (const chunk of chunks) for (const [, each] of chunk.buffers) buffer(each);
  for (const { levels, source, tints } of sets) {
    add(source, tints);
    for (const { model } of levels) for (const each of model.buffers.values()) buffer(each);
  }
  for (const { places, colors, sparks: seeds } of sparks) add(places, colors, seeds);
  return [...found] as ArrayBuffer[];
}

/** Meshes from a baked assembly, in the order in which it was built. One that turns was built around `centre`. */
export function raise(materials: MaterialLibrary, baked: Baked, centre: Vector3 | null = null): Group {
  const steps = raising(materials, baked, centre);
  for (;;) {
    const step = steps.next();
    if (step.done) return step.value;
  }
}

/** The same with a pause after every mesh, for a game that is already running. */
export function* raising(materials: MaterialLibrary, { chunks, sets, sparks }: Baked, centre: Vector3 | null = null): Generator<void, Group> {
  const root = new Group();
  for (const { name, district, reach, backdrop, buffers, parts } of chunks) {
    const boxes = parts && new Map(parts.map(([id, [x0, y0, z0, x1, y1, z1]]): [number, Part] => [id, { box: new Box3(new Vector3(x0, y0, z0), new Vector3(x1, y1, z1)), level: 2 }]));
    const scenery = new Group(), sheets: PartSheet[] = [], bounds = new Box3();
    for (const [key, plain] of buffers) {
      const buffer = MeshBuffer.revive(plain), runs = boxes && runsOf(buffer, boxes);
      const geometry = buffer.toGeometry(!isLit(key), false, runs ? PartSheet.capacity(buffer, runs) : 0);
      bounds.union(geometry.boundingBox!);
      const mesh = meshOf(materials, name, key, geometry, district, backdrop);
      if (runs) {
        const sheet = new PartSheet(mesh, buffer, runs);
        sheet.hiddenFar = MINOR.has(key);
        sheets.push(sheet);
      } else if (buffer.indices) scenery.add(mesh);
      yield;
    }
    const object = boxes ? new PartLevels([...boxes.values()], sheets, bounds, reach, MIDDLE_UNTIL, MINOR_UNTIL, centre) : scenery;
    object.name = name;
    root.add(object);
  }
  for (const set of sets) {
    for (const { model } of set.levels) for (const buffer of model.buffers.values()) MeshBuffer.revive(buffer);
    root.add(scatter(materials, set));
    yield;
  }
  for (const set of sparks) root.add(sparkPoints(materials, set));
  yield;
  return still(root);
}

function meshOf(materials: MaterialLibrary, name: string, key: MatKey, geometry: BufferGeometry, district: DistrictId, backdrop: boolean): Mesh {
  const mesh = new Mesh(geometry, resolveMaterial(materials, key, district));
  mesh.name = `${name}:${key}`;
  mesh.castShadow = !isLit(key) && !NO_SHADOW.has(key) && !name.endsWith('ground') && name !== 'outer' && !backdrop;
  mesh.receiveShadow = !isLit(key);
  return mesh;
}

/** Nothing in it moves, so its matrices are worked out once. */
function still(root: Group): Group {
  root.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  return root;
}
