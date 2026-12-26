import { AdditiveBlending, ShaderMaterial, type Texture, type Uniform } from 'three';
import { emitterHeader } from './emitters';
import type { Restoration } from './restoration';

/**
 * Thousands of tiny lights as one Points object: one draw call and no triangles. Each point is a hot core with a
 * soft halo in its own colour. It wakes with the restoration like the glass bulbs, but by itself instead of by the
 * square metre, so that a tree fills with light like a sky with stars.
 *
 * Geometry attributes: `position`, `color` (linear RGB) and `spark` (radius in metres, seed 0..1).
 */
export interface SparkUniforms {
  district: Uniform<Restoration>;
  permanent: Uniform<Texture | null>;
  seconds: Uniform<number>;
  /** Height of the drawing buffer in pixels. */
  screen: Uniform<number>;
}

export function sparkMaterial(shared: SparkUniforms, dormant: number, intensity: number): ShaderMaterial {
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true, toneMapped: false,
    vertexShader: /* glsl */ `
      ${emitterHeader}
      uniform float screen, dormant;
      attribute vec2 spark;
      varying vec3 dye;
      varying vec2 lens;
      void main() {
        vec3 place = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 eye = viewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * eye;
        float seed = spark.y;
        vec2 address = floor(place.xz + 0.5);
        float keep = textureLod(permanent, (address + 128.5) / 256.0, 0.0).r;
        float power = max(keep, lit(place, seed, dormant));
        // A slow shimmer, with a different period and phase on each wire.
        float glint = 0.5 + 0.5 * sin(seconds * (0.65 + 0.85 * fract(seed * 57.0)) + seed * 211.0);
        power *= 0.82 + 0.27 * fract(seed * 91.0) + 0.39 * pow(glint, 6.0);

        float metres = max(0.3, -eye.z);
        float radius = spark.x * screen * projectionMatrix[1][1] * 0.5 / metres;
        // Below a pixel a light gets dimmer instead of smaller, so that it neither flickers nor vanishes.
        float core = clamp(radius, 1.06, 32.0);
        power *= pow(min(1.0, radius / 1.06), 1.15) * exp2(-metres * 0.0055);
        dye = color * strength * power;
        float reach = mix(4.5, 1.87, smoothstep(2.0, 16.0, core));
        lens = vec2(reach, smoothstep(1.3, 5.0, core));
        gl_PointSize = 2.0 * core * reach;
        if (power < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 dye;
      varying vec2 lens;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * 2.0;
        float d = length(p);
        if (d >= 1.0) discard;
        p *= lens.x;
        float r = d * lens.x;
        float halo = (1.0 - d) * (1.0 - d) * exp2(-1.05 * r);
        // A filtered core for distant points, continuous across pixel boundaries.
        float glow = (1.0 - lens.y) * 1.23 * exp2(-2.2 * r * r);
        float reflection = 0.0;
        if (lens.y > 0.0 && r < 1.2) {
          // Curved envelope, bright filament and a small reflected key above
          // it. Keep the specular white local to the glass, never in the halo.
          float facing = sqrt(max(0.0, 1.0 - r * r));
          float edge = 1.0 - smoothstep(0.87, 1.03, r);
          float rim = smoothstep(0.68, 0.91, r);
          float glass = edge * (0.024 + facing * (0.17 - 0.082 * p.y) + 0.21 * rim);
          float filament = exp2(-12.0 * r * r);
          glow += lens.y * (glass + 0.97 * filament);
          vec2 offset = (p + vec2(0.38, 0.47)) * vec2(0.74, 1.2);
          reflection = lens.y * (0.17 * filament + 1.35 * exp2(-65.0 * dot(offset, offset)));
        }
        float peak = max(dye.r, max(dye.g, dye.b));
        gl_FragColor = vec4(dye * (glow + 0.32 * halo) + peak * reflection, 1.0);
      }
    `,
  });
  material.uniforms = {
    ...shared, dormant: { value: dormant }, strength: { value: intensity },
    twinkle: { value: 0 }, variant: { value: 0 }, treeLight: { value: 0 },
  };
  material.name = `sparks/${dormant}/${intensity}`;
  return material;
}
