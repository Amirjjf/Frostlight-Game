import type { SurfaceId } from '../contracts';

export const surfaceHeader = /* glsl */ `
  uniform sampler2D finishTile;
  uniform float tileRate, treeLight;
  uniform sampler2D tracks;
  uniform vec3 tracksCentre;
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
    field = textureGrad(finishTile, st, sx * 1.4, sy * 1.4);
    // Filter the weave before a thread spans fewer than four screen pixels.
    #ifdef CLOTH_WEAVE
      float footprint = 52.0 * max(length(sx), length(sy));
      float fade = max(smoothstep(0.13, 0.32, footprint), smoothstep(3.0, 7.0, length(vViewPosition)));
      field = mix(field, textureLod(finishTile, st, 3.25), fade);
    #endif
    vec3 T = cross(qy, normal) * sx.x + cross(normal, qx) * sy.x;
    vec3 B = cross(qy, normal) * sx.y + cross(normal, qx) * sy.y;
    vec2 slope = field.rg * 2.0 - 1.0;
    normal = normalize(normal + normalize(T) * slope.x + normalize(B) * slope.y);
  } else {
    vec3 w = abs(worldN);
    w = w * w; w *= w;
    w /= max(0.0001, w.x + w.y + w.z);
    vec4 a = texture2D(finishTile, coord.zy, 0.5);
    vec4 b = texture2D(finishTile, coord.xz, 0.5);
    vec4 c = texture2D(finishTile, coord.xy, 0.5);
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
    case 'snowPacked': return /* glsl */ `
      // Snow caps often have pinched or normalised UVs. Blend three metric
      // projections, including their slopes, across rounded lips and ridges.
      vec3 worldN = transformNormalByInverseViewMatrix(normal, viewMatrix);
      vec3 w = worldN * worldN;
      w *= w;
      w /= w.x + w.y + w.z;
      vec3 p = frostPosition * tileRate;
      vec4 a = texture2D(finishTile, p.zy);
      vec4 b = texture2D(finishTile, p.xz);
      vec4 c = texture2D(finishTile, p.xy);
      vec4 field = w.x * a + w.y * b + w.z * c;
      vec3 slope = w.x * vec3(0.0, a.g - 0.5, a.r - 0.5)
        + w.y * vec3(b.r - 0.5, 0.0, b.g - 0.5)
        + w.z * vec3(c.r - 0.5, c.g - 0.5, 0.0);
      normal = normalize(normal + mat3(viewMatrix) * slope * 1.2);
      diffuseColor.rgb *= field.b * 1.72;
      roughnessFactor = clamp(roughnessFactor + field.a - 0.753, 0.44, 1.0);

      // One inset crystal per jittered cell. Invert the local screen-to-snow
      // Jacobian so a glint stays round even at a shallow viewing angle.
      vec2 cell = frostPosition.xz * 7.0;
      vec2 dx = dFdx(cell), dy = dFdy(cell);
      float glitter = 0.0, sparkAngle = 1.0;
      float metres = length(vViewPosition);
      if (metres < 11.0 && worldN.y > 0.6) {
        vec3 h = fract(floor(cell).xyx * vec3(0.1031, 0.1030, 0.0973));
        h += dot(h, h.yzx + 33.33);
        h = fract((h.xxy + h.yzz) * h.zyx);
        vec2 d = fract(cell) - (0.22 + 0.56 * h.xy);
        float det = dx.x * dy.y - dx.y * dy.x;
        vec2 px = vec2(d.x * dy.y - d.y * dy.x, dx.x * d.y - dx.y * d.x) / max(abs(det), 1.e-9);
        float footprint = max(length(dx), length(dy));
        vec3 eye = (cameraPosition - frostPosition) / max(metres, 0.001);
        float flash = fract(h.z + dot(eye, h.xyz * 2.0 - 1.0) * 1.7);
        sparkAngle = abs(flash - 0.5);
        glitter = exp2(-dot(px, px) * 1.35) * (1.0 - smoothstep(0.085, 0.17, footprint))
          * (1.0 - smoothstep(6.0, 11.0, metres)) * smoothstep(0.6, 0.85, worldN.y);
      }
    `;
    default: return detail;
  }
}

export function surfaceLight(id: SurfaceId) {
  if (id === 'snow' || id === 'snowPacked') return /* glsl */ `
    // Mix in linear light. Bring green up through the crossover between
    // amber direct light and violet sky, then roll towards golden cream.
    float grazing = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += vec3(0.007, 0.015, 0.032) * (0.55 + grazing * grazing);
    float tree = (1.0 - smoothstep(4.0, 13.0, length(frostPosition.xz))) * smoothstep(0.38, 1.0, treeLight);
    outgoingLight += vec3(0.26, 0.15, 0.045) * tree * diffuseColor.rgb * (0.7 + 0.3 * worldN.y);
    float warmth = max(0.0, outgoingLight.r - outgoingLight.b * 0.49);
    float neutral = smoothstep(0.014, 0.116, warmth);
    float gold = smoothstep(0.08, 0.45, warmth);
    vec3 cream = mix(vec3(0.92, 0.97, 1.16), vec3(1.0, 0.716, 0.328), gold);
    float value = max(outgoingLight.r, outgoingLight.b * 0.94);
    outgoingLight = mix(outgoingLight, cream * value, neutral);
    outgoingLight.g = max(outgoingLight.g, min(outgoingLight.b, outgoingLight.r) * 0.99);
    vec3 local = frostPosition - tracksCentre;
    float range = max(max(abs(local.x), abs(local.z)), 24.0 * abs(local.y));
    if (range < 8.0) {
      float depth = 128.0 / 255.0 - textureLod(tracks, local.xz / 16.0 + 0.5, 0.0).r;
      depth *= (1.0 - smoothstep(6.0, 8.0, range)) * smoothstep(0.55, 0.9, worldN.y);
      outgoingLight *= 1.0 - vec3(0.86, 0.71, 0.49) * depth;
    }
    glitter *= 1.0 - smoothstep(0.0, 0.037 + 0.10 * neutral, sparkAngle);
    outgoingLight += vec3(0.8, 0.93, 1.0) * glitter * (0.22 + 0.60 * neutral);
    // Keep even point-blank lamp reflections below the bloom extraction knee.
    float brightest = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
    outgoingLight *= min(1.0, (0.94 + 0.38 * smoothstep(0.94, 2.6, brightest)) / max(brightest, 0.001));
  `;
  if (id === 'knit' || id === 'felt' || id === 'cloth') return /* glsl */ `
    float rim = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += (0.023 + diffuseColor.rgb * 0.23) * rim * rim;
  `;
  if (id === 'plaster' || id === 'stone' || id === 'timber' || id === 'brick' || id === 'roofTile') return /* glsl */ `
    // Snow across the open plaza reflects sky onto the elevations. A
    // glancing key picks out the side faces of bays and stone mouldings.
    float plaza = 1.0 - smoothstep(36.0, 46.0, length(frostPosition.xz));
    float side = max(0.0, dot(worldN, vec3(-0.77, 0.49, 0.41)));
    float bounce = 1.0 - 0.72 * abs(worldN.y);
    outgoingLight += diffuseColor.rgb * plaza * (vec3(0.048, 0.086, 0.16) * bounce
      + vec3(0.116, 0.188, 0.32) * side * side);
  `;
  if (id === 'paint' || id === 'pine') return /* glsl */ `
    float tree = (1.0 - smoothstep(7.0, 9.0, length(frostPosition.xz))) * smoothstep(0.5, 2.0, frostPosition.y);
    float lit = smoothstep(0.34, 1.0, treeLight);
    float wrap = 0.55 + 0.45 * worldN.y;
    outgoingLight += tree * diffuseColor.rgb * (vec3(0.038, 0.076, 0.125)
      + lit * vec3(0.75, 0.38, 0.085)) * wrap;
  `;
  return '';
}
