import type { InteriorBuild, Vec3, WorldInput } from '../../contracts';
import { NEAR } from '../kit/builder';
import { Dice, steps } from '../kit/math';
import { hang, surface } from '../kit/shapes';
import { SparkSet } from '../kit/sparks';
import { bow } from '../parts/greenery';
import { gift } from '../parts/shop';
import { BAY, bayWindow, chimneyCandle, rowView } from './bay';
import { BAR, barVents, cocoaPot, cup, mugRing, onBar, pantry, roundBar } from './cocoabar';
import { figure } from './lightFigures';
import { dryWreath, fireplace, framing, greens, MANTEL_TOP, stocking } from './hearth';
import { armchair, braidedRug, doormat, pegs, pendulum, sideTable, wallClock, wallLantern } from './home';
import { bookcase, canopy, chandelier, copperHood, cupOfLight, cupRack, floorLamp, goldenTree, hangingLamp, painting, panelling, ROUND, roundTable, sack, sleepingDog, starRug, stool, stripes, tableLamp } from './parlour';
import { Room } from './room';
import { floorboards, hewn, plasterWall, roomDoor } from './shell';
import { snowfall, steam } from './steam';
import { CREAM, FOREST, GOLD, RUBY } from './tones';
import type { Moving } from './wonders';

const X = 480;
const Z = 0;
const HALF_WIDTH = 4.6;
const HALF_DEPTH = 3.6;
const HEIGHT = 3.5;
const WALL = 0.25;
const PANEL = 0.98;

/** The bar bends round the back left corner. */
const BAR_AT = { x: -HALF_WIDTH, z: -HALF_DEPTH } as const;
const barPlace = (angle: number, radius: number): readonly [x: number, z: number] => { const p = onBar(angle, radius); return [BAR_AT.x + p.x, BAR_AT.z + p.z]; };
const BAY_X = -0.3;
/** The hearth stands across the back right corner, on a wall that cuts this much off both sides. */
const CUT = 2.06;
const HEARTH = { x: HALF_WIDTH - CUT / 2, z: -HALF_DEPTH + CUT / 2, turn: -Math.PI / 4 } as const;
const atHearth = (along: number, out: number): readonly [x: number, z: number] => [HEARTH.x + (along - out) * Math.SQRT1_2, HEARTH.z + (along + out) * Math.SQRT1_2];

const TREE = { x: 1.34, z: -2.74, height: 2.55, spread: 0.68 } as const;
const [RUG_X, RUG_Z] = atHearth(0.05, 2.2);
const [DOG_X, DOG_Z] = atHearth(-0.42, 1.98);
const DOG_TURN = -0.42;
const CHAIRS = [{ x: 3.3, z: 0.22, turn: -2.3 }, { x: 3.72, z: 1.92, turn: -1.85 }] as const;
const SIDE_TABLE = { x: 4.16, z: 1.08 } as const;
const FLOOR_LAMP = { x: 4.24, z: -0.02 } as const;
const BASKET = [1.8, 0.86] as const;
const TABLES = [{ x: -2.2, z: 0.45, turn: 0.4 }, { x: -3.0, z: 2.66, turn: 2.2 }] as const;
const STOOLS = [
  [-2.9, 0.36, 'ruby', 0.4], [-2.1, 1.14, 'cream', 0.4], [-3.7, 2.8, 'honey', 0.4], [-2.4, 2.24, 'forest', 0.4],
  [...barPlace(0.2, 3.04), 'cream', 0.52], [...barPlace(1.0, 3.04), 'ruby', 0.52],
] as const;
const SACKS = [[-4.28, 3.24, 1.1], [-4.3, 2.4, 0.92]] as const;
const BOOKS = { z: 1.2, w: 1.7 } as const;
const LAMP = { x: 0, z: -0.8, drop: 0.6 } as const;
const BAR_LAMPS = [[0.13, 2.46], [1.0, 2.46]] as const;
const LANTERN = { x: 1.7, y: 2.05 } as const;
const CLOCK = { x: BAY_X, y: 2.98 } as const;

