import { ShaderMaterial } from 'three';
import type { Vec3 } from '../../contracts';
import { RoomBake } from '../interiors/bake';
import { linearRgb, type Builder, type MeshBuffer } from '../kit/builder';
import { seeded } from '../kit/math';
import { ball, beam, box, curve, lathe, pad, tube } from '../kit/shapes';
import { BRASS, IRON, PAINT, WOOD } from '../palette';
import type { DoorPlan } from './door';

/**
 * Short hallway behind a door that opens. It runs straight in and then turns behind the front wall, so whoever walks in
 * goes round a corner and is never seen to vanish. Everything is one mesh whose lamplight is painted into its vertices.
 */

/** Metres from the wall plane of the house inwards. */
export const HALL = {
  /** Back wall. */
  depth: 2.15,
  /** The straight part ends here, and the hallway opens to one side. */
  corner: 1.1,
  /** How far it goes on to that side, from the edge of the door. */
  length: 2.1,
  height: 2.42,
  /** How far somebody walks straight in before they turn. */
  reach: 1.6,
} as const;

/** Niche beside the way in, where the open leaf rests. */
const NICHE = 0.3;

/** Side to which the hallway goes on: towards the middle of the house. */
export const hallSide = (doorX: number): 1 | -1 => (doorX > 0.01 ? -1 : 1);

const PAPERS = [['#b98a4a', '#c99c5c'], ['#8f3a36', '#9e4a42'], ['#5f7d63', '#6f8d70'], ['#a4703c', '#b58350'], ['#46688a', '#557899']] as const;
const COATS = ['#8c1f2b', '#27543f', '#2f4d74', '#a8752c', '#5d3b5e'] as const;

