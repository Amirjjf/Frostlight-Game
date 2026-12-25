import {
  AdditiveBlending, Color, InstancedBufferAttribute, InstancedBufferGeometry, InstancedMesh,
  Mesh, MeshStandardMaterial, PlaneGeometry, Scene, ShaderMaterial, Uniform, Vector3, WebGLRenderTarget,
  type Camera, type Object3D, type WebGLRenderer,
} from 'three';
import { emitterHeader } from './emitters';
import type { CityLights } from './lights';
import { districts } from './restoration';

// Project a soft footprint where the ray to each mirrored bulb crosses
// street level. The cobble normal breaks it up into individual wet glints.
// Only the first 12 metres of pavement sample this camera-relative map.
export function reflections(root: Object3D, lights: CityLights) {
  const scene = new Scene();
  const target = new WebGLRenderTarget(384, 384, { depthBuffer: false });
  const quad = new PlaneGeometry(2, 2);
  const seen = new Set<string>();
  const meshes: Mesh<InstancedBufferGeometry, ShaderMaterial>[] = [];
  const tint = new Color();
  const eye = new Vector3(Infinity, Infinity, Infinity);
  const levels = new Float64Array(districts.length);
  let version = -1;
  for (const id of districts) {
    const bulbs: number[] = [], colours: number[] = [];
    root.traverse(object => {
      // Before the first LOD update each level holds the full set in world
      // coordinates. Read one copy, before the lists are sorted in place.
      if (!(object instanceof InstancedMesh) || !object.name.startsWith('bulb-' + id + '-')
        || !object.name.includes(':glow/') // The closest mesh also has a metal socket.
        || seen.has(object.name) || !(object.material instanceof MeshStandardMaterial)) return;
      seen.add(object.name);
      const m = object.instanceMatrix.array;
      for (let i = 0; i < object.count; i++) {
        const k = i * 16;
        if (m[k + 13] > 9) continue;
        bulbs.push(m[k + 12], m[k + 13], m[k + 14], m[k + 5]);
        if (object.instanceColor) object.getColorAt(i, tint);
        else tint.copy(object.material.color);
        const gain = object.instanceColor ? 1.16 : 0.56;
        colours.push(tint.r * gain, tint.g * gain, tint.b * gain);
      }
    });
    if (!bulbs.length) continue;
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('source', new InstancedBufferAttribute(new Float32Array(bulbs), 4));
    geometry.setAttribute('glass', new InstancedBufferAttribute(new Float32Array(colours), 3));
    geometry.instanceCount = bulbs.length / 4;
    const material = new ShaderMaterial({
      uniforms: { district: lights.waves[id], permanent: new Uniform(lights.permanent) },
      transparent: true, premultipliedAlpha: true, blending: AdditiveBlending, depthTest: false, depthWrite: false,
      vertexShader: `
        ${emitterHeader}
        attribute vec4 source;
        attribute vec3 glass;
        varying vec3 colour;
        varying vec2 offset;
        void main() {
          vec2 delta = source.xz - cameraPosition.xz;
          float d = length(delta);
          if (d >= 24.0) {
            gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
            return;
          }
          float height = max(0.1, cameraPosition.y);
          float reach = height / (height + source.y);
          vec2 centre = delta * reach;
          vec2 axis = delta / max(0.001, d);
          float spread = 0.115 + 0.016 * d;
          offset = position.xy;
          vec2 ellipse = vec2(offset.x * (1.35 + d * 0.14), offset.y) * spread;
          vec2 point = centre + mat2(axis, vec2(-axis.y, axis.x)) * ellipse;
          gl_Position = vec4(point / 14.0, 0.0, 1.0);
          vec2 address = floor(source.xz + 0.5);
          float keep = textureLod(permanent, (address + 128.5) / 256.0, 0.0).r;
          float power = max(keep, lit(source.xyz, lampHash(source.xyz), 0.35));
          colour = glass * power * source.w * 4.8 * (1.0 - smoothstep(7.0, 24.0, d));
        }
      `,
      fragmentShader: `
        varying vec3 colour;
        varying vec2 offset;
        void main() {
          gl_FragColor = vec4(colour * exp2(-5.8 * dot(offset, offset)), 0.0);
        }
      `,
    });
    const mesh = new Mesh(geometry, material);
    mesh.frustumCulled = false;
    meshes.push(mesh);
    scene.add(mesh);
  }
  return {
    texture: target.texture,
    // Called inside the ground pass with transparent black as clear colour.
    draw(renderer: Pick<WebGLRenderer, 'setRenderTarget' | 'autoClear' | 'clear' | 'render'>, camera: Camera) {
      // The projection depends on eye position, not orientation. Turning in
      // place can reuse it, but a travelling restoration must always redraw.
      if (camera.position.y > 12) return;
      let dirty = !eye.equals(camera.position) || version !== lights.permanent.version;
      for (let i = 0; i < districts.length; i++) {
        const wave = lights.waves[districts[i]].value;
        if (wave.progress < 1 || levels[i] !== wave.to) dirty = true;
        levels[i] = wave.progress < 1 ? NaN : wave.to;
      }
      if (!dirty) return;
      eye.copy(camera.position);
      version = lights.permanent.version;
      renderer.setRenderTarget(target);
      if (!renderer.autoClear) renderer.clear();
      renderer.render(scene, camera);
    },
    dispose() {
      for (const mesh of meshes) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      quad.dispose();
      target.dispose();
    },
  };
}
