import { ball, bar, box, lathe, pad } from '../kit/shapes';
import { PAINT, PLASTER, ROOF, TIMBER } from '../palette';
import { firSet } from '../parts/fir';
import { chimney, dormer, roof, RoofShape } from '../parts/roof';
import type { Site } from '../site';

/**
 * Houses behind the first row, so that no view ends in an empty field. Simple bodies with full silhouettes
 * and just enough timber, shutters and lit windows for the distance. Later districts replace the ones in their way.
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
  places.push([42, 34, -2.4, 1], [31, 41, -2.7, 0], [-42, 34, 2.4, 1], [-31, 41, 2.7, 0], [-41, -29, 0.9, 1], [43, -29, -0.8, 1], [32, -39, -0.5, 1], [-28, -40, 0.4, 1]);
  // Across the canal.
  for (const x of [-34, -23, -13, -3, 7, 28, 39]) places.push([x, -56 + dice.spread(2.5), dice.spread(0.35), 1]);

  for (const [x, z, ry, row] of places) {
    // Both sides of the street are in view together, so they share their draw calls. Its southern end is seen alone.
    townhouse(site.chunk(z < 0 ? 'skyline-north' : z > 102 ? 'skyline-end' : 'skyline-south'), x, z, ry, row);
  }

  // A church spire for the horizon in the south-west.
  const { b } = site.chunk('skyline-end');
  b.object({ x: -40, z: 104 }, null, () => {
    b.use('stone', '#837668', 0.9);
    box(b, 0, 9, 0, 5, 18, 5, 0.08, 4);
    b.use('snow', '#eef3fb');
    lathe(b, [[3.9, 17.6], [4.0, 18], [2.4, 20.4], [0.9, 27], [0, 33]], { segments: 12, crease: 0.9 });
    b.use('metal', PAINT.gold);
    ball(b, 0, 33.2, 0, 0.3);
  });

  const firs = firSet(site, true);
  for (let i = 0; i < 44; i++) {
    const side = dice.chance(0.5) ? 1 : -1;
    const x = side * dice.range(17, 45), z = dice.range(40, 104);
    if (places.some(([px, pz]) => Math.hypot(px - x, pz - z) < 7.4) || (x > 12 && x < 28 && z > 65 && z < 85)) continue;
    firs.add([x, 0, z], dice.range(4, 8.5), i);
  }
  // Tree tops over the garden walls of the square.
  for (const [x, z, h] of [[17.5, -40, 8], [23.5, -37, 7], [12.5, -41, 6.5], [-13.4, -40.5, 8], [-8.4, -43, 7], [-18.6, -38.5, 7.4], [-46, 10, 8], [-45, -10, 7]] as const) firs.add([x, 0, z], h, x);
}

const colors = Object.values(PLASTER), roofs = Object.values(ROOF), beams = Object.values(TIMBER);

/** One house of the background. Those of a second `row` may have another floor. `behind`: people also look at its back. */
export function townhouse(part: Site, x: number, z: number, ry: number, row: number, behind = false): void {
  const { b, dice } = part;
  b.backdrop = true;
  const w = dice.range(6.8, 9.6), depth = dice.range(8, 11), storey = 2.7;
  const floors = 2 + (row && dice.chance(0.6) ? 1 : 0), eaves = 0.3 + storey * floors + dice.range(0, 0.5);
  const plaster = dice.pick(colors), color = dice.pick(roofs), timber = dice.chance(0.75) ? dice.pick(beams) : null, shutters = dice.pick([PAINT.pine, PAINT.wine, PAINT.blue, null]);
  const shape = new RoofShape({ kind: dice.chance(0.3) ? 'halfHip' : 'gable', half: w / 2, front: 0, back: -depth, pitch: dice.range(1.15, 1.55), over: 0.35, frontOver: 0.4, color, trim: PAINT.cream, detail: 0, seed: Math.round(Math.abs(x) + Math.abs(z)), snow: 0.32 });
  b.object({ x, z, ry }, null, () => {
    b.use('plaster', plaster, 0.9);
    box(b, 0, eaves / 2, -depth / 2, w, eaves, depth, 0.05, 3);
    const gable = (px: number) => eaves + Math.min(shape.height(px, 0), shape.height(px, -1)) - 0.1;
    for (const [face, sign] of [[0, 1], [-depth, -1]] as const) {
      const v = [[-w / 2, eaves], [w / 2, eaves], [w * 0.2, gable(w * 0.2)], [-w * 0.2, gable(w * 0.2)], [0, gable(0)]].map(([px, py]) => b.v(px, py, face, 0, 0, sign, px, py));
      const order = sign > 0 ? [[0, 1, 2], [0, 2, 3], [3, 2, 4]] : [[0, 2, 1], [0, 3, 2], [3, 4, 2]];
      for (const [i, j, k] of order) b.tri(v[i], v[j], v[k]);
    }
    b.at({ y: eaves }, () => roof(part, shape));
    chimney(part, dice.pick([-1, 1]) * w * 0.24, eaves + shape.at(w * 0.26) - 0.2, -depth * dice.range(0.3, 0.7), 1.6);
    if (dice.chance(0.7)) {
      const side = dice.pick([-1, 1]), q = (w / 2) * 0.36;
      b.at({ x: side * (w / 2 - q), y: eaves + shape.at(q) + 0.2, z: -depth * dice.range(0.35, 0.6), ry: (side * Math.PI) / 2 }, () => dormer(part, 0.95, 1.1, 1.3, { wall: plaster, frame: PAINT.cream, roof: color, trim: PAINT.cream, variant: dice.int(0, 3), detail: 0, seed: row }));
    }
    // Every house keeps to one kind of window and mostly to one kind of room.
    const wide = dice.range(0.78, 1.08), tall = dice.range(1.15, 1.4), twin = dice.chance(0.4), room = dice.int(0, 3), boards = shutters ?? PAINT.wine;
    const sill = (px: number, y: number, pw: number) => {
      b.use('snow', '#eef3fb');
      pad(b, px, y - 0.01, pw + 0.2, 0.14, 0, 0.18, 0.05);
    };
    const pane = (px: number, y: number, pw: number, ph: number, quiet = false) => {
      if (quiet) {
        // Shutters pulled to for the night.
        b.use('paint', boards, 0.95);
        for (const s of [-1, 1]) pad(b, px + (s * pw) / 4, y + ph / 2, pw / 2 - 0.02, ph, 0.02, 0.095, 0.015);
        b.use('paint', boards, 0.7);
        for (const s of [-1, 1]) for (const t of [0.27, 0.73]) pad(b, px + (s * pw) / 4, y + ph * t, pw / 2 - 0.16, ph * 0.32, 0.09, 0.115, 0.01);
        sill(px, y, pw);
        return;
      }
      b.use(`window/${dice.chance(0.75) ? room : (room + 1) % 4}`);
      b.quad(b.v(px - pw / 2, y, 0.03, 0, 0, 1, 0, 0), b.v(px + pw / 2, y, 0.03, 0, 0, 1, 1, 0), b.v(px + pw / 2, y + ph, 0.03, 0, 0, 1, 1, 1), b.v(px - pw / 2, y + ph, 0.03, 0, 0, 1, 0, 1));
      b.use('paint', PAINT.cream);
      bar(b, px, y, px, y + ph, 0.06, 0.02, 0.08);
      bar(b, px - pw / 2, y + ph * 0.6, px + pw / 2, y + ph * 0.6, 0.05, 0.02, 0.08);
      for (const s of [-1, 1]) bar(b, px + (s * pw) / 2, y, px + (s * pw) / 2, y + ph, 0.08, 0, 0.09);
      bar(b, px - pw / 2, y + ph, px + pw / 2, y + ph, 0.1, 0, 0.1);
      if (shutters && !timber) {
        b.use('paint', shutters);
        for (const s of [-1, 1]) pad(b, px + s * (pw / 2 + 0.24), y + ph / 2, 0.38, ph, 0.02, 0.085, 0.012);
      }
      sill(px, y, pw);
    };
    // An oriel on carved brackets breaks some of the flat fronts.
    const oriel = dice.chance(0.5) ? dice.pick([-1, 0, 1]) * w * 0.2 : null, ow = 1.9, od = 0.62;
    if (oriel !== null) {
      b.at({ x: oriel, y: 0.3 + storey }, () => {
        b.use('timber', timber ?? TIMBER.dark);
        for (const s of [-1, 1]) box(b, s * (ow / 2 - 0.12), -0.12, od / 2, 0.16, 0.3, od, 0.04);
        b.use(timber ? 'plaster' : 'paint', timber ? plaster : boards, 1.08);
        box(b, 0, 0.42, od / 2, ow, 0.84, od, 0.03);
        box(b, 0, storey - 0.3, od / 2, ow, 0.36, od, 0.03);
        b.use('timber', timber ?? TIMBER.dark);
        for (const s of [-1, 0, 1]) box(b, s * (ow / 2 - 0.05), storey / 2 - 0.05, od - 0.03, 0.12, storey - 0.3, 0.12, 0.02);
        b.at({ z: od - 0.06 }, () => { for (const s of [-1, 1]) pane(s * ow * 0.25, 0.86, ow / 2 - 0.16, storey - 1.36); });
        b.use('snow', '#eef3fb');
        lathe(b, [[1.12, storey - 0.14], [1.18, storey - 0.04], [1.0, storey + 0.14], [0.5, storey + 0.42], [0, storey + 0.5]], { segments: 10, from: -Math.PI / 2, to: Math.PI / 2, oval: 0.72, crease: 9 });
      });
    }
    // Faces that can be seen from the streets and from above.
    for (const [ox, oz, turn, span] of [[0, 0.02, 0, w], [w / 2 + 0.02, -depth / 2, Math.PI / 2, depth], [-w / 2 - 0.02, -depth / 2, -Math.PI / 2, depth], [0, -depth - 0.02, Math.PI, w]] as const) {
      const back = turn === Math.PI;
      if (back && !behind) continue;
      b.at({ x: ox, z: oz, ry: turn }, () => {
        const count = Math.round(span / 2.4);
        for (let f = 0; f < floors; f++) {
          const y = 0.3 + storey * f;
          for (let i = 0; i < count; i++) {
            const px = -span / 2 + (span * (i + 0.5)) / count;
            if ((!f && !back) || (!turn && f === 1 && oriel !== null && Math.abs(px - oriel) < ow / 2 + wide / 2)) continue;
            if (dice.chance(0.14)) continue;
            const quiet = dice.chance(0.24);
            if (twin && !shutters) for (const s of [-1, 1]) pane(px + s * 0.4, y + 0.85, 0.66, tall, quiet);
            else pane(px, y + 0.85, wide, tall, quiet);
          }
          if (!timber || !f) continue;
          b.use('timber', timber);
          bar(b, -span / 2, y + 0.02, span / 2, y + 0.02, 0.22, 0, 0.07);
          bar(b, -span / 2, y + storey - 0.12, span / 2, y + storey - 0.12, 0.18, 0, 0.06);
          for (let i = 0; i <= count; i++) {
            const px = -span / 2 + 0.09 + ((span - 0.18) * i) / count;
            bar(b, px, y, px, y + storey, 0.18, 0, 0.065);
            if (i < count && (i + f) % 2) bar(b, px + 0.12, y + 0.12, px + 0.62, y + storey - 0.24, 0.13, 0, 0.055);
          }
        }
        if (turn) return;
        pane(0, eaves + 0.6, 0.8, 1.05);
        if (!timber) return;
        b.use('timber', timber);
        bar(b, -w * 0.28, eaves + 1.95, w * 0.28, eaves + 1.95, 0.15, 0, 0.06);
        for (const s of [-1, 1]) bar(b, s * 0.62, eaves, s * 0.62, gable(0.62), 0.15, 0, 0.06);
      });
    }
  });
}
