import type { ColliderDesc, DistrictId, LampDesc, QualityLevel, Spot, Vec3 } from '../contracts';
import { displayWakesAt, lightPlace, wakesAt } from './kit/address';
import { type Builder, type Place, template } from './kit/builder';
import { InstanceSet } from './kit/instances';
import { Dice } from './kit/math';
import type { Assembly } from './kit/scene';
import type { SparkSet, SparkStyle } from './kit/sparks';
import type { DoorPlan } from './parts/door';
import { disc, lathe, surface } from './kit/shapes';
import { BULB, FESTIVE, IRON, LANTERN, PAINT, type BulbColor } from './palette';
import { twigSet } from './parts/fir';

/** Where a chimney smokes. The animated part lives in `parts/smoke.ts`. */
export interface SmokeDesc {
  position: Vec3;
  district: DistrictId;
}

/** Where something hot steams. The animated part lives in `interiors/steam.ts`. */
export interface Vent {
  position: Vec3;
  /** How high the steam climbs before it is gone, and how wide it spreads. */
  rise: number;
  width: number;
  strength?: number;
}

/** Collected gameplay data next to the geometry. */
export class WorldData {
  readonly colliders: ColliderDesc[] = [];
  readonly spots = new Map<string, Spot>();
  readonly paths = new Map<string, readonly Vec3[]>();
  readonly views = new Map<string, { position: Vec3; target: Vec3; fov?: number }>();
  readonly lamps: LampDesc[] = [];
  readonly smoke: SmokeDesc[] = [];
  /** Hot things in the open air. */
  readonly vents: Vent[] = [];
  /** Things full of small lights that colour the snow around them. */
  readonly shines: { at: Vec3; colors: readonly string[]; strength: number }[] = [];
  /** Doors that open, by the id of their house. */
  readonly doors = new Map<string, DoorPlan>();

  spot(id: string, x: number, z: number, facing: number, district: DistrictId, y = 0): void {
    this.spots.set(id, { id, position: [x, y, z], facing, district });
  }
}

/** How finely to model. Lower presets drop the smallest repeated parts. */
export const DETAIL: Record<QualityLevel, number> = { low: 0.4, medium: 0.7, high: 1, ultra: 1.2 };

/** Pear-shaped bulb, one unit in radius, hanging from its cap. */
const bulbModel = (color: string, level: 0 | 1 | 2 | 3) =>
  template((b) => {
    b.use(`glow/${color}`);
    if (level === 3) {
      // A spark of six triangles, slightly larger so that it does not flicker between pixels.
      lathe(b, [[0, -1.3], [1.3, 0], [0, 0.9]], { segments: 3, crease: 9 });
      return;
    }
    if (level === 2) {
      // Round enough across a street; a plain spark would show as a diamond.
      lathe(b, [[0, -1.2], [0.92, -0.62], [0.98, 0.34], [0, 0.86]], { segments: 6, crease: 9 });
      return;
    }
    const rows = level ? 4 : 7;
    const profile = Array.from({ length: rows + 1 }, (_, i) => {
      const t = i / rows, a = -Math.PI / 2 + t * Math.PI * 0.86;
      return [Math.max(0, Math.cos(a)) * (1 - 0.1 * t), Math.sin(a) * 1.12 - 0.06] as const;
    });
    lathe(b, profile, { segments: level ? 11 : 12, crease: 9 });
    if (level) return;
    b.use('metal', IRON);
    lathe(b, [[0.44, 0.84], [0.5, 0.92], [0.5, 1.2], [0.4, 1.34], [0.14, 1.42], [0, 1.44]], { segments: 8, crease: 0.9 });
  });

/** Six panes of a lantern, slightly wider at the top. */
const glassModel = () =>
  template((b) => {
    b.use(`glow/${LANTERN}`);
    lathe(b, [[0.085, 0.06], [0.125, 0.3]], { segments: 6, facets: true });
  });

