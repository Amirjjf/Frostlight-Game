import type { Vec3 } from '../../contracts';
import { steps } from '../kit/math';
import { arc, beam, box, extrude, lathe } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { BENCH_RING, BENCHES, groundHeight, LOTS, lotPoint, WALKS } from '../layout';
import { PAINT, PLASTER, ROOF, STONE } from '../palette';
import { greatTree } from '../parts/greatTree';
import { clods, footprints, sledTracks, squareGround } from '../parts/ground';
import { anchorsOf, house } from '../parts/house';
import { archStones, windowUnit } from '../parts/openings';
import { bollard, chestnutHut, gardenGate, noticeBoard, treeFence } from '../parts/plaza';
import { barrel, bench, crate, festoon, gardenFir, gardenShrub, pottedFir, sledge, stoneWall, streetLamp } from '../parts/props';
import { coneRoof } from '../parts/roof';
import { sculpture } from '../parts/sculpture';
import { gift, streetTable } from '../parts/shop';
import { clockFace } from '../parts/signs';
import type { Site } from '../site';
import { headingOf } from './row';

/** Point on the plaza by compass angle in degrees (0 is south, towards the Row) and distance from the tree. */
const polar = (deg: number, r: number): [number, number] => [Math.sin((deg * Math.PI) / 180) * r, Math.cos((deg * Math.PI) / 180) * r];

/** Star Square: facades around the plaza, the Great Tree in its fence, swept walks, and things to discover beside them. */
export function buildSquare(site: Site): void {
  const { data } = site;
  const props = site.chunk('square-props'), tree = site.chunk('square-tree');
  squareGround(site.chunk('square-ground'));
  greatTree(tree);
  data.colliders.push({ shape: 'cylinder', position: [0, 3, 0], radius: 4.62, halfHeight: 3 });

  for (const lot of LOTS) {
    if (lot.district !== 'square') continue;
    house(site.chunk(lot.chunk), lot.spec, { x: lot.x, z: lot.z, ry: lot.ry });
    const [x, z] = lotPoint(lot, anchorsOf(lot.spec).doorX, 1.4);
    data.spot(`square-door-${lot.spec.id}`, x, z, headingOf(lot), 'square');
  }
  clockTower(site.chunk('square-north'));

  lampsAndBenches(props);
  underTheTree(tree);
  besideTheWalks(props);
  borders(props);
  traces(props);
}

const post = (site: Site, x: number, z: number, radius: number, half: number) =>
  site.data.colliders.push({ shape: 'cylinder', position: [x, half, z], radius, halfHeight: half });

function lampsAndBenches(site: Site): void {
  const { b, data } = site;
  // A wide circle of double lamps, and single ones nearer the tree that light the ring walk.
  const outer = [22, 58, 112, 135, 180, 222, 248, 302, 338];
  outer.forEach((deg, i) => {
    const [x, z] = polar(deg, 21);
    b.at({ x, z, ry: (deg * Math.PI) / 180 }, () => streetLamp(site, { double: true, wreath: i % 2 === 0, intensity: 24, range: 12, alwaysOn: i % 3 === 0 }));
    post(site, x, z, 0.18, 1.5);
  });
  [14, 57, 101, 172, 229, 303, 346].forEach((deg, i) => {
    const [x, z] = polar(deg, 14.5);
    b.at({ x, z, ry: (deg * Math.PI) / 180 + Math.PI }, () => streetLamp(site, { wreath: i % 2 === 0, intensity: 28, range: 11, alwaysOn: i === 0 }));
    post(site, x, z, 0.17, 1.5);
  });
  BENCHES.forEach((deg, i) => {
    const [x, z] = polar(deg, BENCH_RING), a = (deg * Math.PI) / 180, ry = a + Math.PI;
    b.at({ x, y: 0.03, z, ry }, () => bench(site));
    data.colliders.push({ shape: 'box', position: [x, 0.35, z], halfSize: [0.85, 0.35, 0.3], rotationY: ry });
    data.spot(`square-bench-${i + 1}`, x - Math.sin(a) * 0.8, z - Math.cos(a) * 0.8, ry, 'square');
  });
  // Bulbs from lamp to lamp. The exits stay open to the view.
  const ring = outer.map((deg): Vec3 => {
    const [x, z] = polar(deg, 21);
    return [x, 3.35, z];
  });
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    if (Math.hypot(p[0] - q[0], p[2] - q[2]) < 16.5) festoon(site, p, q, 0.75, ['gold', 'amber'], { every: 0.55 });
  }
}

