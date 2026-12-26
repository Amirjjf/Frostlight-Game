import { Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, type Material } from 'three';
import type { ColliderDesc, LampDesc, MaterialLibrary, Vec3 } from '../../contracts';
import { Builder, template, type Place } from '../kit/builder';
import { resolveMaterial } from '../kit/instances';
import type { Dice } from '../kit/math';
import { ball, lathe } from '../kit/shapes';
import { SparkSet } from '../kit/sparks';
import { SPARK } from '../palette';
import { RoomBake } from './bake';
import { emberMaterial, flameMaterial, flames, frostMaterial, glassMaterial, light, shineMaterial, type Flame, type RoomClock } from './light';

/** Bulb colours as light, a little stronger than outdoors would bear. */
const BULBS = {
  amber: light('#ffb65c', 3.4), gold: light('#ffd58a', 3.2), ruby: light('#ff3b4e', 3.6), green: light('#35c46a', 2.9), blue: light('#3f8cff', 3.2), pink: light('#ff7fb0', 2.8),
} as const;
export type RoomBulb = keyof typeof BULBS;

interface Stock {
  model: Builder;
  matrices: Matrix4[];
}

/**
 * The working context of one room, like `Site` is for a street. Coordinates are local: the middle of the floor is the
 * origin, +Z points to the door. Everything still ends up in one mesh per material.
 */
export class Room {
  /** Floor, walls, ceiling and rug, which take the shadows of the lamps. */
  readonly shell = new Builder();
  readonly b = new Builder();
  /** Vertex colours are light. */
  readonly lit = new Builder();
  readonly embers = new Builder();
  readonly glass = new Builder();
  readonly panes = new Builder();
  readonly colliders: ColliderDesc[] = [];
  readonly lamps: LampDesc[] = [];
  readonly candles: Flame[] = [];
  readonly hearth: Flame[] = [];
  /** For a crowded room: brass lines and ribbons throw no shade, and small things share theirs more widely. */
  crowded = false;
  /** In a crowded room, how many cells per metre small things use to share their shade; fewer is quicker. */
  grain = 13;
  private readonly stock = new Map<string, Stock>();
  private readonly clock = { time: { value: 0 } };

  private readonly sparks: SparkSet;

  constructor(readonly dice: Dice, private readonly origin: readonly [x: number, z: number], private readonly half: readonly [x: number, z: number], private readonly height: number, readonly festive = false) {
    this.sparks = new SparkSet(festive ? 'christmas' : 'bakery', 'row', { dormant: 1, intensity: festive ? 3.8 : 3.1 });
  }

  // The room root supplies the final translation into the city.
  spark(x: number, y: number, z: number, tint: string, radius: number, { gain }: { gain?: number } = {}): void {
    this.sparks.add(this.b.toWorld(x, y, z), tint, radius, { gain });
  }

  /** Runs `draw` in a child coordinate system of every builder at once. */
  at(place: Place, draw: () => void): void {
    const { shell, b, lit, embers, glass, panes } = this;
    shell.at(place, () => b.at(place, () => lit.at(place, () => embers.at(place, () => glass.at(place, () => panes.at(place, draw))))));
  }

  world([x, y, z]: Vec3): Vec3 {
    return [x + this.origin[0], y, z + this.origin[1]];
  }

  solid(x: number, y: number, z: number, hx: number, hy: number, hz: number, rotationY = 0): void {
    this.colliders.push({ shape: 'box', position: this.world([x, y, z]), halfSize: [hx, hy, hz], ...(rotationY ? { rotationY } : {}) });
  }

  post(x: number, z: number, radius: number, height: number, from = 0): void {
    this.colliders.push({ shape: 'cylinder', position: this.world([x, from + height / 2, z]), radius, halfHeight: height / 2 });
  }

  /** A real light, in room coordinates. */
  lamp(x: number, y: number, z: number, color: string, intensity: number, range: number): void {
    this.lamps.push({ position: [x, y, z], color, intensity, range, district: 'row', alwaysOn: true });
  }

  /** Something modelled once and placed often, at a place in the current coordinate system. */
  put(name: string, make: (b: Builder) => void, place: Place): void {
    let found = this.stock.get(name);
    if (!found) this.stock.set(name, (found = { model: template(make), matrices: [] }));
    found.matrices.push(this.b.toMatrix(place));
  }

  /** Selects a light by colour for the shapes that follow. */
  shine(hex: string, power: number): Builder {
    this.lit.use('paint');
    this.lit.rgb(...light(hex, power));
    return this.lit;
  }

  bulb(x: number, y: number, z: number, color: RoomBulb, size = 0.02, sides = 8): void {
    if (size >= 0.01) {
      const tint = color === 'gold' ? SPARK.white : color === 'amber' ? SPARK.warm : SPARK[color];
      this.spark(x, y, z, this.festive || color === 'ruby' ? tint : SPARK.white, size);
      return;
    }
    this.lit.use('paint');
    this.lit.rgb(...BULBS[color]);
    ball(this.lit, x, y, z, size, sides, sides - 2, 1.15);
  }

