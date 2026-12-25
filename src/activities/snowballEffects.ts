import { Object3D, PlaneGeometry, Quaternion, Uniform, Vector3 } from 'three';
import { makeMaterial } from '../character/material';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import type { ActivityContext } from './activity';
import { SNOWBALL_RADIUS, type SnowballTarget } from './ballistics';
import type { ActivityProps } from './props';
import { craterMaterial, grainMaterial, groundSnow, LOOSE_GRAVITY, packedMaterial, powderMaterial, splashMaterial } from './snowballMaterials';
import { crumb, reliefSheet, SnowBatch } from './snowballMeshes';
import { GLANCE_ORIGIN, Relief, RELIEF_SPAN, reliefTexture, SPLASH_DEPTH } from './snowballRelief';

const PATCHES = 32;
const GRAINS = 1024;
/** Snow on snowfolk is lit like their bodies. It lasts under a second, so a few are plenty. */
const WORN = 8;
const CRUMBS = 384;
const PUFFS = 128;
const UP = new Vector3(0, 1, 0);
const EAST = new Vector3(1, 0, 0);
const IDENTITY = new Quaternion();
/** Seconds a patch on a wall takes to wear off at the end. */
const FADE = 7;
/** Seconds in which the ball is still seen, pressed flat against what it hit. */
const SQUASH = 0.012;
const NEVER = 1e6;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

type Ground = Pick<WorldBuild, 'groundKind' | 'groundHeight'>;
type Surface = 'snow' | 'hard' | 'wall' | 'folk';

export function snowSurfaceNormal(out: Vector3, height: Ground['groundHeight'], x: number, z: number) {
  const d = 0.07;
  return out.set(height(x - d, z) - height(x + d, z), d * 2, height(x, z - d) - height(x, z + d)).normalize();
}

/** Seconds until something thrown at `rise` metres a second has dropped by `drop` metres. */
export function landingTime(drop: number, rise: number, drag: number) {
  if (drop <= 0 && rise <= 0) return 0;
  const g = LOOSE_GRAVITY, limit = g / drag;
  let t = (rise + Math.sqrt(Math.max(0, rise * rise + 2 * g * drop))) / g + 0.01;
  for (let i = 0; i < 7; i++) {
    const left = Math.exp(-drag * t);
    const y = drop + (rise + limit) * (1 - left) / drag - limit * t;
    const speed = (rise + limit) * left - limit;
    if (speed > -0.01) t += 0.1;
    else t = Math.max(0, t - y / speed);
  }
  return t;
}

const newPatch = () => ({
  age: Infinity, life: 0, surface: 'wall' as Surface, anchor: undefined as Object3D | undefined,
  point: new Vector3(), local: new Vector3(), orientation: new Quaternion(), localRotation: new Quaternion(),
  /** Where the ball struck: the middle of the relief lies further on after a glancing hit. */
  struck: new Vector3(), cell: 0, scale: 1, depth: 0, bend: 0, mirror: 1, sheds: 0,
});

/**
 * Snow in the air. Each particle is written once, when it is thrown, and the shader follows its
 * flight from there, so hundreds of them take no time in `update`.
 */
class Spray {
  readonly batch: SnowBatch;
  private readonly launch;
  private readonly fall;
  private cursor = 0;
  private used = 0;
  private dirty = false;

  constructor(batch: SnowBatch) {
    this.batch = batch;
    this.launch = batch.extra('launch');
    this.fall = batch.extra('fall');
  }

  throw(at: Vector3, turn: Quaternion, x: number, y: number, z: number, speed: Vector3, birth: number,
    drag: number, a: number, life: number, b: number) {
    const index = this.cursor;
    this.cursor = (index + 1) % this.batch.capacity;
    this.used = Math.max(this.used, index + 1);
    this.batch.set(index, at, turn, x, y, z);
    this.launch.setXYZW(index, speed.x, speed.y, speed.z, birth);
    this.fall.setXYZW(index, drag, a, life, b);
    this.dirty = true;
  }

