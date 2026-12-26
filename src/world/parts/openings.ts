import type { Vec3 } from '../../contracts';
import { CLOSE, type Builder } from '../kit/builder';
import { arc, ball, bar, beam, box, curve, extrude, lathe, pad, tube, type Hole } from '../kit/shapes';
import { snowDome, snowPad } from '../kit/snow';
import { BRASS, IRON, STONE, TIMBER, WOOD } from '../palette';
import type { Glow, Site } from '../site';
import { doorLeaf } from './door';
import { bow, garland, planting, wreath } from './greenery';

/** Windows and doors. Origin: bottom centre of the opening on the wall surface, facing +Z. */

/** What people have put into a window: candles on an arch, a paper star or a small wreath. */
export type Dressing = 'arch' | 'star' | 'wreath';

export interface WindowStyle {
  w: number;
  h: number;
  /** Interior look handed to the material library. */
  variant: number;
  frame: string;
  wall: string;
  shutters?: string | null;
  arched?: boolean;
  flowers?: boolean;
  surround?: 'timber' | 'stone' | 'none';
  /** Small panes instead of a plain cross. */
  panes?: number;
  /** Sits on the wall instead of in an opening: turrets, bays and dormers. */
  applied?: boolean;
  snow?: boolean;
  plain?: boolean;
  dressing?: Dressing | null;
  /** Shutters pulled to, with a strip of light between them. */
  closed?: boolean;
  /** Stone hood on brackets above the window. */
  hood?: boolean;
}

export const holeFor = (x: number, y: number, w: number, h: number): Hole => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h });

const RECESS = 0.2;

/** Inner sides of an opening, darker towards the glass. */
function reveal(b: Builder, w: number, h: number, depth: number, color: string, material: 'plaster' | 'stone' | 'paint' = 'plaster'): void {
  b.use(material, color, 0.8);
  const a = w / 2;
  const side = (p: Vec3, q: Vec3, n: Vec3, length: number) => {
    const p0 = b.v(p[0], p[1], 0, ...n, 0, 0), q0 = b.v(q[0], q[1], 0, ...n, length, 0);
    const p1 = b.v(p[0], p[1], -depth, ...n, 0, depth, 0.45), q1 = b.v(q[0], q[1], -depth, ...n, length, depth, 0.45);
    b.quad(p0, p1, q1, q0);
  };
  side([-a, 0, 0], [-a, h, 0], [1, 0, 0], h);
  side([-a, h, 0], [a, h, 0], [0, -1, 0], w);
  side([a, h, 0], [a, 0, 0], [-1, 0, 0], h);
  side([a, 0, 0], [-a, 0, 0], [0, 1, 0], w);
}

/** Closes the corners between a rectangular opening and an arch, and lines the arch from below. */
function spandrel(b: Builder, w: number, h: number, rise: number, depth: number, color: string, material: 'plaster' | 'stone' = 'plaster'): void {
  b.use(material, color);
  const points = arc(0, h - rise, w / 2, 0, Math.PI, 12, rise);
  for (let i = 0; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const a = b.v(p[0], p[1], 0.002, 0, 0, 1, p[0], p[1]), c = b.v(q[0], q[1], 0.002, 0, 0, 1, q[0], q[1]);
    const d = b.v(q[0], h + 0.01, 0.002, 0, 0, 1, q[0], h), e = b.v(p[0], h + 0.01, 0.002, 0, 0, 1, p[0], h);
    b.quad(a, e, d, c);
    const nx = -(p[0] + q[0]) / w, ny = -(p[1] + q[1] - 2 * (h - rise)) / (2 * rise);
    const f = b.v(p[0], p[1], 0, nx, ny, 0, 0, 0, 0.8), g = b.v(q[0], q[1], 0, nx, ny, 0, 0.1, 0, 0.8);
    const f1 = b.v(p[0], p[1], -depth, nx, ny, 0, 0, depth, 0.4), g1 = b.v(q[0], q[1], -depth, nx, ny, 0, 0.1, depth, 0.4);
    b.quad(f, g, g1, f1);
  }
}

