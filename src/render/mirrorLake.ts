import {
  AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color,
  HalfFloatType, InstancedMesh, Matrix4, Mesh, Points, Scene, ShaderMaterial, Uniform, WebGLRenderTarget,
  type IUniform, type Object3D, type PerspectiveCamera, type WebGLRenderer,
} from 'three';
import type { LightDirector } from '../contracts';
import { LAKE } from '../world/lakePlan';
import { auroraLookup } from './aurora';
import { lakeCurtain, skyGradient } from './sky';

/** Paired cuts taper out as the skater changes feet. Green holds fractures in the lower layer. */
function skateMarks(random: () => number) {
  const size = 2048, canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const pen = canvas.getContext('2d')!;
  // Keep the texture opaque so the browser preserves faint cuts when uploading straight RGB.
  pen.fillRect(0, 0, size, size);
  pen.translate(size / 2, size / 2);
  pen.scale(size / 70, size / 70);
  pen.globalCompositeOperation = 'lighter';
  pen.lineCap = 'round';
  for (let i = 0; i < 49; i++) {
    pen.save();
    pen.rotate(random() * 6.28);
    pen.translate(27 * Math.sqrt(random()), 0);
    pen.rotate(random() * 6.28);
    const radius = 3 + random() ** 2 * 24, sweep = (0.6 + random() * 2.8) * Math.min(1, 12 / radius);
    const weight = 0.18 + random() * 0.75;
    for (let k = 0; k < 28; k++) {
      const t = k / 28, a = t * sweep;
      pen.strokeStyle = 'red';
      pen.globalAlpha = weight * Math.sin((t + 0.01) * Math.PI) ** 0.55 * (0.7 + random() * 0.3);
      for (let j = 0; j < 2; j++) {
        pen.lineWidth = j === 0 ? 0.038 : 0.019;
        pen.beginPath();
        pen.arc(-radius, 0, radius + j * 0.13, a, a + sweep / 28);
        pen.stroke();
      }
    }
    pen.restore();
  }
  pen.strokeStyle = 'lime';
  for (let i = 0; i < 65; i++) {
    pen.save();
    pen.rotate(random() * 6.28);
    pen.translate(34, 0);
    pen.rotate(random() * 1.8 - 0.9);
    pen.beginPath();
    pen.moveTo(0, 0);
    let z = 0;
    for (let j = 1; j < 5 + 21 * random(); j++) {
      z += random() - 0.5;
      pen.lineTo(-j * 0.68, z);
      if (random() < 0.25) { pen.lineTo(-j * 0.68 - 0.6, z + 1); pen.moveTo(-j * 0.68, z); }
    }
    pen.globalAlpha = random() * 0.6 + 0.2;
    pen.lineWidth = random() * 0.06 + 0.012;
    pen.stroke();
    pen.restore();
  }
  return new CanvasTexture(canvas);
}

/** A few hundred triangles of fir silhouettes, in exactly the same places as their full size counterparts. */
function silhouettes(root: Object3D) {
  const vertices: number[] = [], matrix = new Matrix4();
  for (const name of ['fir-lake', 'fir-skyline']) {
    const trees = root.getObjectByName(name)?.children[0] as InstancedMesh;
    for (let i = 0; i < trees.count; i++) {
      trees.getMatrixAt(i, matrix);
      const e = matrix.elements, x = e[12], z = e[14], h = e[5];
      for (let j = 0; j < 7; j++) {
        const a = j * Math.PI * 2 / 7, b = (j + 1) * Math.PI * 2 / 7;
        vertices.push(x, -h - e[13], z, x + Math.sin(b) * h * 0.29, -0.5, z + Math.cos(b) * h * 0.29,
          x + Math.sin(a) * h * 0.29, -0.5, z + Math.cos(a) * h * 0.29);
      }
    }
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(vertices), 3));
}

/** The reflection uses the exact lens of the player. Only the lights, fir silhouettes and timbers of the landing
 * are needed in this little picture. The ice samples the sky directly along the reflected ray. */
