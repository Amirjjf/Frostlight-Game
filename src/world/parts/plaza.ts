import type { Vec3 } from '../../contracts';
import { arc, ball, beam, box, extrude, hang, lathe, pad, tube } from '../kit/shapes';
import { snowDome, snowMound, snowPad } from '../kit/snow';
import { BRASS, IRON, PAINT, STONE, TIMBER, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, garland, wreath } from './greenery';
import { lanternBody } from './openings';
import { awning } from './shop';

/** Furniture of Star Square. Origins on the ground, fronts facing +Z. */

/** Carved fence post with a snow cap, or with a lantern on top. */
function post(site: Site, lantern: boolean): void {
  const { b, dice } = site;
  b.use('timber', TIMBER.warm, dice.range(0.9, 1.1));
  box(b, 0, 0.42, 0, 0.17, 0.9, 0.17, 0.026);
  b.use('paint', PAINT.wine);
  box(b, 0, 0.89, 0, 0.23, 0.07, 0.23, 0.02);
  b.use('paint', PAINT.gold, 0.9);
  lathe(b, [[0.09, 0.74], [0.128, 0.75], [0.128, 0.79], [0.09, 0.8]], { segments: 4, facets: true, from: Math.PI / 4, to: Math.PI * 2.25 });
  if (lantern) b.at({ y: 0.92, s: 0.95 }, () => lanternBody(site));
  else b.at({ y: 0.92 }, () => snowDome(b, 0.12, 0.13, dice.next() * 9, 14, 0.035));
}

/** Low fence round the Great Tree: turned pickets, garlands from post to post, open towards the Row. */
export function treeFence(site: Site, radius: number, gap: number): void {
  const { b, dice, data } = site;
  const sections = 22;
  const from = gap, to = Math.PI * 2 - gap;
  for (let i = 0; i <= sections; i++) {
    const a = from + ((to - from) * i) / sections;
    b.at({ x: Math.sin(a) * radius, z: Math.cos(a) * radius, ry: a }, () => post(site, i % 3 === 0 || i === sections));
    if (i === sections) break;
    const c = from + ((to - from) * (i + 1)) / sections, mid = (a + c) / 2;
    const w = 2 * radius * Math.sin((c - a) / 2), r = radius * Math.cos((c - a) / 2);
    const x = Math.sin(mid) * r, z = Math.cos(mid) * r;
    b.at({ x, z, ry: mid }, () => {
      for (const [y, h] of [[0.24, 0.07], [0.68, 0.08]]) {
        b.use('timber', TIMBER.warm, dice.range(0.9, 1.15));
        beam(b, [-w / 2 + 0.05, y, 0], [w / 2 - 0.05, y, 0], 0.06, h, { bevel: 0.014 });
      }
      const pickets = 9;
      for (let k = 0; k < pickets; k++) {
        const px = -w / 2 + (w * (k + 0.5)) / pickets, tall = 0.62 + 0.14 * Math.sin(((k + 0.5) / pickets) * Math.PI);
        b.use('paint', PAINT.cream, dice.range(0.82, 0.98));
        b.at({ x: px, y: 0.1, z: 0.05 }, () => extrude(b, [[-0.045, 0], [0.045, 0], [0.045, tall - 0.07], [0.034, tall - 0.028], [0, tall], [-0.034, tall - 0.028], [-0.045, tall - 0.07]], 0.032, 0.008));
      }
      b.at({ y: 0.72 }, () => snowPad(b, w - 0.2, 0.05, 0.07, { step: 0.22, seed: i, over: 0.03, rough: 0.8 }));
      garland(site, hang([-w / 2, 0.86, 0.1], [w / 2, 0.86, 0.1], 0.2, 7), { radius: 0.075, every: 0.27, bulbs: 'gold' });
      if (i % 3 === 1) bow(b, w / 2, 0.84, 0.2, 0.2);
    });
    data.colliders.push({ shape: 'box', position: [x, 0.5, z], halfSize: [w / 2, 0.5, 0.14], rotationY: mid });
  }
}