  draw() {
    this.batch.mesh.count = this.used;
    this.batch.mesh.visible = this.used > 0;
    if (this.dirty) this.batch.upload();
    this.dirty = false;
  }

  clear() {
    this.cursor = this.used = 0;
    this.dirty = false;
    this.batch.clear();
  }
}

export class SnowballEffects {
  private readonly patches = Array.from({ length: PATCHES }, newPatch);
  private readonly splashes: SnowBatch;
  private readonly worn: SnowBatch;
  private readonly craters: SnowBatch;
  private readonly grains: Spray;
  /** Grains that burst or fall from somebody. */
  private readonly crumbs: Spray;
  /** Which of the two is being thrown now. */
  private loose: Spray;
  private readonly powder: Spray;
  private readonly lie;
  private readonly body;
  /** For the ball in the mitten and in flight. */
  readonly packed;
  private readonly relief = reliefTexture();
  private readonly clock = new Uniform(0);
  /** When the last thing thrown has come to its end. */
  private quiet = 0;
  private readonly at = new Vector3();
  private readonly start = new Vector3();
  private readonly speed = new Vector3();
  private readonly end = new Vector3();
  private readonly tangent = new Vector3();
  private readonly across = new Vector3();
  private readonly out = new Vector3();
  private readonly slide = new Vector3();
  private readonly twist = new Quaternion();
  private readonly rotation = new Quaternion();
  private readonly axis = new Vector3();
  private readonly trailRandom: () => number;
  private patchCursor = 0;
  private patchCount = 0;

  constructor(context: ActivityContext, props: ActivityProps, private readonly random: () => number,
    private readonly ground: Partial<Ground>) {
    this.trailRandom = createRandom(random() * 0x100000000)('snow crumbs');
    this.body = makeMaterial(context.materials);
    this.packed = props.material(packedMaterial(this.body.material));
    const snow = groundSnow(context.materials), body = this.body.material;
    const crater = props.geometry(reliefSheet(1));
    this.splashes = new SnowBatch(props, 'Stuck snow', PATCHES, props.geometry(reliefSheet(28)),
      props.material(splashMaterial(snow, this.relief)));
    this.worn = new SnowBatch(props, 'Snow on snowfolk', WORN, props.geometry(reliefSheet(28)),
      props.material(splashMaterial(body, this.relief, 0.8)));
    this.craters = new SnowBatch(props, 'Snow dents', PATCHES, crater, props.material(craterMaterial(this.relief)));
    this.lie = [this.splashes, this.craters, this.worn].map(batch => ({ splat: batch.extra('splat'), lie: batch.extra('lie') }));
    this.grains = new Spray(new SnowBatch(props, 'Snow grains', GRAINS, props.geometry(crumb()),
      props.material(grainMaterial(snow, this.clock, 0.4))));
    this.crumbs = new Spray(new SnowBatch(props, 'Snow off snowfolk', CRUMBS, props.geometry(crumb()),
      props.material(grainMaterial(body, this.clock, 0.8))));
    this.loose = this.grains;
    this.powder = new Spray(new SnowBatch(props, 'Snow powder', PUFFS, props.geometry(new PlaneGeometry(2, 2)),
      props.material(powderMaterial(snow, this.clock))));
    this.craters.mesh.renderOrder = -1;
    this.powder.batch.mesh.renderOrder = 1;
    for (const batch of [this.splashes, this.worn, this.grains.batch, this.crumbs.batch, this.powder.batch]) batch.mesh.receiveShadow = true;
  }

