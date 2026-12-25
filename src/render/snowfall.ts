import { BufferAttribute, BufferGeometry, Points, ShaderMaterial, Uniform, type Scene } from 'three';
import { presets } from './presets';

export function createSnowfall(scene: Scene, random: () => number) {
  const count = presets.ultra.snowCount;
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, random), 3));
  const seconds = new Uniform(0);
  const height = new Uniform(1080);
  const material = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { seconds, height },
    vertexShader: /* glsl */ `
      uniform float seconds, height;
      varying float opacity;
      varying float softness;
      void main() {
        // Three overlapping, world-locked volumes. Wrap only after a flake
        // has faded completely on the boundary of its own volume.
        float seed = fract(float(gl_VertexID) * 0.618034);
        float layer = mod(float(gl_VertexID), 3.0);
        float radius = 4.5 + layer * (4.0 + layer * 1.65);
        vec3 bounds = vec3(radius, radius * 0.76, radius);
        float phase = position.y * 6.283 + seconds * (0.53 + position.x * 0.5);
        vec3 wind = vec3(0.23 * seconds + sin(phase) * 0.37,
          -seconds * (0.48 + 0.61 * seed), 0.078 * seconds + cos(phase * 0.8) * 0.35);
        vec3 delta = mod(position * (2.0 * bounds) + wind - cameraPosition, 2.0 * bounds) - bounds;
        vec3 fade = abs(delta / bounds);
        vec3 eye = mat3(viewMatrix) * delta;
        float z = -eye.z;
        float nearPlane = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.0);
        opacity = (1.0 - smoothstep(0.75, 0.999, max(max(fade.x, fade.y), fade.z)))
          * smoothstep(nearPlane + 0.28, nearPlane + 1.45, z) * (0.37 + 0.51 * seed)
          * (1.0 - 0.16 * layer);
        softness = smoothstep(0.6, 3.0, z);
        gl_Position = projectionMatrix * vec4(eye, 1.0);
        gl_PointSize = clamp((0.0035 + 0.007 * seed + 0.003 * layer)
          * height * projectionMatrix[1][1] / max(0.5, z), 1.5, 23.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float opacity;
      varying float softness;
      void main() {
        vec2 p = (gl_PointCoord - 0.5) * vec2(2.1, 1.92);
        float a = 1.0 - smoothstep(0.02 + 0.13 * softness, 1.0, dot(p, p));
        gl_FragColor = vec4(0.77, 0.86, 1.0, a * opacity);
      }
    `,
  });
  const flakes = new Points(geometry, material);
  flakes.frustumCulled = false;
  flakes.renderOrder = 100;
  scene.add(flakes);
  return {
    setVisible(value: boolean) { flakes.visible = value; },
    resize(pixels: number, amount: number) {
      height.value = pixels;
      geometry.setDrawRange(0, amount);
    },
    update(time: number) { seconds.value = time; },
    dispose() {
      scene.remove(flakes);
      geometry.dispose();
      material.dispose();
    },
  };
}
