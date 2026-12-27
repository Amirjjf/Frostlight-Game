import type { Place, Warp } from '../kit/builder';
import { fbm2, noise2 } from '../kit/math';
import { arc, ball, beam, box, extrude, lathe, pad, wall, type Hole } from '../kit/shapes';
import { snowDome, snowPad } from '../kit/snow';
import { Wash } from '../kit/wash';
import { IRON, PAINT, STONE, TIMBER, WOOD } from '../palette';
import type { Site } from '../site';
import { bow, garland, ivy, swags } from './greenery';
import { hallSide, hallway } from './hallway';
import { archStones, doorUnit, heart, holeFor, lanternBody, wallLantern, windowUnit, type WindowStyle } from './openings';
import { houseLights, moodOf, pierLights, showOf, windowGlow, windowLights } from './houseLights';
import { chimney, coneRoof, dormer, GABLET, gableSteps, roof, RoofShape, steppedParapet, type RoofKind } from './roof';
import { shopWindow, type ShopKind } from './shop';
import { clockFace, hangingSign, type Pictogram } from './signs';
import { stud, timberGable, timberStorey, type TimberPattern } from './timber';

/** One building described as data. Metres; the front faces +Z at z = 0 and is centred on X. */
export interface HouseSpec {
  id: string;
  width: number;
  depth: number;
  /** Ground floor height, then one entry per upper storey. */
  ground: number;
  storeys: readonly number[];
  /** How far each upper storey steps out over the one below. */
  jetty: number;
  roof: RoofKind;
  /** Whether the gable or the eaves face the street. */
  front: 'gable' | 'eaves';
  pitch: number;
  roofColor: string;
  plaster: string;
  timber: string | null;
  pattern: TimberPattern;
  frame: string;
  shutters: string | null;
  trim: string;
  /** Windows per upper storey. */
  windows: number;
  arched?: boolean;
  flowers?: boolean;
  scallops?: boolean;
  base: 'shopLeft' | 'shopRight' | 'shopCentre' | 'home' | 'arcade' | 'gate' | 'passage';
  shop?: ShopKind;
  shopPaint?: string;
  door: string;
  /** The door really opens, with a hallway behind it. */
  opens?: boolean;
  awning?: readonly [string, string];
  sign?: Pictogram;
  /** Storey (1-based) that carries a bay window. */
  bay?: number;
  dormers?: number;
  /** Lights along the gables of the dormers of an eaves front. */
  gablets?: boolean;
  /** Thick snow down to the eaves, none of it has slid off yet. */
  snowed?: boolean;
  /** Leaves out the plain canopy of a home, because a porch of its own stands there. */
  porch?: boolean;
  /** Ground floor of bare stone under timbered storeys. */
  stone?: boolean;
  chimneys?: readonly { x: number; z: number; h: number; pots?: number }[];
  turret?: { side: -1 | 1; radius: number; top: number };
  garlands?: boolean;
  wreath?: boolean;
  /** Stone corners and cornices instead of a plain plaster edge. */
  grand?: boolean;
  /** Windows and framing on side walls that can be seen: -1 left, 1 right. */
  openSides?: readonly (-1 | 1)[];
  openBack?: boolean;
  /** Leaves the middle of one storey (and dormers above it) free for a clock or a tower. */
  blank?: { half: number; storey: number; dormers?: boolean };
  lean?: number;
  seed: number;
}

export interface HouseAnchors {
  /** Local X of the door and of the main shop window, and the height of the eaves. */
  doorX: number;
  shopX: number | null;
  eaves: number;
  top: number;
  front: number;
}

/** Open archway through houses that bridge a road. */
export const PASSAGE = { width: 4.4, height: 4.1, rise: 1.7 } as const;

/** Arched ground floor of the grand houses: equal bays with the door in the middle one, or just right of the middle. */
const arcadeBays = (s: HouseSpec) => Math.max(3, Math.round(s.width / 3));
const arcadeX = (s: HouseSpec, bay: number) => -s.width / 2 + 0.5 + ((s.width - 1) * (bay + 0.5)) / arcadeBays(s);

/** Height of the threshold above the street. */
export const raiseOf = (s: HouseSpec) => (s.base.startsWith('shop') ? 0.16 : 0.32);
/** Clear width of the doors of the shops. */
export const DOOR_WIDTH: Partial<Record<HouseSpec['base'], number>> = { shopLeft: 1.04, shopRight: 1.04, shopCentre: 1.12 };

/** Works out the plan without building anything, so that layout code and tests can use it. */
export function anchorsOf(s: HouseSpec): HouseAnchors {
  const eaves = s.ground + s.storeys.reduce((a, h) => a + h, 0);
  const front = s.jetty * s.storeys.length;
  const half = s.front === 'gable' ? s.width / 2 : (s.depth + front) / 2;
  const doorX = s.base === 'shopLeft' ? s.width / 2 - 1.05 : s.base === 'shopRight' ? -s.width / 2 + 1.05 : s.base === 'home' ? (s.seed % 2 ? 1 : -1) * s.width * 0.24 : s.base === 'arcade' ? arcadeX(s, Math.floor(arcadeBays(s) / 2)) : 0;
  const shopX = s.base === 'shopLeft' ? -0.85 : s.base === 'shopRight' ? 0.85 : s.base === 'shopCentre' ? s.width * 0.29 : null;
  return { doorX, shopX, eaves, top: eaves + half * s.pitch, front };
}

function crooked(s: HouseSpec, a: HouseAnchors): Warp {
  const lean = s.lean ?? 0.012;
  const phase = s.seed * 1.7;
  const leanX = Math.sin(phase), leanZ = Math.cos(phase * 1.3);
  const ridgeAlongZ = s.front === 'gable';
  const rise = a.top - a.eaves, halfDepth = s.depth / 2, spanWidth = s.width / 2 + 0.3;
  return (p) => {
    const y = Math.max(0, p.y);
    if (y === 0) return;
    if (y > a.eaves) {
      const up = (y - a.eaves) / rise;
      const span = ridgeAlongZ ? (p.z + halfDepth) / (halfDepth + 0.6) : p.x / spanWidth;
      p.y -= up * 0.28 * Math.max(0, 1 - span * span);
    }
    const low = Math.min(1, y / 2);
    p.x += lean * y * leanX + Math.sin(y * 0.55 + phase) * 0.03 * low;
    p.z += lean * 0.7 * y * leanZ + Math.sin(p.x * 0.6 + phase) * 0.025 * low;
  };
}

