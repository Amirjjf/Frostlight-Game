import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import type { SurfaceId } from '../contracts';
import { createRandom } from '../core/random';
import { noiseTile } from './noise';
import { smooth } from './restoration';

// Base sRGB, roughness, metalness, repeats per metre, relief.
export const finishes: Record<SurfaceId, readonly [string, number, number, number, number]> = {
  snow:       ['#e9f0fa', 0.84, 0,    1.8, 0.35],
  snowPacked: ['#c5d5ea', 0.67, 0,    1.3, 0.53],
  cobble:     ['#79737a', 0.25, 0,    0.8, 0.62],
  plaster:    ['#d9c7a3', 0.87, 0,    0.83, 0.72],
  timber:     ['#4a2f22', 0.66, 0,    0.82, 0.65],
  planks:     ['#936041', 0.61, 0,    0.86, 0.81],
  stone:      ['#6f6a72', 0.78, 0,    0.69, 0.89],
  brick:      ['#a7523f', 0.81, 0,    0.87, 1.1],
  roofTile:   ['#535170', 0.58, 0,    0.69, 1.2],
  metal:      ['#b2afb0', 0.28, 0.87, 1.8, 0.24],
  glass:      ['#7898bf', 0.12, 0.32, 1.2, 0.12],
  ice:        ['#7fb7cf', 0.21, 0.23, 0.24, 0.48],
  pine:       ['#245945', 0.84, 0,    2.2, 0.93],
  bark:       ['#593d32', 0.92, 0,    1.4, 1.05],
  knit:       ['#b3262e', 0.89, 0,    3.2, 1.17],
  felt:       ['#1f5b43', 0.95, 0,    3.0, 0.66],
  cloth:      ['#e1d3bb', 0.81, 0,    2.3, 0.67],
  paint:      ['#b3262e', 0.31, 0,    1.0, 0.24],
  coal:       ['#202033', 0.35, 0.09, 3.6, 1.1],
  carrot:     ['#ef762a', 0.57, 0,    2.0, 0.8],
};

const tau = Math.PI * 2;
const fract = (x: number) => x - Math.floor(x);
const edge = (x: number) => Math.abs(fract(x) - 0.5);

function stitch(u: number, v: number) {
  // Two inclined yarn loops per V, each with a slight three-ply twist.
  const x = edge(u * 10), y = fract(v * 12) - 0.5;
  const along = 0.4 * (x - 0.25) + y;
  const across = (x - 0.25) - y * 0.37;
  const radius = across * across * 31 + along * along * 2.55;
  return Math.sqrt(Math.max(0, 1 - radius)) * (0.94 + 0.06 * Math.sin(61 * along + 18 * across));
}

function fractures(u: number, v: number) {
  // Uneven, interrupted seams at two scales in the ice.
  const d = Math.min(edge(3 * u + 2 * v), edge(4 * v - u), edge(2 * u - 3 * v));
  return Math.max(0, 1 - d * 67);
}

