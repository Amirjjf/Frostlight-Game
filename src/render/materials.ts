import { FrontSide, MeshStandardMaterial, ShaderChunk, Uniform, type Texture } from 'three';
import type { DistrictId, MaterialLibrary, SurfaceId, SurfaceOptions } from '../contracts';
import { bulb, emitterHeader, room, shop } from './emitters';
import { createDistricts, districts } from './restoration';
import { surfaceDetail, surfaceHeader, surfaceLight } from './surfaceShader';
import { createTile, finishes } from './tiles';
import { SnowTrail } from './trail';

const varyings = /* glsl */ `
  varying vec2 frostUv;
  varying vec3 frostPosition;
  varying vec3 frostAnchor;
  flat varying float isFixture;
`;

// Skip GGX for the many pooled lights that cannot reach the fragment.
// A display spill represents an entire window. It has no sharp specular core.
const lighting = ShaderChunk.lights_fragment_begin.replace(
  /getPointLightInfo\([^;]+;[\s\S]*?RE_Direct\([^;]+;/,
  block => block.replace(/RE_Direct\([^;]+;/, call => `
    if (directLight.visible) {
      if (pointLight.distance == 5.5) {
        reflectedLight.directDiffuse += BRDF_Lambert(material.diffuseContribution)
          * directLight.color * saturate(dot(geometryNormal, directLight.direction))
          / (1.0 + 0.045 * directLight.color.r);
      } else {
        ${call}
      }
    }
  `),
);

function patch(material: MeshStandardMaterial, key: string, uniforms: Record<string, Uniform>,
  header: string, detail: string, finish = '') {
  material.customProgramCacheKey = () => 'frost/' + key;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = varyings + shader.vertexShader.replace('#include <project_vertex>', `
      #include <project_vertex>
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
    shader.fragmentShader = varyings + header + shader.fragmentShader
      .replace('#include <lights_fragment_begin>', lighting)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + detail)
      .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>');
  };
  return material;
}

const treeCentre = [0, 7, 0] as const;

export class WinterMaterials implements MaterialLibrary {
  readonly trail = new SnowTrail();
  readonly treeLight = new Uniform(0);
  readonly seconds = new Uniform(0);
  private readonly permanent = new Uniform<Texture | null>(null);
  private readonly waves = createDistricts();
  private readonly cache = new Map<string, MeshStandardMaterial>();
  private readonly tiles = new Map<SurfaceId, Texture>();

  connect(waves: ReturnType<typeof createDistricts>, permanent: Texture) {
    this.permanent.value = permanent;
    for (const id of districts) this.waves[id].value = waves[id].value;
  }

  update(time: number) {
    this.seconds.value = time;
    this.treeLight.value = this.waves.square.value.at(treeCentre);
  }

  tile(id: SurfaceId) {
    const texture = this.tiles.get(id) ?? createTile(id);
    this.tiles.set(id, texture);
    return texture;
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
    if (id === 'snow' || id === 'snowPacked') material.shadowSide = FrontSide;
    if (id === 'cloth') material.defines = { ...material.defines, CLOTH_WEAVE: 1 };
    material.name = key;
    patch(material, id, {
      finishTile: new Uniform(texture), tileRate: new Uniform(scale), treeLight: this.treeLight,
      tracks: new Uniform(this.trail.texture), tracksCentre: new Uniform(this.trail.centre), showTracks: this.trail.visible,
    }, surfaceHeader, surfaceDetail(id), surfaceLight(id));
    this.cache.set(key, material);
    return material;
  }

  glow(color: string, district: DistrictId, options?: { intensity?: number; twinkle?: number }) {
    return this.emitter(color, district, options?.intensity ?? 5.2, options?.twinkle ?? 0.24, null);
  }

  window(district: DistrictId, variant: number) {
    return this.emitter('#6484ad', district, 4.1, 0.17, variant);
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
      treeLight: this.treeLight,
      district: this.waves[district], permanent: this.permanent, seconds: this.seconds, strength: new Uniform(intensity),
      twinkle: new Uniform(twinkle), variant: new Uniform(variant ?? 0),
    }, emitterHeader, variant === null ? bulb : variant === 4 ? shop : room);
    this.cache.set(key, material);
    return material;
  }

  dispose() {
    this.trail.texture.dispose();
    for (const texture of this.tiles.values()) texture.dispose();
    for (const material of this.cache.values()) material.dispose();
    this.tiles.clear();
    this.cache.clear();
  }
}
