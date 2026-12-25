import {
  AdditiveBlending, Color, DoubleSide, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, ShaderMaterial, Vector3,
  type IUniform,
} from 'three';
import type { Vec3 } from '../../contracts';
import { template } from '../kit/builder';
import { lathe } from '../kit/shapes';

/**
 * Everything in a room that shines by itself. The library's `glow` follows the restoration of a district by an address
 * inside the city, so at x = 400 two thirds of its bulbs would stay dark until the Row is lit. A home is always warm.
 */

export interface RoomClock {
  readonly time: IUniform<number>;
}

const NOISE = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
  }
`;

/** Bulbs, lamp glass and the painted night outside: vertex colours as light, where values above one shine. */
export function shineMaterial({ time }: RoomClock): ShaderMaterial {
  return new ShaderMaterial({
    name: 'room/shine',
    vertexColors: true,
    uniforms: { time },
    vertexShader: /* glsl */ `
      varying vec3 light, facing, eye, place;
      void main() {
        light = color;
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        facing = normalMatrix * normal;
        eye = -at.xyz;
        place = position;
        gl_Position = projectionMatrix * at;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 light, facing, eye, place;
      void main() {
        float shine = smoothstep(0.8, 1.5, max(light.r, max(light.g, light.b)));
        float front = max(0.0, dot(normalize(facing), normalize(eye)));
        // A bulb is brightest where its thread shows through, and dyed towards its rim.
        float lens = 0.34 + 0.5 * front + 0.75 * pow(front, 7.0);
        float beat = dot(place, vec3(6.1, 4.7, 5.3));
        float flicker = 1.0 + 0.05 * sin(time * 1.9 + beat) + 0.035 * sin(time * 3.1 - beat * 1.7);
        gl_FragColor = vec4(light * mix(1.0, lens * flicker, shine), 1.0);
      }
    `,
  });
}

/** Coals: dark crusts over a heat that wanders slowly through the pile. */
export function emberMaterial({ time }: RoomClock): ShaderMaterial {
  return new ShaderMaterial({
    name: 'room/embers',
    vertexColors: true,
    uniforms: { time },
    vertexShader: /* glsl */ `
      varying vec3 light, place;
      void main() {
        light = color;
        place = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 light, place;
      ${NOISE}
      void main() {
        vec2 at = vec2(place.x + place.y * 0.7, place.z - place.y * 0.4);
        float crust = noise(at * 46.0) * 0.6 + noise(at * 97.0) * 0.4;
        float breath = 0.72 + 0.5 * noise(at * 7.0 + vec2(time * 0.31, -time * 0.23));
        float heat = breath * smoothstep(0.2, 0.75, crust);
        vec3 ember = mix(vec3(0.09, 0.012, 0.004), light, heat);
        gl_FragColor = vec4(ember * (0.35 + heat), 1.0);
      }
    `,
  });
}

/** Window panes: clear in the middle, with ferns of frost growing in from every edge. */
export function frostMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'room/frost',
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 pane;
      varying vec3 place, facing, eye;
      void main() {
        pane = uv;
        place = position;
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        facing = normalMatrix * normal;
        eye = -at.xyz;
        gl_Position = projectionMatrix * at;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 pane;
      varying vec3 place, facing, eye;
      ${NOISE}
      void main() {
        vec2 at = vec2(place.x + place.z, place.y);
        vec2 off = abs(pane - 0.5) * 2.0;
        // Deeper in the corners, and most at the cold sill.
        float edge = max(off.x, off.y) + 0.24 * off.x * off.y + 0.16 * (1.0 - pane.y);
        float fern = noise(at * 17.0) * 0.55 + noise(at * 39.0 + 7.0) * 0.45;
        float needle = abs(sin((at.x * 0.8 + at.y) * 88.0 + fern * 9.0)) * abs(sin((at.x - at.y * 0.7) * 71.0 - fern * 7.0));
        float frost = smoothstep(0.74, 1.24, edge + (fern - 0.5) * 0.52);
        float grain = 0.72 + 0.5 * needle * fern;
        float rim = 1.0 - abs(dot(normalize(facing), normalize(eye)));
        vec3 ice = mix(vec3(0.075, 0.125, 0.33), vec3(0.24, 0.34, 0.62), frost * grain);
        // The room mirrored in the glass, faint and golden.
        float mirror = 0.05 + 0.26 * rim * rim * rim;
        vec3 tint = ice * frost + vec3(0.36, 0.17, 0.05) * mirror * (1.0 - frost);
        float alpha = clamp(frost * 0.86 + 0.05, 0.0, 1.0);
        gl_FragColor = vec4(tint / max(alpha, 0.05), alpha);
      }
    `,
  });
}

