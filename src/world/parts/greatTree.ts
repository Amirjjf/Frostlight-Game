import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../contracts';
import { type Builder, template } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { smoothstep } from '../kit/math';
import { ball, box, curve, lathe, tube } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { BRASS, FIR, PAINT, STONE } from '../palette';
import type { Site } from '../site';
import { TREE } from '../layout';
import { bough, spray, type BoughStyle } from './fir';
import { bow } from './greenery';
import { gift } from './shop';

/** The 26 m fir on Star Square: instanced boughs in layered skirts, ornaments, lights and an empty star mount. */

const BASE = 2.5;
const TOP = TREE.height - 1.4;

/** Radius of the outline at a height. Skirts overlap, so the edge steps in and out like a real fir. */
export function outlineRadius(y: number): number {
  const t = (y - BASE) / (TOP - BASE);
  if (t < 0 || t > 1) return 0;
  const skirts = 8;
  const phase = (t ** 0.84 * skirts) % 1;
  return (6.8 * (1 - t) ** 0.94 + 0.3) * (1.12 - 0.4 * phase);
}

const boughDroop = (t: number) => -0.2 * t * t + 0.05 * t;

const ornament = (level: 0 | 1 | 2) =>
  template((b) => {
    b.use('paint', '#ffffff');
    const [segments, rows] = ([[18, 11], [11, 7], [7, 4]] as const)[level];
    ball(b, 0, -1.05, 0, 1, segments, rows);
    if (level === 2) return;
    b.use('metal', BRASS);
    lathe(b, [[0.2, -0.12], [0.26, -0.06], [0.24, 0.1], [0, 0.14]], { segments: level ? 6 : 12 });
  });