/** Origin on the threshold, facing out along +Z. `side` is where it turns. */
export function hallway(plan: DoorPlan, width: number, side: 1 | -1, seed: number): void {
  const b = plan.hall, dice = seeded(seed + 900);
  const a = width / 2, { depth, corner, length, height } = HALL, end = a + length, near = -(a + NICHE), way = a + 0.03;
  const [paper, stripe] = PAPERS[seed % PAPERS.length], panel = PAINT.cream;
  const paint = (hex: string, shade = 1) => b.use('paint', hex, shade);
  /** Glows by itself: kept out of the lamplight by its brightness. */
  const shine = (hex: string, power: number) => { b.use('paint'); const [r, g, l] = linearRgb(hex); b.rgb(r * power, g * power, l * power); };
  const X = (u: number) => u * side;

  // Boards run across, so that they lead the eye round the corner.
  for (let z = -0.02, i = 0; z > -depth; i++) {
    const deep = 0.145, from = near, to = z - deep / 2 < -corner ? end : way;
    // Two lengths with a joint that wanders from row to row.
    const joint = from + (to - from) * dice.range(0.3, 0.7);
    for (const [p, q] of [[from, joint], [joint, to]]) {
      paint('#a8703c', dice.range(0.78, 1.12));
      box(b, X((p + q) / 2), -0.024, z - deep / 2, q - p - 0.004, 0.05, deep - 0.004, 0.005, 4);
    }
    z -= deep;
  }

  /** A wall in a frame of its own: panelled below, papered above. */
  const wall = (x: number, z: number, ry: number, w: number, from = 0) => b.at({ x, z, ry }, () => {
    const sheet = (x0: number, x1: number, y0: number, y1: number, rows: number) => {
      const ids = Array.from({ length: rows + 1 }, (_, j) => [x0, x1].map((px) => b.v(px, y0 + ((y1 - y0) * j) / rows, 0, 0, 0, 1, y0 + ((y1 - y0) * j) / rows, px)));
      for (let j = 0; j < rows; j++) b.quad(ids[j][0], ids[j][1], ids[j + 1][1], ids[j + 1][0]);
    };
    const n = Math.max(1, Math.round(w / 0.11)), dado = 0.92;
    for (let i = 0; i < n; i++) {
      paint(i % 2 ? stripe : paper);
      sheet(-w / 2 + (w * i) / n, -w / 2 + (w * (i + 1)) / n, Math.max(from, dado), height, 6);
    }
    if (!from) {
      const m = Math.max(1, Math.round(w / 0.42));
      for (let i = 0; i < m; i++) {
        const x0 = -w / 2 + (w * i) / m, fw = w / m;
        paint(panel, 0.86);
        sheet(x0, x0 + fw, 0, dado, 4);
        paint(panel);
        if (fw > 0.2) pad(b, x0 + fw / 2, 0.5, fw - 0.1, 0.62, -0.002, 0.022, 0.03);
      }
      paint(panel, 1.05);
      box(b, 0, 0.07, 0.012, w, 0.14, 0.03, 0.008, 3);
      box(b, 0, dado, 0.018, w, 0.05, 0.045, 0.012, 3);
    }
    paint(panel, 1.05);
    box(b, 0, height - 0.035, 0.02, w, 0.07, 0.05, 0.014, 3);
  });
  const quarter = Math.PI / 2;
  wall(X((near + end) / 2), -depth, 0, end - near);
  wall(X(near), -(0.26 + depth) / 2, side * quarter, depth - 0.26);
  wall(X(way), -(0.26 + corner) / 2, -side * quarter, corner - 0.26);
  wall(X((way + end) / 2), -corner, Math.PI, end - way);
  wall(X(end), -(corner + depth) / 2, -side * quarter, depth - corner);
  // The inside of the front wall: beside the niche and above the door.
  wall(X((near - a) / 2), -0.262, Math.PI, NICHE);
  wall(0, -0.262, Math.PI, width, 2.12);
  // Rounded corner post where the hallway turns.
  paint(panel, 1.05);
  beam(b, [X(way), 0, -corner], [X(way), height, -corner], 0.07, 0.07, { bevel: 0.022, up: [0, 0, 1], seg: 6 });

  // Ceiling with small beams.
  paint('#d9c39a', 0.9);
  for (const [x0, x1, z0, z1] of [[near, way, -corner, -0.26], [near, end, -depth, -corner]] as const) {
    const cols = Math.ceil((x1 - x0) / 0.35), rows = Math.ceil((z1 - z0) / 0.35);
    const ids = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols + 1 }, (_, i) => b.v(X(x0 + ((x1 - x0) * i) / cols), height, z0 + ((z1 - z0) * j) / rows, 0, -1, 0, i, j)));
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (side > 0) b.quad(ids[j][i], ids[j][i + 1], ids[j + 1][i + 1], ids[j + 1][i]);
      else b.quad(ids[j + 1][i], ids[j + 1][i + 1], ids[j][i + 1], ids[j][i]);
    }
  }
  for (const z of [-0.62, -1.18, -1.74]) {
    paint(WOOD.old, dice.range(0.8, 1));
    box(b, X((near + (z < -corner ? end : way)) / 2), height - 0.05, z, (z < -corner ? end : way) - near, 0.1, 0.1, 0.014, 4);
  }

  // Runner with a golden border, round the corner like the hallway.
  const carpet = (x0: number, x1: number, z0: number, z1: number, inset: number, y: number, hex: string) => {
    paint(hex);
    box(b, X((x0 + x1) / 2), y, (z0 + z1) / 2, x1 - x0 - inset * 2, 0.012, z1 - z0 - inset * 2, 0.005, 5);
  };
  for (const [inset, y, hex] of [[0, 0.004, '#8c1f2b'], [0.045, 0.006, '#d6a548'], [0.075, 0.008, '#9c2632']] as const) {
    carpet(-0.33, 0.33, -1.95, -0.3, inset, y, hex);
    carpet(0.33 - inset * 2, end - 0.15, -1.95, -1.28, inset, y, hex);
  }

  // Coats, scarves and hats opposite the door, in full view from the street.
  b.at({ z: -depth }, () => {
    const rail = 1.56, span = 1.12;
    paint(WOOD.plank, 1.1);
    box(b, 0, rail, 0.03, span, 0.12, 0.035, 0.012, 3);
    box(b, 0, rail + 0.24, 0.13, span + 0.06, 0.03, 0.24, 0.01, 3);
    for (const e of [-1, 1]) beam(b, [e * (span / 2 - 0.08), rail + 0.06, 0.03], [e * (span / 2 - 0.08), rail + 0.22, 0.2], 0.03, 0.04, { bevel: 0.008 });
    for (let i = 0; i < 4; i++) {
      const x = -span / 2 + (span * (i + 0.5)) / 4;
      paint(BRASS, 1.3);
      tube(b, curve([[x, rail + 0.03, 0.045], [x, rail - 0.03, 0.1], [x, rail - 0.02, 0.13], [x, rail + 0.04, 0.135]], 3), 0.01, 6);
      ball(b, x, rail + 0.05, 0.135, 0.018, 8, 6);
      const hex = COATS[(i + seed) % COATS.length];
      if (i === 2) scarf(b, x, rail + 0.03, hex, stripe);
      else coat(b, x, rail + 0.01, hex, 0.62 + ((i * 7 + seed) % 3) * 0.12, i * 1.9);
    }
    // On the shelf: a bobble hat, a parcel and a small tree.
    const shelf = rail + 0.255;
    paint('#2f6a70');
    b.at({ x: -0.36, y: shelf, z: 0.13 }, () => lathe(b, [[0.1, 0], [0.108, 0.02], [0.108, 0.055], [0.098, 0.065], [0.09, 0.11], [0.055, 0.155], [0, 0.17]], { segments: 18, crease: 0.8 }));
    paint(PAINT.cream);
    ball(b, -0.36, shelf + 0.185, 0.13, 0.036, 10, 7);
    paint(PAINT.red);
    box(b, 0.02, shelf + 0.075, 0.13, 0.2, 0.15, 0.17, 0.01);
    paint(PAINT.gold);
    box(b, 0.02, shelf + 0.075, 0.13, 0.035, 0.155, 0.175, 0.004);
    box(b, 0.02, shelf + 0.075, 0.13, 0.205, 0.155, 0.032, 0.004);
    for (const e of [-1, 1]) ball(b, 0.02 + e * 0.032, shelf + 0.17, 0.13, 0.03, 9, 6, 0.7);
    paint('#2c6a49');
    b.at({ x: 0.36, y: shelf, z: 0.13 }, () => lathe(b, [[0.02, 0], [0.02, 0.04], [0.095, 0.045], [0.045, 0.12], [0.075, 0.12], [0.03, 0.19], [0.055, 0.19], [0, 0.29]], { segments: 14, crease: 0.5 }));
    shine('#ffd58a', 2.6);
    ball(b, 0.36, shelf + 0.3, 0.13, 0.02, 8, 6);

    // Two pairs of boots below, and a picture round the corner.
    for (const [x, hex] of [[-0.3, '#4c2f22'], [0.24, '#7d2430']] as const) for (const e of [-1, 1]) b.at({ x: x + e * 0.065, z: 0.13, ry: e * 0.09 }, () => boot(b, hex));
    b.at({ x: X(a + 0.62), y: 1.5 }, () => {
      paint(PAINT.gold, 0.85);
      box(b, 0, 0, 0.018, 0.44, 0.36, 0.035, 0.014);
      paint('#20365e');
      pad(b, 0, 0, 0.36, 0.28, 0.03, 0.04, 0.004);
      paint('#dfe8f4');
      pad(b, 0, -0.09, 0.35, 0.09, 0.036, 0.044, 0.02);
      paint('#2c6a49');
      b.at({ z: 0.045, x: -0.05, y: -0.08 }, () => lathe(b, [[0.055, 0], [0.02, 0.07], [0.04, 0.07], [0, 0.17]], { segments: 7, oval: 0.2 }));
      shine('#ffd58a', 1.6);
      ball(b, 0.1, 0.07, 0.044, 0.022, 9, 6, 1);
    });
  });

  // String of lights below the cornice of the back wall.
  const bulbs = ['#ffd58a', '#ff3b4e', '#ffd58a', '#35c46a', '#ffd58a', '#3f8cff', '#ffd58a', '#ff7fb0'];
  const line: Vec3[] = Array.from({ length: 19 }, (_, i) => [X(near + 0.06 + ((end - near - 0.12) * i) / 18), height - 0.13 - 0.055 * Math.abs(Math.sin((i / 18) * Math.PI * 4)), -depth + 0.06]);
  paint('#2b4a38');
  tube(b, line, 0.011, 5);
  line.forEach(([x, y, z], i) => {
    shine(bulbs[i % bulbs.length], i % 2 ? 3 : 2.4);
    ball(b, x, y - 0.032, z + 0.012, 0.024, 8, 6, 1.2);
  });

  // Two lanterns: one over the corner, one round it.
  for (const [u, z] of [[0.02, -1.56], [a + 1.25, -1.62]] as const) {
    b.at({ x: X(u), y: 1.98, z }, () => {
      paint(IRON);
      tube(b, [[0, 0.24, 0], [0, 0.44, 0]], 0.007, 5);
      lathe(b, [[0, 0], [0.05, 0], [0.072, 0.02], [0.072, 0.035]], { segments: 6, facets: true });
      lathe(b, [[0.085, 0.165], [0.11, 0.172], [0.05, 0.225], [0.02, 0.24], [0, 0.25]], { segments: 6, facets: true });
      for (let k = 0; k < 6; k++) {
        const t = (k / 6) * Math.PI * 2;
        beam(b, [Math.sin(t) * 0.064, 0.035, Math.cos(t) * 0.064], [Math.sin(t) * 0.086, 0.17, Math.cos(t) * 0.086], 0.009, 0.009, { bevel: 0.002 });
      }
      shine('#ffcc70', 4.2);
      lathe(b, [[0.058, 0.035], [0.08, 0.166]], { segments: 6, facets: true });
    });
    plan.lamps.push(b.toWorld(X(u), 1.86, z));
  }
}