/** Squat stone bollard with an iron ring and a cap of snow. */
export function bollard(site: Site): void {
  const { b, dice } = site;
  // Frosted stone, lighter than walls, so that the row of posts reads against the dark facades.
  b.use('stone', '#c9cede', dice.range(0.95, 1.12));
  lathe(b, [[0.2, -0.05], [0.19, 0.1], [0.155, 0.16], [0.145, 0.5], [0.17, 0.56], [0.17, 0.62], [0.13, 0.7], [0, 0.74]], { segments: 16, crease: 0.7 });
  b.use('metal', IRON);
  lathe(b, [[0.15, 0.4], [0.168, 0.41], [0.168, 0.45], [0.15, 0.46]], { segments: 16 });
  b.at({ y: 0.64 }, () => snowDome(b, 0.145, 0.15, dice.next() * 9, 22, 0.03));
  snowMound(b, 0.42, 0.4, 0.13, dice.next() * 9, 5, 18);
}

/** Roofed board with notes, a town plan and a drawing of the lost star. */
export function noticeBoard(site: Site): void {
  const { b, dice } = site;
  const w = 1.75;
  for (const side of [-1, 1]) {
    b.use('timber', TIMBER.brown, dice.range(0.9, 1.1));
    beam(b, [side * w * 0.5, -0.05, 0], [side * w * 0.5, 2.5, 0], 0.13, 0.13, { bevel: 0.022, up: [0, 0, 1], seg: 3 });
    beam(b, [side * w * 0.5, 2.07, 0], [side * w * 0.5, 2.45, 0.36], 0.07, 0.08, { bend: -0.04, seg: 4, up: [0, 1, 0] });
    b.at({ x: side * w * 0.5 }, () => snowMound(b, 0.4, 0.36, 0.14, side, 4, 12));
  }
  for (let i = 0; i < 5; i++) {
    b.use('planks', WOOD.plank, dice.range(0.75, 1.05));
    box(b, 0, 0.98 + i * 0.21, 0, w - 0.06, 0.2, 0.05, 0.012, 2);
  }
  b.use('timber', TIMBER.dark);
  for (const y of [0.86, 1.98]) box(b, 0, y, 0.01, w, 0.09, 0.11, 0.02);
  const paper = (x: number, y: number, pw: number, ph: number, tilt: number, tone = '#e9dfc6') => b.at({ x, y, z: 0.032, rz: tilt }, () => {
    // The board stands with its back to the tree, so the paper has to be bright of its own.
    b.use('cloth', tone, 1.5);
    // Lower corners curl away from the board.
    const ids = [0, 0.5, 1].map((t) => [-0.5, 0, 0.5].map((u) => b.v(u * pw, (0.5 - t) * ph, t * t * (0.012 + 0.03 * Math.abs(u)), u * 0.3, -0.25 * t, 1, u * pw, t * ph)));
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) b.quad(ids[r + 1][c], ids[r + 1][c + 1], ids[r][c + 1], ids[r][c]);
    b.use('metal', BRASS);
    ball(b, 0, ph * 0.44, 0.008, 0.013, 6, 4);
  });
  const lines = (x: number, y: number, n: number, wide: number, tilt: number) => b.at({ x, y, z: 0.05, rz: tilt }, () => {
    // Words of different lengths, written with a broad pen.
    b.use('paint', '#4a2f38');
    for (let i = 0; i < n; i++) {
      const end = wide * (i === n - 1 ? 0.12 : 0.5 - 0.03 * (i % 2));
      for (let x = -wide / 2, k = 0; x < end - 0.02; k++) {
        const word = Math.min(end - x, 0.05 + 0.045 * ((i * 5 + k * 3) % 4) / 3);
        pad(b, x + word / 2, -i * 0.066 + 0.004 * ((k + i) % 2), word, 0.024, 0, 0.003, 0.004);
        x += word + 0.02;
      }
    }
  });
  paper(-0.53, 1.43, 0.46, 0.64, 0.04);
  lines(-0.53, 1.36, 4, 0.36, 0.04);
  // A drawing of the Great Tree above the invitation.
  b.at({ x: -0.53, y: 1.5, z: 0.05, rz: 0.04 }, () => {
    b.use('paint', PAINT.green, 1.25);
    for (const [y, r] of [[0, 0.11], [0.06, 0.085], [0.115, 0.058]] as const) {
      const v = [b.v(-r, y, 0.002, 0, 0, 1, 0, 0), b.v(r, y, 0.002, 0, 0, 1, 1, 0), b.v(0, y + 0.1, 0.002, 0, 0, 1, 0.5, 1)];
      b.tri(v[0], v[1], v[2]);
    }
    b.use('timber', TIMBER.warm);
    pad(b, 0, -0.02, 0.03, 0.04, 0, 0.003, 0.002);
  });
  // The star everyone is looking for.
  paper(0.03, 1.47, 0.48, 0.62, -0.03, '#f0e3bf');
  b.use('paint', PAINT.gold, 1.5);
  b.at({ x: 0.03, y: 1.55, z: 0.052, rz: -0.03 }, () => extrude(b, Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2, r = i % 2 ? 0.08 : 0.178;
    return [Math.cos(a) * r, Math.sin(a) * r] as const;
  }), 0.012, 0.004, false));
  lines(0.03, 1.29, 2, 0.36, -0.03);
  paper(0.55, 1.63, 0.4, 0.3, 0.08, '#dcd3c0');
  lines(0.55, 1.67, 3, 0.3, 0.08);
  paper(0.56, 1.22, 0.42, 0.36, -0.06);
  lines(0.56, 1.3, 4, 0.32, -0.06);
  for (const side of [-1, 1]) {
    b.at({ y: 2.7, z: side * 0.19, rx: side * 0.62 }, () => {
      b.use('planks', WOOD.old);
      box(b, 0, 0, 0, w + 0.5, 0.045, 0.56, 0.012, 2);
      b.at({ y: 0.02 }, () => snowPad(b, w + 0.48, 0.55, 0.15, { step: 0.2, seed: side + 4, over: 0.06, rough: 0.6 }));
    });
  }
  for (const side of [-1, 1]) site.icicles([side * (w / 2 + 0.2), 2.52, 0.43], [side * 0.35, 2.52, 0.43], 5, 0.26);
  // The lantern hangs under the roof above the papers. It never goes out: the way to every quest begins here.
  b.use('metal', IRON);
  tube(b, [[0, 2.72, 0.24], [0, 2.48, 0.24]], 0.012, 5);
  b.at({ y: 2.08, z: 0.24, s: 0.82 }, () => lanternBody(site));
  site.spill(0, 1.95, 1.2, [0, 0.24], { intensity: 9, range: 8, alwaysOn: true });
}

