import { InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Sphere, Vector3 } from 'three';
import type { DistrictId, LightDirector } from '../../contracts';
import type { SmokeDesc } from '../site';

/**
 * Chimney smoke: slow soft puffs that all live in one draw call. Their colour and amount follow the light
 * of the district, so a dormant street only breathes a thin blue thread.
 */

const PUFFS = 15;

export interface Smoke {
  mesh: Mesh;
  update(time: number): void;
}

export function createSmoke(chimneys: readonly SmokeDesc[], random: () => number, lights: Pick<LightDirector, 'getRestoration'>): Smoke {
  const districts: DistrictId[] = [...new Set(chimneys.map((c) => c.district))];
  const count = chimneys.length * PUFFS;
  const origin = new Float32Array(count * 3), life = new Float32Array(count * 4);
  const bounds = new Sphere().makeEmpty();
  chimneys.forEach(({ position, district }, c) => {
    const speed = 0.05 + random() * 0.018, strength = 0.65 + random() * 0.5, start = random();
    bounds.expandByPoint(new Vector3(...position));
    for (let i = 0; i < PUFFS; i++) {
      const k = c * PUFFS + i;
      origin.set(position, k * 3);
      // Phase, speed, looks, and district plus strength packed as whole and fraction.
      life.set([(i + random() * 0.5) / PUFFS + start, speed, random(), districts.indexOf(district) + Math.min(0.99, strength * 0.8)], k * 4);
    }
  });
  bounds.radius += 9;

  const plane = new PlaneGeometry(1, 1);
  const geometry = new InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('origin', new InstancedBufferAttribute(origin, 3));
  geometry.setAttribute('life', new InstancedBufferAttribute(life, 4));
  geometry.instanceCount = count;
  geometry.boundingSphere = bounds;

  const uniforms = { time: { value: 0 }, light: { value: new Float32Array(Math.max(1, districts.length)) } };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 origin;
      attribute vec4 life;
      uniform float time;
      uniform float light[${Math.max(1, districts.length)}];
      varying vec2 at;
      varying vec4 look;
      varying float seed;
      void main() {
        float t = fract(time * life.y + life.x);
        float glow = light[int(floor(life.w))];
        float strength = fract(life.w) * (0.3 + 0.7 * glow);
        // Rises fast out of the pot, then slows and leans with the wind.
        vec3 p = origin;
        p.y += t * (5.2 - 1.6 * t);
        float sway = sin(time * 0.35 + origin.x * 1.7 + t * 5.0);
        p.x += t * t * 2.5 + sway * 0.24 * t;
        p.z += t * t * 0.9 + cos(time * 0.29 + origin.z + t * 4.0) * 0.26 * t;
        float size = 0.62 + 2.1 * t;
        vec4 eye = viewMatrix * vec4(p, 1.0);
        float turn = life.z * 6.283 + t * (life.z - 0.5) * 2.4;
        mat2 spin = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
        eye.xy += spin * position.xy * size;
        float far = 1.0 - smoothstep(45.0, 105.0, -eye.z);
        float fade = smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t);
        // Moonlit above; the first metre still carries the warmth of the hearth and the street.
        vec3 cold = vec3(0.235, 0.29, 0.43), warm = vec3(0.72, 0.47, 0.32);
        look = vec4(mix(cold, warm, glow * (0.62 * exp(-t * 3.5) + 0.1)), strength * fade * far * smoothstep(1.5, 6.0, -eye.z) * 0.5);
        at = position.xy * 2.0;
        seed = life.z * 31.0;
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 at;
      varying vec4 look;
      varying float seed;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
      }
      void main() {
        float d = length(at);
        float n = noise(at * 1.7 + seed) * 0.65 + noise(at * 3.9 - seed) * 0.35;
        float body = smoothstep(1.0, 0.0, d + (n - 0.5) * 0.7 * smoothstep(0.0, 0.5, d));
        float a = body * look.a;
        if (a < 0.003) discard;
        gl_FragColor = vec4(look.rgb * (0.8 + 0.4 * n), a);
      }
    `,
  });
  const mesh = new Mesh(geometry, material);
  mesh.name = 'smoke';
  mesh.renderOrder = 50;
  mesh.castShadow = mesh.receiveShadow = false;
  return {
    mesh,
    update(time) {
      uniforms.time.value = time;
      for (let i = 0; i < districts.length; i++) uniforms.light.value[i] = lights.getRestoration(districts[i]);
    },
  };
}
