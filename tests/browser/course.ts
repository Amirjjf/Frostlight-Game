import { BoxGeometry, Group, Mesh } from 'three';
import type { ColliderDesc, WorldBuild, WorldInput } from '../../src/contracts';

type Box = Extract<ColliderDesc, { shape: 'box' }>;
const wall: Box = { shape: 'box', position: [0, 1.5, -3], halfSize: [6, 1.5, 0.2] };
const ground: Box = { shape: 'box', position: [0, -0.5, 0], halfSize: [12, 0.5, 12] };

export async function buildWorld({ materials }: WorldInput): Promise<WorldBuild> {
  const root = new Group();
  for (const desc of [ground, wall]) {
    const [x, y, z] = desc.halfSize;
    const mesh = new Mesh(new BoxGeometry(x * 2, y * 2, z * 2),
      materials.surface(desc === wall ? 'stone' : 'snow'));
    mesh.position.set(...desc.position);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return {
    root,
    colliders: [ground, wall],
    spots: new Map([['start', { id: 'start', position: [0, 0, 0], facing: Math.PI, district: 'row' }]]),
    paths: new Map(),
    views: new Map([['menu', { position: [4, 2.2, 6], target: [0, 1, 0] }]]),
    groundHeight: () => 0,
    groundKind: () => 'snow',
    interiors: new Map(), districtAt: () => 'row',
    update() {},
  };
}
