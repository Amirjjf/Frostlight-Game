import {
  CustomBlending, DstColorFactor, MeshStandardMaterial, OneFactor, OneMinusDstColorFactor, ShaderMaterial,
  SrcColorFactor, Uniform, UniformsLib, UniformsUtils, ZeroFactor, type Texture,
  type WebGLProgramParametersWithUniforms, type WebGLRenderer,
} from 'three';
import type { MaterialLibrary } from '../contracts';
import { RELIEF_COLUMNS, RELIEF_ROWS, RELIEF_SPAN, SLOPE_RANGE, SPLASH_DEPTH } from './snowballRelief';

/** Downward pull on loose snow, shared with the landing times worked out on the CPU. */
export const LOOSE_GRAVITY = 9.8;

type Shader = WebGLProgramParametersWithUniforms;

/** Adds to a finished material without touching the shared original. */
function extend(base: MeshStandardMaterial, material: MeshStandardMaterial, key: string, change: (shader: Shader) => void) {
  material.name = key;
  // A copy forgets the switches of the original, such as the grading of lantern light on snow.
  material.defines = { ...base.defines };
  material.customProgramCacheKey = () => base.customProgramCacheKey() + '/' + key;
  material.onBeforeCompile = (shader: Shader, renderer: WebGLRenderer) => {
    base.onBeforeCompile.call(material, shader, renderer);
    change(shader);
  };
  return material;
}

const glsl = (x: number) => x.toFixed(6);

const reliefVertex = /* glsl */ `
  // x: cell, y: how far it has worn off, z: height in metres, w: curve of the body below, per metre.
  attribute vec4 splat;
  // x: mirrored, y: metres drawn nearer, so that boards and shutters do not cut through,
  // z: how much light it takes from above, w: how much light it scatters back.
  attribute vec4 lie;
  uniform sampler2D relief;
  varying vec2 reliefGlow;
  varying vec2 reliefUv;
  varying vec4 reliefState;
  varying vec3 reliefX, reliefZ;
  vec2 reliefCell(vec2 p) {
    return (vec2(mod(splat.x, ${glsl(RELIEF_COLUMNS)}), floor(splat.x / ${glsl(RELIEF_COLUMNS)} + 0.01))
      + vec2(p.x, p.y * lie.x) * 0.5 + 0.5) / vec2(${glsl(RELIEF_COLUMNS)}, ${glsl(RELIEF_ROWS)});
  }
`;
const reliefRaise = /* glsl */ `
  vec2 halfWidth = vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
  reliefUv = reliefCell(position.xz);
  reliefGlow = lie.zw;
  vec2 offCentre = position.xz * halfWidth;
  transformed.y = textureLod(relief, reliefUv, 3.0).b * splat.z - splat.w * dot(offCentre, offCentre);
  reliefState = vec4(splat.y, ${glsl(RELIEF_SPAN)} * splat.z / ${glsl(SPLASH_DEPTH)} / max(0.01, halfWidth.x), 2.0 * splat.w * offCentre * vec2(1.0, lie.x));
  reliefX = normalize((modelViewMatrix * vec4(instanceMatrix[0].xyz, 0.0)).xyz);
  reliefZ = lie.x * normalize((modelViewMatrix * vec4(instanceMatrix[2].xyz, 0.0)).xyz);
`;
const pullNearer = /* glsl */ `
  vec4 pulled = projectionMatrix * vec4(mvPosition.xyz * (1.0 - lie.y / max(0.2, length(mvPosition.xyz))), 1.0);
  gl_Position.z = pulled.z / pulled.w * gl_Position.w;
`;
const reliefSlope = /* glsl */ `
  vec4 snowRelief = texture2D(relief, reliefUv);
  vec2 snowTilt = (snowRelief.rg * 255.0 - 128.0) * ${glsl(SLOPE_RANGE / 127)};
`;

