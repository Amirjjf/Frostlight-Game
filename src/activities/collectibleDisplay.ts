import {
  AdditiveBlending, DynamicDrawUsage, Frustum, InstancedBufferAttribute, InstancedMesh,
  LOD, Matrix4, Object3D, PlaneGeometry, ShaderMaterial, Sphere, Vector3,
  type BufferGeometry, type Camera, type Material,
} from 'three';
import { makeCollectibleModels, WRAPPING } from './collectibleModels';
import type { CollectiblePlace } from './collectiblePlaces';

const REACH = 30;
const SPARKLES = 7;
export const PICKUP_SECONDS = 0.56;
type Batch = InstancedMesh<BufferGeometry, Material>;

export interface DisplayItem {
  readonly place: CollectiblePlace;
  readonly district: Object3D;
  readonly turn: number;
  readonly wrapping: number;
  claimed: boolean;
  /** Seconds since pickup, or negative when there is no pickup animation. */
  hop: number;
}

/** Sight sets district visibility while Three traverses the world, so batch after Sight and before AfterSight. */
export class CollectibleDisplay extends LOD {
  private readonly paper: Batch;
  private readonly ribbon: Batch;
  private readonly candy: Batch;
  private readonly gleams: Batch;
  private readonly light: InstancedBufferAttribute;
  private readonly pose = new Object3D();
  private readonly eye = new Vector3();
  private readonly frustum = new Frustum();
  private readonly viewProjection = new Matrix4();
  private readonly bounds = new Sphere(new Vector3(), 1.4);
  time = 0;
  still = false;

  constructor(private readonly items: readonly DisplayItem[], city: Object3D) {
    super();
    this.name = 'collectibles';
    const { paper, ribbon, candy, paperMaterial, ribbonMaterial, candyMaterial } = makeCollectibleModels();
    const presents = items.filter(({ place }) => place.pickup.kind === 'present').length;
    this.paper = this.batch('present wrapping', paper, paperMaterial, presents);
    this.ribbon = this.batch('present ribbon', ribbon, ribbonMaterial, presents);
    this.candy = this.batch('peppermint canes', candy, candyMaterial, items.length - presents);
    for (let i = 0; i < presents; i++) this.paper.setColorAt(i, WRAPPING[0]);
    this.paper.instanceColor?.setUsage(DynamicDrawUsage);
    const lights = new PlaneGeometry(2, 2);
    this.light = new InstancedBufferAttribute(new Float32Array(items.length * (SPARKLES + 1) * 2), 2);
    this.light.setUsage(DynamicDrawUsage);
    lights.setAttribute('gleam', this.light);
    this.gleams = this.batch('collectible gleams', lights, gleamMaterial(), this.light.count);

    city.add(this);
    const end = city.children.findIndex((child) => child.name === 'after-sight');
    if (end >= 0) {
      city.children.pop();
      city.children.splice(end, 0, this);
    }
  }

  private batch(name: string, geometry: BufferGeometry, material: Material, amount: number): Batch {
    const mesh = new InstancedMesh(geometry, material, amount);
    mesh.name = name;
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.frustumCulled = false; // Each item is tested before it takes up a slot in a batch.
    mesh.count = 0;
    this.add(mesh);
    return mesh;
  }

  override update(camera: Camera): void {
    const paper = this.paper, ribbon = this.ribbon, candy = this.candy, gleams = this.gleams;
    paper.count = ribbon.count = candy.count = gleams.count = 0;
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    this.frustum.setFromProjectionMatrix(this.viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const pose = this.pose;
    for (let i = 0; i < this.items.length; i++) {
      const { place, district, turn, wrapping, claimed, hop } = this.items[i];
      if (!district.visible || (claimed && (this.still || hop < 0))) continue;
      const [x, y, z] = place.base;
      this.bounds.center.set(x, y + 0.62, z);
      if (this.eye.distanceToSquared(this.bounds.center) > REACH * REACH || !this.frustum.intersectsSphere(this.bounds)) continue;
      const present = place.pickup.kind === 'present', middle = present ? 0.3 : 0.57;
      const progress = claimed ? hop / PICKUP_SECONDS : 0;
      const lift = this.still ? 0 : Math.sin(this.time * 2 + turn) * 0.06;
      const rise = y + lift + (claimed ? 0.94 * (1 - (1 - progress) ** 3) : 0);
      const size = claimed ? 1 - progress ** 2 : 1;
      pose.position.set(x, rise, z);
      pose.rotation.set(0, turn + (this.still ? 0 : this.time * 0.56 + progress * 2.4), present ? 0 : -0.12);
      pose.scale.setScalar(size);
      pose.updateMatrix();
      if (present) {
        paper.setColorAt(paper.count, WRAPPING[wrapping]);
        paper.setMatrixAt(paper.count++, pose.matrix);
        ribbon.setMatrixAt(ribbon.count++, pose.matrix);
      } else {
        candy.setMatrixAt(candy.count++, pose.matrix);
      }

      this.gleam(x, rise + middle * size, z, (present ? 0.79 : 0.86) * size, 0.25 * size, false);
      if (!claimed) continue;
      for (let j = 0; j < SPARKLES; j++) {
        const angle = j * 2.39996 + turn, spread = 0.1 + progress * (0.32 + j * 0.055);
        this.gleam(x + Math.cos(angle) * spread, y + middle + progress * (0.45 + j * 0.11),
          z + Math.sin(angle) * spread, 0.085 * size, size * 0.84, true);
      }
    }
    if (paper.count) {
      paper.instanceMatrix.needsUpdate = ribbon.instanceMatrix.needsUpdate = true;
      paper.instanceColor!.needsUpdate = true;
    }
    if (candy.count) candy.instanceMatrix.needsUpdate = true;
    if (gleams.count) {
      gleams.instanceMatrix.needsUpdate = true;
      this.light.needsUpdate = true;
    }
  }

  private gleam(x: number, y: number, z: number, size: number, intensity: number, spark: boolean) {
    const index = this.gleams.count++;
    const pose = this.pose;
    pose.position.set(x, y, z);
    pose.rotation.set(0, 0, 0);
    pose.scale.setScalar(size);
    pose.updateMatrix();
    this.gleams.setMatrixAt(index, pose.matrix);
    this.light.setXY(index, intensity, spark ? 1 : 0);
  }

  dispose(): void {
    this.removeFromParent();
    for (const mesh of [this.paper, this.ribbon, this.candy, this.gleams]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
  }
}

function gleamMaterial() {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false,
    vertexShader: /* glsl */ `
      attribute vec2 gleam;
      varying vec2 strength;
      varying vec2 mask;
      void main() {
        vec4 eye = modelViewMatrix * instanceMatrix[3];
        // The soft bloom belongs behind the silhouette. Only individual pickup sparks sit out in front.
        eye.z += mix(-0.49, 0.06, gleam.y);
        eye.xy += position.xy * instanceMatrix[0].x;
        gl_Position = projectionMatrix * eye;
        mask = position.xy;
        strength = gleam;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 mask;
      varying vec2 strength;
      void main() {
        float radius = length(mask);
        float halo = pow(max(1.0 - radius, 0.0), 2.5);
        vec2 p = abs(mask);
        float star = max(1.0 - radius - 4.0 * min(p.x, p.y), 0.0);
        float alpha = strength.x * mix(halo, max(halo * 0.38, star), strength.y);
        gl_FragColor = vec4(1.0, 0.63, 0.27, alpha);
      }
    `,
  });
}
