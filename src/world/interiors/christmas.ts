import type { InteriorBuild, Vec3, WorldInput } from '../../contracts';
import { NEAR } from '../kit/builder';
import { Dice, steps } from '../kit/math';
import { hang, lathe, surface, tube } from '../kit/shapes';
import { bow } from '../parts/greenery';
import { gift } from '../parts/shop';
import { armchair, doormat, sideTable, wallLantern } from './home';
import { dryWreath, fireplace, framing, greens, MANTEL_TOP, stocking } from './hearth';
import { adventHouse, CABINET, cabinet, COUNTER_TOP, grandTree, paperBasket, ribbonRack, shopCounter, starCarpet, TABLE, velvetTable } from './joinery';
import { Room } from './room';
import { swags } from './fairyLights';
import { figure, procession } from './lightFigures';
import { casement, floorboards, hewn, nightView, pendant, plasterWall, roomDoor, wainscot, type RoomWindow } from './shell';
import { CREAM, FOREST, GOLD, HONEY, RUBY } from './tones';
import { bear, nutcracker, paperStar, snowGlobe, type Theme } from './wares';
import { caneJar, dancer, GLOBE, globeSnow, horse, musicBox, ornaments, railway, smallCandleArch, squareGlobe, starLantern, trackBoard, train, type Hung, type Moving } from './wonders';

const X = 440;
const Z = 0;
const HALF_WIDTH = 4;
const HALF_DEPTH = 3.6;
const HEIGHT = 3.8;
const WALL = 0.25;
const PANEL = 0.94;

/** The hearth stands across the back left corner, on a wall that cuts this much off both sides. */
const CUT = 2.06;
const HEARTH = { x: -HALF_WIDTH + CUT / 2, z: -HALF_DEPTH + CUT / 2, turn: Math.PI / 4 } as const;
/** A place in front of the hearth, given along its wall and out from it. */
const atHearth = (along: number, out: number): readonly [x: number, z: number] => [HEARTH.x + (along + out) * Math.SQRT1_2, HEARTH.z + (out - along) * Math.SQRT1_2];

const BACK_WINDOW: RoomWindow = { x: -0.78, y: 1.02, w: 1.24, h: 1.28 };
/** Along the left wall, where local X runs away from the door. */
const SIDE_WINDOW: RoomWindow = { x: -0.42, y: 1.02, w: 1.24, h: 1.28 };
const TREE = { x: 0.98, z: -2.12, height: 3.05, spread: 0.92 } as const;
const COUNTER = { x: 2.36, z: -0.7, w: 2.4, d: 0.62 } as const;
const HORSE = { x: -0.62, z: -2.62, turn: 0.98 } as const;
const CHAIR = { x: -3.3, z: -0.12, turn: 1.86 } as const;
const SIDE_TABLE = { x: -3.5, z: 0.72 } as const;
const MUSIC = { x: 3.0, z: 2.62, turn: -2.4 } as const;
const LANTERN = { x: -1.7, y: 2.05 } as const;
const STAR = { x: -0.45, y: 2.72, z: 0.75 } as const;
const TRACK = 2.88;
/** At the customer edge, clear of the sight line from the door to Noelle. */
const GLOBE_AT: Vec3 = [COUNTER.x - 0.11, COUNTER_TOP, COUNTER.z + 0.24];

const line = railway([
  [HALF_WIDTH - 0.21, HALF_DEPTH - 0.21], [-HALF_WIDTH + 0.21, HALF_DEPTH - 0.21],
  // In front of the hood on a bridge, 0.76 m out from the wall behind it.
  [-HALF_WIDTH + 0.21, -HALF_DEPTH + CUT + 0.76 * Math.SQRT2 - 0.21], [-HALF_WIDTH + CUT + 0.76 * Math.SQRT2 - 0.21, -HALF_DEPTH + 0.21], [HALF_WIDTH - 0.21, -HALF_DEPTH + 0.21],
], 0.42);

/**
 * Noelle's Christmas shop. The first picture, over Pip's shoulder at the door: the fire across the left corner, the
 * blue night in the window beside it, the great tree, and the counter before a wall of wonders on the right. The train
 * runs round above it all.
 */
