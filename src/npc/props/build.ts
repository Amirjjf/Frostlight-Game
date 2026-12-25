/** Little models made of painted shapes, merged so that each is one draw. */
import {
  BufferAttribute, type BufferGeometry, CatmullRomCurve3, Color, Euler, Matrix4, Quaternion, TubeGeometry, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Triple = readonly [number, number, number];

export interface Placing {
  at?: Triple;
  turn?: Triple;
  scale?: Triple;
}

export function createShape() {
  const parts: BufferGeometry[] = [];
  const matrix = new Matrix4();
  const colour = new Color();
  const shape = {
    /** Takes the geometry over. */
    add(geometry: BufferGeometry, tint: string, { at = [0, 0, 0], turn = [0, 0, 0], scale = [1, 1, 1] }: Placing = {}) {
      const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
      geometry.dispose();
      part.deleteAttribute('uv');
      part.applyMatrix4(matrix.compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(...scale)));
      colour.set(tint);
      const colours = new Float32Array(part.getAttribute('position').count * 3);
      for (let i = 0; i < colours.length; i += 3) colour.toArray(colours, i);
      part.setAttribute('color', new BufferAttribute(colours, 3));
      parts.push(part);
      return shape;
    },
    /** A rod, rope or handle through the points. */
    tube(points: readonly Triple[], radius: number, tint: string, segments = 10, closed = false) {
      const curve = new CatmullRomCurve3(points.map((p) => new Vector3(...p)), closed);
      return shape.add(new TubeGeometry(curve, segments, radius, 6, closed), tint);
    },
    build(): BufferGeometry {
      const merged = mergeGeometries(parts);
      for (const part of parts.splice(0)) part.dispose();
      return merged;
    },
  };
  return shape;
}

export type Shape = ReturnType<typeof createShape>;
