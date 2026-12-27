import { BufferGeometry, CustomBlending, DstColorFactor, Float32BufferAttribute, Mesh, OneFactor, ShaderMaterial } from 'three';
import type { Vec3 } from '../../contracts';

/** Light that a fire or a window throws on the ground: at the middle the ground gets brighter by `color`. */
export interface Pool {
  x: number;
  z: number;
  radius: number;
  color: Vec3;
}

/**
 * Firelight on uneven ground above the streets, where the renderer lays no pools of light. One sheet that follows `height` and
 * multiplies what lies below it, so that snow, stones and shadows keep their drawing. `glow.value` is its strength, from 0 to 1.
 * `share` lets it fade towards an edge and leaves out where it is 0. With the `grid` of the ground it lies on that everywhere.
 */
export function firelight(glow: { value: number }, clock: { time: { value: number } }, pools: readonly Pool[], height: (x: number, z: number) => number, share: (x: number, z: number) => number, grid: { x: number; z: number; cell: number }): Mesh {
  const { cell } = grid;
  const place: number[] = [], shine: number[] = [], index: number[] = [], ids = new Map<string, number>();
  const vertex = (i: number, j: number) => {
    const key = `${i},${j}`, known = ids.get(key);
    if (known !== undefined) return known;
    const x = grid.x + i * cell, z = grid.z + j * cell, sum = [0, 0, 0], part = share(x, z);
    for (const pool of pools) {
      const near = Math.max(0, 1 - ((x - pool.x) ** 2 + (z - pool.z) ** 2) / pool.radius ** 2);
      for (let c = 0; c < 3; c++) sum[c] += near * near * pool.color[c] * part;
    }
    const id = ids.size;
    ids.set(key, id);
    place.push(x, height(x, z) + 0.012, z);
    shine.push(...sum);
    return id;
  };
  const x0 = Math.min(...pools.map((p) => p.x - p.radius)), x1 = Math.max(...pools.map((p) => p.x + p.radius));
  const z0 = Math.min(...pools.map((p) => p.z - p.radius)), z1 = Math.max(...pools.map((p) => p.z + p.radius));
  for (let i = Math.floor((x0 - grid.x) / cell); grid.x + i * cell < x1; i++) for (let j = Math.floor((z0 - grid.z) / cell); grid.z + j * cell < z1; j++) {
    const x = grid.x + (i + 0.5) * cell, z = grid.z + (j + 0.5) * cell;
    if (share(x, z) <= 0 ||!pools.some((p) => Math.hypot(x - p.x, z - p.z) < p.radius + cell)) continue;
    const a = vertex(i, j), b = vertex(i, j + 1), c = vertex(i + 1, j + 1), d = vertex(i + 1, j);
    // Split like the ground below it, whose rows run towards -Z.
    index.push(a, b, d, b, c, d);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
  geometry.setAttribute('shine', new Float32BufferAttribute(shine, 3));
  geometry.setIndex(index);
  const material = new ShaderMaterial({
    name: 'world/firelight', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    blending: CustomBlending, blendSrc: DstColorFactor, blendDst: OneFactor,
    uniforms: { glow, time: clock.time },
    vertexShader: /* glsl */ `
      attribute vec3 shine;
      uniform float glow, time;
      varying vec3 light;
      void main() {
        light = shine * glow * (1.0 + 0.035 * sin(time * 7.3) + 0.03 * sin(time * 4.1 + 1.7));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 light;
      void main() { gl_FragColor = vec4(light, 1.0); }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'firelight';
  return mesh;
}