export function mirrorLake(root: Object3D, sky: Record<string, IUniform>, lights: LightDirector, random: () => number) {
  const picture = new WebGLRenderTarget(480, 270, { type: HalfFloatType });
  const scene = new Scene(), clear = new Color(), power = new Uniform(0);
  const bulbs = new ShaderMaterial({
    uniforms: { power }, transparent: true, depthWrite: false, blending: AdditiveBlending, vertexColors: true,
    vertexShader: `
      attribute vec2 spark;
      uniform float power;
      varying vec3 dye;
      void main() {
        vec4 p = viewMatrix * vec4(position.x, -position.y, position.z, 1.);
        gl_Position = projectionMatrix * p;
        float r = spark.x * 185. * projectionMatrix[1][1] / max(0.5, -p.z);
        gl_PointSize = clamp(14. * r, 4., 25.);
        dye = color * min(1., r * r * 2.) * (spark.y < 0.5 + power * 0.5 ? 1. : 0.);
      }
    `,
    fragmentShader: `
      varying vec3 dye;
      void main() {
        vec2 d = (gl_PointCoord - 0.5) * vec2(2.4, 0.86);
        gl_FragColor = vec4(dye * exp2(-dot(d,d)*19.), 1.);
      }
    `,
  });
  const dark = new ShaderMaterial({
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.016,0.023,0.044,1.); }',
  });
  const trees = silhouettes(root);
  scene.add(new Mesh(trees, dark));
  root.traverse(o => {
    if (o instanceof Points && o.name.startsWith('sparks-lake')) {
      const reflected = new Points(o.geometry, bulbs);
      reflected.scale.y = -1;
      scene.add(reflected);
    } else if (o instanceof Mesh && /^lake-hut:(timber|planks|roofTile)$/.test(o.name)) {
      const reflected = new Mesh(o.geometry, dark);
      reflected.scale.y = -1;
      scene.add(reflected);
    }
  });
  const marks = skateMarks(random);
  const ice = new Mesh(new CircleGeometry(35, 192), new ShaderMaterial({
    uniforms: { ...sky, mirror: new Uniform(picture.texture), marks: new Uniform(marks), power },
    vertexShader: `
      varying vec3 world;
      varying vec4 clip;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = clip = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D wisps, marks, mirror;
      uniform float seconds, restored, power;
      varying vec3 world;
      varying vec4 clip;
      ${skyGradient}
      ${auroraLookup}
      ${lakeCurtain}
      void main() {
        vec2 p = world.xz - vec2(${LAKE.x}.0,${LAKE.z}.0);
        vec3 ray = normalize(world - cameraPosition);
        ray.y = -ray.y;
        float r = length(p);
        float cloud = texture2D(wisps,p*0.058).r;
        float grain = texture2D(wisps,p*0.37).r;
        float speck = texture2D(wisps,p*1.7).r;
        float ripple = texture2D(wisps,p*vec2(0.23,1.17)).r;
        vec2 uv = clip.xy / clip.w * 0.5 + 0.5;
        uv += vec2((grain - 0.5)*0.004,(speck - 0.5)*0.021 + (cloud - 0.5)*0.009);
        vec2 dy = vec2(0.,0.008 + 0.015*grain);
        vec4 images = (texture2D(mirror,uv)*3. + texture2D(mirror,uv+dy)*2. + texture2D(mirror,uv-dy)*2.
          + texture2D(mirror,uv+dy*2.) + texture2D(mirror,uv-dy*2.))/9.;
        vec3 sky = nightSky(ray) + curtain(ray) * (0.55 + restored * 0.45);
        vec3 colour = mix(vec3(0.003,0.017,0.048),vec3(0.014,0.078,0.095),cloud*0.56+grain*0.31);
        colour += sky * (0.22 + 0.32*(1.-ray.y)) * (1.-0.84*min(1., images.a));
        colour += images.rgb * (1.35 + 1.6*ripple);
        colour *= 0.69 + 0.27*grain + 0.2*speck;
        float heart = length(p + vec2(1.7,0.) * sin(seconds*0.24));
        colour += vec3(0.045,0.77,0.67) * (0.78+0.22*sin(seconds*1.6)) *
          (exp2(-heart*0.29)*(0.32+cloud) + exp2(-heart*1.7)*1.8);
        vec2 cut = p / 70. + 0.5;
        float track = texture2D(marks,cut).r;
        float crack = texture2D(marks,cut+ray.xz*0.002).g;
        float frost = smoothstep(30.,34.,r + (cloud-0.58)*5.5 + (grain-0.5)*2.);
        colour = mix(colour,vec3(0.32,0.46,0.64),frost*clamp(grain+speck*0.82-0.38,0.,1.));
        colour += vec3(0.41,0.62,0.72) * (track*(0.37+speck*1.1) + crack*0.18 + 0.14*pow(grain,6.));
        gl_FragColor = vec4(colour,1.);
      }
    `,
  }));
  ice.rotation.x = -Math.PI / 2;
  ice.position.set(LAKE.x, 0, LAKE.z);
  ice.name = 'mirror-ice';
  root.add(ice);
  return {
    draw(renderer: WebGLRenderer, camera: PerspectiveCamera) {
      if (camera.position.z > -46) return;
      power.value = lights.getRestoration('lake');
      const target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha();
      renderer.getClearColor(clear);
      renderer.setRenderTarget(picture);
      renderer.setClearColor(0, 0);
      if (!renderer.autoClear) renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(target);
      renderer.setClearColor(clear, alpha);
    },
    dispose() {
      root.remove(ice);
      ice.geometry.dispose();
      ice.material.dispose();
      trees.dispose();
      marks.dispose();
      bulbs.dispose();
      dark.dispose();
      picture.dispose();
    },
  };
}
