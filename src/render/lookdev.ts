import { Group, InstancedMesh, Matrix4, Mesh, PlaneGeometry, SphereGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { GameContext, WorldBuild } from '../contracts';
import { COURSE, LIGHT_SECONDS, PIP_PLACE, shotAt, type Shot, TREE_TOP } from '../finale/course';
import { findArms } from '../npc/pose';
import { STARTING_LIGHT } from '../quests/data';
import { finaleLight } from './finale';
import { CityLights } from './lights';
import { districts } from './restoration';
import { finishes } from './tiles';

// ?lookdev=finale loops the effects with the staging camera, without
// completing a quest or sending save events. &freeze=12.3 seeks by scene
// seconds. Add &close for the socket or &view=... for a fixed city camera.
export function finaleStudy({ scene, lights, camera }: GameContext, params: URLSearchParams) {
  const light = finaleLight(scene);
  const ui = document.getElementById('ui');
  const hidden = ui?.hidden;
  if (ui) ui.hidden = true;
  const close = params.has('close'), fixed = params.has('view'), still = params.has('still');
  const shot: Shot = { position: [0, 0, 0], target: [0, 0, 0], fov: 50 };
  const hands: [number, number, number] = [PIP_PLACE[0], 1.3, PIP_PLACE[1] + 0.3];
  const left = new Vector3(), right = new Vector3();
  const pip = scene.getObjectByName('Pip');
  const arms = pip && findArms(pip);
  const previous = districts.map(id => lights.getRestoration(id));
  const square = lights instanceof CityLights ? lights.waves.square.value : null;
  let last = -1;
  return {
    update(dt: number, time: number) {
      const show = light.show;
      if (!show) return;
      const now = close ? COURSE.end : time % (COURSE.end + 1);
      if (last < 0) {
        for (const id of districts) if (id !== 'square') lights.setRestoration(id, 1, 0);
        lights.setRestoration('square', STARTING_LIGHT.square, 0);
        lights.setRestoration('square', 1, LIGHT_SECONDS, TREE_TOP);
      }
      // Seek the real restoration, including the distance delay on each lamp.
      if (square) square.progress = Math.max(0, Math.min(1, (now - COURSE.arrive) / LIGHT_SECONDS));
      if (pip) {
        pip.position.set(PIP_PLACE[0], 0, PIP_PLACE[1]);
        pip.rotation.y = 0;
        arms?.apply(now < COURSE.lift + 1.2 ? 'reach' : null, time, dt, false);
      }
      if (now !== last) {
        if (now < COURSE.lift) show.clear();
        else if (now >= COURSE.end) show.settle();
        else if (last < COURSE.lift || Math.abs(now - last - dt) > 0.00001) {
          if (arms) {
            arms.left.hand.getWorldPosition(left);
            arms.right.hand.getWorldPosition(right);
            left.add(right).multiplyScalar(0.5).toArray(hands);
            hands[1] += 0.12;
          }
          show.begin(hands, COURSE.arrive - COURSE.lift);
          show.update(now - COURSE.lift, time);
        }
        last = now;
      }
    },
    aim() {
      if (fixed) return;
      shotAt(last, still, shot);
      if (close) {
        camera.position.set(-0.74, 24.95, 3.25);
        camera.lookAt(0, 25.87, 0);
        camera.fov = 37;
      } else {
        camera.position.set(...shot.position);
        camera.lookAt(...shot.target);
        camera.fov = shot.fov;
      }
      camera.updateProjectionMatrix();
    },
    dispose() {
      if (ui) ui.hidden = hidden ?? false;
      districts.forEach((id, i) => lights.setRestoration(id, previous[i], 0));
    },
  };
}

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