export function christmasRoom({ materials, random }: WorldInput): InteriorBuild {
  const dice = new Dice(random('interior:christmas'));
  const r = new Room(dice, [X, Z], [HALF_WIDTH, HALF_DEPTH], HEIGHT, true);
  r.crowded = true;
  const moving: Moving[] = [];
  let inner: () => void = () => {
    build(r);
    moving.push(ornaments(r, materials, HUNG, dice));
  };
  // Nobody ever sees a room from far away, so nothing is made for the distance.
  for (const builder of [r.shell, r.b, r.lit, r.embers, r.glass, r.panes]) {
    const next = inner;
    inner = () => builder.only(NEAR, next);
  }
  inner();
  solids(r);

  // The fire twice, the star, the counter's pendant, the shelves, the lanterns by the door, and the blue of the window.
  const [fx, fz] = atHearth(0, 0.75), [cx, cz] = atHearth(0, 0.68), [sx, sz] = atHearth(0, 1.58);
  r.lamp(cx, 0.62, cz, '#ff7a2c', 1.0, 2.4);
  r.lamp(sx, 0.9, sz, '#ff9f4e', 5.4, 7.2);
  r.lamp(STAR.x, STAR.y - 0.42, STAR.z, '#ffc98a', 6.0, 7.4);
  r.lamp(COUNTER.x + 0.1, 2.12, COUNTER.z - 0.1, '#ffcb8c', 4.4, 5.4);
  r.lamp(2.95, 1.75, -2.5, '#ffc987', 2.3, 3.4);
  for (const s of [-1, 1]) r.lamp(s * LANTERN.x, LANTERN.y - 0.15, HALF_DEPTH - 0.5, '#ffb469', s > 0 ? 4.2 : 3.4, 6.4);
  r.lamp(BACK_WINDOW.x, 1.75, -HALF_DEPTH + 0.36, '#6f94ff', 1.0, 2.1);

  const { root, tick, shine, clock } = r.finish(materials);
  root.name = 'interior-christmas';
  root.position.set(X, 0, Z);
  moving.push(train(materials, shine, line, TRACK, line.length * 0.62), horse(materials, HORSE.x, HORSE.z, HORSE.turn), dancer(materials, MUSIC.x, TABLE.height + 0.152, MUSIC.z));
  for (const { parts } of moving) root.add(...parts);
  root.add(globeSnow(clock, GLOBE_AT[0], GLOBE_AT[1] + GLOBE.middle, GLOBE_AT[2], dice));
  for (const each of moving) each.update(0);
  root.updateMatrixWorld(true);

  return {
    id: 'christmas', root, doorSpot: 'row-door-toymaker', colliders: r.colliders, height: HEIGHT,
    entry: [X, 0, Z + HALF_DEPTH - 2.6], entryFacing: Math.PI, exit: [X, 0, Z + HALF_DEPTH - 0.2],
    fire: [X + fx, 0.5, Z + fz],
    host: { npc: 'noelle', position: [X + 3.12, 0, Z - 0.62], facing: -1.12 },
    bounds: { min: [X - HALF_WIDTH, Z - HALF_DEPTH], max: [X + HALF_WIDTH, Z + HALF_DEPTH] },
    lamps: r.lamps.map((lamp) => ({ ...lamp, position: r.world(lamp.position) })),
    views: new Map([
      ['christmas-inside', { position: [X - 0.12, 1.9, Z + 3.32], target: [X + 0.04, 1.42, Z - 2.4], fov: 62 }],
      ['christmas-fire', { position: [X - 0.35, 1.0, Z + 0.35], target: [X - 2.72, 1.02, Z - 2.3], fov: 58 }],
    ]),
    update(_, time) {
      tick(time);
      for (let i = 0; i < moving.length; i++) moving[i]!.update(time);
    },
  };
}

/** Beams the ornaments hang from, across the room. */
const JOISTS = [-2.72, -1.62, -0.52, 0.58, 1.68, 2.78] as const;
const HUNG: readonly Hung[] = ([
  [-1.5, 0, 0.62, 0, 0.15], [0.35, 1, 0.5, 1, 0.085], [2.0, 1, 0.42, 2, 0.12], [-2.5, 2, 0.5, 2, 0.13], [-1.35, 2, 0.85, 3, 0.15], [0.62, 2, 0.72, 0, 0.13], [1.55, 2, 0.5, 1, 0.075],
  [-3.1, 3, 0.55, 1, 0.085], [-1.75, 3, 0.42, 0, 0.12], [1.25, 3, 0.8, 2, 0.13], [2.3, 3, 0.62, 3, 0.15], [3.2, 3, 0.5, 0, 0.12],
  [-2.3, 4, 0.72, 3, 0.15], [-1.1, 4, 0.5, 1, 0.08], [0.85, 4, 0.55, 0, 0.14], [2.0, 4, 0.8, 1, 0.09], [3.1, 4, 0.48, 2, 0.12],
  [-2.9, 5, 0.6, 0, 0.13], [2.5, 5, 0.62, 2, 0.12],
] as const).map(([x, joist, drop, model, size]) => ({ at: [x, HEIGHT - 0.2, JOISTS[joist]] as const, drop, model, size }));