/** Eight-pointed paper star of radius one, folded to a ridge along every ray. */
const starModel = () =>
  template((b) => {
    b.use('glow/#ffd58a');
    const n = 8;
    for (const face of [1, -1]) {
      const point = (i: number) => {
        const a = (i / (n * 2)) * Math.PI * 2, r = i % 2 ? 0.4 : i % 4 ? 0.82 : 1;
        return b.v(Math.sin(a) * r, Math.cos(a) * r, 0, Math.sin(a) * 0.6, Math.cos(a) * 0.6, face, 0, 0);
      };
      const heart = b.v(0, 0, 0.3 * face, 0, 0, face, 0, 0);
      for (let i = 0; i < n * 2; i++) {
        const p = point(i), q = point(i + 1);
        if (face > 0) b.tri(heart, q, p);
        else b.tri(heart, p, q);
      }
    }
  });

export interface Glow {
  intensity: number;
  range: number;
  color?: string;
  alwaysOn?: boolean;
}

const dialModel = () =>
  template((b) => {
    b.use('glow/#ffe2b0', PAINT.cream);
    disc(b, 1, 0);
  });

const icicleModel = (fine: boolean) =>
  template((b) => {
    // Frosted and white at its root, clear and blue along the core, bright again at the wet tip. The glass finish
    // mirrors the night and keeps lamplight to a glint; the ice finish would add its own milky cracks.
    const tone = (y: number, edge: number) => {
      const root = Math.max(0, 1 + y * 4.5), tip = Math.max(0, -y * 5 - 4), k = Math.min(1, root + tip * 0.6 + edge * 0.7);
      b.rgb(0.1 + 0.62 * k, 0.24 + 0.56 * k, 0.46 + 0.5 * k);
      return 1;
    };
    b.use('glass');
    if (fine) {
      const rows = [[0, -1], [0.1, -0.93], [0.2, -0.78], [0.33, -0.62], [0.38, -0.52], [0.54, -0.36], [0.6, -0.25], [0.85, -0.08], [1.2, 0.03]] as const, n = 10;
      surface(b, n + 1, rows.length, (i, j, out) => {
        const a = (i / n) * Math.PI * 2, [r, y] = rows[j], k = r * (1 + Math.sin(a * 2 + y * 5) * 0.12);
        out[0] = Math.sin(a) * k;
        out[1] = y;
        out[2] = Math.cos(a) * k;
      }, { wrap: true, shade: (i, j) => tone(rows[j][1], i % 5 === 0 ? 0.45 : 0) });
    } else {
      surface(b, 5, 3, (i, j, out) => {
        const a = (i / 4) * Math.PI * 2, [r, y] = ([[0, -1], [0.42, -0.45], [1, 0.02]] as const)[j];
        out[0] = Math.sin(a) * r;
        out[1] = y;
        out[2] = Math.cos(a) * r;
      }, { wrap: true, shade: (_, j) => tone([-1, -0.45, 0.02][j], 0) });
    }
  });

/**
 * The working context of one district chunk: where to draw, which dice to roll, and shortcuts for
 * the small instanced parts. Positions given to `bulb`, `icicle` and `lamp` are local to the builder.
 */
export class Site {
  readonly b: Builder;
  private lights: SparkSet | null = null;
  constructor(
    readonly assembly: Assembly,
    readonly data: WorldData,
    readonly district: DistrictId,
    private readonly place: string,
    readonly dice: Dice,
    readonly detail: number,
    reach?: number,
  ) {
    this.b = assembly.chunk(place, district, reach);
  }

  /** Same district and dice, drawing into another chunk. */
  chunk(name: string, reach?: number): Site {
    return new Site(this.assembly, this.data, this.district, name, this.dice, this.detail, reach);
  }

  bulb(x: number, y: number, z: number, color: BulbColor = 'amber', size = 0.05): void {
    const { assembly, district } = this;
    const [kind, glass, tint] = color in FESTIVE ? ['festive', '#ffffff', FESTIVE[color as keyof typeof FESTIVE]] : [color, BULB[color as keyof typeof BULB], null];
    const model = (level: 0 | 1 | 2 | 3) => assembly.model(`bulb-${kind}-${level}`, () => bulbModel(glass, level));
    // Distances count in bulb sizes: the big ones on the square stay round for longer than those on a small fir.
    const set = assembly.set(`bulb-${district}-${kind}`, () => new InstanceSet(`bulb-${district}-${kind}`, district, [{ until: 80, model: model(0) }, { until: 280, model: model(1) }, { until: 800, model: model(2) }, { until: Infinity, model: model(3) }], { relative: true }));
    set.add(this.b.toWorld(x, y, z), size, 0, tint);
  }