export function house(site: Site, s: HouseSpec, place: Place): HouseAnchors {
  const a = anchorsOf(s);
  const wash = new Wash(site.b, site.district === 'row' ? 1.7 : 2.9);
  site.b.part(s.id, () => {
    site.b.object(place, crooked(s, a), () => draw(site, s, a, wash));
    wash.apply();
  });
  const plan = site.data.doors.get(s.id);
  if (plan) plan.hall.object(place, crooked(s, a), () => plan.hall.at({ x: a.doorX, y: raiseOf(s) }, () => hallway(plan, DOOR_WIDTH[s.base] ?? 1.04, hallSide(a.doorX), s.seed)));
  return a;
}

const plasterShade = (seed: number, y0: number) => (x: number, y: number) =>
  (0.86 + 0.24 * fbm2(x * 0.9 + seed, y * 0.9, 51)) * (0.8 + 0.2 * Math.min(1, (y - y0) / 0.8 + 0.25));
const plasterBump = (seed: number) => (x: number, y: number) => (noise2(x * 1.1 + seed, y * 1.1, 52) - 0.5) * 0.028;

function draw(site: Site, s: HouseSpec, a: HouseAnchors, wash: Wash): void {
  const { b, dice } = site;
  const W = s.width, half = W / 2;
  const wallOptions = (y0: number, extra: object = {}) => ({ shade: plasterShade(s.seed, y0), bump: plasterBump(s.seed), ...extra });
  // Every house has its own habits: two kinds of rooms, one kind of Christmas in its windows.
  const rooms = [s.seed % 4, (s.seed + 1 + (s.seed % 2)) % 4], custom = (['arch', 'star', 'wreath'] as const)[Math.floor(s.seed / 2) % 3];
  const windowStyle = (w: number, h: number, extra: Partial<WindowStyle> = {}): WindowStyle => ({
    w, h, variant: rooms[dice.chance(0.7) ? 0 : 1], dressing: dice.chance(0.42) ? custom : null, frame: s.frame, wall: s.plaster, shutters: s.shutters, arched: s.arched,
    surround: s.grand ? 'stone' : s.timber ? 'none' : 'timber', panes: 1, ...extra,
  });

  // Some houses put lights round every window of the first floor, others round every second one, and some overflow with them.
  const mood = moodOf(s), show = showOf(s);

  // ---- ground floor
  const base = s.grand ? 0.55 : 0.38;
  const masonry = s.grand || s.stone || s.base === 'gate' || s.base === 'passage';
  const raise = raiseOf(s);
  const holes: Hole[] = [];
  const later: (() => void)[] = [];
  const addDoor = (x: number, w: number, h: number, extra: object = {}) => {
    holes.push(holeFor(x, raise, w, h));
    later.push(() => b.at({ x, y: raise }, () => {
      doorUnit(site, { w, h, color: s.door, wall: s.plaster, raise, ...extra, ...(s.opens ? { wreath: true, opens: { id: s.id, side: hallSide(a.doorX) } } : {}) });
      // Whoever stands at a door has its lights right in front of them.
      if (!s.grand && s.base !== 'home') windowLights(site, w + 0.04, h - 0.02, 0, 0, [mood[1], mood[0], mood[2]], wash);
    }));
  };
  const addShop = (x: number, w: number) => {
    const h = Math.min(s.ground - 0.12, 2.95);
    holes.push({ x0: x - w / 2, x1: x + w / 2, y0: 0.5, y1: h - 0.42 });
    later.push(() => b.at({ x }, () => shopWindow(site, { w, h, paint: s.shopPaint ?? PAINT.green, kind: s.shop ?? 'bakery', awning: s.awning ?? null, garland: s.garlands, lights: s.grand ? undefined : mood })));
  };
  const doorH = 2.12;
  if (s.base === 'shopLeft' || s.base === 'shopRight') {
    addShop(a.shopX!, W - 2.95);
    addDoor(a.doorX, DOOR_WIDTH[s.base]!, doorH, { glazed: true, variant: 1, wreath: s.wreath });
  } else if (s.base === 'shopCentre') {
    const w = W / 2 - 1.35;
    addShop(-half + w / 2 + 0.42, w);
    addShop(half - w / 2 - 0.42, w);
    addDoor(0, DOOR_WIDTH[s.base]!, doorH, { glazed: true, variant: 2, wreath: s.wreath });
  } else if (s.base === 'home') {
    addDoor(a.doorX, 1.06, doorH, { canopy: !s.porch, wreath: s.wreath ?? true, lantern: true, arched: s.arched });
    const free = W / 2 + Math.abs(a.doorX) - 0.9;
    const count = free > 3.6 ? 2 : 1;
    const dir = -Math.sign(a.doorX);
    for (let i = 0; i < count; i++) {
      const x = a.doorX + dir * (0.9 + (free * (i + 0.5)) / count);
      holes.push(holeFor(x, 1.0, 1.1, 1.35));
      later.push(() => b.at({ x, y: 1.0 }, () => {
        windowUnit(site, windowStyle(1.1, 1.35, { flowers: true, surround: s.grand ? 'stone' : 'timber' }));
        if (!s.grand) windowLights(site, 1.1, 1.35, 0, s.shutters ? 0.03 : 0, [mood[0], mood[2]], wash);
      }));
    }
  } else if (s.base === 'arcade') {
    const bays = arcadeBays(s);
    for (let i = 0; i < bays; i++) {
      const x = arcadeX(s, i);
      const isDoor = i === Math.floor(bays / 2);
      const w = Math.min(1.75, W / bays - 0.95), h = s.ground - 1.0;
      if (isDoor) addDoor(x, w, h, { arched: true, raise, wreath: true, portal: s.grand, lantern: s.grand ? { intensity: 20, range: 11 } : true });
      else {
        holes.push(holeFor(x, 0.75, w, h - 0.45));
        later.push(() => b.at({ x, y: 0.75 }, () => windowUnit(site, windowStyle(w, h - 0.45, { arched: true, surround: 'stone', panes: 2, shutters: null }))));
      }
    }
  } else if (s.base === 'passage') {
    const { width, height, rise } = PASSAGE;
    holes.push(holeFor(0, 0, width, height));
    for (const side of [-1, 1]) {
      const x = side * (width / 2 + (half - width / 2) / 2 + 0.2);
      holes.push(holeFor(x, 1.15, 1.05, 1.7));
      later.push(() => b.at({ x, y: 1.15 }, () => windowUnit(site, windowStyle(1.05, 1.7, { arched: true, flowers: true, surround: 'stone', shutters: null }))));
      later.push(() => wallLantern(site, side * (width / 2 + 0.72), 2.55, 0.06));
    }
    later.push(() => {
      archLining(site, width, height, rise, s.depth);
      archFace(site, width, height, rise);
      garland(site, arc(0, height - rise, width / 2 + 0.12, 0, Math.PI, 18, rise + 0.12).map(([x, y]) => [x, y, 0.2] as const), { radius: 0.11, every: 0.34 });
      bow(b, 0, height + 0.1, 0.36, 0.46);
      // A lantern under the vault draws the eye through.
      b.use('metal', IRON);
      box(b, 0, height - 0.3, -s.depth / 2, 0.025, 0.6, 0.025, 0.004);
      b.at({ y: height - 1.25, z: -s.depth / 2, s: 1.4 }, () => lanternBody(site));
      site.lamp(0, height - 0.9, -s.depth / 2, 26, 10);
    });
  } else gateway(site, s, holes, later);

  b.use(masonry ? 'stone' : 'plaster', masonry ? STONE.warm : s.plaster);
  wall(b, -half, half, 0, s.ground, wallOptions(0, { holes, cell: 0.5 }));
  plinth(site, s, holes, base);
  if (s.timber && !masonry) {
    for (const x of [-half + 0.1, half - 0.1]) stud(b, dice, x, base, x, s.ground - 0.1, 0.19, s.timber);
    if (s.base === 'home') homeFraming(site, s, holes, base);
  }
  if (s.grand) {
    for (const side of [-1, 1]) quoins(site, side * half, 0, a.eaves, side);
  }

  // ---- upper storeys
  let y0 = s.ground;
  s.storeys.forEach((h, index) => {
    const floor = index + 1;
    const z = s.jetty * floor;
    const y1 = y0 + h;
    const openings: Hole[] = [], taken: [number, number][] = [];
    const ww = s.grand ? 1.15 : Math.min(1.02, W / s.windows - 0.75), wh = Math.min(h - 1.12, s.grand ? 1.8 : 1.42);
    const sill = y0 + (s.grand ? 0.75 : 0.82);
    b.at({ z }, () => {
      if (s.jetty > 0.05) overhang(site, s, y0);
      for (let i = 0; i < s.windows; i++) {
        const x = -half + (W * (i + 0.5)) / s.windows + (s.windows > 1 && !s.grand ? dice.spread(0.07) : 0);
        if (s.blank?.storey === floor && Math.abs(x) < s.blank.half) continue;
        const bay = s.bay === floor && i === Math.floor((s.windows - 1) / 2);
        if (bay) {
          bayWindow(site, s, x, y0, h);
          taken.push([x - 1.2, x + 1.2]);
          continue;
        }
        if (s.turret && Math.sign(x) === s.turret.side && Math.abs(x) > half - s.turret.radius - 0.3) continue;
        openings.push(holeFor(x, sill, ww, wh));
        // Upper rooms keep quiet hours; the middle of the first floor of a grand house is its best room.
        const middle = Math.abs(x) < (W / s.windows) * 0.8, closed = !!s.shutters && !(s.flowers && floor === 1) && dice.chance(floor > 1 ? 0.34 : 0.14);
        b.at({ x, y: sill }, () => windowUnit(site, windowStyle(ww, wh, {
          flowers: s.flowers && floor === 1, arched: s.arched && (s.grand ? floor === 1 : true), closed, hood: s.grand && floor === 1 && (middle || i % 2 === s.seed % 2), ...(closed ? { dressing: null } : {}),
        })));
        const wings = s.shutters && !closed ? ww / 2 + 0.52 : ww / 2 + (s.grand ? 0.3 : 0.2);
        taken.push([x - wings, x + wings]);
        if (show.level === 2 || (show.level === 1 && floor === 1 && (s.seed % 3 !== 1 || i % 2 === 0))) b.at({ x, y: sill }, () => windowGlow(site, ww, wh, s.arched && (!s.grand || floor === 1) ? ww * 0.42 : 0, s.shutters && !closed ? 0.03 : 0, show, wash));
      }
      if (show.level === 2) {
        if (s.turret) taken.push([s.turret.side * half - s.turret.radius - 0.4, s.turret.side * half + s.turret.radius + 0.4]);
        pierLights(site, W, y0, y1, taken, show, wash);
      }
      b.use('plaster', s.plaster);
      wall(b, -half, half, y0, y1, wallOptions(y0, { holes: openings }));
      if (s.timber) timberStorey(b, dice, -half, half, y0, y1, openings, s.pattern, s.timber);
      if (s.grand) cornice(site, W, y0, 0.14);
    });
    y0 = y1;
  });

  sideWalls(site, s, a);

  // ---- roof
  const top = s.front === 'gable' ? gableRoof(site, s, a, windowStyle) : eavesRoof(site, s, a);
  for (const c of s.chimneys ?? []) {
    const [across, along] = onRoof(s, a, c.x, c.z);
    chimney(site, c.x, a.eaves + top.height(across, along) - 0.1, c.z, c.h, 0.68, 0.54, c.pots ?? 1);
  }
  if (s.turret) turret(site, s, a);
  houseLights(site, s, a, top, s.roof === 'stepped' && s.front === 'gable' ? gableSteps(top) : null, wash);

  for (const place of later) place();
  if (s.sign) {
    const x = a.shopX === null ? -Math.sign(a.doorX || 1) * (half - 0.4) : a.doorX + (a.doorX > 0 ? -0.78 : 0.78);
    const y = s.ground + 0.42;
    b.at({ x, y, z: a.front > 0 ? s.jetty : 0 }, () => hangingSign(site, s.sign!, s.shopPaint ?? PAINT.pine));
  }
  if (s.garlands && s.storeys.length) {
    const z = s.jetty + 0.12;
    if (a.shopX !== null && s.base !== 'shopCentre') {
      // The shop has swags of its own and its cornice would hide these, so they only span the rest of the wall.
      const side = -Math.sign(a.shopX), from = half - 0.15, to = from - 1.8;
      if (!s.awning || s.grand) swags(site, Math.min(side * from, side * to), Math.max(side * from, side * to), s.ground + 0.12, z, 1, 0.3);
    } else if (!s.awning || s.grand) swags(site, -half + 0.15, half - 0.15, s.ground + 0.12, z, Math.max(3, Math.round(W / 1.7)), 0.3);
  }
}

