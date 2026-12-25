import {
  DynamicDrawUsage, InstancedBufferAttribute, MeshStandardMaterial, Object3D, PlaneGeometry, Quaternion, Vector3,
} from 'three';
import type { WorldBuild } from '../contracts';
import { createRandom } from '../core/random';
import type { ActivityContext } from './activity';
import { SNOWBALL_RADIUS, type SnowballTarget } from './ballistics';
import type { ActivityProps } from './props';
import { contactShape, SnowBatch, snowClump } from './snowballMeshes';

const PATCHES = 32;
const CRUMBS = 256;
const PUFFS = 72;
const UP = new Vector3(0, 1, 0);
const EAST = new Vector3(1, 0, 0);
const IDENTITY = new Quaternion();
const FADE = 6;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

type Ground = Pick<WorldBuild, 'groundKind' | 'groundHeight'>;
type Surface = 'snow' | 'hard' | 'wall' | 'folk';

export function snowSurfaceNormal(out: Vector3, height: Ground['groundHeight'], x: number, z: number) {
  const d = 0.07;
  return out.set(height(x - d, z) - height(x + d, z), d * 2, height(x, z - d) - height(x, z + d)).normalize();
}

function powderMaterial(props: ActivityProps) {
  const material = props.material(new MeshStandardMaterial({
    color: '#c9d8f1', roughness: 1, transparent: true, depthWrite: false,
  }));
  material.onBeforeCompile = shader => {
    shader.vertexShader = /* glsl */ `
      attribute float strength;
      varying vec2 powderUv;
      varying float powderAlpha;
    ` + shader.vertexShader.replace('#include <beginnormal_vertex>', /* glsl */ `
      #include <beginnormal_vertex>
      objectNormal = vec3(0.13, 0.95, 0.29);
    `).replace('#include <project_vertex>', /* glsl */ `
      vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
      mvPosition.xy += transformed.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
      gl_Position = projectionMatrix * mvPosition;
      powderUv = uv * 2.0 - 1.0;
      powderAlpha = strength;
    `);
    shader.fragmentShader = /* glsl */ `
      varying vec2 powderUv;
      varying float powderAlpha;
    ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `
      #include <color_fragment>
      vec2 p = powderUv;
      float r = dot(p, p);
      float billow = sin(p.x * 15.0 + p.y * 8.0) * sin(p.y * 13.0 - p.x * 6.0);
      float cloud = max(0.0, 1.0 - r * (1.0 + 0.21 * billow));
      diffuseColor.a *= powderAlpha * cloud * cloud * (0.83 + billow * 0.17);
    `).replace('#include <opaque_fragment>', /* glsl */ `
      float lit = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722));
      outgoingLight = min(vec3(0.95), mix(outgoingLight, lit * vec3(0.89, 0.97, 1.14), 0.64));
      #include <opaque_fragment>
    `);
  };
  return material;
}

function rimMaterial(context: ActivityContext, props: ActivityProps) {
  const snow = context.materials.surface('snowPacked', { color: '#eef3fb', vertexColors: true });
  const material = props.material(snow.clone());
  material.name = 'Snow impact rim';
  material.transparent = true;
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.customProgramCacheKey = () => snow.customProgramCacheKey() + '/impact-rim';
  material.onBeforeCompile = (shader, renderer) => {
    snow.onBeforeCompile.call(material, shader, renderer);
    shader.vertexShader = 'attribute float rimOpacity; varying float rimAlpha;\n' + shader.vertexShader.replace(
      '#include <color_vertex>', '#include <color_vertex>\n rimAlpha = rimOpacity;');
    shader.fragmentShader = 'varying float rimAlpha;\n' + shader.fragmentShader.replace(
      '#include <color_fragment>', '#include <color_fragment>\n diffuseColor.a *= rimAlpha;');
  };
  return material;
}

const newPatch = () => ({
  age: Infinity, life: 0, surface: 'wall' as Surface, anchor: undefined as Object3D | undefined,
  point: new Vector3(), local: new Vector3(), orientation: new Quaternion(), localRotation: new Quaternion(),
  x: 0, y: 0, z: 0, sheds: 0,
});
const newCrumb = () => ({
  age: Infinity, life: 0, size: 0, floor: 0, settled: false, airborne: true,
  point: new Vector3(), velocity: new Vector3(), rotation: new Quaternion(), spin: new Quaternion(),
});
const newPuff = () => ({
  age: Infinity, life: 0, size: 0, density: 0, spread: 0,
  point: new Vector3(), velocity: new Vector3(),
});

export class SnowballEffects {
  private readonly patches = Array.from({ length: PATCHES }, newPatch);
  private readonly crumbs = Array.from({ length: CRUMBS }, newCrumb);
  private readonly puffs = Array.from({ length: PUFFS }, newPuff);
  private readonly patchBatch;
  private readonly dentBatch;
  private readonly crumbBatch;
  private readonly puffBatch;
  private readonly strength = new InstancedBufferAttribute(new Float32Array(PUFFS), 1).setUsage(DynamicDrawUsage);
  private readonly point = new Vector3();
  private readonly spray = new Vector3();
  private readonly tangent = new Vector3();
  private readonly across = new Vector3();
  private readonly groundNormal = new Vector3();
  private readonly slide = new Vector3();
  private readonly twist = new Quaternion();
  private readonly rotation = new Quaternion();
  private readonly spinAxis = new Vector3();
  private readonly trailRandom: () => number;
  private patchCursor = 0;
  private crumbCursor = 0;
  private puffCursor = 0;
  private patchCount = 0;
  private crumbCount = 0;
  private puffCount = 0;

  constructor(context: ActivityContext, props: ActivityProps, private readonly random: () => number,
    private readonly ground: Partial<Ground>) {
    this.trailRandom = createRandom(random() * 0x100000000)('snow crumbs');
    const snow = context.materials.surface('snow');
    this.patchBatch = new SnowBatch(props, 'Stuck snow', PATCHES, props.geometry(contactShape(false)),
      context.materials.surface('snow', { color: '#d8e2ee', vertexColors: true }));
    this.dentBatch = new SnowBatch(props, 'Snow dents', PATCHES, props.geometry(contactShape(true)), rimMaterial(context, props));
    this.crumbBatch = new SnowBatch(props, 'Snow crumbs and trail', CRUMBS + PATCHES,
      props.geometry(snowClump(1, 10)), snow);
    const quad = props.geometry(new PlaneGeometry());
    quad.setAttribute('strength', this.strength);
    this.puffBatch = new SnowBatch(props, 'Snow powder', PUFFS, quad, powderMaterial(props));
    this.patchBatch.mesh.receiveShadow = this.dentBatch.mesh.receiveShadow = this.crumbBatch.mesh.receiveShadow = true;
  }

  hit(where: Vector3, normal: Vector3, velocity: Vector3, target: SnowballTarget | null, reduced: boolean) {
    const point = this.point.copy(where);
    const height = this.ground.groundHeight;
    const floor = height?.(point.x, point.z) ?? 0;
    const ground = !target && normal.y > 0.53 && Math.abs(point.y - floor) < 0.095;
    const kind = ground ? this.ground.groundKind?.(point.x, point.z) ?? 'snow' : undefined;
    if (ground && height) {
      snowSurfaceNormal(normal, height, point.x, point.z);
      point.y = Math.max(floor, point.y);
    }

    const anchor = target?.anchor;
    // A scoring volume can enclose empty space in front of a range board.
    // Only physical surfaces or animated bodies can hold a persistent mark.
    const slot = !target || anchor ? this.nextPatch() : undefined;
    this.slide.copy(velocity).addScaledVector(normal, -normal.dot(velocity));
    const graze = Math.min(1, this.slide.length() / 13);
    const angle = this.random() * 2 * Math.PI;
    const up = this.rotation.setFromUnitVectors(UP, normal);
    const localX = this.tangent.copy(EAST).applyQuaternion(up);
    const across = this.across.crossVectors(localX, normal);
    if (slot) {
      slot.anchor = anchor;
      slot.age = 0;
      slot.life = anchor ? 0.62 + this.random() * 0.13 : 24 + this.random() * 13;
      slot.sheds = reduced ? 0 : anchor ? 2 : ground ? 0 : 2;
      slot.surface = anchor ? 'folk' : kind === 'cobble' || kind === 'ice' ? 'hard'
        : kind === 'snow' ? 'snow' : 'wall';
      const travelAngle = Math.atan2(-across.dot(this.slide), localX.dot(this.slide));
      slot.orientation.copy(up).multiply(this.twist.setFromAxisAngle(UP, graze > 0.3 ? travelAngle + (angle - Math.PI) * 0.16 : angle));
      const footprint = 0.115 + this.random() * 0.028;
      slot.x = footprint * (1 + graze * 0.95) * (anchor ? 0.77 : 1);
      slot.y = slot.surface === 'snow' ? 0.015 : slot.surface === 'hard' ? 0.009 : 0.033 + this.random() * 0.016;
      slot.z = footprint * (anchor ? 0.65 : 0.84) * (1 - 0.25 * graze);
      slot.point.copy(point).addScaledVector(normal, ground ? 0.006 : anchor ? -0.015 : -0.008);
      if (anchor) {
        slot.local.copy(slot.point);
        anchor.worldToLocal(slot.local);
        anchor.getWorldQuaternion(this.rotation).invert();
        slot.localRotation.copy(this.rotation).multiply(slot.orientation);
      }
    }
    const puffs = reduced ? 2 : 5;
    for (let i = 0; i < puffs; i++) {
      const puff = this.puffs[this.puffCursor++ % PUFFS];
      this.puffCount = Math.min(PUFFS, this.puffCount + 1);
      const a = angle + i * 2.4 + this.random() * 0.5;
      puff.age = i * -0.009;
      puff.life = 0.53 + 0.33 * this.random();
      puff.size = 0.15 + this.random() * 0.09;
      puff.spread = 0.27 + this.random() * 0.20;
      puff.density = (reduced ? 0.20 : 0.37) + 0.11 * this.random();
      puff.point.copy(point).addScaledVector(normal, 0.025 + this.random() * 0.036);
      puff.velocity.copy(this.slide).multiplyScalar(reduced ? 0.026 : 0.075)
        .addScaledVector(normal, 0.38 + this.random() * 0.82)
        .addScaledVector(localX, Math.cos(a) * 0.62).addScaledVector(across, Math.sin(a) * 0.62);
    }
    if (reduced) return;
    const count = 13 + Math.floor(this.random() * 6);
    for (let i = 0; i < count; i++) {
      const a = angle + i * 2.4 + this.random() * 0.74;
      const r = this.random();
      // A few frozen specks remain around the main patch. The rest peel away
      // along the direction of travel with a smaller outward kick.
      const sticks = slot && !anchor && i < 4;
      this.spray.copy(this.slide).multiplyScalar(0.11 + 0.12 * r)
        .addScaledVector(normal, 0.34 + 1.45 * r)
        .addScaledVector(localX, Math.cos(a) * (0.54 + 1.37 * r))
        .addScaledVector(across, Math.sin(a) * (0.54 + 1.37 * r));
      const size = i < 8 ? 0.006 + this.random() * 0.010 : 0.014 + this.random() ** 2 * 0.025;
      const crumb = this.crumb(point, this.spray, floor, size, sticks ? slot.life : 1.4 + this.random() * 2.8);
      if (sticks) {
        crumb.airborne = false;
        const radius = 0.095 + this.random() * 0.065;
        crumb.point.addScaledVector(localX, Math.cos(a) * radius).addScaledVector(across, Math.sin(a) * radius)
          .addScaledVector(normal, Math.max(0.004, size * 0.41));
      } else {
        crumb.age = -0.009 - this.random() * 0.027;
        crumb.point.addScaledVector(normal, Math.max(0.013, size * 0.65));
      }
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

  private crumb(point: Vector3, velocity: Vector3, floor: number, size: number, life: number, random = this.random) {
    const crumb = this.crumbs[this.crumbCursor++ % CRUMBS];
    this.crumbCount = Math.min(CRUMBS, this.crumbCount + 1);
    crumb.age = 0;
    crumb.life = life;
    crumb.size = size;
    crumb.floor = floor;
    crumb.airborne = true;
    crumb.settled = false;
    crumb.point.copy(point);
    crumb.velocity.copy(velocity);
    this.spinAxis.set(random() - 0.5, random() - 0.5, random() - 0.5).normalize();
    crumb.rotation.setFromAxisAngle(this.spinAxis, random() * Math.PI * 2);
    crumb.spin.set(this.spinAxis.x, this.spinAxis.y, this.spinAxis.z, 7 + random() * 16);
    return crumb;
  }

  shed(from: Vector3, velocity: Vector3) {
    const random = this.trailRandom;
    this.spray.copy(velocity).multiplyScalar(0.12);
    this.point.copy(from).addScaledVector(velocity, -0.006);
    this.point.x += (random() - 0.5) * 0.09;
    this.point.y -= random() * 0.06;
    this.point.z += (random() - 0.5) * 0.09;
    this.crumb(this.point, this.spray, -Infinity, 0.005 + random() * 0.005, 0.15 + random() * 0.13, random);
  }

  update(dt: number) {
    const height = this.ground.groundHeight;
    const drag = Math.exp(-3.3 * dt);
    for (let i = 0; i < this.crumbCount; i++) {
      const crumb = this.crumbs[i];
      if (crumb.age >= crumb.life) continue;
      crumb.age += dt;
      if (crumb.age < 0 || !crumb.airborne) continue;
      const p = crumb.point, v = crumb.velocity;
      p.addScaledVector(v, dt);
      v.multiplyScalar(drag);
      v.y -= 9.5 * dt;
      this.spinAxis.set(crumb.spin.x, crumb.spin.y, crumb.spin.z);
      crumb.rotation.multiply(this.twist.setFromAxisAngle(this.spinAxis, dt * crumb.spin.w));
      if (v.y >= 0 || p.y > crumb.floor + 0.10 + crumb.size) continue;
      crumb.floor = height?.(p.x, p.z) ?? crumb.floor;
      if (p.y > crumb.floor + crumb.size * 0.45) continue;
      p.y = crumb.floor + crumb.size * 0.45;
      if (crumb.settled || v.y > -1.6 || crumb.size < 0.018) {
        crumb.airborne = false;
        crumb.settled = true;
      } else {
        v.multiplyScalar(0.40);
        v.y *= -0.51;
        crumb.settled = true;
      }
    }
    for (let i = 0; i < this.puffCount; i++) {
      const puff = this.puffs[i];
      if (puff.age >= puff.life) continue;
      puff.age += dt;
      if (puff.age < 0) continue;
      puff.point.addScaledVector(puff.velocity, dt);
      puff.velocity.multiplyScalar(drag);
      puff.velocity.x += 0.30 * dt;
      puff.velocity.y += 0.23 * dt;
    }
    for (let i = 0; i < this.patchCount; i++) {
      const patch = this.patches[i];
      if (patch.age >= patch.life) continue;
      patch.age += dt;
      const anchor = patch.anchor;
      if (anchor) {
        anchor.localToWorld(patch.point.copy(patch.local));
        patch.orientation.copy(anchor.getWorldQuaternion(this.rotation)).multiply(patch.localRotation);
      }
      if (!patch.sheds || patch.age < (anchor ? 0.64 - patch.sheds * 0.11 : 0.43 - patch.sheds * 0.12)) continue;
      patch.sheds--;
      this.groundNormal.copy(UP).applyQuaternion(patch.orientation);
      const point = this.point.copy(patch.point).addScaledVector(this.groundNormal, 0.025);
      const floor = height?.(point.x, point.z) ?? 0;
      const count = anchor ? 3 : 1;
      for (let j = 0; j < count; j++) {
        this.spray.copy(this.groundNormal).multiplyScalar(0.16 + this.random() * 0.26);
        this.spray.x += (this.random() - 0.5) * 0.32;
        this.spray.z += (this.random() - 0.5) * 0.32;
        this.spray.y -= 0.41 + this.random() * 0.35;
        this.crumb(point, this.spray, floor, 0.011 + this.random() * 0.018, 1.8);
      }
    }
  }

  draw(reduced: boolean) {
    const patchBatch = this.patchBatch, dentBatch = this.dentBatch;
    const crumbBatch = this.crumbBatch, puffBatch = this.puffBatch;
    patchBatch.clear(); dentBatch.clear(); crumbBatch.clear(); puffBatch.clear();
    for (let i = 0; i < this.patchCount; i++) {
      const patch = this.patches[i];
      if (patch.age >= patch.life) continue;
      const { surface, age, life, point, orientation, x, y, z } = patch;
      const snow = surface === 'snow';
      const shrink = smooth((life - age) / (surface === 'folk' ? 0.36 : FADE));
      const compression = reduced ? 0 : Math.max(0, 1 - age / 0.046);
      const scale = shrink * (1 - compression * 0.26);
      (snow ? dentBatch : patchBatch).add(point, orientation, x * scale,
        (y + (snow ? 0 : 0.033) * compression) * shrink, z * scale);
      if (compression > 0.52) {
        this.point.copy(point).addScaledVector(this.groundNormal.copy(UP).applyQuaternion(orientation), 0.024 * compression);
        crumbBatch.add(this.point, orientation, 0.083 * compression, 0.048 * compression, 0.073 * compression);
      }
    }
    if (!reduced) for (let i = 0; i < this.crumbCount; i++) {
      const c = this.crumbs[i];
      if (c.age < 0 || c.age >= c.life) continue;
      const fade = smooth((c.life - c.age) / Math.min(c.life * 0.5, 0.7));
      const r = c.size * fade;
      this.point.copy(c.point);
      if (c.settled && !c.airborne) this.point.y -= (1 - fade) * c.size;
      crumbBatch.add(this.point, c.rotation, r, r * 0.82, r * 1.13);
    }
    for (let i = 0; i < this.puffCount; i++) {
      const puff = this.puffs[i];
      if (puff.age < 0 || puff.age >= puff.life) continue;
      const spread = 1 - Math.exp(-puff.age * 8);
      const size = puff.size + puff.spread * spread;
      this.strength.setX(puffBatch.mesh.count,
        puff.density * smooth((puff.age + 0.014) / 0.058) * (1 - puff.age / puff.life) ** 2);
      puffBatch.add(puff.point, IDENTITY, size * 1.16, size * 0.83, SNOWBALL_RADIUS);
    }
    patchBatch.upload(); dentBatch.upload(); crumbBatch.upload(); puffBatch.upload();
    if (puffBatch.mesh.count) this.strength.needsUpdate = true;
  }

  clear() {
    this.patchCursor = this.crumbCursor = this.puffCursor = 0;
    this.patchCount = this.crumbCount = this.puffCount = 0;
    for (const patch of this.patches) {
      patch.anchor = undefined;
      patch.age = Infinity;
    }
    this.patchBatch.clear(); this.dentBatch.clear(); this.crumbBatch.clear(); this.puffBatch.clear();
  }

  dispose() {
    this.clear();
    this.patchBatch.dispose(); this.dentBatch.dispose(); this.crumbBatch.dispose(); this.puffBatch.dispose();
  }
}