function build(r: Room): void {
  const { b, shell, dice } = r;
  const hole = ({ x, y, w, h }: RoomWindow) => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h });
  floorboards(shell, dice, -HALF_WIDTH, HALF_WIDTH, -HALF_DEPTH, HALF_DEPTH);

  // ---- walls: back, right, left, the one with the door, and the one across the corner
  const back = { z: -HALF_DEPTH }, right = { x: HALF_WIDTH, ry: -Math.PI / 2 }, left = { x: -HALF_WIDTH, ry: Math.PI / 2 }, front = { z: HALF_DEPTH, ry: Math.PI };
  const corner = { x: HEARTH.x, z: HEARTH.z, ry: HEARTH.turn }, half = CUT * Math.SQRT1_2;
  shell.at(back, () => {
    plasterWall(shell, -HALF_WIDTH + CUT, HALF_WIDTH, 0, HEIGHT, [hole(BACK_WINDOW)], 21);
    wainscot(shell, dice, -HALF_WIDTH + CUT, 0.2, PANEL);
  });
  shell.at(right, () => {
    plasterWall(shell, -HALF_DEPTH, HALF_DEPTH, 0, HEIGHT, [], 24);
    wainscot(shell, dice, 0.9, HALF_DEPTH, PANEL);
  });
  shell.at(left, () => {
    plasterWall(shell, -HALF_DEPTH, HALF_DEPTH - CUT, 0, HEIGHT, [hole(SIDE_WINDOW)], 27);
    wainscot(shell, dice, -1.4, HALF_DEPTH - CUT, PANEL);
  });
  shell.at(front, () => {
    plasterWall(shell, -HALF_WIDTH, HALF_WIDTH, 0, HEIGHT, [], 31);
    wainscot(shell, dice, -HALF_WIDTH, HALF_WIDTH, PANEL, [[-0.7, 0.7]]);
  });
  shell.at(corner, () => {
    plasterWall(shell, -half, half, 0, HEIGHT, [], 35);
    wainscot(shell, dice, -half, half, PANEL, [[-1.12, 1.12]]);
  });
  r.at(back, () => { casement(r, BACK_WINDOW); nightView(r, BACK_WINDOW.x, BACK_WINDOW.y, 8); });
  r.at(left, () => { casement(r, SIDE_WINDOW); nightView(r, SIDE_WINDOW.x, SIDE_WINDOW.y, 5); });
  b.at(back, () => framing(b, dice, [-1.86, 0.02], HEIGHT, -HALF_WIDTH + CUT, HALF_WIDTH));
  b.at(right, () => framing(b, dice, [1.02, 3.5], HEIGHT, -HALF_DEPTH, HALF_DEPTH, [[3.5, -1]]));
  b.at(left, () => framing(b, dice, [-1.2, 0.36, 1.46], HEIGHT, -HALF_DEPTH, HALF_DEPTH - CUT));
  b.at(front, () => framing(b, dice, [-3.92, -1.7, 1.7, 3.92], HEIGHT, -HALF_WIDTH, HALF_WIDTH));

  // ---- ceiling: boards along the room over joists across it, which the ornaments hang from
  shell.use('planks', HONEY.panel, 0.92);
  const xs = steps(-HALF_WIDTH, HALF_WIDTH, 0.2), zs = steps(-HALF_DEPTH, HALF_DEPTH, 0.2);
  surface(shell, xs.length, zs.length, (i, j, out) => { out[0] = xs[i]!; out[1] = HEIGHT; out[2] = zs[j]!; }, { uv: (i, j) => [zs[j]!, xs[i]!] });
  for (const z of JOISTS) hewn(shell, dice, [-HALF_WIDTH, HEIGHT - 0.1, z], [HALF_WIDTH, HEIGHT - 0.1, z], 0.16, 0.2, HONEY.beam);
  for (const z of [JOISTS[1], JOISTS[3], JOISTS[4]]) {
    b.at({ y: HEIGHT - 0.11, z: z + 0.11 }, () => swags(r, 7.24, 4, 0.19));
  }
  b.at(right, () => {
    procession(r, 2.98);
    for (const x of [1.32, 3.08]) figure(r, 'cane', x, 1.32, 0.1, 1.04);
    b.at({ x: -1.36, y: 2.77, z: 0.39 }, () => swags(r, 4.42, 5, 0.095));
  });
  b.at(back, () => {
    b.at({ x: 1.86, y: 2.77, z: 0.39 }, () => swags(r, 3.46, 4, 0.095));
    figure(r, 'sleigh', -1.28, 2.95, 0.14, 0.56);
    for (const x of [-0.5, 0.24, 1.9, 2.67]) figure(r, 'deer', x, 2.96, 0.14, 0.56);
    figure(r, 'star', 3.38, 3.02, 0.14, 0.46);
  });
  b.at(left, () => {
    b.at({ x: -2.36, y: 2.77, z: 0.39 }, () => swags(r, 2.14, 2, 0.095));
    figure(r, 'snowman', 0.86, 1.49, 0.05, 0.78);
  });
  b.at(front, () => procession(r, 2.98));

  // ---- the fire and what gathers around it
  r.at(corner, () => fireplace(r, { height: HEIGHT, basket: [-1.42, 0.62], dress: mantel }));
  r.at({ x: CHAIR.x, z: CHAIR.z, ry: CHAIR.turn }, () => armchair(r));
  r.at({ x: SIDE_TABLE.x, z: SIDE_TABLE.z, ry: 0.6 }, () => sideTable(r));

  // ---- the tree, its presents, and a guard on either side of what is behind it
  r.at({ x: TREE.x, z: TREE.z }, () => grandTree(r, TREE.height, TREE.spread));
  const wraps = [['#b8262f', CREAM], ['#2f6d4c', '#dcb055'], [CREAM, '#b8262f'], ['#2c4f8a', '#dcb055'], ['#dcb055', '#8c2a30']] as const;
  for (const [x, z, size, wrap, y] of [
    [0.38, -1.5, 0.3, 0, 0], [0.68, -1.27, 0.22, 3, 0], [1.02, -1.3, 0.32, 1, 0], [1.4, -1.42, 0.26, 2, 0], [1.66, -1.72, 0.3, 4, 0], [0.2, -1.86, 0.22, 4, 0], [0.92, -1.05, 0.15, 4, 0], [1.24, -1.12, 0.14, 0, 0],
    [2.5, -2.72, 0.5, 0, 0], [2.92, -2.36, 0.36, 1, 0], [2.46, -2.68, 0.32, 2, 0.46], [2.98, -2.86, 0.42, 3, 0], [2.42, -2.24, 0.26, 4, 0],
  ] as const) gift(r, x, y, z, size, wraps[wrap]);
  nutcracker(r, 0, 1.98, 0, -2.6, 1.32, -0.1);
  for (const [x, z, h, turn] of [[-0.02, -2.02, 0.42, 0.35], [0.05, -2.36, 0.3, 0.5]] as const) bear(r, x, 0, z, h, turn);

  // ---- shelves up to the railway
  const S = (...themes: (Theme | null)[]) => themes;
  r.at({ x: 1.86, z: -HALF_DEPTH }, () => cabinet(r, 3.5, [
    S(null, 'gifts', 'stars', 'village', 'angels'), S(null, null, null, 'soldiers', 'candles'), S('gifts', 'dolls', 'bears', 'baubles', 'globes'), S('toys', 'baubles', 'angels', 'toys', 'gifts'),
  ]));
  r.at({ x: HALF_WIDTH, z: -1.36, ry: -Math.PI / 2 }, () => cabinet(r, 4.48, [
    S('bears', 'toys', 'village', 'gifts', 'stars'), S('baubles', 'soldiers', 'globes', 'dolls', 'candles'), S('candles', 'globes', 'baubles', 'soldiers', 'village'), S('village', 'baubles', 'toys', 'angels', 'baubles'), S('toys', 'dolls', 'soldiers', 'baubles', 'bears'),
  ]));
  r.at({ x: -HALF_WIDTH, z: 2.36, ry: Math.PI / 2 }, () => cabinet(r, 2.2, [
    S('toys', 'bears', 'canes', 'toys', 'gifts'), S('dolls', 'toys', 'globes', 'village', 'soldiers'),
  ]));

  // ---- counter with the great globe
  r.at({ x: COUNTER.x, z: COUNTER.z, ry: -Math.PI / 2 }, () => shopCounter(r, COUNTER.w, COUNTER.d));
  r.at({ x: GLOBE_AT[0], y: GLOBE_AT[1], z: GLOBE_AT[2], ry: -0.75 }, () => squareGlobe(r));
  caneJar(r, COUNTER.x + 0.21, COUNTER_TOP, COUNTER.z + 1.1);
  r.candle(COUNTER.x - 0.2, COUNTER_TOP, COUNTER.z + 0.88, 0.13, 0.032);
  r.candle(COUNTER.x + 0.075, COUNTER_TOP, COUNTER.z + 1.13, 0.18, 0.028, '#c4303a');

  // ---- the music box on its own table
  b.at({ x: MUSIC.x, z: MUSIC.z }, () => velvetTable(b));
  r.at({ x: MUSIC.x, y: TABLE.height, z: MUSIC.z, ry: MUSIC.turn }, () => {
    musicBox(r);
    r.candle(-0.25, 0, 0.02, 0.12, 0.028);
    r.candle(0.25, 0, -0.06, 0.17, 0.026, '#d8a866');
    snowGlobe(r, 0, -0.17, 0, 0.21, 0.055, 0.2);
  });

  // ---- the advent calendar above it
  r.at({ x: HALF_WIDTH - 0.01, y: 1.16, z: 2.2, ry: -Math.PI / 2 }, () => adventHouse(r, 0.94, 6));

  // ---- lamps
  r.at({ x: STAR.x, y: STAR.y, z: STAR.z }, () => starLantern(r, 0.34, HEIGHT - 0.02 - STAR.y));
  r.at({ x: COUNTER.x + 0.1, y: HEIGHT - 0.02, z: COUNTER.z - 0.1 }, () => pendant(r, 1.42));
  trackBoard(r, line, TRACK, 0.2);

  // ---- window sills
  r.at({ x: BACK_WINDOW.x, y: BACK_WINDOW.y + 0.016, z: -HALF_DEPTH + 0.04 }, () => {
    r.candle(-0.42, 0, -0.02, 0.15, 0.032, '#c4303a');
    r.candle(-0.31, 0, 0.05, 0.09, 0.036);
    snowGlobe(r, 1, 0.38, 0, 0, 0.09, -0.2);
  });
  r.at({ x: -HALF_WIDTH + 0.04, y: SIDE_WINDOW.y + 0.016, z: -SIDE_WINDOW.x, ry: Math.PI / 2 }, () => {
    r.candle(0.4, 0, 0, 0.13, 0.034);
    snowGlobe(r, 2, -0.36, 0, 0, 0.085);
  });
  // Paper stars in the windows, seen against the night.
  for (const [x, y, q, i] of [[-0.28, 2.02, 0.085, 0], [0.02, 1.88, 0.11, 2], [0.3, 2.05, 0.075, 0]] as const) {
    r.at({ x: BACK_WINDOW.x, z: -HALF_DEPTH + 0.01 }, () => { paperStar(r, i, x, y, 0, q); b.use('cloth', GOLD); tube(b, [[x, y + q, 0], [x, 2.36, 0.03]], 0.0022, 3); });
  }

  // ---- the wall of the door
  r.at(front, () => {
    roomDoor(r, 1.12, 2.18);
    dryWreath(r, 0, 1.52, 0.12, 0.2);
    greens(r, hang([-0.78, 2.3, 0.14], [0.78, 2.3, 0.14], -0.24, 10), 0.72, 0.17);
    for (const s of [-1, 1]) bow(b, s * 0.8, 2.3, 0.2, 0.1, RUBY);
    for (const s of [-1, 1]) r.at({ x: s * LANTERN.x, y: LANTERN.y, z: 0.12 }, () => wallLantern(r));
    r.at({ x: 2.62, y: 1.72 }, () => ribbonRack(r, 1.5, 1.24));
    r.at({ x: -2.8 }, () => {
      // Dipped candles in pairs on a rail, and stars above the music box.
      b.use('timber', HONEY.beam);
      b.at({ y: 1.92, z: 0.1, rz: -Math.PI / 2 }, () => lathe(b, [[0.022, -0.78], [0.026, -0.76], [0.02, 0], [0.026, 0.76], [0.022, 0.78]], { segments: 10, crease: 9 }));
      for (const s of [-1, 1]) b.at({ x: s * 0.6, y: 1.92, z: 0.05, rx: Math.PI / 2 }, () => lathe(b, [[0.03, -0.05], [0.016, -0.02], [0.016, 0.05]], { segments: 10, crease: 9 }));
      for (let i = 0; i < 15; i++) {
        const x = -0.68 + i * 0.097, long = 0.24 + 0.05 * ((i * 5) % 3);
        b.use('paint', ['#c4303a', '#f3e2bd', '#2f7a55', '#dba544'][(i * 3) % 4]!);
        for (const s of [-1, 1]) b.at({ x: x + s * 0.02, y: 1.9 - long, z: 0.1 + s * 0.03, rx: s * 0.05 }, () => lathe(b, [[0, 0], [0.014, 0.008], [0.011, long - 0.05], [0, long - 0.035]], { segments: 9, crease: 0.9 }));
        b.use('cloth', CREAM);
        tube(b, [[x - 0.02, 1.86, 0.07], [x, 1.944, 0.1], [x + 0.02, 1.86, 0.13]], 0.002, 3);
      }
      for (const [x, y, q, i] of [[-0.55, 2.36, 0.13, 0], [-0.05, 2.46, 0.17, 1], [0.5, 2.34, 0.14, 2]] as const) paperStar(r, i, x, y, 0.07, q, { rz: 0.1 * x });
    });
  });
  b.at({ x: -1.45, z: 3.2 }, () => paperBasket(b, dice));

  shell.at({ z: 0.86 }, () => starCarpet(shell, 1.36, 3.0));
  shell.at({ x: 0, z: HALF_DEPTH - 0.42 }, () => doormat(shell, 0.95, 0.52));
}

