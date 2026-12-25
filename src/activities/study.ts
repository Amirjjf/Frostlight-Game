import { CircleGeometry, Mesh, PerspectiveCamera, PlaneGeometry, PointLight, Scene } from 'three';
import { createSnowfolk, PIP } from '../character';
import type { GameContext, Vec3, WorldBuild } from '../contracts';
import { createEventBus } from '../core/events';
import { createInteractions } from '../core/interactions';
import { createRandom } from '../core/random';
import { createPhysics } from '../physics';
import { createCameraRig, createPlayer } from '../player';
import { createLights, createRenderer } from '../render';
import { WinterMaterials } from '../render/materials';
import { createMoon } from '../render/moon';
import { createPost } from '../render/post';
import { presets } from '../render/presets';
import { createSky } from '../render/sky';
import { createSnowfall } from '../render/snowfall';
import {
  createBeacons, createIceTrail, createLightPuzzle, createSnowballRange, createSnowballThrowing,
  generateLightPuzzle, iceTrailGroundKind, type Activity, type IcePatch, type RangeRounds,
} from './index';

const range: RangeRounds = [
  { seconds: 14, targets: [{ kind: 'standing', position: [-2.1, 0, 7] }, { kind: 'standing', position: [1.9, 0, 8.6] }] },
  { seconds: 15, targets: [{ kind: 'moving', position: [0, 0, 8.1], travel: [2.4, 0, 0] },
    { kind: 'moving', position: [0.8, 0, 11], travel: [-2, 0, 0], period: 5.6 }] },
  { seconds: 16, targets: [{ kind: 'surprise', position: [-2.8, 0, 7.5], delay: 1.5 },
    { kind: 'surprise', position: [0.6, 0, 8.8], delay: 3.2 },
    { kind: 'surprise', position: [2.9, 0, 10.1], delay: 4.7 }] },
];
const ice: IcePatch = { center: [0, 0, 6], radius: 11 };
const pattern: Vec3[] = [
  [0, 0, 0], [1.3, 0, 2.7], [3.3, 0, 4.4], [4.1, 0, 6.7], [2.8, 0, 8.5],
  [0.5, 0, 9.0], [-1.6, 0, 7.7], [-2.4, 0, 5.2], [-3.8, 0, 3.4], [-6.6, 0, 2.6],
];
const modes = {
  range: { title: 'Juniper’s snowball range', instructions: 'Hold the left mouse button to aim. Release to throw.' },
  lights: { title: 'Bram’s lantern circuit', instructions: 'Press E beside a lantern to turn its brass dial.' },
  ice: { title: 'Whispers under the ice', instructions: 'Follow the gold light. Ease off the keys before turns to glide.' },
  beacons: { title: 'Observatory beacons', instructions: 'Press E at each beacon. The flame recovers when the wind falls.' },
};

