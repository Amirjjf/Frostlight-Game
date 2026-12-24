import { InstanceSet } from '../kit/scene';
import { ball, box, lathe } from '../kit/shapes';
import { PAINT, PLASTER, ROOF } from '../palette';
import { gardenFir } from '../parts/props';
import { chimney, roof, RoofShape } from '../parts/roof';
import type { Site } from '../site';

/**
 * Roofs behind the first row of houses, so that no view ends in an empty field. Simple bodies with full
 * silhouettes: roof, snow, chimney and a few lit windows. Later districts replace the ones in their way.
 */
export function buildSkyline(site: Site): void {
  const { dice } = site;
  const places: [number, number, number, number][] = [];
  for (const side of [-1, 1]) {
    for (let row = 0; row < 2; row++) {
      for (let z = 43 + row * 4; z < 100; z += 9.4) {
        const x = side * (22 + row * 13.5) + dice.spread(1.6);
        // Keep the courtyard and its view free.
        if (side > 0 && row === 0 && z > 62 && z < 88) continue;
        places.push([x, z + dice.spread(1.4), (side > 0 ? -1 : 1) * Math.PI / 2 + dice.spread(0.3), row]);
      }
    }
  }
  for (const x of [-26, -13, 0, 13, 27]) places.push([x, 110 + dice.spread(2), Math.PI + dice.spread(0.2), 1]);
  // Behind the plaza corners.
  places.push([42, 34, -2.4, 1], [31, 41, -2.7, 0], [-42, 34, 2.4, 1], [-31, 41, 2.7, 0], [-41, -27, 0.9, 1], [43, -27, -0.8, 1]);
  // Across the canal.
  for (const x of [-34, -24, -4, 7, 33, 44]) places.push([x, -55 + dice.spread(3), dice.spread(0.35), 1]);

  const colors = Object.values(PLASTER), roofs = Object.values(ROOF);
  for (const [x, z, ry, row] of places) {
    // Both sides of the street are in view together, so they share their draw calls.
    const part = site.chunk(z < 0 ? 'skyline-north' : 'skyline-south');
    const { b } = part;
    b.backdrop = true;
    const w = dice.range(6.8, 9.6), depth = dice.range(8, 11), eaves = dice.range(5.6, 8.2) + row * 0.8;
    const plaster = dice.pick(colors), color = dice.pick(roofs);
    const shape = new RoofShape({ kind: dice.chance(0.25) ? 'halfHip' : 'gable', half: w / 2, front: 0, back: -depth, pitch: dice.range(1.15, 1.55), over: 0.35, frontOver: 0.4, color, trim: PAINT.cream, detail: 0, seed: Math.round(x + z), snow: 0.32 });
    b.object({ x, z, ry }, null, () => {
      b.use('plaster', plaster, 0.9);
      box(b, 0, eaves / 2, -depth / 2, w, eaves, depth, 0.05, 3);
      for (const [face, sign] of [[0, 1], [-depth, -1]] as const) {
        const v = [[-w / 2, eaves], [w / 2, eaves], [w * 0.2, eaves + shape.height(w * 0.2, -1) - 0.1], [-w * 0.2, eaves + shape.height(w * 0.2, -1) - 0.1], [0, eaves + shape.height(0, 0) - 0.1]].map(([px, py]) => b.v(px, py, face, 0, 0, sign, px, py));
        const order = sign > 0 ? [[0, 1, 2], [0, 2, 3], [3, 2, 4]] : [[0, 2, 1], [0, 3, 2], [3, 4, 2]];
        for (const [i, j, k] of order) b.tri(v[i], v[j], v[k]);
      }
      b.at({ y: eaves }, () => roof(part, shape));
      chimney(part, dice.pick([-1, 1]) * w * 0.24, eaves + shape.at(w * 0.26) - 0.2, -depth * dice.range(0.3, 0.7), 1.6);
      // Windows on the faces that can be seen from the streets and from above.
      for (const [ox, oz, turn, span] of [[0, 0.02, 0, w], [w / 2 + 0.02, -depth / 2, Math.PI / 2, depth], [-w / 2 - 0.02, -depth / 2, -Math.PI / 2, depth]] as const) {
        b.at({ x: ox, z: oz, ry: turn }, () => {
          for (let y = 3.4; y < eaves - 1.2; y += 2.6) {
            for (const px of [-span * 0.28, span * 0.05, span * 0.32]) {
              if (dice.chance(0.3)) continue;
              b.use(`window/${dice.int(0, 1)}`);
              b.quad(b.v(px - 0.42, y, 0.03, 0, 0, 1, 0, 0), b.v(px + 0.42, y, 0.03, 0, 0, 1, 1, 0), b.v(px + 0.42, y + 1.2, 0.03, 0, 0, 1, 1, 1), b.v(px - 0.42, y + 1.2, 0.03, 0, 0, 1, 0, 1));
              b.use('paint', PAINT.cream);
              box(b, px, y + 0.6, 0.05, 0.06, 1.2, 0.05, 0.008);
              box(b, px, y + 0.72, 0.05, 0.84, 0.05, 0.05, 0.008);
              b.use('snow', '#eef3fb');
              box(b, px, y - 0.02, 0.08, 1.05, 0.12, 0.2, 0.045);
            }
          }
        });
      }
    });
  }

  // A church spire for the horizon in the south-west.
  const { b } = site.chunk('skyline-south');
  b.object({ x: -40, z: 104 }, null, () => {
    b.use('stone', '#837668', 0.9);
    box(b, 0, 9, 0, 5, 18, 5, 0.08, 4);
    b.use('snow', '#eef3fb');
    lathe(b, [[3.9, 17.6], [4.0, 18], [2.4, 20.4], [0.9, 27], [0, 33]], { segments: 8, crease: 0.9 });
    b.use('metal', PAINT.gold);
    ball(b, 0, 33.2, 0, 0.3);
  });

  const firs = site.assembly.set('skyline-fir', () => new InstanceSet('skyline-fir', gardenFir(dice.next, true), 'row'));
  for (let i = 0; i < 44; i++) {
    const side = dice.chance(0.5) ? 1 : -1;
    const x = side * dice.range(17, 45), z = dice.range(40, 104);
    if (places.some(([px, pz]) => Math.hypot(px - x, pz - z) < 7.4) || (x > 12 && x < 28 && z > 65 && z < 85)) continue;
    firs.add([x, 0, z], dice.range(4, 8.5), i);
  }
}
