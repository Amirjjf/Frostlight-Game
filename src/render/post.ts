import {
  HalfFloatType, Mesh, PlaneGeometry, Scene, Uniform, Vector3, Vector4,
  type Material, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import {
  BlendFunction, BloomEffect, Effect, EffectAttribute, EffectComposer, EffectPass, RenderPass,
  SMAAEffect, SMAAPreset,
} from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import type { InteriorBuild } from '../contracts';
import type { Preset } from './presets';
import { skyGradient } from './sky';
import { moonAxis } from './moon';
import { finaleLight } from './finale';
import { ringSpeed } from './finaleSparks';

// Reconstruct the end of the sight line once for every opaque surface, including
// third-party materials. Sky pixels have untouched far depth.
function mist(scene: Scene, camera: PerspectiveCamera, feet: Vector3, indoors: Uniform<boolean>,
  walls: Uniform<Vector4>, host: Uniform<Vector3>) {
  return new Effect('WinterMist', /* glsl */ `
    uniform mat4 inverseLens;
    uniform mat4 eyeToWorld;
    uniform vec3 footPosition;
    uniform vec3 moonKey;
    uniform vec4 starSource;
    uniform vec4 starWave;
    uniform bool indoors;
    uniform vec4 walls;
    uniform vec3 host;
    ${skyGradient}
    void mainImage(const in vec4 src, const in vec2 uv, const in float depth, out vec4 dst) {
      dst = src;
      if (depth >= 1.0) return;
      vec4 view = inverseLens * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
      vec3 ray = mat3(eyeToWorld) * (view.xyz / view.w);
      vec3 endPoint = eyeToWorld[3].xyz + ray;
      if (indoors) {
        vec3 p = endPoint - footPosition;
        vec3 baker = endPoint - host;
        float shade = exp2(-dot(p,p) * 5.2 - max(abs(p.y) - 0.035, 0.0) * 13.0);
        shade = max(shade, exp2(-dot(baker,baker) * 4.7 - abs(baker.y) * 13.0));
        dst.rgb *= 1.0 - vec3(0.88, 0.91, 0.94) * shade;
        // Soften the distant cut-paper roofs through the frosted glass.
        // Casements and anything in front keep their original sharp edges.
        vec2 pastWall = max(walls.xy - endPoint.xz, endPoint.xz - walls.zw);
        if (max(pastWall.x, pastWall.y) > 0.54) {
          vec3 blur = src.rgb * 2.0;
          for (int i = 0; i < 16; i++) {
            float a = float(i) * 2.4;
            vec2 tap = vec2(cos(a), sin(a)) * sqrt(float(i) + 1.0);
            blur += textureLod(inputBuffer, uv + tap * texelSize * 1.13, 0.0).rgb;
          }
          dst.rgb = blur * vec3(0.76, 0.91, 1.09) / 18.0;
        }
        return;
      }
      float metres = length(ray);
      vec3 direction = ray / max(metres, 0.001);
      float lake = 1.0 - smoothstep(25.0, 50.0, length(endPoint.xz - vec2(10.0, -95.0)));
      float low = exp2(-max(0.0, endPoint.y) * 0.45);
      float distant = smoothstep(48.0, 142.0, metres);
      float density = 0.006 + 0.005 * distant + low * (0.002 + 0.015 * lake);
      // The player can see the clock across the lake. Keep the low blue haze,
      // but let light pass through the clear air above it.
      density *= 1.0 - 0.62 * smoothstep(48.0, 76.0, -eyeToWorld[3].z);
      float optical = max(0.0, metres - 3.0) * density;
      float veil = 1.0 - exp2(-optical * (0.55 + optical));
      float distanceFade = 1.0 - smoothstep(85.0, 170.0, metres);
      vec3 tint = mix(vec3(0.021, 0.042, 0.105), nightSky(direction), distant)
        + vec3(0.016, 0.035, 0.079) * low * (0.46 + lake) * distanceFade;
      // Contact beneath the player on any opaque receiver, including
      // uneven cobbles and low presets with screen-space AO disabled.
      vec3 foot = endPoint - footPosition;
      float contact = min(1.0, 1.38 * exp2(-dot(foot,foot) * 6.4 - max(abs(foot.y) - 0.035, 0.0) * 11.0));
      // Project Pip's rounded silhouette along the moon direction. This
      // also follows the ground under a jump without dirtying the city map.
      vec2 axis = -moonKey.xz / moonKey.y;
      vec2 delta = foot.xz + foot.y * axis;
      vec2 shadow = delta - axis * clamp(dot(delta, axis) / dot(axis, axis), 0.31, 1.03);
      float penumbra = exp2(-dot(shadow, shadow) * 8.5) * (1.0 - smoothstep(0.04, 0.25, foot.y))
        * smoothstep(-1.9, -0.5, foot.y);
      vec3 shaded = src.rgb * (1.0 - vec3(0.88, 0.8, 0.64) * contact);
      // Reuse the reconstructed surface, so the travelling light wraps
      // the actual branches, snow and roofs without another geometry pass.
      if (starSource.w > 0.0) {
        vec3 deltaStar = endPoint - starSource.xyz;
        float spill = starSource.w * exp2(-dot(deltaStar, deltaStar) * 0.53);
        if (starWave.w >= 0.0) {
          float radius = length(endPoint.xz);
          float down = starWave.x - endPoint.y;
          float skirt = 1.0 - smoothstep(7.5, 10.0, radius);
          float tree = skirt * (exp2(-down * down * 0.35) + 0.42 * exp2(-abs(down) * 0.29));
          float outwards = radius - starWave.y + endPoint.y * ${ringSpeed * 0.034};
          float ring = starWave.z
            * (0.65 * exp2(-outwards * outwards * 0.62) + 0.35 * exp2(-abs(outwards) * 0.3));
          spill += tree * 0.87 + ring * 1.13;
        }
        shaded += vec3(1.0, 0.52, 0.115) * spill * (0.17 + min(src.rgb * 2.0, vec3(0.86)));
      }
      dst.rgb = mix(shaded * (1.0 - vec3(0.55, 0.46, 0.31) * penumbra), tint, veil);
    }
  `, {
    attributes: EffectAttribute.DEPTH, blendFunction: BlendFunction.SRC,
    uniforms: new Map<string, Uniform>([
      ['footPosition', new Uniform(feet)],
      ['indoors', indoors],
      ['walls', walls], ['host', host],
      ['moonKey', new Uniform(moonAxis)],
      ['starSource', finaleLight(scene).source], ['starWave', finaleLight(scene).wave],
      ['inverseLens', new Uniform(camera.projectionMatrixInverse)],
      ['eyeToWorld', new Uniform(camera.matrixWorld)],
    ]),
  });
}

// A single, hue-preserving filmic shoulder. Leave the low end nearly linear
// so midnight blues survive. Compress the peak and retain RGB ratios.
const finish = /* glsl */ `
  uniform bool inside;
  void mainImage(const in vec4 src, const in vec2 uv, out vec4 dst) {
    vec3 c = max(src.rgb, vec3(0.0));
    float luma = dot(c, vec3(0.2126, 0.7152, 0.0722));
    if (inside) {
      c *= vec3(1.1, 1.2, 1.18) * (0.77 + 0.32 * smoothstep(0.005, 0.19, luma));
      c += vec3(0.006, 0.0024, 0.0035) * (1.0 - smoothstep(0.0, 0.09, luma));
      c = mix(c, vec3(luma), 0.044);
    } else {
      c *= 0.91 + 0.13 * smoothstep(0.012, 0.24, luma);
      c *= mix(vec3(0.966, 0.992, 1.038), vec3(1.055, 1.008, 0.96), smoothstep(0.07, 0.95, luma));
      c += vec3(0.0015, 0.0025, 0.007) * (1.0 - smoothstep(0.0, 0.08, luma));
    }
    float peak = max(c.r, max(c.g, c.b));
    float over = max(0.0, peak - 0.56);
    float shoulder = 0.56 + 0.44 * over / (0.44 + over);
    c *= min(1.0, shoulder / max(peak, 0.0001));
    vec2 p = uv - 0.5;
    c *= 1.0 - 0.14 * smoothstep(0.06, 0.5, dot(p, p));
    dst = vec4(c, src.a);
  }
`;

export function createPost(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, preset: Preset, feet: Vector3) {
  const composer = new EffectComposer(renderer, { frameBufferType: HalfFloatType, stencilBuffer: false });
  composer.addPass(new RenderPass(scene, camera));
  const passes: Material[] = [];
  const ao = preset.aoSamples ? new N8AOPostPass(scene, camera) : null;
  if (ao) {
    // The snow points never write depth. Avoid two extra transparency renders.
    ao.autoDetectTransparency = false;
    Object.assign(ao.configuration, {
      transparencyAware: false, gammaCorrection: false, depthMips: false,
      halfRes: true, aoRadius: 0.62, distanceFalloff: 0.55, intensity: 1.65,
      aoSamples: preset.aoSamples, denoiseSamples: 6, denoiseRadius: 8, denoiseIterations: 1,
    });
    // n8ao 2.1 samples single-level targets inside a divergent blur loop.
    // Explicit LOD avoids undefined implicit gradients on ANGLE/D3D11.
    const blur = ao.standardDenoiseMaterial;
    blur.fragmentShader = blur.fragmentShader
      .replace('texture2D(tDiffuse, uv + offset)', 'textureLod(tDiffuse, uv + offset, 0.0)')
      .replace('texture2D(sceneDepth, uv + offset)', 'textureLod(sceneDepth, uv + offset, 0.0)');
    composer.addPass(ao);
    if (ao.depthDownsampleQuad) passes.push(ao.depthDownsampleQuad.material);
    // The AO kernel itself is replaced on the first depth-mip capability check.
    passes.push(blur, ao.effectCompositerQuad.material, ao.copyQuad.material);
  }

  const effects: Effect[] = [];
  if (preset.smaa !== 'off') {
    const modes = { medium: SMAAPreset.MEDIUM, high: SMAAPreset.HIGH, ultra: SMAAPreset.ULTRA };
    const smaa = new SMAAEffect({ preset: modes[preset.smaa] });
    effects.push(smaa);
    passes.push(smaa.edgeDetectionMaterial, smaa.weightsMaterial);
  }
  const indoors = new Uniform(false);
  const walls = new Uniform(new Vector4()), host = new Uniform(new Vector3());
  effects.push(mist(scene, camera, feet, indoors, walls, host));
  let bloom: BloomEffect | undefined;
  if (preset.bloomLevels) {
    bloom = new BloomEffect({
      blendFunction: BlendFunction.ADD, luminanceThreshold: 1.45, luminanceSmoothing: 0.36,
      mipmapBlur: true, levels: preset.bloomLevels, intensity: 0.42, radius: 0.69,
    });
    effects.push(bloom);
    passes.push(bloom.luminancePass.fullscreenMaterial);
  }
  effects.push(new Effect('WinterFilm', finish, {
    blendFunction: BlendFunction.SRC, uniforms: new Map([['inside', indoors]]),
  }));
  const finalPass = new EffectPass(camera, ...effects);
  finalPass.dithering = true; // Three applies this after the final sRGB transform.
  composer.addPass(finalPass);
  // Core compiles the main scene. Fullscreen passes have their own scenes
  // with no city lights. Queue their links alongside the last city shaders.
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {
    const previous = renderer.getRenderTarget();
    // Match the fullscreen triangles. Three keys programs on vertex normals.
    const plane = new PlaneGeometry().deleteAttribute('normal');
    const batch = new Scene();
    const mesh = new Mesh(plane, passes);
    batch.add(mesh);
    try {
      renderer.setRenderTarget(composer.inputBuffer);
      renderer.compile(batch, camera);
      renderer.setRenderTarget(null);
      mesh.material = [finalPass.fullscreenMaterial];
      renderer.compile(batch, camera);
    } finally {
      renderer.setRenderTarget(previous);
      plane.dispose();
    }
  }
  return {
    setInterior(room: InteriorBuild | null) {
      const value = !!room;
      if (room) {
        walls.value.set(...room.bounds.min, ...room.bounds.max);
        host.value.fromArray(room.host.position);
      }
      indoors.value = value;
      if (bloom) bloom.intensity = value ? 0.94 : 0.42;
      if (ao) {
        ao.configuration.aoRadius = value ? 0.43 : 0.62;
        ao.configuration.intensity = value ? 1.95 : 1.65;
      }
    },
    render: (dt: number) => composer.render(dt),
    resize: (width: number, height: number) => composer.setSize(width, height, false),
    dispose() {
      // Pass.dispose handles top-level textures, materials and targets, but
      // n8ao 2.1 also keeps these resources inside fullscreen triangle wrappers.
      ao?.depthMipAtlas.dispose();
      ao?.depthDownsampleQuad?.dispose();
      ao?.effectShaderQuad.dispose();
      ao?.copyQuad.dispose();
      ao?.accumulationQuad.dispose();
      composer.dispose();
    },
  };
}
