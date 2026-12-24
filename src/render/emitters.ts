export const emitterHeader = /* glsl */ `
  struct DistrictWave {
    float from;
    float to;
    float progress;
    vec3 origin;
    float spread;
  };
  uniform DistrictWave district;
  uniform sampler2D permanent;
  uniform float seconds, strength, twinkle, variant;

  float lampHash(vec3 anchor) {
    vec2 cell = floor(anchor.xz + 0.5);
    float n = mod(dot(cell, vec2(73.0, 151.0)) + 47.0, 251.0);
    return mod(n * (n + 59.0) + 17.0, 251.0) / 251.0;
  }
  float lit(vec3 anchor, float seed, float dormant) {
    float delay = district.spread * min(1.0, distance(anchor, district.origin) / 90.0);
    float front = smoothstep(delay, delay + 1.0 - district.spread, district.progress);
    float level = mix(district.from, district.to, front);
    if (seed < dormant) return 1.0;
    float start = (seed - dormant) * 0.65 / (1.0 - dormant);
    return smoothstep(start, start + 0.35, level);
  }
  float flicker(float seed) {
    float phase = seed * 31.7;
    return 1.0 + twinkle * (0.117 * sin(seconds * (1.27 + seed) + phase)
      + 0.052 * sin(seconds * 0.81 - phase));
  }
`;

export const bulb = /* glsl */ `
  float seed = lampHash(frostAnchor);
  vec2 address = floor(frostAnchor.xz + 0.5);
  float keep = texture2D(permanent, (address + 128.5) / 256.0).r;
  float power = max(keep, lit(frostAnchor, seed, 0.35));
  float phase = fract(seed + dot(frostAnchor, vec3(0.271, 0.435, 0.196)));
  totalEmissiveRadiance = diffuseColor.rgb * strength * power * flicker(phase) * (0.82 + phase * 0.36);
  diffuseColor.rgb *= 0.13;
`;

export const room = /* glsl */ `
  vec3 wall = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix);
  vec2 pane = frostUv;
  vec2 du = dFdx(pane), dv = dFdy(pane);
  float detUV = du.x * dv.y - du.y * dv.x;
  vec3 anchor = frostAnchor;
  if (abs(detUV) < 1e-14) {
    pane = fract(vec2(abs(wall.x) > abs(wall.z) ? frostPosition.z : frostPosition.x, frostPosition.y));
  } else {
    // Reconstruct the centre of each pane, including windows baked into
    // merged elevations. Seed stays constant across both triangles.
    vec2 mid = 0.5 - pane;
    vec2 delta = vec2(mid.x * dv.y - mid.y * dv.x, du.x * mid.y - du.y * mid.x) / detUV;
    anchor = frostPosition + dFdx(frostPosition) * delta.x + dFdy(frostPosition) * delta.y;
  }
  float seed = fract(lampHash(anchor) + floor(anchor.y + 0.5) * 0.216 + variant * 0.37);
  float power = lit(anchor, seed, 0.16);
  vec3 gaze = transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix);
  vec3 across = normalize(vec3(wall.z + 0.0001, 0.0, -wall.x));
  vec2 offset = vec2(dot(gaze, across), gaze.y) * 0.17 / (0.44 + abs(dot(gaze, wall)));
  vec2 back = pane - offset;
  float edge = max(abs(pane.x - 0.5), abs(pane.y - 0.5));
  float fern = 0.011 * sin(dot(pane, vec2(37.0, 13.0)) + 2.5 * sin(pane.y * 21.0))
    + 0.009 * sin(71.0 * pane.y + 2.1 * sin(58.0 * pane.x));
  float frost = smoothstep(0.397, 0.51, edge + fern + 0.051 * (1.0 - smoothstep(0.0, 0.18, pane.y)));
  float warmth = fract(seed * 19.0 + variant * 0.4);
  vec3 light = mix(vec3(1.0, 0.285, 0.072), vec3(1.0, 0.59, 0.226), warmth);
  float pool = 1.0 - smoothstep(0.08, 0.69, length(back - vec2(0.47, 0.55)));
  float shade = 0.52 + 0.62 * pool;
  float trim = abs(back.x - 0.5) - 0.26 - 0.105 * sin(back.y * 3.14);
  float drape = smoothstep(-0.02, 0.012, trim + 0.07 * mod(variant, 3.0));
  shade *= mix(1.0, 0.23 + 0.095 * sin(back.x * 73.0), drape);

  vec2 sill = pane - 0.32 * offset;
  float x = sill.x - (0.28 + 0.38 * warmth);
  float pot = max(abs(x) - 0.062 - sill.y * 0.11, sill.y - 0.16);
  float sprig = length(vec2(x * 1.5, sill.y - 0.19)) - 0.105;
  float candle = max(abs(x) - 0.036, sill.y - 0.265);
  float shape = mod(variant, 2.0) < 1.0 ? min(pot, sprig) : candle;
  float aa = max(fwidth(shape), 0.004);
  shade *= mix(0.11, 1.0, smoothstep(-aa, aa, min(shape, sill.y - 0.065)));
  vec3 roomLight = light * shade * strength * power * (0.59 + 0.61 * seed) * flicker(seed);
  totalEmissiveRadiance = mix(roomLight, roomLight * 0.53 + vec3(0.083, 0.13, 0.22), frost);
  diffuseColor.rgb *= 0.25 + 0.55 * frost;
  roughnessFactor += 0.36 * frost;
`;