/**
 * Maple's cocoa house. The first picture, over Pip's shoulder at the door: the snowy Row in a curtain of light in the
 * middle, the round bar with its great copper pot on the left, the golden tree and the fire under a copper hood on the
 * right, and a tent of small lights over all of it.
 */
export function cocoaRoom({ materials, random }: WorldInput): InteriorBuild {
  const dice = new Dice(random('interior:cocoa'));
  const r = new Room(dice, [X, Z], [HALF_WIDTH, HALF_DEPTH], HEIGHT);
  r.crowded = true;
  r.grain = 8;
  // What is seen of the city wakes with it.
  const street = new SparkSet('cocoa-row', 'row', { dormant: 0.55, intensity: 2.6 }), square = new SparkSet('cocoa-tree', 'square', { dormant: 0.16, intensity: 2.6 });
  let inner: () => void = () => build(r, street, square);
  // Nobody ever sees a room from far away, so nothing is made for the distance.
  for (const builder of [r.shell, r.b, r.lit, r.embers, r.glass, r.panes]) {
    const next = inner;
    inner = () => builder.only(NEAR, next);
  }
  inner();
  solids(r);

  // The fire twice, the ring of lamps, the bar, the tree, the reading corner, the books, and the blue of the window.
  const [fx, fz] = atHearth(0, 0.75), [cx, cz] = atHearth(0, 0.68), [sx, sz] = atHearth(0, 1.58), [bx, bz] = barPlace(0.62, 2.85);
  r.lamp(cx, 0.62, cz, '#ff7a2c', 1.0, 2.4);
  r.lamp(sx, 0.9, sz, '#ff9f4e', 5.4, 7.2);
  r.lamp(LAMP.x, HEIGHT - LAMP.drop - 0.2, LAMP.z, '#ffca8c', 8.4, 8.8);
  r.lamp(bx, 2.0, bz, '#ffc583', 5.0, 5.8);
  r.lamp(TREE.x - 0.25, 1.5, TREE.z + 0.95, '#ffd08a', 2.0, 3.4);
  r.lamp(FLOOR_LAMP.x - 0.5, 1.62, FLOOR_LAMP.z + 0.75, '#ffb672', 3.4, 5.0);
  r.lamp(-3.5, 1.9, 1.7, '#ffba76', 3.4, 5.2);
  r.lamp(BAY_X, 1.6, -HALF_DEPTH + 0.3, '#7d9cff', 1.1, 2.3);

  const { root, tick, clock } = r.finish(materials);
  root.name = 'interior-cocoa';
  root.position.set(X, 0, Z);
  const pot = onBar(BAR.pot, BAR.potAt, BAR.height + 0.006), moving: Moving[] = [mugRing(materials, { x: BAR_AT.x + pot.x, y: pot.y, z: BAR_AT.z + pot.z, ry: pot.ry })];
  for (const { parts } of moving) root.add(...parts);
  const dog = sleepingDog(materials);
  dog.position.set(DOG_X, 0.021, DOG_Z);
  dog.rotation.y = DOG_TURN;
  const bob = pendulum(materials);
  bob.position.set(CLOCK.x, CLOCK.y - 0.26, -HALF_DEPTH + 0.12);
  const [kx, kz] = atHearth(-0.8 + 0.2, 1.03 + 0.17);
  const vents = barVents().map((vent) => ({ ...vent, position: [vent.position[0] + BAR_AT.x, vent.position[1], vent.position[2] + BAR_AT.z] as Vec3 }));
  root.add(
    dog, bob, street.build(materials), square.build(materials),
    steam(clock, [...vents, { position: [kx, 0.3, kz], rise: 0.6, width: 0.18 }, ...TABLES.map(({ x, z }) => ({ position: [x + 0.05, ROUND.height + 0.17, z] as Vec3, rise: 0.4, width: 0.18, strength: 0.6 }))], dice),
    snowfall(clock, [BAY_X - 5, -1.2, -HALF_DEPTH - 12], [BAY_X + 5, 4.6, -HALF_DEPTH - 1.3], 420, dice),
  );
  for (const each of moving) each.update(0);
  root.updateMatrixWorld(true);

  // In front of the bar: behind it the pot and the kettle hide a small host.
  const [hx, hz] = barPlace(0.44, 3.3);
  return {
    id: 'cocoa', root, doorSpot: 'row-door-cocoa', colliders: r.colliders, height: HEIGHT,
    entry: [X, 0, Z + HALF_DEPTH - 2.6], entryFacing: Math.PI, exit: [X, 0, Z + HALF_DEPTH - 0.2],
    fire: [X + fx, 0.5, Z + fz],
    host: { npc: 'maple', position: [X + hx, 0, Z + hz], facing: 0.45 },
    bounds: { min: [X - HALF_WIDTH, Z - HALF_DEPTH], max: [X + HALF_WIDTH, Z + HALF_DEPTH] },
    lamps: r.lamps.map((lamp) => ({ ...lamp, position: r.world(lamp.position) })),
    views: new Map([
      ['cocoa-inside', { position: [X - 0.1, 1.88, Z + 3.32], target: [X - 0.02, 1.4, Z - 2.4], fov: 62 }],
      ['cocoa-fire', { position: [X + 0.45, 1.02, Z + 0.55], target: [X + 3.02, 1.02, Z - 2.18], fov: 60 }],
    ]),
    update(_, time) {
      tick(time);
      for (let i = 0; i < moving.length; i++) moving[i]!.update(time);
      // The dog breathes slowly, the clock keeps time.
      const breath = Math.sin(time * 1.05);
      dog.scale.set(1 + breath * 0.005, 1 + breath * 0.02, 1 + breath * 0.007);
      bob.rotation.z = 0.16 * Math.sin(time * 4.2);
    },
  };
}

