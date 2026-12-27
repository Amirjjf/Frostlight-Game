import type { Vec3 } from '../../contracts';
import { kettle } from '../interiors/hearth';
import { CLOSE, FAR, NEAR } from '../kit/builder';
import { ball, bar, beam, box, extrude, hang, lathe, tube, type Point2 } from '../kit/shapes';
import { snowMound, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import type { Goods, Stall } from '../marketPlan';
import { FIR, IRON, LIGHT, MOODS, PAINT, sparkOf, TIMBER, WOOD, type BulbColor } from '../palette';
import type { Site } from '../site';
import { stocking } from './festive';
import { bow, garland, wreath } from './greenery';
import { curtain, lightString, sparkString } from './houseLights';
import { display, jars, star, wares, type Counter } from './market';
import { heart, lanternBody } from './openings';
import { awning, gift } from './shop';
import { pictogram } from './signs';

/**
 * The huts of Merry Market: raw dark boards under a roof that carries half a metre of snow, a wreath in the gable, coloured
 * lights along its edge, a striped cloth and a garland on the counter. Origin on the ground in the middle, front facing +Z.
 */

const RED = [PAINT.red, PAINT.white] as const, GREEN = ['#1f7048', PAINT.white] as const;

/** Cloth, lights, the tone of the boards, and the colours that the goods show from far away. */
const LOOK: Record<Goods, { cloth: readonly [string, string]; mood: number; wood: string; tones: readonly string[] }> = {
  toys: { cloth: RED, mood: 0, wood: '#856244', tones: [PAINT.red, PAINT.gold, PAINT.blue, PAINT.green] },
  gingerbread: { cloth: GREEN, mood: 4, wood: '#74563f', tones: ['#a5602c', '#c98238', PAINT.white] },
  candles: { cloth: RED, mood: 2, wood: '#8f6d4b', tones: [PAINT.cream, '#c8303a', '#e3b04b'] },
  wreaths: { cloth: GREEN, mood: 0, wood: '#7b5b43', tones: [FIR.light, PAINT.red, FIR.mid] },
  cocoa: { cloth: GREEN, mood: 0, wood: '#7f5c42', tones: ['#a9a4a0', '#d9702a', PAINT.red] },
  oranges: { cloth: RED, mood: 5, wood: '#715541', tones: ['#e8842c', '#c0392b', '#e8842c', '#8a5a34'] },
  knits: { cloth: GREEN, mood: 3, wood: '#876546', tones: [PAINT.green, PAINT.cream, PAINT.wine, PAINT.mustard] },
  baubles: { cloth: RED, mood: 1, wood: '#785a43', tones: ['#e2354a', '#f0b63c', '#3c78d8', '#2f9e62'] },
  sweets: { cloth: [PAINT.red, PAINT.cream], mood: 6, wood: '#826043', tones: ['#c8172b', PAINT.white, '#e87fa8'] },
};

const TOP = 0.98;
export const cabinRidge = (w: number) => 2.34 + w * 0.4;

export function cabin(site: Site, { goods, w, d }: Pick<Stall, 'goods' | 'w' | 'd'>): void {
  const { b, dice } = site, { cloth, mood, wood, tones } = LOOK[goods];
  // Three huts serve from the first evening on. The others wait in the half dark for Bram's generator.
  const open = goods === 'toys' || goods === 'cocoa' || goods === 'baubles', awake = open ? 0.5 : 0.12;
  const colors = MOODS[mood], wash = new Wash(b), inside = new Wash(b, 2.7), wall = 2.34, ridge = cabinRidge(w), hw = w / 2, hd = d / 2;

  /** Upright boards of uneven width, with dark joints. */
  const boards = (x0: number, x1: number, y0: number, top: (x: number) => number, tone = 1) => {
    b.use('timber', wood, 0.4);
    extrude(b, [[x0, y0], [x1, y0], [x1, top(x1)], ...(x0 < 0 && x1 > 0 ? [[0, top(0)] as const] : []), [x0, top(x0)]], 0.014, 0.002);
    const n = Math.max(2, Math.round((x1 - x0) / 0.2));
    for (let i = 0; i < n; i++) {
      const a = x0 + ((x1 - x0) * i) / n + 0.005, c = x0 + ((x1 - x0) * (i + 1)) / n - 0.005;
      b.use('timber', wood, dice.range(0.82, 1.24) * tone);
      b.at({ z: 0.022 }, () => extrude(b, [[a, y0], [c, y0], [c, top(c) - 0.01], [a, top(a) - 0.01]], 0.04, 0.007));
    }
  };
  const level = (y: number) => () => y;

  b.use('planks', WOOD.old, 0.9);
  box(b, 0, 0.03, 0, w, 0.1, d, 0.01, 2);
  b.at({ z: -hd, ry: Math.PI }, () => boards(-hw, hw, 0.06, level(wall), 0.95));
  // Seen from the counter the back wall is warm and pale.
  b.use('planks', WOOD.pale, 0.9);
  for (let i = 0; i < 7; i++) box(b, 0, 1.0 + i * 0.2, -hd + 0.03, w - 0.1, 0.19, 0.02, 0.006, 2);
  for (const side of [-1, 1]) b.at({ x: side * hw, ry: (side * Math.PI) / 2 }, () => boards(-hd, hd, 0.06, level(wall)));
  b.at({ z: hd - 0.04 }, () => boards(-hw, hw, 0.06, level(TOP - 0.05), 1.08));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    b.use('timber', TIMBER.dark, dice.range(0.95, 1.2));
    box(b, sx * hw, wall / 2 + 0.03, sz * hd, 0.15, wall + 0.06, 0.15, 0.03);
  }
  // Braces between the posts and the beam above the counter.
  b.use('timber', TIMBER.brown);
  beam(b, [-hw, wall - 0.02, hd], [hw, wall - 0.02, hd], 0.13, 0.15, { bevel: 0.022 });
  for (const s of [-1, 1]) beam(b, [s * (hw - 0.04), wall - 0.52, hd], [s * (hw - 0.44), wall - 0.08, hd], 0.07, 0.09, { bevel: 0.014 });
  b.use('planks', WOOD.pale, 1.1);
  const counter: Counter = { W: w, D: d, WALL: wall, COUNTER: hd - 0.24, TOP };
  box(b, 0, TOP - 0.035, counter.COUNTER, w + 0.1, 0.07, 0.72, 0.02, 3);
  for (const y of [1.18, 1.62]) {
    b.use('planks', WOOD.plank);
    box(b, 0, y, -hd + 0.19, w - 0.24, 0.04, 0.28, 0.008);
  }

  // ---- gables, and a roof that has not been cleared all winter
  const rise = ridge - wall;
  for (const side of [-1, 1]) b.at({ z: side * hd, ry: side < 0 ? Math.PI : 0 }, () => boards(-hw, hw, wall, (x) => wall + rise * (1 - Math.abs(x) / hw), 1.05));
  const over = 0.36, run = hw + over, drop = (rise * run) / hw, tilt = Math.atan2(drop, run), slope = Math.hypot(run, drop), deep = d + 0.86, lift = ridge + 0.05;
  b.at({ z: 0.08, ry: Math.PI / 2 }, () => {
    for (const side of [-1, 1]) {
      b.at({ y: lift - drop / 2, z: (side * run) / 2, rx: side * tilt }, () => {
        b.use('planks', WOOD.old, 0.8);
        box(b, 0, 0, 0, deep, 0.07, slope + 0.02, 0.014, 3);
        // Bulging over the eaves, uneven along the ridge.
        b.at({ y: 0.03 }, () => snowPad(b, deep + 0.06, slope + 0.1, 0.36, { step: 0.19, seed: side * 3 + mood + w * 7, over: 0.13, rough: 0.9, drift: (x) => 0.07 * Math.sin(x * 2.1 + mood) }));
      });
    }
  });
  const front = 0.08 + deep / 2, back = 0.08 - deep / 2;
  for (const side of [-1, 1]) {
    const edge = (t: number, y: number, z: number): Vec3 => [side * run * t, lift - drop * t + y, z];
    b.use('timber', TIMBER.brown);
    for (const z of [front, back]) beam(b, edge(1, -0.05, z), edge(0, -0.05, z), 0.06, 0.17, { bevel: 0.014, up: [0, 0, 1] });
    site.icicles(edge(1.01, -0.03, back + 0.2), edge(1.01, -0.03, front - 0.1), 3, 0.34);
    // Fir along the barge boards, and large coloured bulbs in it.
    const rake = [0.03, 0.27, 0.52, 0.76, 1].map((t) => edge(t, -0.12, front + 0.06));
    garland(site, rake, { radius: 0.085, bulbs: null });
    lightString(site, rake.map(([x, y, z]): Vec3 => [x, y - 0.03, z + 0.07]), colors, { every: 0.2, size: 0.046, wash, glow: 2 });
    const eaves: Vec3[] = [edge(1.02, -0.1, front - 0.05), edge(1.02, -0.1, back)];
    sparkString(site, eaves, colors.map(sparkOf), { every: 0.1, size: 0.03, awake, wash, glow: 2.4 });
    curtain(site, eaves, 0.42, LIGHT.white, { every: 0.08, size: 0.019, awake: awake * 0.8 });
    sparkString(site, [0.03, 0.5, 1].map((t) => edge(t, -0.12, back - 0.05)), LIGHT.white, { every: 0.12, size: 0.026, awake, wash, glow: 1.6 });
  }
  const crown = wall + rise * 0.4, size = Math.min(0.34, rise * 0.27);
  wreath(site, 0, crown, hd + 0.09, size);
  bow(b, 0, crown + size * 0.92, hd + 0.2, size * 0.62);

  // ---- cloth and counter
  awning(site, w - 0.12, wall + 0.02, hd + 0.08, cloth, 0.86, 0.36, '#efe3cb');
  const swags = Math.round(w / 1.05), path: Vec3[] = [];
  for (let i = 0; i < swags; i++) path.push(...hang([-hw + (w * i) / swags, TOP - 0.13, hd + 0.07], [-hw + (w * (i + 1)) / swags, TOP - 0.13, hd + 0.07], 0.2, 6).slice(i ? 1 : 0));
  garland(site, path, { radius: 0.075, bulbs: null });
  lightString(site, path.map(([x, y, z]): Vec3 => [x, y - 0.02, z + 0.07]), colors, { every: 0.21, size: 0.036, wash, glow: 1.4 });
  for (let i = 0; i <= swags; i++) bow(b, -hw + (w * i) / swags, TOP - 0.13, hd + 0.15, 0.17);
  // Lanterns below the hem of the cloth. Those of an open hut never go out.
  for (const side of [-1, 1]) {
    const x = side * (hw - 0.13), z = hd + 0.72;
    b.use('metal', IRON);
    tube(b, [[x, wall - 0.3, z], [x, 1.84, z]], 0.008, 4);
    b.at({ x, y: 1.44, z, s: 0.8 }, () => lanternBody(site));
    if (open) site.lamp(x, 1.6, z, 0.001, 1, { alwaysOn: true });
  }
  site.spill(0, 1.5, hd + 1.75, [hw - 0.13, hd + 0.72], { intensity: 11, range: 7.5, alwaysOn: open });

  b.only(CLOSE, () => lay(site, goods, counter));
  b.only(FAR, () => {
    const n = Math.round(w / 0.32);
    for (let i = 0; i < n; i++) {
      const x = -hw + 0.24 + ((w - 0.48) * i) / (n - 1);
      b.use('paint', tones[i % tones.length]);
      bar(b, x, TOP, x, TOP + 0.13 + (i % 3) * 0.06, 0.24, counter.COUNTER - 0.14, counter.COUNTER + 0.16);
      bar(b, x, 1.2 + (i % 2) * 0.44, x, 1.38 + (i % 2) * 0.44, 0.22, -hd + 0.07, -hd + 0.28);
    }
  });
  // Lamplight inside, on the goods, the shelves and the back wall, and from the lanterns on the front.
  inside.add(b.toWorld(-hw * 0.7, 1.95, 0.3), b.toWorld(hw * 0.7, 1.95, 0.3), ['#ffc478'], 9);
  wash.add(b.toWorld(-hw * 0.8, 1.55, hd + 0.8), b.toWorld(hw * 0.8, 1.55, hd + 0.8), ['#ffdcae'], 2.0);
  inside.apply();
  wash.apply();
  snowMound(b, hw + 0.62, hd + 0.42, 0.17, mood + w * 3, 6, 24);
}