/** Fence and the presents the city has laid under its tree. The way in lies to the south. */
function underTheTree(site: Site): void {
  const { b, dice, data } = site;
  treeFence(site, 8.2, Math.asin(1.55 / 8.2));
  for (const [deg, r, size] of [
    [27, 6.3, 1.0], [38, 7.0, 0.62], [-29, 6.5, 0.86], [-42, 6.2, 0.6], [-37, 7.3, 0.5], [68, 6.5, 0.8], [79, 7.1, 0.5], [104, 6.2, 0.95], [140, 6.8, 0.7], [152, 6.2, 0.9], [185, 6.6, 0.8], [221, 6.2, 1.0], [233, 7.1, 0.6], [262, 6.5, 0.75], [286, 6.6, 0.9], [297, 7.2, 0.5],
  ] as const) {
    const [x, z] = polar(deg, r);
    const y = groundHeight(x, z) - 0.03;
    gift(site, x, y, z, size);
    if (size > 0.85) b.at({ x, z }, () => gift(site, dice.spread(0.12), y + size * 0.86, dice.spread(0.12), size * 0.5));
    data.colliders.push({ shape: 'cylinder', position: [x, size / 2, z], radius: size * 0.55, halfHeight: size / 2 });
  }
  // Lanterns on either side of the opening mark the place where the star will be set.
  for (const side of [-1, 1]) {
    b.at({ x: side * 2.0, z: 5.9 }, () => pottedFir(site, 1.5, 'gold'));
    post(site, side * 2.0, 5.9, 0.34, 0.7);
  }
}

function besideTheWalks(site: Site): void {
  const { b, data } = site;
  for (const [dx, dz] of WALKS) {
    for (const along of [19, 22.4, 25.8]) {
      for (const side of [-1, 1]) {
        const x = dx * along + dz * side * 2.4, z = dz * along - dx * side * 2.4;
        b.at({ x, z }, () => bollard(site));
        post(site, x, z, 0.2, 0.4);
      }
    }
  }

  b.at({ x: 5.9, z: 21.4, ry: -0.42 }, () => noticeBoard(site));
  data.colliders.push({ shape: 'box', position: [5.9, 1.2, 21.4], halfSize: [1.05, 1.2, 0.2], rotationY: -0.42 });
  data.spot('square-board', 5.35, 22.7, Math.PI - 0.42, 'square');

  // Roast chestnuts for the evening, with a table of parcels beside the hut.
  const hut = { x: -10.6, z: 22.4, ry: 2.35 };
  b.at(hut, () => {
    chestnutHut(site);
    b.at({ x: 1.95, z: 0.5, ry: 0.2 }, () => barrel(site));
    b.at({ x: -1.85, z: 0.35, ry: 0.4 }, () => { crate(site, 0.62, 'fir'); b.at({ x: -0.62, z: 0.14, ry: 0.3 }, () => crate(site, 0.5, 'apples')); });
  });
  data.colliders.push({ shape: 'box', position: [hut.x, 1.2, hut.z], halfSize: [2.4, 1.2, 1.15], rotationY: hut.ry });
  const [hx, hz] = [hut.x + Math.sin(hut.ry) * 2.3, hut.z + Math.cos(hut.ry) * 2.3];
  data.spot('square-chestnuts', hx, hz, hut.ry + Math.PI, 'square');
  // The coals crackle in the pan on the counter.
  data.spot('audio.fire.chestnuts', hut.x + Math.sin(hut.ry), hut.z + Math.cos(hut.ry), hut.ry, 'square');

  sculpture(site, 'bear', 12.6, 21.4, 1.55, -2.3, PAINT.red);
  sculpture(site, 'rabbit', 14.7, 20.0, 0.95, -2.7);
  sculpture(site, 'rabbit', 11.0, 22.6, 0.75, -1.9, PAINT.mustard);
  sculpture(site, 'owl', -18.4, 15.4, 1.35, 2.2);
  sculpture(site, 'rabbit', -19.6, 13.6, 0.85, 1.9, PAINT.teal);
  sculpture(site, 'bear', 23.4, -8.6, 1.3, -1.1);
  sculpture(site, 'owl', -9.6, -23.4, 1.2, 0.4, PAINT.wine);

  // Sleds left by the children.
  for (const [x, z, ry, color] of [[16.4, 21.4, 2.5, PAINT.red], [-16.6, 18.0, 0.7, PAINT.green], [24.6, 5.8, 1.9, PAINT.blue], [-22.6, -7.4, -0.8, PAINT.red]] as const) {
    b.at({ x, y: groundHeight(x, z) + 0.01, z, ry }, () => sledge(site, color, color === PAINT.green));
    data.colliders.push({ shape: 'box', position: [x, 0.15, z], halfSize: [0.32, 0.15, 0.6], rotationY: ry });
  }
  b.at({ x: 24.6, z: 14.6, ry: -2.1 }, () => streetTable(site, 1.5, 'gifts'));
  data.colliders.push({ shape: 'box', position: [24.6, 0.5, 14.6], halfSize: [0.8, 0.5, 0.36], rotationY: -2.1 });

  // Soft green islands between the walks.
  for (const [deg, r, size] of [[47, 24.4, 0.75], [51, 25.2, 0.55], [118, 25.4, 0.8], [124, 24.4, 0.55], [164, 23.6, 0.7], [236, 24.6, 0.75], [242, 25.5, 0.6], [313, 24.6, 0.8], [318, 25.5, 0.55]] as const) {
    const [x, z] = polar(deg, r);
    gardenShrub(site, x, z, size);
    post(site, x, z, size * 0.95, size * 0.5);
  }
  for (const [deg, r, h] of [[130, 25.8, 4.6], [230, 26, 5.0], [308, 27, 4.4], [66, 26.4, 4.2]] as const) {
    const [x, z] = polar(deg, r);
    gardenFir(site, x, z, h);
    post(site, x, z, 0.75, 1.5);
  }
}