/** Wedge stones around an arch. */
export function archStones(b: Builder, w: number, h: number, rise: number, color: string, depth = 0.1, size = 0.2, count = 9): void {
  const points = arc(0, h - rise, w / 2 + size / 2, 0, Math.PI, count, rise + size / 2);
  for (let i = 0; i < count; i++) {
    const [p, q] = [points[i], points[i + 1]];
    const key = i === (count - 1) / 2;
    b.use('stone', color, 0.86 + ((i * 37) % 10) * 0.028);
    if (size < 0.3 && !key) bar(b, p[0], p[1], q[0], q[1], size, -0.02, depth * 0.7);
    else beam(b, [p[0] * 0.995, p[1], depth * 0.2], [q[0] * 0.995, q[1], depth * 0.2], key ? depth * 1.7 : depth, key ? size * 1.4 : size, { bevel: 0.018, up: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - h + rise, 0] });
  }
}

export function windowUnit(site: Site, s: WindowStyle): void {
  const { b, dice } = site;
  const { w, h, frame } = s;
  const rise = s.arched ? w * 0.42 : 0;
  const plane = s.applied ? 0.03 : -RECESS + 0.05;
  if (!s.applied) {
    reveal(b, w, h, RECESS, s.wall);
    if (s.arched) spandrel(b, w, h, rise, RECESS, s.wall);
  }
  // Glass, one quad with 0..1 coordinates over the whole window.
  b.use(`window/${s.variant % 4}`);
  const a = w / 2;
  b.quad(b.v(-a, 0, plane, 0, 0, 1, 0, 0), b.v(a, 0, plane, 0, 0, 1, 1, 0), b.v(a, h, plane, 0, 0, 1, 1, 1), b.v(-a, h, plane, 0, 0, 1, 0, 1));

  const f = 0.07, back = plane - 0.005, front = plane + 0.08;
  b.use('paint', frame);
  for (const side of [-1, 1]) bar(b, side * (a - f / 2), 0, side * (a - f / 2), h - rise, f, back, front);
  bar(b, -a, f / 2, a, f / 2, f, back, front + 0.005);
  if (s.arched) {
    const points = arc(0, h - rise, a - f / 2, 0, Math.PI, 8, rise - f / 2);
    for (let i = 0; i < 8; i++) bar(b, points[i][0], points[i][1], points[i + 1][0], points[i + 1][1], f, back, front);
  } else bar(b, -a, h - f / 2, a, h - f / 2, f, back, front + 0.005);
  bar(b, 0, f, 0, h - f, 0.055, back, front + 0.003);
  const cross = h * (s.arched ? 0.58 : 0.64);
  bar(b, -a + f, cross, a - f, cross, 0.05, back, front);
  const panes = s.panes ?? 0;
  for (let i = 1; i <= panes; i++) bar(b, -a + f, (cross * i) / (panes + 1), a - f, (cross * i) / (panes + 1), 0.026, back, plane + 0.045);
  if (panes) for (const side of [-1, 1]) bar(b, (side * w) / 4, f, (side * w) / 4, h - f - rise * 0.15, 0.026, back, plane + 0.044);

  if (s.dressing) dress(site, s, plane + 0.1);

  if (s.plain) return;
  // Sill with its cushion of snow, and a small drift in one corner of the frame.
  const out = s.applied ? 0.14 : 0.13;
  b.use(s.surround === 'stone' ? 'stone' : 'timber', s.surround === 'stone' ? STONE.light : TIMBER.brown);
  box(b, 0, -0.045, out / 2 - 0.02, w + 0.24, 0.09, out + 0.12, 0.02);
  if (s.flowers) {
    b.use('planks', WOOD.old);
    box(b, 0, 0.07, out + 0.07, w * 0.94, 0.2, 0.2, 0.018);
    planting(site, w * 0.88, 0.15, out + 0.08, 0.2);
    b.at({ y: 0.165, z: out + 0.05 }, () => snowPad(b, w * 0.86, 0.13, 0.06, { step: 0.2, seed: dice.next() * 9, rough: 0.7 }));
  } else if (s.snow !== false) {
    b.at({ y: 0, z: out / 2 - 0.01 }, () => snowPad(b, w + 0.18, out + 0.08, dice.range(0.07, 0.13), { step: 0.28, seed: dice.next() * 9, over: 0.035 }));
  }
  if (!s.applied && s.snow !== false) {
    const side = dice.chance(0.5) ? 1 : -1;
    b.at({ x: side * w * 0.27, y: 0.05, z: plane + 0.09, rz: side * 0.3 }, () => snowPad(b, w * 0.4, 0.07, 0.09, { step: 0.2, over: 0.012 }));
  }

  if (s.surround === 'stone') {
    if (s.arched) archStones(b, w, h, rise, STONE.light);
    else {
      b.use('stone', STONE.light);
      box(b, 0, h + 0.1, 0.03, w + 0.34, 0.2, 0.12, 0.02);
      b.use('stone', STONE.light, 1.08);
      box(b, 0, h + 0.12, 0.06, 0.2, 0.27, 0.14, 0.02);
      b.at({ y: h + 0.2, z: 0.04 }, () => snowPad(b, w + 0.3, 0.1, 0.05, { step: 0.4 }));
    }
    for (const side of [-1, 1]) {
      const top = h - rise;
      for (let y = 0, i = 0; y < top - 0.05; i++) {
        const tall = Math.min(0.27, top - y);
        b.use('stone', STONE.light, 0.9 + ((i * 7) % 5) * 0.04);
        const wide = i % 2 ? 0.14 : 0.21;
        pad(b, side * (a + wide / 2), y + tall / 2, wide, tall - 0.012, -0.02, 0.065);
        y += tall;
      }
    }
  } else if (s.surround === 'timber') {
    b.use('timber', TIMBER.brown);
    box(b, 0, h + 0.06, 0.02, w + 0.26, 0.13, 0.11, 0.02);
    b.at({ y: h + 0.12, z: 0.03 }, () => snowPad(b, w + 0.2, 0.08, 0.045, { step: 0.4 }));
  }

  if (s.hood) {
    const y = h + 0.3;
    b.use('stone', STONE.light);
    for (const side of [-1, 1]) beam(b, [side * (a + 0.2), y - 0.34, 0.05], [side * (a + 0.2), y - 0.04, 0.17], 0.12, 0.13, { bevel: 0.025, up: [0, 0, 1] });
    box(b, 0, y + 0.03, 0.13, w + 0.72, 0.1, 0.36, 0.024, 2);
    b.use('stone', STONE.light, 0.92);
    box(b, 0, y - 0.05, 0.09, w + 0.58, 0.08, 0.24, 0.02, 2);
    b.at({ y: y + 0.08, z: 0.14 }, () => snowPad(b, w + 0.7, 0.33, 0.17, { step: 0.26, seed: dice.next() * 9, over: 0.05 }));
  }

  if (s.shutters) {
    const sw = Math.min(0.46, w * 0.47);
    for (const side of [-1, 1]) {
      if (s.closed) {
        b.at({ x: side * a, z: 0.035, ry: side * dice.range(0.05, 0.11) }, () => {
          const cw = a - 0.012, cx = -side * (cw / 2);
          b.use('paint', s.shutters!, dice.range(0.9, 1.05));
          box(b, cx, (h - rise) / 2, 0, cw, h - rise, 0.04, 0.012);
          b.use('paint', s.shutters!, 1.2);
          pad(b, cx, h * 0.24, cw * 0.72, h * 0.36, 0.015, 0.036, 0.02);
          if (h - rise > h * 0.75) pad(b, cx, h * 0.7, cw * 0.72, h * 0.4, 0.015, 0.034, 0.02);
          heart(b, cx, (h - rise) * 0.74, 0.03, cw * 0.4, '#ece4d2');
          b.use('metal', IRON);
          for (const y of [0.1, 0.5]) pad(b, side * -0.14, h * y, 0.26, 0.028, 0.018, 0.04, 0.005);
        });
        continue;
      }
      const open = side * dice.range(0.05, 0.3);
      // Far enough out to lie over the timbers of the wall.
      b.at({ x: side * (a + 0.03), z: 0.1, ry: -open }, () => {
        const cx = (side * sw) / 2;
        b.use('paint', s.shutters!, dice.range(0.9, 1.05));
        box(b, cx, h / 2, 0, sw, h, 0.04, 0.012);
        b.use('paint', s.shutters!, 1.18);
        pad(b, cx, h * 0.27, sw * 0.72, h * 0.38, 0.015, 0.046, 0.026);
        pad(b, cx, h * 0.75, sw * 0.72, h * 0.34, 0.015, 0.046, 0.026);
        // Frame around the panels, and slats in the upper one.
        for (const [y, tall] of [[0.02, 0.05], [0.52, 0.06], [0.955, 0.05]] as const) pad(b, cx, h * (y + 0.01), sw * 0.97, h * tall, 0.015, 0.038, 0.01);
        b.use('paint', s.shutters!, 0.72);
        b.only(CLOSE, () => { for (let i = 0; i < 5; i++) pad(b, cx, h * (0.64 + i * 0.055), sw * 0.56, h * 0.016, 0.04, 0.052, 0.004); });
        b.use('metal', IRON);
        for (const y of [0.13, 0.87]) pad(b, side * sw * 0.2, h * y, sw * 0.42, 0.028, 0.018, 0.034, 0.005);
        b.at({ x: cx, y: h, z: 0 }, () => snowPad(b, sw, 0.05, 0.035, { step: 0.4, over: 0.015 }));
      });
    }
  }
}

