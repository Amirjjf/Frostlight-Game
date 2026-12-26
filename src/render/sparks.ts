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
      varying float reach;
      void main() {
        vec3 place = (modelMatrix * vec4(position, 1.0)).xyz;
        vec4 eye = viewMatrix * vec4(place, 1.0);
        gl_Position = projectionMatrix * eye;
        float seed = spark.y;
        vec2 address = floor(place.xz + 0.5);
        float keep = textureLod(permanent, (address + 128.5) / 256.0, 0.0).r;
        float power = max(keep, lit(place, seed, dormant));
        // Most of them burn steadily. A few at a time flash up, as cut glass does.
        float glint = pow(0.5 + 0.5 * sin(seconds * (0.7 + 1.1 * fract(seed * 57.0)) + seed * 211.0), 14.0);
        power *= 0.86 + 0.28 * fract(seed * 91.0) + 0.9 * glint;

        float metres = max(0.3, -eye.z);
        float radius = spark.x * screen * projectionMatrix[1][1] * 0.5 / metres;
        // Below a pixel a light gets dimmer instead of smaller, so that it neither flickers nor vanishes.
        float core = max(radius, 0.8);
        power *= pow(min(1.0, radius / 0.8), 1.35) * exp2(-metres * 0.0055);
        dye = color * strength * power;
        // Close to the eye the halo would only be a veil.
        reach = mix(5.4, 2.6, smoothstep(5.0, 16.0, core));
        gl_PointSize = power < 0.004 ? 0.0 : min(2.0 * core * reach, 120.0);
        if (power < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 dye;
      varying float reach;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        if (d >= 1.0) discard;
        float r = d * reach;
        float core = 1.0 - smoothstep(0.35, 1.15, r);
        float halo = (1.0 - d) * (1.0 - d) * exp2(-1.15 * r);
        float peak = max(dye.r, max(dye.g, dye.b));
        gl_FragColor = vec4(mix(dye, vec3(peak), 0.3) * core + dye * halo * 0.5, 1.0);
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
