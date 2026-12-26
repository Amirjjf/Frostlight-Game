import type { SurfaceId } from '../contracts';

export const surfaceHeader = /* glsl */ `
  uniform sampler2D finishTile;
  uniform float tileRate, treeLight;
  uniform sampler2D tracks;
  uniform bool showTracks;
  uniform vec3 tracksCentre;
  uniform sampler2D groundField;
  uniform sampler2D bulbReflections;
  uniform vec2 groundCentre;
  vec4 groundAt(vec3 p) {
    vec2 uv = (p.xz - groundCentre) / 96.0;
    float fade = 1.0 - smoothstep(0.415, 0.495, max(abs(uv.x), abs(uv.y)));
    return textureLod(groundField, uv + 0.5, 0.0) * fade * (1.0 - smoothstep(0.24, 0.66, p.y));
  }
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

// Tile, colour and roughness vary by uniform. Only key on different code.
// Three keys the cloth weave define and instancing flags separately.
export function surfaceProgram(id: SurfaceId) {
  switch (id) {
    case 'snow': case 'snowPacked': return 'snow';
    case 'timber': case 'brick': case 'roofTile': case 'plaster': return 'facade';
    case 'pine': case 'paint': return 'tree';
    case 'felt': case 'knit': case 'cloth': return 'fabric';
    case 'stone': case 'cobble': case 'ice': case 'glass': return id;
    default: return 'plain';
  }
}

type Program = ReturnType<typeof surfaceProgram>;

export function surfaceDetail(id: Program) {
  switch (id) {
    case 'glass': return `if (silvered < 0.5) { ${detail} }`;
    case 'cobble': return detail + /* glsl */ `
      // The mesh supplies the dome. Keep the water film fairly smooth,
      // then filter both the rim and the physical slope before the last LOD.
      float metres = length(vViewPosition);
      float nearSett = 1.0 - smoothstep(6.0, 16.0, metres);
      float detailFade = smoothstep(5.0, 11.5, metres);
      float joint = smoothstep(0.12, 0.81, field.a) * (1.0 - detailFade);
      float wet = 1.0 - detailFade - joint;
      vec3 up = viewMatrix[1].xyz;
      normal = normalize(mix(up, mix(normal, nonPerturbedNormal, detailFade), nearSett * (0.85 - 0.54 * joint)));
      vec3 slush = vec3(0.56, 0.69, 0.88) * dye;
      vec3 crown = diffuseColor.rgb * vec3(0.74, 0.76, 0.81);
      diffuseColor.rgb = mix(vec3(0.31, 0.36, 0.48), mix(crown, slush, joint), nearSett);
      roughnessFactor = mix(0.67, clamp(roughness + (dye - 1.0) * 0.29, 0.21, 0.36), wet);
      vec3 lantern = vec3(0.0);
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
    case 'snow': return /* glsl */ `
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
      normal = normalize(normal + mat3(viewMatrix) * slope * 1.64);
      diffuseColor.rgb *= field.b * 1.72;
      vec3 lantern = vec3(0.0);
      roughnessFactor = clamp(roughnessFactor + field.a - 0.753, 0.44, 1.0);

      // One inset crystal per jittered cell. Invert the local screen-to-snow
      // Jacobian so a glint stays round even at a shallow viewing angle.
      vec2 cell = frostPosition.xz * 7.0;
      vec2 dx = dFdx(cell), dy = dFdy(cell);
      float glitter = 0.0, sparkAngle = 1.0;
      float metres = length(vViewPosition);
      // The physical gaps expose a sheet of slush below the paving.
      // Reduce its contrast too once a gap is smaller than a pixel.
      float slush = (1.0 - smoothstep(0.018, 0.04, abs(frostPosition.y + 0.043))) * smoothstep(5.0, 12.0, metres);
      diffuseColor.rgb *= 1.0 - 0.24 * slush;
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
        glitter = exp2(-dot(px, px) * 0.95) * (1.0 - smoothstep(0.10, 0.21, footprint))
          * (1.0 - smoothstep(6.0, 11.0, metres)) * smoothstep(0.6, 0.85, worldN.y);
      }
    `;
    default: return detail;
  }
}

