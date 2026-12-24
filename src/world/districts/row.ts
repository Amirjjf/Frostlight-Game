import type { Vec3 } from '../../contracts';
import { steps } from '../kit/math';
import { snowPad } from '../kit/snow';
import { box } from '../kit/shapes';
import { ALLEY, COURT, LOTS, lotPoint, streetX, type Lot } from '../layout';
import { PAINT, STONE, TIMBER, WOOD, type BulbColor } from '../palette';
import { bow, ivy, wreath } from '../parts/greenery';
import { clods, courtGround, footprints, rowGround, sledTracks } from '../parts/ground';
import { anchorsOf, house } from '../parts/house';
import { lanternBody, wallLantern, windowUnit } from '../parts/openings';
import { barrel, bench, broom, cat, crate, festoon, gardenFir, gardenShrub, handcart, pottedFir, robin, shovel, sledge, stoneWall, streetLamp, well, woodpile } from '../parts/props';
import { cocoaCart, gift, streetTable } from '../parts/shop';
import { stud } from '../parts/timber';
import type { Site } from '../site';

/** Gingerbread Row: houses, street furniture, strings of bulbs, the alley and the hidden courtyard. */

const find = (id: string): Lot => LOTS.find((l) => l.spec.id === id)!;

/** Facing of a lot's front, for people standing at its door. */
export const headingOf = (lot: Lot) => Math.atan2(Math.sin(lot.ry), Math.cos(lot.ry));

