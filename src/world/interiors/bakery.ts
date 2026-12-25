import { BoxGeometry, Group, Mesh } from 'three';
import type { ColliderDesc, InteriorBuild, Vec3, WorldInput } from '../../contracts';

const X = 400;
const Z = 0;
const HALF_WIDTH = 4;
const HALF_DEPTH = 3.4;
const HEIGHT = 3.6;
const WALL = 0.25;

/** Crumble's bakery from the inside. A plain test room with the final measures, until the real one is built. */
export function bakeryRoom({ materials }: WorldInput): InteriorBuild {
  const root = new Group();
  root.name = 'interior-bakery';
  const colliders: ColliderDesc[] = [];
  const box = (position: Vec3, halfSize: Vec3, surface: 'planks' | 'plaster' | 'brick') => {
    const mesh = new Mesh(new BoxGeometry(halfSize[0] * 2, halfSize[1] * 2, halfSize[2] * 2), materials.surface(surface));
    mesh.position.set(...position);
    root.add(mesh);
    colliders.push({ shape: 'box', position, halfSize });
  };
  const middle = HEIGHT / 2;
  box([X, -WALL, Z], [HALF_WIDTH + 1, WALL, HALF_DEPTH + 1], 'planks');
  box([X, HEIGHT + WALL, Z], [HALF_WIDTH + 1, WALL, HALF_DEPTH + 1], 'plaster');
  for (const side of [-1, 1]) {
    box([X + side * (HALF_WIDTH + WALL), middle, Z], [WALL, middle, HALF_DEPTH], 'plaster');
    box([X, middle, Z + side * (HALF_DEPTH + WALL)], [HALF_WIDTH, middle, WALL], 'plaster');
  }
  box([X + HALF_WIDTH - 0.4, 0.7, Z - 0.6], [0.4, 0.7, 0.9], 'brick');

  return {
    id: 'bakery', root, doorSpot: 'row-door-bakery', colliders, height: HEIGHT,
    entry: [X, 0, Z + HALF_DEPTH - 0.9], entryFacing: Math.PI, exit: [X, 0, Z + HALF_DEPTH - 0.2],
    fire: [X + HALF_WIDTH - 0.8, 0.5, Z - 0.6],
    host: { npc: 'baker', position: [X - 1.2, 0, Z - 1.9], facing: 0.3 },
    bounds: { min: [X - HALF_WIDTH, Z - HALF_DEPTH], max: [X + HALF_WIDTH, Z + HALF_DEPTH] },
    lamps: [
      { position: [X - 1.6, 2.5, Z], color: '#ffb765', intensity: 9, range: 9, district: 'row', alwaysOn: true },
      { position: [X + HALF_WIDTH - 1.1, 0.8, Z - 0.6], color: '#ff8a3c', intensity: 7, range: 7, district: 'row', alwaysOn: true },
    ],
    views: new Map([['bakery-inside', { position: [X - 2.6, 1.9, Z + 2.9], target: [X + 1.4, 0.9, Z - 1.4], fov: 58 }]]),
    update() {},
  };
}
