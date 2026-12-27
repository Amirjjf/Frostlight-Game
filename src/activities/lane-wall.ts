import { Mesh } from 'three';
import type { GameContext, WorldBuild } from '../contracts';
import { Dice } from '../world/kit/math';
import { Assembly, raise } from '../world/kit/scene';
import { laneRise } from '../world/lanePlan';
import { stoneWall } from '../world/parts/props';
import { Site, WorldData } from '../world/site';

/** Close the gap between the hill gate's east pier and the adjoining stone wall. */
export function laneWall(context: GameContext, world: WorldBuild): () => void {
  const lane = world.root.getObjectByName('lane');
  if (!lane) return () => {};

  const from = { x: -74.36, z: -30.05 };
  const to = { x: -73.03, z: -31.51 };
  const x = (from.x + to.x) / 2;
  const z = (from.z + to.z) / 2;
  const y = laneRise(x, z) - 0.12;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const ry = Math.atan2(from.z - to.z, to.x - from.x);
  const height = 1.7;
  const assembly = new Assembly();
  const site = new Site(assembly, new WorldData(), 'lane', 'lane-hill-gate-wall',
    new Dice(context.random('lane:hill-gate-wall')), 1);
  site.b.at({ x, y, z, ry }, () => stoneWall(site, length, height));
  const wall = raise(context.materials, assembly.bake({
    min: [x - 2, y - 0.5, z - 2], max: [x + 2, y + 2, z + 2],
  }));
  lane.add(wall);
  const removeCollider = context.physics.addColliders([{
    shape: 'box', position: [x, y + height / 2, z], halfSize: [length / 2, height / 2, 0.23], rotationY: ry,
  }]);

  return () => {
    removeCollider();
    wall.removeFromParent();
    wall.traverse((part) => { if (part instanceof Mesh) part.geometry.dispose(); });
  };
}