function dress(site: Site, s: WindowStyle, z: number): void {
  const { b } = site;
  const { w, h } = s;
  switch (s.dressing) {
    case 'arch': {
      // Candle arch as it stands in windows of the Ore Mountains: a wooden bow with seven lights.
      const r = w * 0.31, y = s.applied ? 0.09 : 0.08, rise = r * 0.86;
      b.use('planks', WOOD.pale);
      box(b, 0, y, z, r * 2 + 0.08, 0.035, 0.07, 0.008);
      const bow = arc(0, y + 0.01, r, 0, Math.PI, 12, rise);
      for (let i = 0; i < 12; i++) bar(b, bow[i][0], bow[i][1], bow[i + 1][0], bow[i + 1][1], 0.034, z - 0.018, z + 0.018);
      for (let i = 0; i < 7; i++) {
        const angle = Math.PI * (0.08 + (0.84 * i) / 6), x = Math.cos(angle) * r, top = y + 0.02 + Math.sin(angle) * rise;
        b.use('paint', '#f3ead6');
        bar(b, x, top, x, top + 0.075, 0.02, z - 0.01, z + 0.012);
        site.bulb(x, top + 0.105, z, 'gold', 0.019);
      }
      break;
    }
    case 'star':
      b.use('metal', IRON);
      bar(b, 0, h * 0.66, 0, h * 0.93, 0.008, z - 0.004, z + 0.004);
      site.paperStar({ y: h * 0.62, z, s: Math.min(w, h) * 0.24, rz: site.dice.spread(0.15) });
      break;
    case 'wreath':
      wreath(site, 0, h * 0.62, z + 0.03, w * 0.2, false);
      break;
  }
}

