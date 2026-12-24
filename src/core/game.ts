import { PerspectiveCamera, Scene } from 'three';
import type { DebugApi, GameContext, GameHandle, Phase, QualityLevel, SaveData, System, Vec3 } from '../contracts';
import { createSnowfolk } from '../character';
import { createDialogueStage, createNpcs } from '../npc';
import { createPhysics } from '../physics';
import { createCameraRig, createPlayer } from '../player';
import { createQuests } from '../quests';
import { createLights, createMaterials, createRenderer, createView } from '../render';
import { gameStore, loadSave } from '../state';
import { buildWorld } from '../world';
import { createEventBus } from './events';
import { createInteractions } from './interactions';
import { createFrameMeter } from './meter';
import { createRandom } from './random';

const DEFAULT_SEED = 1224;

export interface Game {
  handle: GameHandle;
  debug: DebugApi;
}

export async function createGame(canvas: HTMLCanvasElement): Promise<Game> {
  const params = new URLSearchParams(location.search);
  const settings = gameStore.getState().settings;
  const quality = (params.get('quality') as QualityLevel | null) ?? settings.quality;
  const random = createRandom(Number(params.get('seed') ?? DEFAULT_SEED));
  const events = createEventBus();

  const scene = new Scene();
  const camera = new PerspectiveCamera(50, 1, 0.1, 600);
  const renderer = createRenderer(canvas, quality);
  const materials = createMaterials(renderer, quality);
  const lights = createLights(scene, camera, quality);
  const physics = await createPhysics();
  const context: GameContext = { scene, camera, renderer, events, materials, lights, physics, quality, random };

  // World building blocks the page, so let the loading screen paint first.
  await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
  const world = await buildWorld({ materials, lights, quality, random });
  scene.add(world.root);
  physics.addColliders(world.colliders);

  const pip = createSnowfolk(materials, gameStore.getState().save.look);
  scene.add(pip.root);
  const player = createPlayer(context, world, pip);
  const rig = createCameraRig(context, player);
  const view = createView(context, world, player);

  const meter = createFrameMeter(renderer);
  const interactions = createInteractions(events, player, () => player.takeInteract(), () => gameStore.getState().phase === 'playing');
  const npcs = createNpcs(context, world, player, interactions);
  const quests = createQuests(context, world, interactions);
  // After the rig: while Pip is talking, the stage takes the camera.
  const stage = createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs });
  const systems: System[] = [player, physics, pip, npcs, quests, interactions, lights, rig, stage, view];
  const spawn = (position?: Vec3) => {
    const start = world.spots.get('start');
    player.teleport(position ?? start?.position ?? [0, 0, 0], start?.facing ?? 0);
    rig.snap();
  };
  spawn();

  gameStore.getState().addSaveSource(() => ({ position: player.position.toArray() }));

  let fixedView = params.get('view');
  let freeCamera = false;
  let frozen: number | null = params.has('freeze') ? Number(params.get('freeze')) : null;

  const setPhase = (phase: Phase) => {
    gameStore.setState({ phase });
    const playing = phase === 'playing' && fixedView === null;
    player.setEnabled(playing);
    rig.setEnabled((phase === 'playing' || phase === 'paused') && fixedView === null && !freeCamera);
    events.emit('pause', { paused: phase === 'paused' });
  };

  const aim = (name: string, sway: number) => {
    const named = world.views.get(name);
    if (!named) return false;
    camera.position.set(named.position[0] + Math.sin(sway * 0.13) * 0.6, named.position[1] + Math.sin(sway * 0.21) * 0.15, named.position[2]);
    camera.lookAt(...named.target);
    const fov = named.fov ?? 50;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    return true;
  };

  const resize = () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    view.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
  };
  addEventListener('resize', resize);
  resize();

  let time = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const real = Math.min((now - last) / 1000, 0.1);
    last = now;
    const phase = gameStore.getState().phase;
    const dt = phase === 'paused' || frozen !== null ? 0 : real;
    time = frozen ?? time + dt;
    meter.begin(now);
    if (phase !== 'paused') for (const system of systems) system.update(dt, time);
    world.update(dt, time);
    if (!freeCamera) {
      if (fixedView !== null) aim(fixedView, 0);
      else if (phase === 'menu') aim('menu', gameStore.getState().settings.reducedMotion ? 0 : time);
    }
    view.render(dt);
    meter.end();
  };

  // `?quality=` wins over the stored level until the player picks another one.
  let storedQuality = settings.quality;
  let forced = params.get('quality') as QualityLevel | null;
  let currentQuality = quality;
  const useQuality = (level: QualityLevel) => {
    if (level === currentQuality) return;
    currentQuality = level;
    view.setQuality(level);
    events.emit('quality:changed', { quality: level });
  };

  const handle: GameHandle = {
    events,
    start(fresh) {
      const save = fresh ? gameStore.getState().resetSave() : gameStore.getState().save;
      pip.setLook(save.look);
      spawn(fresh ? undefined : save.position);
      setPhase('playing');
      canvas.focus();
    },
    pause: () => gameStore.getState().phase === 'playing' && setPhase('paused'),
    resume: () => gameStore.getState().phase === 'paused' && setPhase('playing'),
    quitToMenu: () => setPhase('menu'),
    applySettings(next) {
      if (next.quality !== storedQuality) forced = null;
      storedQuality = next.quality;
      useQuality(forced ?? next.quality);
      rig.applySettings(next);
    },
  };

  // Shaders are compiled before the first visible frame, so the game does not stutter as things come into view.
  await renderer.compileAsync(scene, camera);
  if (params.has('play') && fixedView === null) handle.start(false);
  else setPhase(fixedView === null ? 'menu' : 'playing');
  renderer.setAnimationLoop(frame);
  const ready = new Promise<void>((resolve) => {
    let left = 3;
    const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : resolve());
    tick();
  });

  const debug: DebugApi = {
    ready,
    views: () => [...world.views.keys()],
    showView(name) {
      if (!world.views.has(name)) throw new Error(`Unknown view ${name}`);
      fixedView = name;
      freeCamera = false;
      setPhase('playing');
    },
    setCamera(position, target, fov = 50) {
      freeCamera = true;
      rig.setEnabled(false);
      camera.position.set(...position);
      camera.lookAt(...target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    teleport(position, heading) {
      fixedView = null;
      freeCamera = false;
      player.teleport(position, heading ?? player.heading);
      rig.snap();
      setPhase('playing');
    },
    playerPosition: () => player.position.toArray(),
    playerMotion: () => ({ ...player.motion }),
    quality: () => currentQuality,
    setQuality: useQuality,
    setRestoration: (district, value) => lights.setRestoration(district, value, 0),
    freeze: (at) => void (frozen = at),
    save: () => structuredClone(gameStore.getState().save),
    load: (data: SaveData) => gameStore.setState({ save: loadSave(JSON.stringify(data)) }),
    measure: (seconds) => meter.measure(seconds),
  };
  return { handle, debug };
}