/** The packed ball: the snow Pip is made of, without the rosy lamplight that flatters a face. */
export function packedMaterial(body: MeshStandardMaterial) {
  return extend(body, body.clone(), 'snowball packed', shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      outgoingLight = mix(outgoingLight, luminance(outgoingLight) * vec3(1.02, 1.0, 1.03), 0.68);
      #include <opaque_fragment>
    `);
  });
}

/**
 * Loose snow is lit like the ground. Snow on somebody takes the material of their body instead, drawn
 * towards one warm white by `pale`: the body turns from peach to violet within a hand's breadth.
 */
export const groundSnow = (library: MaterialLibrary) => library.surface('snow') as MeshStandardMaterial;

/** Snow stuck to a wall, to stone or to a snowman. */
export function splashMaterial(snow: MeshStandardMaterial, relief: Texture, pale = 0) {
  const material = snow.clone();
  material.transparent = true;
  material.depthWrite = false;
  return extend(snow, material, 'snowball splash', shader => {
    shader.uniforms.relief = new Uniform(relief);
    shader.vertexShader = reliefVertex + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + reliefRaise)
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + pullNearer)
      .replace('#include <shadowmap_vertex>', /* glsl */ `
        #ifdef USE_SHADOWMAP
          // The boards this lies on must not shade it.
          worldPosition.xyz += normalize((modelMatrix * vec4(instanceMatrix[1].xyz, 0.0)).xyz) * 0.05;
        #endif
        #include <shadowmap_vertex>
      `);
    shader.fragmentShader = /* glsl */ `
      uniform sampler2D relief;
      varying vec2 reliefGlow;
      varying vec2 reliefUv;
      varying vec4 reliefState;
      varying vec3 reliefX, reliefZ;
    ` + shader.fragmentShader
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + reliefSlope + /* glsl */ `
        snowTilt = snowTilt * reliefState.y * 0.7 + reliefState.zw;
        normal = normalize(normal + reliefX * snowTilt.x + reliefZ * snowTilt.y);
        // Light scatters inside snow, so the broad light follows the relief only halfway.
        // It also carries the lamplight from above down into an upright patch.
        vec3 snowUp = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
        normal = normalize(normal + snowUp * reliefGlow.x);
        nonPerturbedNormal = normalize(mix(nonPerturbedNormal, normal, 0.5));
        diffuseColor.a = smoothstep(reliefState.x, reliefState.x + 0.5, snowRelief.a);
        if (diffuseColor.a < 0.004) discard;
        diffuseColor.rgb *= reliefGlow.y * (0.9 + 0.1 * smoothstep(0.02, 0.4, snowRelief.b));
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // On a wall it is paler than the ground, whose tint comes from the light that lies on it.
        outgoingLight = mix(outgoingLight, luminance(outgoingLight) * vec3(1.03, 1.0, 1.01), max(${glsl(pale)}, min(0.75, reliefGlow.x * 0.55)));
        #include <opaque_fragment>
      `);
  });
}

/**
 * A print in the snow. It multiplies what lies below by how much more or less light the dented
 * surface catches than the flat one, so it has the colour and light of the ground everywhere.
 */
export function craterMaterial(relief: Texture) {
  const uniforms = UniformsUtils.merge([UniformsLib.lights]) as Record<string, Uniform>;
  uniforms.relief = new Uniform(relief);
  return new ShaderMaterial({
    name: 'snowball crater', uniforms, lights: true, transparent: true, depthWrite: false, toneMapped: false,
    // Twice source times ground: one half leaves the ground as it is.
    blending: CustomBlending, blendSrc: DstColorFactor, blendDst: SrcColorFactor,
    blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
    vertexShader: reliefVertex + /* glsl */ `
      varying vec3 seen;
      varying vec3 reliefUp;
      void main() {
        vec3 transformed = position;
        ${reliefRaise}
        transformed.y = 0.0;
        reliefUp = normalize((modelViewMatrix * vec4(instanceMatrix[1].xyz, 0.0)).xyz);
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(transformed, 1.0);
        seen = mvPosition.xyz;
        gl_Position = projectionMatrix * mvPosition;
        ${pullNearer}
      }
    `,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <lights_pars_begin>
      uniform sampler2D relief;
      varying vec2 reliefUv;
      varying vec4 reliefState;
      varying vec3 reliefX, reliefZ, reliefUp;
      varying vec3 seen;
      void main() {
        ${reliefSlope}
        vec3 level = normalize(reliefUp);
        vec3 dented = normalize(level + reliefX * snowTilt.x + reliefZ * snowTilt.y);
        // Sky and the baked glow of the lamps reach the print from all sides.
        vec2 caught = vec2(0.30, 0.30 * (0.55 + 0.45 * dot(level, dented)));
        // It comes mostly from one side, the same as for the footprints.
        vec3 key = normalize((viewMatrix * vec4(-0.62, 0.62, -0.78, 0.0)).xyz);
        caught += 0.62 * max(vec2(0.0), vec2(dot(level, key), dot(dented, key)));
        #if NUM_DIR_LIGHTS > 0
        for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
          vec3 l = directionalLights[i].direction;
          caught += luminance(directionalLights[i].color) * RECIPROCAL_PI * max(vec2(0.0), vec2(dot(level, l), dot(dented, l)));
        }
        #endif
        #if NUM_POINT_LIGHTS > 0
        for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
          vec3 delta = pointLights[i].position - seen;
          float d2 = dot(delta, delta), f = d2 / max(0.01, pointLights[i].distance * pointLights[i].distance);
          float taper = max(0.0, 1.0 - f * f);
          vec3 l = delta * inversesqrt(max(d2, 1.0e-6));
          caught += luminance(pointLights[i].color) * RECIPROCAL_PI * taper * taper / max(d2, 0.05)
            * max(vec2(0.0), vec2(dot(level, l), dot(dented, l)));
        }
        #endif
        float height = snowRelief.b * 2.0 - 1.0;
        float hollow = smoothstep(0.0, 1.0, -height);
        vec3 shade = vec3(clamp(caught.y / caught.x, 0.56, 1.46)) * (1.0 + 0.16 * smoothstep(0.03, 0.4, height));
        // Blue light gathers at the bottom of the bowl.
        // From further off the bowl is seen edge on, so it has to say more.
        float far = smoothstep(2.0, 7.0, length(seen));
        shade = mix(vec3(1.0), shade, 1.0 + 0.45 * far);
        shade *= 1.0 - (vec3(0.50, 0.35, 0.06) + vec3(0.16, 0.13, 0.04) * far) * hollow;
        gl_FragColor = vec4(0.5 * mix(vec3(1.0), shade, snowRelief.a * (1.0 - reliefState.x)), 1.0);
      }
    `,
  });
}

