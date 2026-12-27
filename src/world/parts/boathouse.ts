import { kettle } from '../interiors/hearth';
import { template } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { bar, box, hang, lathe, tube } from '../kit/shapes';
import { snowDome, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { DECK, HUT, pier } from '../lakePlan';
import { BRASS, LIGHT, PAINT, ROOF, SPARK, TIMBER, WOOD } from '../palette';
import type { Site } from '../site';
import { mug } from './cabin';
import { wreath } from './greenery';
import { sparkString } from './houseLights';
import { jars } from './market';
import { lanternBody } from './openings';
import { barrel, crate, woodpile } from './props';
import { chimney, roof, RoofShape } from './roof';

export function boathouse(site: Site) {
  const { b, data, dice } = site;
  const block = (x: number, z: number, w: number, h: number, d: number) => {
    const [u, v] = pier(x, z);
    data.colliders.push({ shape: 'box', position: [u, h / 2, v], halfSize: [w / 2, h / 2, d / 2], rotationY: HUT.ry });
  };
  block(0, -3.2, 8.2, 4.1, 6.7);
  block(-1, 0.32, 4.55, 1.22, 0.62);
  block(0, 1.2, 10, DECK, 4);
  block(0, 7.1, 3.3, DECK, 7.8);
  const wash = new Wash(b, 4.8);
  b.part('hut', () => b.at({ ...HUT, y: DECK }, () => {
    const top = 3.88;
    const shape = new RoofShape({ kind: 'gable', half: 4, front: 0, back: -6.5, pitch: 0.81, over: 0.56,
      frontOver: 0.74, color: ROOF.brown, trim: WOOD.plank, detail: 1, seed: 786, snow: 0.4,
      obstacles: [{ x: 2.45, z: -3.4, r: 0.52, h: 0.36, warm: true }], icicleSides: [1, -1] });
    b.at({ y: top }, () => {
      roof(site, shape);
      const n = data.smoke.length;
      chimney(site, 2.45, 1.1, -3.4, 2.52, 0.85, 0.74);
      if (data.smoke.length === n) data.smoke.push({ position: b.toWorld(2.45, 4.1, -3.4), district: 'lake' });
      for (const side of [-1, 1]) {
        const trim = Array.from({ length: 13 }, (_, i) => shape.on(side, i / 12 * shape.slope, 0.81, -0.17));
        const eave = [shape.on(side, shape.slope, 0.72, -0.22), shape.on(side, shape.slope, -7, -0.22)];
        for (const line of [trim, eave]) sparkString(site, line, LIGHT.white, { size: 0.07, every: 0.28, awake: 0.95, wash, glow: 3 });
      }
    });
    // The upper boards follow the sagging gable. Leave the hatch open all the way back to the shelves.
    for (const face of [0, -6.5]) for (let i = 0; i < 32; i++) {
      const x = (i - 15.5) * 0.25, hatch = face === 0 && x > -3 && x < 1;
      const base = hatch ? 2.35 : -0.18;
      const h = top + shape.at(4 - Math.abs(x)) - base;
      b.use('planks', WOOD.plank, dice.range(0.84, 1.17));
      box(b, x, base + h / 2, face, 0.249, h, 0.18, 0.012, 4);
      if (hatch) box(b, x, 0.45, face, 0.247, 0.97, 0.2, 0.01);
    }
    for (const side of [-1, 1]) {
      b.at({ x: side * 4, ry: side * Math.PI / 2 }, () => {
        for (let i = 0; i < 26; i++) {
          b.use('planks', WOOD.plank, dice.range(0.86, 1.22));
          box(b, side * (i + 0.5) * 0.25, 1.81, 0, 0.248, 4, 0.18, 0.015, 3);
        }
        for (const d of [1.65, 4.85]) b.at({ x: side * d }, () => {
          b.use('glow/#ffb65c');
          box(b, 0, 1.84, 0.12, 1.22, 1.58, 0.05);
          b.use('timber', TIMBER.dark);
          for (const k of [-1, 0, 1]) {
            box(b, 0.64 * k, 1.84, 0.18, k ? 0.11 : 0.055, 1.76, 0.12);
            box(b, 0, 1.84 + 0.81 * k, 0.19, 1.3, k ? 0.11 : 0.055, 0.12);
          }
          b.at({ y: 1.09, z: 0.2 }, () => snowPad(b, 1.55, 0.3, 0.16, { seed: d }));
          wash.add(b.toWorld(0, 1, 0.3), b.toWorld(0, 2.6, 0.3), [SPARK.warm], 3);
        });
      });
      b.use('timber', TIMBER.dark);
      for (const z of [0, -6.5]) box(b, side * 4, 1.8, z, 0.32, 4, 0.34, 0.028);
      box(b, side * 4, 0.16, -3.25, 0.35, 0.22, 6.65, 0.018);
    }
    b.use('timber', TIMBER.dark);
    box(b, 0, 3.5, 0.14, 8.2, 0.24, 0.22, 0.02);
    // Warm oculus in a wreath.
    b.at({ y: 4.76, z: 0.16 }, () => {
      site.dial(0.035, 0.59);
      b.use('timber', TIMBER.dark);
      for (const rz of [0, Math.PI / 2]) b.at({ rz }, () => box(b, 0, 0, 0.11, 0.1, 1.32, 0.09));
      b.at({ rx: Math.PI / 2 }, () => lathe(b, [[0.56, 0], [0.56, 0.14], [0.7, 0.14], [0.7, 0]], { segments: 36 }));
      wreath(site, 0, 0, 0.2, 0.79);
      wash.add(b.toWorld(0, 0, 0.15), b.toWorld(0, 0, 0.5), [SPARK.warm], 4);
    });
    b.at({ x: 2.54, z: 0.15 }, () => {
      b.use('timber', TIMBER.dark);
      box(b, 0, 1.29, 0, 1.85, 2.65, 0.16, 0.035);
      for (let i = -3; i <= 3; i++) {
        b.use('paint', PAINT.pine, dice.range(0.85, 1.22));
        box(b, i * 0.22, 1.21, 0.1, 0.217, 2.4, 0.08);
      }
      b.use('metal', BRASS);
      box(b, 0.54, 1, 0.23, 0.09, 0.31, 0.13, 0.035);
      wreath(site, 0, 1.68, 0.16, 0.38);
    });
    b.at({ x: 1.42, y: 1.84, z: 0.53 }, () => {
      b.use('metal', '#382e2b');
      box(b, 0, 0.91, -0.2, 0.065, 0.065, 0.57);
      lanternBody(site, 1.83);
      site.lamp(0, 0.32, 0.35, 10, 7, { alwaysOn: true });
    });
    b.at({ x: -1 }, () => hatch(site, wash));
    wash.add(b.toWorld(-3.2, 2.35, 1.6), b.toWorld(3, 2.35, 1.6), [SPARK.white], 12);
    b.at({ x: 4.45, z: 0.41 }, () => { barrel(site); b.at({ z: 0.94 }, () => crate(site, 0.76, 'snow')); });
    block(4.45, 0.88, 0.82, 1, 1.82);
    b.at({ x: -4.46, z: 0.38 }, () => woodpile(site, 1.02, 4));
    block(-4.46, 0.38, 1.04, 0.84, 0.6);
  }));
  b.part('pier', () => b.at(HUT, () => {
    for (const [width, start, n] of [[10, -0.8, 16], [3.3, 3.2, 31]]) {
      const step = (width > 5 ? 4 : 7.8) / n;
      for (let i = 0; i < n; i++) {
        const z = start + (i + 0.5) * step;
        b.use('planks', WOOD.plank, dice.range(0.82, 1.26));
        box(b, 0, 0.076, z, width + dice.spread(0.06), 0.165, step - 0.006, 0.012, 6);
        for (const side of [-1, 1]) {
          b.use('metal', '#43393a');
          box(b, side * (width / 2 - 0.24), DECK, z, 0.037, 0.009, 0.037, 0.004);
          if (dice.chance(0.62)) b.at({ x: side * (width / 2 - 0.1), y: DECK, z }, () => snowPad(b, dice.range(0.21, 0.73), step, 0.05, { step: 0.1, seed: z }));
        }
      }
    }
    for (const side of [-1, 1]) {
      const posts = [[4.92, -0.6], [4.92, 1.3], [4.92, 3.12], [3.3, 3.12], [1.61, 3.12], [1.61, 5.68], [1.61, 8.26], [1.61, 10.91]];
      posts.forEach(([u, z], i) => {
        const x = side * u, h = i < 5 ? 1.24 : 0.78;
        b.at({ x, z }, () => {
          b.use('timber', TIMBER.dark);
          lathe(b, [[0.151, -0.3], [0.146, h], [0.13, h + 0.025], [0, h + 0.025]], { segments: 12, grainUp: true });
          b.at({ y: h + 0.012 }, () => snowDome(b, 0.18, 0.14, x + z));
          b.use('cloth', '#b49060');
          for (let k = 0; k < 3; k++) lathe(b, [[0.15, h - 0.18 + k * 0.04], [0.17, h - 0.16 + k * 0.04], [0.15, h - 0.14 + k * 0.04]], { segments: 12 });
        });
        block(x, z, 0.3, h, 0.3);
        if (i > 0 && i < 5) {
          const [px, pz] = posts[i - 1];
          b.use('cloth', '#b49060');
          for (const y of [0.7, 1.08]) tube(b, hang([side * px, y, pz], [x, y, z], 0.17, 12), 0.034);
          block((side * px + x) / 2, (pz + z) / 2, Math.abs(px - u) + 0.1, 1, Math.abs(pz - z) + 0.1);
        }
      });
    }
  }));
  wash.apply();
}

function hatch(site: Site, wash: Wash) {
  const { b, data } = site;
  b.use('planks', WOOD.pale);
  box(b, 0, 0.96, 0.14, 4.53, 0.15, 0.94, 0.035, 6);
  // One address for the whole pane, so the restoration cannot split its light into metre-wide stripes.
  const pane = site.assembly.model('cocoa-glass', () => template(glass => {
    glass.use('glow/#ffc27b');
    box(glass, 0, 0, 0, 4.6, 2.15, 0.14);
  }));
  site.assembly.set('cocoa-glass', () => new InstanceSet('cocoa-glass', 'lake', [{ until: Infinity, model: pane }]))
    .addMatrix(b.toMatrix({ y: 1.77, z: -1.35 }));
  site.lamp(0, 1.77, -1.35, 0.001, 1, { alwaysOn: true });
  for (const y of [1.34, 1.91]) {
    b.use('timber', TIMBER.dark);
    box(b, 0, y, -1.03, 4.2, 0.09, 0.56);
    jars(site, [-1.6, -1.24, -0.87, 0.57, 0.9, 1.31, 1.63], y + 0.05, -0.97, 2);
    for (let i = 0; i < 4; i++) b.at({ x: -0.54 + i * 0.26, y: y + 0.05, z: -0.88 }, () => mug(site, i % 2 ? PAINT.red : PAINT.cream, 1.4));
  }
  for (const side of [-1, 1]) {
    b.use('timber', TIMBER.dark);
    box(b, side * 2.08, 1.74, 0.24, 0.18, 1.58, 0.2);
    bar(b, side * 2.08, 1.89, side * 2.08, 2.35, 0.1, 0.31, 0.39);
    tube(b, [[side * 2.08, 1.99, 0.25], [side * 2.08, 2.46, 0.88]], 0.065, 8);
    b.at({ x: side * 1.38, y: 1.04, z: 0.23, s: 1.46, ry: side * 0.32 }, () => {
      kettle(b);
      data.vents.push({ position: b.toWorld(0.23, 0.33, 0), rise: 1, width: 0.28, strength: 1.1 });
    });
  }
  for (let i = 0; i < 5; i++) b.at({ x: 0.34 * (i - 2), y: 1.04, z: 0.38, ry: i * 0.78 }, () => mug(site, [PAINT.red, PAINT.green, PAINT.cream][i % 3], 1.84));
  b.at({ y: 2.56, z: 0.56, rx: 0.23 }, () => {
    b.use('timber', WOOD.plank);
    box(b, 0, 0, 0, 4.84, 0.12, 1.18, 0.024);
    b.at({ y: 0.055 }, () => snowPad(b, 5, 1.32, 0.2, { step: 0.13, seed: 917 }));
  });
  site.lamp(0, 1.94, -0.14, 3, 5.5, { alwaysOn: true });
  site.lamp(0, 2.3, 1.8, 7, 8.5, { alwaysOn: true });
  sparkString(site, [[-2.31, 2.36, 1.11], [2.31, 2.36, 1.11]], LIGHT.white, { size: 0.045, every: 0.23, awake: 1 });
  wash.add(b.toWorld(-1.7, 1.64, -0.16), b.toWorld(1.7, 1.64, -0.16), [SPARK.warm], 16);
}