/** The mantel of the shop: an arch of candles between two guards, globes, and stockings in a row. */
function mantel(r: Room): void {
  const { b, dice } = r, top = MANTEL_TOP, z = 0.95, hooks = [-1.38, -0.5, 0.46, 1.38];
  for (let i = 0; i < 3; i++) greens(r, hang([hooks[i]!, top - 0.02, z], [hooks[i + 1]!, top - 0.02, z], i === 1 ? 0.15 : 0.12, 8), 0.72, 0.14);
  for (const x of hooks) bow(b, x, top - 0.01, z + 0.06, 0.1, GOLD);
  for (const [x, color, trim] of [[-1.18, RUBY, CREAM], [-0.86, FOREST, GOLD], [0.86, CREAM, RUBY], [1.18, RUBY, GOLD]] as const) b.at({ x, y: top - 0.212, z: 0.99, s: 0.98 }, () => stocking(b, dice, color, trim));
  // The hood swells to 0.8 m at its foot, so everything stands along the front of the board.
  r.at({ y: top, z: 0.872 }, () => smallCandleArch(r));
  nutcracker(r, 0, -0.52, top, 0.868, 0.46, 0.18);
  nutcracker(r, 1, 0.52, top, 0.868, 0.46, -0.18);
  snowGlobe(r, 2, -0.82, top, 0.84, 0.1, 0.2);
  snowGlobe(r, 0, 0.84, top, 0.85, 0.085, -0.2);
  for (const [x, pz, h, q, color] of [[-1.24, 0.62, 0.2, 0.034, '#f3e2bd'], [-1.08, 0.76, 0.12, 0.038, '#c4303a'], [1.08, 0.74, 0.14, 0.036, '#f3e2bd'], [1.25, 0.62, 0.22, 0.032, '#c4303a']] as const) r.candle(x, top, pz, h, q, color);
  dryWreath(r, 0, 2.47, 0.69, 0.23, GOLD);
}

