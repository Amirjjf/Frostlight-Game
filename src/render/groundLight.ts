import {
  AdditiveBlending, Camera, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, PlaneGeometry, Scene, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget,
  type Vector3, type WebGLRenderer,
} from 'three';
import type { WorldBuild } from '../contracts';
import type { CityLights, Lamp } from './lights';
import { moonAxis } from './moon';
import { reflections } from './reflections';

// Project onto the actual receiver in the surface shader. Even on banks
// and exposed stones the marks can't float, clip into the path or z-fight.
// One additive batch packs irradiance in RGB and contact density in alpha.
export function groundLight(scene: Scene, world: WorldBuild, lights: CityLights, paving: boolean) {
  const target = new WebGLRenderTarget(1280, 1280, { depthBuffer: false });
  const bulbs = paving ? reflections(world.root, lights) : null;
  const centre = new Uniform(new Vector2());
  const batch = new Scene(), camera = new Camera();
  const clear = new Color();
  const quad = new PlaneGeometry(2, 2);
  const geo = new InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  const capacity = world.colliders.length * 6 + lights.sources.length + 128;
  const rect = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const ink = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  geo.setAttribute('rect', rect);
  geo.setAttribute('ink', ink);
  const keyPower = new Uniform(0);
  const material = new ShaderMaterial({
    uniforms: { centre, keyPower }, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    transparent: true, premultipliedAlpha: true,
    vertexShader: `
      uniform vec2 centre;
      uniform float keyPower;
      attribute vec4 rect, ink;
      varying vec2 offset;
      varying vec4 pigment;
      void main() {
        offset = position.xy;
        pigment = ink;
        vec2 delta = rect.zw * offset;
        if (ink.g < 0.0) {
          // Rotate the long axis away from the casting lamp.
          delta = mat2(ink.rb, vec2(-ink.b, ink.r)) * delta;
          pigment = vec4(0.0, 0.0, 0.0, ink.a * keyPower);
        }
        gl_Position = vec4((rect.xy - centre + delta) / 48.0, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 offset;
      varying vec4 pigment;
      void main() {
        float r2 = dot(offset, offset);
        float falloff = max(0.0, exp2(-5.8 * r2) - 0.018);
        // Scatter amber before summing the lamps so a dim coloured light
        // can never be mistaken for part of a nearby gold pool.
        gl_FragColor = pigment * falloff;
        if (pigment.a < 0.0) {
          float flux = pigment.r * falloff;
          vec3 tone = mix(vec3(0.28, 0.55, 1.0), vec3(1.0, 0.69, 0.29), smoothstep(0.09, 0.34, flux));
          gl_FragColor = vec4(tone * flux * -pigment.a, 0.0);
        }
      }
    `,
  });
  const mesh = new Mesh(geo, material);
  mesh.frustumCulled = false;
  batch.add(mesh);
  let count = 0;
  function shade(x: number, z: number, radius: number, strength: number) {
    rect.setXYZW(count, x, z, radius, radius);
    ink.setXYZW(count++, 0, 0, 0, strength);
  }
  for (const body of world.colliders) {
    if (body.shape === 'mesh') continue;
    const [x, , z] = body.position;
    if (body.shape === 'cylinder') {
      if (body.radius <= 1.5) shade(x, z, body.radius * 1.85 + 0.36, 1.18);
      continue;
    }
    const [w, h, d] = body.halfSize;
    if (w > 1.25 || d > 0.65 || h > 1.5) continue;
    const c = Math.cos(body.rotationY ?? 0), s = Math.sin(body.rotationY ?? 0);
    // Narrow upright signs stand on two posts. Seats and carts have
    // four feet and softer, wider occlusion under the seat or bed.
    const sign = h > 0.9 && d < 0.26;
    if (!sign) shade(x, z, Math.max(w, d) * 1.8, 0.39);
    for (const a of [-1, 1]) for (const b of sign ? [0] : [-1, 1]) {
      const u = a * w * 0.82, v = b * d * 0.91;
      shade(x + u * c + v * s, z + v * c - u * s, sign ? 0.55 : 0.36, sign ? 0.97 : 0.82);
    }
  }
  const fixed = count;
  let cached: Lamp | null = null, staticCount = fixed;
  // Project the blockers onto the snow from just the strongest local lamp.
  // Approximate the penumbra with a stretched soft footprint, capped where
  // the lamp fades. Static blockers only need rebuilding when the key moves.
  function project(key: Lamp, x: number, z: number, radius: number, height: number) {
    const { position, range, intensity } = key.desc;
    const dx = x - position[0], dz = z - position[2], d2 = dx * dx + dz * dz;
    if (d2 < radius * radius || d2 > 0.48 * range * range) return;
    const d = Math.sqrt(d2), y = position[1];
    const reach = Math.min(d * height / Math.max(0.35, y - height), (range - d) * 0.52, 3.8);
    const opacity = Math.min(0.64, intensity * 0.44 / (d2 + y * y)) * (1 - d / range);
    const along = reach * 0.43 / d;
    rect.setXYZW(count, x + dx * along, z + dz * along, reach + radius, 1.8 * radius + 0.19 * reach);
    ink.setXYZW(count++, dx / d, -1, dz / d, opacity);
  }
  return {
    centre, texture: target.texture, reflections: bulbs?.texture ?? null,
    draw(renderer: WebGLRenderer, eye: Camera, focus: Vector3, shadows: boolean) {
      const key = shadows ? lights.key : null;
      keyPower.value = key ? key.power * key.real : 0;
      if (cached !== key) {
        cached = key;
        count = fixed;
        if (key) for (let i = 0; i < world.colliders.length; i++) {
          const body = world.colliders[i];
          if (body.shape === 'mesh') continue;
          const x = body.position[0], z = body.position[2];
          if (body.shape === 'cylinder' && body.radius <= 1.5)
            project(key, x, z, body.radius, body.halfHeight * 2);
          if (body.shape === 'box' && body.halfSize[0] <= 1.25 && body.halfSize[2] <= 0.65)
            project(key, x, z, (body.halfSize[0] + body.halfSize[2]) * 0.5, body.halfSize[1] * 2);
        }
        staticCount = count;
      }
      count = staticCount;
      // Move by whole texels so the small contact shadows never swim.
      centre.value.set(Math.round(focus.x / 0.75) * 0.75, Math.round(focus.z / 0.75) * 0.75);
      for (let i = 0; i < scene.children.length && count + 3 <= capacity; i++) {
        const actor = scene.children[i];
        if (!actor.visible || (actor.name !== 'Snowfolk' && actor.name !== 'snowpal' && actor.name !== 'Pip')) continue;
        const { x, z } = actor.position;
        const width = actor.children[0]?.scale.x ?? 1;
        if (key) project(key, x, z, 0.39 * width, 1.15 * width + actor.position.y);
        // Pip already has a depth-resolved contact and jumping moon shadow.
        if (actor.name === 'Pip') continue;
        shade(x, z, 1.07 * width, 1.22);
        shade(x - moonAxis.x * width, z - moonAxis.z * width, 1.26 * width, 0.35);
      }
      for (let i = 0; i < lights.sources.length && count < capacity; i++) {
        const lamp = lights.sources[i];
        const { position, range, intensity } = lamp.desc;
        const weight = lamp.power * (1 - lamp.real);
        if (weight <= 0 || intensity < 0.1) continue;
        const y = Math.max(1.4, position[1]);
        const radius = Math.min(range * 0.78, y * 2.45);
        const power = Math.min(0.58, intensity * 0.183 / (y * y));
        rect.setXYZW(count, position[0], position[2], radius, radius);
        const { r, g, b } = lamp.colour;
        if (r > g && g > b && g > 0.21 * r) ink.setXYZW(count++, r * power, 0, 0, -weight);
        else ink.setXYZW(count++, r * power * weight, g * power * weight, b * power * weight, 0);
      }
      geo.instanceCount = count;
      rect.needsUpdate = ink.needsUpdate = true;
      const previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      if (!renderer.autoClear) renderer.clear();
      renderer.render(batch, camera);
      bulbs?.draw(renderer, eye);
      renderer.setClearColor(clear, alpha);
      renderer.setRenderTarget(previous);
    },
    dispose() {
      bulbs?.dispose();
      geo.dispose();
      quad.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
