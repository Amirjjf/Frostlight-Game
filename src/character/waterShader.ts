// One transparent pass. Pool patches lie on the floor, beads and ice stars
// face the camera. All centres are world positions, even after Pip walks off.
export const waterVertex = /* glsl */ `
  attribute vec3 centre;
  attribute vec4 shape;
  varying vec2 p;
  varying vec3 at;
  flat varying vec4 style;
  void main() {
    p = position.xy;
    style = shape;
    at = centre;
    vec2 span = p * shape.xy;
    bool floorPatch = shape.z == 0.0 || shape.z == 3.0;
    if (floorPatch) at.xz += vec2(span.x, -span.y);
    vec4 eye = viewMatrix * vec4(at, 1.0);
    if (!floorPatch) eye.xy += span;
    // Bias the beads toward the eye to clear the curvature of the belly.
    float bias = shape.z == 1.0 ? shape.x * 1.35 : 0.;
    eye.xyz *= 1. - bias / max(0.2, -eye.z);
    gl_Position = projectionMatrix * eye;
  }
`;

export const waterFragment = /* glsl */ `
  uniform vec3 feet;
  uniform vec3 poolBounds;
  uniform float clock;
  varying vec2 p;
  varying vec3 at;
  flat varying vec4 style;
  float sq(vec2 v) { return dot(v, v); }

  float contour(vec2 q, float a) {
    return length(q) + 0.065 * sin(3.0*a + 0.2) + 0.045 * sin(5.0*a - 1.3) + 0.024 * sin(9.0*a);
  }
  vec4 pool() {
    float a = atan(p.y, p.x);
    float r = contour(p, a);
    float aa = max(fwidth(r), 0.006);
    float edge = 1.0 - smoothstep(0.85-aa, 0.85+aa, r);
    if (edge < 0.001) discard;
    float lip = smoothstep(0.79, 0.85, r);
    // Rings from the drips in the middle, bent so that they never line up into a grid.
    float wobble = 1.7 * sin(at.x * 11.0 + at.z * 6.0) + 1.3 * sin(at.z * 13.0 - at.x * 4.0);
    vec2 slope = p * lip * 0.22 + normalize(p + 1e-4) * 0.011 * sin(r * 17.0 + wobble - clock * 3.1) * smoothstep(0.1, 0.4, r);
    vec3 n = normalize(vec3(slope.x, 1., -slope.y));
    vec3 ray = reflect(normalize(at - cameraPosition), n);
    // Reflect the lower snowball and red collar as soft volumes. The
    // reflection slides off the patch as either Pip or the viewer moves.
    vec3 toBody = feet + vec3(0., 0.19, 0.) - at;
    vec3 toScarf = toBody + vec3(0., 0.39, 0.);
    vec3 b = toBody - ray * max(0., dot(toBody, ray));
    vec3 s = toScarf - ray * max(0., dot(toScarf, ray));
    float snow = 1.0 - smoothstep(0.33, 0.46, length(b));
    float scarf = 1.0 - smoothstep(0.23, 0.36, length(s));
    vec3 c = mix(vec3(0.038, 0.093, 0.156), vec3(0.41, 0.64, 0.84), snow);
    c = mix(c, vec3(0.38, 0.049, 0.036), scarf * (1.0 - snow));
    c *= smoothstep(0.305, 0.52, length(toBody));
    float shine = pow(max(0., dot(ray, normalize(vec3(-0.2, 0.41, 0.89)))), 72.);
    c += vec3(1., 0.62, 0.26) * shine;
    c += vec3(0.76, 0.92, 1.) * lip * (0.36 + 0.34 * sin(4.*a + 9.*ray.y));
    float streak = 1. - smoothstep(0.004, aa + 0.015, abs(r - 0.793));
    c += vec3(1.16, 1.24, 1.36) * streak * smoothstep(0.62, 1., cos(5.*a + 0.6));
    return vec4(c, edge * (0.61 + 0.26 * lip));
  }

  vec4 bead() {
    vec2 q = p * vec2(1.19 + 0.28 * p.y, 1.0);
    float rr = sq(q);
    float aa = max(0.02, fwidth(rr));
    vec3 c = mix(vec3(0.68, 0.92, 1.), vec3(0.055, 0.19, 0.31), smoothstep(-0.75, 0.21, q.y));
    c += 0.51 * smoothstep(0.62, 1., rr);
    c += vec3(1.4, 1.35, 1.23) * exp2(-15. * sq(q - vec2(-0.26, 0.39)));
    return vec4(c, (1. - smoothstep(1.-aa, 1.+aa, rr)) * 0.93);
  }

  void main() {
    if (style.z == 0.) gl_FragColor = pool();
    else if (style.z == 1.) gl_FragColor = bead();
    else if (style.z == 3.) {
      float d = length(p);
      float ring = 1. - smoothstep(0.025, 0.09 + fwidth(d), abs(d - 0.84));
      vec2 q = (at.xz - poolBounds.xy) / (poolBounds.z * vec2(1., -0.92));
      float r = contour(q, atan(q.y, q.x));
      gl_FragColor = vec4(0.76, 0.94, 1.12, ring * (1. - smoothstep(0.79, 0.85, r)));
    }
    else {
      vec2 d = abs(p);
      float rays = exp2(-21. * min(d.x, d.y) - 4. * max(d.x, d.y));
      float glow = exp2(-10. * sq(p));
      gl_FragColor = vec4(1.48, 2.13, 2.48, min(1., rays * 2. + glow * 0.43)
        * (1. - smoothstep(0.52, 1., max(d.x, d.y))));
    }
    gl_FragColor.a *= style.w;
  }
`;
