import { Mesh, PlaneGeometry, PointLight, Vector3 } from 'three';
import type { GameContext, Gesture, Mood, Motion, SnowfolkLook } from '../contracts';
import { createSnowfolk, PIP } from '../character';

// ?lookdev=pip&pose=walk&angle=30&distance=3&freeze=1.2
// Angles in degrees from the front. Omit angle for the turntable.
export function pipStudy({ scene, camera, materials }: GameContext, params: URLSearchParams) {
  const ui = document.getElementById('ui');
  const hidden = ui?.hidden;
  if (ui) ui.hidden = true;
  const centre = new Vector3();
  const look: SnowfolkLook = { ...PIP };
  if (params.get('npc') === 'baker') Object.assign(look, {
    hat: 'baker', hatColor: '#f6dfc3', wrap: 'apron', wrapColor: '#356477', prop: 'basket', roundness: 0.95,
  });
  if (params.get('npc') === 'mayor') Object.assign(look, {
    hat: 'tophat', hatColor: '#35304f', wrap: 'bowtie', prop: 'lantern', roundness: 0.3,
  });
  const pip = createSnowfolk(materials, look, params.has('npc') ? 'npc' : 'hero');
  const ground = new Mesh(new PlaneGeometry(320, 320), materials.surface('snow'));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  const lamp = new PointLight('#ffb95c', params.has('moonOnly') ? 0 : 18, 7);
  lamp.position.set(-1.86, 2.2, 1.99);
  scene.add(ground, lamp, pip.root);
  const pose = params.get('pose') ?? 'idle';
  const mood = params.get('mood') ?? pose;
  const gesture = ['wave', 'nod', 'talk', 'cheer', 'point', 'think', 'throw', 'pickup', 'work'].includes(pose)
    ? pose as Gesture : null;
  if (['neutral', 'happy', 'curious', 'sad', 'surprised'].includes(mood)) pip.setMood(mood as Mood);
  const motion: Motion = { speed: pose === 'walk' ? 2.6 : pose === 'run' || pose === 'skate' ? 5.4 : 0,
    turn: Number(params.get('turn')), grounded: true, verticalSpeed: 0, skating: pose === 'skate' };
  const distance = Math.min(40, Math.max(0.82, Number(params.get('distance')) || (pose === 'close' ? 1.24 : pose === 'jump' ? 4.65 : 2.72)));
  const angle = params.has('angle') ? Number(params.get('angle')) * Math.PI / 180 : null;
  let last = -1;
  function step(dt: number, t: number) {
    if (gesture && t >= 0 && t % 2.5 < dt) pip.play(gesture);
    if (pose === 'jump') {
      const flight = Math.max(0, t % 2 - 0.56);
      pip.root.position.y = Math.max(0, flight * (6.8 - 10.5 * flight));
      motion.grounded = pip.root.position.y === 0;
      motion.verticalSpeed = motion.grounded ? 0 : 6.8 - 21 * flight;
    }
    pip.setMotion(motion);
    pip.update(dt, t);
  }
  return {
    centre, feet: pip.root.position,
    update(dt: number, time: number) {
      if (dt === 0 && last !== time) {
        for (let i = 119; i >= 0; i--) step(1 / 60, time - i / 60);
      } else if (dt) step(dt, time);
      last = time;
      pip.root.rotation.y = angle ?? time * 0.56;
    },
    aim() {
      const target = pose === 'close' ? 0.949 : pose === 'jump' ? 1.25 : 0.68;
      if (camera.fov !== 37) {
        camera.fov = 37;
        camera.updateProjectionMatrix();
      }
      camera.position.set(0, target + 0.14 * distance, distance);
      camera.lookAt(0, target, 0);
    },
    dispose() {
      if (ui) ui.hidden = hidden ?? false;
      scene.remove(ground, lamp);
      lamp.dispose();
      ground.geometry.dispose();
      pip.dispose();
    },
  };
}
