import { BufferAttribute, BufferGeometry, Points } from 'three';
import type { DistrictId, MaterialLibrary, Vec3 } from '../../contracts';
import { linearRgb } from './builder';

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
  add(place: Vec3, color: string, radius: number): void {
    this.places.push(...place);
    this.colors.push(...linearRgb(color));
    // The golden ratio spreads the seeds evenly, whatever the number of lights.
    this.sparks.push(radius, (this.count * 0.61803398875) % 1);
  }

  build(materials: MaterialLibrary): Points {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.places), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute('spark', new BufferAttribute(new Float32Array(this.sparks), 2));
    geometry.computeBoundingSphere();
    const points = new Points(geometry, materials.sparks(this.district, this.options));
    points.name = `sparks-${this.name}`;
    // After the snow and the glass, before nothing: they only add light.
    points.renderOrder = 2;
    return points;
  }
}