/** The goods of one hut. */
function lay(site: Site, goods: Goods, counter: Counter): void {
  const { b, dice, data } = site, { W: w, D: d, COUNTER: z, WALL } = counter;
  const { row, shelf, hanging, showcase } = display(site, counter);
  const vent = (x: number, y: number, vz: number, rise: number, width: number, strength = 1) => data.vents.push({ position: b.toWorld(x, y, vz), rise, width, strength });
  switch (goods) {
    case 'toys': {
      wares(site, 'toys', counter);
      // A pull-along train with coloured waggons on the free end of the counter.
      b.at({ x: -w / 2 + 0.36, y: TOP, z: z + 0.16 }, () => {
        for (const [i, color] of [PAINT.red, PAINT.green, PAINT.blue].entries()) b.at({ x: i * 0.3 }, () => {
          b.use('paint', color, 1.1);
          box(b, 0, 0.105, 0, 0.25, 0.1, 0.15, 0.014);
          if (!i) { box(b, 0.05, 0.2, 0, 0.12, 0.12, 0.13, 0.012); b.use('paint', PAINT.gold); b.at({ x: -0.07, y: 0.15 }, () => lathe(b, [[0.026, 0], [0.022, 0.05], [0.036, 0.09], [0, 0.09]], { segments: 10 })); }
          else for (let k = 0; k < 3; k++) { b.use('paint', [PAINT.gold, PAINT.cream, PAINT.red][(k + i) % 3]); box(b, -0.075 + k * 0.075, 0.18, 0, 0.065, 0.065, 0.065, 0.008); }
          b.use('paint', PAINT.gold);
          for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.at({ x: sx * 0.075, y: 0.045, z: sz * 0.085, rx: Math.PI / 2 }, () => lathe(b, [[0, -0.012], [0.045, -0.012], [0.045, 0.012], [0, 0.012]], { segments: 12 }));
        });
      });
      break;
    }
    case 'gingerbread': {
      const man = (s: number) => b.at({ s }, () => pictogram(site, 'gingerbread', '#a5602c'));
      hanging(8, (i) => (i % 2 ? b.at({ y: -0.15 }, () => man(0.2)) : heart(b, 0, -0.11, 0, 0.24, i % 4 ? '#a5602c' : '#b3262e')), -0.05);
      const biscuit = (x: number, y: number, bz: number, r: number, tone: string) => {
        b.use('cloth', tone);
        b.at({ x, y, z: bz }, () => lathe(b, [[0, 0], [r, 0.002], [r * 1.02, 0.014], [r * 0.9, 0.026], [0, 0.03]], { segments: 12, crease: 1.2 }));
      };
      // Stacks of round biscuits, a tray of men, and a house with sugar on its roof.
      for (const [i, x] of [-0.42, -0.3, -0.36].entries()) for (let k = 0; k < 7 - i * 2; k++) biscuit(x * w * 0.9 + (i === 2 ? 0.02 : 0) + dice.spread(0.008), TOP + k * 0.03, z + (i === 2 ? 0.15 : i * 0.03), 0.09, ['#b5712f', '#a5602c', '#c07d3a'][(k + i) % 3]);
      showcase(-0.05, 0.86, () => { for (let i = 0; i < 6; i++) b.at({ x: -0.29 + (i % 3) * 0.29, y: 0.045, z: i < 3 ? -0.11 : 0.12, rx: -Math.PI / 2, ry: 0 }, () => man(0.115)); });
      b.at({ x: w * 0.32, y: TOP, z }, () => {
        b.use('cloth', '#a5602c');
        const gable: Point2[] = [[-0.17, 0], [0.17, 0], [0.17, 0.19], [0, 0.39], [-0.17, 0.19]];
        extrude(b, gable, 0.32, 0.01);
        for (const s of [-1, 1]) b.at({ x: s * 0.095, y: 0.3, rz: -s * 0.866 }, () => { b.use('paint', '#f4f0ea'); box(b, 0, 0.012, 0, 0.3, 0.035, 0.4, 0.014); b.use('paint', s > 0 ? PAINT.red : '#2f9e62'); for (let k = 0; k < 4; k++) ball(b, -0.08 + (k % 2) * 0.13, 0.035, -0.12 + k * 0.08, 0.02, 7, 5); });
        b.use('paint', '#f4f0ea');
        for (const x of [-0.07, 0.07]) bar(b, x, 0.17, x, 0.235, 0.06, 0.155, 0.17);
        b.use('paint', PAINT.red);
        bar(b, 0, 0.0, 0, 0.12, 0.08, 0.155, 0.172);
      });
      shelf((x, y, sz, i) => {
        if (i % 3 === 1) return jars(site, [x], y, sz, i);
        for (let k = 0; k < 4 + (i % 2) * 2; k++) biscuit(x, y - 0.02 + k * 0.03, sz, 0.085, k % 2 ? '#b5712f' : '#96551f');
      }, 8);
      break;
    }
    case 'cocoa': {
      // Stockings in the corner, two kettles over a small fire, mugs in a row and oranges for the punch.
      for (const [i, x] of [-0.4, -0.31, 0.36].entries()) b.at({ x: x * w, y: WALL - 0.44, z: d / 2 - 0.06, s: 0.86, ry: dice.spread(0.2) }, () => stocking(b, i % 2 ? '#1f7048' : PAINT.red, PAINT.white, i));
      for (const [i, x] of [-0.2, 0.05].entries()) b.at({ x: x * w, y: TOP, z: z + 0.02 }, () => {
        b.use('metal', IRON);
        lathe(b, [[0.2, 0], [0.2, 0.035], [0.17, 0.05], [0.17, 0.085], [0.2, 0.1], [0, 0.1]], { segments: 18, crease: 0.7 });
        b.use('glow/#ffb65c');
        lathe(b, [[0.174, 0.055], [0.174, 0.08]], { segments: 18 });
        b.at({ y: 0.1, s: 1.18 - i * 0.12, ry: i ? 0.4 : -0.5 }, () => kettle(b));
        vent(0.28 * Math.cos(i ? 0.4 : -0.5), 0.38, -0.28 * Math.sin(i ? 0.4 : -0.5), 0.75, 0.24, 1.2);
      });
      const mugs = [PAINT.red, PAINT.cream, '#1f7048', PAINT.mustard, PAINT.blue] as const;
      for (let i = 0; i < 6; i++) b.at({ x: w * 0.17 + (i % 3) * 0.15, y: TOP, z: z + (i < 3 ? 0.18 : 0.0), ry: dice.range(-0.6, 0.6) }, () => mug(site, mugs[i % 5]));
      vent(w * 0.17 + 0.15, TOP + 0.14, z + 0.12, 0.45, 0.2, 0.7);
      b.at({ x: w * 0.41, y: TOP, z: z + 0.02 }, () => heap(site, 0.19, '#e8842c'));
      shelf((x, y, sz, i) => (i % 2 ? jars(site, [x], y, sz, i) : b.at({ x, y: y - 0.02, z: sz }, () => mug(site, mugs[(i >> 1) % 5], 1.25))), 9);
      break;
    }
    case 'oranges': {
      // Slatted boxes that lean towards the buyer: oranges, apples, nuts.
      const fill = [['#e8842c', 0.062], ['#c0392b', 0.056], ['#8a5a34', 0.034], ['#e8842c', 0.062]] as const;
      const n = w > 3.2 ? 4 : 3, wide = (w - 0.3) / n;
      row(n, w - 0.24, (x, k) => showcase(x, wide - 0.05, () => {
        const [color, r] = fill[k], across = Math.floor((wide - 0.1) / (r * 2.05)), deep = Math.floor(0.42 / (r * 2.05));
        for (let j = 0; j < deep; j++) for (let i = 0; i < across; i++) {
          b.use('paint', color, dice.range(0.85, 1.2));
          ball(b, (i - (across - 1) / 2) * r * 2.07 + dice.spread(0.006), 0.03 + r * 0.9 + dice.range(0, 0.012), (j - (deep - 1) / 2) * r * 2.07, r, r > 0.05 ? 10 : 7, r > 0.05 ? 7 : 5);
          if (k === 1 && i % 2) { b.use('timber', '#4d3626'); b.only(NEAR, () => tube(b, [[(i - (across - 1) / 2) * r * 2.07, r * 1.85, (j - (deep - 1) / 2) * r * 2.07], [(i - (across - 1) / 2) * r * 2.07 + 0.01, r * 2.6, (j - (deep - 1) / 2) * r * 2.07]], 0.004, 3)); }
        }
      }));
      // Dried slices and sticks of cinnamon on strings.
      hanging(8, (i) => {
        for (let k = 0; k < 3; k++) b.at({ y: -0.05 - k * 0.12, ry: k * 0.7, rx: Math.PI / 2 }, () => {
          if (i % 3 === 2) { b.use('timber', '#7a4526'); for (const s of [-1, 0, 1]) b.at({ z: s * 0.016, rz: Math.PI / 2 }, () => lathe(b, [[0.012, -0.07], [0.012, 0.07]], { segments: 6 })); return; }
          b.use('paint', '#c8641c');
          lathe(b, [[0, -0.006], [0.056, -0.006], [0.056, 0.006], [0, 0.006]], { segments: 12 });
          b.use('paint', '#f0a848');
          lathe(b, [[0, -0.008], [0.043, -0.008], [0.043, 0.008], [0, 0.008]], { segments: 12 });
        });
      });
      shelf((x, y, sz, i) => (i % 3 === 0 ? b.at({ x, y: y - 0.02, z: sz }, () => heap(site, 0.13, ['#e8842c', '#c0392b'][i % 2])) : jars(site, [x], y, sz, i * 2)), 7);
      vent(w * 0.3, TOP + 0.12, z, 0.5, 0.26, 0.35);
      break;
    }
    case 'wreaths': {
      for (const [i, x] of [-0.36, -0.12, 0.12, 0.36].entries()) wreath(site, x * w, 1.62 + (i % 2) * 0.06, -d / 2 + 0.16, 0.24, i % 2 === 0);
      for (const x of [-0.36, 0.36]) wreath(site, x * w, WALL - 0.62, d / 2 - 0.08, 0.17);
      row(5, w - 0.3, (x, i) => {
        if (i % 2) return gift(site, x, TOP, z, 0.24);
        // Posies of fir with berries, standing in small tubs.
        b.at({ x, y: TOP, z }, () => {
          b.use('planks', WOOD.plank);
          lathe(b, [[0.1, 0], [0.125, 0.15], [0.105, 0.15], [0, 0.13]], { segments: 10, facets: true });
          for (let k = 0; k < 5; k++) site.twig({ y: 0.2, rx: -1.15 + (k % 2) * 0.35, ry: (k / 5) * 6.28, s: 0.95 });
          b.use('paint', '#c2262f', 1.2);
          for (let k = 0; k < 6; k++) ball(b, Math.sin(k * 2.4) * 0.07, 0.24 + (k % 3) * 0.035, Math.cos(k * 2.4) * 0.07, 0.022, 7, 5);
        });
      });
      garland(site, hang([-w / 2 + 0.2, 1.24, -d / 2 + 0.36], [w / 2 - 0.2, 1.24, -d / 2 + 0.36], 0.12, 10), { radius: 0.07, bulbs: 'gold', every: 0.3 });
      break;
    }
    case 'baubles':
      wares(site, 'baubles', counter);
      b.at({ x: 0, y: TOP + 0.36, z: z - 0.2 }, () => { b.use('paint', PAINT.gold); extrude(b, star(0.16), 0.05, 0.014); });
      break;
    default:
      wares(site, goods, counter);
  }
}