function build(r: Room, street: SparkSet, square: SparkSet): void {
  const { b, shell, dice } = r;
  floorboards(shell, dice, -HALF_WIDTH, HALF_WIDTH, -HALF_DEPTH, HALF_DEPTH);

  // ---- walls: back with the bay, right, left, the one with the door, and the one across the corner
  const back = { z: -HALF_DEPTH }, right = { x: HALF_WIDTH, ry: -Math.PI / 2 }, left = { x: -HALF_WIDTH, ry: Math.PI / 2 }, front = { z: HALF_DEPTH, ry: Math.PI };
  const corner = { x: HEARTH.x, z: HEARTH.z, ry: HEARTH.turn }, half = CUT * Math.SQRT1_2, bay = [BAY_X - BAY.half, BAY_X + BAY.half] as const, y1 = HEIGHT - 0.2;
  shell.at(back, () => {
    plasterWall(shell, -HALF_WIDTH, HALF_WIDTH - CUT, 0, HEIGHT, [{ x0: bay[0], x1: bay[1], y0: 0, y1: BAY.top + 0.02 }], 41);
    stripes(shell, -HALF_WIDTH, HALF_WIDTH - CUT, PANEL, y1, [[bay[0] - 0.12, bay[1] + 0.12, BAY.top + 0.17]]);
    panelling(shell, -2.1, bay[0] - 0.12, PANEL);
    panelling(shell, bay[1] + 0.12, HALF_WIDTH - CUT, PANEL);
  });
  shell.at(right, () => {
    plasterWall(shell, -HALF_DEPTH + CUT, HALF_DEPTH, 0, HEIGHT, [], 44);
    stripes(shell, -HALF_DEPTH + CUT, HALF_DEPTH, PANEL, y1);
    panelling(shell, -HALF_DEPTH + CUT, HALF_DEPTH, PANEL);
  });
  shell.at(left, () => {
    plasterWall(shell, -HALF_DEPTH, HALF_DEPTH, 0, HEIGHT, [], 47);
    stripes(shell, -HALF_DEPTH, HALF_DEPTH, PANEL, y1);
    panelling(shell, -HALF_DEPTH, 2.0, PANEL);
  });
  shell.at(front, () => {
    plasterWall(shell, -HALF_WIDTH, HALF_WIDTH, 0, HEIGHT, [], 51);
    stripes(shell, -HALF_WIDTH, HALF_WIDTH, PANEL, y1, [[-0.8, 0.8, 2.34]]);
    panelling(shell, -HALF_WIDTH, HALF_WIDTH, PANEL, [[-0.72, 0.72]]);
  });
  shell.at(corner, () => {
    plasterWall(shell, -half, half, 0, HEIGHT, [], 55);
    stripes(shell, -half, half, PANEL, y1);
    panelling(shell, -half, half, PANEL, [[-1.12, 1.12]]);
  });
  b.at(back, () => framing(b, dice, [], HEIGHT, -HALF_WIDTH, HALF_WIDTH - CUT));
  b.at(right, () => framing(b, dice, [-1.42, 1.02, 3.5], HEIGHT, -HALF_DEPTH + CUT, HALF_DEPTH, [[1.02, 1]]));
  b.at(left, () => framing(b, dice, [-0.24, 2.0], HEIGHT, -HALF_DEPTH, HALF_DEPTH, [[2.0, 1]]));
  b.at(corner, () => framing(b, dice, [], HEIGHT, -half, half));
  b.at(front, () => framing(b, dice, [-4.5, -1.7, 1.7, 4.5], HEIGHT, -HALF_WIDTH, HALF_WIDTH));

  // ---- ceiling: cream boards over honey joists that lead to the window
  shell.use('planks', '#e8cf9c', 0.95);
  const xs = steps(-HALF_WIDTH, HALF_WIDTH, 0.2), zs = steps(-HALF_DEPTH, HALF_DEPTH, 0.2);
  surface(shell, xs.length, zs.length, (i, j, out) => { out[0] = xs[i]!; out[1] = HEIGHT; out[2] = zs[j]!; }, { uv: (i, j) => [zs[j]!, xs[i]!] });
  for (let i = 0; i < 8; i++) {
    const x = -4.06 + i * 1.16 + dice.spread(0.02);
    hewn(shell, dice, [x, HEIGHT - 0.09, -HALF_DEPTH], [x, HEIGHT - 0.09, HALF_DEPTH], 0.15, 0.18);
  }

  // ---- the bay and what lies behind it
  r.at({ x: BAY_X, z: -HALF_DEPTH }, () => {
    bayWindow(r);
    rowView(r, street, square);
    chimneyCandle(r, -0.38, BAY.sill + 0.022, -0.83);
    chimneyCandle(r, 0.42, BAY.sill + 0.022, -0.83);
    greens(r, hang([-BAY.half - 0.1, BAY.top + 0.06, 0.2], [0, BAY.top + 0.12, 0.2], -0.17, 12), 0.72);
    greens(r, hang([0, BAY.top + 0.12, 0.2], [BAY.half + 0.1, BAY.top + 0.06, 0.2], -0.17, 12), 0.72);
    for (const x of [-BAY.half - 0.1, 0, BAY.half + 0.1]) bow(b, x, BAY.top + 0.1, 0.27, 0.13, RUBY);
  });
  b.at({ x: CLOCK.x, y: CLOCK.y, z: -HALF_DEPTH + 0.07 }, () => wallClock(b));

  // ---- the bar, the shelves behind it, and the sign of the house in light
  r.at(BAR_AT, () => {
    roundBar(r);
    r.at(onBar(BAR.pot, BAR.potAt, BAR.height + 0.006), () => cocoaPot(r));
    for (const [angle, radius] of BAR_LAMPS) r.at({ ...onBar(angle, radius, HEIGHT - 0.02) }, () => hangingLamp(r, 1.22, angle < 0.7 ? '#ff8a5c' : '#ffc877'));
    // Fir and light follow the edge of the bar in bows.
    const hooks = [0.05, 0.25, 0.45, BAR.pot - 0.17] as const, edge = BAR.outer + 0.07;
    const bows = [...hooks.slice(1).map((a, i) => [hooks[i]!, a] as const), [BAR.pot + 0.17, BAR.to] as const];
    for (const [a0, a1] of bows) greens(r, Array.from({ length: 9 }, (_, i): Vec3 => { const t = i / 8, p = onBar(a0 + (a1 - a0) * t, edge); return [p.x, BAR.height - 0.05 - 0.1 * (1 - (2 * t - 1) ** 2), p.z]; }), 0.5);
    for (const a of [...hooks, BAR.pot + 0.17, BAR.to]) b.at(onBar(a, edge + 0.03, BAR.height - 0.05), () => bow(b, 0, 0, 0.02, 0.075, GOLD));
  });
  r.at({ x: -3.3, z: -HALF_DEPTH }, () => pantry(r, 2.44, 1));
  r.at({ x: -HALF_WIDTH, z: -2.62, ry: Math.PI / 2 }, () => pantry(r, 1.24, 4));
  r.at({ x: -3.36, y: 2.52, z: -HALF_DEPTH + 0.13, s: 0.94 }, () => cupOfLight(r));

  // ---- the fire, the tree, and what gathers around them
  r.at(corner, () => fireplace(r, { height: HEIGHT, basket: BASKET, hood: copperHood, dress: mantel }));
  shell.at({ x: RUG_X, z: RUG_Z, ry: HEARTH.turn }, () => starRug(shell, 2.05, 1.32));
  r.at({ x: TREE.x, z: TREE.z }, () => goldenTree(r, TREE.height, TREE.spread));
  const wraps = [['#b8262f', CREAM], ['#dcb055', '#8c2a30'], [CREAM, '#b8262f'], ['#2f6d4c', '#dcb055']] as const;
  for (const [x, z, size, wrap] of [[0.78, -2.5, 0.27, 0], [0.98, -2.18, 0.31, 1], [1.36, -2.1, 0.23, 2], [1.66, -2.2, 0.2, 3], [0.68, -2.16, 0.16, 2], [1.17, -1.93, 0.15, 0]] as const) gift(r, x, 0, z, size, wraps[wrap]);
  CHAIRS.forEach(({ x, z, turn }, i) => r.at({ x, z, ry: turn }, () => (i ? armchair(r, '#c79a55', RUBY) : armchair(r, '#93262f', '#e2b45c'))));
  r.at({ x: SIDE_TABLE.x, z: SIDE_TABLE.z, ry: -0.9 }, () => sideTable(r));
  r.at({ x: FLOOR_LAMP.x, z: FLOOR_LAMP.z }, () => floorLamp(r, '#ffb76c'));

  // ---- tables and books
  TABLES.forEach(({ x, z, turn }, i) => r.at({ x, z, ry: turn }, () => roundTable(r, i * 2)));
  for (const [x, z, yarn, h] of STOOLS) stool(r, x, z, yarn, h, x);
  r.at({ x: -HALF_WIDTH, z: BOOKS.z, ry: Math.PI / 2 }, () => bookcase(r, BOOKS.w));
  for (const [x, z, s] of SACKS) sack(r, x, z, x * 7 + z, s);

  // ---- the ring of lamps and the tent of light
  r.at({ x: LAMP.x, y: HEIGHT - 0.02, z: LAMP.z }, () => chandelier(r, LAMP.drop));
  const y = HEIGHT - 0.42;
  canopy(r, [LAMP.x, HEIGHT - 0.26, LAMP.z], [
    [-4.5, y, -2.0], [-4.1, y, -3.48], [-2.1, y, -3.48], [2.2, y, -3.48], [2.86, y + 0.1, -2.9], [4.2, y + 0.1, -1.6], [4.48, y, 0.1], [4.48, y, 1.6], [4.3, y, 3.48], [2.4, y, 3.48], [0.9, y, 3.48], [-0.9, y, 3.48], [-2.4, y, 3.48], [-4.3, y, 3.48], [-4.48, y, 1.6], [-4.48, y, -0.3],
  ]);

  // ---- bows of fir and light along the walls, a snowman of light like Pip, and pictures over the chairs
  const swag = (x0: number, x1: number, y: number, sag: number) => {
    greens(r, hang([x0, y, 0.13], [x1, y, 0.13], sag, 14), 0.72);
    for (const x of [x0, x1]) bow(b, x, y + 0.01, 0.2, 0.11, RUBY);
  };
  r.at(left, () => {
    swag(-0.24, 1.92, 2.86, 0.3);
    swag(-3.42, -0.24, 2.86, 0.34);
    figure(r, 'snowman', 0.86, 1.32, 0.05, 1.0);
    for (const x of [0.22, 1.5]) figure(r, 'star', x, 1.72, 0.05, 0.36);
  });
  r.at(right, () => {
    swag(-1.36, 1.02, 2.86, 0.26);
    swag(1.02, 3.42, 2.86, 0.26);
    for (const [what, x, y] of [['cup', -0.62, 2.0], ['village', 0.2, 2.12], ['tree', 2.05, 2.02]] as const) r.at({ x, y, s: 1.2 }, () => painting(r, what));
  });

  // ---- the wall of the door
  r.at(front, () => {
    roomDoor(r, 1.12, 2.18);
    dryWreath(r, 0, 1.52, 0.12, 0.2);
    greens(r, hang([-0.78, 2.3, 0.14], [0.78, 2.3, 0.14], -0.24, 12), 0.72);
    for (const s of [-1, 1]) {
      bow(b, s * 0.8, 2.3, 0.2, 0.1, RUBY);
      r.at({ x: s * LANTERN.x, y: LANTERN.y, z: 0.12 }, () => wallLantern(r));
    }
    for (const s of [-1, 1]) swag(s * 1.7, s * 4.4, 2.7, 0.26);
    r.at({ x: -3.1, y: 1.74 }, () => pegs(r));
    r.at({ x: 3.05, y: 1.74, z: 0.02 }, () => cupRack(r, 1.6));
  });
  shell.at({ x: -0.1, z: 1.15 }, () => braidedRug(shell, dice, 0.92));
  shell.at({ x: 0, z: HALF_DEPTH - 0.42 }, () => doormat(shell, 0.95, 0.52));
}

