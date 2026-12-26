import { FrontSide, InstancedMesh, MeshStandardMaterial, ShaderChunk, Uniform, Vector2, Vector4, type Material, type Object3D, type Texture } from 'three';
import { withFire } from './moon';
import type { DistrictId, MaterialLibrary, SurfaceId, SurfaceOptions } from '../contracts';
import { bulb, emitterHeader, room, shop } from './emitters';
import { createDistricts, districts } from './restoration';
import { surfaceDetail, surfaceHeader, surfaceLight, surfaceProgram } from './surfaceShader';
import { createTile, finishes } from './tiles';
import { sparkMaterial } from './sparks';
import { SnowTrail } from './trail';

const varyings = /* glsl */ `
  varying vec2 frostUv;
  varying vec3 frostPosition;
  varying vec3 frostAnchor;
  flat varying float isFixture;
`;

// Skip GGX for the many pooled lights that cannot reach the fragment.
// A display spill represents an entire window. It has no sharp specular core.
// Every CityLights slot uses inverse-square falloff with a finite range.
// Snowfolk also need the direction of warm windows just beyond the cutoff.
export function pointInfo(windowKey = false) {
  return /* glsl */ `
  {
    vec3 delta = pointLight.position - geometryPosition;
    float d2 = dot(delta, delta);
    float limit2 = pointLight.distance * pointLight.distance;
    ${windowKey ? `
      // Reuse the squared distance for the softer portrait key, including
      // backlights. It fades with each slot's actual intensity.
      if (d2 < 1.16 * max(0.01, limit2)) {
        float weight = max(0.0, pointLight.color.r - pointLight.color.b)
          * (1.0 - smoothstep(0.24, 1.16, d2 / max(0.01, limit2))) / (5.0 + d2);
        windowKey += vec4(normalize(delta), 1.0) * weight * weight;
      }
    ` : ''}
    directLight.visible = d2 < limit2 && dot(geometryNormal, delta) > 0.0;
    if (directLight.visible) {
      float f = d2 / limit2;
      float taper = 1.0 - f * f;
      directLight.direction = delta * inversesqrt(max(d2, 1.e-8));
      directLight.color = pointLight.color * (taper * taper / max(d2, 0.01));
    } else {
      directLight.color = vec3(0.0);
    }
  }
`;
}

