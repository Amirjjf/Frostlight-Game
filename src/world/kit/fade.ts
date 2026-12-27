import { DoubleSide, Vector3, Vector4, type Material, type Texture } from 'three';
import { needles } from './needles';

/**
 * Lets an instance change its detail level without anybody seeing it. Over a stretch of the way both levels are drawn, and
 * every pixel belongs to exactly one of them: first few to the new one, then more and more. The share follows from the
 * distance alone, so nothing flickers for somebody who stands on the border or turns back there.
 *
 * A house or a lamp has no place of its own in the shader, because a whole street is one mesh. Those share by time instead.
 */

/** Share of the distance to a border over which the two levels fade into each other, unless a set asks for another. */
export const BLEND = 0.34;
/** Around a tall core, the parts behind it fade to the last level between these two cosines. */
export const BEHIND = { from: -0.22, to: -0.4 } as const;

/** The eye that the levels are chosen for. One for all sets, because they are all sorted for the same picture. */
export const levelEye = { value: new Vector3() };

export interface Span {
  /** Border to the finer level, 0 for the finest one, and border to the coarser one. Infinite for the last. */
  from: number;
  until: number;
  /** The borders count in instance scales instead of metres. */
  relative: boolean;
  blend?: number;
  /** Centre of the core, and whether this is the level for the parts behind it. */
  around?: { x: number; z: number; last: boolean } | null;
  /** Distances are taken from this place, for things on something that turns. */
  pivot?: { x: number; z: number };
}

const FAR = 1e9;

const vertexHead = /* glsl */ `
  uniform vec3 levelEye;
  uniform vec4 levelSpan;
  uniform vec4 levelCore;
  uniform float levelTime;
  flat varying vec2 levelShare;
  #ifdef NEEDLES
    varying vec2 needleAt;
  #endif
`;

const vertexBody = /* glsl */ `
  #ifdef USE_INSTANCING
  {
    vec3 seat = instanceMatrix[3].xyz - levelEye;
    float behind = 0.0;
    if (levelCore.w > 0.0) {
      // Such a part reaches out along its local Z axis. What counts is its nearest point.
      vec3 reach = instanceMatrix[2].xyz;
      seat += reach * clamp(-dot(seat, reach) / dot(reach, reach), 0.0, 1.0);
      vec2 gaze = normalize(levelEye.xz - levelCore.xy);
      behind = clamp((dot(normalize(reach.xz), gaze) - ${BEHIND.from.toFixed(2)}) / ${(BEHIND.to - BEHIND.from).toFixed(2)}, 0.0, 1.0);
    }
    float away = length(seat);
    if (levelCore.z > 0.0) away /= length(instanceMatrix[1].xyz);
    if (levelCore.z < 0.0) away = length(levelEye.xz - levelCore.xy);
    // How far the finer level has given way to this one, and this one to the coarser.
    levelShare = clamp((away - levelSpan.xz) / (levelSpan.yw - levelSpan.xz), 0.0, 1.0);
    if (levelCore.w > 1.5) levelShare.x = max(levelShare.x, behind);
    else levelShare.y = max(levelShare.y, behind);
    if (levelShare.x <= 0.0 || levelShare.y >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  }
  #else
    levelShare = levelSpan.x > 0.0 ? vec2(levelTime, 0.0) : vec2(1.0, levelTime);
  #endif
  #ifdef NEEDLES
    needleAt = uv.x > 1.5 ? uv - vec2(2.0, 0.0) : vec2(-1.0);
  #endif
`;

const fragmentHead = /* glsl */ `
  flat varying vec2 levelShare;
  #ifdef NEEDLES
    uniform sampler2D needles;
    varying vec2 needleAt;
  #endif
`;

