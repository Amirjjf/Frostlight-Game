import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, DataTexture, LinearFilter,
  LinearMipmapLinearFilter, Mesh, Points, RedFormat, RepeatWrapping, ShaderMaterial,
  SphereGeometry, Uniform, type Scene,
} from 'three';
import { noiseTile } from './noise';

export const skyGradient = /* glsl */ `
  const vec3 moonDir = vec3(-0.438, 0.252, -0.863);
  vec3 nightSky(vec3 ray) {
    // Linear sRGB equivalents of #3A3566 and #0B1030.
    float height = max(ray.y, 0.0);
    float dusk = exp2(-6.3 * height);
    float west = pow(max(0.0, dot(ray, moonDir)), 8.0);
    return mix(vec3(0.00335, 0.00518, 0.02956), vec3(0.0423, 0.0356, 0.1329), dusk)
      + vec3(0.012, 0.019, 0.037) * west;
  }
`;

function cloudTexture(random: () => number) {
  const noise = noiseTile(random);
  const size = 256;
  const pixels = new Uint8Array(size * size);
  for (let i = 0; i < pixels.length; i++) {
    const u = (i % size) / size, v = Math.floor(i / size) / size;
    pixels[i] = 255 * (0.53 * noise(u, v, 4) + 0.26 * noise(u, v, 8)
      + 0.13 * noise(u, v, 16) + 0.06 * noise(u, v, 32) + 0.02 * noise(u, v, 64));
  }
  const map = new DataTexture(pixels, size, size, RedFormat);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

const domeFragment = /* glsl */ `
  uniform float seconds;
  uniform float restored;
  uniform sampler2D wisps;
  varying vec3 direction;
  ${skyGradient}
  void main() {
    vec3 ray = normalize(direction);
    vec3 colour = nightSky(ray);
    float d = length(ray - moonDir);
    float moon = 1.0 - smoothstep(0.047, 0.050, d);
    vec2 disc = (ray.xy - moonDir.xy) * 10.0;
    float maria = texture2D(wisps, disc * 0.87).r + 0.27 * texture2D(wisps, disc * 2.7).r;
    float surface = (1.0 - 0.48 * smoothstep(0.57, 0.81, maria))
      * (1.0 - 0.26 * smoothstep(0.029, 0.05, d));
    colour += vec3(0.13, 0.19, 0.34) * exp2(-d * 14.0)
      + vec3(0.09, 0.12, 0.19) * exp2(-abs(d - 0.048) * 84.0);
    colour = mix(colour, vec3(0.73, 0.83, 1.0) * surface, moon);

    vec2 p = ray.xz / (0.22 + max(0.0, ray.y));
    float sweep = ray.x + 0.22 * ray.z;
    float fold = texture2D(wisps, vec2(sweep * 0.6 - seconds * 0.004, 0.58)).r;
    float band = ray.y - 0.24 - 0.09 * sin(5.2 * sweep + seconds * 0.037) - fold * 0.23;
    float ribbon = exp2(-abs(band) * (band > 0.0 ? 13.0 : 55.0));
    float threads = texture2D(wisps, vec2(sweep * 5.0 + seconds * 0.008, ray.y * 0.3)).r;
    colour += mix(vec3(0.015, 0.13, 0.104), vec3(0.085, 0.047, 0.15), smoothstep(0.0, 0.23, band))
      * ribbon * (0.09 + restored * 0.68) * threads * smoothstep(0.0, 0.55, -ray.z);

    vec2 drift = p * vec2(0.19, 0.48) + vec2(seconds * 0.002, 0.0);
    float vapour = texture2D(wisps, drift).r + 0.32 * texture2D(wisps, drift * 2.8).r;
    float cloud = smoothstep(0.66, 1.04, vapour) * smoothstep(0.0, 0.16, ray.y);
    colour = mix(colour, vec3(0.081, 0.089, 0.18) + 0.4 * exp2(-d * 9.0), cloud * 0.22);
    // Sample along the unit circle so both ridges wrap without a seam.
    vec2 horizon = ray.xz / max(length(ray.xz), 0.01);
    float farHill = 0.028 + 0.165 * texture2D(wisps, horizon * 0.95).r;
    float forest = 0.008 + 0.102 * texture2D(wisps, horizon * 1.43 + 0.3).r;
    float clump = texture2D(wisps, horizon * 13.0).r;
    float trees = atan(horizon.y, horizon.x) * (1440.0 / 6.2831853) + clump * 2.7;
    float peaks = 1.0 - abs(fract(trees) - 0.5) * 2.0;
    float height = fract(sin(floor(trees) * 74.52) * 159.5);
    forest += (0.009 + 0.043 * height) * (clump - 0.21) * (peaks + 0.44);
    float mist = 1.0 - smoothstep(-0.02, 0.115, ray.y);
    colour += vec3(0.046, 0.043, 0.084) * mist;
    colour = mix(colour, vec3(0.025, 0.024, 0.077) + mist * vec3(0.037, 0.039, 0.074),
      1.0 - smoothstep(farHill - 0.003, farHill + 0.003, ray.y));
    colour = mix(colour, vec3(0.009, 0.012, 0.045) + mist * vec3(0.029, 0.026, 0.064),
      1.0 - smoothstep(forest - 0.001, forest + 0.001, ray.y));
    gl_FragColor = vec4(colour, 1.0);
  }
`;

export function createSky(scene: Scene, random: () => number) {
  const seconds = new Uniform(0);
  const restored = new Uniform(0);
  const wisps = cloudTexture(random);
  const dome = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({
    side: BackSide, depthWrite: false, uniforms: { seconds, restored, wisps: new Uniform(wisps) },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
      }
    `,
    fragmentShader: domeFragment,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = 900;

  const positions = new Float32Array(2600 * 3);
  for (let i = 0; i < positions.length; i += 3) {
    const y = 0.035 + 0.965 * random(), a = random() * Math.PI * 2;
    const r = Math.sqrt(1 - y * y);
    positions[i] = Math.sin(a) * r;
    positions[i + 1] = y;
    positions[i + 2] = Math.cos(a) * r;
  }
  const field = new BufferGeometry();
  field.setAttribute('position', new BufferAttribute(positions, 3));
  const size = new Uniform(1);
  const stars = new Points(field, new ShaderMaterial({
    depthWrite: false, transparent: true, blending: AdditiveBlending, uniforms: { seconds, size },
    vertexShader: `
      uniform float seconds, size;
      varying vec3 shine;
      void main() {
        float seed = fract(float(gl_VertexID) * 0.618034);
        float bright = pow(seed, 8.0);
        float flicker = 0.83 + 0.17 * sin(seconds * (0.48 + seed) + float(gl_VertexID));
        shine = mix(vec3(0.68, 0.79, 1.0), vec3(1.0, 0.85, 0.58), fract(seed * 19.0))
          * (0.21 + 1.35 * bright) * flicker * smoothstep(0.035, 0.26, position.y);
        gl_Position = (projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0)).xyww;
        shine *= smoothstep(0.14, 0.21, position.y) * smoothstep(0.05, 0.06, length(position - vec3(-0.438, 0.252, -0.863)));
        gl_PointSize = (2.6 + bright * 5.0) * size;
      }
    `,
    fragmentShader: `
      varying vec3 shine;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        float r = dot(p, p);
        gl_FragColor = vec4(shine, exp2(-r * 59.0) + 0.12 * exp2(-r * 17.0));
      }
    `,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = -900;
  scene.add(dome, stars);
  return {
    resize(height: number) { size.value = Math.max(0.65, height / 1080); },
    update(time: number, total: number) { seconds.value = time; restored.value = total; },
    dispose() {
      scene.remove(dome, stars);
      dome.geometry.dispose();
      dome.material.dispose();
      stars.geometry.dispose();
      stars.material.dispose();
      wisps.dispose();
    },
  };
}