export function greatTree(site: Site): void {
  const { b, assembly, detail } = site;
  const dice = site.dice;

  // Trunk and dark heart, so that no sky shows through the skirts.
  b.use('bark', '#46342a');
  lathe(b, [[0.95, 0], [0.72, 0.5], [0.6, 1.2], [0.52, 3], [0.4, 9], [0.2, 18], [0.09, TOP + 0.3]], {
    segments: 14, grainUp: true, crease: 9, shape: (a, y) => 1 + Math.sin(a * 5) * 0.12 * Math.exp(-y * 0.8) + Math.sin(a * 9 + y) * 0.03,
  });
  b.use('pine', FIR.deep, 0.42);
  const core: [number, number][] = [[0.4, BASE - 0.1]];
  for (let y = BASE; y < TOP; y += 0.55) core.push([outlineRadius(y) * (0.34 + 0.12 * smoothstep(BASE + 3, BASE + 9, y)) + 0.05, y]);
  core.push([0, TOP]);
  lathe(b, core, { segments: 16, shape: (a, y) => 1 + Math.sin(a * 7 + y * 3) * 0.12 });

  // Boughs.
  const kinds = (name: string, pairs: number, teeth: number, reach: number, lead: { width: number; teeth: number }) => {
    const styles: [number, BoughStyle][] = [
      // Next to the fence the needles have to stay needles, although the bough is scaled up.
      ...(detail < 0.7 ? [] : [[8.5, { pairs: Math.ceil(pairs * 1.6), teeth: teeth * 6, snow: 'pillows', load: 0.45, pad: 0.2, reach, lead: { width: lead.width, teeth: lead.teeth * 4 }, slim: 0.11 }] as [number, BoughStyle]]),
      [11.5, { pairs: detail < 0.7 ? Math.ceil(pairs * 0.6) : Math.ceil(pairs * 1.2), teeth: teeth * 4, snow: detail < 0.7 ? 'pads' : 'pillows', load: 0.45, pad: 0.19, reach, lead: { width: lead.width, teeth: lead.teeth * 2 }, slim: 0.13 }],
      [44, { pairs: Math.ceil(pairs * 0.8), teeth: teeth * 2, snow: 'pads', load: 0.5, pad: 0.17, reach: reach * 1.05, lead: { width: lead.width, teeth: lead.teeth }, slim: 0.17 }],
      [Infinity, { pairs: Math.ceil(pairs / 2), teeth: 2, snow: 'none', reach: reach * 1.2, lead: { width: lead.width * 1.6, teeth: 3 }, slim: 0.29 }],
    ];
    return [0, 1].map((v) =>
      assembly.set(`bough-${name}-${v}`, () =>
        new InstanceSet(`bough-${name}-${v}`, 'square', styles.map(([until, style]) => ({ until, model: template((t) => bough(t, dice, style)) })), { shadow: true, around: [0, 0, 0] })));
  };
  // Long boughs are scaled up to seven metres, so their leading twig has to be slim.
  const long = kinds('long', 14, 4, 0.33, { width: 0.045, teeth: 12 }), short = kinds('short', 7, 3, 0.52, { width: 0.12, teeth: 5 });
  const position = new Vector3(), scale = new Vector3(), turn = new Quaternion(), euler = new Euler(0, 0, 0, 'YXZ');
  // Everything that hangs in the tree hangs from a real bough tip.
  const tips: { p: Vector3; a: number; l: number; t: number }[] = [];
  let whorl = 0;
  for (let y = BASE; y < TOP - 0.35; whorl++) {
    const t = (y - BASE) / (TOP - BASE);
    const reach = outlineRadius(y);
    const count = Math.round(13 - t * 5);
    for (let i = 0; i < count; i++) {
      const a = whorl * 2.4 + ((i + dice.spread(0.22)) / count) * Math.PI * 2;
      // Boughs over the way in are cut short and tied up, so that people can reach the trunk.
      const gate = y < BASE + 2.6 ? smoothstep(0.42, 0.2, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))) : 0;
      const l = reach * dice.range(0.86, 1.1) * (1 - 0.34 * gate);
      const start = 0.12;
      position.set(Math.sin(a) * start, y + dice.spread(0.16), Math.cos(a) * start);
      // Low boughs hang under their load, the crown reaches up.
      euler.set(0.12 - t * 0.6 - gate * 0.4 + dice.spread(0.07), a, dice.spread(0.16));
      const wide = l * dice.range(0.92, 1.12) + 0.12;
      scale.set(wide, l * 0.95, l);
      const matrix = new Matrix4().compose(position, turn.setFromEuler(euler), scale);
      dice.pick(l > 3.1 ? long : short).addMatrix(matrix);
      tips.push({ p: new Vector3(0, boughDroop(0.88) - 0.01, 0.88).applyMatrix4(matrix), a, l, t });
      if (detail < 0.5) continue;
      for (const side of l > 3.1 ? [-0.13, 0.15] : [dice.pick([-0.18, 0.18])]) {
        const near = new Vector3(side, boughDroop(0.7) + 0.02, dice.range(0.6, 0.92)).applyMatrix4(matrix);
        site.bulb(near.x, near.y, near.z, dice.chance(0.16) ? 'orange' : 'gold', 0.056 - t * 0.012);
      }
    }
    // A shorter whorl between two long ones covers the heart where people look into the tree.
    if (t < 0.5) {
      const inner = Math.round(count * 0.8);
      for (let i = 0; i < inner; i++) {
        const a = whorl * 2.4 + 0.3 + ((i + dice.spread(0.3)) / inner) * Math.PI * 2, l = reach * dice.range(0.56, 0.74);
        // The way in stays clear.
        if (y < BASE + 1.2 && Math.cos(a) > 0.93) continue;
        position.set(Math.sin(a) * 0.12, y + 0.34 + dice.spread(0.08), Math.cos(a) * 0.12);
        euler.set(0.26 - t * 0.6 + dice.spread(0.07), a, dice.spread(0.16));
        scale.set(l * 1.05, l * 0.95, l);
        dice.pick(l > 3.1 ? long : short).addMatrix(new Matrix4().compose(position, turn.setFromEuler(euler), scale));
      }
    }
    y += 0.62 - t * 0.2;
  }
  b.use('pine', FIR.light);
  for (let i = 0; i < 7; i++) b.at({ y: TOP - 0.55, ry: (i / 7) * Math.PI * 2, rx: -0.95 }, () => spray(b, 0.9, 0.2, 4));

  // Lights wound round the tree in drooping turns.
  const turns = 7;
  const lights = Math.round(300 * Math.min(1, detail + 0.2));
  const steep = (y: number) => (6.8 * (1 - (y - BASE) / (TOP - BASE)) ** 0.94 + 0.3) * 0.93 + 0.05;
  for (let i = 0; i < lights; i++) {
    const t = 1 - (1 - i / lights) ** 1.6;
    const a = t * turns * Math.PI * 2 * (1.3 - t * 0.3);
    const y = BASE + 0.9 + t * (TOP - BASE - 1.3);
    const r = steep(y);
    // The wire sags between the boughs that carry it.
    site.bulb(Math.sin(a) * r, y - r * 0.1 - (1 - Math.cos(a * 9)) * 0.07, Math.cos(a) * r, 'amber', 0.07);
  }

  // Glass balls below the bough tips, larger near the bottom, and velvet bows on the longest boughs.
  const balls = assembly.set('ornament', () =>
    new InstanceSet('ornament', 'square', [{ until: 13, model: ornament(0) }, { until: 32, model: ornament(1) }, { until: Infinity, model: ornament(2) }]));
  const colors = [PAINT.red, PAINT.gold, PAINT.red, '#c9d3e6', PAINT.gold, PAINT.wine];
  tips.forEach(({ p, a, l, t }, i) => {
    if (i % 5 === 1 || i % 5 === 3) balls.add([p.x, p.y - 0.04, p.z], (0.25 - t * 0.12) * dice.range(0.75, 1.2), a, colors[(i * 7) % colors.length]);
    if (i % 23 === 7 && l > outlineRadius(BASE + t * (TOP - BASE)) * 0.98 && t < 0.8) {
      b.at({ x: p.x * 1.03, y: p.y + 0.12, z: p.z * 1.03, ry: a, rx: -0.2 }, () => bow(b, 0, 0, 0, 0.5 - t * 0.14));
    }
  });

  starMount(b, TOP);
  stoneRing(site);
  // The tree lights the plaza around it.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    site.lamp(Math.sin(a) * 9.4, 4.6, Math.cos(a) * 9.4, 90, 18,{ color: '#ffc877' });
  }
}