/** Posts beside the openings, a rail at sill height and braces in the free fields of a timbered ground floor. */
function homeFraming(site: Site, s: HouseSpec, holes: readonly Hole[], base: number): void {
  const { b, dice } = site;
  const half = s.width / 2, top = s.ground - 0.1;
  const edges = [-half + 0.2, ...[...holes].sort((p, q) => p.x0 - q.x0).flatMap((h) => [h.x0 - 0.26, h.x1 + 0.26]), half - 0.2];
  for (let i = 0; i < edges.length; i += 2) {
    const x0 = edges[i], x1 = edges[i + 1], w = x1 - x0;
    if (w < 0.25) continue;
    if (i > 0) stud(b, dice, x0, base, x0, top, 0.15, s.timber!);
    if (i < edges.length - 2) stud(b, dice, x1, base, x1, top, 0.15, s.timber!);
    const y = base + (top - base) * 0.44;
    stud(b, dice, x0, y, x1, y + 0.001, 0.13, s.timber!);
    if (w > 0.6) stud(b, dice, x0 + 0.05, base + 0.08, x1 - 0.05, y - 0.06, 0.11, s.timber!, 0.05);
  }
  stud(b, dice, -half + 0.1, top, half - 0.1, top + 0.001, 0.16, s.timber!);
}