const spray = /* glsl */ `
  // xyz: speed as it leaves, w: the moment it does.
  attribute vec4 launch;
  attribute vec4 fall;
  uniform float sprayClock;
  vec3 flown(float drag, float t) {
    float ease = (1.0 - exp(-drag * t)) / drag;
    return launch.xyz * ease - vec3(0.0, ${glsl(LOOSE_GRAVITY)} / drag * (t - ease), 0.0);
  }
`;

const place = (code: string) => /* glsl */ `
  vec4 mvPosition = vec4(0.0);
  vec3 sprayed = vec3(0.0);
  ${code}
  gl_Position = projectionMatrix * mvPosition;
`;
const shadowAt = /* glsl */ `
  #include <worldpos_vertex>
  #ifdef USE_SHADOWMAP
    worldPosition = modelMatrix * vec4(sprayed, 1.0);
  #endif
`;

/** Loose grains. `fall` holds drag, seconds until it lands, seconds of life, and how deep it sinks. */
export function grainMaterial(snow: MeshStandardMaterial, clock: Uniform<number>, pale: number) {
  const material = snow.clone();
  // Drawn after the solid world and left out of its depth: ambient occlusion would blacken
  // anything this small.
  material.transparent = true;
  material.depthWrite = false;
  return extend(snow, material, 'snowball grains', shader => {
    shader.uniforms.sprayClock = clock;
    shader.vertexShader = spray + shader.vertexShader
      .replace('#include <defaultnormal_vertex>', /* glsl */ `
        #include <defaultnormal_vertex>
        // Snow glows through. A grain is as light as the open ground beside it.
        // Only a lump is big enough to have a shaded side of its own.
        float lump = smoothstep(0.005, 0.008, length(instanceMatrix[0].xyz));
        transformedNormal = normalize(mix(normalize(transformedNormal), (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, 0.80 - 0.35 * lump));
      `)
      .replace('#include <project_vertex>', place(/* glsl */ `
        float age = sprayClock - launch.w;
        float t = clamp(age, 0.0, fall.y);
        // Once it lies there it has the tint of the ground.
        aloft = smoothstep(0.0, 0.12, fall.y - age);
        float wane = max(fall.z * 0.65, min(fall.y, fall.z * 0.98));
        float left = age < 0.0 ? 0.0 : 1.0 - smoothstep(wane, fall.z, age);
        vec3 middle = instanceMatrix[3].xyz + flown(fall.x, t);
        middle.y -= fall.w * (1.0 - left);
        // Never thinner than a pixel, or the finest grains would flicker.
        float eye = length((modelViewMatrix * vec4(middle, 1.0)).xyz);
        left *= max(1.0, eye * 0.00085 / length(instanceMatrix[0].xyz));
        transformed *= 1.0 + 0.2 * sin(dot(position, vec3(3.1, 4.3, 3.7)) + launch.x * 40.0);
        sprayed = middle + mat3(instanceMatrix) * transformed * left;
        mvPosition = modelViewMatrix * vec4(sprayed, 1.0);
      `))
      .replace('#include <worldpos_vertex>', shadowAt)
      // The blush of a snowman's cheeks goes by the height in the model, which means nothing here.
      .replace(/cheekLight = smoothstep[^;]*;/, 'cheekLight = 0.0;');
    shader.vertexShader = 'varying float aloft;\n' + shader.vertexShader;
    shader.fragmentShader = 'varying float aloft;\n' + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */ `
      outgoingLight = mix(outgoingLight, luminance(outgoingLight) * vec3(1.03, 1.0, 1.01), aloft * ${glsl(pale)});
      #include <opaque_fragment>
    `);
  });
}

