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
  float onTree(vec3 anchor) {
    return 1.0 - step(70.0, dot(anchor.xz, anchor.xz));
  }
  // Both the visible glass and its mirror image sample the same address,
  // permanent override and moving restoration front.
  float bulbPower(vec3 anchor, float seed, float tree) {
    vec2 address = floor(anchor.xz + 0.5);
    float keep = textureLod(permanent, (address + 128.5) / 256.0, 0.0).r;
    return max(keep, lit(anchor, seed, mix(0.62, 0.8, tree)));
  }
  float flicker(float seed) {
    float phase = seed * 31.7;
    return 1.0 + twinkle * (0.117 * sin(seconds * (1.27 + seed) + phase)
      + 0.052 * sin(seconds * 0.81 - phase));
  }
`;

export const bulb = /* glsl */ `
  float seed = lampHash(frostAnchor);
  float tree = onTree(frostAnchor);
  float power = bulbPower(frostAnchor, seed, tree);
  float phase = fract(seed + dot(frostAnchor, vec3(0.271, 0.435, 0.196)));
  float facing = max(dot(normalize(vViewPosition), nonPerturbedNormal), 0.0);
  vec3 glass = diffuseColor.rgb;
  float drive = strength * power * flicker(phase) * (0.82 + phase * 0.36);
  if (isFixture < 0.5 && strength > 1.0) {
    // Let the coloured glass itself clear the bloom threshold. A white
    // filament smaller than a pixel otherwise turns distant reds pink.
    float far = smoothstep(7.0, 19.0, length(vViewPosition));
    float core = pow(facing, 72.0) * (1.0 - far);
    float luma = dot(glass, vec3(0.213, 0.715, 0.072));
    float gain = clamp(0.61 / max(0.12, luma), 0.86, 2.45);
    float lens = 0.052 + 0.31 * facing + 1.57 * pow(facing, 5.0);
    float flux = mix(lens, 1.18, far) * gain;
    float restored = smoothstep(0.32, 1.0, treeLight);
    flux *= mix(1.0, 1.42 + 1.1 * restored, tree);
    #ifdef AMBER_GLASS
      // The spiral is amber. Leave the jewel colours in the boughs intact.
      flux *= 1.0 + tree * restored * 1.35;
    #endif
    totalEmissiveRadiance = drive * (glass * flux + core * 1.65);
  } else {
    totalEmissiveRadiance = glass * drive * (0.23 + 0.55 * facing + 0.94 * pow(facing, 28.0));
  }
  // Bloom the visible panes of lanterns, never the positions of point
  // lights. The street's strings use instanced bulbs in the same colour.
  #ifdef AMBER_GLASS
    totalEmissiveRadiance += vec3(3.2, 1.62, 0.42) * power * isFixture;
  #endif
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
  // Neighbours share a wallpaper colour, and a few pairs of windows
  // belong to the same sleepy, nearly curtained room.
  float house = fract(floor(dot(anchor, wall) * 4.0 + 0.5) * 0.381);
  float suite = fract(house + floor(dot(anchor, across) * 0.21) * 0.647 + floor(anchor.y * 0.42) * 0.319);
  float quiet = 1.0 - smoothstep(0.13, 0.23, suite);
  float opening = fract(seed * 13.7 + house);
  float depth = 0.21 + 0.42 * fract(seed * 7.3);
  vec2 offset = vec2(dot(gaze, across), gaze.y) * depth / (0.55 + abs(dot(gaze, wall)));
  vec2 back = pane - offset;
  float edge = max(abs(pane.x - 0.5), abs(pane.y - 0.5));
  float fern = 0.011 * sin(dot(pane, vec2(37.0, 13.0)) + 2.5 * sin(pane.y * 21.0))
    + 0.009 * sin(71.0 * pane.y + 2.1 * sin(58.0 * pane.x));
  float frost = smoothstep(0.397, 0.51, edge + fern + 0.051 * (1.0 - smoothstep(0.0, 0.18, pane.y)));
  float warmth = 0.54 * house + 0.46 * fract(seed * 19.0 + variant * 0.4);
  float pendant = step(0.62, opening);
  vec2 lamp = back - vec2(0.22 + 0.56 * fract(seed * 3.8), 0.32 + 0.23 * seed + 0.2 * pendant);
  float pool = exp2(-(5.0 + 8.0 * opening) * dot(lamp, lamp));
  float spot = exp2(-122.0 * dot(lamp, lamp));
  vec3 light = mix(vec3(1.0, 0.26, 0.052), vec3(1.0, 0.63, 0.24), warmth);
  light.gb *= 0.69 + 0.31 * pool;
  light += vec3(0.0, 0.12, 0.11) * spot;
  float shade = 0.051 + 0.38 * pool + (0.14 + 0.95 * opening) * spot;
  // A warm pendant behind the curtains. The brass lip occludes the
  // centre of the hot spot, leaving a cone of light below it.
  float cowl = max(abs(lamp.x) - 0.096 + 0.53 * lamp.y, abs(lamp.y - 0.066) - 0.04);
  float cord = max(abs(lamp.x) - 0.006, 0.1 - lamp.y);
  float fixture = 1.0 - smoothstep(-0.006, 0.006, min(cowl, cord));
  shade *= 1.0 - 0.94 * pendant * fixture;
  light.g *= 1.0 - 0.37 * pendant * fixture;
  vec2 cloth = pane - offset * 0.43;
  float trim = abs(cloth.x - 0.45 - 0.1 * seed) - 0.11 - 0.32 * opening
    - 0.082 * cos(4.2 * (cloth.y - 0.32)) + 0.39 * quiet;
  float drape = smoothstep(-0.012, 0.012, trim);
  shade *= mix(1.0, 0.22 + 0.082 * sin(trim * 89.0), drape);
  light *= mix(vec3(1.0), mix(vec3(0.66, 0.82, 1.0), vec3(1.0, 0.53, 0.64), house), drape);

  vec2 sill = pane - 0.13 * offset;
  float x = sill.x - (0.28 + 0.38 * warmth);
  float pot = max(abs(x) - 0.062 - sill.y * 0.11, sill.y - 0.16);
  float sprig = max(abs(x) - 0.57 * (0.38 - sill.y) + 0.024 * fract(sill.y * 15.0), 0.18 - sill.y);
  float candle = max(abs(x) - 0.036, sill.y - 0.265);
  float books = max(abs(x) - 0.114, sill.y - 0.18 - 0.055 * sin(floor(x * 16.0) * 4.0));
  float globe = min(length(vec2(x, sill.y - 0.12)) - 0.089, length(vec2(x, sill.y - 0.249)) - 0.062);
  float prop = floor(fract(seed * 11.4 + variant * 0.31) * 5.0);
  float shape = prop == 0.0 ? min(pot, sprig) : prop == 1.0 ? candle :
    prop == 2.0 ? books : prop == 3.0 ? globe : 1.0;
  float aa = max(fwidth(shape), 0.004);
  shade *= mix(0.045, 1.0, smoothstep(-aa, aa, min(shape, sill.y - 0.048)));
  vec2 flame = vec2(2.5 * x, sill.y - 0.31);
  float wick = prop == 1.0 ? exp2(-485.0 * dot(flame, flame)) : 0.0;
  light = mix(light, vec3(1.0, 0.72, 0.21), wick);
  shade += 2.4 * wick;
  float level = mix(0.35, 1.2, fract(5.3 * seed + suite)) * (1.0 - 0.59 * quiet);
  vec3 roomLight = light * shade * strength * power * level * flicker(seed);
  float glint = smoothstep(0.69, 0.72, pane.y) * smoothstep(0.58, 0.61, pane.x)
    * smoothstep(0.66, 0.94, pane.y + 0.25 * offset.y);
  totalEmissiveRadiance = mix(roomLight, roomLight * 0.46 + vec3(0.033, 0.061, 0.124), frost)
    + vec3(0.027, 0.068, 0.156) * (glint + 0.19 * abs(dot(gaze, across)));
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
  float aa = max(0.0035, max(fwidth(back.x), fwidth(back.y)));
  vec2 lamp = vec2(fract(back.x * 0.88) - 0.5, back.y - 0.71);
  float pool = exp2(-9.0 * dot(lamp, lamp));
  float shade = max(abs(lamp.x) + 0.54 * lamp.y - 0.106, abs(lamp.y - 0.047) - 0.045);
  float cord = max(abs(lamp.x) - 0.007, 0.085 - lamp.y);
  float fixture = 1.0 - smoothstep(-aa, aa, min(shade, cord));
  vec3 light = vec3(0.119, 0.044, 0.013) + vec3(0.29, 0.141, 0.042) * pool;
  light *= 1.0 - 0.85 * fixture;

  // Keep the shelf coordinates continuous across the mullions. Jitter
  // within the spare width of each bay so neighbouring lids cannot touch.
  vec2 shelf = vec2(bay, pane.y) - shift * 0.36;
  float row = step(0.36, shelf.y);
  float y = shelf.y - 0.137 - 0.258 * row;
  float pitch = 0.148 - 0.017 * row;
  float x = shelf.x / pitch + 0.38 * row;
  vec3 dice = fract((floor(x) + row * 57.0 + 13.0) * vec3(0.1031, 0.1030, 0.0973));
  dice += dot(dice, dice.yzx + 33.33);
  dice = fract((dice.xxy + dice.yzz) * dice.zyx);
  float tin = step(0.68, dice.z);
  float height = 0.086 + dice.x * 0.088;
  float radius = 0.032 + dice.y * 0.021;
  float u = (fract(x) - 0.5) * pitch + (dice.z - 0.5) * (pitch - 2.0 * radius - 0.013);
  float blur = max(0.005, aa);
  float present = step(0.125, dice.z) * (1.0 - smoothstep(0.018, 0.064, aa));
  float side = u / radius;
  float curve = sqrt(max(0.0, 1.0 - side * side));
  float v = y + 0.007 * (curve - 1.0);
  float neck = smoothstep(height - 0.043, height - 0.009, v);
  float width = radius * (1.0 - (1.0 - tin) * 0.37 * neck);
  float jar = length(max(vec2(abs(u) - width, abs(v - height * 0.5) - height * 0.5) + 0.012, 0.0)) - 0.012;
  float lidY = y - height - 0.002 + 0.003 * curve;
  float lid = length(max(vec2(abs(u) - radius * (0.74 + 0.28 * tin), abs(lidY) - 0.009) + 0.005, 0.0)) - 0.005;
  float body = present * (1.0 - smoothstep(-blur, blur, jar));
  float cap = present * (1.0 - smoothstep(-blur, blur, lid));

  // Backlit fruit, a curved meniscus and the long window reflection in
  // the glass. Tins catch a broader highlight and a rolled brass foot.
  vec3 fruit = mix(vec3(0.43, 0.105, 0.12), vec3(0.83, 0.43, 0.13), dice.y);
  vec3 enamel = mix(vec3(0.16, 0.31, 0.29), vec3(0.57, 0.21, 0.095), dice.x);
  vec3 preserve = mix(fruit, enamel, tin) * (0.44 + 0.55 * curve - 0.16 * side);
  preserve *= 0.66 + 0.34 * smoothstep(0.0, 0.037, v);
  preserve += vec3(0.36, 0.31, 0.21) * (1.0 - tin) * neck;
  float streak = exp2(-mix(32.0, 6.0, tin) * (side + 0.53) * (side + 0.53));
  float rim = mix(height - 0.033, 0.011, tin);
  float band = 1.0 - smoothstep(0.001, 0.001 + blur, abs(v - rim));
  preserve += vec3(0.49, 0.52, 0.47) * (streak * (0.64 + neck * 0.45) + 0.33 * band);
  vec3 brass = vec3(0.69, 0.46, 0.23) * (0.21 + 0.36 * curve + 0.45 * streak
    + 0.57 * smoothstep(0.004 - blur, 0.004 + blur, lidY));
  light *= 1.0 - 0.22 * present * exp2(-64.0 * y * y - 1.8 * side * side);
  light *= mix(vec3(1.0), preserve, body);
  light *= mix(vec3(1.0), brass, cap);
  light *= 1.0 - 0.69 * (1.0 - smoothstep(0.008, 0.008 + blur, abs(y + 0.012)));
  light += vec3(0.94, 0.56, 0.19) * exp2(-164.0 * dot(lamp, lamp)) * (1.0 - fixture);

  vec2 corner = min(pane, 1.0 - pane);
  float frost = 1.0 - smoothstep(0.012, 0.118, length(corner) + 0.009 * sin(97.0 * pane.y));
  // One light state for panes on the same facade.
  float seed = fract(floor(dot(anchor, wall) * 4.0 + 0.5) * 0.381);
  float power = lit(anchor, seed, 0.28);
  float reflection = 0.07 + 0.36 * abs(shift.x) + 0.21 * smoothstep(0.88, 1.0, cos(5.0 * bay + 3.0 * shift.x - pane.y));
  totalEmissiveRadiance = light * strength * power * flicker(seed) * (1.0 - 0.56 * frost)
    + vec3(0.027, 0.066, 0.15) * (frost + reflection);
  diffuseColor.rgb *= 0.084 + 0.48 * frost;
  roughnessFactor += 0.15 + 0.35 * frost;
`;