export function buildRow(site: Site): void {
  const south = site.chunk('row-south'), mid = site.chunk('row-mid'), north = site.chunk('row-north'), court = site.chunk('row-court');
  const part = (z: number) => (z > 76.5 ? south : z > 57 ? mid : north);
  const { data } = site;

  // Ground goes into chunks of its own: it receives shadows but never casts them.
  rowGround(site, [{ site: site.chunk('row-south-ground'), z0: 64, z1: 97 }, { site: site.chunk('row-north-ground'), z0: 33.4, z1: 64 }]);
  courtGround(site.chunk('row-south-ground'));

  for (const lot of LOTS) {
    if (lot.district !== 'row') continue;
    const target = site.chunk(lot.chunk);
    house(target, lot.spec, { x: lot.x, z: lot.z, ry: lot.ry });
    if (lot.spec.id === 'gate') continue;
    const a = anchorsOf(lot.spec);
    const [dx, dz] = lotPoint(lot, a.doorX, 1.25);
    data.spot(`row-door-${lot.spec.id}`, dx, dz, headingOf(lot), 'row');
    if (a.shopX !== null) {
      const [sx, sz] = lotPoint(lot, a.shopX, 1.5);
      // Shoppers look at the window.
      data.spot(`row-shop-${lot.spec.id}`, sx, sz, headingOf(lot) + Math.PI, 'row');
    }
  }

  // ---- lamps, alternating along both sides
  const lampAt: [number, -1 | 1][] = [
    [92.6, 1], [87.0, -1], [81.0, 1], [76.6, -1], [70.6, 1], [67.4, -1], [59.8, 1], [58.6, -1], [54.2, 1], [50.2, -1], [47.0, 1], [40.4, -1], [39.6, 1], [33.6, -1],
  ];
  lampAt.forEach(([z, side], i) => {
    const s = part(z);
    const x = streetX(z) + side * 3.72;
    s.b.at({ x, z, ry: side * -Math.PI / 2 }, () => streetLamp(s, { wreath: i % 2 === 0, alwaysOn: i % 3 === 0 }));
    data.colliders.push({ shape: 'cylinder', position: [x, 1.5, z], radius: 0.17, halfHeight: 1.5 });
    // Where the lamplighter stands, on the street side and facing the post.
    data.spot(`row-lamp-${i + 1}`, x - side * 1.05, z, (side * Math.PI) / 2, 'row');
  });

  // ---- furniture at doors and corners; quiet snow between
  const put = (z: number, side: -1 | 1, off: number, turn: number, draw: (s: Site) => void, radius = 0, height = 0.5) => {
    const s = part(z);
    const x = streetX(z) + side * off;
    s.b.at({ x, z, ry: (side * -Math.PI) / 2 + turn }, () => draw(s));
    if (radius) data.colliders.push({ shape: 'cylinder', position: [x, height, z], radius, halfHeight: height });
    return [x, z] as const;
  };
  const seat = (id: string, z: number, side: -1 | 1, off = 3.75) => {
    const [x] = put(z, side, off, 0, (s) => bench(s));
    const ry = (side * -Math.PI) / 2;
    data.colliders.push({ shape: 'box', position: [x, 0.35, z], halfSize: [0.85, 0.35, 0.3], rotationY: ry });
    data.spot(id, x - side * 0.75, z, ry, 'row');
  };
  seat('row-bench-1', 84.1, 1, 3.8);
  seat('row-bench-2', 62.7, -1, 3.75);
  seat('row-bench-3', 49.4, 1, 3.85);

  put(94.0, -1, 3.5, 0.3, (s) => {
    crate(s, 0.62, 'fir');
    s.b.at({ x: 0.72, z: 0.1, ry: 0.4 }, () => crate(s, 0.5, 'apples'));
    s.b.at({ x: 0.1, y: 0.5, z: -0.02, ry: 0.6 }, () => gift(s, 0, 0, 0, 0.3));
  }, 0.75);
  put(92.2, -1, 3.95, 0, (s) => pottedFir(s, 1.6), 0.32);
  put(85.7, -1, 4.1, 0.05, (s) => { streetTable(s, 1.5, 'bread'); }, 0.55);
  put(84.4, -1, 4.0, 0, (s) => barrel(s), 0.32);
  put(83.6, -1, 4.15, 0.4, (s) => barrel(s), 0.32);
  // The cocoa cart stands behind Mrs. Nutmeg, between her door and her window.
  south.b.at({ x: 1.86, z: 79.75, ry: -Math.PI / 2 }, () => cocoaCart(south));
  data.colliders.push({ shape: 'box', position: [1.86, 0.6, 79.75], halfSize: [0.64, 0.6, 0.34], rotationY: -Math.PI / 2 });
  data.spot('row-cocoa-stall', 0.85, 79.7, Math.atan2(-2.85, 0.3), 'row');
  put(79.4, -1, 3.95, 0, (s) => pottedFir(s, 1.35, 'amber'), 0.3);
  put(77.4, 1, 3.7, 0.5, (s) => { s.b.at({ rx: -1.12, y: 0.62, z: -0.3 }, () => sledge(s, PAINT.red)); }, 0.35);
  put(75.8, -1, 3.9, 0.15, (s) => sledge(s, PAINT.green, true), 0);
  put(71.6, -1, 4.35, 0, (s) => {
    gift(s, -0.3, 0, 0, 0.5); gift(s, 0.28, 0, 0.1, 0.42); gift(s, -0.05, 0.42, 0, 0.3);
  }, 0.5);
  put(70.2, 1, 3.95, -0.1, (s) => crate(s, 0.66), 0.42);
  put(66.6, 1, 3.6, 0.2, (s) => {
    barrel(s);
    s.b.at({ x: 0.55, z: -0.2 }, () => barrel(s));
    s.b.at({ x: 0.05, y: 1.0, z: 0.02, ry: -0.6 }, () => robin(s.b));
  }, 0.5);
  put(60.4, -1, 3.75, 0.1, (s) => pottedFir(s, 1.7), 0.32);
  put(57.6, 1, 4.1, 0, (s) => pottedFir(s, 1.5, 'amber'), 0.32);
  put(48.6, -1, 3.6, 1.3, (s) => {
    handcart(s, () => {
      gift(s, -0.18, 0, -0.3, 0.42); gift(s, 0.16, 0, 0.12, 0.36); gift(s, -0.12, 0, 0.36, 0.3);
      s.b.at({ x: 0.1, y: 0.34, z: -0.2 }, () => gift(s, 0, 0, 0, 0.26));
    });
  }, 0.75);
  put(53.0, -1, 3.95, 0, (s) => crate(s, 0.55, 'apples'), 0.36);
  put(51.2, 1, 4.0, 0, (s) => streetTable(s, 1.3, 'gifts'), 0.5);
  put(44.0, -1, 4.2, 0, (s) => pottedFir(s, 1.8), 0.34);
  put(45.2, 1, 4.1, 0.2, (s) => {
    s.b.at({ rx: -1.2, y: 0.6, z: -0.25 }, () => sledge(s, PAINT.blue));
    s.b.at({ x: 0.75 }, () => barrel(s));
  }, 0.6);

  // Garden walls close the gaps beside the gate and at the mouth of the street.
  for (const [s, x, z, length, ry, height] of [[south, 7.6, 95.6, 3.6, 0, 2.4], [south, -7.6, 95.6, 3.6, 0, 2.4], [north, 5.9, 40.3, 1.9, Math.PI / 2, 2.1], [north, -6.0, 40.6, 2.4, Math.PI / 2, 2.1]] as const) {
    s.b.at({ x, z, ry }, () => stoneWall(s, length, height));
  }

  // Tools forgotten at the doors, and a cat on a warm step.
  leaning(south, 'lamplighter', 1.15, (s) => shovel(s.b));
  leaning(mid, 'three-sisters', -1.2, (s) => broom(s.b));
  leaning(mid, 'narrow', 1.0, (s) => shovel(s.b));
  leaning(north, 'corner-east', 1.1, (s) => broom(s.b));
  const sisters = find('three-sisters'), door = anchorsOf(sisters.spec);
  const [cx, cz] = lotPoint(sisters, door.doorX + 0.5, 0.42);
  mid.b.at({ x: cx, y: 0.17, z: cz, ry: sisters.ry + 0.3 }, () => cat(mid.b));

  strings(site, part);
  alley(site, mid, court);

  // People went from door to window today, and somebody pulled a sled up to the square.
  const line = (z0: number, z1: number, off: (t: number) => number): [number, number][] => steps(0, 1, 1 / Math.max(6, Math.abs(z1 - z0) / 1.4)).map((t) => {
    const z = z0 + (z1 - z0) * t;
    return [streetX(z) + off(t), z];
  });
  for (const [z0, z1, from, to] of [[93, 84, 0.4, -2.9], [86, 70, 2.9, 3.0], [83, 74.6, -2.9, -3.0], [72, 60, -2.8, -3.2], [66, 52, 3.1, 2.8], [58, 44, -3.1, -2.9], [50, 34, 3.0, 1.2]] as const) {
    footprints(mid, site.dice, line(z0, z1, (t) => from + (to - from) * t + Math.sin(t * 7) * 0.22));
  }
  sledTracks(mid, line(75, 58, (t) => -2.9 + t * 0.5 + Math.sin(t * 6) * 0.35));
  sledTracks(north, line(45, 32, (t) => 3.0 - t * 1.6 + Math.sin(t * 5) * 0.2));
  for (const side of [-1, 1]) clods(mid, line(93, 32, () => side * 3.5), 0.35, 1.5);
}

