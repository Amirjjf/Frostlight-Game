import {
  AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, Group, InstancedBufferAttribute, InstancedMesh, Matrix4, Mesh, Points, ShaderMaterial, Vector3,
  type Material,
} from 'three';
import type { MaterialLibrary, Vec3 } from '../../contracts';
import { template, type Builder } from '../kit/builder';
import { resolveMaterial } from '../kit/instances';
import type { Dice } from '../kit/math';
import { arc, ball, beam, box, curve, extrude, lathe, surface, tube, type Point2 } from '../kit/shapes';
import type { RoomClock } from './light';
import type { Room } from './room';
import { rockingHorse, ROCKER } from './horse';
import { bow } from '../parts/greenery';
import { CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';
import { caneModel, dome, foldedStar } from './wares';

/** What moves in the Christmas shop: the train under the ceiling, the ornaments on their threads, the horse, the dancer and the snow in the great globe. */

const meshes = (model: Builder, material: (key: string) => Material): Mesh[] => [...model.buffers].map(([key, buffer]) => new Mesh(buffer.toGeometry(true), material(key)));
const library = (materials: MaterialLibrary) => (key: string) => resolveMaterial(materials, key as Parameters<typeof resolveMaterial>[1], 'row');

// ---------------------------------------------------------------- the railway

/** Closed line round the room, its corners rounded, at even steps. `x`, `z`, and the unit vector to its inner side. */
export interface Railway {
  readonly length: number;
  readonly count: number;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly inX: Float32Array;
  readonly inZ: Float32Array;
}

/** `corners` run so that the inside lies to the right of the way, seen from above with +Z down. */
export function railway(corners: readonly Point2[], cut: number, step = 0.06): Railway {
  const n = corners.length, line: Point2[] = [];
  for (let i = 0; i < n; i++) {
    const p = corners[(i + n - 1) % n]!, c = corners[i]!, q = corners[(i + 1) % n]!;
    const toward = (e: Point2): Point2 => { const l = Math.hypot(e[0] - c[0], e[1] - c[1]); return [c[0] + ((e[0] - c[0]) / l) * cut, c[1] + ((e[1] - c[1]) / l) * cut]; };
    const from = toward(p), to = toward(q);
    for (let k = 0; k <= 16; k++) {
      const t = k / 16, a = (1 - t) ** 2, d = 2 * t * (1 - t), e = t * t;
      line.push([from[0] * a + c[0] * d + to[0] * e, from[1] * a + c[1] * d + to[1] * e]);
    }
  }
  const run = [0];
  for (let i = 1; i <= line.length; i++) run.push(run[i - 1]! + Math.hypot(line[i % line.length]![0] - line[i - 1]![0], line[i % line.length]![1] - line[i - 1]![1]));
  const length = run[line.length]!, count = Math.round(length / step);
  const x = new Float32Array(count), z = new Float32Array(count), inX = new Float32Array(count), inZ = new Float32Array(count);
  for (let i = 0, k = 0; i < count; i++) {
    const s = (length * i) / count;
    while (run[k + 1]! < s) k++;
    const t = (s - run[k]!) / (run[k + 1]! - run[k]! || 1), p = line[k]!, q = line[(k + 1) % line.length]!;
    x[i] = p[0] + (q[0] - p[0]) * t;
    z[i] = p[1] + (q[1] - p[1]) * t;
  }
  for (let i = 0; i < count; i++) {
    const a = (i + 1) % count, o = (i + count - 1) % count, dx = x[a]! - x[o]!, dz = z[a]! - z[o]!, l = Math.hypot(dx, dz) || 1;
    inX[i] = -dz / l;
    inZ[i] = dx / l;
  }
  return { length, count, x, z, inX, inZ };
}

const GAUGE = 0.044;
/** The train is modelled 0.1 m wide and runs a little larger. */
const GROWN = 1.32;

/** Board under the ceiling at height y, with sleepers, rails, a little golden fence and coloured lights along its edge. */
export function trackBoard(r: Room, line: Railway, y: number, half: number): void {
  const { b } = r, { count, x, z, inX, inZ, length } = line;
  const strip = (o0: number, y0: number, o1: number, y1: number, shade: number) => surface(b, count + 1, 2, (i, j, out) => {
    const k = i % count, o = j ? o1 : o0;
    out[0] = x[k]! + inX[k]! * o;
    out[1] = j ? y1 : y0;
    out[2] = z[k]! + inZ[k]! * o;
  }, { wrap: true, uv: (i, j) => [(i / count) * length, j * Math.hypot(o1 - o0, y1 - y0)], shade: () => shade });
  b.use('timber', HONEY.panel);
  strip(half, y, -half, y, 1);
  strip(-half, y - 0.045, half, y - 0.045, 0.9);
  b.use('paint', RUBY, 1.15);
  strip(half + 0.004, y - 0.05, half + 0.004, y + 0.012, 1);
  const along = (o: number, py: number, step: number): Vec3[] => Array.from({ length: Math.floor(count / step) }, (_, i) => [x[i * step]! + inX[i * step]! * o, py, z[i * step]! + inZ[i * step]! * o]);
  b.use('glass', GOLD);
  tube(b, along(half + 0.007, y + 0.012, 2), 0.008, 5, true);
  tube(b, along(half + 0.007, y - 0.048, 2), 0.006, 5, true);
  tube(b, along(half - 0.012, y + 0.075, 2), 0.0055, 5, true);
  for (let i = 0; i < count; i += 4) b.at({ x: x[i]! + inX[i]! * (half - 0.012), y, z: z[i]! + inZ[i]! * (half - 0.012) }, () => lathe(b, [[0.005, 0], [0.008, 0.035], [0.005, 0.075], [0, 0.09]], { segments: 5, crease: 9 }));
  b.use('glass', '#c9ccd4');
  for (const s of [-1, 1]) tube(b, along(s * GAUGE * GROWN, y + 0.021, 2), 0.0045, 4, true);
  for (let i = 0; i < count; i += 1) r.put('sleeper', (m) => { m.use('timber', '#7a4c2a'); beam(m, [-0.09, 0.008, 0], [0.09, 0.008, 0], 0.026, 0.014, { bevel: 0.003 }); }, { x: x[i], y, z: z[i], ry: Math.atan2(-inZ[i]!, inX[i]!) });
  // Coloured lights hang in small bows below the edge.
  const bulbs = ['ruby', 'gold', 'green', 'gold', 'blue', 'amber', 'pink', 'gold'] as const, every = 3;
  for (let i = 0, k = 0; i < count; i += every, k++) r.bulb(x[i]! + inX[i]! * (half + 0.02), y - 0.075 - 0.022 * Math.abs(Math.sin((k * Math.PI) / 4)), z[i]! + inZ[i]! * (half + 0.02), bulbs[k % 8]!, 0.0185, 7);
  b.use('paint', '#1f4636');
  const wire = Array.from({ length: Math.floor(count / every) }, (_, k): Vec3 => { const i = k * every; return [x[i]! + inX[i]! * (half + 0.017), y - 0.058 - 0.022 * Math.abs(Math.sin((k * Math.PI) / 4)), z[i]! + inZ[i]! * (half + 0.017)]; });
  tube(b, wire, 0.0035, 4, true);
}

const wheel = (b: Builder, z: number, radius: number, color: string) => {
  for (const s of [-1, 1]) b.at({ x: s * GAUGE, y: radius, z, rz: (-s * Math.PI) / 2 }, () => {
    b.use('paint', color);
    lathe(b, [[radius, -0.008], [radius, 0.008], [radius * 0.72, 0.012], [0, 0.006]], { segments: 16 });
    b.use('paint', GOLD);
    ball(b, 0, 0.011, 0, radius * 0.28, 8, 5);
  });
};

/** The engine and what it pulls, each looking along +Z with its wheels on y = 0. */
const CARS: readonly ((b: Builder) => void)[] = [
  (b) => {
    for (const z of [-0.09, -0.02, 0.05]) wheel(b, z, 0.032, '#c0232e');
    wheel(b, 0.115, 0.022, '#c0232e');
    b.use('paint', '#1b1a20');
    box(b, 0, 0.05, 0, 0.085, 0.022, 0.32, 0.005);
    b.use('glass', '#1f7a4e');
    b.at({ y: 0.115, z: -0.045, rx: Math.PI / 2 }, () => lathe(b, [[0.05, 0], [0.05, 0.19], [0.044, 0.203], [0, 0.206]], { segments: 24 }));
    b.use('glass', GOLD);
    for (const z of [-0.01, 0.06, 0.125]) b.at({ y: 0.115, z, rx: Math.PI / 2 }, () => lathe(b, [[0.05, -0.007], [0.0545, 0], [0.05, 0.007]], { segments: 24, crease: 9 }));
    b.at({ y: 0.158, z: 0.105 }, () => lathe(b, [[0.017, 0], [0.015, 0.045], [0.031, 0.08], [0.031, 0.09], [0.02, 0.088], [0, 0.07]], { segments: 18, crease: 0.9 }));
    b.at({ y: 0.16, z: 0.035 }, () => ball(b, 0, 0.004, 0, 0.022, 12, 7));
    b.use('paint', '#c0232e');
    for (const s of [-1, 1]) {
      box(b, s * 0.05, 0.095, -0.115, 0.01, 0.075, 0.1, 0.003);
      for (const z of [-0.158, -0.072]) box(b, s * 0.05, 0.165, z, 0.011, 0.075, 0.013, 0.003);
    }
    box(b, 0, 0.1, -0.163, 0.1, 0.085, 0.01, 0.003);
    b.use('paint', GOLD);
    b.at({ y: 0.207, z: -0.115 }, () => box(b, 0, 0, 0, 0.135, 0.016, 0.14, 0.007));
    b.use('paint', '#c0232e');
    b.at({ y: 0.036, z: 0.172, rx: -0.5 }, () => box(b, 0, 0, 0, 0.1, 0.012, 0.055, 0.004));
    // The driver is made of snow.
    b.use('paint', '#fbf8f2');
    ball(b, 0, 0.13, -0.115, 0.034, 12, 8);
    ball(b, 0, 0.178, -0.113, 0.024, 12, 8);
    b.use('paint', '#e07a28');
    ball(b, 0, 0.177, -0.087, 0.006, 6, 4);
  },
  (b) => {
    wagon(b, '#1f7048', 0.2, 0.05);
    b.use('coal', '#2a2622');
    for (let i = 0; i < 16; i++) ball(b, Math.sin(i * 2.4) * 0.028, 0.098 + (i % 3) * 0.008, -0.07 + (i / 15) * 0.14, 0.018, 6, 4, 0.8);
  },
  (b) => {
    wagon(b, '#c0232e', 0.27, 0.04);
    for (const [z, x, w, h, paper, ribbon] of [[-0.075, 0.004, 0.08, 0.085, '#1f7048', GOLD], [0.022, -0.012, 0.07, 0.06, CREAM, '#c0232e'], [0.09, 0.014, 0.06, 0.09, '#2b5fc4', CREAM], [-0.02, 0.0, 0.055, 0.15, '#dba544', '#8c2a30']] as const) {
      b.use('paint', paper);
      box(b, x, 0.08 + h / 2, z, w, h, w * 0.86, 0.004);
      b.use('paint', ribbon);
      box(b, x, 0.08 + h / 2, z, w * 0.18, h + 0.004, w * 0.86 + 0.004, 0.002);
      box(b, x, 0.08 + h / 2, z, w + 0.004, h + 0.004, w * 0.16, 0.002);
      for (const s of [-1, 1]) ball(b, x + s * 0.012, 0.086 + h, z, 0.011, 7, 5, 0.7);
    }
  },
  (b) => {
    wagon(b, '#2b5fc4', 0.27, 0.052);
    ['#c21f2e', '#e2ab42', '#1d7a4e', '#dc7597', '#efe3cb', '#c21f2e', '#7747b4', '#e2ab42', '#2b9a8c', '#c21f2e', '#efe3cb'].forEach((color, i) => {
      b.use('glass', color);
      const top = i > 7;
      ball(b, top ? 0 : (i % 2 ? 0.023 : -0.023), top ? 0.142 : 0.105, top ? -0.06 + (i - 8) * 0.06 : -0.09 + (i >> 1) * 0.06, 0.028, 12, 8);
    });
  },
  (b) => {
    wagon(b, '#dba544', 0.27, 0.03);
    b.use('paint', '#f4f1ea');
    box(b, 0, 0.078, 0, 0.085, 0.02, 0.24, 0.008);
    for (const [z, h] of [[-0.07, 0.15], [0.01, 0.2], [0.085, 0.13]] as const) b.at({ z, y: 0.085 }, () => {
      b.use('paint', '#25694a');
      for (let k = 0; k < 4; k++) lathe(b, [[h * (0.25 - k * 0.045), h * (0.1 + k * 0.2)], [h * (0.1 - k * 0.02), h * (0.33 + k * 0.2)], [0, h * (0.42 + k * 0.2)]], { segments: 14, crease: 9, shape: (a) => 1 + 0.07 * Math.cos(a * 7) });
      b.use('paint', '#7a4c2a');
      lathe(b, [[h * 0.05, 0], [h * 0.05, h * 0.14]], { segments: 6 });
    });
  },
  (b) => {
    // Caboose in ruby with a lantern roof.
    wheel(b, -0.075, 0.024, GOLD);
    wheel(b, 0.075, 0.024, GOLD);
    b.use('paint', '#1b1a20');
    box(b, 0, 0.045, 0, 0.09, 0.018, 0.26, 0.004);
    b.use('paint', '#c0232e');
    box(b, 0, 0.105, 0, 0.095, 0.1, 0.19, 0.005);
    b.use('paint', '#f3ead6');
    b.at({ y: 0.16, rx: Math.PI / 2 }, () => b.at({ y: -0.125 }, () => lathe(b, [[0.066, 0], [0.066, 0.25]], { segments: 14, from: Math.PI / 2, to: Math.PI * 1.5, oval: 0.42 })));
    b.at({ y: 0.158 }, () => box(b, 0, 0, 0, 0.13, 0.008, 0.25, 0.003));
    b.use('paint', GOLD);
    for (const s of [-1, 1]) for (const z of [-0.055, 0.055]) b.at({ x: s * 0.048, y: 0.112, z, ry: (s * Math.PI) / 2 }, () => box(b, 0, 0, 0, 0.055, 0.05, 0.006, 0.002));
    for (const z of [-0.128, 0.128]) box(b, 0, 0.085, z, 0.09, 0.006, 0.005, 0.002);
  },
];

function wagon(b: Builder, color: string, long: number, side: number): void {
  wheel(b, -long * 0.3, 0.024, '#c0232e');
  wheel(b, long * 0.3, 0.024, '#c0232e');
  b.use('paint', color);
  box(b, 0, 0.055, 0, 0.092, 0.022, long, 0.005);
  for (const s of [-1, 1]) {
    box(b, s * 0.046, 0.06 + side / 2, 0, 0.008, side, long, 0.003);
    box(b, 0, 0.06 + side / 2, s * (long / 2 - 0.004), 0.09, side, 0.008, 0.003);
    b.use('paint', GOLD);
    box(b, s * 0.047, 0.061 + side, 0, 0.012, 0.007, long + 0.004, 0.002);
    b.use('paint', color);
  }
  b.use('paint', '#1b1a20');
  beam(b, [0, 0.045, long / 2], [0, 0.045, long / 2 + 0.05], 0.01, 0.008, { bevel: 0.002 });
}

const PITCH = 0.325 * GROWN;

export interface Moving {
  readonly parts: readonly (Group | InstancedMesh | Points)[];
  update(time: number): void;
}

/** The train on its way. `start` is how far along the line it stands at time 0. */
export function train(materials: MaterialLibrary, shine: Material, line: Railway, y: number, start: number): Moving {
  const cars = CARS.map((draw, i) => {
    const car = new Group();
    car.name = `train ${i}`;
    car.scale.setScalar(GROWN);
    car.add(...meshes(template(draw), library(materials)));
    const lights = template((b) => {
      b.use('paint');
      if (i === 0) { b.rgb(3.2, 1.9, 0.75); ball(b, 0, 0.115, 0.166, 0.017, 10, 7, 1); }
      if (i === CARS.length - 1) {
        b.rgb(1.7, 0.85, 0.24);
        for (const s of [-1, 1]) for (const z of [-0.055, 0.055]) box(b, s * 0.0515, 0.112, z, 0.004, 0.036, 0.04, 0.001);
        b.rgb(3.2, 0.3, 0.2);
        ball(b, 0, 0.13, -0.1, 0.011, 8, 5);
      }
    });
    for (const buffer of lights.buffers.values()) if (buffer.indices) car.add(new Mesh(buffer.toGeometry(true), shine));
    return car;
  });
  const { count, length, x, z } = line, at = { x: 0, z: 0 };
  const point = (s: number) => {
    const k = ((((s % length) + length) % length) / length) * count, i = Math.floor(k) % count, n = (i + 1) % count, t = k - Math.floor(k);
    at.x = x[i]! + (x[n]! - x[i]!) * t;
    at.z = z[i]! + (z[n]! - z[i]!) * t;
  };
  return {
    parts: cars,
    update(time) {
      const head = start + time * 0.42;
      for (let i = 0; i < cars.length; i++) {
        const s = head - i * PITCH - (i ? 0.02 : 0);
        point(s - 0.11);
        const bx = at.x, bz = at.z;
        point(s + 0.11);
        const car = cars[i]!;
        // Wheels stand on the rails, and the joints rock every car a little.
        car.position.set((at.x + bx) / 2, y + 0.024 + 0.0012 * Math.sin(s * 34), (at.z + bz) / 2);
        car.rotation.y = Math.atan2(at.x - bx, at.z - bz);
        car.rotation.z = 0.012 * Math.sin(s * 11);
      }
    },
  };
}

// ---------------------------------------------------------------- ornaments on threads

/** Models of radius 1, hung by their upper end. */
const HANGING: readonly ((b: Builder) => void)[] = [
  (b) => { b.use('paint', CREAM, 1.08); b.at({ y: -1 }, () => foldedStar(b, 1, 8, 0.46, 0.4)); b.use('paint', '#c8202f'); b.at({ y: -1, z: 0.4 }, () => ball(b, 0, 0, 0, 0.08, 8, 5)); b.at({ y: -1, z: -0.4 }, () => ball(b, 0, 0, 0, 0.08, 8, 5)); },
  (b) => {
    // Glass ball with a spiral of gold, which shows how it turns.
    const n = 24, rows = 14;
    b.use('glass', '#c21f2e');
    b.at({ y: -1.15 }, () => {
      ball(b, 0, 0, 0, 1, n, rows);
      b.use('glass', '#e2ab42');
      for (let k = 0; k < 4; k++) tube(b, Array.from({ length: 17 }, (_, i): Vec3 => { const e = -1.25 + (i / 16) * 2.5, a = (k / 4) * 6.283 + e * 0.9; return [Math.sin(a) * Math.cos(e) * 1.0, Math.sin(e) * 1.0, Math.cos(a) * Math.cos(e) * 1.0]; }), 0.045, 5);
      lathe(b, [[0.24, 0.94], [0.24, 1.12], [0, 1.16]], { segments: 10 });
    });
  },
  (b) => {
    // Snowflake sawn from thin wood and gilded.
    b.use('glass', '#e6b34c');
    b.at({ y: -1 }, () => {
      for (let k = 0; k < 6; k++) b.at({ rz: (k / 6) * 6.283 }, () => {
        beam(b, [0, 0, 0], [0, 0.98, 0], 0.1, 0.07, { bevel: 0.02 });
        for (const [y, l] of [[0.42, 0.26], [0.68, 0.2]] as const) for (const s of [-1, 1]) beam(b, [0, y, 0], [s * l, y + l * 0.75, 0], 0.075, 0.06, { bevel: 0.016 });
        ball(b, 0, 0.96, 0, 0.085, 8, 5);
      });
      ball(b, 0, 0, 0, 0.17, 10, 7, 0.9);
    });
  },
  (b) => {
    // Dove of white wood with fanned wings.
    b.at({ y: -0.9 }, () => {
      b.use('paint', '#f7f0e2');
      b.at({ rx: Math.PI / 2 - 0.12 }, () => lathe(b, [[0, -0.75], [0.1, -0.5], [0.2, -0.1], [0.21, 0.2], [0.12, 0.45], [0, 0.55]], { segments: 14, crease: 9 }));
      ball(b, 0, 0.2, 0.58, 0.17, 12, 8);
      for (const s of [-1, 1]) b.at({ x: s * 0.12, y: 0.1, z: 0.05, rz: s * 0.45 }, () => b.at({ rx: -Math.PI / 2 }, () => extrude(b, s > 0
        ? [[0, -0.25], [0.5, -0.12], [0.95, -0.42], [0.86, 0.02], [0.4, 0.3], [0, 0.25]] : [[0, -0.25], [0, 0.25], [-0.4, 0.3], [-0.86, 0.02], [-0.95, -0.42], [-0.5, -0.12]], 0.05, 0.015)));
      b.at({ z: -0.75, y: 0.09, rx: -Math.PI / 2 + 0.2 }, () => extrude(b, [[-0.08, 0.2], [-0.32, -0.3], [0.32, -0.3], [0.08, 0.2]], 0.045, 0.012));
      b.use('paint', GOLD);
      b.at({ y: 0.19, z: 0.74, rx: Math.PI / 2 }, () => lathe(b, [[0.05, 0], [0, 0.14]], { segments: 7 }));
      b.use('paint', '#c8202f');
      ball(b, 0, 0.05, 0.62, 0.05, 7, 5);
      b.use('paint', '#1b1a20');
      for (const s of [-1, 1]) ball(b, s * 0.135, 0.24, 0.66, 0.026, 6, 4);
    });
  },
];

export interface Hung {
  /** Where the thread is tied, and how long it is. */
  readonly at: Vec3;
  readonly drop: number;
  readonly model: number;
  readonly size: number;
}

/** Threads are part of the room. The ornaments on them turn, each at its own pace, and swing a little. */
export function ornaments(r: Room, materials: MaterialLibrary, list: readonly Hung[], dice: Dice): Moving {
  const { b } = r, material = library(materials), parts: InstancedMesh[] = [];
  const sets = HANGING.map((draw, model) => {
    const mine = list.filter((each) => each.model === model), n = mine.length;
    const matrices = new InstancedBufferAttribute(new Float32Array(n * 16), 16), tints = new InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3);
    matrices.setUsage(DynamicDrawUsage);
    for (const [key, buffer] of template(draw).buffers) {
      if (!buffer.indices || !n) continue;
      const mesh = new InstancedMesh(buffer.toGeometry(true), material(key), 0);
      mesh.name = `hanging ${model}:${key}`;
      mesh.instanceMatrix = matrices;
      mesh.instanceColor = tints;
      mesh.count = n;
      mesh.frustumCulled = false;
      parts.push(mesh);
    }
    return { mine, matrices, seeds: mine.map(() => [dice.range(0, 6.28), dice.range(0.16, 0.42) * (dice.chance(0.5) ? 1 : -1), dice.range(0.6, 1.1)] as const) };
  });
  b.use('cloth', '#c9a25a');
  for (const { at: [x, y, z], drop } of list) tube(b, [[x, y, z], [x, y - drop - 0.01, z]], 0.0022, 3);
  const matrix = new Matrix4(), scale = new Vector3();
  const update = (time: number) => {
    for (const { mine, matrices, seeds } of sets) {
      if (!mine.length) continue;
      for (let i = 0; i < mine.length; i++) {
        const { at, drop, size } = mine[i]!, [phase, pace, swing] = seeds[i]!;
        // Threads wind up and unwind again.
        const turn = phase + time * pace + 0.8 * Math.sin(time * 0.21 + phase), lean = 0.012 * Math.sin(time * swing + phase);
        matrix.makeRotationY(turn).scale(scale.set(size, size, size)).setPosition(at[0] + lean * drop, at[1] - drop, at[2]);
        matrix.toArray(matrices.array, i * 16);
      }
      matrices.needsUpdate = true;
    }
  };
  update(0);
  return { parts, update };
}