/** Iron grille of a cellar or pantry, with a little snow on its ledge. */
function vent(site: Site, x: number, y: number, w = 0.42, h = 0.3): void {
  const { b } = site;
  b.at({ x, y }, () => {
    b.use('paint', '#1c1c26');
    pad(b, 0, 0, w, h, -0.02, 0.012, 0.004);
    b.use('stone', STONE.light, 0.95);
    for (const side of [-1, 1]) {
      box(b, side * (w / 2 + 0.04), 0, 0.015, 0.09, h + 0.16, 0.08, 0.016);
      box(b, 0, side * (h / 2 + 0.04), 0.02, w, 0.09, 0.09, 0.016);
    }
    b.use('metal', IRON);
    for (let i = 0; i < 4; i++) box(b, -w * 0.36 + (w * 0.72 * i) / 3, 0, 0.028, 0.022, h, 0.022, 0.005);
    b.at({ y: -h / 2 + 0.005, z: 0.04 }, () => snowPad(b, w * 0.9, 0.06, 0.05, { step: 0.2, seed: x }));
  });
}

/** Position on the roof for a point of the house: across the ridge and along it. */
const onRoof = (s: HouseSpec, a: HouseAnchors, x: number, z: number): readonly [number, number] =>
  s.front === 'gable' ? [x, z] : [(a.front - s.depth) / 2 - z, x];

function plinth(site: Site, s: HouseSpec, holes: readonly Hole[], height: number): void {
  const { b, dice } = site;
  const half = s.width / 2;
  // Uneven blocks, left out wherever an opening reaches the ground.
  for (let x = -half - 0.04; x < half; ) {
    const w = Math.min(dice.range(0.4, 0.78), half + 0.04 - x);
    const cx = x + w / 2;
    if (!holes.some((h) => h.y0 < height && cx + w / 2 > h.x0 - 0.05 && cx - w / 2 < h.x1 + 0.05)) {
      b.use('stone', STONE.grey, dice.range(0.82, 1.15));
      pad(b, cx, height / 2, w - 0.012, height + dice.spread(0.03), -0.05, 0.12, 0.03);
    }
    x += w;
  }
}

function quoins(site: Site, x: number, y0: number, y1: number, side: number): void {
  const { b } = site;
  let i = 0;
  for (let y = y0; y < y1 - 0.1; i++) {
    const h = Math.min(0.42, y1 - y);
    const w = i % 2 ? 0.42 : 0.62;
    b.use('stone', STONE.light, 0.88 + ((i * 5) % 7) * 0.03);
    box(b, x - side * (w / 2 - 0.05), y + h / 2, 0.0, w, h - 0.014, 0.14, 0.025, 1, 'flat');
    y += h;
  }
}

function cornice(site: Site, w: number, y: number, reach: number): void {
  const { b } = site;
  b.use('stone', STONE.light);
  box(b, 0, y - 0.05, reach / 2, w + 0.16, 0.14, reach + 0.1, 0.03, 6);
  b.use('stone', STONE.light, 0.9);
  box(b, 0, y + 0.06, reach / 2 + 0.05, w + 0.26, 0.09, reach + 0.18, 0.025, 6);
  b.at({ y: y + 0.1, z: reach / 2 + 0.06 }, () => snowPad(b, w + 0.22, reach + 0.12, 0.1, { step: 0.4, seed: y, over: 0.03 }));
}

/** Joist ends and corner brackets below a projecting storey. */
function overhang(site: Site, s: HouseSpec, y: number): void {
  const { b, dice } = site;
  const half = s.width / 2, j = s.jetty;
  const color = s.timber ?? TIMBER.dark;
  b.use('planks', WOOD.old, 0.7);
  box(b, 0, y - 0.03, -j / 2, s.width, 0.05, j + 0.02, 0.008, 4);
  const count = Math.round(s.width / 0.62);
  for (let i = 0; i <= count; i++) {
    const x = -half + 0.1 + ((s.width - 0.2) * i) / count;
    b.use('timber', color, dice.range(0.85, 1.2));
    beam(b, [x, y - 0.12, -j - 0.05], [x, y - 0.12, 0.075], 0.13, 0.15, { bevel: 0.022 });
  }
  for (const x of [-half + 0.1, half - 0.1]) {
    b.use('timber', color);
    beam(b, [x, y - 0.72, -j + 0.04], [x, y - 0.18, -0.02], 0.13, 0.14, { bend: -0.08, seg: 5, up: [0, 1, 0], bevel: 0.02 });
  }
}

