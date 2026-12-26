import {
  AdditiveBlending, BufferGeometry, Float32BufferAttribute, Group, Mesh, PlaneGeometry, ShaderMaterial, Uniform,
} from 'three';

// Each arm has two broad panes, a narrow table along its spine and a polished
// bevel all around. The back is cut the same way, for the view from the lake.
function cutGlass() {
  const vertices: number[] = [], facets: number[] = [];
  type Corner = [number, number, number];
  function corner(i: number, scale: number, z: number): Corner {
    const a = i * Math.PI / 5;
    const r = (i % 2 ? 0.348 : 0.851) * scale;
    return [Math.sin(a) * r, Math.cos(a) * r, z];
  }
  function triangle(a: Corner, b: Corner, c: Corner, cut: number) {
    vertices.push(...a, ...b, ...c);
    facets.push(cut, cut, cut);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 10; i++) {
      const j = i + side;
      // Winding seen from outside is counterclockwise.
      const tip = i % 2 ? j : i, valley = i % 2 ? i : j;
      const ridge = corner(tip, 0.304, side * 0.253);
      const notch = corner(valley, 0.921, side * 0.084);
      const end = corner(tip, 0.921, side * 0.084);
      const a = i % 2 ? notch : end, b = i % 2 ? end : notch;
      const centre: Corner = [0, 0, side * 0.325];
      if (i % 2) triangle(centre, ridge, notch, 0);
      else triangle(centre, notch, ridge, 0);
      triangle(ridge, b, a, i % 2 ? 1 : 2);
      let left = a, right = b;
      for (const [radius, z, cut] of [[0.953, 0.08, 3], [0.991, 0.053, 4], [1, 0.028, 5], [1, 0, 6]]) {
        const l = corner(i, radius, z * side), r = corner(j, radius, z * side);
        triangle(left, right, r, cut);
        triangle(left, r, l, cut);
        left = l;
        right = r;
      }
    }
  }
  const glass = new BufferGeometry();
  glass.setAttribute('position', new Float32BufferAttribute(vertices, 3));
  glass.setAttribute('cut', new Float32BufferAttribute(facets, 1));
  glass.computeVertexNormals();
  return glass;
}

const glassFragment = /* glsl */ `
  uniform float seconds, flash;
  varying vec3 local, eye, face;
  varying float facet;
  void main() {
    vec3 n = normalize(face);
    vec3 reflection = reflect(normalize(eye), n);
    float r = length(local.xy);
    // Fold to one half-arm. Distances are in metres, so the engraved
    // seams and the hairline of reflected light stay thin right to the tips.
    float a = abs(mod(atan(local.x, local.y) + 0.628319, 1.256637) - 0.628319);
    vec2 arm = r * vec2(sin(a), cos(a));
    float edge = dot(vec2(-0.941, -0.338), arm) + 0.288;
    float aa = max(fwidth(edge), 0.0005);
    float seam = 1.0 - smoothstep(0.0, 0.004 + aa, abs(edge - 0.038));
    float wire = 1.0 - smoothstep(0.0, 0.005 + aa, arm.x);
    float glint = 0.5 + 0.5 * sin(dot(reflection, vec3(7.0, 3.2, 4.0)) + seconds * 0.67);
    float ribbon = abs(reflection.y + local.y * 0.72 - 0.23 * sin(seconds * 0.75));
    float shine = exp2(-ribbon * 16.0) + 0.7 * exp2(-abs(ribbon - 0.18) * 74.0);
    float pane = facet < 0.5 ? 0.32 : (facet < 1.5 ? 0.015 : 0.73);
    if (facet > 2.5) pane = (facet < 3.5 || facet > 4.5) ? 1.0 : 0.0;
    vec3 honey = mix(vec3(0.56, 0.086, 0.004), vec3(1.86, 1.12, 0.21), pane);
    vec3 c = honey * (0.6 + 0.46 * glint + 0.4 * r);
    // A row of tiny gold grains set in the bevel, and a second star
    // engraved around the heart. Fade the grains before they alias.
    float pitch = fract(dot(arm, vec2(-0.338, 0.941)) * 29.0) - 0.5;
    vec2 bead = vec2(pitch / 29.0, edge - 0.014);
    float grains = exp2(-dot(bead, bead) * 27000.0) * (1.0 - smoothstep(0.004, 0.016, aa));
    float inlay = exp2(-abs(edge - 0.166) * 250.0);
    c += vec3(3.2, 2.8, 2.05) * (shine * (0.15 + 0.85 * pane) + 0.62 * seam + wire + grains + inlay);
    float heart = exp2(-r * r * 44.0) + 0.13 * exp2(-r * 4.2 - arm.x * 27.0);
    c += vec3(11.5, 10.37, 7.6) * heart * (1.0 + 0.09 * sin(seconds * 2.6));
    c += vec3(1.7, 1.2, 0.42) * smoothstep(12.0, 42.0, -eye.z);
    gl_FragColor = vec4(c + vec3(5.2, 4.0, 2.1) * flash, 1.0);
  }
`;