/** Coat on a hook, with folds that open towards the hem. */
function coat(b: Builder, x: number, y: number, hex: string, long: number, turn: number): void {
  b.use('paint', hex);
  b.at({ x, y: y - long - 0.05, z: 0.115 }, () => {
    lathe(b, [[0.118, 0], [0.13, 0.015], [0.122, long * 0.5], [0.118, long * 0.8], [0.095, long * 0.93], [0.045, long], [0, long + 0.012]], {
      segments: 30, crease: 9, oval: 0.62, grainUp: true, shape: (t, py) => 1 + 0.13 * Math.sin(t * 6 + turn) * (1 - py / long) ** 0.8,
    });
    for (const e of [-1, 1]) tube(b, curve([[e * 0.085, long * 0.93, 0.01], [e * 0.135, long * 0.78, 0.02], [e * 0.142, long * 0.42, 0.035]], 4), (t) => 0.034 + 0.006 * t, 9);
    b.use('paint', PAINT.cream);
    lathe(b, [[0.05, long - 0.02], [0.066, long], [0.058, long + 0.035], [0.035, long + 0.04]], { segments: 14, oval: 0.8, crease: 9 });
    b.use('paint', PAINT.gold);
    for (let i = 0; i < 3; i++) ball(b, 0.012, long * (0.78 - i * 0.2), 0.077 + i * 0.003, 0.011, 7, 5);
  });
}