/** Three-sided bay with its own small roof and a carved foot. Origin on the storey's wall. */
function bayWindow(site: Site, s: HouseSpec, x: number, y0: number, h: number): void {
  const { b, dice } = site;
  const r = 1.02, oval = 0.82;
  const turn = { segments: 3, from: -Math.PI / 2, to: Math.PI / 2, facets: true, oval };
  const paint = s.shopPaint ?? s.trim;
  const sill = 0.78, top = h - 0.34;
  b.at({ x, y: y0 }, () => {
    b.use('paint', paint);
    // The carved foot is round; only the box above it has corners.
    lathe(b, [[0.07, -0.66], [0.13, -0.6], [0.17, -0.5], [0.3, -0.4], [0.35, -0.34], [0.38, -0.24], [0.66, -0.12], [0.78, -0.08], [0.82, 0], [r - 0.1, 0.03]], { segments: 18, from: -Math.PI / 2, to: Math.PI / 2, oval, crease: 0.7 });
    lathe(b, [[r - 0.16, 0.02], [r + 0.02, 0.02], [r + 0.02, 0.12], [r, 0.12], [r, sill - 0.06], [r + 0.07, sill - 0.06], [r + 0.07, sill + 0.02], [r - 0.06, sill + 0.02]], turn);
    b.use('paint', PAINT.gold, 0.85);
    ball(b, 0, -0.66, 0.06, 0.09, 8, 5);
    b.use('paint', paint, 0.94);
    lathe(b, [[r - 0.05, top - 0.04], [r + 0.02, top - 0.04], [r + 0.02, top + 0.16], [r + 0.13, top + 0.24], [r + 0.13, top + 0.3]], turn);
    const wh = top - sill;
    for (let i = 0; i < 3; i++) {
      const angle = -Math.PI / 3 + (i * Math.PI) / 3;
      const d = r * Math.cos(Math.PI / 6);
      const nx = Math.sin(angle), nz = Math.cos(angle) / oval;
      b.at({ x: Math.sin(angle) * d, y: sill, z: Math.cos(angle) * d * oval, ry: Math.atan2(nx, nz) }, () => {
        windowUnit(site, { w: i === 1 ? 0.98 : 0.84, h: wh, variant: dice.int(0, 3), frame: s.frame, wall: s.plaster, applied: true, plain: true, panes: 1 });
        b.use('paint', paint, 1.2);
        box(b, 0, -sill * 0.52, 0.0, 0.66, sill * 0.52, 0.04, 0.016);
        b.at({ y: 0.02, z: 0.06 }, () => snowPad(b, 0.9, 0.12, 0.08, { step: 0.25, seed: i, over: 0.03 }));
      });
    }
    b.use('paint', paint, 1.05);
    for (let i = 0; i < 4; i++) {
      const angle = -Math.PI / 2 + (i * Math.PI) / 3;
      const px = Math.sin(angle) * r * 0.985, pz = Math.cos(angle) * r * 0.985 * oval;
      beam(b, [px, sill, Math.max(0.03, pz)], [px, top, Math.max(0.03, pz)], 0.1, 0.1, { bevel: 0.02, up: [0, 0, 1] });
    }
    // Snow-laden tent roof.
    b.use('snow', '#eef3fb');
    lathe(b, [[r + 0.1, top + 0.24], [r + 0.2, top + 0.27], [r + 0.21, top + 0.36], [r + 0.08, top + 0.5], [r * 0.6, top + 0.78], [r * 0.2, top + 0.98], [0, top + 1.02]], { segments: 14, from: -Math.PI / 2, to: Math.PI / 2, oval, crease: 9 });
  });
  for (const side of [-1, 0, 1]) site.icicle(x + side * 0.6, y0 + top + 0.26, side ? 0.72 : 1.0, dice.range(0.12, 0.3), 0.024);
}

function sideWalls(site: Site, s: HouseSpec, a: HouseAnchors): void {
  const { b, dice } = site;
  const half = s.width / 2;
  const gables = s.front === 'eaves';
  const shape = new RoofShape(roofSpec(s, a));
  for (const side of [-1, 1] as const) {
    const open = s.openSides?.includes(side) ?? false;
    b.at({ x: side * half, ry: (side * Math.PI) / 2 }, () => {
      const span = (front: number) => (side > 0 ? [-front, s.depth] : [-s.depth, front]) as [number, number];
      const levels = [s.ground, ...s.storeys];
      let y = 0;
      levels.forEach((h, i) => {
        const [x0, x1] = span(s.jetty * i);
        const holes: Hole[] = [];
        if (open && (i > 0 || s.grand)) {
          const w = s.grand ? 1.1 : 0.9, tall = s.grand ? (i ? 1.75 : 2.1) : 1.2, sill = y + (s.grand && !i ? 1.05 : 0.82);
          for (const t of s.grand ? [0.2, 0.5, 0.8] : [0.3, 0.7]) {
            const x = x0 + (x1 - x0) * t;
            holes.push(holeFor(x, sill, w, tall));
            b.at({ x, y: sill }, () => windowUnit(site, {
              w, h: tall, variant: dice.int(0, 3), frame: s.frame, wall: s.plaster, panes: 1, arched: s.grand && i < 2, flowers: s.grand && !i,
              surround: s.grand ? 'stone' : s.timber ? 'none' : 'timber', shutters: s.timber ? null : s.shutters,
            }));
          }
        }
        if (open && s.grand && i > 0) b.at({ x: (x0 + x1) / 2 }, () => cornice(site, x1 - x0, y, 0.14));
        const stone = !i && (s.grand || s.stone || s.base === 'passage' || s.base === 'gate');
        b.use(stone ? 'stone' : 'plaster', stone ? STONE.warm : s.plaster, 0.96);
        if (!i) {
          // Even a narrow gap between two houses is somebody's wall.
          const near = (d: number) => (side > 0 ? x0 + d : x1 - d);
          b.at({ x: near(1.3), y: 0.1, z: 0.02 }, () => ivy(b, dice, 1.7, h * dice.range(0.8, 1.15), 0.8));
          if (open) b.at({ x: near(5.6), y: 0.1, z: 0.02 }, () => ivy(b, dice, 1.5, h * 0.8, 0.8));
          vent(site, near(2.75), 0.95);
          if (open && !s.grand) wallLantern(site, near(3.5), 2.35, 0.02);
          b.use(stone ? 'stone' : 'plaster', stone ? STONE.warm : s.plaster, 0.96);
        }
        wall(b, x0, x1, y, y + h, { cell: open ? 0.6 : 0.9, holes, shade: plasterShade(s.seed + 3, i ? -9 : 0), bump: plasterBump(s.seed + side) });
        if (s.timber && i > 0) {
          if (open) timberStorey(b, dice, x0, x1, y, y + h, holes, s.pattern, s.timber);
          else {
            // Neighbours hide all but the front of this wall, so only the first bays are framed.
            stud(b, dice, x0, y + 0.09, x1, y + 0.09, 0.18, s.timber);
            stud(b, dice, x0, y + h - 0.07, x1, y + h - 0.07, 0.16, s.timber);
            const at = (d: number) => (side > 0 ? x0 + d : x1 - d);
            for (const d of [0.1, 1.5, 2.9]) stud(b, dice, at(d), y + 0.18, at(d), y + h - 0.15, 0.17, s.timber);
            stud(b, dice, at(0.2), y + 0.2, at(1.4), y + h - 0.2, 0.13, s.timber);
            stud(b, dice, at(1.6), y + h * 0.52, at(2.8), y + h * 0.52 + 0.001, 0.12, s.timber);
          }
        }
        y += h;
      });
      b.use('stone', STONE.grey);
      const [x0, x1] = span(0);
      box(b, (x0 + x1) / 2, 0.19, 0.02, x1 - x0, 0.42, 0.12, 0.03, 5);
      if (gables) {
        // The side walls carry the gable triangle under a street-facing slope.
        const mid = ((s.depth - a.front) / 2) * side;
        const top = (x: number) => a.eaves + shape.height(x - mid, side > 0 ? shape.zFront - 0.3 : shape.zBack + 0.3) - 0.1;
        b.use('plaster', s.plaster, 0.96);
        const [g0, g1] = span(a.front);
        wall(b, g0, g1, a.eaves, a.top, { top, lines: [mid], cell: 0.8, shade: plasterShade(s.seed, -9) });
        const hole = open || s.width > 6 ? holeFor(mid, a.eaves + 0.7, 0.8, 1.05) : null;
        if (hole) b.at({ x: mid, y: a.eaves + 0.7 }, () => windowUnit(site, { w: 0.8, h: 1.05, variant: dice.int(0, 3), frame: s.frame, wall: s.plaster, applied: true }));
        if (s.timber) b.at({ x: mid }, () => timberGable(b, dice, shape.spec.half, a.eaves, (x) => top(x + mid), hole && { ...hole, x0: -0.4, x1: 0.4 }, s.timber!));
      }
    });
  }
  // Back wall, plain unless a courtyard looks at it.
  b.at({ z: -s.depth, ry: Math.PI }, () => {
    const holes: Hole[] = [];
    if (s.openBack) {
      let y = 0;
      [s.ground, ...s.storeys].forEach((h, i) => {
        const passage = s.base === 'passage';
        if (passage && !i) {
          const { width, height, rise } = PASSAGE;
          holes.push(holeFor(0, 0, width, height));
          archFace(site, width, height, rise);
        }
        for (const x of i ? [-half * 0.5, half * 0.45] : passage ? [-half * 0.72, half * 0.72] : [half * 0.4]) {
          holes.push(holeFor(x, y + 1, 0.95, 1.25));
          b.at({ x, y: y + 1 }, () => windowUnit(site, { w: 0.95, h: 1.25, variant: dice.int(0, 3), frame: s.frame, wall: s.plaster, surround: 'timber', shutters: s.shutters }));
        }
        y += h;
      });
    }
    b.use('plaster', s.plaster, 0.94);
    wall(b, -half, half, 0, a.eaves, { cell: s.openBack ? 0.7 : 1.6, holes, shade: plasterShade(s.seed + 5, 0) });
    if (!gables) wall(b, -half, half, a.eaves, a.top, { top: (x) => a.eaves + shape.height(x, shape.zBack + 0.25) - 0.1, lines: [0], cell: 1.2 });
    if (s.timber && s.openBack) {
      let y = s.ground;
      for (const h of s.storeys) {
        timberStorey(b, dice, -half, half, y, y + h, holes.filter((o) => o.y0 > y && o.y0 < y + h), s.pattern, s.timber);
        y += h;
      }
    }
  });
}