/**
 * Fine powder in the air. `fall` holds drag, density, seconds of life and a seed; the instance
 * scale holds the first and the last radius. It only ever adds light to what is behind it.
 */
export function powderMaterial(snow: MeshStandardMaterial, clock: Uniform<number>) {
  const material = snow.clone();
  Object.assign(material, {
    transparent: true, depthWrite: false, fog: false, blending: CustomBlending,
    blendSrc: OneMinusDstColorFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor,
  } satisfies Partial<MeshStandardMaterial>);
  return extend(snow, material, 'snowball powder', shader => {
    shader.uniforms.sprayClock = clock;
    // One even tone: the crust of the ground would draw streaks down an upright cloud.
    shader.uniforms.tileRate = new Uniform(0);
    shader.vertexShader = spray + 'varying vec2 puffAt, puffGrit; varying vec3 puff;\n' + shader.vertexShader
      .replace('#include <defaultnormal_vertex>', /* glsl */ `
        #include <defaultnormal_vertex>
        transformedNormal = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
      `)
      .replace('#include <project_vertex>', place(/* glsl */ `
        float age = sprayClock - launch.w;
        float part = clamp(age / fall.z, 0.0, 1.0);
        float radius = mix(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), 1.0 - exp(-7.5 * max(0.0, age)));
        radius *= step(0.0, age) * step(part, 0.999);
        // Powder is so light that it hangs in the air rather than falls.
        float ease = (1.0 - exp(-fall.x * max(0.0, age))) / fall.x;
        sprayed = instanceMatrix[3].xyz + launch.xyz * ease + vec3(0.09, -0.13, 0.03) * max(0.0, age);
        mvPosition = modelViewMatrix * vec4(sprayed, 1.0);
        mvPosition.xy += position.xy * radius;
        sprayed = (instanceMatrix[3].xyz + sprayed) * 0.5;
        puffAt = position.xy;
        // Specks of 2 to 4 mm, and never finer than the picture can show.
        puffGrit = position.xy * radius / max(0.0065, length(mvPosition.xyz) * 0.0022) + fall.w * 90.0;
        puff = vec3(part, fall.y, fall.w);
      `) + /* glsl */ `
        // In front of the surface it bursts from, so the wall never slices it.
        vec4 pulled = projectionMatrix * vec4(mvPosition.xyz * (1.0 - min(0.5, radius * 0.8 / max(0.2, length(mvPosition.xyz)))), 1.0);
        gl_Position.z = pulled.z / pulled.w * gl_Position.w;
      `)
      .replace('#include <worldpos_vertex>', shadowAt);
    shader.fragmentShader = /* glsl */ `
      varying vec2 puffAt, puffGrit;
      varying vec3 puff;
      float puffHash(vec2 p) {
        vec3 q = fract(p.xyx * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float puffNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f *= f * (3.0 - 2.0 * f);
        return mix(mix(puffHash(i), puffHash(i + vec2(1.0, 0.0)), f.x),
          mix(puffHash(i + vec2(0.0, 1.0)), puffHash(i + 1.0), f.x), f.y);
      }
      // One soft round grain somewhere in every other cell.
      float puffSpecks(vec2 p) {
        vec2 i = floor(p);
        float size = 0.12 + 0.20 * puffHash(i + 7.3);
        vec2 middle = size + (1.0 - 2.0 * size) * vec2(puffHash(i + 1.7), puffHash(i + 53.1));
        return step(0.45, puffHash(i + 19.9)) * smoothstep(size, size * 0.35, distance(p - i, middle));
      }
    ` + shader.fragmentShader
      .replace('metres < 11.0 && worldN.y > 0.6', 'false')
      .replace('#include <color_fragment>', /* glsl */ `
        #include <color_fragment>
        float rr = dot(puffAt, puffAt);
        if (rr > 1.0) discard;
        // Uneven billows that come apart as the powder thins.
        vec2 swirl = puffAt * (1.5 - 0.35 * puff.x) + puff.z * 17.0;
        float billow = puffNoise(swirl * 1.6) * 0.62 + puffNoise(swirl * 4.3 + 9.1) * 0.27 + puffNoise(swirl * 11.0) * 0.11;
        float cloud = smoothstep(0.0, 0.85, (1.0 - rr) * 1.25 + (billow - 0.56) * (1.1 + 1.2 * puff.x) - 0.12);
        // It is made of grains, which show as soon as it is thin enough to see between them.
        float speck = puffSpecks(puffGrit) + 0.7 * puffSpecks(puffGrit.yx * 0.61 + 31.7);
        cloud *= mix(1.0, 0.44 + 1.9 * speck, smoothstep(0.02, 0.22, puff.x));
        // Dense for a moment, then quickly thin.
        diffuseColor.a = puff.y * min(1.0, cloud) * (1.0 - puff.x) * exp(-4.8 * puff.x);
      `)
      .replace('#include <opaque_fragment>', /* glsl */ `
        // Light scattered many times over inside a cloud is paler than on the ground.
        outgoingLight = mix(outgoingLight, luminance(outgoingLight) * vec3(0.98, 0.99, 1.04), 0.5);
        gl_FragColor = vec4(min(outgoingLight * 1.5, vec3(0.78)) * diffuseColor.a, 1.0);
      `);
  });
}
