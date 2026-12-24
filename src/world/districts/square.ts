import type { Vec3 } from '../../contracts';
import { InstanceSet } from '../kit/scene';
import { beam, box, extrude, arc, lathe } from '../kit/shapes';
import { snowMound, snowPad } from '../kit/snow';
import { LOTS, lotPoint } from '../layout';
import { PAINT, PLASTER, ROOF, STONE } from '../palette';
import { greatTree } from '../parts/greatTree';
import { squareGround, squareWalks } from '../parts/ground';
import { anchorsOf, house } from '../parts/house';
import { archStones, windowUnit } from '../parts/openings';
import { bench, festoon, gardenFir, pottedFir, stoneWall, streetLamp } from '../parts/props';
import { coneRoof } from '../parts/roof';
import { clockFace } from '../parts/signs';
import type { Site } from '../site';
import { headingOf } from './row';

/** Star Square: grand facades around the plaza, the Great Tree, lamps, benches and gardens in the gaps. */
export function buildSquare(site: Site): void {
  const { data } = site;
  const ground = site.chunk('square-props'), tree = site.chunk('square-tree');
  squareGround(site.chunk('square-ground'));
  squareWalks(site.chunk('square-ground'));
  greatTree(tree);
  data.colliders.push({ shape: 'cylinder', position: [0, 3, 0], radius: 4.62, halfHeight: 3 });

  for (const lot of LOTS) {
    if (lot.district !== 'square') continue;
    const target = site.chunk(lot.chunk);
    house(target, lot.spec, { x: lot.x, z: lot.z, ry: lot.ry });
    const a = anchorsOf(lot.spec);
    const [x, z] = lotPoint(lot, a.doorX, 1.4);
    data.spot(`square-door-${lot.spec.id}`, x, z, headingOf(lot), 'square');
  }
  clockTower(site.chunk('square-north'));

  // ---- double lamps in a wide circle, benches facing the tree
  const lamps = [22, 58, 112, 135, 180, 222, 248, 302, 338];
  lamps.forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.sin(a) * 21, z = Math.cos(a) * 21;
    ground.b.at({ x, z, ry: a }, () => streetLamp(ground, { double: true, wreath: i % 2 === 0, intensity: 24, range: 12, alwaysOn: i % 3 === 0 }));
    data.colliders.push({ shape: 'cylinder', position: [x, 1.5, z], radius: 0.18, halfHeight: 1.5 });
  });
  [40, 75, 122, 200, 238, 285, 320].forEach((deg, i) => {
    const a = (deg * Math.PI) / 180;
    const x = Math.sin(a) * 13.2, z = Math.cos(a) * 13.2, ry = a + Math.PI;
    ground.b.at({ x, y: 0.04, z, ry }, () => bench(ground));
    data.colliders.push({ shape: 'box', position: [x, 0.35, z], halfSize: [0.85, 0.35, 0.3], rotationY: ry });
    data.spot(`square-bench-${i + 1}`, x - Math.sin(a) * 0.8, z - Math.cos(a) * 0.8, ry, 'square');
  });

  // ---- bulbs from the lamps to the facades
  const ring: Vec3[] = lamps.map((deg) => {
    const a = (deg * Math.PI) / 180;
    return [Math.sin(a) * 21, 3.35, Math.cos(a) * 21];
  });
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    // Leave the exits open to the view.
    if (Math.hypot(p[0] - q[0], p[2] - q[2]) < 16.5) festoon(ground, p, q, 0.75, ['gold', 'amber'], { every: 0.55 });
  }

  // ---- gardens and walls in the gaps between facades
  const firs = site.assembly.set('garden-fir-square', () => new InstanceSet('garden-fir', gardenFir(site.dice.next), 'square', { shadow: true, farFrom: 60 }));
  const groves: [number, number, number][] = [
    [18.6, 32.5, 6], [30.6, 21.4, 7], [33.8, 20.2, 5.4], [-18.7, 32.4, 6.6], [-30.6, 21.5, 6.2], [-33.6, 20.4, 7], [15.4, -31.2, 6.8], [17.6, -29.6, 4.6], [13.4, -33.6, 5.6],
    [28.4, -21.6, 6.6], [30.2, -23.6, 5], [-34.2, -8.2, 6.8], [-35.4, -5.6, 5], [-10, -34.4, 5.6], [36.4, -4.8, 5.6], [36.8, 4.4, 6.4], [-36.6, 4, 6],
  ];
  for (const [x, z, h] of groves) {
    firs.add([x, 0.05, z], h, x * 2.3);
    ground.b.at({ x, z }, () => snowMound(ground.b, 1.7, 1.7, 0.5, x + z));
    data.colliders.push({ shape: 'cylinder', position: [x, 1.5, z], radius: 0.8, halfHeight: 1.5 });
  }
  const walls: [Vec3, Vec3][] = [
    [[17.6, 0, 31], [19.4, 0, 29.6]], [[28.4, 0, 20.4], [30.6, 0, 18.4]], [[-17.6, 0, 31], [-19.4, 0, 29.6]], [[-28.4, 0, 20.4], [-30.6, 0, 18.4]],
    [[11.2, 0, -30.4], [18.6, 0, -28.2]], [[25.6, 0, -21.4], [28.4, 0, -18]], [[-11.2, 0, -30.8], [-7.6, 0, -30.8]], [[-32.8, 0, -12], [-33.6, 0, -4.8]],
  ];
  for (const [p, q] of walls) {
    const length = Math.hypot(p[0] - q[0], p[2] - q[2]);
    const x = (p[0] + q[0]) / 2, z = (p[2] + q[2]) / 2, ry = Math.atan2(-(q[2] - p[2]), q[0] - p[0]);
    ground.b.at({ x, z, ry }, () => stoneWall(ground, length, 1.15));
    data.colliders.push({ shape: 'box', position: [x, 1.2, z], halfSize: [length / 2 + 0.1, 1.2, 0.3], rotationY: ry });
  }
  for (const [x, z] of [[4.4, 28.6], [-4.6, 28.6], [-2.2, -28.6], [5.8, -28.6]] as const) {
    ground.b.at({ x, z }, () => pottedFir(ground, 2.1));
    data.colliders.push({ shape: 'cylinder', position: [x, 0.8, z], radius: 0.36, halfHeight: 0.8 });
  }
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
          clockFace(b, 1.28, 0.14, 11, 52, true);
          b.use('paint', PAINT.gold);
          b.at({ z: 0.12, rx: Math.PI / 2 }, () => lathe(b, [[1.28, -0.02], [1.42, -0.02], [1.42, 0.06], [1.28, 0.06]], { segments: 32 }));
        });
        if (k % 2 === 0 || k === 1) b.at({ y: 9.7, z: w / 2 }, () => windowUnit(site, { w: 1.3, h: 2.3, variant: k, frame: PAINT.cream, wall: PLASTER.cream, applied: true, arched: false, surround: 'stone', panes: 2 }));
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
