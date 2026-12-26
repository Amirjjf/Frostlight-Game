import type { Vec3 } from '../../contracts';
import { LightWork } from '../kit/lightwork';
import { LOTS } from '../layout';
import { LIGHT, SPARK } from '../palette';
import { bareTree } from '../parts/bareTree';
import { anchorsOf } from '../parts/house';
import { angelOfLight, caneOfLight, giftOfLight, reindeer, reins, sleighOfLight, snowmanOfLight, stand, starOfLight } from '../parts/lightFigures';
import type { Site } from '../site';
import { groundHeight } from '../terrain';

/**
 * Where the figures of light stand: in groups that tell something, beside the ways and never on them, and on two roofs.
 * The random numbers of the world stay untouched.
 */

/** Something that can be walked around: `half` sizes along its own axes. */
function put(site: Site, name: string, x: number, z: number, ry: number, half: readonly [number, number], height: number, draw: () => void, s = 1, shine: string = SPARK.white): void {
  const colors = [SPARK.gold, shine];
  // A long body lights a long patch of snow.
  if (half[0] === half[1]) site.shine(x, z, colors, 4.5);
  else for (const k of [-0.7, 0.7]) site.shine(x + Math.cos(ry) * half[0] * s * k, z - Math.sin(ry) * half[0] * s * k, colors, 4);
  site.b.part(`light-${name}`, () => site.b.at({ x, y: groundHeight(x, z) - 0.02, z, ry, s }, draw));
  if (half[0] === half[1]) site.data.colliders.push({ shape: 'cylinder', position: [x, (height * s) / 2, z], radius: half[0] * s, halfHeight: (height * s) / 2 });
  else site.data.colliders.push({ shape: 'box', position: [x, (height * s) / 2, z], halfSize: [half[0] * s, (height * s) / 2, half[1] * s], rotationY: ry });
}

const DEER = [0.95, 0.2] as const;

export function rowLights(site: Site): void {
  const mid = site.chunk('row-mid'), north = site.chunk('row-north'), court = site.chunk('row-court');

  // Sugar canes line the last steps to the square, presents between them.
  for (const side of [-1, 1]) {
    for (const [i, z] of [34.6, 36.6, 38.6].entries()) put(north, `cane-${side}-${z}`, side * 4.35, z, side > 0 ? Math.PI : 0, [0.12, 0.12], 2.2, () => caneOfLight(north, 2.3 - (i % 2) * 0.35, 0.085, i % 2 ? SPARK.green : SPARK.ruby));
    put(north, `gift-${side}`, side * 4.55, 35.6, 0.3 * side, [0.3, 0.3], 0.6, () => giftOfLight(north, 0.5, 0.5, 0.5, side > 0 ? SPARK.blue : SPARK.ruby, SPARK.white));
  }

  // In the courtyard a doe grazes with her fawn below a tree of ice.
  put(court, 'doe', 17.3, 71.2, 0.35, DEER, 1.5, () => reindeer(court, 'graze', { body: SPARK.warm }), 0.86);
  put(court, 'fawn', 19.5, 70.7, 2.6, DEER, 1.3, () => reindeer(court, 'stand', { young: true }), 0.55);
  bareTree(court, 22.3, 79.4, 4.6, LIGHT.ice, 11);
  court.data.colliders.push({ shape: 'cylinder', position: [22.3, 1.5, 79.4], radius: 0.25, halfHeight: 1.5 });

  // On the ridge of the three sisters' house a sleigh waits for the night to end.
  const sisters = LOTS.find((lot) => lot.spec.id === 'three-sisters')!, top = anchorsOf(sisters.spec).top - 0.05;
  const ridge = (along: number, lift: number, draw: () => void, rz = 0) => mid.b.part('light-roof-team', () => mid.b.at({ x: sisters.x, z: sisters.z, ry: sisters.ry }, () => mid.b.at({ x: along, y: top + lift, z: (sisters.spec.jetty - sisters.spec.depth) / 2, rz }, draw)));
  ridge(-2.0, 0.12, () => sleighOfLight(mid));
  ridge(0.75, 0.3, () => reindeer(mid, 'stand'), 0.05);
  ridge(2.95, 0.62, () => reindeer(mid, 'leap', { nose: true }));
}

