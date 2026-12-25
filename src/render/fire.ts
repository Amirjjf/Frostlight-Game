import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, Group, InstancedMesh, MeshDepthMaterial,
  Matrix4, Mesh, PlaneGeometry, Points, ShaderMaterial, SkinnedMesh, Uniform, Vector3, type Scene,
} from 'three';
import type { InteriorBuild } from '../contracts';

// The city casts neither skinned shadows nor tinted instance shadows.
// Core's compileAsync traverses hidden meshes too. Include just these two
// depth variants in its ready gate without submitting another shadow pass.
export function warmCasters(parent: Scene) {
  const batch = new Group();
  const shape = new PlaneGeometry();
  const depth = new MeshDepthMaterial({ side: BackSide });
  const tinted = new InstancedMesh(shape, depth, 1);
  tinted.setColorAt(0, new Color());
  batch.add(tinted, new SkinnedMesh(shape, depth));
  batch.visible = false;
  parent.add(batch);
  return () => {
    batch.removeFromParent();
    tinted.dispose();
    depth.dispose();
    shape.dispose();
  };
}

// Break the modeller's glowing stones into a dark, cooling skin and fine
// seams of hotter material. Only the light travels, never the cracks.
function embers(seconds: Uniform<number>) {
  return new ShaderMaterial({
    name: 'Coals', vertexColors: true, uniforms: { seconds },
    vertexShader: /* glsl */ `
      varying vec3 place, glow;
      void main() {
        glow = color;
        place = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float seconds;
      varying vec3 place, glow;
      void main() {
        vec3 p = place * vec3(108.0, 133.0, 157.0);
        float vein = sin(p.x + sin(p.y*1.6)) + cos(p.y + p.z) + 0.6*sin(p.z*2.7 + p.x);
        float seam = 1.0 - smoothstep(0.0, 0.64, abs(vein));
        float pulse = 0.52 + 0.3*sin(1.7*seconds + p.x*0.19) + 0.18*cos(p.z*0.27 - seconds);
        float heat = smoothstep(-1.3,1.15,vein + pulse);
        vec3 bed = vec3(0.072,0.008,0.003) + glow * vec3(0.7,0.39,0.23) * heat;
        gl_FragColor = vec4(bed + pulse * seam * (glow + vec3(0.98,0.52,0.04)), 1.0);
      }`,
  });
}

// Keep the modeller's placement, lathed profiles and hand-picked layers of
// heat. A travelling pinch and a second, slower bend split up the silhouette.
function tongues(seconds: Uniform<number>) {
  return new ShaderMaterial({
    name: 'Hearth', transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { seconds },
    vertexShader: /* glsl */ `
      attribute vec4 lick;
      uniform float seconds;
      varying vec3 flame;
      varying vec3 eye, facing;
      void main() {
        float u = position.y, bend = u*u*lick.z;
        float a = seconds * (2.9 + lick.x * 1.7) + lick.x * 41.0;
        float b = a * 1.51 - lick.x * 27.0;
        float fold = sin(b - u * 8.0);
        vec3 p = position;
        p.y *= 1.0 + lick.z * (0.14 * sin(a * 0.81) + 0.09 * sin(b));
        p.xz *= 0.94 + u * lick.z * (0.29 * fold - 0.12);
        vec4 at = instanceMatrix * vec4(p, 1.0);
        float h = length(instanceMatrix[1].xyz);
        at.x += h * bend * (0.245 * sin(a - u*4.8) + 0.145 * sin(b - u*8.6));
        at.z += h * bend * 0.12 * cos(a - u*4.0);
        vec4 view = modelViewMatrix * at;
        eye = -view.xyz;
        facing = normalMatrix * (normal * vec3(1.0, length(instanceMatrix[0].xyz) / h, 1.0));
        flame = vec3(u, lick.y, lick.w);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 flame, eye, facing;
      void main() {
        float body = max(0.0, dot(normalize(facing), normalize(eye)));
        float y = flame.x;
        float core = smoothstep(0.57, 0.98, body - 0.22*y + 0.25*flame.y);
        float gold = (1.0 - smoothstep(0.42, 0.94, y)) * core;
        vec3 colour = mix(vec3(0.75,0.067,0.003), vec3(1.86,0.92,0.056), gold);
        colour += vec3(1.15,1.84,0.83) * flame.y * gold;
        float alpha = smoothstep(0.07, 0.48, y) * (1.0 - smoothstep(0.64, 1.0, y));
        alpha *= smoothstep(0.04, 0.69, body) * (0.43 + 0.57*body);
        if (flame.z < 0.5) alpha *= body * body * 0.48;
        gl_FragColor = vec4(colour, alpha * flame.z);
      }`,
  });
}