function roofSpec(s: HouseSpec, a: HouseAnchors) {
  const gable = s.front === 'gable';
  return {
    kind: s.roof,
    half: gable ? s.width / 2 : (s.depth + a.front) / 2,
    front: gable ? a.front : s.width / 2,
    back: gable ? -s.depth : -s.width / 2,
    pitch: s.pitch,
    over: gable ? 0.3 : 0.5,
    frontOver: gable ? (s.roof === 'stepped' ? 0 : 0.5) : 0.25,
    color: s.roofColor,
    trim: s.trim,
    scallops: s.scallops,
    // Plaza roofs are never seen from close by, so they skip single tiles.
    detail: s.grand ? 0.9 : 1,
    seed: s.seed,
    icicleSides: gable ? [] : [-1],
    skylights: s.roof === 'mansard' || s.snowed ? 0 : s.grand ? 1 : 2,
    whole: s.snowed,
    snow: s.snowed ? 0.36 : undefined,
  } as const;
}

function gableRoof(site: Site, s: HouseSpec, a: HouseAnchors, style: (w: number, h: number, extra?: Partial<WindowStyle>) => WindowStyle): RoofShape {
  const { b, dice } = site;
  const half = s.width / 2;
  const q = half * 0.34, back = 1.9 / s.pitch;
  const dormers = Array.from({ length: s.dormers ?? 0 }, (_, i) => ({ side: i % 2 ? -1 : 1, z: a.front - 2.4 - Math.floor(i / 2) * 2.8 - (i % 2) * 0.8 }));
  const shape = new RoofShape({ ...roofSpec(s, a), obstacles: [...stacks(s, a), ...dormers.map((d) => ({ x: d.side * (half - q - back * 0.6), z: d.z, r: 0.85, h: 0.16 }))] });
  b.at({ y: a.eaves }, () => roof(site, shape));
  const w = Math.min(1.0, half * 0.34), h = Math.min(1.35, shape.rise * 0.32);
  const hole = holeFor(0, a.eaves + 0.72, w, h);
  b.at({ z: a.front }, () => {
    let top = (x: number) => a.eaves + shape.height(x, a.front) - 0.08;
    if (s.roof === 'stepped') {
      let steps: (x: number) => number = () => 0;
      b.at({ y: a.eaves }, () => { steps = steppedParapet(site, shape, 0, s.plaster); });
      top = (x) => a.eaves + steps(x);
      const xs: number[] = [];
      let last = steps(0);
      for (let x = 0; x < half + 0.1; x += 0.002) {
        const now = steps(x);
        if (now !== last) xs.push(x - 0.003, x, -x + 0.003, -x);
        last = now;
      }
      b.use('plaster', s.plaster);
      wall(b, -half - 0.12, half + 0.12, a.eaves - 0.02, a.eaves + steps(0), { top, lines: xs, holes: [hole], shade: plasterShade(s.seed, -9), bump: plasterBump(s.seed) });
      cornice(site, s.width + 0.1, a.eaves, 0.12);
    } else {
      b.use('plaster', s.plaster);
      wall(b, -half, half, a.eaves, a.top, { top, lines: [0], holes: [hole], shade: plasterShade(s.seed, -9), bump: plasterBump(s.seed), cell: 0.5 });
      if (s.timber) timberGable(b, dice, half, a.eaves, top, hole, s.timber);
      else if (shape.rise > 3) heart(b, 0, hole.y1 + shape.rise * 0.2, 0.03, 0.42, s.trim);
    }
    b.at({ y: hole.y0 }, () => windowUnit(site, style(w, h, { shutters: s.timber ? null : s.shutters, flowers: false, surround: s.grand || s.roof === 'stepped' ? 'stone' : 'timber' })));
    if (s.roof === 'stepped' && shape.rise > 3.4) roundWindow(site, 0, a.eaves + shape.rise * 0.72, 0.34);
    if (s.roof === 'gable') {
      // Hoist beam or finial below the ridge.
      b.use('timber', TIMBER.dark);
      const y = a.eaves + shape.rise;
      b.at({ y: y + 0.02, z: 0.5 }, () => {
        lathe(b, [[0.05, -0.62], [0.08, -0.52], [0.045, -0.44], [0.045, 0.3], [0.07, 0.34], [0.03, 0.4], [0.022, 0.52]], { segments: 12, crease: 0.9 });
        b.use('paint', PAINT.gold, 0.9);
        ball(b, 0, 0.58, 0, 0.075, 14, 9);
        b.at({ y: 0.61 }, () => snowDome(b, 0.055, 0.06, s.seed, 10, 0.01));
      });
      if (s.garlands) bow(b, 0, y - 0.72, 0.62, 0.34);
    }
  });
  dormers.forEach(({ side, z }, i) => {
    b.at({ x: side * (half - q), y: a.eaves + shape.at(q) + 0.27, z, ry: (side * Math.PI) / 2 }, () =>
      dormer(site, 0.95, 1.15, back, { wall: s.plaster, frame: s.frame, roof: s.roofColor, trim: s.trim, variant: i, detail: 0.6, seed: s.seed + i }));
  });
  return shape;
}

