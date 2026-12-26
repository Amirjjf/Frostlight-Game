import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Vec3 } from '../../contracts';
import { lightPlace } from '../kit/address';
import { type Builder, template } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { smoothstep } from '../kit/math';
import { ball, box, curve, lathe, tube } from '../kit/shapes';
import { snowPad } from '../kit/snow';
import { BRASS, FIR, PAINT, STONE, PARTY_MIX } from '../palette';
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

const ornament = (level: 0 | 1 | 2 | 3) =>
  template((b) => {
    b.use('glass', '#ffffff');
    // Close the poles exactly so the lathe emits fans there. A tiny
    // non-zero end radius would spend a full ring on degenerate faces.
    const [segments, rows] = ([[15, 9], [9, 6], [7, 4], [5, 3]] as const)[level];
    const profile: [number, number][] = [[0, -2.05]];
    for (let i = 1; i < rows; i++) {
      const a = i * Math.PI / rows;
      profile.push([Math.sin(a), -1.05 - Math.cos(a)]);
    }
    profile.push([0, -0.05]);
    lathe(b, profile, { segments, crease: 9 });
    if (level > 1) return;
    // Keep the stamped brass in the glass batch. Only the white part
    // receives the per-instance dye.
    b.use('glass', BRASS);
    lathe(b, [[0.32, -0.15], [0.34, -0.095], [0.28, -0.055], [0.26, 0.09], [0, 0.13]], { segments: level ? 5 : 10 });
  });

