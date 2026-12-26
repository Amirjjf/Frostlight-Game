import type { InteriorBuild, WorldInput } from '../../contracts';
import { NEAR } from '../kit/builder';
import { Dice, steps } from '../kit/math';
import { hang, surface } from '../kit/shapes';
import { bow } from '../parts/greenery';
import { breadShelves, counter, doughTable, dresser, oven, potRail, sack } from './bakehouse';
import { armchair, braidedRug, doormat, indoorTree, pegs, pendulum, presents, sideTable, sled, sleepingCat, wallClock, wallLantern } from './home';
import { dryWreath, fireplace, framing, greens } from './hearth';
import { Room } from './room';
import { swags } from './fairyLights';
import { figure } from './lightFigures';
import { casement, floorboards, hewn, nightView, pendant, plasterWall, roomDoor, wainscot, type RoomWindow } from './shell';
import { CREAM, HONEY, RUBY } from './tones';

const X = 400;
const Z = 0;
const HALF_WIDTH = 4;
const HALF_DEPTH = 3.4;
const HEIGHT = 3.6;
const WALL = 0.25;

/** Middle of the hearth on the back wall. */
const FIRE_X = 1.85;
const PANEL = 0.94;
const BACK_WINDOW: RoomWindow = { x: -0.12, y: 1.02, w: 1.24, h: 1.28 };
/** Along the right wall, where local X runs towards the door. */
const SIDE_WINDOW: RoomWindow = { x: -0.72, y: 1.02, w: 1.24, h: 1.28 };
const COUNTER = { x: -2.76, z: -1.3, w: 2.46, d: 0.64 } as const;
const OVEN = { x: -3.24, z: -2.66, turn: 0.66 } as const;
const CHAIR = { x: 3.12, z: -0.98, turn: -1.12 } as const;
const RUG = { x: 1.42, z: -0.72, radius: 1.12 } as const;
const DRESSER_Z = 1.22;
const CAT = { x: 0.82, z: -1.32, turn: 0.5 } as const;

/**
 * Crumble's bakery from the inside. The first picture is the one over Pip's shoulder at the door: oven, counter and
 * baker on the left, the night in the window behind Pip's hat, the fire on the right.
 */
export function bakeryRoom({ materials, random }: WorldInput): InteriorBuild {
  const dice = new Dice(random('interior:bakery'));
  const r = new Room(dice, [X, Z], [HALF_WIDTH, HALF_DEPTH], HEIGHT);
  // Nobody ever sees a room from far away, so nothing is made for the distance.
  let inner: () => void = () => build(r);
  for (const builder of [r.shell, r.b, r.lit, r.embers, r.glass, r.panes]) {
    const next = inner;
    inner = () => builder.only(NEAR, next);
  }
  inner();
  solids(r);

  // The fire, the two pendants, the oven, the lantern by the door, the tree, and the blue of the window.
  r.lamp(FIRE_X, 0.62, -2.72, '#ff7a2c', 1.0, 2.4);
  r.lamp(FIRE_X - 0.05, 0.9, -1.8, '#ff9f4e', 5.4, 7.2);
  r.lamp(-2.1, 1.98, -0.62, '#ffcb8c', 3.6, 5.2);
  r.lamp(0.7, 2.62, 0.0, '#ffc98a', 4.0, 5.8);
  r.lamp(-2.55, 1.2, -1.9, '#ff8c40', 1.5, 2.6);
  r.lamp(3.2, 1.35, -2.15, '#ffc987', 1.4, 2.8);
  r.lamp(LANTERN.x, LANTERN.y - 0.15, HALF_DEPTH - 0.5, '#ffb469', 3.6, 6.8);
  r.lamp(BACK_WINDOW.x, 1.75, -3.02, '#6f94ff', 1.0, 2.1);

  const { root, tick } = r.finish(materials);
  root.name = 'interior-bakery';
  root.position.set(X, 0, Z);
  const cat = sleepingCat(materials, 1);
  cat.position.set(CAT.x, 0.022, CAT.z);
  cat.rotation.y = CAT.turn;
  const bob = pendulum(materials);
  bob.position.set(CLOCK.x, CLOCK.y - 0.26, -HALF_DEPTH + 0.06);
  root.add(cat, bob);
  root.updateMatrixWorld(true);

  return {
    id: 'bakery', root, doorSpot: 'row-door-bakery', colliders: r.colliders, height: HEIGHT,
    entry: [X, 0, Z + HALF_DEPTH - 2.6], entryFacing: Math.PI, exit: [X, 0, Z + HALF_DEPTH - 0.2],
    fire: [X + FIRE_X, 0.5, Z - 2.65],
    host: { npc: 'baker', position: [X - 1.02, 0, Z - 1.72], facing: 0.38 },
    bounds: { min: [X - HALF_WIDTH, Z - HALF_DEPTH], max: [X + HALF_WIDTH, Z + HALF_DEPTH] },
    lamps: r.lamps.map((lamp) => ({ ...lamp, position: r.world(lamp.position) })),
    views: new Map([
      ['bakery-inside', { position: [X + 0.1, 1.86, Z + 3.12], target: [X + 0.02, 1.2, Z - 2.4], fov: 62 }],
      ['bakery-fire', { position: [X + 0.72, 0.84, Z + 0.5], target: [X + 1.86, 0.9, Z - 2.9], fov: 54 }],
    ]),
    update(_, time) {
      tick(time);
      // The cat breathes, the clock keeps time.
      const breath = Math.sin(time * 1.35);
      cat.scale.set(1 + breath * 0.006, 1 + breath * 0.022, 1 + breath * 0.006);
      bob.rotation.z = 0.16 * Math.sin(time * 4.2);
    },
  };
}