/** Chimneys as obstacles that dam the snow. */
const stacks = (s: HouseSpec, a: HouseAnchors) => (s.chimneys ?? []).map((c) => {
  const [x, z] = onRoof(s, a, c.x, c.z);
  return { x, z, r: 0.75, h: 0.26, warm: true };
});

function eavesRoof(site: Site, s: HouseSpec, a: HouseAnchors): RoofShape {
  const { b } = site;
  const spec = roofSpec(s, a);
  const mid = (a.front - s.depth) / 2;
  const { half } = spec;
  const mansard = s.roof === 'mansard';
  const q = s.gablets ? -GABLET.out : mansard ? half * 0.05 : half * 0.24, back = s.gablets ? GABLET.out + 2.6 / s.pitch : mansard ? 1.7 : 2.0 / s.pitch;
  const count = s.dormers ?? 0;
  const dormers = Array.from({ length: count }, (_, i) => -s.width / 2 + (s.width * (i + 0.5)) / count).filter((x) => !(s.blank?.dormers && Math.abs(x) < s.blank.half));
  // The ridge runs along X here: the front slope is the roof's own -X side.
  const shape = new RoofShape({ ...spec, obstacles: [...stacks(s, a), ...(mansard ? [] : dormers.map((x) => ({ x: -(half - q - back * 0.6), z: x, r: 0.9, h: 0.16 })))] });
  b.at({ y: a.eaves, z: mid, ry: Math.PI / 2 }, () => roof(site, shape));
  if (s.gablets) dormers.forEach((x, i) => {
    b.at({ x, y: a.eaves + GABLET.y, z: a.front + GABLET.out }, () => {
      dormer(site, GABLET.w, GABLET.h, back, { wall: s.plaster, frame: s.frame, roof: s.roofColor, trim: s.trim, variant: i + 1, detail: 1, seed: s.seed + i * 3, sill: GABLET.sill });
      b.use('timber', s.trim);
      box(b, 0, -GABLET.sill, -0.16, GABLET.w + 0.42, 0.12, 0.42, 0.02);
      for (const side of [-1, 1]) beam(b, [side * 0.7, -GABLET.sill - 0.52, -GABLET.out + 0.04], [side * 0.7, -GABLET.sill - 0.04, -0.06], 0.11, 0.11);
    });
  });
  else dormers.forEach((x, i) => {
    // Raised so that the sill rests on the snow instead of drowning in it.
    b.at({ x, y: a.eaves + shape.at(q) + 0.27, z: mid + half - q }, () =>
      dormer(site, mansard ? 1.1 : 1.05, mansard ? 1.35 : 1.2, back, { wall: s.plaster, frame: s.frame, roof: s.roofColor, trim: s.trim, variant: i + 1, detail: 1, seed: s.seed + i * 3 }));
  });
  return shape;
}

export function roundWindow(site: Site, x: number, y: number, r: number): void {
  const { b } = site;
  b.at({ x, y, z: 0.03 }, () => {
    b.use('window/2');
    const c = b.v(0, 0, 0, 0, 0, 1, 0.5, 0.5);
    const rim = arc(0, 0, r, 0, Math.PI * 2, 18).map(([px, py]) => b.v(px, py, 0, 0, 0, 1, 0.5 + px / r / 2, 0.5 + py / r / 2));
    for (let i = 0; i < 18; i++) b.tri(c, rim[i], rim[i + 1]);
    b.use('stone', STONE.light);
    b.at({ rx: Math.PI / 2 }, () => lathe(b, [[r + 0.13, -0.05], [r + 0.13, 0.05], [r - 0.03, 0.05]], { segments: 18 }));
    b.use('paint', PAINT.cream);
    box(b, 0, 0, 0.02, r * 2, 0.045, 0.05, 0.008);
    box(b, 0, 0, 0.022, 0.045, r * 2, 0.05, 0.008);
    b.at({ y: r + 0.11 }, () => snowPad(b, r * 1.3, 0.1, 0.08, { step: 0.15, drift: (px) => -px * px * 0.9 }));
  });
}

/** Round corner tower on a carved foot, with narrow windows and a cone roof. */
function turret(site: Site, s: HouseSpec, a: HouseAnchors): void {
  const { b, dice } = site;
  const { side, radius: r } = s.turret!;
  const y0 = s.ground + 0.1, y1 = a.eaves + s.turret!.top;
  b.at({ x: side * (s.width / 2 - 0.25), z: a.front - 0.25 }, () => {
    b.use('stone', STONE.light);
    lathe(b, [[0.1, y0 - 1.15], [0.24, y0 - 1.05], [0.3, y0 - 0.8], [r * 0.62, y0 - 0.42], [r * 0.66, y0 - 0.36], [r * 0.94, y0 - 0.08], [r + 0.08, y0], [r + 0.08, y0 + 0.14], [r, y0 + 0.16]], { segments: 18, crease: 0.5 });
    b.use('plaster', s.plaster, 1.04);
    const rows: [number, number][] = [];
    for (let y = y0 + 0.16; y < y1; y += 0.7) rows.push([r, y]);
    rows.push([r, y1]);
    lathe(b, rows, { segments: 22, grainUp: false });
    let y = y0;
    s.storeys.forEach((h, i) => {
      if (i > 0) {
        b.use('stone', STONE.light);
        lathe(b, [[r, y - 0.06], [r + 0.07, y - 0.05], [r + 0.07, y + 0.05], [r, y + 0.07]], { segments: 18 });
      }
      ring(y + 0.85, 1.25, i);
      y += h;
    });
    if (s.turret!.top > 1.4) {
      b.use('stone', STONE.light);
      lathe(b, [[r, y - 0.06], [r + 0.07, y - 0.05], [r + 0.07, y + 0.05], [r, y + 0.07]], { segments: 18 });
      ring(y + 0.45, Math.min(1.1, s.turret!.top - 0.75), 7);
    }
    function ring(at: number, h: number, seed: number) {
      for (const k of [-1, 0, 1]) {
        const angle = side * 0.55 + k * 0.95 + seed * 0.04;
        b.at({ x: Math.sin(angle) * (r - 0.02), y: at, z: Math.cos(angle) * (r - 0.02), ry: angle }, () =>
          windowUnit(site, { w: 0.62, h, variant: dice.int(0, 3), frame: s.frame, wall: s.plaster, applied: true, surround: 'stone', panes: 1 }));
      }
    }
    b.use('paint', s.trim);
    lathe(b, [[r, y1 - 0.2], [r + 0.08, y1 - 0.16], [r + 0.2, y1 - 0.02], [r + 0.2, y1 + 0.04]], { segments: 18 });
    b.at({ y: y1 + 0.06 }, () => coneRoof(site, r, r * 2.9, s.roofColor, s.seed));
    site.icicles([-r * 0.8, y1 - 0.12, r * 0.95], [r * 0.8, y1 - 0.12, r * 0.95], 3);
  });
}