export function greatTree(site: Site): void {
  const { b, assembly, detail } = site;
  const dice = site.dice;

  // Trunk and dark heart, so that no sky shows through the skirts.
  b.use('bark', '#46342a');
  lathe(b, [[0.95, 0], [0.72, 0.5], [0.6, 1.2], [0.52, 3], [0.4, 9], [0.2, 18], [0.09, TOP + 0.3]], {
    segments: 14, grainUp: true, crease: 9, shape: (a, y) => 1 + Math.sin(a * 5) * 0.12 * Math.exp(-y * 0.8) + Math.sin(a * 9 + y) * 0.03,
  });
  const core: [number, number][] = [];
  for (let y = BASE; y < TOP; y += 0.55) core.push([outlineRadius(y) * (0.08 + 0.26 * smoothstep(BASE - 0.3, BASE + 3.4, y) + 0.12 * smoothstep(BASE + 3, BASE + 9, y) - 0.2 * smoothstep(BASE + 10, TOP - 3, y)) + 0.05, y]);
  core.push([0, TOP]);
  // Seen from below, its lower end has to stay a shadow between the boughs.
  b.use('pine', FIR.deep, 0.35);
  lathe(b, [[0.3, BASE + 0.05], ...core.slice(0, 4)], { segments: 16 });
  b.use('pine', FIR.mid, 0.95);
  lathe(b, core.slice(3), { segments: 16, shape: (a, y) => 1 + Math.sin(a * 7 + y * 3) * 0.12 });

  // Boughs. Needles and heaps keep their size, whatever the length of the bough.
  const kinds = (name: string, pairs: number, teeth: number, reach: number, lead: { width: number; teeth: number }, heaps: number, hidden = false) => {
    // One plan for all levels: the side twigs of the finest one, thinned out and broadened with the distance.
    const total = Math.ceil(pairs * 1.6), load = 0.4, snow = { heaps: Math.ceil(heaps * 1.5), load, reach };
    const styles: [number, BoughStyle][] = [
      // Next to the fence the needles have to stay needles, although the bough is scaled up.
      ...(detail < 0.7 || hidden ? [] : [[8.5, { ...snow, pairs: total, teeth: teeth * 6, snow: 'pillows', pad: 0.25, lead: { width: lead.width * 0.8, teeth: lead.teeth * 5 }, slim: 0.15 }] as [number, BoughStyle]]),
      [hidden ? 8 : 14, { ...snow, pairs: Math.ceil(pairs * (detail < 0.7 ? 0.6 : 1.3)), teeth: teeth * 4, snow: 'pads', pad: 0.26, lead: { width: lead.width * 0.8, teeth: lead.teeth * (hidden ? 2 : 4) }, slim: 0.16 }],
      [hidden ? 16 : 24, { ...snow, pairs: Math.ceil(pairs * 1.15), teeth: hidden ? teeth : teeth * 3, snow: 'caps', pad: 0.27, lead: { width: lead.width * 0.85, teeth: lead.teeth * (hidden ? 1 : 3) }, slim: 0.17 }],
      ...(hidden ? [] : [[90, { ...snow, pairs, teeth: teeth * 2, snow: 'caps', pad: 0.27, lead: { width: lead.width * 1.3, teeth: lead.teeth }, slim: 0.18 }] as [number, BoughStyle]]),
      [Infinity, { pairs: Math.ceil(pairs * 0.55), teeth: 2, snow: hidden ? 'none' : 'caps', ...snow, corners: 5, load: 0, pad: 0.27, lead: { width: lead.width * 1.7, teeth: 3 }, slim: 0.3 }],
    ];
    const seed = name.length * 31;
    return [0, 1].map((v) =>
      assembly.set(`bough-${name}-${v}`, () =>
        new InstanceSet(`bough-${name}-${v}`, 'square', styles.map(([until, style]) => ({ until, model: template((t) => bough(t, dice, { ...style, plan: { pairs: total, seed: seed + v } }, 1.55)) })), { shadow: !hidden, around: [0, 0, 0] })));
  };
  // Long boughs are scaled up to seven metres, so their leading twig has to be slim.
  const long = kinds('long', 14, 4, 0.33, { width: 0.045, teeth: 12 }, 6), short = kinds('short', 8, 3, 0.5, { width: 0.1, teeth: 6 }, 4);
  // Boughs that only fill the gaps behind others stay coarse.
  const inner = kinds('inner', 9, 4, 0.36, { width: 0.06, teeth: 8 }, 4, true);
  const position = new Vector3(), scale = new Vector3(), turn = new Quaternion(), euler = new Euler(0, 0, 0, 'YXZ');
  // Everything that hangs in the tree hangs from a real bough tip.
  const tips: { p: Vector3; a: number; l: number; t: number }[] = [];
  let whorl = 0, lights = 0;
  for (let y = BASE; y < TOP - 0.35; whorl++) {
    const t = (y - BASE) / (TOP - BASE);
    const reach = outlineRadius(y);
    const count = Math.round(13 - t * 3.5);
    for (let i = 0; i < count; i++) {
      const a = whorl * 2.4 + ((i + dice.spread(0.22)) / count) * Math.PI * 2;
      // Boughs over the way in are cut short and tied up, so that people can reach the trunk.
      const gate = y < BASE + 3 ? smoothstep(0.62, 0.38, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))) : 0;
      const l = reach * dice.range(0.86, 1.1) * (1 - 0.4 * gate);
      const start = 0.12;
      position.set(Math.sin(a) * start, y + dice.spread(0.16), Math.cos(a) * start);
      // Low boughs hang under their load, the crown reaches up.
      euler.set(0.12 - t * 0.6 - gate * 0.62 + dice.spread(0.1), a, dice.spread(0.16));
      const wide = l * dice.range(0.92, 1.12) + 0.12;
      scale.set(wide, l * 0.95, l);
      const matrix = new Matrix4().compose(position, turn.setFromEuler(euler), scale);
      // Low boughs lie in the shade of the others, the crown catches the light.
      dice.pick(l > 3.1 ? long : short).addMatrix(matrix, t < 0.25 ? '#dde4e6' : t < 0.55 ? '#eef2f2' : '#ffffff');
      tips.push({ p: new Vector3(0, boughDroop(0.88) - 0.01, 0.88).applyMatrix4(matrix), a, l, t });
      if (detail < 0.5) continue;
      for (const side of l > 3.1 ? [-0.13, 0.15] : [dice.pick([-0.18, 0.18])]) {
        const near = new Vector3(side, boughDroop(0.7) + 0.02, dice.range(0.6, 0.92)).applyMatrix4(matrix);
        site.bulb(near.x, near.y, near.z, PARTY_MIX[lights++ % PARTY_MIX.length], 0.056 - t * 0.01);
      }
    }
    // A shorter whorl between two long ones covers the heart where people look into the tree.
    if (t < 0.5) {
      const fill = Math.round(count * 0.75);
      for (let i = 0; i < fill; i++) {
        const a = whorl * 2.4 + 0.3 + ((i + dice.spread(0.3)) / fill) * Math.PI * 2, l = reach * dice.range(0.56, 0.74);
        // The way in stays clear.
        if (y < BASE + 2.2 && Math.cos(a) > 0.84) continue;
        position.set(Math.sin(a) * 0.12, y + 0.34 + dice.spread(0.08), Math.cos(a) * 0.12);
        euler.set(0.26 - t * 0.6 + dice.spread(0.07), a, dice.spread(0.16));
        scale.set(l * 1.05, l * 0.95, l);
        dice.pick(inner).addMatrix(new Matrix4().compose(position, turn.setFromEuler(euler), scale));
      }
    }
    y += 0.62 - t * 0.2;
  }
  b.use('pine', FIR.light);
  for (let i = 0; i < 7; i++) b.at({ y: TOP - 0.55, ry: (i / 7) * Math.PI * 2, rx: -0.95 }, () => spray(b, 0.9, 0.2, 4));

  // Lights wound round the tree in drooping turns, carried by the bough tips they pass. The wire begins at the back,
  // so that every turn in front is whole.
  const height = TOP - BASE - 1.6, turns = 6.4, spacing = 0.27 / Math.min(1, detail + 0.2);
  for (let t = 0; t < 1; ) {
    // The turns move closer together towards the crown.
    const y = BASE + 1.1 + height * (1 - (1 - t) ** 1.45), a = Math.PI + t * turns * Math.PI * 2;
    let sum = 0, weight = 0;
    for (const { p } of tips) {
      const dy = p.y - y;
      if (dy > 1.1 || dy < -1.1) continue;
      const r = Math.hypot(p.x, p.z), off = Math.atan2(p.x, p.z) - a, da = Math.atan2(Math.sin(off), Math.cos(off)) * r;
      const w = Math.exp(-(da * da) / 0.5 - (dy * dy) / 0.22);
      sum += r * w;
      weight += w;
    }
    const r = weight > 0.02 ? sum / weight : outlineRadius(y) * 0.92;
    // Between two boughs the wire sags.
    const sag = 0.14 * (1 - Math.min(1, weight));
    site.bulb(Math.sin(a) * (r + 0.08), y - sag, Math.cos(a) * (r + 0.08), 'amber', 0.074 - t * 0.02);
    const speed = Math.hypot(turns * Math.PI * 2 * r, height * 1.45 * (1 - t) ** 0.45);
    t += (spacing * (1 - 0.35 * t)) / speed;
  }

  // Glass balls below the bough tips, larger near the bottom, and velvet bows on the longest boughs.
  const balls = assembly.set('ornament', () =>
    new InstanceSet('ornament', 'square', [{ until: 12, model: ornament(0) }, { until: 32, model: ornament(1) }, { until: 90, model: ornament(2) }, { until: Infinity, model: ornament(3) }]));
  const colors = [PAINT.red, PAINT.gold, PAINT.red, '#c9d3e6', PAINT.gold, PAINT.wine];
  tips.forEach(({ p, a, l, t }, i) => {
    if (i % 5 === 1 || i % 5 === 3) balls.add([p.x, p.y - 0.04, p.z], (0.188 - t * 0.058) * dice.range(0.75, 1.2), a, colors[(i * 7) % colors.length]);
    if (i % 23 === 7 && l > outlineRadius(BASE + t * (TOP - BASE)) * 0.98 && t < 0.8) {
      b.at({ x: p.x * 1.03, y: p.y + 0.12, z: p.z * 1.03, ry: a, rx: -0.2 }, () => bow(b, 0, 0, 0, 0.5 - t * 0.14));
    }
  });

  starMount(b, TOP);
  stoneRing(site);
  // The tree lights the plaza around it.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    // The spiral wakes in the second third of the restoration, and its shine on the snow goes with it.
    const [x, z] = lightPlace([Math.sin(a) * 9.4, Math.cos(a) * 9.4], [0, 0], 0.32, 2);
    site.lamp(x, 4.6, z, 90, 18, { color: '#ffc877' });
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
