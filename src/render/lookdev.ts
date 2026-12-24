import { Color, Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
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
  const bulb = new SphereGeometry(0.058, 16, 12);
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
  const garland = new InstancedMesh(bulb, materials.glow('#fff2cd', 'row', { twinkle: 0.8 }), 21);
  for (let i = 0; i < 21; i++) {
    const x = (i - 10) * 0.31;
    garland.setMatrixAt(i, new Matrix4().makeTranslation(x, 1.05 + x * x * 0.04, -5));
    garland.setColorAt(i, new Color(['#ff433d', '#ffbf56', '#65adff', '#44ed9a'][i % 4]));
    if (i === 3 || i === 17) {
      const point = root.localToWorld(new Vector3(x, 1.05 + x * x * 0.04, -5));
      lights.addLamp({
        position: point.toArray(), intensity: 26, range: 5, color: '#ffac57', district: 'row', alwaysOn: true,
      });
    }
  }
  root.add(garland);
  lights.setRestoration('row', 1, 0);
  scene.add(root);
  return () => {
    if (pip) pip.visible = previousVisibility;
    lights.setRestoration('row', previous, 0);
    scene.remove(root);
    garland.dispose();
    for (const geometry of [ball, block, pane, bulb]) geometry.dispose();
  };
}