// ---------------------------------------------------------------- horse, dancer and the great globe

/** Rolls on its bows by itself: somebody has just climbed down, and it never quite comes to rest. */
export function horse(materials: MaterialLibrary, x: number, z: number, turn: number): Moving {
  const root = new Group(), rocker = new Group();
  root.name = 'rocking horse';
  root.position.set(x, 0.002, z);
  root.rotation.y = turn;
  rocker.add(...meshes(template((b) => b.at({ y: -ROCKER }, () => rockingHorse(b))), library(materials)));
  root.add(rocker);
  return {
    parts: [root],
    update(time) {
      const a = (0.075 + 0.045 * Math.sin(time * 0.27)) * Math.sin(time * 2.05);
      rocker.rotation.x = a;
      rocker.position.set(0, ROCKER, ROCKER * a);
    },
  };
}

/** Lacquered music box with its lid up, 0.34 m wide, facing +Z. The dancer is a part of her own. */
export function musicBox(r: Room): void {
  const { b } = r, w = 0.34, d = 0.24, h = 0.13;
  b.use('glass', '#8c1f2b');
  box(b, 0, h / 2 + 0.018, 0, w, h, d, 0.012, 4);
  b.use('glass', GOLD);
  for (const y of [0.02, h + 0.014]) for (const s of [-1, 1]) {
    box(b, 0, y, (s * d) / 2, w + 0.012, 0.012, 0.012, 0.004);
    box(b, (s * w) / 2, y, 0, 0.012, 0.012, d + 0.012, 0.004);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.at({ x: sx * (w / 2 - 0.01), z: sz * (d / 2 - 0.01) }, () => lathe(b, [[0.012, 0], [0.02, 0.008], [0.014, 0.022]], { segments: 10, crease: 9 }));
    ball(b, (sx * w) / 2, h + 0.022, (sz * d) / 2, 0.011, 8, 5);
  }
  b.at({ y: h * 0.56, z: d / 2 + 0.002 }, () => { foldedStar(b, 0.036, 8, 0.45, 0.2); for (const s of [-1, 1]) tube(b, Array.from({ length: 14 }, (_, i): Vec3 => { const a = i * 0.5, q = 0.026 * (1 - i / 17); return [s * (0.085 + Math.cos(a) * q), Math.sin(a) * q, 0.002]; }), 0.003, 4); });
  // Key in the side.
  b.at({ x: w / 2 + 0.01, y: h * 0.55, rz: -Math.PI / 2 }, () => { lathe(b, [[0.006, 0], [0.006, 0.035]], { segments: 8 }); for (const s of [-1, 1]) b.at({ y: 0.045, z: s * 0.017 }, () => ball(b, 0, 0, 0, 0.016, 10, 6, 0.9)); });
  // Blue velvet inside, and a mirror in the lid that keeps the light.
  b.use('felt', '#24407c');
  box(b, 0, h + 0.016, 0, w - 0.022, 0.012, d - 0.022, 0.003);
  b.at({ y: h + 0.024, z: -d / 2, rx: -0.24 }, () => {
    b.use('glass', '#8c1f2b');
    box(b, 0, 0.115, -0.008, w, 0.23, 0.016, 0.006, 3);
    b.use('glass', GOLD);
    for (const [x0, y0, x1, y1] of [[-1, 0, 1, 0], [1, 0, 1, 1], [1, 1, -1, 1], [-1, 1, -1, 0]] as const) tube(b, [[x0 * (w / 2 - 0.02), 0.02 + y0 * 0.19, 0.004], [x1 * (w / 2 - 0.02), 0.02 + y1 * 0.19, 0.004]], 0.005, 6);
    b.use('glass', '#d9dbe6');
    box(b, 0, 0.115, 0.001, w - 0.045, 0.185, 0.004, 0.001);
  });
}

