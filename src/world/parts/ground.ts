import { fbm2, lerp, noise2, smoothstep, steps } from '../kit/math';
import { NEAR, type Builder } from '../kit/builder';
import { surface } from '../kit/shapes';
import { SNOW } from '../kit/snow';
import { ALLEY, COURT, groundHeight, looseHeight, packedHeight, snowSurface, streetDistance, streetX, wallDistance } from '../layout';
import type { Site } from '../site';

/**
 * Three layers cross each other instead of being painted on one plane: cobbles below, packed snow with
 * cart tracks above, loose drifts on top. Their borders are therefore real edges with thickness.
 */

const COBBLE_LEVEL = -0.05;

function layers(site: Site, columns: number, rows: number, at: (i: number, j: number) => readonly [number, number], options: { drop?: number; cobble?: (x: number, z: number) => boolean; wrap?: boolean } = {}): void {
  const { b } = site;
  const { drop = 0, cobble, wrap } = options;
  const xs = new Float32Array(columns * rows), zs = new Float32Array(columns * rows);
  const packed = new Float32Array(columns * rows), loose = new Float32Array(columns * rows);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const k = j * columns + i;
      const [x, z] = at(i, j);
      xs[k] = x;
      zs[k] = z;
      const level = snowSurface(packedHeight(x, z), looseHeight(x, z));
      packed[k] = level.packed;
      loose[k] = level.loose;
    }
  }
  /** True when a layer lies below another one in all four corners of a cell. */
  const hidden = (i: number, j: number, own: Float32Array, over: Float32Array | null, floor: number) => {
    const k = j * columns + i;
    for (const c of [k, k + 1, k + columns, k + columns + 1]) if (own[c] > Math.max(over ? over[c] : -9, floor) - 0.004) return false;
    return true;
  };
  const deep = (i: number, j: number) => {
    const k = j * columns + i;
    return wallDistance((xs[k] + xs[k + columns + 1]) / 2, (zs[k] + zs[k + columns + 1]) / 2) < -0.6;
  };
  const uv = (i: number, j: number) => [xs[j * columns + i], zs[j * columns + i]] as const;
  const draw = (height: Float32Array, over: Float32Array | null, shade: (k: number) => number) =>
    surface(b, columns, rows, (i, j, out) => {
      const k = j * columns + i;
      out[0] = xs[k];
      out[1] = height[k] - drop;
      out[2] = zs[k];
    }, { skip: (i, j) => hidden(i, j, height, over, -0.075) || deep(i, j), uv, wrap, shade: (i, j) => shade(j * columns + i) });

  // Both tones agree where the layers meet, so the border shows as texture and not as an outline.
  const fresh = (k: number) => 0.93 + 0.1 * noise2(xs[k] * 0.5, zs[k] * 0.5, 72);
  b.use('snowPacked', SNOW);
  draw(packed, loose, (k) => {
    const trodden = 0.8 + 0.18 * fbm2(xs[k] * 0.7, zs[k] * 0.7, 71);
    return lerp(fresh(k), trodden, smoothstep(0.002, 0.035, packed[k] - loose[k]));
  });
  b.use('snow', SNOW);
  draw(loose, packed, fresh);

  if (cobble) {
    b.use('cobble', '#6a6873');
    surface(b, columns, rows, (i, j, out) => {
      const k = j * columns + i;
      out[0] = xs[k];
      out[1] = COBBLE_LEVEL - drop;
      out[2] = zs[k];
    }, {
      skip: (i, j) => {
        const k = j * columns + i;
        if (!cobble(xs[k], zs[k])) return true;
        for (const c of [k, k + 1, k + columns, k + columns + 1]) if (packed[c] < COBBLE_LEVEL + 0.01) return false;
        return true;
      },
      uv, wrap,
    });
  }
}

/** One pillow-shaped stone, ten triangles. From afar the cobble layer below stands in for all of them. */
function cobbleStone(site: Site, ...stone: [x: number, z: number, w: number, d: number, turn: number, top: number, shade: number]): void {
  site.b.only(NEAR, () => layStone(site.b, ...stone));
}

function layStone(b: Builder, x: number, z: number, w: number, d: number, turn: number, top: number, shade: number): void {
  b.use('stone', shade > 0.98 ? '#877d77' : '#7c7678', shade);
  const c = Math.cos(turn), s = Math.sin(turn);
  const corner = (px: number, pz: number, y: number, tilt: number) =>
    b.v(x + px * c + pz * s, y, z - px * s + pz * c, (px * c + pz * s) * tilt, 1, (-px * s + pz * c) * tilt, x + px, z + pz, tilt > 6 ? 0.72 : 1);
  const a = w / 2, e = d / 2;
  const k = 0.7;
  const inner = [corner(-a * k, e * k, top, 3), corner(a * k, e * k, top, 3), corner(a * k, -e * k, top, 3), corner(-a * k, -e * k, top, 3)];
  const outer = [corner(-a, e, top - 0.045, 20), corner(a, e, top - 0.045, 20), corner(a, -e, top - 0.045, 20), corner(-a, -e, top - 0.045, 20)];
  b.quad(inner[0], inner[1], inner[2], inner[3]);
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    b.quad(outer[i], outer[n], inner[n], inner[i]);
  }
}

