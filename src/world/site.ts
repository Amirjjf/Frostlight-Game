import type { ColliderDesc, DistrictId, LampDesc, QualityLevel, Spot, Vec3 } from '../contracts';
import { FAR, NEAR, type Builder, template } from './kit/builder';
import { Dice } from './kit/math';
import { Assembly, InstanceSet } from './kit/scene';
import { lathe } from './kit/shapes';
import { BULB, IRON, type BulbColor } from './palette';

/** Collected gameplay data next to the geometry. */
export class WorldData {
  readonly colliders: ColliderDesc[] = [];
  readonly spots = new Map<string, Spot>();
  readonly paths = new Map<string, readonly Vec3[]>();
  readonly views = new Map<string, { position: Vec3; target: Vec3; fov?: number }>();
  readonly lamps: LampDesc[] = [];

  spot(id: string, x: number, z: number, facing: number, district: DistrictId, y = 0): void {
    this.spots.set(id, { id, position: [x, y, z], facing, district });
  }
}

/** How finely to model. Lower presets drop the smallest repeated parts. */
export const DETAIL: Record<QualityLevel, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.2 };

const bulbModel = (color: BulbColor) =>
  template((b) => {
    b.use(`glow/${BULB[color]}`);
    b.only(NEAR, () => lathe(b, [[0, -1.2], [0.85, -0.6], [0.9, 0.1], [0.42, 0.62]], { segments: 6, crease: 9 }));
    // A spark of a few triangles, slightly larger so that it does not flicker between pixels.
    b.only(FAR, () => lathe(b, [[0, -1.3], [1.15, 0], [0, 0.9]], { segments: 4, crease: 9 }));
    b.only(NEAR, () => {
      b.use('metal', IRON);
      lathe(b, [[0.48, 0.5], [0.3, 1.05]], { segments: 4 });
    });
  });

const icicleModel = () =>
  template((b) => {
    b.use('ice', '#cfe4f2');
    lathe(b, [[0, -1], [0.22, -0.72], [0.5, -0.38], [0.72, -0.12], [1, 0.02]], { segments: 5, crease: 9 });
  });

/**
 * The working context of one district chunk: where to draw, which dice to roll, and shortcuts for
 * the small instanced parts. Positions given to `bulb`, `icicle` and `lamp` are local to the builder.
 */
export class Site {
  readonly b: Builder;
  constructor(
    readonly assembly: Assembly,
    readonly data: WorldData,
    readonly district: DistrictId,
    chunk: string,
    readonly dice: Dice,
    readonly detail: number,
  ) {
    this.b = assembly.chunk(chunk, district);
  }

  /** Same district and dice, drawing into another chunk. */
  chunk(name: string): Site {
    return new Site(this.assembly, this.data, this.district, name, this.dice, this.detail);
  }

  bulb(x: number, y: number, z: number, color: BulbColor = 'amber', size = 0.05): void {
    const set = this.assembly.set(`bulb-${this.district}-${color}`, () => new InstanceSet(`bulb-${color}`, bulbModel(color), this.district, this.district === 'square' ? { farFrom: 34, center: [0, 10, 0] } : {}));
    set.add(this.b.toWorld(x, y, z), size);
  }

  icicle(x: number, y: number, z: number, length: number, width = 0.028): void {
    const set = this.assembly.set(`icicle-${this.district}`, () => new InstanceSet('icicle', icicleModel(), this.district));
    set.add(this.b.toWorld(x, y, z), [width, length, width], x * 7);
  }

  /** A few icicles of mixed length along a line, in clusters. */
  icicles(from: Vec3, to: Vec3, density = 3): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const count = Math.round(length * density * this.detail);
    let t = this.dice.next();
    for (let i = 0; i < count; i++) {
      t = this.dice.chance(0.25) ? this.dice.next() : (t + this.dice.range(0.06, 0.2) / length) % 1;
      const long = this.dice.chance(0.18) ? this.dice.range(0.3, 0.55) : this.dice.range(0.08, 0.26);
      this.icicle(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t, long, 0.012 + long * 0.055);
    }
  }

  lamp(x: number, y: number, z: number, intensity: number, range: number, options: { color?: string; alwaysOn?: boolean } = {}): void {
    this.data.lamps.push({
      position: this.b.toWorld(x, y, z),
      color: options.color ?? '#ffb65c',
      intensity,
      range,
      district: this.district,
      ...(options.alwaysOn ? { alwaysOn: true } : {}),
    });
  }
}