  hit(where: Vector3, normal: Vector3, velocity: Vector3, target: SnowballTarget | null, reduced: boolean) {
    const point = this.at.copy(where);
    const height = this.ground.groundHeight;
    const floor = height?.(point.x, point.z) ?? 0;
    const ground = !target && normal.y > 0.53 && Math.abs(point.y - floor) < 0.095;
    const kind = ground ? this.ground.groundKind?.(point.x, point.z) ?? 'snow' : undefined;
    if (ground && height) {
      snowSurfaceNormal(normal, height, point.x, point.z);
      point.y = Math.max(floor, point.y);
    }

    const anchor = target?.anchor;
    this.slide.copy(velocity).addScaledVector(normal, -normal.dot(velocity));
    const graze = Math.min(1, this.slide.length() / 13);
    const up = this.rotation.setFromUnitVectors(UP, normal);
    const localX = this.tangent.copy(EAST).applyQuaternion(up);
    const across = this.across.crossVectors(localX, normal);
    // A scoring volume can enclose empty space in front of a range board.
    // Only physical surfaces or animated bodies can hold a persistent mark.
    const patch = !target || anchor ? this.nextPatch() : undefined;
    if (patch) {
      const surface: Surface = anchor ? 'folk' : kind === 'snow' ? 'snow' : ground ? 'hard' : 'wall';
      const glance = graze > 0.42;
      patch.anchor = anchor;
      patch.surface = surface;
      patch.age = 0;
      patch.life = anchor ? 0.62 + this.random() * 0.13 : 24 + this.random() * 13;
      patch.sheds = reduced || !anchor ? 0 : 2;
      patch.cell = (surface === 'snow' ? Relief.crater : glance ? Relief.glance : Relief.splash) + (this.random() < 0.5 ? 0 : 1);
      patch.mirror = this.random() < 0.5 ? -1 : 1;
      patch.scale = (surface === 'folk' ? 0.82 : surface === 'snow' ? 1.4 : 1) * (0.94 + this.random() * 0.16);
      patch.depth = surface === 'hard' ? 0.018 : surface === 'folk' ? 0.02 : SPLASH_DEPTH * (0.9 + this.random() * 0.25);
      patch.bend = anchor ? 0.38 / target.radius : 0;
      const travel = Math.atan2(-across.dot(this.slide), localX.dot(this.slide));
      const turn = glance || (surface === 'snow' && graze > 0.1)
        ? travel + (this.random() - 0.5) * 0.3 : this.random() * Math.PI * 2;
      patch.orientation.copy(up).multiply(this.twist.setFromAxisAngle(UP, turn));
      patch.struck.copy(point);
      patch.point.copy(point).addScaledVector(normal, surface === 'snow' ? 0.006 : anchor ? -0.012 : 0.002);
      if (glance && surface !== 'snow') {
        this.axis.copy(EAST).applyQuaternion(patch.orientation);
        patch.point.addScaledVector(this.axis, -GLANCE_ORIGIN * RELIEF_SPAN * patch.scale);
      }
      if (anchor) {
        patch.local.copy(patch.point);
        anchor.worldToLocal(patch.local);
        anchor.getWorldQuaternion(this.rotation).invert();
        patch.localRotation.copy(this.rotation).multiply(patch.orientation);
      }
    }
    this.loose = anchor ? this.crumbs : this.grains;
    this.burst(point, normal, floor, ground, kind === 'cobble' || kind === 'ice', reduced);
    if (!reduced && !ground && !anchor && patch) this.trickle(point, normal, floor);
  }

