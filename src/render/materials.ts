import { FrontSide, MeshStandardMaterial, Uniform, type Texture } from 'three';
import type { DistrictId, MaterialLibrary, SurfaceId, SurfaceOptions } from '../contracts';
import { bulb, emitterHeader, room } from './emitters';
import { createDistricts, districts } from './restoration';
import { surfaceDetail, surfaceHeader, surfaceLight } from './surfaceShader';
import { createTile, finishes } from './tiles';

const varyings = /* glsl */ `
  varying vec2 frostUv;
  varying vec3 frostPosition;
  varying vec3 frostAnchor;
`;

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
        frostAnchor = (modelMatrix * instanceMatrix[3]).xyz;
      #else
        frostAnchor = modelMatrix[3].xyz;
        if (length(transformed) > 0.7) frostAnchor = frostPosition;
      #endif
    `);
    shader.fragmentShader = varyings + header + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + detail)
      .replace('#include <opaque_fragment>', finish + '\n#include <opaque_fragment>');
  };
  return material;
}

export class WinterMaterials implements MaterialLibrary {
  readonly seconds = new Uniform(0);
  private readonly permanent = new Uniform<Texture | null>(null);
  private readonly waves = createDistricts();
  private readonly cache = new Map<string, MeshStandardMaterial>();
  private readonly tiles = new Map<SurfaceId, Texture>();

  connect(waves: ReturnType<typeof createDistricts>, permanent: Texture) {
    this.permanent.value = permanent;
    for (const id of districts) this.waves[id].value = waves[id].value;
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
    material.name = key;
    patch(material, id, { finishTile: new Uniform(texture), tileRate: new Uniform(scale) },
      surfaceHeader, surfaceDetail(id), surfaceLight(id));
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
    const kind = variant === null ? 'bulb' : 'window';
    const key = [kind, district, color, intensity, twinkle, variant].join('/');
    const existing = this.cache.get(key);
    if (existing) return existing;
    const material = new MeshStandardMaterial({ color, roughness: 0.22, metalness: 0.14 });
    material.name = key;
    patch(material, kind, {
      district: this.waves[district], permanent: this.permanent, seconds: this.seconds, strength: new Uniform(intensity),
      twinkle: new Uniform(twinkle), variant: new Uniform(variant ?? 0),
    }, emitterHeader, variant === null ? bulb : room);
    this.cache.set(key, material);
    return material;
  }

  dispose() {
    for (const texture of this.tiles.values()) texture.dispose();
    for (const material of this.cache.values()) material.dispose();
    this.tiles.clear();
    this.cache.clear();
  }
}
