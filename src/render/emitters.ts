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
  uniform float seconds, strength, twinkle, variant, treeLight;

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
  float facing = max(dot(normalize(vViewPosition), nonPerturbedNormal), 0.0);
  float core = pow(facing, 28.0);
  vec3 glass = diffuseColor.rgb * mix(vec3(0.55), vec3(1.0), diffuseColor.rgb);
  totalEmissiveRadiance = (glass * (0.19 + facing * 0.45) + (0.88 * glass + 1.12) * core)
    * strength * power * flicker(phase) * (0.82 + phase * 0.36);
  // Bloom the visible panes of lanterns, never the positions of point
  // lights. The street's strings use instanced bulbs in the same colour.
  #ifdef AMBER_GLASS
    totalEmissiveRadiance += vec3(3.2, 1.62, 0.42) * power * isFixture;
  #endif
  if (dot(frostAnchor.xz, frostAnchor.xz) < 70.0) {
    totalEmissiveRadiance *= 0.8 + 3.9 * smoothstep(0.32, 1.0, treeLight);
  }
  diffuseColor.rgb *= 0.13;
`;

const paneGeometry = /* glsl */ `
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
`;

export const room = paneGeometry + /* glsl */ `
  float seed = fract(lampHash(anchor) + floor(anchor.y + 0.5) * 0.216 + variant * 0.37);
  float power = lit(anchor, seed, 0.16);
  vec3 gaze = transformDirectionByInverseViewMatrix(normalize(vViewPosition), viewMatrix);
  vec3 across = normalize(vec3(wall.z + 0.0001, 0.0, -wall.x));
  vec2 offset = vec2(dot(gaze, across), gaze.y) * 0.46 / (0.55 + abs(dot(gaze, wall)));
  vec2 back = pane - offset;
  float edge = max(abs(pane.x - 0.5), abs(pane.y - 0.5));
  float fern = 0.011 * sin(dot(pane, vec2(37.0, 13.0)) + 2.5 * sin(pane.y * 21.0))
    + 0.009 * sin(71.0 * pane.y + 2.1 * sin(58.0 * pane.x));
  float frost = smoothstep(0.397, 0.51, edge + fern + 0.051 * (1.0 - smoothstep(0.0, 0.18, pane.y)));
  float warmth = fract(seed * 19.0 + variant * 0.4);
  float pendant = 1.0 - mod(variant, 2.0);
  vec2 lamp = back - vec2(0.34 + 0.32 * warmth, 0.42 + 0.17 * seed + 0.13 * pendant);
  float pool = exp2(-10.0 * dot(lamp, lamp));
  float spot = exp2(-122.0 * dot(lamp, lamp));
  vec3 light = mix(vec3(1.0, 0.174, 0.021), vec3(1.0, 0.39, 0.081), pool);
  light += vec3(0.0, 0.13, 0.076) * spot;
  float shade = 0.036 + 0.44 * pool + 1.23 * spot;
  // A warm pendant behind the curtains. The brass lip occludes the
  // centre of the hot spot, leaving a cone of light below it.
  float cowl = max(abs(lamp.x) - 0.096 + 0.53 * lamp.y, abs(lamp.y - 0.066) - 0.04);
  float cord = max(abs(lamp.x) - 0.006, 0.1 - lamp.y);
  float fixture = 1.0 - smoothstep(-0.006, 0.006, min(cowl, cord));
  shade *= 1.0 - 0.94 * pendant * fixture;
  light.g *= 1.0 - 0.37 * pendant * fixture;
  vec2 cloth = pane - offset * 0.43;
  float trim = abs(cloth.x - 0.5) - 0.29 - 0.075 * cos(4.2 * (cloth.y - 0.32));
  float drape = smoothstep(-0.009, 0.009, trim + 0.057 * mod(variant, 3.0));
  shade *= mix(1.0, 0.21 + 0.093 * sin(trim * 89.0), drape);

  vec2 sill = pane - 0.13 * offset;
  float x = sill.x - (0.28 + 0.38 * warmth);
  float pot = max(abs(x) - 0.062 - sill.y * 0.11, sill.y - 0.16);
  float sprig = max(abs(x) - 0.57 * (0.38 - sill.y) + 0.024 * fract(sill.y * 15.0), 0.18 - sill.y);
  float candle = max(abs(x) - 0.036, sill.y - 0.265);
  float shape = mod(variant, 2.0) < 1.0 ? min(pot, sprig) : candle;
  float aa = max(fwidth(shape), 0.004);
  shade *= mix(0.045, 1.0, smoothstep(-aa, aa, min(shape, sill.y - 0.048)));
  vec2 flame = vec2(2.5 * x, sill.y - 0.31);
  float wick = mod(variant, 2.0) * exp2(-485.0 * dot(flame, flame));
  light = mix(light, vec3(1.0, 0.72, 0.21), wick);
  shade += 2.4 * wick;
  vec3 roomLight = light * shade * strength * power * (0.67 + 0.49 * seed) * flicker(seed);
  float glint = smoothstep(0.69, 0.72, pane.y) * smoothstep(0.58, 0.61, pane.x)
    * smoothstep(0.66, 0.94, pane.y + 0.25 * offset.y);
  totalEmissiveRadiance = mix(roomLight, roomLight * 0.46 + vec3(0.033, 0.061, 0.124), frost)
    + vec3(0.027, 0.068, 0.156) * glint;
  diffuseColor.rgb *= 0.08 + 0.44 * frost;
  roughnessFactor += 0.36 * frost;