/** Dancer 0.2 m tall on her disc, spinning as the box plays. */
export function dancer(materials: MaterialLibrary, x: number, y: number, z: number): Moving {
  const root = new Group();
  root.name = 'dancer';
  root.position.set(x, y, z);
  root.add(...meshes(template((b) => {
    b.use('paint', GOLD);
    lathe(b, [[0.045, 0], [0.046, 0.005], [0.03, 0.009], [0, 0.009]], { segments: 20 });
    b.use('paint', '#f0c3a4');
    tube(b, [[0, 0.008, 0], [0.002, 0.05, 0], [0, 0.095, 0]], (t) => 0.004 + 0.004 * t, 7);
    tube(b, curve([[0, 0.092, 0], [0.026, 0.066, 0.012], [0.004, 0.052, 0.006]], 4), 0.006, 7);
    // Tutu in three gathered layers.
    for (const [q, py, color] of [[0.066, 0.092, '#f7d3dc'], [0.058, 0.099, '#f3aebf'], [0.048, 0.106, '#f7d3dc']] as const) {
      b.use('paint', color);
      lathe(b, [[q, py - 0.004], [q * 0.98, py], [0.012, py + 0.008]], { segments: 40, crease: 9, shape: (a, h) => 1 + (h < py + 0.004 ? 0.05 * Math.cos(a * 10) : 0) });
      lathe(b, [[0.01, py + 0.002], [q * 0.98, py - 0.005]], { segments: 40, crease: 9, shape: (a, h) => 1 + (h < py ? 0.05 * Math.cos(a * 10) : 0) });
    }
    b.use('paint', '#d95f7c');
    lathe(b, [[0.011, 0.108], [0.0125, 0.122], [0.016, 0.138], [0.009, 0.145]], { segments: 14, crease: 9 });
    b.use('paint', '#f0c3a4');
    tube(b, [[0, 0.142, 0], [0, 0.155, 0]], 0.005, 7);
    for (const s of [-1, 1]) tube(b, curve([[s * 0.013, 0.139, 0], [s * 0.034, 0.158, 0.004], [s * 0.03, 0.186, 0.002], [s * 0.007, 0.205, 0]], 4), (t) => 0.0045 - 0.0015 * t, 7);
    ball(b, 0, 0.169, 0.001, 0.0155, 14, 9, 1.08);
    b.use('paint', '#6b3a1e');
    b.at({ y: 0.173, z: -0.004 }, () => ball(b, 0, 0, 0, 0.0158, 12, 8));
    ball(b, 0, 0.19, -0.007, 0.0075, 8, 6);
    b.use('paint', '#1b1a20');
    for (const s of [-1, 1]) ball(b, s * 0.0055, 0.169, 0.0155, 0.0016, 5, 3);
  }), library(materials)));
  return { parts: [root], update: (time) => { root.rotation.y = -time * 1.25; root.position.y = y + 0.0015 * Math.sin(time * 2.5); } };
}