/** Small timber hut with a striped awning, where chestnuts roast over a glowing pan. */
export function chestnutHut(site: Site): void {
  const { b, dice } = site;
  const w = 2.6, d = 1.7, h = 2.25;
  // Plank walls with corner posts; the front is open above the counter.
  const boards = (x0: number, x1: number, y0: number, y1: number, place: { x?: number; z?: number; ry?: number }) => b.at(place, () => {
    const n = Math.max(1, Math.round((y1 - y0) / 0.19));
    for (let i = 0; i < n; i++) {
      b.use('planks', PAINT.pine, dice.range(0.85, 1.2));
      box(b, (x0 + x1) / 2, y0 + ((y1 - y0) * (i + 0.5)) / n, 0, x1 - x0, (y1 - y0) / n - 0.012, 0.05, 0.012, 2);
    }
  });
  // A dark lining, so that no light falls through the joints.
  b.use('planks', PAINT.pine, 0.35);
  box(b, 0, 0.5, d / 2 - 0.04, w, 0.92, 0.04, 0.005);
  for (const side of [-1, 1]) box(b, side * (w / 2 - 0.04), h / 2, 0, 0.04, h - 0.06, d, 0.005);
  boards(-w / 2, w / 2, 0.05, 0.98, { z: d / 2 });
  boards(-w / 2, w / 2, 0.05, h, { z: -d / 2 });
  for (const side of [-1, 1]) boards(-d / 2, d / 2, 0.05, h, { x: (side * w) / 2, ry: Math.PI / 2 });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.use('timber', TIMBER.dark);
      box(b, sx * (w / 2 + 0.01), h / 2, sz * (d / 2 + 0.01), 0.13, h + 0.1, 0.13, 0.022);
    }
  }
  b.use('planks', WOOD.pale);
  box(b, 0, 1.02, d / 2 + 0.12, w + 0.12, 0.07, 0.5, 0.02, 3);
  // Warm inside: a lit back wall with shelves, jars and paper cones.
  b.use('window/4');
  b.quad(b.v(-w / 2 + 0.1, 1.05, -d / 2 + 0.05, 0, 0, 1, 0, 0), b.v(w / 2 - 0.1, 1.05, -d / 2 + 0.05, 0, 0, 1, 1, 0), b.v(w / 2 - 0.1, h - 0.1, -d / 2 + 0.05, 0, 0, 1, 1, 1), b.v(-w / 2 + 0.1, h - 0.1, -d / 2 + 0.05, 0, 0, 1, 0, 1));
  b.use('planks', WOOD.plank, 0.9);
  box(b, 0, 1.55, -d / 2 + 0.2, w - 0.3, 0.04, 0.24, 0.01);
  for (let i = 0; i < 7; i++) {
    b.use('paint', dice.pick([PAINT.red, PAINT.mustard, PAINT.cream, PAINT.teal]));
    b.at({ x: -0.95 + i * 0.32, z: -d / 2 + 0.22 }, () => lathe(b, [[0.06, 1.57], [0.075, 1.6], [0.075, 1.72], [0.05, 1.76], [0.055, 1.8], [0, 1.82]], { segments: 12 }));
  }
  // Roasting pan over glowing coals on the counter.
  b.at({ x: 0.62, y: 1.05, z: d / 2 + 0.12 }, () => {
    b.use('metal', IRON);
    lathe(b, [[0.13, 0], [0.16, 0.04], [0.2, 0.15], [0.2, 0.17], [0.17, 0.16]], { segments: 16, crease: 0.8 });
    b.use('glow/#ff8a3c');
    lathe(b, [[0.165, 0.06], [0.175, 0.1]], { segments: 16 });
    b.use('metal', '#4a4d58');
    lathe(b, [[0.05, 0.18], [0.23, 0.18], [0.27, 0.24], [0.255, 0.24], [0.21, 0.2], [0, 0.2]], { segments: 18, crease: 0.8 });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, r = 0.17 * Math.sqrt((i + 0.4) / 16);
      b.use('paint', '#5a2c1c', dice.range(0.8, 1.4));
      b.at({ x: Math.cos(a) * r, y: 0.23, z: Math.sin(a) * r, ry: a }, () => ball(b, 0, 0, 0, 0.034, 9, 6, 0.8));
    }
  });
  for (let i = 0; i < 4; i++) {
    b.use('cloth', i % 2 ? PAINT.red : PAINT.cream);
    b.at({ x: -0.85 + i * 0.19, y: 1.055, z: d / 2 + 0.16, rx: 0.1 }, () => lathe(b, [[0.02, 0], [0.066, 0.17], [0.06, 0.17], [0, 0.1]], { segments: 12 }));
    b.use('paint', '#5a2c1c');
    for (let k = 0; k < 3; k++) ball(b, -0.85 + i * 0.19 + Math.cos(k * 2.1) * 0.025, 1.235, d / 2 + 0.175 + Math.sin(k * 2.1) * 0.025, 0.027, 8, 5);
  }
  awning(site, w + 0.1, h - 0.05, d / 2 + 0.05, [PAINT.red, PAINT.cream]);
  for (const side of [-1, 1]) {
    b.at({ y: h + 0.4, z: side * 0.48, rx: side * 0.62 }, () => {
      b.use('planks', WOOD.old);
      box(b, 0, 0, 0, w + 0.5, 0.06, 1.24, 0.014, 3);
      b.at({ y: 0.03 }, () => snowPad(b, w + 0.5, 1.24, 0.22, { step: 0.2, seed: side * 2, over: 0.09, rough: 0.6 }));
    });
  }
  for (const side of [-1, 1]) {
    b.use('planks', PAINT.pine);
    b.at({ x: side * (w / 2 - 0.02), ry: (side * Math.PI) / 2 }, () => {
      const v = [b.v(-d / 2, h, 0, 0, 0, 1, -d / 2, 0), b.v(d / 2, h, 0, 0, 0, 1, d / 2, 0), b.v(0, h + 0.66, 0, 0, 0, 1, 0, 0.7)];
      b.tri(v[0], v[1], v[2]);
    });
  }
  // Stove pipe through the roof.
  b.use('metal', '#4a4d58');
  tube(b, [[-0.75, h + 0.3, -0.35], [-0.75, h + 1.2, -0.35]], 0.075, 10);
  b.at({ x: -0.75, y: h + 1.2, z: -0.35 }, () => {
    lathe(b, [[0.03, 0.06], [0.17, 0.08], [0, 0.2]], { segments: 12 });
    snowDome(b, 0.13, 0.08, 3, 10, 0.02);
  });
  site.data.smoke.push({ position: b.toWorld(-0.75, h + 1.25, -0.35), district: site.district });
  garland(site, hang([-w / 2 - 0.1, h + 0.06, d / 2 + 0.16], [w / 2 + 0.1, h + 0.06, d / 2 + 0.16], 0.06, 8), { radius: 0.09, every: 0.2, bulbs: 'amber' });
  b.at({ x: w / 2 + 0.04, ry: Math.PI / 2 }, () => wreath(site, 0, 1.5, 0.03, 0.28));
  b.at({ x: -w / 2 + 0.32, y: 1.4, z: d / 2 + 0.24, s: 0.85 }, () => lanternBody(site));
  b.use('metal', IRON);
  box(b, -w / 2 + 0.32, 1.98, d / 2 + 0.24, 0.012, 0.36, 0.012, 0.003);
  site.spill(0, 1.75, d / 2 + 0.7, [-w / 2 + 0.32, d / 2 + 0.24], { intensity: 22, range: 9 });
  snowMound(b, 1.9, 1.35, 0.16, 5, 6, 20);
}