/** Brass cradle that waits for the star: a collar, four curved prongs and an empty socket. */
function starMount(b: Builder, top: number): void {
  b.at({ y: top }, () => {
    b.use('metal', BRASS);
    lathe(b, [[0.11, -0.5], [0.15, -0.42], [0.15, -0.3], [0.08, -0.22], [0.06, 0.32], [0.13, 0.4], [0.19, 0.48], [0.19, 0.56], [0.13, 0.57], [0.12, 0.5], [0, 0.49]], { segments: 14, crease: 0.7 });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const c = Math.sin(a), s = Math.cos(a);
      tube(b, curve([[c * 0.15, 0.48, s * 0.15], [c * 0.36, 0.62, s * 0.36], [c * 0.42, 0.9, s * 0.42], [c * 0.3, 1.14, s * 0.3]], 5), (t) => 0.034 * (1 - t * 0.6), 6);
      ball(b, c * 0.29, 1.16, s * 0.29, 0.045, 7, 5);
    }
    const ring: Vec3[] = Array.from({ length: 20 }, (_, i) => [Math.sin((i / 20) * Math.PI * 2) * 0.4, 0.8, Math.cos((i / 20) * Math.PI * 2) * 0.4]);
    tube(b, ring, 0.02, 5, true);
  });
}

/** Low ring wall around the trunk with coping, snow and presents. */
function stoneRing(site: Site): void {
  const { b, dice } = site;
  const r = TREE.ring - 0.35;
  const blocks = 30;
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < blocks; i++) {
      const a = ((i + row * 0.5) / blocks) * Math.PI * 2;
      b.use('stone', dice.chance(0.25) ? STONE.warm : STONE.grey, dice.range(0.82, 1.18));
      b.at({ x: Math.sin(a) * r, y: 0.13 + row * 0.25, z: Math.cos(a) * r, ry: a }, () => box(b, 0, 0, 0, (Math.PI * 2 * r) / blocks - 0.02 + 0.06, 0.24, 0.5, 0.035));
    }
  }
  const caps = 20;
  for (let i = 0; i < caps; i++) {
    const a = ((i + 0.5) / caps) * Math.PI * 2;
    b.at({ x: Math.sin(a) * r, y: 0.56, z: Math.cos(a) * r, ry: a }, () => {
      b.use('stone', STONE.light, dice.range(0.9, 1.1));
      box(b, 0, 0, 0, (Math.PI * 2 * r) / caps + 0.06, 0.13, 0.66, 0.035);
      if (i % 5 !== 2) b.at({ y: 0.06, z: -0.06 }, () => snowPad(b, (Math.PI * 2 * r) / caps - 0.04, 0.46, dice.range(0.1, 0.19), { step: 0.3, seed: i, rough: 0.6 }));
    });
  }
  b.use('snow', '#eef3fb');
  lathe(b, [[r - 0.1, 0.36], [r * 0.7, 0.5], [r * 0.35, 0.62], [0.5, 0.86], [0, 0.95]], { segments: 26, crease: 9, shape: (a, y) => 1 + Math.sin(a * 3 + y * 4) * 0.04 });
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + dice.spread(0.12);
    const d = dice.range(2.2, 3.4);
    gift(site, Math.sin(a) * d, 0.5 + smoothstep(3.4, 1.5, d) * 0.12, Math.cos(a) * d, dice.range(0.45, 0.95));
  }
}