export function surfaceLight(id: Program) {
  if (id === 'glass') return /* glsl */ `
    if (silvered > 0.5) {
      // Silvered glass reflects the sky, a dark horizon and the band of
      // lit shopfronts below. Use the smooth silhouette even at coarse LOD.
      vec3 eye = normalize(vViewPosition);
      vec3 ray = reflect(-eye, nonPerturbedNormal);
      vec3 dye = diffuseColor.rgb;
      float rim = 1.0 - saturate(dot(eye, nonPerturbedNormal));
      float sky = smoothstep(0.12, 0.85, ray.y);
      float band = exp2(-52.0 * pow(abs(ray.y + 0.36 + 0.1 * ray.x), 2.0));
      float key = saturate(dot(ray, vec3(-0.49, 0.67, 0.556)));
      float fill = saturate(dot(ray, vec3(0.81, -0.37, 0.454)));
      float gold = smoothstep(0.09, 0.31, dye.g);
      float glow = 1.0 + 0.36 * smoothstep(0.35, 1.0, treeLight);
      outgoingLight = min(outgoingLight, vec3(1.0)) * 0.38 + dye * (0.24 + 0.35 * sky)
        + vec3(0.095, 0.17, 0.34) * (sky * 0.5 + rim * rim)
        + glow * (dye + vec3(0.075, 0.035, 0.012)) * vec3(1.0, 0.74, 0.36) * (0.62 * band + 0.65 * pow(fill, 38.0))
        + vec3(1.0, 0.93, 0.78) * (0.25 * pow(key, 13.0) + 3.4 * pow(key, mix(94.0, 65.0, gold)));
    }
  `;
  if (id === 'cobble') return /* glsl */ `
    vec4 ground = groundAt(frostPosition);
    outgoingLight += ground.rgb * diffuseColor.rgb;
    // Let the slush and unresolved stones meet the surrounding snow colour.
    float gold = smoothstep(0.21, 0.56, lantern.r);
    vec3 scatter = mix(vec3(0.28, 0.51, 0.92), vec3(1.0, 0.73, 0.42), gold);
    outgoingLight += (1.0 - nearSett + nearSett * joint) * (scatter * lantern.r - lantern + vec3(0.008, 0.021, 0.053));
    vec3 film = transformNormalByInverseViewMatrix(normal, viewMatrix);
    float grazing = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
    vec2 uv = (frostPosition.xz - cameraPosition.xz + film.xz * (0.58 + 0.16 * metres)) / 28.0 + 0.5;
    vec3 lights = textureLod(bulbReflections, uv, 0.0).rgb;
    // Project the (blurred) outline of the reflected fir onto each wet
    // stone. The existing film normal breaks it into little gold streaks.
    vec3 mirrored = reflect(frostPosition - cameraPosition, film);
    float along = -dot(frostPosition.xz, mirrored.xz) / max(0.001, dot(mirrored.xz, mirrored.xz));
    float height = along * mirrored.y;
    float width = 8.6 - 0.28 * clamp(height, 0.0, 26.0);
    vec2 miss = frostPosition.xz + along * mirrored.xz;
    float fir = smoothstep(0.0, 4.0, height) * (1.0 - smoothstep(21.0, 28.0, height))
      * (1.0 - smoothstep(0.0, width * width, dot(miss, miss)));
    lights += vec3(0.44, 0.235, 0.064) * fir * (0.53 + 0.47 * treeLight);
    outgoingLight += wet * (lights * (0.27 + grazing) + vec3(0.019, 0.046, 0.091) * grazing * grazing);
    outgoingLight *= 1.0 - vec3(0.84, 0.77, 0.59) * ground.a;
    float peak = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
    outgoingLight *= min(1.0, 1.24 / max(peak, 0.001));
  `;
  if (id === 'snow') return /* glsl */ `
    float grazing = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight -= lantern;
    vec4 ground = groundAt(frostPosition);
    outgoingLight += ground.rgb * diffuseColor.rgb * max(0.0, worldN.y);
    outgoingLight += vec3(0.008, 0.023, 0.058) * (0.48 + grazing * grazing);
    // Keep a tight golden centre. A much fainter skirt reaches the outer
    // walks without carrying the lamp grade across the whole square.
    float radius = treeLight < 0.0 ? 100.0 : length(frostPosition.xz);
    float restored = smoothstep(0.38, 1.0, treeLight);
    float tree = (1.0 - smoothstep(5.5, 18.0, radius)) * (0.59 + 0.41 * restored);
    float pool = tree * (1.0 - smoothstep(0.35, 2.8, frostPosition.y));
    float halo = (1.0 - smoothstep(7.0, 25.0, radius)) * (0.54 + 0.46 * restored);
    outgoingLight += vec3(0.17, 0.082, 0.016) * halo * diffuseColor.rgb * max(0.0, worldN.y);
    lantern.r += (0.16 * tree + 0.1 * pool) * diffuseColor.r * (0.7 + 0.3 * worldN.y);
    // The light comes from the boughs, so drifts that face the tree catch it
    // and their backs stay blue. Without that the snow looks like sand.
    float facing = saturate(dot(worldN, normalize(vec3(-frostPosition.x, 6.0, -frostPosition.z))));
    outgoingLight *= 1.0 - vec3(0.0, 0.03, 0.15) * pool;
    outgoingLight += vec3(0.62, 0.4, 0.15) * pool * facing * facing * (0.48 + 0.52 * diffuseColor.r);
    // Let light catch the crests before grading the pool. Compress the
    // incident light so the brightest part still shows relief and glints.
    vec2 drift = mat2(0.066, 0.041, -0.035, 0.053) * frostPosition.xz;
    float roll = (textureLod(finishTile, drift, 2.45).b - 0.582) * max(0.0, worldN.y);
    float warmth = lantern.r * (1.0 + 5.0 * roll);
    float gold = smoothstep(0.21, 0.56, warmth);
    vec3 scatter = mix(vec3(0.26, 0.49, 0.94), vec3(1.0, 0.755, 0.41), gold);
    float closePool = (1.0 - smoothstep(4.0, 12.0, metres)) * gold;
    scatter += vec3(0.0, 0.075, 0.155) * closePool;
    scatter.b += 0.09 * smoothstep(0.52, 1.38, warmth);
    outgoingLight += scatter * (warmth / (1.0 + 0.48 * warmth));
    outgoingLight *= 1.0 + vec3(6.0, 4.7, 3.1) * roll;
    // Broad snowfield bounce on the sides of small snow sculptures and
    // drift edges. Leave contact at the base and upward-facing paths alone.
    float reflectedSky = smoothstep(0.04, 0.27, frostPosition.y) * (1.0 - smoothstep(1.0, 2.4, frostPosition.y));
    reflectedSky *= (1.0 - 0.75 * worldN.y * worldN.y) * (1.0 - gold);
    outgoingLight += diffuseColor.rgb * vec3(0.134, 0.158, 0.208) * reflectedSky;
    vec3 local = frostPosition - tracksCentre;
    float range = max(max(abs(local.x), abs(local.z)), 24.0 * abs(local.y));
    if (showTracks && range < 8.0) {
      vec2 uvTrack = local.xz / 16.0 + 0.5;
      float height = textureLod(tracks, uvTrack, 0.0).r;
      // Shade the inside lip facing the moon and catch light on the far edge.
      float slopeLight = height - textureLod(tracks, uvTrack - vec2(0.62, 0.78) / 256.0, 0.0).r;
      float mask = (1.0 - smoothstep(6.0, 8.0, range)) * smoothstep(0.55, 0.9, worldN.y);
      outgoingLight *= 1.0 + (slopeLight * 0.56 - vec3(0.83, 0.68, 0.46) * (128.0 / 255.0 - height)) * mask;
    }
    glitter *= 1.0 - smoothstep(0.0, 0.095 + 0.15 * gold + 0.18 * pool, sparkAngle);
    outgoingLight += vec3(0.8, 0.93, 1.0) * glitter * (0.46 + 0.7 * gold + 0.72 * pool);
    outgoingLight *= 1.0 - vec3(0.84, 0.77, 0.59) * ground.a;
    // Keep even point-blank lamp reflections below the bloom extraction knee.
    float brightest = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
    outgoingLight *= min(1.0, (0.94 + 0.38 * smoothstep(0.94, 2.6, brightest)) / max(brightest, 0.001));
  `;
  if (id === 'fabric') return /* glsl */ `
    float rim = 1.0 - clamp(dot(nonPerturbedNormal, normalize(vViewPosition)), 0.0, 1.0);
    outgoingLight += (0.023 + diffuseColor.rgb * 0.23) * rim * rim;
  `;
  if (id === 'facade' || id === 'stone') return /* glsl */ `
    // Snow across the open plaza reflects sky onto the elevations. A
    // glancing key picks out the side faces of bays and stone mouldings.
    float plaza = 1.0 - smoothstep(36.0, 46.0, length(frostPosition.xz));
    float side = max(0.0, dot(worldN, vec3(-0.77, 0.49, 0.41)));
    float bounce = 1.0 - 0.72 * abs(worldN.y);
    vec3 reflected = diffuseColor.rgb * (vec3(0.057, 0.084, 0.142) * bounce
      + vec3(0.134, 0.184, 0.282) * side * side);
    float grey = dot(reflected, vec3(0.213, 0.715, 0.072));
    outgoingLight += plaza * mix(reflected, grey * vec3(0.87, 0.98, 1.27), 0.34);
    ${id === 'stone' ? `
      vec4 ground = groundAt(frostPosition);
      outgoingLight += ground.rgb * diffuseColor.rgb * max(0.0, worldN.y);
      outgoingLight *= 1.0 - vec3(0.84, 0.77, 0.59) * ground.a;
    ` : ''}
  `;
  if (id === 'tree') return /* glsl */ `
    float tree = (1.0 - smoothstep(7.0, 9.0, length(frostPosition.xz))) * smoothstep(0.5, 2.0, frostPosition.y);
    float lit = 0.48 + 0.75 * smoothstep(0.34, 1.0, treeLight);
    float crown = smoothstep(16.0, 24.0, frostPosition.y);
    float wrap = 0.85 + 0.15 * worldN.y + 0.48 * crown;
    outgoingLight += tree * wrap * (diffuseColor.rgb * (vec3(0.055, 0.105, 0.16)
      + lit * vec3(0.84, 0.46, 0.12)) + lit * vec3(0.032, 0.012, 0.003));
  `;
  return '';
}