function leaning(site: Site, id: string, offset: number, draw: (s: Site) => void): void {
  const lot = find(id);
  const [x, z] = lotPoint(lot, anchorsOf(lot.spec).doorX + offset, 0.42);
  site.b.at({ x, y: 0.02, z, ry: lot.ry, rx: -0.2 }, () => draw(site));
}

/** Point on a facade in world space. */
const onFacade = (id: string, x: number, y: number, out = 0.06): Vec3 => {
  const lot = find(id);
  const floors = lot.spec.storeys.length ? lot.spec.jetty * (y > lot.spec.ground + lot.spec.storeys[0] ? Math.min(2, lot.spec.storeys.length) : 1) : 0;
  const [px, pz] = lotPoint(lot, x, floors + out);
  return [px, y, pz];
};

/** Bulbs across the street at different heights; every crossing hangs differently. */
function strings(site: Site, part: (z: number) => Site): void {
  const cross = (a: Vec3, c: Vec3, sag: number, colors: readonly BulbColor[], options: Parameters<typeof festoon>[5] = {}) => festoon(part((a[2] + c[2]) / 2), a, c, sag, colors, options);
  cross(onFacade('bakery', -2.6, 5.7), onFacade('lamplighter', 1.6, 5.2), 0.9, ['amber', 'red', 'amber', 'gold']);
  cross(onFacade('bakery', 3.6, 6.6), onFacade('cocoa', 3.6, 7.2), 1.1, ['amber']);
  cross(onFacade('clockmaker', 2.2, 5.5), onFacade('cocoa', -2.8, 5.2), 0.8, ['amber', 'red'], { fir: true, lantern: true });
  cross(onFacade('toymaker', -2.4, 5.6), onFacade('narrow', -2.4, 7.0), 1.0, ['gold', 'amber', 'red']);
  cross(onFacade('three-sisters', -3.6, 5.1), onFacade('narrow', 2.2, 5.0), 0.75, ['amber']);
  cross(onFacade('three-sisters', 2.6, 5.3), onFacade('guild', 3.2, 6.6), 1.1, ['amber', 'red', 'amber', 'orange']);
  cross(onFacade('chandler', -2.4, 6.4), onFacade('guild', -3.6, 5.6), 0.9, ['gold'], { fir: true, lantern: true });
  cross(onFacade('chandler', 2.6, 7.2), onFacade('gingerbread', 2.4, 5.3), 1.0, ['amber', 'orange']);
  cross(onFacade('corner-west', -3.2, 5.6), onFacade('gingerbread', -2.6, 5.2), 0.8, ['amber', 'red', 'gold']);
  cross(onFacade('corner-west', 2.4, 7.0), onFacade('corner-east', -2.6, 7.0), 1.1, ['amber']);
}