export interface DoorStyle {
  w: number;
  h: number;
  color: string;
  wall: string;
  arched?: boolean;
  /** Glazed upper half, for shops. */
  glazed?: boolean;
  variant?: number;
  canopy?: boolean;
  /** Stone porch on two columns, for the houses of the square. */
  portal?: boolean;
  wreath?: boolean;
  /** Height of the threshold above the street. */
  raise: number;
  /** Wall lantern beside the door, with a light in front of it if one is given. */
  lantern?: boolean | Glow;
  /** The door of this house can be opened. Its hallway goes on to `side`, and the hinges are on the other. */
  opens?: { id: string; side: -1 | 1 };
}

/** Door in its frame, with steps, handle and optional canopy. The origin is on the threshold. */
export function doorUnit(site: Site, s: DoorStyle): void {
  const { b, dice } = site;
  const { w, h } = s;
  const rise = s.arched ? w * 0.4 : 0;
  const depth = 0.26;
  reveal(b, w, h, depth, s.wall);
  if (s.arched) spandrel(b, w, h, rise, depth, s.wall);
  const z = -depth + 0.06;
  if (s.opens) doorLeaf(site, s, s.opens);
  else fixedLeaf(site, s, z);

  // Frame posts and lintel.
  b.use('timber', TIMBER.dark);
  if (s.arched) archStones(b, w, h, rise, STONE.light, 0.14, 0.22);
  for (const side of [-1, 1]) {
    if (s.arched) {
      b.use('stone', STONE.light, 0.95);
      box(b, side * (w / 2 + 0.1), (h - rise) / 2, 0.02, 0.2, h - rise, 0.13, 0.02, 2);
    } else beam(b, [side * (w / 2 + 0.07), 0, 0.02], [side * (w / 2 + 0.07), h + 0.02, 0.02], 0.15, 0.14, { bevel: 0.02, seg: 2, up: [0, 0, 1] });
  }
  if (!s.arched) {
    beam(b, [-w / 2 - 0.22, h + 0.06, 0.03], [w / 2 + 0.22, h + 0.06, 0.03], 0.17, 0.2, { bevel: 0.024, seg: 3, bend: 0.015 });
    b.at({ y: h + 0.165, z: 0.05 }, () => snowPad(b, w + 0.4, 0.12, 0.07, { step: 0.3 }));
  }

  // Steps, worn in the middle, with snow left at both ends.
  const count = Math.max(1, Math.round(s.raise / 0.16));
  for (let i = 0; i < count; i++) {
    const top = s.raise - (s.raise / count) * i;
    const reach = 0.34 * (i + 1);
    const wide = w + 0.5 + i * 0.24;
    b.use('stone', STONE.grey, 1 + i * 0.05);
    box(b, 0, top / 2 - s.raise - 0.04, reach / 2 - 0.06, wide, top + 0.08, reach + 0.12, 0.03, 3);
    for (const side of [-1, 1]) {
      b.at({ x: side * (wide / 2 - 0.13), y: top - s.raise, z: reach - 0.17 }, () => snowDome(b, 0.15, 0.1, i * 2.3 + side, 18, 0.02));
    }
  }

  if (s.canopy) {
    const cw = w + 0.9, reach = 0.85, y = h + 0.42;
    b.use('timber', TIMBER.dark);
    for (const side of [-1, 1]) {
      const x = side * (w / 2 + 0.26);
      beam(b, [x, y - 0.62, 0.05], [x, y - 0.06, reach - 0.12], 0.09, 0.1, { bend: -0.09, seg: 5, up: [0, 1, 0] });
      beam(b, [x, y, 0], [x, y - 0.02, reach], 0.1, 0.1);
      beam(b, [x, y - 0.75, 0.05], [x, y + 0.05, 0.05], 0.1, 0.09, { up: [0, 0, 1] });
    }
    b.at({ y: y + 0.09, z: reach / 2 + 0.03, rx: 0.2 }, () => {
      b.use('planks', WOOD.old, 0.9);
      box(b, 0, 0, 0, cw, 0.06, reach + 0.16, 0.014);
      b.at({ y: 0.03 }, () => snowPad(b, cw, reach + 0.14, 0.17, { step: 0.24, seed: dice.next() * 9, over: 0.07 }));
    });
    site.icicles([-cw / 2 + 0.1, y - 0.05, reach + 0.1], [cw / 2 - 0.1, y - 0.05, reach + 0.1], 5);
  }
  if (s.portal) portal(site, w, h, s.raise);
  if (s.wreath && !s.opens) wreath(site, 0, h * (s.glazed ? 0.66 : 0.62), z + 0.09, w * 0.23, false);
  if (s.lantern) wallLantern(site, w / 2 + 0.42, h * 0.8, 0.02, s.lantern === true ? undefined : s.lantern);
}