export function createTile(id: SurfaceId) {
  const size = 256;
  const bytes = new Uint8ClampedArray(size * size * 4);
  const relief = new Float32Array(size * size);
  // The packed path and its loose cover share the same broad undulations.
  // Grain scale and slope strength still differ at the surface.
  const noise = noiseTile(createRandom(1224)('finish/' + (id === 'snowPacked' ? 'snow' : id)));
  const strength = finishes[id][4];

  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, index = y * size + x;
    const wash = noise(u, v, 4) - 0.5;
    const fleck = noise(u, v, 26) - 0.5;
    const grit = noise(u, v, 128) - 0.5;
    let tone = 1 + wash * 0.18 + fleck * 0.09 + grit * 0.06;
    let h = fleck * 0.24 + grit * 0.16;
    let gloss = wash * 0.12 + fleck * 0.08 + grit * 0.07;
    switch (id) {
      case 'snow':
      case 'snowPacked': {
        const crust = id === 'snowPacked' ? 1 : 0;
        const ripple = noise(u + 0.07 * wash, v + 0.09 * wash, 13) - 0.5;
        tone = 0.99 + wash * 0.066 + ripple * 0.096 + fleck * 0.098 + grit * 0.15;
        h = grit * 0.46 + fleck * 0.29 + crust * (noise(u, v, 32) - 0.5) * 0.34;
        gloss += crust * wash * 0.23;
        break;
      }
      case 'plaster':
        tone += (noise(u, v, 36, 5) - 0.58) * (0.12 + wash * 0.16);
        h += 0.16 * noise(u, v, 80);
        break;
      case 'timber':
      case 'planks':
      case 'bark': {
        const timber = id !== 'bark';
        const s = timber ? u : v, t = timber ? v : u;
        const w = t + 0.044 * wash + 0.006 * fleck;
        const grain = 0.35 * Math.sin((w * 52 + noise(s, t, 3, 12)) * tau)
          + noise(s, w, 5, 96) - 0.5;
        const join = id === 'planks' ? smooth((edge(t * 6 + 0.015 * fleck) - 0.423) * 14) : 0;
        tone += grain * (timber ? 0.32 : 0.49) - join * 0.48;
        h += grain * (timber ? 0.17 : 0.44) - join * 0.64;
        gloss -= grain * 0.11;
        break;
      }
      case 'brick':
      case 'stone':
      case 'roofTile':
      case 'cobble': {
        const paving = id === 'cobble', tile = id === 'roofTile';
        const rows = paving ? 8 : id === 'brick' ? 10 : 6;
        const cols = paving || tile ? 6 : 4;
        const warp = paving ? 0.17 : 0.046;
        const sy = v * rows + wash * warp;
        const sx = u * cols + Math.floor(sy) * 0.5 + fleck * warp;
        const dx = edge(sx), dy = edge(sy);
        const bevel = Math.max(dx, dy) + Math.max(0, dx + dy - 0.73) * 0.39;
        const joint = smooth((bevel - (paving ? 0.315 : 0.405)) / (paving ? 0.15 : 0.075));
        const block = noise(Math.floor(sx) / cols, Math.floor(sy) / rows, cols, rows);
        tone += (block - 0.5) * 0.34 + joint * (paving ? 0 : id === 'brick' ? 0.21 : -0.36);
        h += (tile ? fract(sy) * 0.64 : 0) - 0.74 * joint - 0.24 * bevel;
        // A separate coverage channel keeps pale stones out of the snow mask.
        gloss = paving ? joint : gloss + joint * 0.24;
        break;
      }
      case 'ice': {
        const crack = fractures(u + 0.017 * fleck, v + 0.028 * wash);
        const deep = fractures(2 * v + 0.03 * wash, u + 0.25 + fleck * 0.018);
        const frost = smooth((wash + 0.19 * fleck - 0.18) * 4);
        tone = 0.83 + 0.33 * frost + 0.41 * crack + 0.19 * deep + 0.17 * wash;
        h = 0.09 * fleck - 0.27 * crack + 0.18 * frost * grit;
        gloss = 0.32 * frost + 0.043 * fleck;
        break;
      }
      case 'knit': {
        const yarn = stitch(u + 0.002 * wash, v + 0.002 * fleck);
        tone = 0.61 + 0.59 * yarn + 0.13 * grit;
        h = yarn + 0.1 * grit;
        break;
      }
      case 'cloth':
      case 'felt': {
        const weave = Math.cos(tau * u * 48) * Math.cos(tau * v * 52);
        h += id === 'cloth' ? 0.09 * weave : 0.21 * grit;
        tone += id === 'cloth' ? 0.046 * weave : 0.11 * grit;
        break;
      }
      case 'metal':
      case 'paint':
      case 'glass': {
        const brush = noise(u, v, 5, 132) - 0.5;
        h += 0.21 * brush;
        gloss += 0.08 * brush;
        tone = 1 + 0.09 * brush + 0.08 * wash;
        break;
      }
      case 'pine':
      case 'carrot':
      case 'coal': {
        const lines = id === 'pine' ? noise(u + wash * 0.04, v, 89, 8)
          : id === 'carrot' ? noise(u, v + wash * 0.07, 6, 52) : noise(u, v, 16);
        tone += 0.28 * (lines - 0.5);
        h += 0.35 * lines;
        break;
      }
    }
    relief[index] = h;
    bytes[index * 4 + 2] = tone * 150;
    bytes[index * 4 + 3] = id === 'cobble' ? 255 * gloss : 192 + 164 * gloss;
  }

  // Pack two normal slopes, albedo multiplier and roughness offset in one
  // linear texture. Wrap the differences too, for seamless filtered normals.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const dx = relief[y * size + ((x - 1) & 255)] - relief[y * size + ((x + 1) & 255)];
    const dy = relief[((y - 1) & 255) * size + x] - relief[((y + 1) & 255) * size + x];
    bytes[i * 4] = 128 + dx * 128 * strength;
    bytes[i * 4 + 1] = 128 + dy * 128 * strength;
  }
  const texture = new DataTexture(new Uint8Array(bytes.buffer), size, size);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  texture.name = 'Frostlight/' + id;
  texture.flipY = false;
  texture.anisotropy = id === 'cloth' || id === 'snow' || id === 'snowPacked' ? 1 : 2;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}