  /** Everything that flies: powder, a spray of grains, and two or three soft lumps. */
  private burst(point: Vector3, normal: Vector3, floor: number, ground: boolean, hard: boolean, reduced: boolean) {
    const { random, tangent, across, slide, speed, start } = this;
    const now = this.clock.value;
    // Snow is thrown out along the surface, and on the ground it also leaps up.
    const kick = ground ? 0.85 : 0.6;
    const puffs = reduced ? 3 : 12;
    const first = random() * Math.PI * 2;
    for (let i = 0; i < puffs; i++) {
      const a = first + i * 2.4 + random() * 0.7, r = 0.3 + 0.7 * random();
      const side = reduced ? 0.25 : 1.6 * r;
      speed.copy(slide).multiplyScalar((reduced ? 0.02 : 0.10) * (0.4 + r))
        .addScaledVector(normal, (reduced ? 0.25 : 0.5 + 1.7 * random()) * kick)
        .addScaledVector(tangent, Math.cos(a) * side).addScaledVector(across, Math.sin(a) * side);
      start.copy(point).addScaledVector(normal, 0.03 + random() * 0.03)
        .addScaledVector(tangent, Math.cos(a) * 0.035 * r).addScaledVector(across, Math.sin(a) * 0.035 * r);
      const small = random();
      const from = 0.038 + 0.044 * small, to = 0.095 + 0.14 * small;
      const life = (i < 4 ? 0.30 : 0.5) + 0.38 * random();
      this.powder.throw(start, IDENTITY, from, to, 1, speed, now + SQUASH + (i > 7 ? 0.012 : 0), 6.2,
        (reduced ? 0.4 : 0.85) + 0.15 * random(), life, random());
      this.lasts(now + life + 0.03);
    }
    if (reduced) return;

    const grains = 46 + Math.floor(random() * 14);
    for (let i = 0; i < grains; i++) {
      const a = random() * Math.PI * 2;
      const r = random();
      const mist = i % 4 === 3;
      const size = mist ? 0.0007 + 0.0006 * random() : 0.001 + 0.0026 * random() ** 1.8;
      const pace = mist ? 0.8 + 1.6 * r : 1.1 + 4.2 * r * r;
      speed.copy(slide).multiplyScalar((mist ? 0.12 : 0.16) + 0.26 * random())
        .addScaledVector(normal, (0.35 + (mist ? 1.6 : 2.3) * random()) * kick)
        .addScaledVector(tangent, Math.cos(a) * pace).addScaledVector(across, Math.sin(a) * pace);
      start.copy(point).addScaledVector(normal, 0.012 + 0.02 * random())
        .addScaledVector(tangent, Math.cos(a) * 0.05 * r).addScaledVector(across, Math.sin(a) * 0.05 * r);
      // The finest grains are stopped by the air almost at once and sift down.
      this.grain(start, speed, floor, size, mist ? 9 + 3 * random() : 5.5 - 900 * size + 3 * random(),
        now + 0.014 * random(), hard ? 1.2 + 2 * random() : 0.3 + 0.8 * random());
    }
    const lumps = 2 + Math.floor(random() * 2);
    for (let i = 0; i < lumps; i++) {
      const a = first + 2.1 * i + random();
      const pace = 0.35 + 0.9 * random();
      speed.copy(slide).multiplyScalar(0.10 + 0.12 * random()).addScaledVector(normal, (0.5 + 0.8 * random()) * kick)
        .addScaledVector(tangent, Math.cos(a) * pace).addScaledVector(across, Math.sin(a) * pace);
      start.copy(point).addScaledVector(normal, 0.02);
      this.lump(start, speed, floor, 0.0075 + 0.0045 * random(), now + 0.01);
    }
  }

  /** Loose crumbs run down below snow that sticks to a wall. */
  private trickle(point: Vector3, normal: Vector3, floor: number) {
    const { random, tangent, across, speed, start } = this;
    for (let i = 0; i < 16; i++) {
      const a = random() * Math.PI * 2, r = 0.075 * Math.sqrt(random());
      start.copy(point).addScaledVector(normal, 0.022)
        .addScaledVector(tangent, Math.cos(a) * r).addScaledVector(across, Math.sin(a) * r);
      speed.copy(normal).multiplyScalar(0.05 + 0.1 * random());
      this.grain(start, speed, floor, 0.0012 + 0.0026 * random() ** 2, 4 + 2 * random(),
        this.clock.value + 0.12 + 1.5 * random() ** 1.6, 0.4 + 0.5 * random());
    }
  }

  private lasts(until: number) { this.quiet = Math.max(this.quiet, until); }

