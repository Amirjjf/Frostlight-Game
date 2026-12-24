import { FAR, NEAR, template, type Builder } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { clamp, fbm2, lerp, noise2, smoothstep, steps, type Dice } from '../kit/math';
import { surface } from '../kit/shapes';
import { cushionModel, SNOW } from '../kit/snow';
import { ALLEY, COURT, groundHeight, groundLevels, streetDistance, streetX, WALKS, wallDistance, wear } from '../layout';
import type { Site } from '../site';

/**
 * Two snow layers share one rounded surface: packed snow where people walk, loose drifts beside it.
 * Setts are stones of their own sunk into the packed snow, so only their worn tops come through.
 */
function layers(site: Site, columns: number, rows: number, at: (i: number, j: number) => readonly [number, number], drop = 0): void {
  const { b } = site;
  const xs = new Float32Array(columns * rows), zs = new Float32Array(columns * rows);
  const packed = new Float32Array(columns * rows), loose = new Float32Array(columns * rows), worn = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const k = j * columns + i;
      const [x, z] = at(i, j);
      xs[k] = x;
      zs[k] = z;
      const level = groundLevels(x, z);
      packed[k] = level.packed;
      loose[k] = level.loose;
      worn[k] = wear(x, z);
    }
  }
  /** True when a layer lies below the other one in all four corners of a cell. */
  const hidden = (k: number, own: Float32Array, over: Float32Array) => {
    for (const c of [k, k + 1, k + columns, k + columns + 1]) if (own[c] > over[c] - 0.004) return false;
    return true;
  };
  const deep = (k: number, step = 1) => {
    const far = Math.min(xs.length - 1, k + (columns + 1) * step);
    return wallDistance((xs[k] + xs[far]) / 2, (zs[k] + zs[far]) / 2) < -0.6;
  };
  // Both tones agree where the layers meet, so the border shows as texture and not as an outline.
  const fresh = (k: number) => 0.93 + 0.1 * noise2(xs[k] * 0.5, zs[k] * 0.5, 72);
  const trodden = (k: number) => {
    const tone = 0.8 + 0.18 * fbm2(xs[k] * 0.7, zs[k] * 0.7, 71) - 0.24 * worn[k];
    return lerp(fresh(k), tone, smoothstep(0.002, 0.035, packed[k] - loose[k]));
  };
  const draw = (height: Float32Array, over: Float32Array, shade: (k: number) => number) =>
    surface(b, columns, rows, (i, j, out) => {
      const k = j * columns + i;
      out[0] = xs[k];
      out[1] = height[k] - drop;
      out[2] = zs[k];
    }, {
      skip: (i, j) => hidden(j * columns + i, height, over) || deep(j * columns + i),
      uv: (i, j) => [xs[j * columns + i], zs[j * columns + i]],
      shade: (i, j) => shade(j * columns + i),
    });
  b.only(NEAR, () => {
    b.use('snowPacked', SNOW);
    draw(packed, loose, trodden);
    b.use('snow', SNOW);
    draw(loose, packed, fresh);
  });
  // From afar one sheet with half the grid lines does the same job.
  b.only(FAR, () => {
    b.use('snowPacked', SNOW);
    const c2 = Math.ceil((columns - 1) / 2) + 1, r2 = Math.ceil((rows - 1) / 2) + 1;
    const index = (i: number, j: number) => Math.min(rows - 1, j * 2) * columns + Math.min(columns - 1, i * 2);
    surface(b, c2, r2, (i, j, out) => {
      const k = index(i, j);
      out[0] = xs[k];
      out[1] = Math.max(packed[k], loose[k]) - drop;
      out[2] = zs[k];
    }, { skip: (i, j) => deep(index(i, j), 2), uv: (i, j) => [xs[index(i, j)], zs[index(i, j)]], shade: (i, j) => Math.max(0.62, trodden(index(i, j)) - 0.1 * worn[index(i, j)]) });
  });
}

/**
 * Domed stone whose rim lies below the snow, one unit wide and deep. The visible outline is where the snow cuts
 * the dome, so every stone shows a different soft shape, and a frosted rim blends into the snow around it.
 */
