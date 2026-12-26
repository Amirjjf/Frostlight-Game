import { AdditiveBlending, BufferAttribute, BufferGeometry, Points, ShaderMaterial, Sphere, Uniform, Vector3 } from 'three';
import { createRandom } from '../core/random';

const TRAIL = 2800;
const BOUGHS = 3100;
const SQUARE = 4300;
export const ringStart = 3.83;
export const ringSpeed = 13;

// All three showers use the same clock, relative to the moment the star
// lands. Negative birth times belong to sparks left behind in flight.
const vertexShader = /* glsl */ `
  uniform float seconds, height;
  attribute vec4 seed;
  attribute float birth;
  varying vec3 colour;
  varying float gleam;
  void main() {
    float age = seconds - birth;
    bool trail = birth < 0.0;
    float life = trail ? 0.55 + 1.65 * seed.x : 3.3 + 7.6 * seed.x;
    if (age < 0.0 || age > life) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 1.0;
      return;
    }
    vec3 p = position;
    float phase = seed.y * 6.283185;
    float t = age / life;
    float size = seed.z * seed.z;
    float strength = (1.0 - smoothstep(0.35, 1.0, t)) * smoothstep(0.0, 0.08, age);
    float radius;
    if (trail) {
      float spread = (0.075 + 0.52 * seed.w) * (0.18 + age);
      float turn = phase + 1.8 * age;
      p += vec3(cos(turn), sin(turn), sin(phase)) * spread * min(1.0, 0.025 + p.y * 0.072);
      p.y -= age * age * 0.53;
      radius = (0.018 + 0.057 * size) * clamp(0.05 + p.y * 0.062, 0.22, 1.0);
      strength *= 1.0 - t;
    } else {
      float lift = 1.0 - exp2(-age * 1.26);
      float reach = (1.4 + seed.w * 5.2) * lift;
      p.xz += normalize(p.xz) * reach;
      p.xz += vec2(sin(phase + age * 1.7), cos(phase + age)) * (0.12 + 0.14 * age);
      p.y += reach * (0.34 + seed.x) - age * (0.38 + seed.y * 0.46);
      strength *= smoothstep(0.04, 0.42, p.y) * (0.56 + 0.8 * exp2(-age * 2.6));
      radius = 0.019 + 0.069 * size;
    }
    vec4 eye = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * eye;
    strength *= smoothstep(0.7, 3.0, -eye.z);
    float flicker = 0.5 + 0.5 * sin(age * (3.3 + seed.z * 4.8) + phase * 7.0);
    gleam = smoothstep(0.56, 1.0, flicker) * smoothstep(0.3, 0.87, seed.z);
    float pixels = radius * height * 0.5 * projectionMatrix[1][1] / max(0.1, -eye.z);
    strength *= (0.35 + 1.38 * flicker * flicker) * min(1.0, pixels);
    // Crop the almost transparent outer quarter of the halo to save fill.
    gl_PointSize = clamp(6.75 * pixels, 6.75, 48.75);
    colour = mix(vec3(1.0, 0.32, 0.032), vec3(1.0, 0.8, 0.31), seed.w) * strength;
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 colour;
  varying float gleam;
  void main() {
    vec2 p = abs(gl_PointCoord - 0.5) * 1.5;
    float d = dot(p,p);
    float rays = exp2(-min(p.x,p.y) * 36.0 - d * 4.5);
    float glow = 4.9 * exp2(-d * 48.0) + 1.4 * gleam * rays + 0.21 * exp2(-d * 5.5);
    gl_FragColor = vec4(colour * (glow * (1.0 - smoothstep(0.35, 0.5625, d))), 1.0);
  }
`;

export function finaleSparks() {
  const count = TRAIL + BOUGHS + SQUARE;
  const random = createRandom(1224)('christmas-star');
  const positions = new BufferAttribute(new Float32Array(count * 3), 3);
  const seeds = new BufferAttribute(new Float32Array(count * 4), 4);
  const births = new BufferAttribute(new Float32Array(count), 1);
  for (let i = 0; i < count; i++) {
    seeds.setXYZW(i, random(), random(), random(), random());
    if (i < TRAIL) continue;
    const a = random() * Math.PI * 2;
    let r: number, y: number, birth: number;
    if (i < TRAIL + BOUGHS) {
      // Quivering folds of light around the outside of each skirt.
      const down = random();
      r = 0.46 + down * (6.2 + 2.3 * random());
      y = 25.4 - 22.9 * down + 0.52 * Math.cos(5 * a + down * 8.0);
      birth = down * 3.75 + random() * 0.33;
    } else {
      r = 6 + 39 * random();
      y = 0.18 + random() * 0.44 + Math.max(0, Math.min(1, (r - 19) / 11)) * (8 + 7 * random());
      birth = ringStart + (r - 6) / ringSpeed + y * 0.034 + random() * 0.36;
    }
    positions.setXYZ(i, r * Math.cos(a), y, r * Math.sin(a));
    births.setX(i, birth);
  }

  const field = new BufferGeometry();
  field.setAttribute('position', positions);
  field.setAttribute('seed', seeds);
  field.setAttribute('birth', births);
  // Transparent sorting needs a centre even with culling disabled. Include
  // the motion in the shader and avoid scanning the whole field at lift.
  field.boundingSphere = new Sphere(new Vector3(0, 12, 0), 56);
  const seconds = new Uniform(0), height = new Uniform(1080);
  const material = new ShaderMaterial({
    uniforms: { seconds, height }, vertexShader, fragmentShader,
    blending: AdditiveBlending, depthWrite: false, transparent: true,
  });
  const points = new Points(field, material);
  points.name = 'Stardust';
  points.frustumCulled = false;
  points.onBeforeRender = renderer => { height.value = renderer.domElement.height; };
  const sample = new Vector3();
  return {
    points,
    // Sample just once per launch, independent of frame rate. The trail
    // stays where the star actually was even after a long frame or pause.
    launch(seconds: number, path: (k: number, out: Vector3) => void) {
      for (let i = 0; i < TRAIL; i++) {
        const k = (i + 0.5) / TRAIL;
        path(k, sample);
        positions.setXYZ(i, sample.x, sample.y, sample.z);
        births.setX(i, (k - 1) * seconds);
      }
      positions.needsUpdate = births.needsUpdate = true;
    },
    update(age: number) {
      seconds.value = age;
      const start = age > 14.99 ? TRAIL + BOUGHS : age > 2.2 ? TRAIL : 0;
      const end = age < 0 ? TRAIL : age < ringStart ? TRAIL + BOUGHS : count;
      field.setDrawRange(start, end - start);
    },
    dispose() {
      field.dispose();
      material.dispose();
    },
  };
}