/** `grit` differs per stone, so the edge of a bare patch breaks up instead of following a line. */
const bare = (x: number, z: number, grit: number) => packedHeight(x, z) < 0.007 - grit * grit * 0.022 && looseHeight(x, z) < 0.002;

export function rowGround(site: Site, chunks: readonly { site: Site; z0: number; z1: number }[]): void {
  const lines = [...steps(-9, -3.6, 0.42), ...steps(-3.6, 3.6, 0.2).slice(1), ...steps(3.6, 9, 0.42).slice(1)];
  for (const { site: part, z0, z1 } of chunks) {
    const zs = steps(z1, z0, 0.36);
    layers(part, lines.length, zs.length, (i, j) => [streetX(zs[j]) + lines[i], zs[j]], { cobble: (x, z) => Math.abs(x - streetX(z)) < 4.6 });
    if (site.detail < 0.5) continue;
    // Setts laid in shallow arcs, as European streets have them.
    const pitch = 0.17;
    for (let z = z0 + 0.1, row = 0; z < z1; z += pitch, row++) {
      for (let d = -3.4 + (row % 2) * 0.081; d < 3.4; d += 0.162) {
        const fan = ((d + 60) % 1.5) / 1.5 - 0.5;
        const pz = z - fan * fan * 0.62;
        const x = streetX(pz) + d + (noise2(d * 9, z * 9, 73) - 0.5) * 0.02;
        const n = noise2(d * 13.1, z * 11.7, 74);
        if (!bare(x, pz, noise2(d * 7.7, z * 8.3, 76))) continue;
        cobbleStone(part, x, pz, 0.142 + n * 0.018, 0.14 + n * 0.016, -fan * 0.7 + (n - 0.5) * 0.2, (n - 0.6) * 0.022, 0.72 + n * 0.5);
      }
    }
  }
}

export function squareGround(site: Site): void {
  const radii = [...steps(3.2, 11, 0.4), ...steps(11, 34.4, 0.75).slice(1)];
  const segments = 150;
  layers(site, segments + 1, radii.length, (i, j) => {
    const a = (i / segments) * Math.PI * 2;
    const r = radii[radii.length - 1 - j];
    return [Math.sin(a) * r, Math.cos(a) * r];
  }, { cobble: (x, z) => Math.hypot(x, z) < 34, wrap: true });
  if (site.detail < 0.5) return;
  for (let r = 5.4; r < 9.4; r += 0.19) {
    const n = Math.round((Math.PI * 2 * r) / 0.175);
    for (let i = 0; i < n; i++) {
      const a = ((i + (Math.round(r / 0.19) % 2) * 0.5) / n) * Math.PI * 2;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const v = noise2(a * 40, r * 9, 75);
      if (!bare(x, z, noise2(x * 3.1, z * 3.1, 77))) continue;
      cobbleStone(site, x, z, 0.15 + v * 0.016, 0.158 + v * 0.016, a + (v - 0.5) * 0.15, (v - 0.6) * 0.022, 0.72 + v * 0.5);
    }
  }
}

/** Worn setts on the swept walks between the tree and the exits. */
export function squareWalks(site: Site): void {
  if (site.detail < 0.5) return;
  for (const [dx, dz, from, to] of [[0, 1, 9.3, 33], [1, 0, 9.3, 14], [-1, 0, 9.3, 14]] as const) {
    for (let along = from, row = 0; along < to; along += 0.172, row++) {
      for (let across = -1.35 + (row % 2) * 0.082; across < 1.35; across += 0.164) {
        const x = dx * along + dz * across, z = dz * along + dx * across;
        const v = noise2(x * 12.3, z * 12.3, 78);
        if (!bare(x, z, noise2(x * 2.3, z * 2.3, 79))) continue;
        cobbleStone(site, x, z, 0.142 + v * 0.018, 0.146 + v * 0.016, (v - 0.5) * 0.22, (v - 0.6) * 0.022, 0.72 + v * 0.5);
      }
    }
  }
}

export function courtGround(site: Site): void {
  // Starts below the street patch, which ends nine metres from the bent centre line.
  const xs = steps(streetX(ALLEY.z) + 8.4, COURT.x1 + 0.4, 0.36), zs = steps(COURT.z1 + 0.4, COURT.z0 - 0.4, 0.36);
  layers(site, xs.length, zs.length, (i, j) => [xs[i], zs[j]], { drop: 0.014, cobble: (x, z) => x < COURT.x0 + 3 && Math.abs(z - ALLEY.z) < 2 });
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
    out[1] = away <= 0 ? -0.09 : -0.09 + (groundHeight(x, z) + 0.09) * smoothstep(3, 11, away);
    out[2] = z;
  });
}