/** The great globe: Star Square under glass, at a radius of 0.19 m. The origin is under its foot. */
export const GLOBE = { radius: 0.19, middle: 0.265 } as const;

export function squareGlobe(r: Room): void {
  const { b, lit } = r, { radius, middle } = GLOBE;
  b.use('glass', '#7a4422');
  lathe(b, [[0.185, 0], [0.19, 0.014], [0.18, 0.03], [0.165, 0.036], [0.158, 0.07], [0.136, 0.098], [0.13, 0.11], [0, 0.11]], { segments: 40, crease: 0.7 });
  b.use('glass', GOLD);
  for (const [q, y] of [[0.167, 0.04], [0.138, 0.102]] as const) lathe(b, [[q - 0.002, y - 0.007], [q + 0.007, y], [q - 0.002, y + 0.007]], { segments: 40, crease: 9 });
  b.at({ y: 0.054, z: 0.165, rx: -0.2 }, () => { foldedStar(b, 0.015, 5, 0.44, 0.3); });
  for (const s of [-1, 1]) for (const a of [0.34, 0.68]) b.at({ ry: s * a }, () => b.at({ y: 0.054, z: 0.165, rx: -0.2 }, () => foldedStar(b, 0.015, 5, 0.44, 0.3)));
  const ground = middle - 0.085;
  r.at({ y: ground }, () => {
    b.use('paint', '#e9eef8');
    lathe(b, [[0.13, -0.075], [0.158, -0.03], [0.168, -0.004], [0.15, 0.003], [0.08, 0], [0, 0.002]], { segments: 36, crease: 9 });
    // Paved round, tracks of many feet.
    b.use('paint', '#b9a98f');
    lathe(b, [[0.082, 0.0025], [0, 0.0035]], { segments: 28 });
    // Houses shoulder to shoulder, open towards the front.
    const walls = ['#c9705c', '#7f9a7c', '#e2cfa4', '#6f86ab', '#d3a566', '#b9695e', '#94a894'];
    walls.forEach((color, i) => {
      const a = Math.PI + (i - 3) * 0.5, w = 0.054, h = 0.05 + 0.014 * ((i * 7) % 3), peak = h + 0.036;
      r.at({ x: Math.sin(a) * 0.12, z: Math.cos(a) * 0.12, ry: a + Math.PI }, () => {
        b.use('paint', color);
        extrude(b, [[-w / 2, -0.004], [w / 2, -0.004], [w / 2, h], [0, peak], [-w / 2, h]], 0.04, 0.0015);
        b.use('paint', '#f3f5fb');
        const run = Math.hypot(w / 2, peak - h) + 0.008, slope = Math.atan2(peak - h, w / 2);
        for (const s of [-1, 1]) b.at({ x: s * w * 0.27, y: (h + peak) / 2 + 0.002, rz: -s * slope }, () => box(b, 0, 0, 0, run, 0.007, 0.05, 0.003));
        r.shine('#ffb347', 1.9);
        for (const y of [0.014, 0.034, 0.052]) for (const x of [-0.015, 0, 0.015]) if (y < h) for (const z of [-0.0205, 0.0205]) box(lit, x, y, z, 0.0085, 0.011, 0.0012, 0.0004);
      });
    });
    // The church behind them.
    r.at({ x: -0.035, z: -0.142 }, () => {
      b.use('paint', '#b9a48c');
      box(b, 0, 0.07, 0, 0.034, 0.15, 0.03, 0.002);
      b.use('paint', '#4f7a78');
      lathe(b, [[0.024, 0.145], [0.02, 0.158], [0.008, 0.18], [0, 0.215]], { segments: 4, facets: true, from: Math.PI / 4, to: Math.PI * 2.25 });
      r.shine('#ffd98a', 1.7);
      lit.at({ y: 0.118, z: 0.0155, rx: Math.PI / 2 }, () => lathe(lit, [[0.0085, 0], [0, 0.001]], { segments: 12 }));
    });
    // The Great Tree with its star.
    b.use('paint', '#25694a');
    for (let k = 0; k < 7; k++) { const q = 0.047 - k * 0.0062, y = 0.01 + k * 0.0165; lathe(b, [[q, y], [q * 0.45, y + 0.016], [0, y + 0.028]], { segments: 18, crease: 9, shape: (a) => 1 + 0.09 * Math.cos(a * 9 + k) }); }
    b.use('paint', '#f3f5fb');
    for (let k = 1; k < 7; k++) { const q = 0.036 - k * 0.0052, y = 0.0155 + k * 0.0165; lathe(b, [[q, y], [q * 0.5, y + 0.0125], [0, y + 0.02]], { segments: 14, crease: 9, shape: (a) => 1 + 0.22 * Math.cos(a * 5 + k * 2) }); }
    const lights = ['ruby', 'gold', 'blue', 'gold', 'green', 'pink'] as const;
    for (let i = 0; i < 44; i++) { const f = i / 44, a = i * 2.4, q = 0.048 * (1 - f) + 0.004; r.bulb(Math.sin(a) * q, 0.013 + f * 0.108, Math.cos(a) * q, lights[i % 6]!, 0.0026, 5); }
    r.shine('#ffd98a', 2.6);
    lit.at({ y: 0.145 }, () => foldedStar(lit, 0.017, 5, 0.42, 0.3));
    // Lamps round the square, and somebody small in a green hat.
    for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.5; b.use('paint', '#2a2a30'); tube(b, [[Math.sin(a) * 0.075, 0, Math.cos(a) * 0.075], [Math.sin(a) * 0.075, 0.026, Math.cos(a) * 0.075]], 0.0011, 4); r.bulb(Math.sin(a) * 0.075, 0.029, Math.cos(a) * 0.075, 'amber', 0.0034, 6); }
    b.use('paint', '#fbfbff');
    ball(b, 0.024, 0.008, 0.066, 0.0085, 12, 8);
    ball(b, 0.024, 0.02, 0.066, 0.0066, 12, 8);
    b.use('paint', '#4f7a3f');
    b.at({ x: 0.024, y: 0.022, z: 0.066 }, () => lathe(b, [[0.0069, 0], [0.006, 0.004], [0, 0.0072]], { segments: 12, crease: 9 }));
    b.use('paint', '#c8202f');
    b.at({ x: 0.024, y: 0.0145, z: 0.066 }, () => lathe(b, [[0.0058, -0.0014], [0.0074, 0], [0.0058, 0.0014]], { segments: 12, crease: 9 }));
  });
  dome(r, 0, middle, 0, radius, 48);
}