/** Two stone piers with an iron arch, lanterns and iron leaves, `w` metres wide. The leaves are shut unless they turn by `open`. */
export function gardenGate(site: Site, w: number, open = 0): void {
  const { b, dice } = site;
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      b.use('stone', i % 3 === 1 ? STONE.warm : STONE.grey, dice.range(0.85, 1.12));
      box(b, side * (w / 2 + 0.33), 0.2 + i * 0.4, 0, 0.64 + dice.spread(0.02), 0.386, 0.64 + dice.spread(0.02), 0.04);
    }
    b.use('stone', STONE.light);
    box(b, side * (w / 2 + 0.33), 2.46, 0, 0.84, 0.14, 0.84, 0.035);
    b.at({ x: side * (w / 2 + 0.33), y: 2.52 }, () => snowPad(b, 0.82, 0.82, 0.26, { step: 0.16, seed: side + w, over: 0.06 }));
    b.at({ x: side * (w / 2 + 0.33), y: 1.75, z: 0.42, s: 0.9 }, () => lanternBody(site));
    b.use('metal', IRON);
    tube(b, [[side * (w / 2 + 0.33), 2.18, 0.3], [side * (w / 2 + 0.33), 2.34, 0.42], [side * (w / 2 + 0.33), 2.18, 0.42]], 0.014, 5);
    // Iron leaf: bars that rise towards the middle. It turns around the pier.
    const bars = 8, leaf = w / 2 - 0.04;
    const height = (t: number) => 1.45 + 0.45 * Math.sin((t * Math.PI) / 2);
    b.at({ x: side * (w / 2), ry: side * open }, () => b.at({ x: -side * (w / 2) }, () => {
      for (let i = 0; i <= bars; i++) {
        const t = i / bars, x = side * (w / 2 - 0.02 - t * leaf);
        b.use('metal', IRON);
        tube(b, [[x, 0.1, 0], [x, height(t), 0]], 0.016, 6);
        if (i && i < bars) b.at({ x, y: height(t) }, () => lathe(b, [[0.018, 0], [0.036, 0.05], [0, 0.15]], { segments: 6 }));
      }
      for (const y of [0.22, 1.05]) tube(b, [[side * (w / 2), y, 0], [side * 0.03, y, 0]], 0.02, 6);
      tube(b, Array.from({ length: 9 }, (_, i): Vec3 => [side * (w / 2 - 0.02 - (i / 8) * leaf), height(i / 8) - 0.12, 0]), 0.018, 6);
      wreath(site, side * w * 0.25, 1.28, 0.06, 0.24);
    }));
  }
  const line = (r: number): Vec3[] => arc(0, 2.62, w / 2 + r, 0, Math.PI, 16, 1.0 + r).map(([x, y]): Vec3 => [x, y, 0]);
  b.use('metal', IRON);
  tube(b, line(0.2), 0.035, 7);
  tube(b, line(0.42), 0.026, 6);
  garland(site, line(0.31).map(([x, y]): Vec3 => [x, y, 0.06]), { radius: 0.13, every: 0.22, bulbs: 'gold' });
  bow(b, 0, 3.98, 0.24, 0.4);
  b.at({ y: 2.62, s: 1.25 }, () => lanternBody(site));
  b.use('metal', IRON);
  box(b, 0, 3.55, 0, 0.018, 0.56, 0.018, 0.004);
  site.spill(0, 2.95, 0.6, [0, 0], { intensity: 20, range: 9 });
}
