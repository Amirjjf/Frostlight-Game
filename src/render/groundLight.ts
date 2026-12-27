import {
  AdditiveBlending, Camera, Color, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry,
  Mesh, PlaneGeometry, Scene, ShaderMaterial, Uniform, Vector2, WebGLRenderTarget,
  type Vector3, type WebGLRenderer,
} from 'three';
import type { WorldBuild } from '../contracts';
import type { CityLights, Lamp } from './lights';
import { moonAxis } from './moon';
import { propContacts } from './propContacts';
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
  const capacity = world.colliders.length * 7 + lights.sources.length + 256;
  const rect = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  const ink = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage);
  geo.setAttribute('rect', rect);
  geo.setAttribute('ink', ink);
  const material = new ShaderMaterial({
    uniforms: { centre }, depthWrite: false, depthTest: false, blending: AdditiveBlending,
    transparent: true, premultipliedAlpha: true,
    vertexShader: `
      uniform vec2 centre;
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
          pigment = vec4(0.0, 0.0, 0.0, ink.a);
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
          vec3 tone = mix(vec3(0.28, 0.51, 0.92), vec3(1.0, 0.73, 0.42), smoothstep(0.14, 0.39, flux));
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
  const blockers: { x: number; z: number; radius: number; height: number }[] = [];
  let props: ReturnType<typeof propContacts> = [];
  for (const body of world.colliders) {
    if (body.shape === 'mesh') continue;
    const [x, , z] = body.position;
    if (body.shape === 'cylinder') {
      if (body.radius <= 1.5) {
        shade(x, z, body.radius * 1.95 + 0.32, 1.64);
        blockers.push({ x, z, radius: body.radius, height: body.halfHeight * 2 });
      }
      continue;
    }
    const [w, h, d] = body.halfSize;
    if (w > 1.25 || d > 0.65 || h > 1.5) continue;
    const c = Math.cos(body.rotationY ?? 0), s = Math.sin(body.rotationY ?? 0);
    // Narrow upright signs stand on two posts. Seats and carts have
    // four feet and softer, wider occlusion under the seat or bed.
    const sign = h > 0.9 && d < 0.26;
    blockers.push({ x, z, radius: (w + d) * 0.5, height: h * 2 });
    if (!sign) shade(x, z, Math.max(w, d) * 1.65, 0.52);
    for (const a of [-1, 1]) for (const b of sign ? [0] : [-1, 1]) {
      const u = a * w * 0.82, v = b * d * 0.91;
      shade(x + u * c + v * s, z + v * c - u * s, sign ? 0.48 : 0.31, 1.36);
    }
  }
  const fixed = rect.array.slice(0, count * 4), density = ink.array.slice(0, count * 4);
  // Find the light at the object, which can differ from the camera key.
  // Crossfade the two strongest projections through a tie.
  function project(x: number, z: number, radius: number, height: number, lift = 0) {
    let first: Lamp | null = null, second: Lamp | null = null, best = 0, next = 0;
    for (let i = 0; i < lights.local.length; i++) {
      const lamp = lights.local[i];
      const { position, range, intensity } = lamp.desc;
      const dx = x - position[0], dz = z - position[2], d2 = dx * dx + dz * dz;
      if (d2 < radius * radius || d2 > 0.55 * range * range) continue;
      const score = intensity * lamp.real * lamp.power * (1 - d2 / (range * range))
        / (d2 + position[1] * position[1]) * (lamp === lights.key ? 1.08 : 1);
      if (score > best) {
        second = first;
        next = best;
        first = lamp;
        best = score;
      } else if (score > next) {
        second = lamp;
        next = score;
      }
    }
    if (!first || best < 0.04) return;
    const blend = Math.max(0, next / best - 0.5);
    const opacity = Math.min(0.82, best * 0.78);
    cast(first, x, z, radius, height, lift, opacity * (1 - blend));
    if (second && blend > 0) cast(second, x, z, radius, height, lift, opacity * blend);
  }
  function cast(key: Lamp, x: number, z: number, radius: number, height: number, lift: number, strength: number) {
    const { position, range } = key.desc;
    const dx = x - position[0], dz = z - position[2], d2 = dx * dx + dz * dz;
    const d = Math.sqrt(d2), y = position[1];
    const reach = Math.min(d * height / Math.max(0.35, y - height), (range - d) * 0.58, 3.8);
    const along = reach * 0.48 / d + lift / Math.max(1, y - lift);
    rect.setXYZW(count, x + dx * along, z + dz * along, reach + radius, 1.52 * radius + 0.115 * reach + 0.2 * lift);
    ink.setXYZW(count++, dx / d, -1, dz / d, strength * (1 - 0.48 * d / range));
  }
  return {
    centre, texture: target.texture, reflections: bulbs?.texture ?? null,
    prepare() { props = propContacts(scene); },
    draw(renderer: WebGLRenderer, eye: Camera, focus: Vector3, shadows: boolean) {
      // Move by whole texels so the small contact shadows never swim.
      centre.value.set(Math.round(focus.x / 0.75) * 0.75, Math.round(focus.z / 0.75) * 0.75);
      count = 0;
      for (let k = 0; k < fixed.length; k += 4) {
        const x = fixed[k], z = fixed[k + 1], radius = fixed[k + 2];
        if (Math.abs(x - centre.value.x) <= 48 + radius && Math.abs(z - centre.value.y) <= 48 + radius)
          shade(x, z, radius, density[k + 3]);
      }
      if (shadows) for (let i = 0; i < blockers.length; i++) {
        const { x, z, radius, height } = blockers[i];
        project(x, z, radius, height);
      }
      for (let i = 0; i < props.length && count + 7 <= capacity; i++) {
        const { root, w, d, h, legs, footX, footZ } = props[i];
        if (!root.visible) continue;
        const { x, z } = root.position;
        if (shadows) project(x, z, (w + d) * 0.5, h);
        const c = Math.cos(root.rotation.y), s = Math.sin(root.rotation.y);
        rect.setXYZW(count, x, z, 2 * w + 0.19, 2 * d + 0.19);
        ink.setXYZW(count++, c, -1, -s, legs ? 0.59 : 1.38);
        if (legs) for (let j = 0; j < 4; j++) {
          const u = j & 1 ? footX : -footX, v = j & 2 ? footZ : -footZ;
          shade(x + u * c + v * s, z + v * c - u * s, 0.29, 1.35);
        }
      }
      for (let i = 0; i < scene.children.length && count + 4 <= capacity; i++) {
        const actor = scene.children[i];
        if (!actor.visible || (actor.name !== 'Snowfolk' && actor.name !== 'snowpal' && actor.name !== 'Pip')) continue;
        const { x, z } = actor.position;
        const width = actor.children[0]?.scale.x ?? 1;
        const lift = Math.max(0, actor.position.y - world.groundHeight(x, z));
        if (shadows) project(x, z, 0.39 * width, 1.15 * width, lift);
        // The long moon projection can leave the frame at the apex. Keep
        // the softer patch of occluded skylight beneath the airborne body.
        // Pip's tight contact and moon projection are resolved in post.
        const radius = 0.92 * width + 0.49 * lift;
        if (actor.name === 'Pip') {
          if (lift > 0.04) shade(x, z, radius, 0.78 * Math.min(1, (lift - 0.04) * 4) / (1 + 0.54 * lift));
          continue;
        }
        shade(x, z, radius, 1.68 / (1 + 2.2 * lift));
        shade(x - moonAxis.x * (width + lift), z - moonAxis.z * (width + lift), 1.26 * width, 0.35);
      }
      for (let i = 0; i < lights.sources.length && count < capacity; i++) {
        const lamp = lights.sources[i];
        const { position, range, intensity } = lamp.desc;
        const weight = lamp.power * (1 - lamp.real);
        if (weight <= 0 || intensity < 0.1) continue;
        const y = Math.max(1.4, position[1]);
        const radius = Math.min(range * 0.78, y * 1.85, 5.8);
        if (Math.abs(position[0] - centre.value.x) > 48 + radius ||
            Math.abs(position[2] - centre.value.y) > 48 + radius) continue;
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