/** Earthen mug with cocoa and a cap of cream. */
export function mug({ b }: Pick<Site, 'b'>, color: string, s = 1): void {
  b.at({ s }, () => {
    b.use('paint', color, 1.1);
    lathe(b, [[0, 0], [0.042, 0], [0.047, 0.012], [0.045, 0.1], [0.049, 0.106], [0.04, 0.104], [0.04, 0.09]], { segments: 14, crease: 0.9 });
    b.only(NEAR, () => tube(b, [[0.044, 0.084, 0], [0.076, 0.078, 0], [0.08, 0.048, 0], [0.044, 0.03, 0]], 0.0085, 6));
    b.use('paint', '#f3ead8');
    ball(b, 0, 0.09, 0, 0.038, 10, 5, 0.5);
  });
}

/** Bowl with a small mountain of fruit. */
function heap({ b, dice }: Pick<Site, 'b' | 'dice'>, r: number, color: string): void {
  b.use('timber', WOOD.plank);
  lathe(b, [[0, 0], [r * 0.6, 0], [r * 0.95, r * 0.42], [r * 1.02, r * 0.46], [r * 0.9, r * 0.42], [0, r * 0.3]], { segments: 16, crease: 0.8 });
  const q = r * 0.33;
  for (const [n, reach, y] of [[7, 0.66, 0.5], [4, 0.36, 0.95], [1, 0, 1.32]] as const) for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + y;
    b.use('paint', color, dice.range(0.88, 1.18));
    ball(b, Math.sin(a) * r * reach, r * y, Math.cos(a) * r * reach, q, 10, 7);
  }
}

/** The lights of a hut, for the things around it that belong to it. */
export const cabinMood = (goods: Goods): readonly BulbColor[] => MOODS[LOOK[goods].mood];