// One depth-tested batch. Dust stays below the lamps and each cinder cools
// and disappears before its path repeats above the logs.
function particles(room: InteriorBuild, random: () => number, seconds: Uniform<number>) {
  const data: number[] = [];
  const [x, y, z] = room.fire;
  for (let i = 0; i < 17; i++) {
    data.push(x + (random() - 0.5) * 0.8, y - 0.25, z - random() * 0.24);
  }
  for (const lamp of room.lamps) {
    if (lamp.intensity < 2 || lamp.position[1] < 1.5) continue;
    for (let i = 0; i < 48; i++) {
      data.push(lamp.position[0] + (random() - 0.5) * 1.6, lamp.position[1] - random() * 1.25,
        lamp.position[2] + (random() - 0.5) * 1.6);
    }
  }
  // Tiny candle flames cover too few pixels for the bloom pyramid at
  // room scale. Give each wick a falloff in the same transparent batch.
  const firstWick = data.length / 3;
  const candles = room.root.getObjectByName('candle flames');
  if (candles instanceof InstancedMesh) {
    const matrix = new Matrix4(), tip = new Vector3();
    for (let i = 0; i < candles.count; i++) {
      candles.getMatrixAt(i, matrix);
      if (matrix.elements[5] < 0.06 || matrix.elements[5] > 0.1) continue;
      tip.set(0, 0.4, 0).applyMatrix4(matrix).applyMatrix4(candles.matrixWorld);
      data.push(tip.x, tip.y, tip.z);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(data), 3));
  const height = new Uniform(1080);
  const material = new ShaderMaterial({
    name: 'Cinders', transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { seconds, height, firstWick: new Uniform(firstWick) },
    vertexShader: /* glsl */ `
      uniform float seconds, height, firstWick;
      varying vec3 colour;
      varying float stretch;
      void main() {
        float id = float(gl_VertexID), seed = fract(id * 0.618034);
        vec3 p = position;
        float size;
        if (id < 17.0) {
          float t = fract(seed + seconds * (0.37 + 0.21 * fract(id * 0.43))) * 1.62;
          float a = id * 7.3 + t * 7.0;
          p.xz += vec2(sin(a) * 0.062, 0.08 * t);
          p.y += t * (0.54 + 0.28 * seed);
          colour = vec3(5.2, 1.75, 0.27) * smoothstep(0.0,0.28,t) * (1.0-smoothstep(0.54,1.0,t));
          size = 0.044 + 0.018 * seed;
          stretch = 2.1;
        } else if (id >= firstWick) {
          colour = vec3(0.32, 0.14, 0.023) * (1.0 + 0.09 * sin(id + seconds*3.1));
          size = 0.4;
          stretch = 1.0;
        } else {
          float a = id + seconds * (0.34 + seed * 0.45);
          p += vec3(0.11 * sin(a), 0.14 * sin(a*0.68), 0.07 * cos(a));
          colour = vec3(0.44, 0.26, 0.095) * (0.5 + 0.5*cos(a*1.72));
          size = 0.018 + 0.008 * seed;
          stretch = 1.0;
        }
        vec4 view = viewMatrix * vec4(p,1.0);
        colour *= smoothstep(0.55,1.6,-view.z);
        gl_PointSize = clamp(size * height * 0.5 * projectionMatrix[1][1] / max(0.1,-view.z), 1.5, 172.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 colour;
      varying float stretch;
      void main() {
        vec2 p = gl_PointCoord - 0.5;
        vec2 q = vec2(p.x*stretch,p.y);
        gl_FragColor = vec4(colour, exp2(-dot(q,q)*53.0) + 0.07*exp2(-dot(p,p)*19.0));
      }`,
  });
  const points = new Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 41;
  room.root.add(points);
  return { height, dispose() { points.removeFromParent(); geometry.dispose(); material.dispose(); } };
}

export function createFire(room: InteriorBuild, random: () => number) {
  const fire = room.root.getObjectByName('fire');
  const mesh = fire?.getObjectByName('flames');
  const flames = mesh instanceof InstancedMesh && mesh.material instanceof ShaderMaterial
    && mesh.geometry.hasAttribute('lick') ? mesh : null;
  const original = flames?.material;
  const seconds = new Uniform(0);
  const flame = tongues(seconds);
  if (flames) flames.material = flame;
  const coals = embers(seconds);
  const bed = fire?.children.find(child => child instanceof Mesh && child.material.name === 'room/embers');
  const ash = bed instanceof Mesh ? bed.material : null;
  if (bed instanceof Mesh) bed.material = coals;
  const motes = particles(room, random, seconds);
  return {
    update(time: number, calm: boolean, pixels: number) {
      const t = calm ? 12 : time;
      seconds.value = t;
      motes.height.value = pixels;
      // The room clock is shared by the candles, embers and glowing glass.
      if (original instanceof ShaderMaterial && original.uniforms.time) original.uniforms.time.value = t;
      return calm ? 1 : 1 + 0.052 * Math.sin(t * 2.56) + 0.033 * Math.sin(t * 4.12 + 1.3)
        + 0.019 * Math.sin(t * 6.37 + 0.5);
    },
    dispose() {
      if (flames && original) flames.material = original;
      if (bed instanceof Mesh && ash) bed.material = ash;
      coals.dispose();
      flame.dispose();
      motes.dispose();
    },
  };
}