/** The mantel: books, a lamp and cups between candles, stockings below, and fir thick with light. */
function mantel(r: Room): void {
  const { b, dice } = r, top = MANTEL_TOP, z = 0.95, hooks = [-1.38, -0.5, 0.46, 1.38];
  for (let i = 0; i < 3; i++) greens(r, hang([hooks[i]!, top - 0.02, z], [hooks[i + 1]!, top - 0.02, z], i === 1 ? 0.15 : 0.12, 10), 0.78);
  for (const x of hooks) bow(b, x, top - 0.01, z + 0.07, 0.11, GOLD);
  for (const [x, color, trim] of [[-1.18, CREAM, RUBY], [-0.86, RUBY, CREAM], [0.86, FOREST, GOLD], [1.18, RUBY, GOLD]] as const) b.at({ x, y: top - 0.212, z: 0.99, s: 0.98 }, () => stocking(b, dice, color, trim));
  tableLamp(r, 0, top, 0.885, '#ff8f5a');
  for (const [x, kind, what] of [[-0.62, 0, 'cream'], [-0.47, 1, 'cane'], [0.42, 3, 'mallows'], [0.57, 2, 'cream']] as const) cup(r, kind, what, x, top, 0.88, 0.4 + x);
  for (const [x, pz, h, q, color] of [[-1.3, 0.6, 0.2, 0.034, '#f3e2bd'], [-1.17, 0.78, 0.12, 0.038, '#c4303a'], [-0.98, 0.83, 0.16, 0.03, '#f3e2bd'], [0.28, 0.9, 0.09, 0.03, '#d8a866'], [-0.27, 0.9, 0.12, 0.028, '#f3e2bd'], [1.0, 0.82, 0.13, 0.036, '#f3e2bd'], [1.16, 0.74, 0.21, 0.03, '#c4303a'], [1.31, 0.6, 0.15, 0.034, '#d8a866']] as const) r.candle(x, top, pz, h, q, color);
  dryWreath(r, 0, 2.42, 0.6, 0.24, RUBY);
}