/** Planks, glazing, iron bands and handle of a door that stays shut. */
function fixedLeaf(site: Site, s: DoorStyle, z: number): void {
  const { b, dice } = site;
  const { w, h } = s, planks = 5, pw = w / planks;
  for (let i = 0; i < planks; i++) {
    b.use('planks', s.color, dice.range(0.82, 1.1));
    const x = -w / 2 + pw * (i + 0.5);
    if (s.glazed && i > 0 && i < planks - 1) pad(b, x, h * 0.21, pw - 0.004, h * 0.42, z - 0.02, z + 0.03, 0.012);
    else pad(b, x, h / 2, pw - 0.004, h, z - 0.02, z + 0.03, 0.012);
  }
  // Dark backing behind the gaps between planks.
  b.use('planks', s.color, 0.25);
  pad(b, 0, h / 2, w + 0.02, h, z - 0.04, z - 0.012, 0.004);
  if (s.glazed) {
    b.use(`window/${s.variant ?? 0}`);
    const gw = (pw * 3) / 2, y0 = h * 0.42, y1 = h * 0.86;
    b.quad(b.v(-gw, y0, z, 0, 0, 1, 0, 0), b.v(gw, y0, z, 0, 0, 1, 1, 0), b.v(gw, y1, z, 0, 0, 1, 1, 1), b.v(-gw, y1, z, 0, 0, 1, 0, 1));
    b.use('planks', s.color, 1.1);
    box(b, 0, h * 0.43, z + 0.02, pw * 3 + 0.05, 0.07, 0.07);
    box(b, 0, h * 0.93, z, pw * 3 + 0.01, h * 0.14, 0.065);
    box(b, 0, h * 0.64, z + 0.012, 0.035, h * 0.44, 0.05, 0.008);
    box(b, 0, h * 0.64, z + 0.01, pw * 3, 0.035, 0.05, 0.008);
  } else {
    b.use('metal', IRON);
    for (const y of [0.2, 0.74]) {
      box(b, -w * 0.12, h * y, z + 0.036, w * 0.7, 0.05, 0.016, 0.005);
      for (let i = 0; i < 4; i++) ball(b, -w * 0.4 + i * w * 0.18, h * y, z + 0.046, 0.016, 5, 3);
    }
  }
  b.use('metal', BRASS);
  const ring: Vec3[] = Array.from({ length: 10 }, (_, i) => [w * 0.36 + Math.cos((i / 10) * Math.PI * 2) * 0.05, h * 0.45 + Math.sin((i / 10) * Math.PI * 2) * 0.05, z + 0.055]);
  tube(b, ring, 0.011, 5, true);
  ball(b, w * 0.36, h * 0.45 + 0.055, z + 0.05, 0.022, 6, 4);
}

