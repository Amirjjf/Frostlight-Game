import {
  DataTexture, DataUtils, DirectionalLight, EquirectangularReflectionMapping, HalfFloatType,
  HemisphereLight, LinearFilter, LinearSRGBColorSpace, PerspectiveCamera, RGBAFormat, Vector3,
  type LightShadow, type Scene, type Texture,
} from 'three';
import type { InteriorBuild } from '../contracts';
import type { Preset } from './presets';

// Keep the disc's north-west bearing. Raise the effective key to 33°
// so the street still gets moonlight over the pitched roofs.
export const moonAxis = new Vector3(-0.438, 0.63, -0.863).normalize();
const firePower = 6.35;

// Keep one light layout and one PCF sampler. Inside, project the map from the
// hearth and use a finite, radial source instead of parallel rays. The small
// soft core bounds irradiance even when Pip leans against the fireguard.
export function withFire(source: string) {
  return source.replace('getDirectionalLightInfo( directionalLight, directLight );', /* glsl */ `$&
    if (hearth.w > 0.0) {
      vec3 toFire = (viewMatrix * hearth).xyz - geometryPosition;
      float d2 = dot(toFire, toFire);
      directLight.direction = toFire * inversesqrt(max(d2, 0.0001));
      directLight.color *= (1.0 - smoothstep(25.0, 60.0, d2)) / (0.65 + d2);
    } else {
      // The many boughs form one broad source above the plaza. Keep a
      // little wrap on turned faces, and let the opposite street go blue.
      vec3 toTree = (viewMatrix * vec4(hearth.xyz, 1.0)).xyz - geometryPosition;
      float d2 = dot(toTree, toTree);
      float facing = saturate(0.32 + dot(geometryNormal, toTree) * inversesqrt(max(d2, 1.0)));
      float reach = (1.0 - smoothstep(820.0, 1850.0, d2)) / (1.0 + 0.0032 * d2);
      // Snow under the canopy also lights the outward faces of the pickets.
      float bounce = 0.23 * (1.0 - smoothstep(90.0, 275.0, d2));
      reflectedLight.directDiffuse += material.diffuseContribution * vec3(1.02, 0.53, 0.16)
        * (-hearth.w * reach * (0.11 + 0.89 * facing + bounce));
    }
  `);
}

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
  const outsideLens = shadow.camera;
  const fireLens = new PerspectiveCamera(133, 1, 0.12, 12);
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
    setInterior(room: InteriorBuild | null, shadows: boolean) {
      const indoors = room !== null;
      scene.environmentIntensity = indoors ? 0 : 0.16;
      fill.color.set(indoors ? '#ffdcc5' : '#99b7ff');
      fill.groundColor.set(indoors ? '#b6755c' : '#7087d4');
      fill.intensity = indoors ? 0.255 : 0.16;
      moon.color.set(indoors ? '#ffaf56' : '#a2c2ff');
      moon.intensity = indoors ? firePower : 0.74;
      // LightShadow projects either camera through the same homogeneous matrix.
      const projection: LightShadow = shadow;
      projection.camera = indoors ? fireLens : outsideLens;
      shadow.autoUpdate = indoors && shadows;
      shadow.needsUpdate = !indoors || shadows || !shadow.map;
      shadow.intensity = indoors ? (shadows ? 0.86 : 0) : 1;
      shadow.bias = indoors ? -0.00042 : -0.00013;
      shadow.normalBias = indoors ? 0.014 : 0.037;
      shadow.radius = indoors ? shadow.mapSize.x * 0.0058 : 2;
      if (room) {
        const dx = room.entry[0] - room.fire[0], dz = room.entry[2] - room.fire[2];
        // Stand just clear of the arch, centred above the grate.
        moon.position.fromArray(room.fire);
        moon.position.y += 0.32;
        if (Math.abs(dx) > Math.abs(dz)) moon.position.x += Math.sign(dx) * 0.32;
        else moon.position.z += Math.sign(dz) * 0.32;
        moon.target.position.fromArray(room.entry);
        moon.target.position.y = 0.64;
      }
    },
    get position() { return moon.position; },
    get updatingShadow() { return shadow.autoUpdate || shadow.needsUpdate; },
    flicker(scale: number) { moon.intensity = firePower * scale; },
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
