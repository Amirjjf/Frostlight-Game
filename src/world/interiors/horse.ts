import type { Vec3 } from '../../contracts';
import { blob, egg, melt, rod } from '../kit/blob';
import { linearRgb, template, type Builder } from '../kit/builder';
import { clamp, noise2, smoothstep } from '../kit/math';
import { ball, beam, box, curve, extrude, tube, type Point2 } from '../kit/shapes';
import { GOLD } from './tones';

/** Radius of the rockers. The horse rolls around a point at this height. */
export const ROCKER = 1.15;

/**
 * Dapple-grey rocking horse, 0.95 m tall, looking along +Z, its rockers touching the floor at the origin.
 * The big one and the toys on the shelves are the same carving, which takes a while to make.
 */
export function rockingHorse(b: Builder): void {
  b.stamp((carving ??= template(carved)));

  // Rockers: two bows of red wood with a golden line, joined by steps.
  const half = 0.42, n = 14;
  const bow = (inner: number, outer: number): Point2[] => {
    const at = (q: number, i: number): Point2 => { const a = -half + (2 * half * i) / n; return [Math.sin(a) * q, ROCKER - Math.cos(a) * q]; };
    return [...Array.from({ length: n + 1 }, (_, i) => at(outer, i)), ...Array.from({ length: n + 1 }, (_, i) => at(inner, n - i))];
  };
  for (const s of [-1, 1]) {
    b.at({ x: s * 0.15, ry: -Math.PI / 2 }, () => {
      b.use('paint', '#b3242d');
      extrude(b, bow(ROCKER - 0.055, ROCKER), 0.036, 0.008);
      b.use('paint', GOLD);
      extrude(b, bow(ROCKER - 0.033, ROCKER - 0.022), 0.041, 0.003);
    });
  }
  b.use('paint', '#1f7048');
  for (const a of [-0.3, 0, 0.3]) box(b, 0, ROCKER - Math.cos(a) * (ROCKER - 0.06) + 0.012, Math.sin(a) * (ROCKER - 0.06), 0.32, 0.022, 0.09, 0.007);

  // Saddle on a gold-edged cloth, girth, bridle and reins.
  const cloth = (w: number, d: number, lift: number, color: string) => {
    b.use('paint', color);
    b.at({ y: 0.55, z: -0.02 }, () => b.at({ rx: Math.PI / 2 }, () => {
      const arcs = 9;
      const point = (i: number, q: number, z: number) => { const a = ((i / arcs) * 2 - 1) * w; return [Math.sin(a) * (0.143 + q), z, -Math.cos(a) * (0.153 + q)] as const; };
      for (let i = 0; i < arcs; i++) {
        const [p, q, u, v] = [point(i, lift, -d), point(i + 1, lift, -d), point(i + 1, lift, d), point(i, lift, d)];
        const id = ([x, y, z]: Vec3, k: number) => { const a = (((i + k) / arcs) * 2 - 1) * w; return b.v(x, y, z, Math.sin(a), 0, -Math.cos(a), x, y); };
        b.quad(id(p, 0), id(q, 1), id(u, 1), id(v, 0));
        b.quad(id(v, 0), id(u, 1), id(q, 1), id(p, 0));
      }
    }));
  };
  cloth(1.5, 0.135, 0.008, GOLD);
  cloth(1.46, 0.122, 0.011, '#b3242d');
  b.use('paint', '#7a4426');
  b.at({ y: 0.715, z: -0.02 }, () => {
    b.at({ rx: -0.06 }, () => ball(b, 0, 0, 0, 0.088, 16, 9, 0.3));
    b.at({ z: -0.085, y: 0.02, rx: -0.5 }, () => ball(b, 0, 0, 0, 0.07, 12, 8, 0.5));
    ball(b, 0, 0.03, 0.075, 0.022, 9, 6);
  });
  b.use('paint', GOLD);
  for (const s of [-1, 1]) {
    tube(b, [[s * 0.125, 0.6, 0.0], [s * 0.155, 0.46, 0.01], [s * 0.158, 0.38, 0.01]], 0.006, 5);
    tube(b, [[s * 0.158, 0.38, -0.022], [s * 0.158, 0.345, -0.03], [s * 0.158, 0.345, 0.05], [s * 0.158, 0.38, 0.042]], 0.007, 5, true);
    tube(b, curve([[s * 0.052, 0.8, 0.43], [s * 0.085, 0.76, 0.28], [s * 0.05, 0.735, 0.06]], 5), 0.006, 5);
    ball(b, s * 0.05, 0.802, 0.43, 0.013, 8, 5);
  }
  const ring = (y: number, z: number, w: number, h: number, tilt: number) => b.at({ y, z, rx: tilt }, () => tube(b, Array.from({ length: 14 }, (_, i) => [Math.sin((i / 14) * 6.283) * w, Math.cos((i / 14) * 6.283) * h, 0] as const), 0.0065, 5, true));
  ring(0.808, 0.437, 0.047, 0.052, 0.85);
  ring(0.86, 0.352, 0.058, 0.076, 1.25);

  // Mane and tail in thick locks.
  for (let i = 0; i < 15; i++) {
    const t = i / 14, y = 0.965 - t * 0.27, z = 0.29 - t * 0.12 - Math.sin(t * 3.1) * 0.015;
    b.use('paint', i % 2 ? '#f6ecd6' : '#e6d5b2');
    for (const s of [-1, 1]) tube(b, curve([[0, y, z], [s * 0.05, y - 0.005, z - 0.02], [s * 0.078, y - 0.07, z - 0.01], [s * 0.07, y - 0.125, z + 0.012]], 3), (u) => 0.021 - 0.014 * u, 6);
  }
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283, x = Math.sin(a) * 0.024, y = Math.cos(a) * 0.02;
    b.use('paint', i % 2 ? '#f6ecd6' : '#e6d5b2');
    tube(b, curve([[x * 0.5, 0.65 + y * 0.5, -0.3], [x, 0.67 + y, -0.38], [x * 1.9, 0.56 + y, -0.45], [x * 1.7, 0.42 + y, -0.44], [x * 0.7, 0.34 + y, -0.47]], 3), (t) => 0.021 - 0.015 * t * t, 6);
  }
  b.use('paint', '#b3242d');
  beam(b, [-0.026, 0.655, -0.345], [0.026, 0.655, -0.345], 0.03, 0.05, { bevel: 0.012 });
}