function scarf(b: Builder, x: number, y: number, hex: string, second: string): void {
  // Two ends that hang from the hook, striped below and with a fringe.
  for (const [e, long] of [[-1, 0.66], [1, 0.5]] as const) {
    const at = (t: number): Vec3 => [x + e * (0.012 + 0.04 * Math.min(1, t * 3)), y + 0.01 - long * t, 0.13 + e * 0.012 - 0.03 * t];
    for (let i = 0; i < 12; i++) {
      b.use('paint', i === 7 || i === 9 ? second : hex);
      beam(b, at(i / 12), at((i + 1) / 12), 0.034, 0.078, { bevel: 0.008, up: [1, 0, 0], ends: 'none' });
    }
    b.use('paint', second);
    for (let k = -2; k <= 2; k++) { const [px, py, pz] = at(1); beam(b, [px + k * 0.016, py + 0.005, pz], [px + k * 0.018, py - 0.05, pz], 0.01, 0.01, { bevel: 0.002 }); }
  }
}

function boot(b: Builder, hex: string): void {
  b.use('paint', hex);
  lathe(b, [[0.046, 0.03], [0.044, 0.12], [0.05, 0.23], [0.042, 0.232], [0.036, 0.12]], { segments: 14, crease: 0.9 });
  b.at({ z: 0.045, y: 0.012 }, () => lathe(b, [[0.05, 0], [0.053, 0.02], [0.044, 0.055], [0.02, 0.075], [0, 0.078]], { segments: 14, crease: 9, oval: 1.65 }));
  b.use('paint', PAINT.cream);
  lathe(b, [[0.05, 0.215], [0.06, 0.228], [0.052, 0.25], [0.04, 0.25]], { segments: 12, crease: 9 });
}