  private turned(random: () => number) {
    this.axis.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    return this.twist.setFromAxisAngle(this.axis, random() * Math.PI * 2);
  }

  /** Throws one grain and works out where it comes down. Returns that moment, and `end` is the place. */
  private grain(from: Vector3, speed: Vector3, floor: number, size: number, drag: number, birth: number, rests: number,
    random = this.random) {
    const height = this.ground.groundHeight;
    let time = landingTime(from.y - floor, speed.y, drag);
    this.end.copy(speed).multiplyScalar((1 - Math.exp(-drag * time)) / drag).add(from);
    this.end.y = height?.(this.end.x, this.end.z) ?? floor;
    if (height) time = landingTime(from.y - this.end.y, speed.y, drag);
    const life = time + rests;
    this.loose.throw(from, this.turned(random), size, size * (0.7 + 0.3 * random()), size * (0.9 + 0.5 * random()),
      speed, birth, drag, time, life, size * 1.4);
    this.lasts(birth + life);
    return birth + time;
  }

  /** A soft lump that falls apart where it lands. */
  private lump(from: Vector3, speed: Vector3, floor: number, size: number, birth: number) {
    const landed = this.grain(from, speed, floor, size, 0.7, birth, 0.05);
    const { random, end } = this;
    const x = end.x, y = end.y, z = end.z;
    const vx = speed.x * 0.22, vz = speed.z * 0.22;
    for (let i = 0; i < 9; i++) {
      const a = random() * Math.PI * 2, r = random();
      this.start.set(x + Math.cos(a) * size * r, y + size * 0.5, z + Math.sin(a) * size * r);
      this.speed.set(vx + Math.cos(a) * 0.7 * r, 0.25 + 0.7 * random(), vz + Math.sin(a) * 0.7 * r);
      this.grain(this.start, this.speed, y, size * (0.15 + 0.28 * random()), 4, landed, 0.5 + 0.9 * random());
    }
  }

  private nextPatch() {
    for (let i = 0; i < PATCHES; i++) {
      const index = this.patchCursor++ % PATCHES;
      const patch = this.patches[index];
      if (patch.age < patch.life) continue;
      this.patchCount = Math.max(this.patchCount, index + 1);
      return patch;
    }
    // At saturation the new hit still sprays, and existing snow finishes fading.
    return undefined;
  }

  shed(from: Vector3, velocity: Vector3) {
    const random = this.trailRandom;
    this.speed.copy(velocity).multiplyScalar(0.12);
    this.start.copy(from).addScaledVector(velocity, -0.006);
    this.start.x += (random() - 0.5) * 0.09;
    this.start.y -= random() * 0.06;
    this.start.z += (random() - 0.5) * 0.09;
    const life = 0.16 + random() * 0.16, size = 0.0016 + random() * 0.0022;
    this.grains.throw(this.start, this.turned(random), size, size * 0.8, size * 1.2, this.speed, this.clock.value,
      3, NEVER, life, 0);
    this.lasts(this.clock.value + life);
  }

  update(dt: number) {
    this.clock.value += dt;
    if (this.quiet && this.clock.value > this.quiet) this.settle();
    const height = this.ground.groundHeight;
    for (let i = 0; i < this.patchCount; i++) {
      const patch = this.patches[i];
      if (patch.age >= patch.life) continue;
      patch.age += dt;
      const { anchor, surface, age, life } = patch;
      if (anchor) {
        anchor.localToWorld(patch.point.copy(patch.local));
        patch.orientation.copy(anchor.getWorldQuaternion(this.rotation)).multiply(patch.localRotation);
      } else if (surface === 'wall' && age > life - FADE) patch.point.y -= 0.006 * dt * (1 - (life - age) / FADE);
      if (!patch.sheds || age < 0.60 - patch.sheds * 0.12) continue;
      patch.sheds--;
      this.loose = this.crumbs;
      this.crumble(patch.point, patch.orientation, height?.(patch.point.x, patch.point.z) ?? 0);
    }
  }