/** Walls, garden gates and firs that close the corners between the houses. */
function borders(site: Site): void {
  const { b, data } = site;
  for (const [x, z, h] of [
    [18.6, 32.5, 6], [30.6, 21.4, 7], [33.8, 20.2, 5.4], [-18.7, 32.4, 6.6], [-30.6, 21.5, 6.2], [-33.6, 20.4, 7],
    [12.7, -33, 6.4], [21, -31.2, 6], [29.7, -20.1, 5], [31.6, -21.6, 6.4], [-9.3, -33.4, 5.6], [-15.9, -33.2, 6.4],
  ] as const) {
    gardenFir(site, x, z, h);
    post(site, x, z, 0.8, 1.5);
  }
  const walls: [number, number, number, number][] = [
    [17.6, 31, 19.4, 29.6], [28.4, 20.4, 30.6, 18.4], [-17.6, 31, -19.4, 29.6], [-28.4, 20.4, -30.6, 18.4],
    [10.8, -30.6, 13.5, -29.5], [18.1, -27.7, 20.9, -26.5], [27.1, -20.2, 28.8, -17.5], [-7.1, -30.6, -9.0, -30.3], [-13.9, -29.4, -15.8, -29.1], [-22.7, -24.2, -23.9, -23.9],
  ];
  for (const [x0, z0, x1, z1] of walls) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, ry = Math.atan2(-(z1 - z0), x1 - x0);
    b.at({ x, z, ry }, () => stoneWall(site, length, 1.7));
    data.colliders.push({ shape: 'box', position: [x, 1.2, z], halfSize: [length / 2 + 0.1, 1.2, 0.3], rotationY: ry });
  }
  for (const [x, z, ry] of [[15.8, -28.6, -0.38], [-11.45, -29.85, 0.176]] as const) {
    b.at({ x, z, ry }, () => gardenGate(site, 3.4));
    data.colliders.push({ shape: 'box', position: [x, 1.5, z], halfSize: [2.4, 1.5, 0.3], rotationY: ry });
  }
  for (const [x, z] of [[4.4, 28.6], [-4.6, 28.6], [-2.2, -28.6], [5.8, -28.6]] as const) {
    b.at({ x, z }, () => pottedFir(site, 2.1));
    post(site, x, z, 0.36, 0.8);
  }
}

/** What people left in the snow today: shovelled clods, footprints and sled runs. */
function traces(site: Site): void {
  const { dice } = site;
  for (const [dx, dz] of WALKS) {
    for (const side of [-2, 2]) clods(site, [[dx * 13 + dz * side, dz * 13 - dx * side], [dx * 29 + dz * side, dz * 29 - dx * side]], 0.3, 2.2);
  }
  for (const r of [13.1]) clods(site, steps(0, 360, 12).map((deg) => polar(deg, r)), 0.3, 1.6);
  const walk = (...points: [number, number][]) => footprints(site, dice, points);
  walk([2.4, 26.6], [4.2, 25.2], [8, 21.6], [11.2, 20]);
  walk([1.4, 24.6], [3.6, 23.4], [5.3, 22.6]);
  walk([-1.6, 24], [-5, 21.2], [-8, 20.4], [-14, 19], [-17, 16.6]);
  walk(polar(40, 12.8), [12.2, 13.6], [15.6, 17.2], [21, 21]);
  walk(polar(285, 12.8), [-17, 6.4], [-24, 9.6], [-28.6, 10.6]);
  walk(polar(240, 13.6), [-17, -10.6], [-24, -14.8]);
  walk(polar(122, 13.6), [17, -9.6], [23.4, -11]);
  walk([6.4, -9], [7.4, -16], [5, -24], [2, -28]);
  walk([24, 3], [27, 8], [28.8, 10]);
  sledTracks(site, steps(0, 1, 0.045).map((t) => [16.4 - 9 * t, 21.2 - 6.6 * t + Math.sin(t * 5) * 1.1]));
  sledTracks(site, steps(0, 1, 0.045).map((t) => [-16.9 - 5.6 * t, 17.6 - 9.4 * t + Math.sin(t * 6) * 0.7]));
  sledTracks(site, steps(0, 1, 0.045).map((t) => [24.4 - 3.4 * t + Math.sin(t * 5) * 0.8, 5.4 - 12 * t]));
}