/** Flakes that never settle, drifting round inside the great globe. */
export function globeSnow({ time }: RoomClock, x: number, y: number, z: number, dice: Dice): Points {
  const n = 130, seeds = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) seeds[i] = dice.next();
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(seeds, 3));
  const material = new ShaderMaterial({
    name: 'room/globe snow', transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { time },
    vertexShader: /* glsl */ `
      uniform float time;
      varying float bright;
      void main() {
        // Each flake sinks through the ball while the air carries it round, and starts again at the top.
        float fall = fract(position.x + time * (0.035 + 0.03 * position.y));
        float height = 0.9 - fall * 1.32;
        float wide = sqrt(max(0.0, 0.9 - height * height)) * sqrt(position.z);
        float turn = position.y * 40.0 + time * 0.16 + fall * 3.0;
        vec3 at = vec3(sin(turn) * wide, height, cos(turn) * wide) * ${GLOBE.radius.toFixed(3)};
        bright = smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.92, 1.0, fall));
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(3.4 * projectionMatrix[1][1] / max(0.1, -view.z), 1.2, 14.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float bright;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * bright * smoothstep(0.5, 0.12, d) * 0.8, 1.0);
      }`,
  });
  const points = new Points(geometry, material);
  points.name = 'globe snow';
  points.position.set(x, y, z);
  points.frustumCulled = false;
  points.renderOrder = 15;
  return points;
}