const lighting = ShaderChunk.lights_fragment_begin.replace(
  /getPointLightInfo\([^;]+;[\s\S]*?RE_Direct\([^;]+;/,
  block => block.replace(/RE_Direct\([^;]+;/, call => `
    if (directLight.visible) {
      #ifdef SNOW_LIGHT
        vec3 beforeLamp = reflectedLight.directDiffuse;
      #endif
      // Use the material's base roughness. The perturbed value would
      // alternate between lighting models across individual wood fibres.
      #ifndef DIFFUSE_LAMPS
      if (pointLight.distance != 5.5 && roughness <= 0.62) {
        ${call}
      } else
      #endif
      {
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseContribution)
          * directLight.color * saturate(dot(geometryNormal, directLight.direction))
          / (pointLight.distance == 5.5 ? 1.0 + 0.045 * directLight.color.r : 1.04);
      }
      #ifdef SNOW_LIGHT
        // Only grade amber sources. Even a very weak coloured light
        // overlapping a much stronger lantern keeps its own RGB.
        if (pointLight.color.g > 0.21 * pointLight.color.r &&
            pointLight.color.g < pointLight.color.r && pointLight.color.b < pointLight.color.g) {
          // Feather each pool before adding it. Two distant lamps shouldn't
          // turn the blue space between them into a third golden centre.
          vec3 toLamp = pointLight.position - geometryPosition;
          float rise = dot(toLamp, viewMatrix[1].xyz);
          float sideways2 = max(dot(toLamp, toLamp) - rise * rise, 0.0);
          float pool = 1.0 - 0.84 * smoothstep(0.35, 14.0, sideways2);
          vec3 amber = reflectedLight.directDiffuse - beforeLamp;
          reflectedLight.directDiffuse = beforeLamp + amber * pool;
          lantern += amber * pool;
        }
      #endif
    }
  `),
).replace('getPointLightInfo( pointLight, geometryPosition, directLight );', pointInfo());
const roomLighting = withFire(lighting);

function patch(material: MeshStandardMaterial, key: string, uniforms: Record<string, Uniform>,
  header: string, detail: string, finish = '') {
  material.customProgramCacheKey = () => 'frost/' + key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    const glass = key === 'glass' ? 'flat varying float silvered;\n' : '';
    shader.vertexShader = varyings + glass + shader.vertexShader.replace('#include <project_vertex>', `
      ${key === 'cobble' ? `
        #ifdef USE_INSTANCING
          // Once a gap is subpixel, let the continuous slush sheet take
          // over. Keep the whole stone together, including on the last LOD.
          float distanceToStone = length((modelViewMatrix * instanceMatrix[3]).xyz);
          transformed.y -= 0.065 * smoothstep(11.0, 18.0, distanceToStone);
          if (distanceToStone > 18.0) transformed = vec3(0.0, -0.065, 0.0);
        #endif
      ` : ''}
      #include <project_vertex>
      ${key === 'glass' ? `
        silvered = 0.0;
        #if defined(USE_INSTANCING_COLOR) && defined(USE_COLOR)
          // On two-tone ornaments only clear glass takes the instance tint.
          vec2 anchor = (modelMatrix * instanceMatrix[3]).xz;
          if (dot(anchor, anchor) < 70.0) {
            silvered = 1.0;
            if (color.b < color.r) vColor.rgb = color.rgb;
          }
        #endif
      ` : ''}
      frostUv = uv;
      frostPosition = cameraPosition + (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;
      #ifdef USE_INSTANCING
        isFixture = 0.0;
        frostAnchor = (modelMatrix * instanceMatrix[3]).xyz;
      #else
        isFixture = 1.0;
        frostAnchor = modelMatrix[3].xyz;
        if (length(transformed) > 0.7) frostAnchor = frostPosition;
      #endif
    `);
    // Leave the large street surfaces on their original outdoor path.
    const street = key === 'snow' || key === 'cobble' || key === 'ice';
    shader.fragmentShader = varyings + glass + (street ? '' : 'uniform vec4 hearth;\n') + header + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', street ? lighting : roomLighting)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + detail)
      .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>');
  };
  return material;
}

const treeCentre = [0, 7, 0] as const;

export class WinterMaterials implements MaterialLibrary {
  environment?: Texture;
  readonly trail = new SnowTrail();
  readonly hearth = new Uniform(new Vector4(0, 0, 0, 0));
  readonly ground = new Uniform<Texture | null>(null);
  readonly bulbReflections = new Uniform<Texture | null>(null);
  readonly groundCentre = new Uniform(new Vector2());
  readonly treeLight = new Uniform(0);
  readonly seconds = new Uniform(0);
  /** Height of the drawing buffer, for lights that are drawn as points. */
  readonly screen = new Uniform(1080);
  private readonly permanent = new Uniform<Texture | null>(null);
  private readonly waves = createDistricts();
  private readonly cache = new Map<string, MeshStandardMaterial>();
  private readonly sparkCache = new Map<string, Material>();
  private readonly tiles = new Map<SurfaceId, Texture>();

  connect(waves: ReturnType<typeof createDistricts>, permanent: Texture) {
    this.permanent.value = permanent;
    for (const id of districts) this.waves[id].value = waves[id].value;
  }

  update(time: number, showTree = true) {
    this.seconds.value = time;
    this.treeLight.value = showTree ? this.waves.square.value.at(treeCentre) : -1;
    // Shared with the snowfolk. Positive w denotes the indoor fire,
    // negative w the strength of the broad outdoor source.
    if (this.hearth.value.w <= 0) this.hearth.value.set(0, treeCentre[1], 0, showTree ? -0.54 - 0.46 * this.treeLight.value : 0);
  }

  tile(id: SurfaceId) {
    const texture = this.tiles.get(id) ?? createTile(id);
    this.tiles.set(id, texture);
    return texture;
  }

  // Three keeps the most recent instancing flags on each material. Give
  // each layout its own slot so ordinary meshes and coloured instances
  // don't repeatedly rebuild program parameters during draw submission.
  separateInstances(root: Object3D) {
    root.traverse(mesh => {
      if (!(mesh instanceof InstancedMesh)) return;
      const base = mesh.material;
      if (!(base instanceof MeshStandardMaterial) || this.cache.get(base.name) !== base) return;
      const key = base.name + (mesh.instanceColor ? '/tinted' : '/instances');
      let variant = this.cache.get(key);
      if (!variant) {
        variant = base.clone();
        variant.defines = { ...base.defines };
        // clone() omits the hooks which install our shared uniforms.
        variant.onBeforeCompile = base.onBeforeCompile;
        variant.customProgramCacheKey = base.customProgramCacheKey;
        this.cache.set(key, variant);
      }
      mesh.material = variant;
    });
  }

  surface(id: SurfaceId, options?: SurfaceOptions) {
    const [base, roughness, metalness, rate] = finishes[id];
    const colour = options?.color ?? base, vertexColors = options?.vertexColors ?? false;
    const scale = options?.scale ?? rate;
    const key = [id, colour, scale, vertexColors].join('/');
    const existing = this.cache.get(key);
    if (existing) return existing;
    const texture = this.tile(id);
    const material = new MeshStandardMaterial({ color: colour, vertexColors, roughness, metalness });
    // Snow volumes overlap the ground and one another. Back-face shadows
    // leave a bright gap wherever the lower shell cuts through a receiver.
    if (id === 'snow' || id === 'snowPacked') {
      material.shadowSide = FrontSide;
      material.defines = { ...material.defines, SNOW_LIGHT: 1 };
    }
    if (id === 'cloth') material.defines = { ...material.defines, CLOTH_WEAVE: 1 };
    if (id === 'cobble') material.defines = { ...material.defines, SNOW_LIGHT: 1 };
    material.name = key;
    const program = surfaceProgram(id);
    // Every finish in these programs already takes the rough branch.
    // Leave the eight unrolled specular paths out of the shader entirely.
    if (program === 'snow' || program === 'fabric' || program === 'stone') {
      material.defines = { ...material.defines, DIFFUSE_LAMPS: 1 };
    }
    patch(material, program, {
      hearth: this.hearth, finishTile: new Uniform(texture), tileRate: new Uniform(scale), treeLight: this.treeLight,
      groundField: this.ground, groundCentre: this.groundCentre, bulbReflections: this.bulbReflections,
      tracks: new Uniform(this.trail.texture), tracksCentre: new Uniform(this.trail.centre), showTracks: this.trail.visible,
    }, surfaceHeader, surfaceDetail(program), surfaceLight(program));
    this.cache.set(key, material);
    return material;
  }

  glow(color: string, district: DistrictId, options?: { intensity?: number; twinkle?: number }) {
    return this.emitter(color, district, options?.intensity ?? 5.2, options?.twinkle ?? 0.24, null);
  }

  window(district: DistrictId, variant: number) {
    return this.emitter('#6484ad', district, 4.1, 0.17, variant);
  }

  sparks(district: DistrictId, options?: { dormant?: number; intensity?: number }) {
    const dormant = options?.dormant ?? 0.6, intensity = options?.intensity ?? 3.2;
    const key = [district, dormant, intensity].join('/');
    const existing = this.sparkCache.get(key);
    if (existing) return existing;
    const material = sparkMaterial({
      district: this.waves[district], permanent: this.permanent, seconds: this.seconds, screen: this.screen,
    }, dormant, intensity);
    this.sparkCache.set(key, material);
    return material;
  }

  private emitter(color: string, district: DistrictId, intensity: number, twinkle: number, variant: number | null) {
    const kind = variant === null ? 'bulb' : variant === 4 ? 'shop' : 'window';
    const key = [kind, district, color, intensity, twinkle, variant].join('/');
    const existing = this.cache.get(key);
    if (existing) return existing;
    const material = new MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.14 });
    material.name = key;
    if (variant === null && color === '#ffb65c') material.defines = { ...material.defines, AMBER_GLASS: 1 };
    patch(material, kind, {
      hearth: this.hearth, treeLight: this.treeLight,
      district: this.waves[district], permanent: this.permanent, seconds: this.seconds, strength: new Uniform(intensity),
      twinkle: new Uniform(twinkle), variant: new Uniform(variant ?? 0),
    }, emitterHeader, variant === null ? bulb : variant === 4 ? shop : room, `
      // Glass is backlit. Keep a cool sky reflection at grazing angles
      // without eight additional GGX highlights washing out the dye.
      float edgeLight = 1.0 - abs(dot(nonPerturbedNormal, normalize(vViewPosition)));
      outgoingLight = totalEmissiveRadiance + diffuseColor.rgb * 0.13
        + vec3(0.012, 0.029, 0.068) * edgeLight * edgeLight;
    `);
    this.cache.set(key, material);
    return material;
  }

  dispose() {
    this.environment?.dispose();
    this.trail.texture.dispose();
    for (const texture of this.tiles.values()) texture.dispose();
    for (const material of this.cache.values()) material.dispose();
    for (const material of this.sparkCache.values()) material.dispose();
    this.sparkCache.clear();
    this.tiles.clear();
    this.cache.clear();
  }
}