/** Everything Pip and the camera can bump into. Tall and hanging things reach as high as they look. */
function solids(r: Room): void {
  const middle = HEIGHT / 2;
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
  hearth(0, middle, -WALL, CUT * Math.SQRT1_2, middle, WALL);
  hearth(0, 0.8, 0.42, 1.18, 0.8, 0.42);
  hearth(0, 2.6, 0.3, 0.72, 1.0, 0.36);
  hearth(0, 1.55, 0.47, 1.46, 0.12, 0.5);
  hearth(0, 0.2, 1.1, 1.1, 0.2, 0.32);
  r.post(...atHearth(1.3, 0.98), 0.13, 0.85);
  r.post(...atHearth(...BASKET), 0.26, 0.6);
  r.solid(HALF_WIDTH - 0.4, middle, -HALF_DEPTH + 0.4, 0.4, middle, 0.4);
  // The seat in the bay.
  r.solid(BAY_X, 0.3, -HALF_DEPTH + 0.02, BAY.half + 0.1, 0.3, 0.05);
  // The bar in short pieces, the drum with the pot, and the shelves behind.
  const pieces = 9, step = (BAR.to - BAR.from) / pieces;
  for (let i = 0; i < pieces; i++) {
    const a = BAR.from + (i + 0.5) * step, [x, z] = barPlace(a, (BAR.inner + BAR.outer) / 2);
    r.solid(x, BAR.height / 2, z, 0.18, BAR.height / 2, 0.3, Math.PI / 2 - a);
  }
  r.post(...barPlace(BAR.pot, BAR.potAt), BAR.drum + 0.01, BAR.height);
  r.post(...barPlace(BAR.pot, BAR.potAt), 0.27, 0.86, BAR.height);
  r.solid(-3.3, 0.97, -HALF_DEPTH + 0.14, 1.24, 0.97, 0.15);
  r.solid(-HALF_WIDTH + 0.14, 0.97, -2.62, 0.15, 0.97, 0.64);
  // Tree and presents.
  r.post(TREE.x, TREE.z, 0.6, 1.2);
  r.post(TREE.x, TREE.z, 0.36, 1.45, 1.2);
  r.solid(1.14, 0.15, -2.2, 0.62, 0.15, 0.24);
  r.solid(1.95, 0.3, -3.2, 0.5, 0.3, 0.4);
  for (const { x, z, turn } of CHAIRS) {
    r.solid(x, 0.35, z, 0.46, 0.35, 0.42, turn);
    r.solid(x - Math.sin(turn) * 0.3, 0.68, z - Math.cos(turn) * 0.3, 0.42, 0.68, 0.14, turn);
  }
  r.post(SIDE_TABLE.x, SIDE_TABLE.z, 0.25, 0.7);
  r.post(FLOOR_LAMP.x, FLOOR_LAMP.z, 0.2, 1.6);
  r.solid(DOG_X, 0.12, DOG_Z, 0.42, 0.12, 0.24, DOG_TURN);
  for (const { x, z } of TABLES) r.post(x, z, ROUND.radius + 0.04, ROUND.height + 0.15);
  for (const [x, z, , h] of STOOLS) r.post(x, z, 0.19, h + 0.09);
  r.solid(-HALF_WIDTH + 0.16, 1.06, BOOKS.z, 0.17, 1.06, BOOKS.w / 2 + 0.03);
  for (const [x, z, s] of SACKS) r.post(x, z, 0.25 * s, 0.5 * s);
  // What hangs: the ring of lamps, the lamps over the bar, the lanterns, and the coats and cups by the door.
  r.post(LAMP.x, LAMP.z, 0.62, LAMP.drop + 0.1, HEIGHT - LAMP.drop - 0.1);
  for (const [angle, radius] of BAR_LAMPS) r.post(...barPlace(angle, radius), 0.25, 1.25, HEIGHT - 1.25);
  for (const s of [-1, 1]) r.solid(s * LANTERN.x, LANTERN.y - 0.1, HALF_DEPTH - 0.18, 0.13, 0.28, 0.18);
}