const fragmentBody = /* glsl */ `
  float levelGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (levelGrain >= levelShare.x || levelGrain < levelShare.y) discard;
  #ifdef NEEDLES
    vec3 leaf = texture2D(needles, needleAt).rgb;
    vec2 leafX = dFdx(needleAt) * 1024.0, leafY = dFdy(needleAt) * 1024.0;
    if (needleAt.x >= 0.0) {
      // Thin needles would melt away in the smaller versions of the picture, so those count for more.
      float shrunk = max(0.0, 0.5 * log2(max(dot(leafX, leafX), dot(leafY, leafY))));
      if (leaf.g * (1.0 + 0.24 * shrunk) < 0.5) discard;
      diffuseColor.rgb *= (0.3 + 1.5 * leaf.r) * mix(vec3(0.94, 1.0, 1.04), vec3(1.2, 1.12, 0.82), leaf.b);
    }
  #endif
`;

const made = new WeakMap<Material, Map<string, Material>>();

/** The material for one level of a set. All levels share the shader and only differ in where they begin and end. */
export function levelMaterial(base: Material, { from, until, relative, blend = BLEND, around, pivot }: Span, pine: boolean): Material {
  const key = [from, until, relative, blend, around?.x, around?.z, around?.last, pivot?.x, pivot?.z, pine].join();
  const span = new Vector4(from > 0 ? from * (1 - blend) : -2, from > 0 ? from : -1, until < FAR ? until * (1 - blend) : FAR, until < FAR ? until : 2 * FAR);
  const core = around ?? pivot;
  return variant(base, key, span, new Vector4(core?.x ?? 0, core?.z ?? 0, relative ? 1 : pivot ? -1 : 0, around ? (around.last ? 2 : 1) : 0), pine);
}

/** Milliseconds in which a part of a street changes its level. */
const FADE = 500;
const time = { value: 1 };
/** Whoever has not left a round after this long is out of sight and is not waited for. */
const GONE = 1500;
let began = -Infinity, round = 0, open = 0;

/** The two materials for the parts of a mesh that are changing: what comes and what goes. */
export const partMaterials = (base: Material): readonly [Material, Material] =>
  [variant(base, 'comes', new Vector4(1, 0, 0, 0), new Vector4(), false), variant(base, 'goes', new Vector4(-1, 0, 0, 0), new Vector4(), false)];

/**
 * All changes that begin in one frame share one clock. The next ones wait until everybody has left it, or else one that is
 * drawn a moment before the end would show its old level once more. `joined` is the round that the caller is in already, or 0.
 * Returns the number of the round to take part in, or 0 if one is on its way.
 */
export function joinFade(now: number, joined = 0): number {
  if (now - began >= FADE && (open <= 0 || now - began > GONE)) {
    began = now;
    round++;
    open = 1;
    time.value = 0;
  } else if (now - began > 8) return 0;
  else if (joined !== round) open++;
  return round;
}

/** To be called once by everybody who took part, with the last picture of the round behind them. */
export function leaveFade(joined: number): void {
  if (joined === round) open--;
}

/** Moves the clock on. True when that round is over. */
export function fadeOver(joined: number, now: number): boolean {
  if (joined !== round || now - began >= FADE) return true;
  time.value = (now - began) / FADE;
  return false;
}

function variant(base: Material, key: string, span: Vector4, core: Vector4, pine: boolean): Material {
  let known = made.get(base);
  if (!known) made.set(base, (known = new Map()));
  const found = known.get(key);
  if (found) return found;

  const material = base.clone();
  // Not the name of the library's own material, which gets a variant for instances from there.
  material.name = `${base.name}/level`;
  material.defines = { ...base.defines };
  if (pine) {
    material.defines.NEEDLES = 1;
    material.side = DoubleSide;
  }
  const uniforms: Record<string, { value: number | Vector3 | Vector4 | Texture | null }> = { levelEye, levelTime: time, levelSpan: { value: span }, levelCore: { value: core } };
  if (pine) uniforms.needles = { value: needles() };
  material.onBeforeCompile = (shader, renderer) => {
    base.onBeforeCompile(shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = vertexHead + shader.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>\n${vertexBody}`);
    shader.fragmentShader = fragmentHead + shader.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${fragmentBody}`);
  };
  material.customProgramCacheKey = () => `${base.customProgramCacheKey()}/level`;
  // The library disposes what it made, and this goes with it.
  base.addEventListener('dispose', () => {
    material.dispose();
    known.delete(key);
  });
  known.set(key, material);
  return material;
}
