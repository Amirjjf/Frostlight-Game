import { MeshStandardMaterial, ShaderChunk, Uniform, Vector4 } from 'three';
import { withFire } from '../render/moon';
import type { MaterialLibrary } from '../contracts';
import { WinterMaterials } from '../render/materials';
import { createTile } from '../render/tiles';
import { Finish } from './sculpt';

// Keep the direction of lamplight beyond the hard range of the street
// lights. Blend near ties and follow slot fades so the key never flips.
const townLight = withFire(ShaderChunk.lights_fragment_begin)
  // Keep the full specular response of glass, wool and melting snow.
  // Skip the BRDF for lamps outside their range or behind this surface.
  .replace(/RE_Direct\([^;]+;/, 'if (directLight.visible && dot(geometryNormal, directLight.direction) > 0.0) { $& }')
  .replace('getPointLightInfo( pointLight, geometryPosition, directLight );', /* glsl */ `$&
    {
      vec3 delta = pointLight.position - geometryPosition;
      float distance2 = dot(delta, delta);
      float weight = max(0.0, pointLight.color.r - pointLight.color.b)
        * (1.0 - smoothstep(0.24, 1.16, distance2 / max(0.01, pointLight.distance * pointLight.distance)))
        / (5.0 + distance2);
      windowKey += vec4(directLight.direction, 1.0) * weight * weight;
    }
  `);

// One PBR program per cast. Local metre UVs keep the snow and yarn locked
// to the skin. Reuse the renderer's packed normals, dye and gloss tiles.
export function makeMaterial(library: MaterialLibrary, hero = false) {
  const tiles = library instanceof WinterMaterials ? library : null;
  const snow = tiles?.tile('snow') ?? createTile('snow');
  const knit = tiles?.tile('knit') ?? createTile('knit');
  const wood = tiles?.tile('bark') ?? createTile('bark');
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.81 });
  const wetness = new Uniform(0);
  if (hero) material.defines = { ...material.defines, MELTABLE: 1 };
  material.name = 'Snowfolk';
  material.customProgramCacheKey = () => 'frost/snowfolk';
  const varyings = 'varying vec2 clothUv; varying float cheekLight; flat varying int grainType;\n';
  material.onBeforeCompile = shader => {
    shader.uniforms.wetness = wetness;
    shader.uniforms.hearth = tiles?.hearth ?? new Uniform(new Vector4(0, 0, 0, 0));
    shader.uniforms.crust = new Uniform(snow);
    shader.uniforms.stitch = new Uniform(knit);
    shader.uniforms.wood = new Uniform(wood);
    shader.vertexShader = 'attribute float finish;\n' + varyings + shader.vertexShader
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        clothUv = uv;
        grainType = int(finish + 0.5);
        // Bind-space mask follows the head through turns and nods.
        cheekLight = smoothstep(0.69, 0.86, position.y) * smoothstep(-0.15, 0.23, position.z);
      `);
    shader.fragmentShader = varyings + 'uniform vec4 hearth; uniform sampler2D crust, stitch, wood; uniform float wetness;\n' + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', 'vec4 windowKey = vec4(0.0);\n' + townLight)
      .replace('#include <normal_fragment_maps>', /* glsl */ `
        #include <normal_fragment_maps>
        bool velvet = grainType == ${Finish.Yarn};
        bool powder = grainType == ${Finish.Snow};
        bool felt = grainType == ${Finish.Felt};
        bool puff = grainType == ${Finish.Fluff};
        float rim = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
        vec2 st = clothUv * (velvet ? 4.1 : puff ? 8.0 : 2.8);
        vec2 dx = dFdx(st), dy = dFdy(st);
        vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition);
        vec4 field = vec4(0.5);
        if (powder || velvet || felt || puff || grainType == ${Finish.Bark}) {
          field = velvet ? textureGrad(stitch, st, dx * 1.4, dy * 1.4) : grainType == ${Finish.Bark}
            ? textureGrad(wood, st, dx, dy) : textureGrad(crust, st, dx, dy);
          vec3 a = cross(py,normal), b = cross(normal,px);
          vec3 T = a * dx.x + b * dy.x, B = a * dx.y + b * dy.y;
          vec2 slope = (field.rg * 2.0 - 1.0) * (velvet ? 0.64 : puff ? 2.5 : felt ? 0.24 : 0.83);
          normal = normalize(normal + T * inversesqrt(max(1.e-19,dot(T,T))) * slope.x
            + B * inversesqrt(max(1.e-19,dot(B,B))) * slope.y);
          diffuseColor.rgb *= field.b * (velvet ? 2.19 : 1.7);
          roughnessFactor = clamp(roughnessFactor + field.a - 0.75, 0.4, 1.0);
          #ifdef MELTABLE
            if (powder && wetness > 0.0) {
              normal = normalize(mix(normal, nonPerturbedNormal, 0.95 * wetness));
              diffuseColor.rgb *= mix(1.0, 0.88 / max(field.b * 1.7, 0.5), wetness);
              roughnessFactor = mix(roughnessFactor, 0.16, sqrt(wetness));
            }
          #endif
        } else if (grainType == ${Finish.Glass}) {
          roughnessFactor = 0.116;
        } else if (grainType == ${Finish.Coal} || grainType == ${Finish.Brass}) {
          roughnessFactor = 0.37;
        }
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        vec3 dye = diffuseColor.rgb;
        // Warm scatter from direct lamps, fading out under blue moonlight.
        vec3 direct = reflectedLight.directDiffuse;
        float warmth = max(0.0, direct.r - 0.56 * direct.b);
        outgoingLight += vec3(1.0, 0.75, 0.31) * min(0.17, warmth * 0.36) * dye;
        // Wrap the key over the cheeks, with a little reflected light
        // from the snow on the opposite side. Let direct light take over.
        float nearby = smoothstep(0.025, 0.94, windowKey.w);
        vec3 key = windowKey.xyz / max(length(windowKey.xyz), 0.12 * windowKey.w + 0.0001);
        float wrap = clamp(0.48 + 0.66 * dot(nonPerturbedNormal, key), 0.0, 1.0);
        float softKey = 0.05 + 0.95 * wrap * wrap;
        if (powder) softKey += cheekLight * (0.13 + 0.56 * wrap + 0.12 * rim);
        outgoingLight += vec3(0.36, 0.217, 0.074) * dye * softKey * nearby / (1.0 + 5.0 * warmth);
        if (powder) {
          float sole = smoothstep(0.0, 0.15, clothUv.y);
          vec3 bounce = vec3(0.044, 0.067, 0.125) * (0.72 + 0.51 * nearby + 0.42 * cheekLight);
          bounce += vec3(0.13, 0.25, 0.42) * rim * rim * rim;
          if (hearth.w > 0.0) {
            bounce = vec3(0.153, 0.139, 0.152) * (0.76 + 0.5 * cheekLight)
              + vec3(0.58, 0.39, 0.18) * rim * rim * rim;
            vec3 fire = (viewMatrix * hearth).xyz + vViewPosition;
            float edge = max(0.0, dot(nonPerturbedNormal, normalize(fire)) + rim - 0.5);
            bounce += vec3(1.0, 0.55, 0.18) * edge * edge / (1.3 + dot(fire, fire));
          }
          outgoingLight += dye * bounce;
          outgoingLight.r += max(0.0, dye.r - dye.g) * (0.18 + 0.19 * nearby);
          outgoingLight *= mix(vec3(0.55, 0.63, 0.74), vec3(1.0), sole);
          #ifdef MELTABLE
            // Thin melting snow transmits a little of the key on the far
            // side. Keep a solid depth surface behind the glassy film.
            if (wetness > 0.0) {
              float through = max(0.0, -dot(normal, key)) * nearby;
              vec3 film = vec3(0.042, 0.143, 0.214) * (0.36 + rim)
                + vec3(0.35, 0.21, 0.085) * through;
              vec3 reflection = reflect(-normalize(vViewPosition), normal);
              float glint = max(0.0, dot(reflection, normalize(vec3(-0.87, 0.27, -0.13))));
              vec3 spec = reflectedLight.directSpecular;
              film += 0.56 * (vec3(max(spec.r, spec.b)) - spec);
              float edge = smoothstep(0.45, 0.98, rim);
              film += vec3(0.85, 0.96, 1.0) * (pow(glint, 92.0) + edge * 0.52);
              film += vec3(0.27, 0.31, 0.35) * smoothstep(0.965, 0.995, reflection.x) * (1.0 - cheekLight);
              outgoingLight += wetness * film * (0.36 + 0.64 * sole);
            }
          #endif
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          outgoingLight *= min(1.0, 1.3 / max(peak, 0.001));
        } else if (velvet || puff || felt) {
          outgoingLight += (dye * (puff ? 0.38 : 0.157) + (0.038 + dye * 0.52) * rim * rim)
            * (0.39 + 0.61 * nearby);
        } else if (grainType == ${Finish.Glint}) {
          outgoingLight += dye * 1.35;
        } else if (grainType == ${Finish.Glow}) {
          vec2 pane = vec2(fract(clothUv.x), clothUv.y) * 2.0 - 1.0;
          float border = max(abs(pane.x), abs(pane.y));
          pane.x *= 1.65 + 0.55 * pane.y;
          pane.y += 0.11;
          float core = exp2(-7.2 * dot(pane, pane));
          outgoingLight = vec3(0.19, 0.045, 0.008) + vec3(1.52, 0.63, 0.06)
            * (1.0 - smoothstep(0.22, 1.04, border)) + vec3(5.7, 5.4, 3.82) * core;
        } else if (grainType == ${Finish.Glass}) {
          outgoingLight += vec3(0.035,0.042,0.08) * smoothstep(0.08,0.9,-normal.y) + 0.03 * rim;
        } else {
          outgoingLight += dye * (grainType == ${Finish.Carrot} ? 0.41 : 0.155);
        }
        #include <opaque_fragment>
      `);
  };
  return {
    material, wetness,
    dispose() {
      material.dispose();
      if (!tiles) {
        snow.dispose();
        knit.dispose();
        wood.dispose();
      }
    },
  };
}