/** On the post left of the door, as seen from the street. */
const LANTERN = { x: -1.7, y: 2.05 } as const;
const CLOCK = { x: BACK_WINDOW.x, y: 2.93 } as const;

function build(r: Room): void {
  const { b, shell, dice } = r;
  const hole = ({ x, y, w, h }: RoomWindow) => ({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h });
  floorboards(shell, dice, -HALF_WIDTH, HALF_WIDTH, -HALF_DEPTH, HALF_DEPTH);

  // ---- walls: back, right, left and the one with the door
  const back = { z: -HALF_DEPTH }, right = { x: HALF_WIDTH, ry: -Math.PI / 2 }, left = { x: -HALF_WIDTH, ry: Math.PI / 2 }, front = { z: HALF_DEPTH, ry: Math.PI };
  shell.at(back, () => {
    plasterWall(shell, -HALF_WIDTH, HALF_WIDTH, 0, HEIGHT, [hole(BACK_WINDOW)], 1);
    wainscot(shell, dice, -HALF_WIDTH, HALF_WIDTH, PANEL, [[FIRE_X - 1.12, FIRE_X + 1.12]]);
  });
  shell.at(right, () => {
    plasterWall(shell, -HALF_DEPTH, HALF_DEPTH, 0, HEIGHT, [hole(SIDE_WINDOW)], 4);
    wainscot(shell, dice, -HALF_DEPTH, HALF_DEPTH, PANEL);
  });
  shell.at(left, () => {
    plasterWall(shell, -HALF_DEPTH, HALF_DEPTH, 0, HEIGHT, [], 7);
    wainscot(shell, dice, -HALF_DEPTH, HALF_DEPTH, PANEL);
  });
  shell.at(front, () => {
    plasterWall(shell, -HALF_WIDTH, HALF_WIDTH, 0, HEIGHT, [], 11);
    wainscot(shell, dice, -HALF_WIDTH, HALF_WIDTH, PANEL, [[-0.7, 0.7]]);
  });
  r.at(back, () => { casement(r, BACK_WINDOW); nightView(r, BACK_WINDOW.x, BACK_WINDOW.y, 3); });
  r.at(right, () => { casement(r, SIDE_WINDOW); nightView(r, SIDE_WINDOW.x, SIDE_WINDOW.y, 6); });
  b.at(back, () => framing(b, dice, [-3.92, -0.92, 0.66, 3.92], HEIGHT, -HALF_WIDTH, HALF_WIDTH, [[3.88, -1]]));
  b.at(right, () => framing(b, dice, [-1.55, 0.12, 2.62], HEIGHT, -HALF_DEPTH, HALF_DEPTH, [[-1.55, -1], [0.12, 1], [2.62, -1]]));
  b.at(left, () => framing(b, dice, [-1.0, 0.75, 2.5], HEIGHT, -HALF_DEPTH, HALF_DEPTH, [[-1.0, 1], [0.75, 1], [2.5, -1]]));
  b.at(front, () => framing(b, dice, [-3.92, -1.7, 1.7, 3.92], HEIGHT, -HALF_WIDTH, HALF_WIDTH, [[-1.7, -1], [1.7, 1]]));

  // ---- ceiling: boards over joists that lead into the picture, carried by one great beam
  shell.use('planks', HONEY.panel, 0.92);
  const xs = steps(-HALF_WIDTH, HALF_WIDTH, 0.2), zs = steps(-HALF_DEPTH, HALF_DEPTH, 0.2);
  surface(shell, xs.length, zs.length, (i, j, out) => { out[0] = xs[i]; out[1] = HEIGHT; out[2] = zs[j]; }, { uv: (i, j) => [zs[j], xs[i]] });
  for (let i = 0; i < 7; i++) {
    const x = -3.42 + i * 1.14 + dice.spread(0.03);
    hewn(shell, dice, [x, HEIGHT - 0.1, -HALF_DEPTH], [x, HEIGHT - 0.1, HALF_DEPTH], 0.15, 0.2);
  }
  hewn(shell, dice, [-HALF_WIDTH, HEIGHT - 0.31, -0.62], [HALF_WIDTH, HEIGHT - 0.31, -0.62], 0.25, 0.27, HONEY.beam);
  b.at({ y: 3.32, z: -0.47 }, () => swags(r, 7.64, 4, 0.24));
  b.at({ x: -1.66, y: 2.52, z: -3.04 }, () => swags(r, 1.32, 1, 0.12));
  b.at(right, () => {
    b.at({ x: DRESSER_Z, y: 2.04, z: 0.31 }, () => swags(r, 1.3, 1, 0.1));
    figure(r, 'snowman', -2.36, 1.62, 0.1, 0.88);
    for (const x of [0.83, 1.57]) figure(r, 'cane', x, 2.26, 0.1, 0.65);
  });
  b.at(left, () => {
    figure(r, 'sleigh', -0.56, 1.58, 0.05, 0.72);
    figure(r, 'deer', 0.27, 1.68, 0.05, 0.72);
    figure(r, 'star', 1.55, 1.6, 0.1, 0.64);
  });
  for (const s of [-1, 1]) hewn(b, dice, [s * (HALF_WIDTH - 0.05), HEIGHT - 1.15, -0.62], [s * (HALF_WIDTH - 0.72), HEIGHT - 0.4, -0.62], 0.13, 0.14);

  // ---- the fire and what gathers around it
  r.at({ x: FIRE_X, z: -HALF_DEPTH }, () => fireplace(r));
  shell.at({ x: RUG.x, z: RUG.z }, () => braidedRug(shell, dice, RUG.radius));
  r.at({ x: CHAIR.x, z: CHAIR.z, ry: CHAIR.turn }, () => armchair(r));
  r.at({ x: 3.5, z: 0.08 }, () => sideTable(r));
  r.at({ x: 3.5, z: -2.84 }, () => indoorTree(r, 1.95, 0.47));
  const ruby = ['#b8262f', CREAM] as const, green = ['#2f6d4c', '#dcb055'] as const, cream = [CREAM, '#b8262f'] as const;
  presents(r, [[3.02, -2.16, 0.28, ruby], [3.44, -2.1, 0.32, green], [3.78, -2.2, 0.22, ruby], [3.24, -1.92, 0.17, cream]]);

  // ---- the bakery
  r.at({ x: OVEN.x, z: OVEN.z, ry: OVEN.turn }, () => oven(r));
  r.at({ x: COUNTER.x, z: COUNTER.z }, () => counter(r, COUNTER.w, COUNTER.d));
  r.at({ x: -1.66, z: -HALF_DEPTH }, () => breadShelves(r, 1.32));
  r.at({ x: -2.35, y: 2.5, z: -1.18 }, () => potRail(r, 2.5, HEIGHT - 2.6));
  r.at({ x: -3.42, z: 0.98, ry: Math.PI / 2 }, () => doughTable(r, 1.5, 0.82));
  b.at({ x: -3.56, z: 2.18, ry: 1.2 }, () => sack(b, dice, 1.08, true));
  b.at({ x: -3.6, z: 2.86, ry: 1.9 }, () => sack(b, dice, 1.0, false));
  b.at({ x: -3.0, z: 2.92, ry: 2.6 }, () => sack(b, dice, 0.86, false));

  // ---- lamps
  r.at({ x: -2.1, y: HEIGHT - 0.2, z: -0.62 }, () => pendant(r, 1.02));
  r.at({ x: 0.7, y: HEIGHT - 0.2, z: 0.0 }, () => pendant(r, 0.42));

  // ---- window sills, clock, door side
  r.at({ x: BACK_WINDOW.x, y: BACK_WINDOW.y + 0.016, z: -HALF_DEPTH + 0.04 }, () => {
    r.candle(-0.4, 0, -0.02, 0.15, 0.034);
    r.candle(-0.29, 0, 0.05, 0.09, 0.038, '#d8a866');
  });
  b.at({ x: CLOCK.x, y: CLOCK.y, z: -HALF_DEPTH + 0.01 }, () => wallClock(b));
  r.at(front, () => {
    roomDoor(r, 1.12, 2.18);
    dryWreath(r, 0, 1.52, 0.12, 0.2);
    // Fir over the door, the lantern on its post, the sled waiting for the morning.
    greens(r, hang([-0.78, 2.3, 0.14], [0.78, 2.3, 0.14], -0.24, 10), 0.72, 0.17);
    for (const s of [-1, 1]) bow(b, s * 0.8, 2.3, 0.2, 0.1, RUBY);
    r.at({ x: -LANTERN.x, y: LANTERN.y, z: 0.12 }, () => wallLantern(r));
    b.at({ x: -2.5, y: 1.62, rz: 0.12 }, () => sled(b));
    r.at({ x: 2.35, y: 1.72 }, () => pegs(r));
  });
  r.at({ x: HALF_WIDTH, z: DRESSER_Z, ry: -Math.PI / 2 }, () => dresser(r, 1.3));
  shell.at({ x: 0, z: HALF_DEPTH - 0.42 }, () => doormat(shell, 0.95, 0.52));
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
  // Breast and hood, mantel, and the fender around the hearthstone.
  r.solid(FIRE_X, 0.8, -3.0, 1.18, 0.8, 0.42);
  r.solid(FIRE_X, 2.6, -3.05, 0.9, 1.0, 0.36);
  r.solid(FIRE_X, 1.55, -2.95, 1.46, 0.12, 0.5);
  r.solid(FIRE_X, 0.2, -2.32, 1.1, 0.2, 0.32);
  r.post(FIRE_X + 1.3, -2.42, 0.13, 0.85);
  r.post(FIRE_X - 1.52, -3.04, 0.26, 0.6);
  r.solid(CHAIR.x, 0.35, CHAIR.z, 0.46, 0.35, 0.42, CHAIR.turn);
  r.solid(CHAIR.x - Math.sin(CHAIR.turn) * 0.3, 0.68, CHAIR.z - Math.cos(CHAIR.turn) * 0.3, 0.42, 0.68, 0.14, CHAIR.turn);
  r.post(3.5, 0.08, 0.25, 0.7);
  r.post(3.5, -2.84, 0.45, 2.0);
  r.solid(3.42, 0.2, -2.18, 0.56, 0.2, 0.18);
  r.post(CAT.x, CAT.z, 0.24, 0.2);
  // Bakery.
  r.post(OVEN.x, OVEN.z, 0.82, 1.75);
  r.solid(OVEN.x + Math.sin(OVEN.turn) * 0.72, 0.7, OVEN.z + Math.cos(OVEN.turn) * 0.72, 0.42, 0.7, 0.2, OVEN.turn);
  r.solid(COUNTER.x, 0.41, COUNTER.z, COUNTER.w / 2 + 0.03, 0.41, COUNTER.d / 2);
  r.solid(COUNTER.x - 0.5, 1.05, COUNTER.z, 0.66, 0.24, 0.26);
  r.solid(-1.66, 1.3, -3.19, 0.69, 1.3, 0.22);
  r.solid(-2.35, 2.28, -1.16, 1.28, 0.3, 0.14);
  r.solid(-3.42, 0.41, 0.98, 0.42, 0.41, 0.76);
  r.post(-3.56, 2.18, 0.3, 0.6);
  r.post(-3.6, 2.86, 0.3, 0.7);
  r.post(-3.0, 2.92, 0.26, 0.6);
  // The dresser's shelves are shallower than its cupboard, which leaves the camera room above it.
  r.solid(HALF_WIDTH - 0.21, 0.45, DRESSER_Z, 0.22, 0.45, 0.67);
  r.solid(HALF_WIDTH - 0.13, 1.48, DRESSER_Z, 0.13, 0.58, 0.67);
  // Pendants.
  r.post(-2.1, -0.62, 0.24, 1.4, 2.15);
  r.post(0.7, 0, 0.24, 0.85, 2.75);
  // The lantern beside the door.
  r.solid(LANTERN.x, LANTERN.y - 0.1, HALF_DEPTH - 0.18, 0.13, 0.28, 0.18);
}
