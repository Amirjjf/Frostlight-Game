import {
  BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, InstancedMesh, Matrix4, SphereGeometry, Vector3,
  type Material, type Quaternion,
} from 'three';
import type { ActivityProps } from './props';

export class SnowBatch {
  readonly mesh: InstancedMesh;
  private readonly matrix = new Matrix4();
  private readonly scale = new Vector3();

  constructor(props: ActivityProps, name: string, capacity: number, geometry: BufferGeometry, material: Material) {
    this.mesh = new InstancedMesh(geometry, material, capacity);
    this.mesh.name = name;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    props.root.add(this.mesh);
  }

  add(at: Vector3, rotation: Quaternion, x: number, y: number, z: number) {
    this.matrix.compose(at, rotation, this.scale.set(x, y, z));
    this.mesh.setMatrixAt(this.mesh.count++, this.matrix);
  }

  clear() { this.mesh.count = 0; this.mesh.visible = false; }
  upload() {
    if (!this.mesh.count) return;
    this.mesh.visible = true;
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.dispose(); }
}

/** Rounded, compressed handful of snow with dents and small knuckles in its silhouette. */
export function snowClump(radius: number, segments: number) {
  const shape = new SphereGeometry(radius, segments, Math.ceil(segments * 0.6));
  const positions = shape.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) / radius, y = positions.getY(i) / radius, z = positions.getZ(i) / radius;
    const r = 1 + 0.065 * Math.sin(4 * x + 6 * y - 2 * z) + 0.047 * Math.sin(7 * z - 2 * y + x)
      + 0.03 * Math.cos(13 * x + 5 * z + 4 * y) + 0.015 * Math.sin(18 * y - 13 * z);
    positions.setXYZ(i, radius * x * r, radius * y * (r * 0.94), radius * z * r);
  }
  // Seam vertices must share a normal for the clump to tumble without a visible seam.
  const row = segments + 1;
  shape.computeVertexNormals();
  const normals = shape.getAttribute('normal');
  const normal = new Vector3();
  for (let i = 0; i < positions.count; i += row) {
    const end = i + segments;
    if (i === 0 || end === positions.count - 1) {
      normal.set(0, 0, 0);
      for (let pole = i; pole <= end; pole++) {
        normal.x += normals.getX(pole);
        normal.y += normals.getY(pole);
        normal.z += normals.getZ(pole);
      }
      normal.normalize();
      for (let pole = i; pole <= end; pole++) normals.setXYZ(pole, normal.x, normal.y, normal.z);
    } else {
      normal.set(normals.getX(i) + normals.getX(end), normals.getY(i) + normals.getY(end),
        normals.getZ(i) + normals.getZ(end)).normalize();
      normals.setXYZ(i, normal.x, normal.y, normal.z);
      normals.setXYZ(end, normal.x, normal.y, normal.z);
    }
  }
  return shape;
}

/** A broken splash profile, or the feathered raised lip of a print in snow. Up is local Y. */
export function contactShape(dent: boolean) {
  const sides = 36;
  const rings = dent ? [0.002, 0.37, 0.59, 0.76, 0.88, 1.04, 1.17] : [0.002, 0.18, 0.34, 0.51, 0.67, 0.80, 0.93, 1];
  const positions: number[] = [];
  const colours: number[] = [];
  const opacity: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let ring = 0; ring < rings.length; ring++) {
    const r = rings[ring];
    for (let i = 0; i < sides; i++) {
      const a = i * 2 * Math.PI / sides;
      const shape = 0.98 + (0.12 * Math.sin(3 * a) + 0.073 * Math.cos(5 * a + 1)
        + 0.045 * Math.sin(11 * a) + 0.022 * Math.cos(15 * a)) * r;
      const x = Math.cos(a) * r * shape;
      const z = Math.sin(a) * r * shape + x * 0.16;
      const lump = Math.cos(8 * x + 2.4 * z) * Math.sin(9 * z + 3.8 * x);
      const h = dent
        ? [0.10, 0.19, 0.42, 0.92 + lump * 0.14, 0.66, 0.17, 0][ring]
        : Math.max(0, 1 - r ** 2) ** 1.4 * (0.84 + 0.22 * lump + 0.15 * Math.sin(11 * x - 5 * z)) - 0.044 * r;
      const shade = dent ? [0.82, 0.82, 0.89, 0.98, 1, 0.97, 0.95][ring] : 0.98 - r * 0.09 + lump * 0.038;
      positions.push(x, h, z);
      colours.push(shade, shade, shade);
      opacity.push(dent ? [0.63, 0.67, 0.84, 0.96, 0.82, 0.30, 0][ring] : 1);
      uvs.push(x * 0.16, z * 0.16);
      if (ring > 0) {
        const a = (ring - 1) * sides + i;
        const b = (ring - 1) * sides + (i + 1) % sides;
        indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  }
  for (let i = 1; i < sides - 1; i++) indices.push(0, i + 1, i);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colours, 3));
  geometry.setAttribute('rimOpacity', new Float32BufferAttribute(opacity, 1));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
