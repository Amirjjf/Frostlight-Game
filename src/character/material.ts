import { MeshStandardMaterial, ShaderChunk, Uniform } from 'three';
import type { MaterialLibrary } from '../contracts';
import { WinterMaterials } from '../render/materials';
import { createTile } from '../render/tiles';
import { Finish } from './sculpt';

// Keep the direction of lamplight beyond the hard range of the street
// lights. Blend near ties and follow slot fades so the key never flips.
const townLight = ShaderChunk.lights_fragment_begin.replace(
  'getPointLightInfo( pointLight, geometryPosition, directLight );',
  /* glsl */ `$&
    {
      vec3 delta = pointLight.position - geometryPosition;
      float weight = pointLight.color.r / (5.0 + dot(delta, delta));
      windowKey += vec4(directLight.direction, 1.0) * weight * weight;
    }
  `,
);

// One PBR program per cast. Local metre UVs keep the snow and yarn locked
// to the skin. Reuse the renderer's packed normals, dye and gloss tiles.
export function makeMaterial(library: MaterialLibrary) {
  const tiles = library instanceof WinterMaterials ? library : null;
  const snow = tiles?.tile('snow') ?? createTile('snow');
  const knit = tiles?.tile('knit') ?? createTile('knit');
  const wood = tiles?.tile('bark') ?? createTile('bark');
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.81 });
  material.name = 'Snowfolk';
  material.customProgramCacheKey = () => 'frost/snowfolk';
  const varyings = 'varying vec2 clothUv; varying float cheekLight; flat varying int grainType;\n';
  material.onBeforeCompile = shader => {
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
    shader.fragmentShader = varyings + 'uniform sampler2D crust, stitch, wood;\n' + shader.fragmentShader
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
        vec3 key = windowKey.xyz / (windowKey.w + 0.0001);
        float wrap = clamp(0.53 + 0.56 * dot(nonPerturbedNormal, key), 0.0, 1.0);
        float softKey = 0.21 + 0.79 * wrap * wrap;
        if (powder) softKey += cheekLight * (0.25 + 0.48 * wrap + 0.28 * rim);
        outgoingLight += vec3(0.32, 0.202, 0.079) * dye * softKey / (1.0 + 5.0 * warmth);
        if (powder) {
          outgoingLight += dye * (vec3(0.078, 0.104, 0.164) + vec3(0.18, 0.31, 0.46) * rim * rim);
          outgoingLight.r += max(0.0, dye.r - dye.g) * 0.32;
          float peak = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));
          outgoingLight *= min(1.0, 1.3 / max(peak, 0.001));
        } else if (velvet || puff || felt) {
          outgoingLight += dye * (puff ? 0.38 : 0.157) + (0.038 + dye * 0.52) * rim * rim;
        } else if (grainType == ${Finish.Glint} || grainType == ${Finish.Glow}) {
          outgoingLight += dye * (grainType == ${Finish.Glow} ? 3.4 : 1.35);
        } else if (grainType == ${Finish.Glass}) {
          outgoingLight += vec3(0.035,0.042,0.08) * smoothstep(0.08,0.9,-normal.y) + 0.03 * rim;
        } else {
          outgoingLight += dye * (grainType == ${Finish.Carrot} ? 0.41 : 0.155);
        }
        #include <opaque_fragment>
      `);
  };
  return {
    material,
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