/** Everything Pip and the camera can bump into. Tall and hanging things reach as high as they look. */
function solids(r: Room): void {
  const middle = HEIGHT / 2, deep = CABINET.depth / 2, shelf = CABINET.shelf / 2;
  r.solid(0, -WALL, 0, HALF_WIDTH + 1, WALL, HALF_DEPTH + 1);
  r.solid(0, HEIGHT + WALL, 0, HALF_WIDTH + 1, WALL, HALF_DEPTH + 1);
  for (const side of [-1, 1]) {
    r.solid(side * (HALF_WIDTH + WALL), middle, 0, WALL, middle, HALF_DEPTH);
    r.solid(0, middle, side * (HALF_DEPTH + WALL), HALF_WIDTH, middle, WALL);
  }
  const hearth = (along: number, y: number, out: number, hx: number, hy: number, hz: number) => {
    const [x, z] = atHearth(along, out);
    r.solid(x, y, z, hx, hy, hz, HEARTH.turn);
  };
  // The wall across the corner; breast and hood, mantel, fender, tools and wood.
  hearth(0, middle, -WALL, CUT * Math.SQRT1_2, middle, WALL);
  hearth(0, 0.8, 0.42, 1.18, 0.8, 0.42);
  hearth(0, 2.7, 0.36, 0.9, 1.1, 0.36);
  hearth(0, 1.55, 0.47, 1.46, 0.12, 0.5);
  hearth(0, 0.2, 1.1, 1.1, 0.2, 0.32);
  r.post(...atHearth(1.3, 0.98), 0.13, 0.85);
  r.post(...atHearth(-1.42, 0.62), 0.26, 0.6);
  r.solid(CHAIR.x, 0.35, CHAIR.z, 0.46, 0.35, 0.42, CHAIR.turn);
  r.solid(CHAIR.x - Math.sin(CHAIR.turn) * 0.3, 0.68, CHAIR.z - Math.cos(CHAIR.turn) * 0.3, 0.42, 0.68, 0.14, CHAIR.turn);
  r.post(SIDE_TABLE.x, SIDE_TABLE.z, 0.25, 0.7);
  // Tree: wide below, slim above, with its presents in front.
  r.post(TREE.x, TREE.z, 0.8, 1.3);
  r.post(TREE.x, TREE.z, 0.45, 1.6, 1.3);
  r.solid(1.02, 0.15, -1.3, 0.72, 0.15, 0.2);
  r.solid(2.62, 0.35, -2.62, 0.62, 0.35, 0.5);
  r.post(1.98, -2.6, 0.26, 1.35);
  r.solid(HORSE.x, 0.45, HORSE.z, 0.2, 0.45, 0.5, HORSE.turn);
  // Pockets that no way leads to: behind the hearth, behind the horse, and behind the music box.
  r.solid(-HALF_WIDTH + 0.4, middle, -HALF_DEPTH + 0.4, 0.4, middle, 0.4);
  r.solid(-0.35, 0.3, -HALF_DEPTH + 0.3, 0.35, 0.3, 0.3);
  r.solid(HALF_WIDTH - 0.3, 0.3, HALF_DEPTH - 0.3, 0.3, 0.3, 0.3);
  // Shelves: the cupboards below stand out further than the boards.
  r.solid(1.86, 0.42, -HALF_DEPTH + deep, 1.77, 0.42, deep + 0.02);
  r.solid(1.86, 1.85, -HALF_DEPTH + shelf, 1.77, 1.0, shelf);
  r.solid(HALF_WIDTH - deep, 0.42, -1.36, deep + 0.02, 0.42, 2.25);
  r.solid(HALF_WIDTH - shelf, 1.85, -1.36, shelf, 1.0, 2.25);
  r.solid(-HALF_WIDTH + deep, 0.42, 2.36, deep + 0.02, 0.42, 1.11);
  r.solid(-HALF_WIDTH + shelf, 1.85, 2.36, shelf, 1.0, 1.11);
  // Counter, with the till and the globe.
  r.solid(COUNTER.x, COUNTER_TOP / 2, COUNTER.z, COUNTER.d / 2, COUNTER_TOP / 2, COUNTER.w / 2 + 0.03);
  r.solid(COUNTER.x, 1.05, COUNTER.z - 0.78, 0.2, 0.24, 0.22);
  r.post(GLOBE_AT[0], GLOBE_AT[2], 0.2, 0.47, COUNTER_TOP);
  r.post(COUNTER.x + 0.1, COUNTER.z - 0.1, 0.24, 1.0, 2.15);
  r.post(MUSIC.x, MUSIC.z, 0.43, TABLE.height + 0.3);
  r.post(-1.45, 3.2, 0.24, 0.85);
  // The star, and the lanterns beside the door.
  r.post(STAR.x, STAR.z, 0.3, 0.7, STAR.y - 0.34);
  for (const s of [-1, 1]) r.solid(s * LANTERN.x, LANTERN.y - 0.1, HALF_DEPTH - 0.18, 0.13, 0.28, 0.18);
}