/** Clock tower rising from the town hall: square shaft, belfry with open arches and a snowy spire. */
function clockTower(site: Site): void {
  const { b } = site;
  const hall = LOTS.find((l) => l.spec.id === 'town-hall')!;
  // The shaft grows out of the cornice below the top storey.
  const w = 4.4, y0 = 8.3, shaft = 17.6, belfry = 21;
  b.object({ x: hall.x, z: hall.z - w / 2 + 0.85 }, (p) => { p.x += Math.sin(p.y * 0.21) * 0.05; }, () => {
    b.use('plaster', PLASTER.cream);
    box(b, 0, (y0 + shaft) / 2, 0, w, shaft - y0, w, 0.05, 14);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let y = y0, i = 0; y < shaft - 0.1; y += 0.5, i++) {
          b.use('stone', STONE.light, 0.88 + ((i * 5) % 7) * 0.03);
          box(b, sx * (w / 2 - 0.2), y + 0.25, sz * (w / 2 - 0.2), i % 2 ? 0.55 : 0.72, 0.485, i % 2 ? 0.72 : 0.55, 0.03);
        }
      }
    }
    const ledge = (y: number, grow: number, snow = 0.2) => {
      b.use('stone', STONE.light);
      box(b, 0, y - 0.12, 0, w + grow, 0.2, w + grow, 0.05, 4);
      b.use('stone', STONE.light, 0.92);
      box(b, 0, y + 0.06, 0, w + grow + 0.3, 0.18, w + grow + 0.3, 0.05, 4);
      b.at({ y: y + 0.14 }, () => snowPad(b, w + grow + 0.26, w + grow + 0.26, snow, { step: 0.5, seed: y, over: 0.07 }));
    };
    ledge(13.2, 0.2, 0.14);
    ledge(shaft, 0.4);
    for (let k = 0; k < 4; k++) {
      b.at({ ry: (k * Math.PI) / 2 }, () => {
        b.at({ y: 15.4, z: w / 2 + 0.03 }, () => {
          b.use('stone', STONE.light);
          extrude(b, arc(0, 0, 1.55, 0, Math.PI * 2, 32).slice(0, 32), 0.24, 0.06, false);
          // The town always sees the hour.
          clockFace(site, 1.28, 0.14, 11, 52, true);
          b.use('paint', PAINT.gold);
          b.at({ z: 0.12, rx: Math.PI / 2 }, () => lathe(b, [[1.28, -0.02], [1.42, -0.02], [1.42, 0.06], [1.28, 0.06]], { segments: 32 }));
        });
        if (k !== 2) b.at({ y: 9.7, z: w / 2 }, () => windowUnit(site, { w: 1.3, h: 2.3, variant: k, frame: PAINT.cream, wall: PLASTER.cream, applied: true, arched: false, surround: 'stone', panes: 2 }));
        // Belfry: corner piers and an arch on every side.
        for (const sx of [-1, 1]) {
          b.use('stone', STONE.warm);
          beam(b, [sx * (w / 2 - 0.35), shaft, w / 2 - 0.35], [sx * (w / 2 - 0.35), belfry, w / 2 - 0.35], 0.66, 0.66, { bevel: 0.05, up: [0, 0, 1], seg: 4 });
        }
        b.at({ y: shaft, z: w / 2 - 0.35 }, () => archStones(b, w - 1.5, belfry - shaft - 0.25, 1.1, STONE.light, 0.4, 0.4, 9));
      });
    }
    b.use('metal', PAINT.gold, 0.8);
    b.at({ y: shaft + 1.5 }, () => lathe(b, [[1.02, 0], [1.0, 0.08], [0.78, 0.4], [0.62, 1.0], [0.5, 1.3], [0.2, 1.46], [0.08, 1.7], [0, 1.72]], { segments: 18, crease: 0.9 }));
    b.use('glow/#ffb65c');
    b.at({ y: shaft + 0.3 }, () => lathe(b, [[0, 0], [0.3, 0.1], [0.3, 0.3], [0, 0.4]], { segments: 8 }));
    ledge(belfry, 0.3, 0.16);
    b.at({ y: belfry + 0.2 }, () => coneRoof(site, w / 2 + 0.1, 8.2, ROOF.moss, 5, 20));
    site.lamp(0, shaft + 1, 0, 20, 9);
  });
}