const settModel = (corners: number) =>
  template((b) => {
    // Instances squeeze the unit stone to about 0.155 m, which would lay its normals flat again.
    const flat = 0.155 * 0.155;
    // Samples the inside of one block of the stone texture, away from that texture's joints.
    const point = (px: number, pz: number, y: number, tilt: number, shade: number) =>
      b.v(px, y, pz, px * tilt * flat, 1, pz * tilt * flat, (0.5 / 4 / 0.69) + px * 0.124, (0.5 / 6 / 0.69) + pz * 0.124, shade);
    const ring = (r: number, y: number, tilt: number) => Array.from({ length: corners }, (_, k) => {
      const a = ((k + 0.5) / corners) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      return point(Math.sign(c) * Math.abs(c) ** 0.72 * r, Math.sign(s) * Math.abs(s) ** 0.72 * r, y, tilt, 1);
    });
    b.use('stone', '#c9c4c4');
    const centre = point(0, 0, 0.004, 0, 1.05);
    const inner = corners > 6 ? ring(0.31, 0, 3.5) : null;
    if (inner) b.use('stone', '#f0f3ff');
    const outer = ring(0.53, -0.03, inner ? 11 : 5);
    for (let k = 0; k < corners; k++) {
      const n = (k + 1) % corners;
      // The outline runs from +X towards +Z, so faces turn the other way round to look up.
      b.tri(centre, (inner ?? outer)[n], (inner ?? outer)[k]);
      if (inner) b.quad(inner[k], inner[n], outer[n], outer[k]);
    }
  });

const SETT_TONES = ['#b6bbce', '#c2bdc6', '#cfc4bf', '#a8a9b8', '#d8cdc4'] as const;

/** Lays one stone if its top looks out of the snow at this place. */
function sett(site: Site, x: number, z: number, w: number, d: number, turn: number, v: number): void {
  const level = groundLevels(x, z);
  const top = -0.007 + (v - 0.5) * 0.016;
  if (top < Math.max(level.packed, level.loose) + 0.0025) return;
  const { assembly, district } = site;
  const set = assembly.set(`sett-${district}`, () => new InstanceSet(`sett-${district}`, district, [
    { until: 6.5, model: assembly.model('sett-near', () => settModel(12)) },
    { until: 38, model: assembly.model('sett-far', () => settModel(6)) },
  ]));
  set.add([x, top, z], [w, 1, d], turn + (v > 0.5 ? Math.PI : 0), SETT_TONES[Math.floor(v * 977) % SETT_TONES.length]);
}

export function rowGround(site: Site, chunks: readonly { site: Site; z0: number; z1: number }[]): void {
  const lines = [...steps(-9, -6.4, 0.52), ...steps(-6.4, -3.2, 0.26).slice(1), ...steps(-3.2, 3.2, 0.22).slice(1), ...steps(3.2, 6.4, 0.26).slice(1), ...steps(6.4, 9, 0.52).slice(1)];
  for (const { site: part, z0, z1 } of chunks) {
    const zs = steps(z1, z0, 0.3);
    layers(part, lines.length, zs.length, (i, j) => [streetX(zs[j]) + lines[i], zs[j]]);
    if (site.detail < 0.5) continue;
    // Setts laid in shallow arcs, as European streets have them.
    for (let z = z0 + 0.1, row = 0; z < z1; z += 0.17, row++) {
      for (let d = -4.3 + (row % 2) * 0.081; d < 4.3; d += 0.162) {
        const fan = ((d + 60) % 1.5) / 1.5 - 0.5;
        const pz = z - fan * fan * 0.62;
        const x = streetX(pz) + d + (noise2(d * 9, z * 9, 73) - 0.5) * 0.02;
        const n = noise2(d * 13.1, z * 11.7, 74);
        sett(part, x, pz, 0.15 + n * 0.018, 0.148 + n * 0.016, -fan * 0.7 + (n - 0.5) * 0.24, n);
      }
    }
  }
}

