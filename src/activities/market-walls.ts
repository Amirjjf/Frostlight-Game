import { Mesh } from 'three';
import type { ColliderDesc, GameContext, WorldBuild } from '../contracts';
import { Dice } from '../world/kit/math';
import { Assembly, raise } from '../world/kit/scene';
import { stoneWall } from '../world/parts/props';
import { Site, WorldData } from '../world/site';

/** Close the two breaks between the glover, miller and potter. The lane to the arch remains open. */
export function marketWalls(context: GameContext, world: WorldBuild): () => void {
  const assembly = new Assembly();
  const site = new Site(assembly, new WorldData(), 'market', 'market-east-walls',
    new Dice(context.random('market:east-walls')), 1);
  const colliders: ColliderDesc[] = [];
  const height = 1.48;
  for (const [x, from, to] of [[98.15, -4.7, -2.35], [98.15, 5.85, 7.8]]) {
    const z = (from + to) / 2;
    const length = to - from;
    site.b.at({ x, z, ry: Math.PI / 2 }, () => stoneWall(site, length, height));
    colliders.push({ shape: 'box', position: [x, height / 2, z], halfSize: [0.21, height / 2, length / 2] });
  }
  const walls = raise(context.materials, assembly.bake({ min: [97, 0, -6], max: [100, 2, 9] }));
  (world.root.getObjectByName('market') ?? world.root).add(walls);
  const removeColliders = context.physics.addColliders(colliders);
  return () => {
    removeColliders();
    walls.removeFromParent();
    walls.traverse((part) => { if (part instanceof Mesh) part.geometry.dispose(); });
  };
}
