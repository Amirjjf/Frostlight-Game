import type { SurfaceId } from '../contracts';

export const surfaceHeader = /* glsl */ `
  uniform sampler2D finishTile;
  uniform float tileRate;
`;

// Preserve Three's vertex colour, instancing, environment and shadow paths.
// The UV attribute defaults to a constant on geometry without a UV buffer.
// Its screen-space gradients also catch collapsed UVs on extrusion caps.
const detail = /* glsl */ `
  vec3 worldN = transformNormalByInverseViewMatrix(normal, viewMatrix);
  vec3 coord = frostPosition * tileRate;
  vec2 st = frostUv * tileRate;
  vec2 sx = dFdx(st), sy = dFdy(st);
  float area = sx.x * sy.y - sx.y * sy.x;
  bool mapped = abs(area) > 1e-14;
  vec3 qx = dFdx(-vViewPosition), qy = dFdy(-vViewPosition);
  vec4 field;
  vec2 tileCoord;
  if (mapped) {
    tileCoord = st;
    field = texture2D(finishTile, st);
    vec3 T = cross(qy, normal) * sx.x + cross(normal, qx) * sy.x;
    vec3 B = cross(qy, normal) * sx.y + cross(normal, qx) * sy.y;
    vec2 slope = field.rg * 2.0 - 1.0;
    normal = normalize(normal + normalize(T) * slope.x + normalize(B) * slope.y);
  } else {
    vec3 w = abs(worldN);
    w = w * w; w *= w;
    w /= max(0.0001, w.x + w.y + w.z);
    vec4 a = texture2D(finishTile, coord.zy);
    vec4 b = texture2D(finishTile, coord.xz);
    vec4 c = texture2D(finishTile, coord.xy);
    field = w.x * a + w.y * b + w.z * c;
    tileCoord = w.y > max(w.x, w.z) ? coord.xz : (w.x > w.z ? coord.zy : coord.xy);
    vec3 slope = w.x * vec3(0.0, a.g * 2.0 - 1.0, a.r * 2.0 - 1.0)
      + w.y * vec3(b.r * 2.0 - 1.0, 0.0, b.g * 2.0 - 1.0)
      + w.z * vec3(c.r * 2.0 - 1.0, c.g * 2.0 - 1.0, 0.0);
    normal = normalize(normal + mat3(viewMatrix) * slope);
  }
  float dye = field.b * 1.7;
  diffuseColor.rgb *= dye;
  roughnessFactor = clamp(roughnessFactor + (field.a - 0.753) * 1.55, 0.075, 1.0);
`;

export function surfaceDetail(id: SurfaceId) {
  switch (id) {
    case 'cobble': return detail + /* glsl */ `
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.54, 0.65, 0.82), smoothstep(1.22, 1.58, dye));
    `;
    case 'ice': return detail + /* glsl */ `
      vec3 gaze = transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix);
      vec2 below = tileCoord + 0.028 * gaze.xz / (0.6 + abs(gaze.y));
      float buried = texture2D(finishTile, below * 1.31 + 0.32).b;
      float rim = smoothstep(0.80, 1.0, length((frostUv - 0.5) * 2.0));
      float frost = mapped ? rim * smoothstep(0.41, 0.68, buried) : 0.0;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.18, 0.42), 0.32)
        + vec3(0.21, 0.32, 0.39) * smoothstep(0.56, 0.79, buried);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.69, 0.76, 0.91), frost);
      roughnessFactor = mix(roughnessFactor, 0.71, frost);
    `;
    case 'snow':
    case 'snowPacked': return detail + /* glsl */ `
      // An extra world-scale layer keeps large sheets with normalised UVs
      // granular. Mip filtering removes the smallest crystals at distance.
      vec2 crystalUv = coord.xz + coord.y * vec2(0.37, 0.93);
      vec4 crystal = texture2D(finishTile, crystalUv * 0.35);
      vec2 grain = crystal.rg * 2.0 - 1.0;
      vec4 drift = texture2D(finishTile, crystalUv * 0.068);
      diffuseColor.rgb *= 1.0 + 2.62 * (drift.b - 0.58) + 0.97 * (crystal.b - 0.58);
      vec2 relief = grain * 0.96 + (drift.rg * 2.0 - 1.0) * 0.44;
      normal = normalize(normal + mat3(viewMatrix) * vec3(relief.x, 0.0, relief.y));
      float glitter = smoothstep(0.117, 0.15, length(grain) * ${id === 'snowPacked' ? '0.64' : '1.0'});
      vec3 eyeRay = transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix);
      glitter *= smoothstep(0.28, 0.93, dot(eyeRay, normalize(vec3(grain.x, 0.09, grain.y))));
      glitter *= 1.0 - smoothstep(2.0, 10.0, length(vViewPosition));
    `;
    default: return detail;
  }
}

export function surfaceLight(id: SurfaceId) {
  if (id === 'snow' || id === 'snowPacked') return /* glsl */ `
    float grazing = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += vec3(0.007, 0.012, 0.032) * (0.55 + grazing * grazing)
      + vec3(0.59, 0.76, 0.93) * glitter;
    // Keep even point-blank lamp reflections below the bloom extraction knee.
    float brightest = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
    outgoingLight *= min(1.0, (0.94 + 0.38 * smoothstep(0.94, 2.6, brightest)) / max(brightest, 0.001));
  `;
  if (id === 'knit' || id === 'felt' || id === 'cloth') return /* glsl */ `
    float rim = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += (0.023 + diffuseColor.rgb * 0.23) * rim * rim;
  `;
  return '';
}