/** Two columns, a heavy lintel with a railing, and everything the snow has left on it. */
function portal(site: Site, w: number, h: number, raise: number): void {
  const { b, dice } = site;
  const x = w / 2 + 0.46, z = 0.42, y = h + 0.34, wide = 2 * x + 0.44;
  for (const side of [-1, 1]) {
    b.at({ x: side * x, y: -raise, z }, () => {
      b.use('stone', STONE.light, 0.94);
      box(b, 0, 0.17, 0, 0.42, 0.36, 0.42, 0.03);
      lathe(b, [[0.17, 0.35], [0.185, 0.4], [0.15, 0.46], [0.142, 0.5], [0.13, raise + y - 0.42], [0.15, raise + y - 0.38], [0.15, raise + y - 0.34], [0.19, raise + y - 0.24]], { segments: 20, crease: 0.7 });
      box(b, 0, raise + y - 0.19, 0, 0.4, 0.1, 0.4, 0.02);
      b.at({ x: side * 0.1, y: 0.35, z: 0.06 }, () => snowDome(b, 0.13, 0.07, side + w, 10, 0.02));
    });
    // Pilaster behind the column.
    b.use('stone', STONE.light, 0.88);
    box(b, side * x, (y - raise) / 2 - 0.1, 0.05, 0.36, y + raise - 0.2, 0.12, 0.02, 2);
  }
  b.use('stone', STONE.light);
  box(b, 0, y, 0.28, wide, 0.28, 0.72, 0.03, 4);
  b.use('stone', STONE.light, 1.06);
  box(b, 0, y + 0.18, 0.31, wide + 0.18, 0.1, 0.84, 0.026, 4);
  b.at({ y: y + 0.23, z: 0.31 }, () => snowPad(b, wide + 0.14, 0.8, 0.2, { step: 0.24, seed: dice.next() * 9, over: 0.055 }));
  garland(site, [[-x, y - 0.08, z + 0.27], [-x / 2, y - 0.27, z + 0.29], [0, y - 0.1, z + 0.29], [x / 2, y - 0.27, z + 0.29], [x, y - 0.08, z + 0.27]], { radius: 0.075, bulbs: 'gold', every: 0.3 });
  bow(b, 0, y - 0.06, z + 0.36, 0.26);
  site.icicles([-wide / 2, y + 0.12, 0.7], [wide / 2, y + 0.12, 0.7], 2.4, 0.3);
}

