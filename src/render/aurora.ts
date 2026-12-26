import {
  HalfFloatType, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, Uniform, WebGLRenderTarget,
  type Texture, type WebGLRenderer,
} from 'three';

/** The map covers this much of a half turn to each side of north, and the sky from the horizon to overhead. */
const SPREAD = 0.68;
const WIDTH = 896;
const HEIGHT = 224;
/** Spread the slow drift across four strips, without adding a draw. */
const EVERY = 2;
const STRIPS = 4;

/** Looks the aurora up for a sight line. The map holds plain light, to be added to the sky. */
export const auroraLookup = /* glsl */ `
  uniform sampler2D auroraMap;
  // Already there on the first evening, and in full once the city shines again.
  const float AURORA_DORMANT = 0.47;
  vec3 auroraAt(vec3 ray) {
    float side = atan(ray.x, -ray.z) / ${(Math.PI * SPREAD).toFixed(5)};
    if (ray.y <= 0.0 || abs(side) > 1.0) return vec3(0.0);
    vec2 at = vec2(side * 0.5 + 0.5, asin(min(ray.y, 1.0)) * 0.6366198);
    // Four soft reads around the spot average the grain of the map away.
    vec2 texel = vec2(${(1 / WIDTH).toFixed(8)}, ${(1 / HEIGHT).toFixed(8)});
    return 0.25 * (textureLod(auroraMap, at + texel * vec2(-1.5, -0.5), 0.0).rgb
      + textureLod(auroraMap, at + texel * vec2(0.5, -1.5), 0.0).rgb
      + textureLod(auroraMap, at + texel * vec2(1.5, 0.5), 0.0).rgb
      + textureLod(auroraMap, at + texel * vec2(-0.5, 1.5), 0.0).rgb);
  }
`;

/**
 * Folded curtains of light. The sight line climbs through them in short steps, so that they stand in the sky as real
 * sheets with depth. Green at the sharp lower hem, through teal and violet to rose at the frayed top.
 */
const fragmentShader = /* glsl */ `
  uniform sampler2D wisps;
  uniform float seconds;
  varying vec2 place;
  const int STEPS = 20;
  // Seen from above: long ribbons that run from west to east, north of the city, bent by slow noise.
  float ribbon(vec2 at, float line, float phase, float width) {
    float bend = textureLod(wisps, vec2(at.x * 0.052 + phase + seconds * 0.0011, phase * 1.7), 0.0).r - 0.5;
    float curl = textureLod(wisps, vec2(at.x * 0.19 - seconds * 0.0021, phase * 2.3 + at.y * 0.04), 0.0).r - 0.5;
    float off = at.y - line - bend * 2.5 - curl * 0.62 - 0.22 * sin(at.x * 0.9 + phase * 9.0 + seconds * 0.05);
    // At ten half-lives this sheet contributes less than one part in a
    // thousand. Skip the three ray lookups outside the folded curtain.
    if (abs(off) > width * 10.0) return 0.0;
    // Rays stand in the sheet and wander along it, broad ones and fine ones; whole stretches swell and fade.
    float along = at.x + curl * 0.8;
    float broad = textureLod(wisps, vec2(along * 0.62 + seconds * 0.0052, phase), 0.0).r;
    float fine = textureLod(wisps, vec2(along * 2.3 - seconds * 0.011, phase + 0.31), 0.0).r;
    float swell = textureLod(wisps, vec2(at.x * 0.043 - seconds * 0.0024, phase * 3.1), 0.0).r;
    float rays = 0.39 + 1.43 * smoothstep(0.28, 0.76, broad) * (0.41 + 1.18 * smoothstep(0.26, 0.75, fine));
    return exp2(-abs(off) / width) * rays * (0.62 + 0.78 * smoothstep(0.22, 0.75, swell));
  }
  void main() {
    float side = (place.x * 2.0 - 1.0) * ${(Math.PI * SPREAD).toFixed(5)};
    float lift = place.y * 1.5707963;
    vec3 ray = vec3(sin(side) * cos(lift), sin(lift), -cos(side) * cos(lift));
    vec3 sum = vec3(0.0);
    // A different start for every pixel turns the steps into grain, which the lookup smooths away.
    float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    for (int i = 0; i < STEPS; i++) {
      float rise = (float(i) + start) / float(STEPS);
      vec2 at = ray.xz * (1.0 + 0.85 * rise) / (ray.y + 0.07);
      vec3 tint = mix(vec3(0.04, 0.92, 0.42), vec3(0.05, 0.6, 0.66), smoothstep(0.06, 0.34, rise));
      tint = mix(tint, vec3(0.49, 0.19, 0.98), smoothstep(0.19, 0.54, rise));
      tint = mix(tint, vec3(0.86, 0.19, 0.5), smoothstep(0.66, 1.0, rise));
      float light = ribbon(at, -2.35, 0.13, 0.085) + 0.9 * ribbon(at, -1.3, 0.57, 0.055);
      sum += tint * light * smoothstep(0.0, 0.05, rise) * exp2(-2.3 * rise);
    }
    sum *= 1.82 / float(STEPS) * (1.0 - smoothstep(-0.1, 0.45, ray.z)) * smoothstep(0.05, 0.2, ray.y);
    gl_FragColor = vec4(sum, 1.0);
  }
`;

/** Northern lights, drawn into a small map of the northern sky that the dome reads. */
export function createAurora(wisps: Texture, seconds: Uniform<number>) {
  const target = new WebGLRenderTarget(WIDTH, HEIGHT, { type: HalfFloatType, depthBuffer: false });
  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { wisps: new Uniform(wisps), seconds },
    vertexShader: 'varying vec2 place; void main() { place = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader,
  }));
  quad.frustumCulled = false;
  scene.add(quad);
  let frame = 0, strip = 0;
  let drawn = NaN;
  return {
    texture: target.texture,
    draw(renderer: WebGLRenderer) {
      if (drawn === seconds.value) return;
      // The map stays in sky coordinates when the camera turns. Refresh
      // it all on first use, time jumps, or returning from an interior.
      const elapsed = seconds.value - drawn;
      const full = !(elapsed > 0 && elapsed < 0.25);
      if (!full && frame++ % EVERY) return;
      target.scissorTest = !full;
      if (!full) {
        target.scissor.set(strip * WIDTH / STRIPS, 0, WIDTH / STRIPS, HEIGHT);
        strip = (strip + 1) % STRIPS;
      }
      drawn = seconds.value;
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(previous);
    },
    dispose() {
      target.dispose();
      quad.geometry.dispose();
      quad.material.dispose();
    },
  };
}
