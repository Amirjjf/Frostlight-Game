import { ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight, MeshStandardMaterial, PCFShadowMap, type PerspectiveCamera, type Scene, WebGLRenderer } from 'three';
import type { DistrictId, GameContext, LightDirector, MaterialLibrary, Player, QualityLevel, RenderView, WorldBuild } from '../contracts';

// Placeholder rendering, replaced by task R1.
export function createRenderer(canvas: HTMLCanvasElement, _quality: QualityLevel): WebGLRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

export function createMaterials(_renderer: WebGLRenderer, _quality: QualityLevel): MaterialLibrary {
  const cache = new Map<string, MeshStandardMaterial>();
  const get = (key: string, make: () => MeshStandardMaterial) => {
    const found = cache.get(key) ?? make();
    cache.set(key, found);
    return found;
  };
  return {
    surface: (id, options) => get(`s${id}${JSON.stringify(options)}`, () =>
      new MeshStandardMaterial({ color: options?.color ?? '#dfe8f5', roughness: 0.8, vertexColors: options?.vertexColors ?? false })),
    glow: (color, _district, options) => get(`g${color}${options?.intensity}`, () =>
      new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: options?.intensity ?? 2 })),
    window: () => get('w', () => new MeshStandardMaterial({ color: '#ffb65c', emissive: '#ffb65c', emissiveIntensity: 1.2 })),
  };
}

export function createLights(scene: Scene, _camera: PerspectiveCamera, _quality: QualityLevel): LightDirector {
  const values = new Map<DistrictId, number>();
  scene.add(new HemisphereLight('#5a5fa8', '#2a3354', 1.4));
  return {
    addLamp() {},
    setRestoration: (district, value) => void values.set(district, value),
    getRestoration: (district) => values.get(district) ?? 0,
    update() {},
    dispose() {},
  };
}

export function createView({ scene, camera, renderer }: GameContext, _world: WorldBuild, player: Player): RenderView {
  scene.background = new Color('#1a1f4a');
  scene.fog = new FogExp2('#1a1f4a', 0.012);
  const moon = new DirectionalLight('#a9c0ff', 2);
  moon.castShadow = true;
  scene.add(moon, moon.target);
  return {
    update() {
      moon.target.position.copy(player.position);
      moon.position.copy(player.position).add({ x: -20, y: 40, z: -25 });
    },
    render: () => renderer.render(scene, camera),
    resize(width, height, pixelRatio) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
    },
    setQuality() {},
    dispose() {},
  };
}
