import { LOTS, lotPoint, ROW_LAMPS, streetX } from '../layout';
import { MOODS, PAINT, type BulbColor } from '../palette';
import { firGate } from '../parts/arch';
import { candleArch, giantBauble, giftSleigh, nutcracker, stockingLine, trainTable, wishBox } from '../parts/festive';
import { anchorsOf } from '../parts/house';
import { candyCane, caneGate, caneRadius, crossedCanes, gingerbreadHouse } from '../parts/sweets';
import type { Site } from '../site';
import { groundHeight } from '../terrain';

/**
 * Christmas things here and there. Each stands in a place of its own beside the ways, never on them, and they are drawn
 * into the chunks that are there already. The random numbers are their own, so that nothing else moves.
 */

const solid = (site: Site, x: number, z: number, radius: number, height: number) =>
  site.data.colliders.push({ shape: 'cylinder', position: [x, height / 2, z], radius, halfHeight: height / 2 });
const solidBox = (site: Site, x: number, z: number, w: number, h: number, d: number, rotationY: number) =>
  site.data.colliders.push({ shape: 'box', position: [x, h / 2, z], halfSize: [w / 2, h / 2, d / 2], rotationY });

/** Two canes over a way that runs in the direction `ry`. */
function gate(site: Site, x: number, z: number, ry: number, width: number, h: number, colors: readonly BulbColor[]): void {
  site.b.at({ x, y: groundHeight(x, z), z, ry }, () => caneGate(site, width, h, colors));
  for (const side of [-1, 1]) solid(site, x + (Math.cos(ry) * side * width) / 2, z - (Math.sin(ry) * side * width) / 2, caneRadius(h), h);
}

/** Baubles that lie together, from the largest to the smallest. */
function baubles(site: Site, places: readonly (readonly [x: number, z: number, r: number, color: string, band: string, lean: number])[]): void {
  for (const [x, z, r, color, band, lean] of places) {
    site.b.at({ x, y: groundHeight(x, z), z, ry: x * 2.3 }, () => giantBauble(site.b, r, color, band, lean));
    solid(site, x, z, r * 1.02, r * 1.8);
  }
}

export function festiveRow(site: Site): void {
  const south = site.chunk('row-south'), mid = site.chunk('row-mid'), north = site.chunk('row-north');
  const chunkAt = (z: number) => (z > 76.5 ? south : z > 57 ? mid : north);

  // Every second lamp has a wreath. The others carry crossed canes.
  ROW_LAMPS.forEach(({ x, z, side }, i) => {
    if (i % 2 === 0) return;
    const s = chunkAt(z);
    s.b.part(`lamp-${i}`, () => s.b.at({ x, y: 1.92, z, ry: side * -Math.PI / 2 }, () => s.b.at({ z: 0.09 }, () => crossedCanes(s.b, 0.62))));
  });

  // Two guards at the door of the shop with the toys.
  const toys = LOTS.find((lot) => lot.spec.id === 'toymaker')!, { doorX } = anchorsOf(toys.spec);
  for (const side of [-1, 1] as const) {
    const [x, z] = lotPoint(toys, doorX + side * 1.02, 0.72);
    mid.b.part('nutcrackers', () => mid.b.at({ x, y: groundHeight(x, z), z, ry: toys.ry + side * -0.12 }, () => nutcracker(mid, side > 0 ? '#c4202e' : '#3f6fa8', side)));
    solid(mid, x, z, 0.27, 1.6);
  }

  // The train runs under the other window of the shop.
  {
    const z = 75.05, x = streetX(z) - 4.35;
    mid.b.part('toy-train', () => mid.b.at({ x, y: groundHeight(x, z), z, ry: Math.PI / 2 }, () => trainTable(mid)));
    solidBox(mid, x, z, 1.85, 0.9, 0.6, Math.PI / 2);
  }

  // Stockings across the mouth of the alley, high enough for the tallest hat.
  mid.b.part('stockings', () => stockingLine(mid, [5.35, 3.42, 73.02], [5.35, 3.42, 77.42], 0.2, 6));

  // Somebody has lost their largest baubles by the lamplighter's wall.
  south.b.part('street-baubles', () => baubles(south, [[streetX(87.6) + 4.02, 87.6, 0.36, PAINT.red, '#d9a441', 0.3], [streetX(88.2) + 3.85, 88.2, 0.24, '#d9a441', PAINT.red, -0.45]]));

  // A few canes stick in the snow where the street widens.
  for (const [z, side, off, h, lean] of [[90.95, -1, 4.02, 1.15, 0.1], [66.0, -1, 4.05, 1.3, -0.08], [66.4, -1, 4.2, 0.9, 0.16], [47.6, -1, 4.35, 1.25, 0.1], [56.6, 1, 4.25, 1.1, -0.1]] as const) {
    const s = chunkAt(z), x = streetX(z) + side * off;
    s.b.part(`cane-${z}`, () => s.b.at({ x, y: groundHeight(x, z) - 0.04, z, ry: (side * -Math.PI) / 2 + 0.5, rz: lean }, () => candyCane(s.b, h, h * 0.042)));
    solid(s, x, z, 0.09, h);
  }
}

export function festiveSquare(site: Site): void {
  const { b } = site;
  // Where the Row opens onto the square, and on the round walk on either side of the market.
  b.part('fir-gate', () => b.at({ y: groundHeight(0, 32.4), z: 32.4 }, () => firGate(site, 6.3, 3.1, 1.5)));
  for (const side of [-1, 1]) solidBox(site, side * 3.15, 32.4, 0.7, 3.2, 0.7, 0);
  for (const [deg, r, mood] of [[52, 17, 5], [326, 16.6, 0]] as const) {
    const a = (deg * Math.PI) / 180;
    // The walk runs across the ray from the tree.
    gate(site, Math.sin(a) * r, Math.cos(a) * r, a + Math.PI / 2, 3.7, 2.9, MOODS[mood]);
  }

  const place = (x: number, z: number, ry: number, draw: () => void) => b.at({ x, y: groundHeight(x, z) - 0.02, z, ry }, draw);
  // East of the path on which the old couple come to their bench.
  place(12.1, 25.9, -1.05, () => gingerbreadHouse(site));
  solidBox(site, 12.1, 25.9, 2.3, 1.9, 1.86, -1.05);
  place(-8.4, 26.7, 0.5, () => giftSleigh(site));
  solidBox(site, -8.4, 26.7, 2.7, 1.4, 1.0, 0.5);
  // Beside the notice board, where everybody passes who has something to wish for.
  place(8.0, 22.5, -0.75, () => wishBox(site));
  solid(site, 8.0, 22.5, 0.32, 1.4);
  // Behind the tree, before the steps of the town hall.
  place(2.4, -25.4, 0, () => candleArch(site));
  solidBox(site, 2.4, -25.4, 3.5, 2.2, 0.6, 0);

  baubles(site, [[-23.6, -4.9, 0.62, PAINT.red, '#e6d9bd', 0.28], [-22.7, -4.0, 0.42, '#d9a441', PAINT.wine, -0.4], [-24.4, -3.9, 0.34, PAINT.teal, '#d9a441', 0.6]]);
  baubles(site, [[22.6, -4.6, 0.58, PAINT.blue, '#e6d9bd', -0.3], [21.7, -5.3, 0.36, PAINT.red, '#d9a441', 0.45]]);
  baubles(site, [[-15.0, 23.3, 0.5, SEA, '#d9a441', 0.32], [-15.7, 24.1, 0.34, PAINT.red, '#e6d9bd', -0.5]]);
}

/** Deep green of old glass. */
const SEA = '#1f7a55';