// A depth-tested aureole. Five long tapered shafts with much finer ones
// between them. The glass itself occludes the middle of the glow.
const glowFragment = /* glsl */ `
  uniform float seconds, flash, roll;
  varying vec2 offset;
  void main() {
    float r = length(offset);
    if (r > 1.0) discard;
    float a = atan(offset.x, offset.y) + roll;
    float fold = abs(fract(a * 0.795775 + 0.5) - 0.5);
    float breath = 0.91 + 0.09 * sin(2.1 * seconds);
    float fine = abs(fract(a * 2.38732 + 0.5 + 0.042 * sin(seconds)) - 0.5);
    float beams = exp2(-fold * (37.0 + r * 72.0)) * 1.4
      + exp2(-fine * 34.0) * 0.36 + exp2(-fold * 11.0) * 0.37;
    float veil = exp2(-r * 8.0) + 0.28 * exp2(-r * 4.8);
    float fade = 1.0 - smoothstep(0.48, 1.0, r);
    vec3 light = vec3(1.0, 0.39, 0.064) * veil * (0.52 + flash * 1.9)
      + vec3(1.0, 0.72, 0.32) * beams * exp2(-r * 5.3) * (breath + 1.3 * flash);
    gl_FragColor = vec4(light * fade, 1.0);
  }
`;

export function christmasStar() {
  const root = new Group();
  root.name = 'Christmas Star';
  const flash = new Uniform(0), seconds = new Uniform(0), roll = new Uniform(0);
  const jewel = new Mesh(cutGlass(), new ShaderMaterial({
    uniforms: { seconds, flash },
    vertexShader: `
      attribute float cut;
      varying vec3 local, eye, face;
      varying float facet;
      void main() {
        local = position;
        facet = cut;
        face = normalMatrix * normal;
        eye = (modelViewMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * vec4(eye, 1.0);
      }
    `,
    fragmentShader: glassFragment,
  }));
  const glow = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    blending: AdditiveBlending, transparent: true, depthWrite: false,
    uniforms: { seconds, flash, roll },
    vertexShader: `
      uniform float flash;
      varying vec2 offset;
      void main() {
        offset = position.xy;
        vec4 eye = modelViewMatrix[3];
        float size = length(modelViewMatrix[0].xyz);
        // Keep a soft ray visible even at the far end of the Row.
        eye.xy += offset * size * (3.9 + flash * 3.6 + min(1.6, -eye.z * 0.021));
        gl_Position = projectionMatrix * eye;
      }
    `,
    fragmentShader: glowFragment,
  }));
  glow.frustumCulled = false;
  root.add(jewel, glow);
  return {
    root,
    update(time: number, power: number, tilt: number, yaw: number, spin: number) {
      seconds.value = time;
      flash.value = power;
      roll.value = spin;
      jewel.rotation.set(tilt, yaw, spin, 'YXZ');
    },
    dispose() {
      jewel.geometry.dispose();
      jewel.material.dispose();
      glow.geometry.dispose();
      glow.material.dispose();
    },
  };
}