  /**
   * One of the tiny lights that come by the thousand, `radius` in metres. Everything on the open plaza shares one set;
   * a stretch of the street or a group of facades has its own.
   */
  spark(x: number, y: number, z: number, color: string, radius: number, style?: SparkStyle): void {
    // The carousel never goes dark.
    this.lights ??= this.assembly.sparkSet(/^square-(ground|props|tree)$/.test(this.place) ? 'plaza' : this.place, this.district, { dormant: this.place.startsWith('carousel') ? 1 : 0.5, intensity: 3.6 });
    this.lights.add(this.b.toWorld(x, y, z), color, radius, style);
  }

  /** Lets something full of light shine on the snow around it. The ground takes the colour when the world is complete. */
  shine(x: number, z: number, colors: readonly string[], strength = 1.6): void {
    this.data.shines.push({ at: this.b.toWorld(x, 0.35, z), colors, strength });
  }

  icicle(x: number, y: number, z: number, length: number, width = 0.028): void {
    const { assembly, district } = this;
    const model = (fine: boolean) => assembly.model(`icicle-${fine}`, () => icicleModel(fine));
    const set = assembly.set(`icicle-${district}`, () => new InstanceSet(`icicle-${district}`, district, [{ until: 18, model: model(true) }, { until: 100, model: model(false) }]));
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

  /** Glass of a lantern. An instance, so that all six panes wake at once and at the same time as its light. */
  glass(place: Place): void {
    const { assembly, district } = this;
    assembly.set(`lantern-${district}`, () => new InstanceSet(`lantern-${district}`, district, [{ until: Infinity, model: assembly.model('lantern', glassModel) }])).addMatrix(this.b.toMatrix(place));
  }

  /** Lit paper star hanging in a window. */
  paperStar(place: Place): void {
    const { assembly, district } = this;
    assembly.set(`star-${district}`, () => new InstanceSet(`star-${district}`, district, [{ until: 70, model: assembly.model('star', starModel) }])).addMatrix(this.b.toMatrix(place));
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

  /** A light right at its fixture. */
  lamp(x: number, y: number, z: number, intensity: number, range: number, options: { color?: string; alwaysOn?: boolean } = {}): void {
    this.light(this.b.toWorld(x, y, z), { intensity, range, ...options });
  }

  /** A light thrown by the lantern at `from`, placed near a point in front of it. A dark lantern throws none. */
  spill(x: number, y: number, z: number, from: readonly [number, number], glow: Glow): void {
    const target = this.b.toWorld(x, y, z), lantern = this.b.toWorld(from[0], y, from[1]);
    const start = glow.alwaysOn ? 0 : wakesAt(lantern[0], lantern[2]);
    const [px, pz] = lightPlace([target[0], target[2]], [lantern[0], lantern[2]], start);
    this.light([px, target[1], pz], glow);
    // The lantern keeps its own address lit as well.
    if (glow.alwaysOn) this.light(lantern, { intensity: 0.001, range: 1, alwaysOn: true });
  }

  /** Light of a shop display with its glass in the plane z = `glass`. */
  displayLight(x: number, y: number, z: number, glass: number, glow: Glow): void {
    const target = this.b.toWorld(x, y, z), pane = this.b.toWorld(x, y, glass);
    const l = Math.hypot(target[0] - pane[0], target[2] - pane[2]);
    const start = displayWakesAt(pane[0], pane[2], (target[0] - pane[0]) / l, (target[2] - pane[2]) / l);
    const [px, pz] = lightPlace([target[0], target[2]], [pane[0], pane[2]], start);
    this.light([px, target[1], pz], glow);
  }

  private light(position: Vec3, { color = '#ffb65c', intensity, range, alwaysOn }: Glow): void {
    this.data.lamps.push({ position, color, intensity, range, district: this.district, ...(alwaysOn ? { alwaysOn: true } : {}) });
  }
}
