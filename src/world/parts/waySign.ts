import type { Vec3 } from '../../contracts';
import { box, hang, lathe, tube } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { IRON, LIGHT, PAINT, SPARK, TIMBER } from '../palette';
import type { Site } from '../site';
import { bow, garland } from './greenery';
import { sparkString } from './houseLights';
import { letters, lineWidth, swingArrow } from './lettering';
import { swan } from './lightFigures';
import { lanternBody } from './openings';

/** Middle of either post from the middle of the arch, and the height of the beam. Nobody and no camera has to duck under the board. */
export const WAY_ARCH = { half: 2.72, beam: 5.0 } as const;

const BOARD = { w: 4.5, h: 1.36, y: 4.05 } as const, CREAM = '#ffe7b4';

/** Boards in a golden frame with a line of writing and a smaller one below it, facing +Z. */
function face(site: Site, title: string, line: string, arrows: boolean): void {
  const { b } = site, { w, h } = BOARD, z = 0.062;
  b.use('metal', '#d9a441', 1.3);
  for (const s of [-1, 1]) {
    box(b, 0, s * (h / 2 - 0.05), z, w - 0.1, 0.035, 0.03, 0.008);
    box(b, s * (w / 2 - 0.05), 0, z, 0.035, h - 0.1, 0.03, 0.008);
  }
  const small = line ? 0.31 : 0, size = line ? 0.64 : 0.56;
  b.at({ y: line ? -0.1 : -0.2, z }, () => {
    for (const [x, y, d] of letters(b, title, size, 'paint', CREAM)) site.spark(x, y, d + 0.012, SPARK.white, 0.0135, { awake: 0.95 });
  });
  if (!line) return;
  b.at({ y: -0.5, z }, () => letters(b, line, small, 'paint', CREAM));
  if (!arrows) return;
  for (const s of [-1, 1] as const) b.at({ x: s * (lineWidth(line, small) / 2 + 0.16), y: -0.2, z }, () => swingArrow(b, 0.5, s, 'paint', CREAM));
}

/**
 * Timber arch over the way to the lake: a lettered board under a beam full of snow, two swans of light on top, a lantern on
 * either post. Origin on the ground in the middle. It faces +Z, and its back welcomes those who come home from the ice.
 */
export function lakeArch(site: Site): void {
  const { b } = site, { half, beam } = WAY_ARCH, { w, h, y } = BOARD;
  for (const s of [-1, 1]) b.at({ x: s * half }, () => {
    b.use('timber', TIMBER.warm, 1.05);
    box(b, 0, beam / 2, 0, 0.34, beam, 0.34, 0.03, 3);
    b.use('timber', TIMBER.dark, 1.1);
    box(b, 0, 0.2, 0, 0.48, 0.44, 0.48, 0.035);
    box(b, 0, beam - 0.32, 0, 0.44, 0.12, 0.44, 0.03);
    snowMound(b, 0.72, 0.66, 0.24, s * 3, 6, 20);
    // A string of small lights winds up the post.
    for (let i = 0; i < 130; i++) { const t = i / 130, a = t * Math.PI * 26, q = 0.255 / Math.max(Math.abs(Math.sin(a)), Math.abs(Math.cos(a))) * 0.76; site.spark(Math.sin(a) * q, 0.5 + t * 4, Math.cos(a) * q, i % 7 === 3 ? SPARK.ruby : SPARK.white, 0.02, { awake: 0.8 }); }
    for (const front of [1, -1]) {
      b.use('metal', IRON);
      tube(b, [[0, 2.92, front * 0.16], [0, 2.98, front * 0.4], [0, 2.9, front * 0.5], [0, 2.82, front * 0.5]], 0.02, 6);
      b.at({ y: 2.18, z: front * 0.5 }, () => lanternBody(site, 1.28));
      // Keeps its glass lit from the start.
      site.lamp(0, 2.5, front * 0.5, 0.001, 1, { alwaysOn: true });
      bow(b, 0, 3.24, front * 0.2, front * 0.26, PAINT.red);
    }
    // One of them for each face of the board.
    site.lamp(0, 2.5, s * 0.8, 14, 9, { alwaysOn: true });
  });
  b.use('timber', TIMBER.warm);
  box(b, 0, beam + 0.14, 0, half * 2 + 1.1, 0.3, 0.34, 0.03, 4);
  b.at({ y: beam + 0.28 }, () => snowPad(b, half * 2 + 1.05, 0.36, 0.26, { step: 0.2, seed: 4.2, over: 0.07, rough: 0.8 }));
  for (const s of [-1, 1]) {
    b.use('timber', TIMBER.dark, 1.1);
    b.at({ x: s * (half + 0.55), y: beam + 0.14 }, () => lathe(b, [[0.1, -0.2], [0.13, -0.12], [0.13, 0.12], [0.1, 0.2]], { segments: 8 }));
    b.at({ x: s * (half - 0.02), y: beam + 0.5 }, () => snowDome(b, 0.24, 0.16, s, 14));
  }
  site.icicles([-half, beam, 0.19], [half, beam, 0.19], 2.2, 0.28);

  // The board hangs on four iron straps.
  b.at({ y }, () => {
    for (let i = 0; i < 4; i++) {
      b.use('planks', PAINT.pine, 1.02 + ((i * 3) % 4) * 0.07);
      box(b, 0, h / 2 - (h * (i + 0.5)) / 4, 0, w, h / 4 - 0.012, 0.1, 0.016, 4);
    }
    b.use('metal', IRON);
    for (const x of [-w * 0.36, w * 0.36]) for (const z of [-0.07, 0.07]) box(b, x, h / 2 + 0.13, z, 0.07, 0.36, 0.02, 0.005);
    b.at({ y: h / 2 }, () => snowPad(b, w - 0.04, 0.13, 0.12, { step: 0.16, seed: 7.7, over: 0.05, rough: 0.9 }));
    face(site, 'Mirror Lake', 'this way', true);
    b.at({ ry: Math.PI }, () => face(site, 'Merry Market', '', false));
    // Lights round the edge of the board.
    const edge: Vec3[] = [[-w / 2, h / 2, 0], [w / 2, h / 2, 0], [w / 2, -h / 2, 0], [-w / 2, -h / 2, 0], [-w / 2, h / 2, 0]];
    sparkString(site, edge.map(([u, v]): Vec3 => [u * 1.015, v * 1.05, 0]), LIGHT.classic, { every: 0.12, size: 0.032, awake: 0.85 });
  });
  // Greens along the beam, held up by the posts.
  for (const z of [0.2, -0.2]) {
    const swag: Vec3[] = [];
    for (let i = 0; i < 4; i++) swag.push(...hang([-half + (half * i) / 2, beam + 0.12, z], [-half + (half * (i + 1)) / 2, beam + 0.12, z], 0.16, 6).slice(i ? 1 : 0));
    garland(site, swag, { radius: 0.085, bulbs: null });
  }
  for (const s of [-1, 1]) b.at({ x: s * 1.0, y: beam + 0.46, ry: s < 0 ? 0 : Math.PI, s: 0.72 }, () => swan(site));
  // The lamps on the posts light both faces, and this one the writing.
  site.lamp(0, 3.5, 1.5, 12, 6, { alwaysOn: true });
}
