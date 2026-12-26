import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, Points, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { Vec3 } from '../../contracts';
import type { Dice } from '../kit/math';
import type { RoomClock } from './light';

/** What drifts through the air by itself: steam over hot things, and snow behind a window. Only the time is set per frame. */

export interface Vent {
  position: Vec3;
  /** How high the steam climbs before it is gone, and how wide it spreads. */
  rise: number;
  width: number;
  strength?: number;
}

const PUFFS = 11;

/** Wisps over every vent, in one draw call. */
export function steam({ time }: RoomClock, vents: readonly Vent[], dice: Dice): Mesh {
  const n = vents.length * PUFFS, places = new Float32Array(n * 3), puffs = new Float32Array(n * 4), strengths = new Float32Array(n);
  vents.forEach(({ position, rise, width, strength = 1 }, v) => {
    for (let i = 0; i < PUFFS; i++) {
      const k = v * PUFFS + i;
      places.set(position, k * 3);
      puffs.set([(i + dice.next() * 0.6) / PUFFS, dice.next(), rise, width], k * 4);
      strengths[k] = strength;
    }
  });
  const plane = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry();
  geometry.setIndex(plane.index);
  geometry.setAttribute('position', plane.getAttribute('position'));
  geometry.setAttribute('uv', plane.getAttribute('uv'));
  geometry.setAttribute('place', new InstancedBufferAttribute(places, 3));
  geometry.setAttribute('puff', new InstancedBufferAttribute(puffs, 4));
  geometry.setAttribute('strength', new InstancedBufferAttribute(strengths, 1));
  geometry.instanceCount = n;
  const mesh = new Mesh(geometry, new ShaderMaterial({
    name: 'room/steam', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time },
    vertexShader: /* glsl */ `
      uniform float time;
      attribute vec3 place;
      attribute vec4 puff;
      attribute float strength;
      varying vec2 at;
      varying float dense, seed;
      void main() {
        seed = puff.y;
        float life = fract(puff.x + time * (0.2 + 0.05 * seed));
        // It leaves in a thin thread, then the air of the room takes hold of it and winds it.
        vec3 p = place;
        p.y += puff.z * life;
        float loose = life * life * puff.w;
        p.x += loose * (0.9 * sin(time * 0.7 + life * 5.0 + place.x * 9.0) + 0.5 * (seed - 0.5));
        p.z += loose * 0.7 * cos(time * 0.55 + life * 4.0 + place.z * 7.0);
        dense = smoothstep(0.0, 0.12, life) * pow(1.0 - life, 1.6) * strength;
        at = position.xy * 2.0;
        float turn = seed * 6.283 + time * 0.25 * (seed - 0.5), size = puff.w * (0.34 + 1.05 * life);
        vec2 corner = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
        vec4 view = modelViewMatrix * vec4(p, 1.0);
        view.xy += corner * size * vec2(1.0, 1.25);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 at;
      varying float dense, seed;
      void main() {
        float d = length(at);
        if (d >= 1.0) discard;
        float curl = 0.62 + 0.38 * sin(at.x * 4.2 + 3.0 * sin(at.y * 2.6 + seed * 20.0) + seed * 11.0);
        float soft = (1.0 - d) * (1.0 - d);
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.6) * soft * curl * dense * 0.3, 1.0);
      }`,
  }));
  geometry.boundingSphere = new Sphere(new Vector3(), Infinity);
  plane.dispose();
  mesh.name = 'steam';
  mesh.frustumCulled = false;
  mesh.renderOrder = 41;
  return mesh;
}

/** Snow that falls in a box from `min` to `max`, large flakes slowly and small ones slower still. */
export function snowfall({ time }: RoomClock, min: Vec3, max: Vec3, count: number, dice: Dice): Points {
  const seeds = new Float32Array(count * 3);
  for (let i = 0; i < seeds.length; i++) seeds[i] = dice.next();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  const points = new Points(geometry, new ShaderMaterial({
    name: 'room/snowfall', transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { time, low: { value: new Vector3(...min) }, size: { value: new Vector3(max[0] - min[0], max[1] - min[1], max[2] - min[2]) } },
    vertexShader: /* glsl */ `
      uniform float time;
      uniform vec3 low, size;
      varying float bright;
      void main() {
        float heavy = fract(position.x * 53.0);
        float fall = fract(position.y - time * (0.05 + 0.045 * heavy));
        vec3 at = low + vec3(position.x, fall, position.z) * size;
        at.x += 0.28 * sin(time * 0.5 + position.z * 30.0) + 0.1 * sin(time * 1.3 + position.x * 70.0);
        bright = (0.35 + 0.65 * heavy) * smoothstep(0.0, 0.06, fall) * (1.0 - smoothstep(0.94, 1.0, fall));
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp((14.0 + 16.0 * heavy) * projectionMatrix[1][1] / max(0.4, -view.z), 1.4, 16.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float bright;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.62, 0.72, 0.95) * bright * smoothstep(0.5, 0.05, d) * 0.7, 1.0);
      }`,
  }));
  points.name = 'snow outside';
  points.frustumCulled = false;
  points.renderOrder = 3;
  return points;
}
