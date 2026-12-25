import { Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { GameContext, WorldBuild } from '../contracts';
import { finishes } from './tiles';

// ?lookdev&view=menu positions the samples relative to the world's menu camera.
export function mountLookdev({ scene, materials, lights }: GameContext, world: WorldBuild) {
  const view = world.views.get('menu');
  if (!view) return;
  const pip = scene.getObjectByName('Pip');
  const previousVisibility = pip?.visible ?? true;
  if (pip) pip.visible = false;
  const root = new Group();
  const previous = lights.getRestoration('row');
  root.position.fromArray(view.position);
  root.rotation.y = Math.atan2(view.position[0] - view.target[0], view.position[2] - view.target[2]);
  const ball = new SphereGeometry(0.255, 48, 32);
  const block = new RoundedBoxGeometry(0.53, 0.53, 0.47, 4, 0.069);
  block.deleteAttribute('uv');
  const pane = new PlaneGeometry(0.75, 1.05);
  const bulb = new SphereGeometry(0.046, 16, 12);
  const ids = Object.keys(finishes) as (keyof typeof finishes)[];
  for (let i = 0; i < ids.length; i++) {
    const sample = new Mesh(i % 2 ? block : ball, materials.surface(ids[i]));
    sample.position.set((i % 10 - 4.5) * 0.64, -1.32 + Math.floor(i / 10) * 0.65, -4.65);
    sample.rotation.set(0.13, 0.32, 0);
    sample.castShadow = sample.receiveShadow = true;
    root.add(sample);
  }
  for (let i = 0; i < 4; i++) {
    const window = new Mesh(pane, materials.window('row', i));
    window.position.set((i - 1.5) * 1.07, 0.35, -5.15);
    root.add(window);
  }
  const colours = ['#ffb65c', '#3f8cff', '#35c46a', '#ff3b4e', '#ff7fb0', '#ffd58a'];
  const strands = colours.map((colour, i) => {
    const strand = new InstancedMesh(bulb, materials.glow(colour, 'row', { intensity: 3 }), 4);
    const x = (i - 2.5) * 0.42;
    for (const [j, distance] of [3, 5, 20, 40].entries()) {
      strand.setMatrixAt(j, new Matrix4().makeTranslation(x, [1.32, 1.72, 5.9, 15.6][j], -distance));
    }
    if (i === 1 || i === 4) {
      const point = root.localToWorld(new Vector3(x, 1.05, -5));
      lights.addLamp({
        position: point.toArray(), intensity: 8, range: 5, color: colour, district: 'row', alwaysOn: true,
      });
    }
    root.add(strand);
    return strand;
  });
  lights.setRestoration('row', 1, 0);
  scene.add(root);
  return () => {
    if (pip) pip.visible = previousVisibility;
    lights.setRestoration('row', previous, 0);
    scene.remove(root);
    for (const strand of strands) strand.dispose();
    for (const geometry of [ball, block, pane, bulb]) geometry.dispose();
  };
}
