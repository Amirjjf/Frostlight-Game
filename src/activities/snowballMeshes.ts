import {
  BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4,
  PlaneGeometry, SphereGeometry, Vector3, type Material, type Quaternion,
} from 'three';
import { Finish } from '../character/sculpt';
import { RELIEF_SPAN } from './snowballRelief';
import type { ActivityProps } from './props';

export class SnowBatch {
  readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();
  private readonly extras: InstancedBufferAttribute[] = [];

  constructor(props: ActivityProps, name: string, readonly capacity: number, geometry: BufferGeometry, material: Material) {
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    props.root.add(this.mesh);
  }

  /** Another vec4 for every instance, sent along with the matrices. */
  extra(name: string) {
    const attribute = new InstancedBufferAttribute(new Float32Array(this.capacity * 4), 4).setUsage(DynamicDrawUsage);
    this.mesh.geometry.setAttribute(name, attribute);
    this.extras.push(attribute);
    return attribute;
  }

  add(at: Vector3, rotation: Quaternion, x: number, y: number, z: number) {
    if (this.mesh.count === this.capacity) return;
    this.set(this.mesh.count++, at, rotation, x, y, z);
  }

  set(index: number, at: Vector3, rotation: Quaternion, x: number, y: number, z: number) {
    this.matrix.compose(at, rotation, this.scale.set(x, y, z));
    this.mesh.setMatrixAt(index, this.matrix);
  }

  clear() { this.mesh.count = 0; this.mesh.visible = false; }
  upload() {
    if (!this.mesh.count) return;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const attribute of this.extras) attribute.needsUpdate = true;
  }
  dispose() { this.mesh.dispose(); }
}

/** Marks a shape as snow for the snowfolk's material. */
function asSnow<T extends BufferGeometry>(shape: T): T {
  const count = shape.getAttribute('position').count;
  shape.setAttribute('finish', new Float32BufferAttribute(new Float32Array(count).fill(Finish.Snow), 1));
  shape.setAttribute('color', new Float32BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  return shape;
}

/** A round handful of snow, pressed in a mitten: slight dents and a fine crust. */
export function packedBall(radius: number) {
  const across = 44, down = 28;
  const shape = asSnow(new SphereGeometry(radius, across, down));
  const positions = shape.getAttribute('position');
  const normals = shape.getAttribute('normal');
  const uvs = shape.getAttribute('uv');
  const p = new Vector3(), n = new Vector3();
  const depth = (x: number, y: number, z: number) => 0.018 * Math.sin(3.1 * x + 2.2 * y - 1.7 * z + 0.6)
    + 0.013 * Math.sin(4.7 * z - 3.3 * y + 1.9 * x) + 0.007 * Math.sin(9.1 * x + 7.3 * y - 8.2 * z)
    + 0.004 * Math.sin(17 * y - 15 * x + 13 * z);
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i).divideScalar(radius);
    const r = depth(p.x, p.y, p.z);
    // The gradient is taken in space, so the seam and the poles stay smooth.
    const e = 0.01;
    n.set(depth(p.x + e, p.y, p.z) - r, depth(p.x, p.y + e, p.z) - r, depth(p.x, p.y, p.z + e) - r).divideScalar(-e);
    n.addScaledVector(p, -n.dot(p)).add(p).normalize();
    normals.setXYZ(i, n.x, n.y, n.z);
    p.multiplyScalar(radius * (1 + r));
    positions.setXYZ(i, p.x, p.y, p.z);
    // Whole repeats of the crust round the ball, clear of the dark hem that snowfolk have at the ground.
    uvs.setXY(i, uvs.getX(i) * 3 / 2.8, 0.4 + uvs.getY(i) * 1.5 / 2.8);
  }
  return shape;
}

/** One loose grain. Its crust is taken clear of the dark hem that snowfolk have at the ground. */
export function crumb() {
  const shape = asSnow(new IcosahedronGeometry(1, 1));
  const uvs = shape.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, uvs.getX(i) * 0.1, 0.5 + uvs.getY(i) * 0.1);
  return shape;
}

/** A flat sheet with local Y up. The relief raises it in the shader. */
export function reliefSheet(segments: number) {
  const shape = asSnow(new PlaneGeometry(2, 2, segments, segments).rotateX(-Math.PI / 2));
  const positions = shape.getAttribute('position');
  const uvs = shape.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) {
    uvs.setXY(i, positions.getX(i) * RELIEF_SPAN + 1, positions.getZ(i) * RELIEF_SPAN + 1);
  }
  return shape;
}