/** Wall between a rectangular opening and the arch in it, with wedge stones and dressed jambs. */
function archFace(site: Site, w: number, h: number, rise: number): void {
  const { b, dice } = site;
  const spring = h - rise;
  b.use('stone', STONE.warm, 0.9);
  const curveTop = arc(0, spring, w / 2, 0, Math.PI, 18, rise);
  for (let i = 0; i < 18; i++) {
    const [p, q] = [curveTop[i], curveTop[i + 1]];
    b.quad(b.v(p[0], p[1], 0.002, 0, 0, 1, p[0], p[1]), b.v(p[0], h + 0.01, 0.002, 0, 0, 1, p[0], h), b.v(q[0], h + 0.01, 0.002, 0, 0, 1, q[0], h), b.v(q[0], q[1], 0.002, 0, 0, 1, q[0], q[1]));
  }
  archStones(b, w, h, rise, STONE.light, 0.2, 0.42, 13);
  for (const side of [-1, 1]) {
    for (let y = 0, i = 0; y < spring - 0.05; i++) {
      const tall = Math.min(0.42, spring - y);
      b.use('stone', STONE.light, dice.range(0.86, 1.08));
      const wide = i % 2 ? 0.36 : 0.52;
      box(b, side * (w / 2 + wide / 2), y + tall / 2, 0.04, wide, tall - 0.014, 0.24, 0.035);
      y += tall;
    }
  }
}

/** Inner walls and vault of an arch, running back from the front wall. */
function archLining(site: Site, w: number, h: number, rise: number, depth: number): void {
  const { b } = site;
  b.use('stone', STONE.warm, 0.9);
  const inner = [[w / 2, 0] as const, [w / 2, (h - rise) / 2] as const, ...arc(0, h - rise, w / 2, 0, Math.PI, 18, rise), [-w / 2, (h - rise) / 2] as const, [-w / 2, 0] as const];
  const zs = Array.from({ length: Math.max(2, Math.ceil(depth / 0.9) + 1) }, (_, k, all = Math.max(1, Math.ceil(depth / 0.9))) => (-depth * k) / all);
  let along = 0;
  for (let i = 0; i < inner.length - 1; i++) {
    const [p, q] = [inner[i], inner[i + 1]];
    const nx = -(q[1] - p[1]), ny = q[0] - p[0];
    const l = Math.hypot(nx, ny);
    for (let k = 1; k < zs.length; k++) {
      const [z0, z1] = [zs[k - 1], zs[k]];
      b.quad(b.v(p[0], p[1], z0, nx, ny, 0, -z0, along, 0.85), b.v(q[0], q[1], z0, nx, ny, 0, -z0, along + l, 0.85), b.v(q[0], q[1], z1, nx, ny, 0, -z1, along + l, 0.85), b.v(p[0], p[1], z1, nx, ny, 0, -z1, along, 0.85));
    }
    along += l;
  }
}

/** Town gate: a deep stone arch closed by heavy doors, with a clock above. */
function gateway(site: Site, s: HouseSpec, holes: Hole[], later: (() => void)[]): void {
  const { b, dice } = site;
  const w = 3.5, h = s.ground - 0.75, rise = 1.35, depth = 0.9;
  holes.push(holeFor(0, 0, w, h));
  later.push(() => {
    const spring = h - rise;
    archFace(site, w, h, rise);
    archLining(site, w, h, rise, depth);
    // Two leaves of heavy planks with iron bands.
    const planks = 12;
    for (let i = 0; i < planks; i++) {
      const x = -w / 2 + (w * (i + 0.5)) / planks;
      const reach = spring + rise * Math.sqrt(Math.max(0, 1 - (x / (w / 2)) ** 2)) + 0.05;
      b.use('planks', '#6a4630', dice.range(0.8, 1.15));
      box(b, x, reach / 2, -depth + 0.1, w / planks - 0.012, reach, 0.1, 0.014, 4);
    }
    b.use('planks', '#3a261b', 0.5);
    pad(b, 0, h / 2, w, h, -depth - 0.02, -depth + 0.06, 0.01);
    b.use('metal', IRON);
    for (const side of [-1, 1]) {
      for (const y of [0.55, 1.7, 2.75]) box(b, side * w * 0.25, y, -depth + 0.17, w * 0.46, 0.09, 0.03, 0.01);
      const loop = arc(side * 0.24, 1.35, 0.13, 0, Math.PI * 2, 12).slice(0, 12).map(([x, y]) => [x, y, -depth + 0.21] as const);
      ball(b, side * 0.24, 1.48, -depth + 0.2, 0.045, 7, 5);
      for (let i = 0; i < 12; i++) beam(b, loop[i], loop[(i + 1) % 12], 0.025, 0.025, { bevel: 0.006 });
    }
    garland(site, arc(0, spring, w / 2 + 0.12, 0, Math.PI, 16, rise + 0.12).map(([x, y]) => [x, y, 0.2] as const), { radius: 0.11, every: 0.32 });
    bow(b, 0, h + 0.1, 0.36, 0.5);
    for (const side of [-1, 1]) wallLantern(site, side * (w / 2 + 1.0), 2.5, 0.1, { intensity: 15, range: 10 });
    // Clock over the arch.
    b.at({ y: s.ground + s.storeys[0] * 0.5, z: s.jetty + 0.05 }, () => {
      b.use('stone', STONE.light);
      extrude(b, arc(0, 0, 0.98, 0, Math.PI * 2, 28).slice(0, 28), 0.2, 0.05, false);
      clockFace(site, 0.8, 0.12, 11, 52, true);
      b.use('paint', PAINT.gold);
      b.at({ z: 0.1, rx: Math.PI / 2 }, () => lathe(b, [[0.8, -0.02], [0.92, -0.02], [0.92, 0.05], [0.8, 0.05]], { segments: 28 }));
      b.at({ y: 0.96 }, () => snowPad(b, 0.9, 0.16, 0.12, { step: 0.15, drift: (x) => -x * x * 0.6 }));
    });
  });
}