/** Side alley under a lantern beam, leading to a courtyard with a wishing well. */
function alley(site: Site, street: Site, court: Site): void {
  const { data } = site;
  const { b, dice } = court;
  const z = ALLEY.z;

  // Beam and lantern over the entrance invite the player in.
  for (const [x, y] of [[6.4, 3.35], [10.2, 3.1]] as const) {
    street.b.at({ x, y, z, ry: Math.PI / 2 }, () => {
      stud(street.b, dice, -2.5, 0, 2.5, 0, 0.24, TIMBER.dark, 0.06);
      street.b.at({ y: 0.12, z: 0.03 }, () => snowPad(street.b, 4.4, 0.12, 0.12, { step: 0.3, seed: x }));
    });
    street.b.at({ x, y: y - 0.86, z, s: 1.15 }, () => lanternBody(street));
    street.b.use('metal', '#2e3038');
    box(street.b, x, y - 0.2, z, 0.02, 0.3, 0.02, 0.004);
  }
  street.lamp(6.4, 2.75, z, 18, 8);
  street.b.at({ x: 6.55, y: 2.95, z, ry: -Math.PI / 2 }, () => wreath(street, 0, 0.62, 0.2, 0.3));

  // Small windows and clutter, so that the passage is somebody's back door and not just a gap.
  const flank = (id: string, side: -1 | 1, along: number, draw: (s: Site) => void) => {
    const lot = find(id);
    const [x, wz] = lotPoint(lot, side * (lot.spec.width / 2 + 0.04), -along);
    street.b.at({ x, z: wz, ry: lot.ry + (side * Math.PI) / 2 }, () => draw(street));
  };
  const pane = (y: number, w: number, h: number, variant: number, frame: string, wall: string) => (s: Site) =>
    s.b.at({ y }, () => windowUnit(s, { w, h, variant, frame, wall, applied: true, surround: 'stone', panes: 1 }));
  const narrow = find('narrow').spec, cocoa = find('cocoa').spec;
  flank('narrow', 1, 2.6, pane(1.15, 0.8, 1.0, 2, narrow.frame, narrow.plaster));
  flank('narrow', 1, 5.9, pane(1.15, 0.8, 1.0, 0, narrow.frame, narrow.plaster));
  flank('cocoa', -1, 4.1, pane(1.2, 0.9, 0.95, 1, cocoa.frame, cocoa.plaster));
  flank('cocoa', -1, 2.2, (s) => s.b.at({ y: 1.75, z: 0.03 }, () => wreath(s, 0, 0, 0.04, 0.27)));
  for (const [id, side, along, draw] of [['cocoa', -1, 6.0, barrel], ['narrow', 1, 4.2, (s: Site) => crate(s, 0.5, 'fir')]] as const) {
    flank(id, side, along, (s) => s.b.at({ z: 0.38 }, () => draw(s)));
    const lot = find(id);
    const [x, wz] = lotPoint(lot, side * (lot.spec.width / 2 + 0.4), -along);
    data.colliders.push({ shape: 'cylinder', position: [x, 0.5, wz], radius: 0.34, halfHeight: 0.5 });
  }

  // Walls of the courtyard; the west side is closed by the houses themselves.
  const { x0, x1, z0, z1 } = COURT;
  const walls: [number, number, number, number][] = [
    [(x0 + x1) / 2, z0, x1 - x0, 0], [(x0 + x1) / 2, z1, x1 - x0, 0], [x1, (z0 + z1) / 2, z1 - z0, Math.PI / 2],
    [x0 - 0.1, (z0 + z - ALLEY.half) / 2, z - ALLEY.half - z0, Math.PI / 2], [x0 - 0.1, (z1 + z + ALLEY.half) / 2, z1 - z - ALLEY.half, Math.PI / 2],
  ];
  for (const [x, wz, length, ry] of walls) {
    if (length < 0.4) continue;
    const height = x === x1 ? 2.5 : 2.2;
    b.at({ x, z: wz, ry }, () => stoneWall(court, length, height));
    data.colliders.push({ shape: 'box', position: [x, height / 2 + 1, wz], halfSize: [length / 2, height / 2 + 1, 0.3], rotationY: ry });
  }
  // The gaps between the walls and the back corners of the two houses.
  for (const s of [-1, 1]) data.colliders.push({ shape: 'box', position: [13.8, 2, z + s * (ALLEY.half + 0.45)], halfSize: [1.1, 2, 0.3] });

  b.at({ x: 20.6, z: 75.6, ry: -Math.PI / 2 + 0.25 }, () => { well(court); court.lamp(0, 1.3, 1.5, 12, 8); });
  court.lamp(24.0, 1.7, 74.5, 9, 6);
  data.colliders.push({ shape: 'cylinder', position: [20.6, 1.2, 75.6], radius: 1.0, halfHeight: 1.2 });
  data.spot('row-court-well', 19.1, 75.6, Math.PI / 2, 'row');

  b.at({ x: 18.6, z: 81.1, ry: Math.PI }, () => bench(court));
  data.colliders.push({ shape: 'box', position: [18.6, 0.35, 81.1], halfSize: [0.85, 0.35, 0.3] });
  data.spot('row-court-bench', 18.6, 80.3, Math.PI, 'row');
  data.spot('row-court-corner', 23.4, 70.4, -Math.PI / 4, 'row');

  b.at({ x: 16.6, z: 69.4 }, () => woodpile(court, 2.4, 6));
  data.colliders.push({ shape: 'box', position: [16.6, 0.5, 69.4], halfSize: [1.2, 0.5, 0.36] });
  b.at({ x: 18.2, z: 69.6, ry: 0.2 }, () => { barrel(court); b.at({ y: 1.0, ry: 0.8 }, () => robin(b)); });
  data.colliders.push({ shape: 'cylinder', position: [18.2, 0.5, 69.6], radius: 0.32, halfHeight: 0.5 });

  for (const [x, fz, h] of [[23.3, 80.4, 4.6], [24.0, 77.9, 3.0], [23.8, 69.8, 3.8]] as const) {
    gardenFir(court, x, fz, h);
    data.colliders.push({ shape: 'cylinder', position: [x, 1, fz], radius: 0.45, halfHeight: 1 });
  }
  for (const [x, fz, size] of [[24.1, 73.4, 0.5], [21.6, 81.2, 0.55], [21.3, 69.4, 0.45], [15.3, 72.4, 0.42]] as const) {
    gardenShrub(court, x, fz, size);
    data.colliders.push({ shape: 'cylinder', position: [x, 0.4, fz], radius: size * 0.95, halfHeight: 0.4 });
  }
  // Ivy and lanterns warm the bare stone.
  for (const [x, wz, ry, w, h] of [[24.72, 76.9, -Math.PI / 2, 1.9, 2.3], [24.72, 71.4, -Math.PI / 2, 1.6, 2.1], [19.7, 68.86, 0, 2.2, 2.0], [23.1, 68.86, 0, 1.3, 1.7], [16.9, 81.94, Math.PI, 1.6, 1.9], [20.4, 81.94, Math.PI, 1.8, 2.0]] as const) {
    b.at({ x, y: 0.08, z: wz, ry }, () => ivy(b, dice, w, h, 1.1));
  }
  for (const [x, wz, ry] of [[24.7, 74.5, -Math.PI / 2], [18.6, 68.9, 0]] as const) b.at({ x, z: wz, ry }, () => wallLantern(court, 0, 1.72, 0.04));
  footprints(court, dice, [[12.4, 75.2], [15.6, 75.5], [18.2, 73.6], [21, 72.4], [22.9, 70.9]]);
  footprints(court, dice, [[22.7, 71], [22.6, 74], [21.4, 78.2], [18.8, 79.9]]);
  for (let i = 0; i < 46; i++) {
    const t = i / 46, a = t * Math.PI * 13, r = 4.6 * 0.3 * (1 - t) * 0.92 + 0.05;
    court.bulb(23.3 + Math.sin(a) * r, 0.7 + t * 4.0, 80.4 + Math.cos(a) * r, i % 4 ? 'gold' : 'red', 0.045);
  }
  b.at({ x: 16.2, z: 80.6, ry: 2.2 }, () => streetLamp(court, { wreath: true }));
  data.colliders.push({ shape: 'cylinder', position: [16.2, 1.5, 80.6], radius: 0.17, halfHeight: 1.5 });
  // Both strings clear the roof of the well (2.95 m with its snow).
  festoon(court, [14.7, 4.3, 78.8], [24.9, 3.9, 73.2], 0.7, ['amber', 'red', 'gold']);
  festoon(court, [14.7, 4.5, 72.2], [24.9, 3.7, 78.4], 0.6, ['amber']);

  // Crates and a hidden present at the elbow of the alley.
  b.at({ x: 12.2, z: 73.95, ry: 0.15 }, () => {
    crate(court, 0.62);
    b.at({ x: 0.7, ry: 0.3 }, () => crate(court, 0.52, 'fir'));
  });
  data.colliders.push({ shape: 'box', position: [12.5, 0.4, 73.95], halfSize: [0.75, 0.4, 0.34] });
  b.use('stone', STONE.light);
  b.at({ x: 24.7, y: 1.5, z: 75.5, ry: -Math.PI / 2 }, () => {
    bow(b, 0, 0.2, 0.1, 0.4);
    b.use('planks', WOOD.old);
    box(b, 0, -0.5, 0.2, 1.2, 0.05, 0.26);
    for (const x of [-0.35, 0.05, 0.4]) b.at({ x, y: -0.47, z: 0.2, s: 0.55 }, () => lanternBody(court));
  });
}
