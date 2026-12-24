/** The little snowman the children are building: lumpy, lopsided, and not quite finished. */
import {
  BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, ConeGeometry, Group, IcosahedronGeometry, Mesh,
  TubeGeometry, Vector3, type Material,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialLibrary } from '../contracts';

/** A snowball patted by small mittens: round, but not quite. */
function lump(radius: number, detail: number, seed: number): BufferGeometry {
  const base = new IcosahedronGeometry(radius, detail);
  // Without texture coordinates the material maps itself in the world, and the faces can share their normals.
  base.deleteAttribute('uv');
  base.deleteAttribute('normal');
  const geometry = mergeVertices(base);
  base.dispose();
  const position = geometry.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    const x = point.x / radius;
    const y = point.y / radius;
    const z = point.z / radius;
    const bump = 0.045 * Math.sin(x * 5 + seed) * Math.sin(y * 6 - seed) + 0.035 * Math.sin(z * 7 + x * 3 + seed * 2);
    point.multiplyScalar(1 + bump);
    // Settled under its own weight.
    point.y *= y < 0 ? 0.82 : 0.95;
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function twig(points: Array<[number, number, number]>, radius: number): BufferGeometry {
  return new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 8, radius, 5);
}

export function createSnowpal(materials: MaterialLibrary): { root: Group; dispose(): void } {
  // Parts of one material are drawn together.
  // The same two kinds of material the world is built from, with colour in the vertices: one draw each,
  // and no further shader to compile while the game loads.
  const white = { color: '#ffffff', vertexColors: true };
  const snow = materials.surface('snow', white);
  const paint = materials.surface('paint', white);
  const parts = new Map<Material, BufferGeometry[]>([[snow, []], [paint, []]]);
  const add = (geometry: BufferGeometry, material: Material, tint: string, x = 0, y = 0, z = 0) => {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    geometry.dispose();
    part.deleteAttribute('uv');
    part.translate(x, y, z);
    const colour = new Color(tint);
    const colours = new Float32Array(part.getAttribute('position').count * 3);
    for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i);
    part.setAttribute('color', new BufferAttribute(colours, 3));
    parts.get(material)!.push(part);
  };
  const coal = '#1d1f2b';
  const wood = '#4a2f22';

  add(lump(0.31, 4, 1.3), snow, '#f4f8ff', 0, 0.23, 0);
  add(lump(0.21, 3, 4.1), snow, '#f4f8ff', 0.015, 0.6, 0.01);
  add(lump(0.155, 3, 7.7), snow, '#f4f8ff', -0.01, 0.86, 0.02);
  // It faces +Z. One eye sits a little higher than the other.
  add(new IcosahedronGeometry(0.022, 1), paint, coal, -0.055, 0.9, 0.165);
  add(new IcosahedronGeometry(0.02, 1), paint, coal, 0.045, 0.885, 0.168);
  for (const y of [0.66, 0.55]) add(new IcosahedronGeometry(0.022, 1), paint, coal, 0.015, y, 0.215);
  const nose = new ConeGeometry(0.026, 0.13, 10, 3);
  nose.rotateZ(0.14).rotateX(Math.PI / 2 + 0.1);
  add(nose, paint, '#e8772e', -0.008, 0.85, 0.22);
  add(twig([[0.17, 0.62, 0], [0.34, 0.68, 0.03], [0.46, 0.8, 0.02]], 0.014), paint, wood);
  add(twig([[0.36, 0.69, 0.03], [0.45, 0.68, 0.07]], 0.009), paint, wood);
  add(twig([[-0.17, 0.6, 0], [-0.31, 0.57, 0.05], [-0.44, 0.62, 0.08]], 0.014), paint, wood);

  const root = new Group();
  root.name = 'snowpal';
  const geometries: BufferGeometry[] = [];
  for (const [material, list] of parts) {
    const geometry = mergeGeometries(list);
    for (const part of list) part.dispose();
    geometries.push(geometry);
    const mesh = new Mesh(geometry, material);
    // Only the body is big enough to throw a shadow worth drawing.
    mesh.castShadow = material === snow;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  return {
    root,
    dispose() {
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
    },
  };
}