/** Grain of the carved body. */
const GRAIN = 0.03;
let carving: Builder | undefined;

function carved(m: Builder): void {
  m.use('paint');
  const legs = ([[0.075, 0.5, 0.17, 0.125, 0.3, 0.29, 0.145, 0.105, 0.36], [0.075, 0.5, -0.2, 0.125, 0.3, -0.27, 0.145, 0.105, -0.36]] as const).flatMap(([x, y, z, kx, ky, kz, fx, fy, fz]) => [-1, 1].flatMap((s) => [
    rod([s * x, y, z], [s * kx, ky, kz], 0.042), rod([s * kx, ky, kz], [s * fx, fy, fz], 0.027),
  ]));
  const trunk = melt(0.09, egg(0, 0.55, 0.0, 0.128, 0.142, 0.29), egg(0, 0.57, 0.17, 0.115, 0.14, 0.14), egg(0, 0.57, -0.2, 0.125, 0.135, 0.135), rod([0, 0.63, 0.2], [0, 0.87, 0.31], 0.066));
  const head = melt(0.05, rod([0, 0.89, 0.32], [0, 0.79, 0.45], 0.05), egg(0, 0.765, 0.475, 0.038, 0.04, 0.046));
  blob(m, melt(0.05, trunk, melt(0.03, ...legs), head), [-0.22, 0.03, -0.46], [0.22, 1.0, 0.58], GRAIN);
  const buffer = m.buffers.get('paint')!, coat = linearRgb('#efe4d0'), dapple = linearRgb('#a9a39d'), hoof = linearRgb('#4a3226'), nose = linearRgb('#d9a893');
  for (let i = 0; i < buffer.vertices; i++) {
    const x = buffer.pos[i * 3]!, y = buffer.pos[i * 3 + 1]!, z = buffer.pos[i * 3 + 2]!;
    const spots = smoothstep(0.5, 0.72, noise2(z * 17 + 4, y * 17 + x * 6, 71)) * smoothstep(0.42, 0.5, y) * smoothstep(0.34, 0.24, z) * 0.75;
    const low = smoothstep(0.155, 0.135, y), front = smoothstep(0.455, 0.49, z) * smoothstep(0.6, 0.7, y);
    for (const c of [0, 1, 2] as const) {
      const body = coat[c] + (dapple[c] - coat[c]) * clamp(spots, 0, 1);
      buffer.col[i * 3 + c] = (body * (1 - front) + nose[c] * front) * (1 - low) + hoof[c] * low;
    }
  }
  for (const s of [-1, 1]) {
    m.use('paint', '#efe4d0');
    tube(m, [[s * 0.03, 0.92, 0.3], [s * 0.044, 0.965, 0.3], [s * 0.04, 1.0, 0.31]], (t) => 0.02 - 0.015 * t, 7);
    m.use('paint', '#17161c');
    ball(m, s * 0.045, 0.856, 0.385, 0.0135, 9, 6);
    ball(m, s * 0.02, 0.765, 0.516, 0.006, 6, 4);
    m.use('paint', '#dc8b74');
    ball(m, s * 0.043, 0.8, 0.41, 0.012, 8, 5, 0.8);
  }
  m.use('paint', '#a8483c');
  tube(m, curve([[-0.024, 0.75, 0.508], [0, 0.742, 0.52], [0.024, 0.75, 0.508]], 3), 0.003, 4);
}
