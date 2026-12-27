import { BufferGeometry, Color, InstancedMesh, Matrix4 } from 'three';
import type { ColliderDesc, DistrictId, LampDesc, MaterialLibrary, Spot, Vec3 } from '../contracts';
import type { MatKey } from './kit/builder';
import { resolveMaterial } from './kit/instances';
import type { Baked } from './kit/scene';

/** What every outer district hands over, whatever else is in its bake. */
export interface DistrictBake {
  town: Baked;
  colliders: ColliderDesc[];
  spots: Spot[];
  paths: [string, readonly Vec3[]][];
  lamps: LampDesc[];
}

/**
 * What the game wants to know about a district from the first moment, long before it is built: where people stand and walk,
 * what is solid, which lamps burn, and the bulbs that the wet paving mirrors. It is written into `facts/`, and `outer.test.ts`
 * compares that with the district. The surface of a hill is too long for it and joins with the houses.
 */
export interface Facts {
  spots: Spot[];
  paths: [string, readonly Vec3[]][];
  colliders: ColliderDesc[];
  lamps: LampDesc[];
  /** One set per kind, as at high quality: its colours, and for each bulb its place, its size and the number of its colour. */
  bulbs: { name: string; material: string; tints: number[][]; places: number[][] }[];
}

/** The mirror image reaches no higher. */
const MIRRORED = 9;
const short = (value: number) => Math.round(value * 1000) / 1000;

export const surfacesOf = ({ colliders }: DistrictBake) => colliders.filter(({ shape }) => shape === 'mesh');

export function factsOf({ town, colliders, spots, paths, lamps }: DistrictBake): Facts {
  const bulbs = town.sets.filter(({ name }) => name.startsWith('bulb-')).map(({ name, levels, source, tints }) => {
    const known = new Map<string, number>(), places: number[][] = [];
    for (let i = 0; i < source.length / 16; i++) {
      const at = i * 16, tint = tints ? [...tints.subarray(i * 3, i * 3 + 3)].map(short).join() : '';
      if (source[at + 13] > MIRRORED) continue;
      if (tint && !known.has(tint)) known.set(tint, known.size);
      places.push([source[at + 12], source[at + 13], source[at + 14], source[at + 5]].map(short).concat(tint ? known.get(tint)! : []));
    }
    return { name, material: [...levels[0].model.buffers.keys()].find((key) => key.startsWith('glow/'))!, tints: [...known.keys()].map((tint) => tint.split(',').map(Number)), places };
  });
  return { spots, paths, colliders: colliders.filter(({ shape }) => shape !== 'mesh'), lamps, bulbs };
}

/** Bulbs without a shape, for the mirror image of the paving, which looks at them once at the start. They are never drawn. */
export function bulbPlaces(materials: MaterialLibrary, id: DistrictId, { bulbs }: Facts): InstancedMesh[] {
  const matrix = new Matrix4(), color = new Color(), nothing = new BufferGeometry();
  return bulbs.map(({ name, material, tints, places }) => {
    const mesh = new InstancedMesh(nothing, resolveMaterial(materials, material as MatKey, id), places.length);
    mesh.name = `${name}:${material}`;
    places.forEach(([x, y, z, size, tint], i) => {
      mesh.setMatrixAt(i, matrix.makeScale(size, size, size).setPosition(x, y, z));
      if (tints.length) mesh.setColorAt(i, color.fromArray(tints[tint]));
    });
    return mesh;
  });
}