/** The plaza: an even grid, so that shovelled banks keep their form far from the tree as well. */
export function squareGround(site: Site): void {
  const lines = steps(-34.4, 34.4, 0.42);
  layers(site, lines.length, lines.length, (i, j) => {
    // Corners of the grid are pulled in to a circle; houses stand on them anyway.
    const x = lines[i], z = lines[lines.length - 1 - j], r = Math.hypot(x, z);
    const k = r > 35 ? 35 / r : 1;
    return [x * k, z * k];
  });
  if (site.detail < 0.5) return;
  // Rings around the tree, then straight rows on the walks.
  for (let r = 8.7; r < 12.8; r += 0.19) {
    const n = Math.round((Math.PI * 2 * r) / 0.175);
    for (let i = 0; i < n; i++) {
      const a = ((i + (Math.round(r / 0.19) % 2) * 0.5) / n) * Math.PI * 2;
      const v = noise2(a * 40, r * 9, 75);
      sett(site, Math.sin(a) * r, Math.cos(a) * r, 0.158 + v * 0.016, 0.166 + v * 0.016, a + (v - 0.5) * 0.18, v);
    }
  }
  for (const [dx, dz] of WALKS) {
    const turn = Math.atan2(dx, dz);
    for (let along = 12.9, row = 0; along < 33; along += 0.172, row++) {
      for (let across = -1.55 + (row % 2) * 0.082; across < 1.55; across += 0.164) {
        const x = dx * along + dz * across, z = dz * along - dx * across;
        const v = noise2(x * 12.3, z * 12.3, 78);
        sett(site, x, z, 0.15 + v * 0.018, 0.154 + v * 0.016, turn + (v - 0.5) * 0.24, v);
      }
    }
  }
}

export function courtGround(site: Site): void {
  // Starts below the street patch, which ends nine metres from the bent centre line.
  const xs = steps(streetX(ALLEY.z) + 8.4, COURT.x1 + 0.4, 0.3), zs = steps(COURT.z1 + 0.4, COURT.z0 - 0.4, 0.3);
  layers(site, xs.length, zs.length, (i, j) => [xs[i], zs[j]], 0.014);
  if (site.detail < 0.5) return;
  for (let x = ALLEY.x0; x < COURT.x1; x += 0.166) {
    for (let z = COURT.z0, row = 0; z < COURT.z1; z += 0.162, row++) {
      const v = noise2(x * 12.3, z * 11.1, 80);
      if (wear(x, z) > 0.25) sett(site, x + (row % 2) * 0.08, z, 0.15 + v * 0.016, 0.148 + v * 0.016, (v - 0.5) * 0.24, v);
    }
  }
}

/** Quiet snow beyond the streets, drawn coarsely and kept just below the detailed patches. */
export function outerGround(site: Site): void {
  const { b } = site;
  const xs = steps(-110, 110, 4), zs = steps(100 + 30, -100, 4);
  b.use('snow', SNOW, 0.96);
  surface(b, xs.length, zs.length, (i, j, out) => {
    const x = xs[i], z = zs[j];
    const away = streetDistance(x, z);
    out[0] = x;
    out[1] = away <= 0 ? -0.12 : -0.12 + (groundHeight(x, z) + 0.12) * smoothstep(3, 11, away);
    out[2] = z;
  }, { uv: (i, j) => [xs[i], zs[j]] });
}

/** Lumps thrown up by shovels, lying along the edge of a cleared walk. */
export function clods(site: Site, points: readonly (readonly [number, number])[], spread: number, perMetre = 3): void {
  const { assembly, dice, district } = site;
  const set = assembly.set(`clod-${district}`, () => new InstanceSet(`clod-${district}`, district, [
    { until: 8, model: assembly.model('clod-near', () => cushionModel(12, 6, 3)) },
    { until: 26, model: assembly.model('clod-far', () => cushionModel(6, 3, 3)) },
  ]));
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // Every shovelful breaks into one or two lumps and a scatter of crumbs.
    for (let n = Math.round((l * perMetre) / 5 + dice.next() - 0.5); n > 0; n--) {
      const t = dice.next();
      const cx = p[0] + (q[0] - p[0]) * t + dice.spread(spread), cz = p[1] + (q[1] - p[1]) * t + dice.spread(spread);
      for (let k = 0; k < 6; k++) {
        const x = cx + dice.spread(0.12 + k * 0.07), z = cz + dice.spread(0.12 + k * 0.07);
        const s = k ? dice.range(0.02, 0.06) : dice.range(0.07, 0.13);
        set.add([x, groundHeight(x, z) - s * 0.25, z], [s, s * dice.range(0.6, 0.95), s * dice.range(0.7, 1.1)], dice.range(0, 6));
      }
    }
  }
}