/** Small iron lantern on a curved bracket. Its light, if it throws any, hangs a step out from the wall. */
export function wallLantern(site: Site, x: number, y: number, z: number, glow?: Glow): void {
  const { b } = site;
  b.use('metal', IRON);
  box(b, x, y, z + 0.01, 0.08, 0.2, 0.03, 0.008);
  tube(b, curve([[x, y - 0.05, z], [x, y + 0.02, z + 0.12], [x, y + 0.13, z + 0.2], [x, y + 0.1, z + 0.27]], 4), 0.012, 5);
  b.at({ x, y: y - 0.2, z: z + 0.27 }, () => lanternBody(site, 0.62));
  if (glow) site.spill(x, y, z + 1.35, [x, z + 0.27], glow);
}

/** Six-sided lantern with a glowing core. Origin at the bottom centre; about 0.5 m tall at scale 1. */
export function lanternBody(site: Site, s = 1): void {
  const { b } = site;
  site.glass({ s });
  b.at({ s }, () => {
    b.use('metal', IRON);
    lathe(b, [[0, 0], [0.07, 0], [0.105, 0.03], [0.105, 0.06], [0.08, 0.065]], { segments: 6, facets: true });
    lathe(b, [[0.13, 0.29], [0.185, 0.3], [0.185, 0.325], [0.09, 0.42], [0.04, 0.45], [0.035, 0.49], [0, 0.5]], { segments: 6, facets: true });
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      beam(b, [Math.sin(a) * 0.092, 0.05, Math.cos(a) * 0.092], [Math.sin(a) * 0.134, 0.31, Math.cos(a) * 0.134], 0.016, 0.016, { bevel: 0.003, ends: 'none' });
    }
    b.use('snow', '#eef3fb');
    lathe(b, [[0.19, 0.325], [0.205, 0.345], [0.18, 0.385], [0.1, 0.46], [0.045, 0.5], [0, 0.515]], { segments: 10, crease: 9 });
  });
}

/** Heart cut-out shape used as a small ornament on gables and benches. */
export function heart(b: Builder, x: number, y: number, z: number, size: number, color: string): void {
  b.use('paint', color);
  const outline = Array.from({ length: 16 }, (_, i) => {
    const t = (i / 16) * Math.PI * 2;
    return [
      (-16 * Math.sin(t) ** 3 * size) / 34,
      ((13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * size) / 34,
    ] as const;
  });
  b.at({ x, y, z }, () => extrude(b, outline, 0.04, 0.008));
}
