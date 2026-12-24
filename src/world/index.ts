import { Group, Mesh, PlaneGeometry } from 'three';
import type { WorldBuild, WorldInput } from '../contracts';

// Placeholder ground, replaced by tasks W1 and W2.
export async function buildWorld({ materials }: WorldInput): Promise<WorldBuild> {
  const root = new Group();
  const ground = new Mesh(new PlaneGeometry(220, 200), materials.surface('snow'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);
  return {
    root,
    colliders: [{ shape: 'box', position: [0, -0.5, 0], halfSize: [110, 0.5, 100] }],
    spots: new Map([['start', { id: 'start', position: [0, 0, 88], facing: Math.PI, district: 'row' }]]),
    paths: new Map(),
    views: new Map([['menu', { position: [4, 2.2, 95], target: [0, 1.5, 80] }]]),
    groundHeight: () => 0,
    groundKind: () => 'snow',
    districtAt: () => 'row',
    update() {},
  };
}