/** What the lamps give by channel: golden, and a deep amber where they do not reach. */
const GOLD = [1.62, 0.98, 0.44] as const, DUSK = [0.3, 0.165, 0.085] as const;

/** Paints the light of the lamps into the colours of a hallway, with the shade of its corners and of what stands in it. */
export function lightHall(buffer: MeshBuffer, lamps: readonly Vec3[]): void {
  const { pos, nor, col, vertices } = buffer;
  const min: [number, number, number] = [Infinity, Infinity, Infinity], max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < vertices * 3; i++) {
    const k = i % 3;
    min[k] = Math.min(min[k], pos[i]);
    max[k] = Math.max(max[k], pos[i]);
  }
  const lit = new Float32Array(vertices * 3);
  for (let i = 0; i < vertices; i++) {
    const o = i * 3;
    if (Math.max(col[o], col[o + 1], col[o + 2]) > 1.45) continue;
    let sum = 0;
    for (const [x, y, z] of lamps) {
      const dx = x - pos[o], dy = y - pos[o + 1], dz = z - pos[o + 2], d2 = dx * dx + dy * dy + dz * dz;
      // Lanterns are no points, so a surface that turns away still gets some.
      sum += Math.max(0, 0.18 + (0.82 * (dx * nor[o] + dy * nor[o + 1] + dz * nor[o + 2])) / Math.sqrt(d2 + 0.01)) / (0.55 + d2);
    }
    for (let k = 0; k < 3; k++) lit[o + k] = DUSK[k] + GOLD[k] * sum;
  }
  const bake = new RoomBake(min, max), glow = col.slice(0, vertices * 3);
  bake.add(buffer);
  bake.shade(buffer, lamps.map((position) => ({ position, color: '#ffffff', intensity: 4, range: 4, district: 'row' })));
  for (let i = 0; i < vertices * 3; i++) col[i] = lit[i - (i % 3)] ? col[i] * lit[i] : glow[i];
}

/** Vertex colours as light, with a fine grain along the first texture axis. */
export const hallMaterial = () => new ShaderMaterial({
  name: 'hallway',
  vertexColors: true,
  vertexShader: /* glsl */ `
    varying vec3 light;
    varying vec2 at;
    void main() {
      light = color;
      at = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec3 light;
    varying vec2 at;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
    }
    void main() {
      float power = max(light.r, max(light.g, light.b));
      float fibre = noise(at * vec2(5.0, 90.0)) * 0.6 + noise(at * vec2(11.0, 210.0)) * 0.4;
      // The grain is finer than a pixel from across the street and would only flicker there.
      float close = 1.0 - smoothstep(0.004, 0.012, fwidth(at.y));
      gl_FragColor = vec4(light * mix(1.0, 0.8 + 0.4 * fibre, close * step(power, 1.9)), 1.0);
    }
  `,
});
