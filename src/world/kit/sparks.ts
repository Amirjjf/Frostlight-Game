import { BufferAttribute, BufferGeometry, Points } from 'three';
import type { DistrictId, MaterialLibrary, Vec3 } from '../../contracts';
import { linearRgb } from './builder';

export interface SparkStyle {
  /** Share of lights like this one that is lit before the restoration. Otherwise the share of the whole set. */
  awake?: number;
  /** Brightness relative to the others of the set. */
  gain?: number;
}

export interface SparkOptions {
  /** Share that is lit before the restoration, 0..1. */
  dormant?: number;
  intensity?: number;
}

/**
 * Tiny lights by the thousand: one draw call for a whole set and no triangles. For everything that should be full of
 * light: trees, curtains of light on a facade, figures made of light. Glass bulbs that are seen from close by, and
 * that shine on the wall behind them, stay with `Site.bulb`.
 */
export class SparkSet {
  private readonly places: number[] = [];
  private readonly colors: number[] = [];
  private readonly sparks: number[] = [];

  constructor(readonly name: string, readonly district: DistrictId, readonly options: SparkOptions = {}) {}

  get count(): number {
    return this.places.length / 3;
  }

  /** `radius` in metres of the light itself. Its halo is added by the material. */
  add(place: Vec3, color: string, radius: number, { awake, gain = 1 }: SparkStyle = {}): void {
    const [r, g, b] = linearRgb(color);
    this.places.push(...place);
    this.colors.push(r * gain, g * gain, b * gain);
    // The golden ratio spreads the seeds evenly, whatever the number of lights.
    const roll = (this.count * 0.61803398875) % 1, dormant = this.options.dormant ?? 0;
    // Seeds below the share of the set burn from the beginning, so another share only takes other seeds.
    const seed = awake === undefined ? roll
      : roll < awake ? (roll / awake) * dormant * 0.999
        : dormant + ((roll - awake) / (1 - awake)) * (1 - dormant);
    this.sparks.push(radius, seed);
  }

  build(materials: MaterialLibrary): Points {
    return sparkPoints(materials, this.flat());
  }

  /** The set as plain numbers, so that it can also come from a worker. */
  flat(): FlatSparks {
    const { name, district, options, places, colors, sparks } = this;
    return { name, district, options, places: new Float32Array(places), colors: new Float32Array(colors), sparks: new Float32Array(sparks) };
  }
}

export interface FlatSparks {
  name: string;
  district: DistrictId;
  options: SparkOptions;
  places: Float32Array;
  colors: Float32Array;
  sparks: Float32Array;
}

export function sparkPoints(materials: MaterialLibrary, { name, district, options, places, colors, sparks }: FlatSparks): Points {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(places, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setAttribute('spark', new BufferAttribute(sparks, 2));
  geometry.computeBoundingSphere();
  const points = new Points(geometry, materials.sparks(district, options));
  points.name = `sparks-${name}`;
  // After the snow and the glass, before nothing: they only add light.
  points.renderOrder = 2;
  return points;
}