export function squareLights(site: Site): void {
  const { b } = site;

  // Two reindeer pull the wooden sleigh beside the way in.
  const pull = { x: -8.4, z: 26.7, ry: 0.5 };
  for (const side of [1, -1]) {
    const x = pull.x + Math.cos(pull.ry) * 2.75 + Math.sin(pull.ry) * side * 0.5, z = pull.z - Math.sin(pull.ry) * 2.75 + Math.cos(pull.ry) * side * 0.5;
    put(site, `team-${side}`, x, z, pull.ry, DEER, 1.7, () => reindeer(site, 'stand', { nose: side > 0, body: side > 0 ? SPARK.white : SPARK.warm }), 0.86);
  }
  b.part('light-reins', () => b.at({ x: pull.x, y: 0.02, z: pull.z, ry: pull.ry }, () => reins(site, [1.0, 1.05, 0.36], [3.05, 1.02, 0], 0.5)));

  // The snowman greets whoever comes out of the Row, his presents beside him.
  put(site, 'snowman', 2.95, 22.5, -0.32, [0.5, 0.5], 2.1, () => snowmanOfLight(site), 0.95);
  put(site, 'snowman-gift', 4.05, 22.2, 0.3, [0.36, 0.36], 0.7, () => giftOfLight(site, 0.62, 0.55, 0.62, SPARK.blue, SPARK.gold), 1, SPARK.blue);

  // Left and right of the great tree, where every look from the Row ends: a leaping reindeer and an angel.
  put(site, 'leap-tree', -10.4, 6, 0.15, DEER, 2.2, () => { stand(site, 0.1, 1.05, 1); reindeer(site, 'leap', { nose: true }); }, 1.3);
  put(site, 'angel', 10.6, 5.6, Math.PI + 0.1, [0.5, 0.5], 2.1, () => angelOfLight(site), 1.35);

  // West of the tree reindeer come out of the wood.
  put(site, 'leap-west', -14.6, -5.0, 0.35, DEER, 2.2, () => { stand(site, 0.1, 1.05, 1); reindeer(site, 'leap'); }, 1.05);
  put(site, 'graze-west', -18.9, -4.4, -0.5, DEER, 1.4, () => reindeer(site, 'graze', { body: SPARK.warm }), 0.95);

  // A comet beside the market, on a pole of light, and presents where it points.
  put(site, 'comet-gift', 20.6, 4.3, 0.5, [0.32, 0.32], 0.7, () => giftOfLight(site, 0.56, 0.5, 0.56, SPARK.ruby, SPARK.white), 1, SPARK.ruby);
  put(site, 'comet-gift-2', 21.5, 5, -0.2, [0.26, 0.26], 0.7, () => giftOfLight(site, 0.42, 0.66, 0.42, SPARK.green, SPARK.gold), 1, SPARK.green);
  put(site, 'comet', 21.6, 3.6, -Math.PI / 2 + 0.2, [0.2, 0.2], 2.4, () => {
    new LightWork(site).line([[0, 0, 0], [0, 2, 0]], SPARK.white, { every: 0.05, wire: 0.03 });
    b.at({ y: 2.6, rz: 0.2 }, () => starOfLight(site, 0.62, true));
  });

  // Sleigh and team take off from the roof of the music house, over the moon.
  const music = LOTS.find((lot) => lot.spec.id === 'square-music')!;
  b.part('light-flight', () => b.at({ x: music.x, y: anchorsOf(music.spec).top + 0.15, z: music.z, ry: music.ry }, () => b.at({ x: 0.5, z: -music.spec.depth / 2 }, () => {
    b.at({ x: -3.2, s: 1.6 }, () => sleighOfLight(site));
    // One behind the other on a curve that climbs, so that every one of them is a clear shape.
    const team = [[0.9, 0.9, 0.12], [4.5, 2.7, 0.2], [8.0, 5.0, 0.26], [11.3, 7.6, 0.3]] as const;
    let from: Vec3 = [-1.5, 1.7, 0.5];
    for (const [i, [x, y, rz]] of team.entries()) {
      b.at({ x, y, s: 1.4, rz }, () => reindeer(site, 'leap', { nose: i === team.length - 1 }));
      reins(site, from, [x + 0.35, y + 2, 0], 0.22);
      from = [x + 0.35, y + 2, 0.22];
    }
  })));

  // Bare trees wound with light, one like ice and one like candles.
  for (const [x, z, h, mix, seed] of [[-17.2, -10.6, 6.2, LIGHT.ice, 5], [21.6, 12.9, 5.4, LIGHT.white, 23]] as const) {
    bareTree(site, x, z, h, mix, seed);
    site.data.colliders.push({ shape: 'cylinder', position: [x, 1.5, z], radius: 0.28, halfHeight: 1.5 });
  }
}