// ---------------------------------------------------------------- the lantern in the middle

/** Great paper star of many points with a light in it. The origin is its heart. */
export function starLantern(r: Room, size: number, cord: number): void {
  const { b, lit } = r, directions: Vec3[] = [];
  const g = (1 + Math.sqrt(5)) / 2;
  for (const s of [-1, 1]) for (const t of [-1, 1]) directions.push([0, s, t * g], [s, t * g, 0], [t * g, 0, s]);
  for (const x of [-1, 1]) for (const y of [-1, 1]) { for (const z of [-1, 1]) directions.push([x, y, z]); directions.push([0, x / g, y * g], [x / g, y * g, 0], [y * g, 0, x / g]); }
  lit.use('paint');
  lit.rgb(1.5, 0.84, 0.3);
  ball(lit, 0, 0, 0, size * 0.33, 16, 10);
  directions.forEach(([x, y, z], k) => {
    const l = Math.hypot(x, y, z), long = k < 12 ? size : size * 0.74, foot = size * 0.27, q = size * 0.2, ruby = k < 12;
    lit.at({ ry: Math.atan2(x, z), rx: -Math.asin(y / l), rz: k }, () => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.283, c = ((i + 1) / 4) * 6.283, m = (a + c) / 2, nx = Math.cos(m), ny = Math.sin(m), nz = q / (long - foot);
        lit.rgb(1.42, 0.7, 0.2);
        const p = lit.v(Math.cos(a) * q, Math.sin(a) * q, foot, nx, ny, nz, 0, 0), o = lit.v(Math.cos(c) * q, Math.sin(c) * q, foot, nx, ny, nz, 0, 0);
        if (ruby) lit.rgb(0.85, 0.12, 0.05);
        else lit.rgb(1.0, 0.42, 0.1);
        lit.tri(p, o, lit.v(0, 0, long, nx, ny, nz, 0, 0));
      }
    });
  });
  b.use('glass', GOLD);
  tube(b, [[0, size * 0.3, 0], [0, cord, 0]], 0.006, 6);
  b.at({ y: cord - 0.05 }, () => lathe(b, [[0.012, 0], [0.05, 0.015], [0.06, 0.05]], { segments: 16, crease: 9 }));
}