/** Shallow print pressed into the snow: a raised rim and a shaded hollow, made of normals more than of depth. */
function printModel(b: Builder, rx: number, rz: number): void {
  const rings: [number, number, number, number][] = [[0, 0.002, 0, 0.66], [0.55, 0.003, -0.35, 0.68], [0.8, 0.008, -1.1, 0.8], [0.95, 0.016, 0, 1], [1.18, 0.002, 0.9, 0.98]];
  const segments = 14;
  b.use('snow', SNOW);
  let last: number[] | null = null;
  for (const [r, y, tilt, shade] of rings) {
    const ring = Array.from({ length: segments + 1 }, (_, k) => {
      const a = (k / segments) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a);
      return b.v(s * r * rx, y, c * r * rz, s * tilt, 1, c * tilt, s * r * rx, c * r * rz, shade);
    });
    if (last) for (let k = 0; k < segments; k++) b.quad(ring[k], ring[k + 1], last[k + 1], last[k]);
    last = ring;
  }
}

/** Two rows of prints along a wandering line, for people who passed here earlier. */
export function footprints(site: Site, dice: Dice, points: readonly (readonly [number, number])[], stride = 0.52, size = 0.12): void {
  const { assembly, district } = site;
  const set = assembly.set(`print-${district}`, () => new InstanceSet(`print-${district}`, district, [{ until: 17, model: assembly.model('print', () => template((b) => printModel(b, 0.78, 1.1))) }]));
  let side = 1, carry = 0;
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const dx = (q[0] - p[0]) / l, dz = (q[1] - p[1]) / l;
    for (; carry < l; carry += stride * dice.range(0.88, 1.12)) {
      const x = p[0] + dx * carry + dz * side * size * 1.15 + dice.spread(0.025), z = p[1] + dz * carry - dx * side * size * 1.15 + dice.spread(0.025);
      side = -side;
      // The bank of a walk is too steep for a flat print.
      const y = groundHeight(x, z);
      if (Math.abs(groundHeight(x + 0.15, z) - y) + Math.abs(groundHeight(x, z + 0.15) - y) > 0.03) continue;
      set.add([x, y + 0.004, z], size, Math.atan2(dx, dz) + side * -0.12);
    }
    carry -= l;
  }
}

/** Pair of runner tracks left by a sled. */
export function sledTracks(site: Site, points: readonly (readonly [number, number])[], gauge = 0.44): void {
  const { b } = site;
  const profile = [[-0.075, 0.003, -0.6, 0.98], [-0.05, 0.014, 0, 1], [-0.028, 0.004, 1.2, 0.74], [0, 0.002, 0, 0.66], [0.028, 0.004, -1.2, 0.74], [0.05, 0.014, 0, 1], [0.075, 0.003, 0.6, 0.98]] as const;
  b.use('snow', SNOW);
  for (const side of [-1, 1]) {
    let last: number[] | null = null;
    points.forEach(([x, z], i) => {
      const p = points[Math.max(0, i - 1)], q = points[Math.min(points.length - 1, i + 1)];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
      const fade = clamp(Math.min(i, points.length - 1 - i) / 2, 0.05, 1);
      const ring = profile.map(([d, y, tilt, shade]) => {
        const px = x + nx * (side * gauge * 0.5 + d), pz = z + nz * (side * gauge * 0.5 + d);
        return b.v(px, groundHeight(px, pz) + 0.003 + y * fade, pz, nx * tilt * fade, 1, nz * tilt * fade, px, pz, lerp(1, shade, fade));
      });
      if (last) for (let k = 0; k < profile.length - 1; k++) b.quad(ring[k], ring[k + 1], last[k + 1], last[k]);
      last = ring;
    });
  }
}
