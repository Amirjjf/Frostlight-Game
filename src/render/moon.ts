import {
  DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping, HalfFloatType,
  HemisphereLight, LinearFilter, LinearSRGBColorSpace, RGBAFormat, Vector3, type Scene, type Texture,
} from 'three';
import type { Preset } from './presets';

// Keep the disc's north-west bearing. Raise the effective key to 33°
// so the street still gets moonlight over the pitched roofs.
export const moonAxis = new Vector3(-0.438, 0.63, -0.863).normalize();

// A small HDR panorama, prefiltered by Three's PMREM cache on first use.
// Broken rows of amber windows keep curved metal readable from either side.
export function panorama() {
  const width = 512, height = width / 2;
  const pixels = new Uint16Array(width * height * 4);
  for (let j = 0; j < height; j++) {
    const y = Math.sin(((j + 0.5) / height - 0.5) * Math.PI);
    const r = Math.sqrt(1 - y * y);
    const sky = y < 0 ? 0.24 : 0.09 + 0.12 * (1 - y);
    for (let i = 0; i < width; i++) {
      const u = (i + 0.5) / width;
      const theta = (u - 0.5) * Math.PI * 2;
      const dot = -0.438 * r * Math.cos(theta) + 0.252 * y - 0.863 * r * Math.sin(theta);
      const moon = 13 * Math.max(0, 1 - (1 - dot) * 470);
      const bay = Math.floor(u * 64);
      const row = y > 0.18 ? 1 : 0;
      const light = y > 0.036 && y < 0.31 && Math.abs(y - 0.18) > 0.036
        && (u * 64) % 1 < 0.54 && (bay * 13 + row * 7) % 19 < 8 ? 3.2 : 0;
      const k = (j * width + i) * 4;
      pixels[k] = DataUtils.toHalfFloat(sky * 0.49 + moon * 0.78 + light);
      pixels[k + 1] = DataUtils.toHalfFloat(sky * 0.66 + moon * 0.88 + light * 0.45);
      pixels[k + 2] = DataUtils.toHalfFloat(sky + moon + light * 0.135);
      pixels[k + 3] = DataUtils.toHalfFloat(1);
    }
  }
  const map = new DataTexture(pixels, width, height, RGBAFormat, HalfFloatType);
  map.mapping = EquirectangularReflectionMapping;
  map.colorSpace = LinearSRGBColorSpace;
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function createMoon(scene: Scene, sharedEnvironment?: Texture) {
  const previous = scene.environment;
  const previousIntensity = scene.environmentIntensity;
  const environment = sharedEnvironment ?? panorama();
  scene.environment = environment;
  scene.environmentIntensity = 0.16;
  const fill = new HemisphereLight('#99b7ff', '#7087d4', 0.16);
  const moon = new DirectionalLight('#a2c2ff', 0.74);
  moon.name = 'Winter moon';
  moon.castShadow = true;
  scene.add(moon, moon.target, fill);
  let span = 0;
  const shadow = moon.shadow;
  shadow.bias = -0.00013;
  shadow.normalBias = 0.037;
  shadow.radius = 2;
  shadow.autoUpdate = false;
  const axis = moonAxis;
  const right = new Vector3().crossVectors(moon.up, axis).normalize();
  const up = new Vector3().crossVectors(axis, right);
  const snapped = new Vector3();
  const focus = new Vector3();
  const square = new Vector3(0, 5, 0);
  return {
    configure(preset: Preset) {
      if (shadow.mapSize.x !== preset.shadowSize) {
        shadow.map?.dispose();
        shadow.map = null;
        shadow.mapSize.setScalar(preset.shadowSize);
      }
      shadow.needsUpdate = true;
    },
    follow(centre: Vector3) {
      // One fixed grid covers the entire plaza, including the tree crown
      // and the far end of its shadow even from a camera at the perimeter.
      const plaza = centre.x * centre.x + centre.z * centre.z < 34 * 34;
      if (plaza) centre = square;
      const width = plaza ? 78 : 48;
      if (width !== span) {
        span = width;
        Object.assign(shadow.camera, {
          left: -span / 2, right: span / 2, top: span / 2, bottom: -span / 2, near: 0.5, far: 124,
        });
        shadow.camera.updateProjectionMatrix();
        shadow.needsUpdate = true;
      }
      // Static architecture only. Keep the same texel grid until we leave
      // the inner 3 m, so a walk down the street needs very few redraws.
      if (centre.distanceToSquared(focus) < 9 && !shadow.needsUpdate) return;
      focus.copy(centre);
      const texel = span / shadow.mapSize.x;
      // Quantise all three light-space coordinates, including depth.
      snapped.copy(right).multiplyScalar(Math.round(centre.dot(right) / texel) * texel)
        .addScaledVector(up, Math.round(centre.dot(up) / texel) * texel)
        .addScaledVector(axis, Math.round(centre.dot(axis) / texel) * texel);
      if (!moon.target.position.equals(snapped)) shadow.needsUpdate = true;
      moon.target.position.copy(snapped);
      moon.position.copy(snapped).addScaledVector(axis, 64);
    },
    dispose() {
      scene.remove(moon, moon.target, fill);
      moon.dispose();
      fill.dispose();
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      if (!sharedEnvironment) environment.dispose();
    },
  };
}