/** Clean glass of the display case, the cake dome and jars: seen by its edges and one soft streak. */
export function glassMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    name: 'room/glass',
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 place, facing, eye;
      void main() {
        place = position;
        vec4 at = modelViewMatrix * vec4(position, 1.0);
        facing = normalMatrix * normal;
        eye = -at.xyz;
        gl_Position = projectionMatrix * at;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 place, facing, eye;
      void main() {
        float rim = 1.0 - abs(dot(normalize(facing), normalize(eye)));
        float streak = smoothstep(0.86, 1.0, sin((place.x + place.y * 0.6 + place.z * 0.4) * 9.0 + eye.x * 0.8));
        gl_FragColor = vec4(vec3(0.85, 0.62, 0.36) * (0.012 + 0.42 * rim * rim * rim * rim + 0.028 * streak), 1.0);
      }
    `,
  });
}

export interface Flame {
  position: Vec3;
  height: number;
  radius: number;
  /** 0 is the deep orange cloak of a fire, 1 its pale yellow heart. */
  heat: number;
  /** How far it leans and licks, in heights. Candles hardly move. */
  sway: number;
  /** Less than one for the glow that hangs around a fire. */
  strength?: number;
}

/** Soft tongues of flame. They bend and stretch in the shader, so that a frame only sets the time. */
export function flameMaterial({ time }: RoomClock): ShaderMaterial {
  return new ShaderMaterial({
    name: 'room/flames',
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { time },
    vertexShader: /* glsl */ `
      attribute vec4 lick;
      uniform float time;
      varying vec3 facing, eye;
      varying float up, heat, strength;
      void main() {
        float seed = lick.x;
        strength = lick.w;
        heat = lick.y;
        float sway = lick.z;
        up = position.y;
        vec3 p = position;
        float a = time * (3.1 + seed * 1.7) + seed * 40.0;
        float b = time * (5.3 + seed * 2.3) - seed * 23.0;
        // Tongues reach and sink back, and their tips run ahead of their feet.
        float reach = 1.0 + sway * (0.17 * sin(a * 0.71) + 0.12 * sin(b));
        p.y *= reach;
        float curl = up * up * sway;
        float thin = 1.0 - 0.22 * sway * sin(b * 0.8 - up * 5.0) * up;
        p.xz *= thin;
        vec4 at = instanceMatrix * vec4(p, 1.0);
        float size = length(instanceMatrix[1].xyz);
        at.x += size * curl * (0.34 * sin(a - up * 3.4) + 0.16 * sin(b * 1.3 - up * 6.0));
        at.z += size * curl * 0.2 * cos(a * 0.9 - up * 3.0);
        vec4 view = modelViewMatrix * at;
        facing = normalMatrix * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
        eye = -view.xyz;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 facing, eye;
      varying float up, heat, strength;
      void main() {
        // Looking through the middle there is more flame than at the rim, so the outline melts away.
        float body = max(0.0, dot(normalize(facing), normalize(eye)));
        float soft = body * body * (0.45 + 0.55 * body);
        float foot = smoothstep(0.02, 0.3, up), tip = 1.0 - smoothstep(0.45, 1.0, up);
        vec3 cloak = mix(vec3(1.05, 0.25, 0.012), vec3(0.8, 0.1, 0.004), up);
        vec3 heart = mix(vec3(2.3, 1.12, 0.13), vec3(2.0, 0.62, 0.03), up);
        gl_FragColor = vec4(mix(cloak, heart, heat) * soft * foot * (0.12 + 0.88 * tip) * strength, 1.0);
      }
    `,
  });
}

export function flames(material: ShaderMaterial, list: readonly Flame[], name: string): InstancedMesh {
  const tongue = template((b) => {
    b.use('paint');
    const rows = 12;
    lathe(b, Array.from({ length: rows + 1 }, (_, i) => {
      const y = i / rows;
      return [Math.sin(Math.PI * Math.min(1, y * 0.98 + 0.02) ** 0.62) ** 0.9 * (1 - 0.25 * y), y] as const;
    }), { segments: 14, crease: 9 });
  });
  const geometry = tongue.buffers.get('paint')!.toGeometry(false);
  const mesh = new InstancedMesh(geometry, material, list.length);
  mesh.name = name;
  const matrix = new Matrix4(), turn = new Quaternion(), at = new Vector3(), size = new Vector3();
  const lick = new Float32Array(list.length * 4);
  list.forEach((flame, i) => {
    mesh.setMatrixAt(i, matrix.compose(at.set(...flame.position), turn, size.set(flame.radius, flame.height, flame.radius)));
    lick.set([(i * 0.618 + 0.13) % 1, flame.heat, flame.sway, flame.strength ?? 1], i * 4);
  });
  geometry.setAttribute('lick', new InstancedBufferAttribute(lick, 4));
  mesh.computeBoundingSphere();
  mesh.boundingSphere!.radius += 0.3;
  mesh.renderOrder = 40;
  return mesh;
}

/** Linear light of a colour, `power` times as strong. */
export function light(hex: string, power: number): readonly [number, number, number] {
  const c = new Color(hex);
  return [c.r * power, c.g * power, c.b * power];
}
