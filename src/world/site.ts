import type { ColliderDesc, DistrictId, LampDesc, QualityLevel, Spot, Vec3 } from '../contracts';
import { type Builder, type Place, template } from './kit/builder';
import { InstanceSet } from './kit/instances';
import { Dice } from './kit/math';
import type { Assembly } from './kit/scene';
import { disc, lathe } from './kit/shapes';
import { BULB, IRON, PAINT, type BulbColor } from './palette';
import { twigSet } from './parts/fir';

/** Where a chimney smokes. The animated part lives in `parts/smoke.ts`. */
export interface SmokeDesc {
  position: Vec3;
  district: DistrictId;
}

/** Collected gameplay data next to the geometry. */
export class WorldData {
  readonly colliders: ColliderDesc[] = [];
  readonly spots = new Map<string, Spot>();
  readonly paths = new Map<string, readonly Vec3[]>();
  readonly views = new Map<string, { position: Vec3; target: Vec3; fov?: number }>();
  readonly lamps: LampDesc[] = [];
  readonly smoke: SmokeDesc[] = [];

  spot(id: string, x: number, z: number, facing: number, district: DistrictId, y = 0): void {
    this.spots.set(id, { id, position: [x, y, z], facing, district });
  }
}

/** How finely to model. Lower presets drop the smallest repeated parts. */
export const DETAIL: Record<QualityLevel, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.2 };

/** Pear-shaped bulb, one unit in radius, hanging from its cap. */
const bulbModel = (color: BulbColor, level: 0 | 1 | 2) =>
  template((b) => {
    b.use(`glow/${BULB[color]}`);
    if (level === 2) {
      // A spark of a few triangles, slightly larger so that it does not flicker between pixels.
      lathe(b, [[0, -1.3], [1.15, 0], [0, 0.9]], { segments: 4, crease: 9 });
      return;
    }
    const rows = level ? 3 : 9;
    const profile = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows, a = -Math.PI / 2 + t * Math.PI * 0.86;
      return [Math.max(0, Math.cos(a)) * (1 - 0.1 * t), Math.sin(a) * 1.12 - 0.06] as const;
    });
    lathe(b, profile, { segments: level ? 8 : 16, crease: 9 });
    if (level) return;
    b.use('metal', IRON);
    lathe(b, [[0.44, 0.84], [0.5, 0.92], [0.5, 1.2], [0.4, 1.34], [0.14, 1.42], [0, 1.44]], { segments: 10, crease: 0.9 });
  });

const dialModel = () =>
  template((b) => {
    b.use('glow/#ffe2b0', PAINT.cream);
    disc(b, 1, 0);
  });

const icicleModel = (fine: boolean) =>
  template((b) => {
    b.use('ice', '#cfe4f2');
    if (fine) lathe(b, [[0, -1], [0.12, -0.9], [0.22, -0.74], [0.36, -0.6], [0.4, -0.5], [0.58, -0.34], [0.62, -0.24], [0.86, -0.08], [1.15, 0.03]], { segments: 9, crease: 9, shape: (a, y) => 1 + Math.sin(a * 2 + y * 5) * 0.1 });
    else lathe(b, [[0, -1], [0.42, -0.45], [1, 0.02]], { segments: 4, crease: 9 });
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
    const { assembly, district } = this;
    const model = (level: 0 | 1 | 2) => assembly.model(`bulb-${color}-${level}`, () => bulbModel(color, level));
    const set = assembly.set(`bulb-${district}-${color}`, () => new InstanceSet(`bulb-${district}-${color}`, district, [{ until: 4.5, model: model(0) }, { until: 17, model: model(1) }, { until: Infinity, model: model(2) }]));
    set.add(this.b.toWorld(x, y, z), size);
  }

  icicle(x: number, y: number, z: number, length: number, width = 0.028): void {
    const { assembly, district } = this;
    const model = (fine: boolean) => assembly.model(`icicle-${fine}`, () => icicleModel(fine));
    const set = assembly.set(`icicle-${district}`, () => new InstanceSet(`icicle-${district}`, district, [{ until: 9, model: model(true) }, { until: 60, model: model(false) }]));
    set.add(this.b.toWorld(x, y, z), [width, length, width], x * 7);
  }

  /**
   * Back-lit clock dial facing +Z that never goes dark. An instance has one address in the wave of lights,
   * so the dial shines evenly; merged into a facade it would get another brightness every metre.
   */
  dial(z: number, radius: number): void {
    const { assembly, district } = this;
    const set = assembly.set(`dial-${district}`, () => new InstanceSet(`dial-${district}`, district, [{ until: Infinity, model: assembly.model('dial', dialModel) }]));
    set.addMatrix(this.b.toMatrix({ z, s: radius }));
    this.lamp(0, 0, z, 0.001, 1, { alwaysOn: true });
  }

  /** One bushy garland segment, lying along the local Z axis with its snow on top. */
  twig(place: Place): void {
    twigSet(this).addMatrix(this.b.toMatrix(place));
  }

  /** A few icicles of mixed length along a line, in clusters. */
  icicles(from: Vec3, to: Vec3, density = 3, longest = 0.55): void {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const count = Math.round(length * density * this.detail);
    let t = this.dice.next();
    for (let i = 0; i < count; i++) {
      t = this.dice.chance(0.25) ? this.dice.next() : (t + this.dice.range(0.06, 0.2) / length) % 1;
      const long = Math.min(longest, this.dice.chance(0.18) ? this.dice.range(0.3, 0.55) : this.dice.range(0.08, 0.26));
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