/** Arch of seven candles over a cut-out winter wood, 0.62 m wide, for the mantel. Origin at its foot, facing +Z. */
export function smallCandleArch(r: Room): void {
  const { b } = r, q = 0.27;
  b.use('timber', HONEY.beam);
  box(b, 0, 0.02, 0, 0.66, 0.04, 0.13, 0.008, 4);
  b.use('timber', '#d8ab6c');
  b.at({ y: 0.04 }, () => {
    extrude(b, [...arc(0, 0, q, 0, Math.PI, 22), ...arc(0, 0, q - 0.036, Math.PI, 0, 22)], 0.05, 0.006);
    for (const [x, h] of [[-0.17, 0.13], [-0.1, 0.17], [0.12, 0.16], [0.18, 0.11]] as const) {
      const w = h * 0.3;
      b.use('timber', '#3f7a55');
      b.at({ x, z: -0.012 }, () => extrude(b, [[-w * 0.16, 0], [w * 0.16, 0], [w * 0.16, h * 0.14], [w, h * 0.14], [w * 0.5, h * 0.42], [w * 0.74, h * 0.42], [w * 0.34, h * 0.7], [w * 0.5, h * 0.7], [0, h], [-w * 0.5, h * 0.7], [-w * 0.34, h * 0.7], [-w * 0.74, h * 0.42], [-w * 0.5, h * 0.42], [-w, h * 0.14], [-w * 0.16, h * 0.14]], 0.016, 0.003));
    }
    b.use('timber', '#c98f50');
    b.at({ x: 0.005, z: 0.012 }, () => extrude(b, [[-0.05, 0], [0.05, 0], [0.05, 0.075], [0.062, 0.075], [0, 0.135], [-0.062, 0.075], [-0.05, 0.075]], 0.016, 0.003));
    r.shine('#ffbe5c', 1.6);
    for (const x of [-0.021, 0.031]) box(r.lit, x, 0.045, 0.021, 0.02, 0.028, 0.002, 0.0006);
    for (let i = 0; i < 7; i++) {
      const a = (Math.PI * (i + 0.5)) / 7, x = Math.cos(a) * q, y = Math.sin(a) * q;
      b.use('glass', GOLD);
      b.at({ x, y: y - 0.006 }, () => lathe(b, [[0.01, 0], [0.023, 0.014], [0.025, 0.02], [0.014, 0.022]], { segments: 12, crease: 9 }));
      r.candle(x, y + 0.012, 0, 0.075, 0.0105);
    }
  });
}

/** Jar of candy canes. */
export function caneJar(r: Room, x: number, y: number, z: number): void {
  for (let i = 0; i < 6; i++) r.put('cane', caneModel, { x: x + Math.sin(i * 1.1) * 0.022, y: y + 0.02, z: z + Math.cos(i * 1.1) * 0.022, ry: i * 1.1 + 0.4, rz: -0.13, s: 0.9 + 0.08 * (i % 3) });
  const { b } = r;
  b.use('glass', FOREST);
  b.at({ x, y, z }, () => lathe(b, [[0.052, 0], [0.064, 0.02], [0.06, 0.11], [0.053, 0.12], [0.048, 0.11], [0.048, 0.03], [0, 0.03]], { segments: 22, crease: 0.9 }));
  bow(b, x, y + 0.085, z + 0.062, 0.045, RUBY);
}