  /** The snow shaken off a snowman falls from where the body is by now. */
  private crumble(from: Vector3, orientation: Quaternion, floor: number) {
    const { random, start, speed } = this;
    const out = this.out.copy(UP).applyQuaternion(orientation);
    const now = this.clock.value;
    for (let i = 0; i < 22; i++) {
      this.axis.set(random() - 0.5, 0, random() - 0.5).multiplyScalar(0.19).applyQuaternion(orientation);
      start.copy(from).add(this.axis).addScaledVector(out, 0.025);
      speed.copy(out).multiplyScalar(0.12 + random() * 0.45);
      speed.x += (random() - 0.5) * 0.5;
      speed.z += (random() - 0.5) * 0.5;
      const late = now + random() * 0.13;
      if (i === 0) this.lump(start, speed, floor, 0.009, late);
      else this.grain(start, speed, floor, 0.0012 + 0.0032 * random() ** 1.7, 3.5 + 2 * random(), late, 0.4 + 0.6 * random());
    }
  }

  /** `balls` also draws the ball in its one instant of contact. */
  draw(reduced: boolean, balls?: SnowBatch) {
    this.splashes.clear();
    this.craters.clear();
    this.worn.clear();
    for (let i = 0; i < this.patchCount; i++) {
      const patch = this.patches[i];
      const { age, life, surface, orientation } = patch;
      if (age >= life) continue;
      if (balls && !reduced && age < SQUASH) {
        this.out.copy(UP).applyQuaternion(orientation);
        this.start.copy(patch.struck).addScaledVector(this.out, SNOWBALL_RADIUS * 0.45);
        balls.add(this.start, orientation, 1, 0.6, 1);
        continue;
      }
      const which = surface === 'snow' ? 1 : surface === 'folk' ? 2 : 0;
      const batch = which === 1 ? this.craters : which ? this.worn : this.splashes;
      if (batch.mesh.count === batch.capacity) continue;
      const worn = 1 - smooth((life - age) / (surface === 'folk' ? 0.22 : FADE));
      const spread = reduced ? 1 : 0.42 + 0.58 * Math.sqrt(clamp(age / 0.055));
      const index = batch.mesh.count;
      const size = RELIEF_SPAN * patch.scale * spread;
      batch.add(patch.point, orientation, size, 1, size);
      const { splat, lie } = this.lie[which];
      splat.setXYZW(index, patch.cell, which === 1 ? worn : 0.06 + 0.94 * worn, patch.depth * (1 - 0.6 * worn), patch.bend);
      lie.setXYZW(index, patch.mirror, which === 1 ? 0.03 : surface === 'folk' ? 0.13 : surface === 'hard' ? 0.03 : 0.16,
        surface === 'wall' ? 0.3 : surface === 'folk' ? 0.35 : 0, surface === 'folk' ? 1.3 : surface === 'wall' ? 1.4 : 1.08);
    }
    this.splashes.upload();
    this.craters.upload();
    this.worn.upload();
    this.grains.draw();
    this.crumbs.draw();
    this.powder.draw();
  }

  /** Nothing is in the air: start the pools and their clock afresh. */
  private settle() {
    this.clock.value = this.quiet = 0;
    this.grains.clear();
    this.crumbs.clear();
    this.powder.clear();
  }

  clear() {
    this.settle();
    this.patchCursor = this.patchCount = 0;
    for (const patch of this.patches) {
      patch.anchor = undefined;
      patch.age = Infinity;
    }
    this.splashes.clear();
    this.craters.clear();
    this.worn.clear();
  }

  dispose() {
    this.clear();
    for (const batch of [this.splashes, this.craters, this.worn, this.grains.batch, this.crumbs.batch, this.powder.batch]) {
      batch.dispose();
    }
    this.relief.dispose();
    this.body.dispose();
  }
}