/** Flat-ground activity study. It never loads city geometry or writes a save. */
export async function mountActivityStudy(canvas: HTMLCanvasElement, ui: HTMLElement, params: URLSearchParams) {
  const requested = params.get('activity');
  const mode = requested === 'lights' || requested === 'ice' || requested === 'beacons' ? requested : 'range';
  const preset = presets.medium;
  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 400);
  const renderer = createRenderer(canvas, 'medium');
  const materials = new WinterMaterials();
  const lights = createLights(scene, camera, 'medium');
  const physics = await createPhysics();
  const events = createEventBus();
  const random = createRandom(Number(params.get('seed') ?? 1224));
  const context: GameContext = { scene, camera, renderer, materials, lights, physics, events, quality: 'medium', random };
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = false;
  const activityContext = {
    scene, materials, events,
    canPlay: () => !paused,
    reducedMotion: () => motionPreference.matches || params.has('reducedMotion'),
  };
  const position: Vec3 = mode === 'lights' ? [-1, 0, -0.5] : [0, 0, 0];
  const groundHeight = () => 0;
  const snowGround: WorldBuild['groundKind'] = () => 'snow';
  const world: WorldBuild = {
    root: scene, groundHeight, groundKind: iceTrailGroundKind(snowGround, mode === 'ice' ? [ice] : []),
    colliders: [], paths: new Map(), views: new Map(), interiors: new Map(), districtAt: () => 'market', update() {},
    spots: new Map([['start', { id: 'start', district: 'market', position, facing: 0 }]]),
  };
  physics.addColliders([{ shape: 'box', position: [0, -0.53, 0], halfSize: [100, 0.5, 100] }]);
  const ground = new Mesh(new PlaneGeometry(190, 190), materials.surface('snow'));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.035;
  ground.receiveShadow = true;
  scene.add(ground);
  const frozen = new Mesh(new CircleGeometry(ice.radius, 96), materials.surface('ice'));
  frozen.rotation.x = -Math.PI / 2;
  frozen.position.set(ice.center[0], -0.022, ice.center[2]);
  frozen.receiveShadow = true;
  if (mode === 'ice') scene.add(frozen);

  const moon = createMoon(scene);
  moon.configure(preset);
  const sky = createSky(scene, random('activity-study-sky'));
  const snow = createSnowfall(scene, random('activity-study-snow'));
  const near = new PointLight('#ffb65c', 34, 15);
  const far = new PointLight('#94bded', 65, 20);
  near.position.set(-4, 3.3, 6);
  far.position.set(6, 5, 10);
  scene.add(near, far);
  const pip = createSnowfolk(materials, PIP);
  scene.add(pip.root);
  const player = createPlayer(context, world, pip, mode === 'range');
  const cameraRig = createCameraRig(context, player);
  const cameraSettings = () => cameraRig.applySettings({
    quality: 'medium', mouseSensitivity: 1, invertY: false, reducedMotion: activityContext.reducedMotion(),
  });
  cameraSettings();
  motionPreference.addEventListener('change', cameraSettings);
  const post = createPost(renderer, scene, camera, preset, player.position);
  const interactions = createInteractions(events, player, () => player.takeInteract(), activityContext.canPlay);
  const thrower = createSnowballThrowing(activityContext, {
    canvas, camera, player, groundHeight,
    aimingFreely: () => player.aimingFreely,
    castStatic: (from, direction, distance, radius) => physics.sphereCastDistance(from, direction, distance, radius),
    onThrow: () => pip.play('throw'),
  });
  let score: (() => number) | undefined;
  let activity: Activity;
  if (mode === 'range') {
    const game = createSnowballRange(activityContext, { rounds: range, facing: Math.PI, thrower });
    score = () => game.score;
    activity = game;
  } else if (mode === 'lights') {
    const layout = generateLightPuzzle(random('activity-study-lights'), [-2.8, 0, 4]);
    activity = createLightPuzzle(activityContext, layout, interactions);
  } else if (mode === 'ice') {
    activity = createIceTrail(activityContext, { player, pattern });
  } else {
    activity = createBeacons(activityContext, {
      player, interactions, positions: [[-4.1, 0, 5.6], [3.2, 0, 6.7], [-2.4, 0, 10], [4.2, 0, 13]],
      shelters: [{ position: [0, 0, 0], radius: 2 }],
    });
  }

  const panel = document.createElement('section');
  panel.style.cssText = 'position:absolute;top:1rem;left:1rem;max-width:min(19rem,82vw);background:#121b38de;color:#efe4cc;padding:.6rem .8rem;border:1px solid #8e754e;pointer-events:auto;font:.95rem/1.2 Alegreya,Georgia,serif';
  const title = document.createElement('h1');
  title.style.cssText = 'font-size:1.1rem;margin:0 0 .35rem;color:#ffe1a0';
  title.textContent = modes[mode].title;
  const navigation = document.createElement('nav');
  navigation.setAttribute('aria-label', 'Activity studies');
  for (const [key, label] of [['range', 'Range'], ['lights', 'Lanterns'], ['ice', 'Ice'], ['beacons', 'Beacons']]) {
    const link = document.createElement('a');
    const url = new URLSearchParams(params);
    url.set('activity', key);
    link.href = `?${url}`;
    link.textContent = label;
    link.style.cssText = 'color:#ffdc98;margin-right:.8rem';
    if (key === mode) link.setAttribute('aria-current', 'page');
    navigation.append(link);
  }
  const instructions = document.createElement('p');
  instructions.style.margin = '.45rem 0';
  instructions.textContent = `${modes[mode].instructions} WASD to move. Drag to look when the cursor is free.`;
  const progress = document.createElement('output');
  progress.setAttribute('aria-live', 'polite');
  const prompt = document.createElement('p');
  prompt.style.cssText = 'min-height:1.3em;margin:.45rem 0';
  const replay = document.createElement('button');
  replay.type = 'button';
  replay.textContent = 'Replay (R)';
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.textContent = 'Pause (P)';
  for (const button of [replay, pause]) {
    button.style.cssText = 'font:inherit;color:#ffe1a0;background:#222d4c;border:1px solid #8e754e;padding:.15rem .5rem;margin-right:.45rem;cursor:pointer';
  }
  panel.append(title, navigation, instructions, progress, prompt, replay, pause);
  ui.append(panel);

  let done = 0;
  let total = 0;
  let shownScore = -1;
  let complete = false;
  function status() {
    shownScore = score?.() ?? -1;
    const tally = total ? `${done} / ${total}` : '';
    progress.value = `${complete ? 'Complete · ' : ''}${tally}${shownScore >= 0 ? ` · Score ${shownScore}` : ''}`;
  }
  const offs = [
    events.on('prompt', (item) => { prompt.textContent = item?.text ?? ''; }),
    events.on('activity:start', () => { complete = false; }),
    events.on('activity:progress', (event) => { done = event.done; total = event.total; status(); }),
    events.on('activity:complete', () => { complete = true; status(); }),
  ];

  function reset() {
    if (paused) togglePause();
    player.teleport(position, 0);
    cameraRig.snap();
    thrower.replay();
    activity.replay();
    canvas.focus();
  }

  function togglePause() {
    paused = !paused;
    player.setEnabled(!paused);
    events.emit('pause', { paused });
    pause.textContent = paused ? 'Resume (P)' : 'Pause (P)';
    prompt.textContent = paused ? 'Paused' : '';
    if (!paused) canvas.focus();
  }

  function keys(event: KeyboardEvent) {
    if (event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.code === 'KeyR') reset();
    if (event.code === 'KeyP') togglePause();
  }

  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
    post.resize(innerWidth, innerHeight);
    sky.resize(renderer.domElement.height);
    snow.resize(renderer.domElement.height, preset.snowCount);
  }

  resize();
  player.setEnabled(true);
  reset();
  replay.addEventListener('click', reset);
  pause.addEventListener('click', togglePause);
  addEventListener('keydown', keys);
  addEventListener('resize', resize);
  let time = 0;
  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = paused ? 0 : Math.min(0.1, Math.max(0, (now - last) / 1000));
    time += dt;
    last = now;
    if (dt > 0) {
      player.update(dt, time);
      physics.update(dt, time);
      cameraRig.update(dt, time);
      activity.update(dt, time);
      interactions.update(dt, time);
      thrower.update(dt, time);
      pip.update(dt, time);
      if (score && shownScore !== score()) status();
    }
    sky.update(activityContext.reducedMotion() ? 0 : time, 0.34);
    snow.update(activityContext.reducedMotion() ? 0 : time);
    moon.follow(player.position);
    post.render(dt);
  });
  addEventListener('pagehide', function cleanup(event) {
    if (event.persisted) return;
    removeEventListener('pagehide', cleanup);
    removeEventListener('resize', resize);
    removeEventListener('keydown', keys);
    replay.removeEventListener('click', reset);
    pause.removeEventListener('click', togglePause);
    motionPreference.removeEventListener('change', cameraSettings);
    renderer.setAnimationLoop(null);
    activity.dispose();
    thrower.dispose();
    interactions.dispose();
    player.dispose();
    cameraRig.dispose();
    pip.dispose();
    physics.dispose();
    lights.dispose();
    post.dispose();
    moon.dispose();
    sky.dispose();
    snow.dispose();
    near.dispose();
    far.dispose();
    ground.geometry.dispose();
    frozen.geometry.dispose();
    materials.dispose();
    renderer.dispose();
    for (const off of offs) off();
    panel.remove();
  });
}