`;

// One continuous back wall across adjacent display panes. Keep the shelves
// softly out of focus behind the modelled goods at the front of the shop.
export const shop = paneGeometry + /* glsl */ `
  vec3 along = normalize(vec3(wall.z, 0.0, -wall.x));
  vec3 gaze = normalize(cameraPosition - frostPosition);
  vec2 shift = vec2(dot(gaze, along), gaze.y) / (0.66 + abs(dot(gaze, wall)));
  float bay = dot(frostPosition, along) * 0.58;
  vec2 back = vec2(bay, pane.y) - shift * 0.52;
  float aa = max(0.009, max(fwidth(back.x), fwidth(back.y)));
  vec2 lamp = vec2(fract(back.x * 0.88) - 0.5, back.y - 0.71);
  float pool = exp2(-9.0 * dot(lamp, lamp));
  float shade = max(abs(lamp.x) + 0.54 * lamp.y - 0.106, abs(lamp.y - 0.047) - 0.045);
  float cord = max(abs(lamp.x) - 0.007, 0.085 - lamp.y);
  float fixture = 1.0 - smoothstep(-aa, aa, min(shade, cord));
  vec3 light = vec3(0.105, 0.027, 0.006) + vec3(0.32, 0.118, 0.021) * pool;
  light *= 1.0 - 0.85 * fixture;

  // Two rows of preserves, with rounded shoulders, lids and paper labels.
  vec2 shelf = vec2(bay, pane.y) - shift * 0.36;
  float row = step(0.36, shelf.y);
  float y = shelf.y - 0.137 - 0.258 * row;
  float x = shelf.x * 7.5 + 0.38 * row;
  float pick = fract(floor(x) * 0.618 + 0.19 * row);
  float u = (fract(x) - 0.5) / 7.5;
  float height = 0.071 + pick * 0.083;
  float jar = max(length(vec2(u, max(0.0, y - height + 0.016))) - 0.045, -y);
  float lid = max(abs(u) - 0.038, abs(y - height - 0.033) - 0.01);
  float glass = (1.0 - smoothstep(-aa, aa, min(jar, lid))) * smoothstep(0.08, 0.15, pick);
  float label = 1.0 - smoothstep(0.011, 0.011 + aa, abs(y - height * 0.54));
  light *= 1.0 - glass * (vec3(0.55, 0.72, 0.79) + 0.16 * pick - label * 0.34);
  light *= 1.0 - 0.8 * (1.0 - smoothstep(0.009, 0.009 + aa, abs(y + 0.012)));
  light += vec3(0.94, 0.56, 0.19) * exp2(-164.0 * dot(lamp, lamp)) * (1.0 - fixture);

  vec2 corner = min(pane, 1.0 - pane);
  float frost = 1.0 - smoothstep(0.012, 0.118, length(corner) + 0.009 * sin(97.0 * pane.y));
  // One light state for panes on the same facade.
  float seed = fract(floor(dot(anchor, wall) * 4.0 + 0.5) * 0.381);
  float power = lit(anchor, seed, 0.28);
  totalEmissiveRadiance = light * strength * power * flicker(seed) * (1.0 - 0.56 * frost)
    + vec3(0.027, 0.066, 0.15) * frost;
  diffuseColor.rgb *= 0.084 + 0.48 * frost;
  roughnessFactor += 0.15 + 0.35 * frost;
`;