  /** Wax candle standing on y, with its flame and a warm top. */
  candle(x: number, y: number, z: number, height: number, radius: number, color = '#f3e2bd'): void {
    const { b, lit, dice } = this;
    b.use('paint', color);
    const drip = dice.range(0, 6);
    b.at({ x, y, z }, () => lathe(b, [[radius * 1.06, 0], [radius, height * 0.15], [radius, height * 0.9], [radius * 0.94, height], [radius * 0.7, height * 0.985], [0, height * 0.96]], { segments: 14, crease: 0.9, shape: (a, py) => 1 + 0.07 * Math.max(0, Math.sin(a * 3 + drip)) * (py / height) }));
    // The wax glows below the flame.
    lit.use('paint');
    lit.rgb(0.95, 0.42, 0.11);
    lit.at({ x, y, z }, () => lathe(lit, [[radius * 0.9, height * 0.99], [radius * 0.45, height * 1.0], [0, height * 0.985]], { segments: 10, crease: 9 }));
    b.use('coal', '#2a1c14');
    lathe2(b, x, y + height * 0.97, z, 0.0035, 0.022);
    const [wx, wy, wz] = b.toWorld(x, y + height + 0.006, z);
    this.candles.push({ position: [wx, wy, wz], height: dice.range(0.07, 0.085), radius: 0.0165, heat: 1, sway: 0.13 }, { position: [wx, wy + 0.004, wz], height: 0.05, radius: 0.0095, heat: 1, sway: 0.1 });
  }

  /** Makes the meshes. `shine` and `clock` are for parts that move by themselves. */
  finish(materials: MaterialLibrary): { root: Group; tick(time: number): void; shine: Material; clock: RoomClock } {
    const { shell, b, lit, embers, glass, panes, clock, half, height } = this;
    const bake = new RoomBake([-half[0], 0, -half[1]], [half[0], height, half[1]], this.crowded ? this.grain : undefined);
    for (const builder of [shell, b]) for (const [key, buffer] of builder.buffers) if (!this.crowded || (key !== 'glass' && key !== 'cloth')) bake.add(buffer);
    // Only the lamps that carry the room leave shadows worth having.
    const main = [...this.lamps].sort((p, q) => q.intensity - p.intensity).slice(0, 3);
    for (const buffer of shell.buffers.values()) bake.shade(buffer, main);
    for (const buffer of b.buffers.values()) bake.shade(buffer, [], true);

    const root = new Group();
    root.add(this.sparks.build(materials));
    const add = (name: string, builder: Builder, material: (key: string) => Material, order = 0) => {
      for (const [key, buffer] of builder.buffers) {
        if (!buffer.indices) continue;
        const mesh = new Mesh(buffer.toGeometry(true), material(key));
        mesh.name = `${name}:${key}`;
        mesh.renderOrder = order;
        root.add(mesh);
      }
    };
    const surface = (key: string) => resolveMaterial(materials, key as Parameters<typeof resolveMaterial>[1], 'row');
    add('shell', shell, surface);
    add('things', b, surface);
    const shine = shineMaterial(clock), ember = emberMaterial(clock), flame = flameMaterial(clock);
    add('shine', lit, () => shine);
    const frost = frostMaterial(), clear = glassMaterial();
    add('frost', panes, () => frost, 10);
    add('glass', glass, () => clear, 20);
    if (this.candles.length) root.add(flames(flame, this.candles, 'candle flames'));

    const fire = new Group();
    fire.name = 'fire';
    for (const buffer of embers.buffers.values()) fire.add(new Mesh(buffer.toGeometry(true), ember));
    if (this.hearth.length) fire.add(flames(flame, this.hearth, 'flames'));
    root.add(fire);

    for (const [name, { model, matrices }] of this.stock) {
      const array = new Float32Array(matrices.length * 16), tints = new Float32Array(matrices.length * 3);
      matrices.forEach((matrix, i) => {
        matrix.toArray(array, i * 16);
        const open = bake.above(matrix.elements[12], matrix.elements[13], matrix.elements[14]);
        tints.set([open + (1 - open) * 0.32, open + (1 - open) * 0.22, open + (1 - open) * 0.16], i * 3);
      });
      const shared = new InstancedBufferAttribute(array, 16), colors = new InstancedBufferAttribute(tints, 3);
      for (const [key, buffer] of model.buffers) {
        if (!buffer.indices) continue;
        const mesh = new InstancedMesh(buffer.toGeometry(true), surface(key), 0);
        mesh.name = `${name}:${key}`;
        mesh.instanceMatrix = shared;
        mesh.instanceColor = colors;
        mesh.count = matrices.length;
        mesh.computeBoundingSphere();
        root.add(mesh);
      }
    }
    return { root, shine, clock, tick: (time) => void (clock.time.value = time) };
  }
}

/** Short upright stick. */
function lathe2(b: Builder, x: number, y: number, z: number, radius: number, height: number): void {
  b.at({ x, y, z }, () => lathe(b, [[radius, 0], [radius, height], [0, height]], { segments: 5 }));
}
