import { HalfFloatType, Mesh, PerspectiveCamera, PointLight, Scene, WebGLRenderTarget, type Object3D } from 'three';
import type { DebugApi, GameContext, GameHandle, InteriorBuild, InteriorId, LampDesc, Phase, QualityLevel, SaveData, System, Vec3 } from '../contracts';
import { createAudio } from '../audio';
import { createSnowfolk } from '../character';
import { createFinale, type Finale } from '../finale';
import { createShow } from '../finale/show';
import { finaleView } from '../finale/view';
import { createPlaces, keepInside, type Places } from '../interiors';
import { betweenFrames, inSlices } from '../interiors/loading';
import { createDialogueStage, createNpcs } from '../npc';
import { roster } from '../npc/roster';
import { createPhysics } from '../physics';
import { createCameraRig, createPlayer } from '../player';
import { createQuests } from '../quests';
import { createLights, createMaterials, createRenderer, createView } from '../render';
import { WinterMaterials } from '../render/materials';
import { gameStore, loadSave } from '../state';
import { hideStartup, showStartup, updateStartup } from '../ui/startup';
import { buildWorld } from '../world';
import { DetailBake } from '../world/kit/detailBake';
import { Upload } from '../world/sight';
import { createDoors } from './doors';
import { createEventBus } from './events';
import { createInteractions } from './interactions';
import { createFrameMeter } from './meter';
import { createRandom } from './random';
import { resumePosition, savedRoom } from './room-save';

const DEFAULT_SEED = 1224;
/** Geometry of a district that goes to the graphics card with one picture. */
const UPLOAD_BYTES = 3_000_000;

/** Startup timings, readable in the browser's performance panel and by the measuring tools. */
const mark = (name: string) => performance.mark(`frost:${name}`);

export interface Game {
  handle: GameHandle;
  debug: GameDebug;
}

export interface GameDebug extends DebugApi {
  rendererMemory(): Readonly<{ geometries: number; textures: number; programs: number }>;
  lampIntensity(x: number, z: number): number;
  snowfolkPosition(id: string): Vec3 | null;
  snowballState(): Readonly<{ throws: number; hits: number; target: string | null; position: Vec3 | null }>;
  /** The room Pip is in, or null, and how melted Pip is from 0 to 1. */
  interiorState(): Readonly<{ id: InteriorId | null; melt: number }>;
  /** Lets the warmth indoors, or the cold outside, work for this many seconds at once. */
  passTime(seconds: number): void;
  /** Where the ending stands: not on, the scene at so many seconds, or the closing screen. */
  finaleState(): Readonly<{ screen: 'none' | 'scene' | 'end'; time: number }>;
}

export async function createGame(canvas: HTMLCanvasElement): Promise<Game> {
  mark('begin');
  const params = new URLSearchParams(location.search);
  // Diagnostic entry points need the complete world for immediate camera changes and input.
  const diagnostic = ['view', 'play', 'lookdev', 'debug'].some((key) => params.has(key));
  const detailBake = diagnostic ? undefined : new DetailBake();
  // Direct screenshot links have no title. Their first picture can be inside or in an outer district.
  const deferRooms = !params.has('view');
  const settings = gameStore.getState().settings;
  const progress = (value: number, stage: string) => updateStartup(value, stage, gameStore.getState().settings.reducedMotion);
  progress(10, 'Starting the game');
  const quality = (params.get('quality') as QualityLevel | null) ?? settings.quality;
  const random = createRandom(Number(params.get('seed') ?? DEFAULT_SEED));
  const events = createEventBus();

  const scene = new Scene();
  // The scene stays at the origin. Updating its local matrix would mark every static
  // descendant for a world-matrix multiply on each render and shadow pass.
  scene.matrixAutoUpdate = false;
  const camera = new PerspectiveCamera(50, 1, 0.1, 600);
  const renderer = createRenderer(canvas, quality);
  const materials = createMaterials(renderer, quality);
  const lights = createLights(scene, camera, quality);
  mark('foundation');
  progress(20, 'Building the snowy city');
  const lamps: LampDesc[] = [];
  const registerLamp = (lamp: LampDesc) => { lights.addLamp(lamp); lamps.push(lamp); };
  const [physics, world] = await Promise.all([
    createPhysics().then((physics) => { mark('physics'); return physics; }),
    // Let the loading screen paint and the render module queue the warmup.
    // World construction can run while Rapier's WASM initializes.
    new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve))).then(async () => {
      mark('world-begin');
      const world = await buildWorld({
        materials, quality, random,
        lights: {
          addLamp: registerLamp,
          setRestoration: lights.setRestoration.bind(lights),
          getRestoration: lights.getRestoration.bind(lights),
          update: lights.update.bind(lights),
          dispose: lights.dispose.bind(lights),
        },
      }, detailBake, deferRooms);
      mark('world-built');
      return world;
    }),
  ]);
  const context: GameContext = { scene, camera, renderer, events, materials, lights, physics, quality, random };
  scene.add(world.root);
  // Rooms stand apart from the city, hidden until Pip is inside one.
  if (!deferRooms) for (const room of world.interiors.values()) scene.add(room.root);
  mark('world');
  // The leaves of the doors that open go in one by one, as their owner takes each out while it is open.
  const leaves = new Set([...(world.doors?.values() ?? [])].map((door) => door.leaf));
  physics.addColliders(world.colliders.filter((collider) => !leaves.has(collider)));
  const gates = new Map(deferRooms ? [...world.outer.gates].map(([id, gate]) => [id, physics.addColliders([gate])] as const) : []);
  const doors = createDoors(world.doors, physics);
  mark('colliders');
  progress(70, 'The city and its paths are ready');

  const pip = createSnowfolk(materials, gameStore.getState().save.look);
  scene.add(pip.root);
  const player = createPlayer(context, world, pip, true);
  const rig = createCameraRig(context, player);
  const view = createView(context, world, player, !deferRooms);
  mark('view');
  // Start compiling the real outdoor programs while the townsfolk and their
  // geometry are being made. The full scene compile below also covers actors.
  const warmup = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  if (deferRooms && renderer.extensions.has('KHR_parallel_shader_compile')) {
    renderer.setRenderTarget(warmup);
    try {
      renderer.compile(world.root, camera, scene);
      renderer.getContext().flush();
    } finally {
      renderer.setRenderTarget(null);
    }
    mark('outdoor-shaders-queued');
  }

  const meter = createFrameMeter(renderer);
  // Made further down, once everything they move exists.
  let places: Places;
  let finale: Finale | undefined;
  const interactions = createInteractions(events, player, () => player.takeInteract(),
    () => gameStore.getState().phase === 'playing' && !places.busy);
  const npcs = createNpcs(context, world, player, interactions, doors);
  const quests = createQuests({
    events,
    lights: {
      setRestoration(district, value, seconds, origin) {
        // The square's wave is the ending's to send: it starts when the star arrives on the tree.
        if (district === 'square' && seconds > 0) return;
        lights.setRestoration(district, value, seconds, origin);
        if (seconds > 0) events.emit('district:restoring', { district, seconds, origin });
      },
    },
  }, world, interactions);
  // After the rig: while Pip is talking, the stage takes the camera.
  const stage = createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs });
  const systems: System[] = [player, physics, pip, npcs, quests, interactions, lights, rig, stage, view];
  let time = 0;
  const spawn = (position?: Vec3, heading?: number) => {
    const start = world.spots.get('start');
    player.teleport(position ?? start?.position ?? [0, 0, 0], heading ?? start?.facing ?? 0);
  };
  // A named outdoor view keeps Pip at the normal spawn. The title sets its
  // own position and camera, and start() snaps the follow camera when needed.
  if (params.has('view')) spawn();

  /** On the title screen Pip stands in the lamplight beside the menu and looks at the viewer. */
  let nextWave = 0;
  const greet = () => {
    const view = world.views.get('menu');
    if (!view) return;
    const [x, , z] = view.position;
    const ahead = Math.atan2(view.target[0] - x, view.target[2] - z);
    // Just right of the picture's centre, so the menu never covers Pip.
    const toPip = ahead - 0.05;
    const at: Vec3 = [x + Math.sin(toPip) * 5.9, 0, z + Math.cos(toPip) * 5.9];
    player.teleport(at, toPip + Math.PI - 0.3);
    nextWave = time + 2.5;
  };

  gameStore.getState().addSaveSource(() => {
    const position = player.position.toArray();
    const inside = places.room;
    return {
      position: finale?.savedPosition() ?? places.savedPosition() ?? position,
      room: inside ? { id: inside.id, position } : null,
    };
  });

  let fixedView = params.get('view');
  let freeCamera = false;
  let frozen: number | null = params.has('freeze') ? Number(params.get('freeze')) : null;
  const shots = { throws: 0, hits: 0, target: null as string | null, position: null as Vec3 | null };
  const canThrow = () => gameStore.getState().phase === 'playing' && npcs.speaker === null
    && places.room === null && !places.busy && fixedView === null && !freeCamera && frozen === null;
  let throwing: Awaited<ReturnType<typeof loadThrowing>> | undefined;
  let throwingTask: ReturnType<typeof loadThrowing> | undefined;
  async function loadThrowing() {
    const [{ createSnowballThrowing }, { trackSnowfolk }] = await Promise.all([
      import('../activities/snowballs'),
      import('../activities/snowfolkTargets'),
    ]);
    const thrower = createSnowballThrowing({ ...context, canPlay: canThrow,
      reducedMotion: () => gameStore.getState().settings.reducedMotion }, {
      canvas, camera, player, groundHeight: world.groundHeight, groundKind: world.groundKind,
      aimingFreely: () => player.aimingFreely, random: random('snowball-impact'),
      castStatic: (from, direction, distance, radius, normal, point) => physics.sphereCast(from, direction, distance, radius, normal, point),
      onThrow() { shots.throws++; pip.play('throw'); },
      onHit(hit) {
        shots.hits++;
        shots.target = hit.target;
        shots.position = hit.position;
      },
    });
    return { thrower, moveTargets: trackSnowfolk(thrower, roster, world.groundHeight) };
  }
  const prepareThrowing = () => throwingTask ??= loadThrowing().then((system) => {
    throwing = system;
    return system;
  }, (error: unknown) => {
    throwingTask = undefined;
    throw error;
  });
  // Debug callers can change to gameplay synchronously once ready.
  const debugThrowing = params.has('debug') || params.has('view') || params.has('play') || import.meta.env.DEV;
  if (debugThrowing) void prepareThrowing().catch(() => undefined);

  const loadedRooms = new Set<InteriorId>();
  const loadRoom = (id: InteriorId, curtain?: Promise<void>) => loadedRooms.has(id) ? undefined : world.rooms.request(id, curtain);
  places = createPlaces({
    events, world, scene, player, pip, rig, view, npcs, interactions,
    walk: {
      doors, camera, groundHeight: world.groundHeight, picture: renderer.domElement,
      reducedMotion: () => gameStore.getState().settings.reducedMotion,
    },
    playing: () => gameStore.getState().phase === 'playing' && fixedView === null && !freeCamera,
    load: deferRooms ? loadRoom : undefined,
    changed(room) {
      // No snowballs indoors.
      if (room) throwing?.thrower.stop();
      else if (gameStore.getState().phase === 'playing' && fixedView === null && !freeCamera) throwing?.thrower.start();
    },
  });
  // Between the physics, which puts Pip where the body is, and everything that shows them.
  systems.splice(systems.indexOf(physics) + 1, 0, places.actor);
  /** The city's named views and the rooms' own. */
  const views = new Map(world.views);
  const viewRooms = new Map<string, InteriorId>();
  const addViews = (room: InteriorBuild) => {
    for (const [name, named] of room.views) {
      views.set(name, named);
      viewRooms.set(name, room.id);
    }
  };
  if (!deferRooms) for (const room of world.interiors.values()) {
    addViews(room);
    loadedRooms.add(room.id);
  }
  const addRoom = (room: InteriorBuild) => {
    scene.add(room.root);
    physics.addColliders(room.colliders);
    places.addExit(room);
    addViews(room);
    loadedRooms.add(room.id);
    mark(`room:${room.id}`);
  };
  /** Gets a district ready behind the title, so that nothing is left to do in the moment in which its arch comes into view. */
  const prepareDistrict = async (root: Object3D) => {
    // The same that the view does for the city when it is made.
    if (materials instanceof WinterMaterials) materials.separateInstances(root);
    root.traverse((object) => {
      if (object instanceof Mesh && object.renderOrder === 0 && /^snow(Packed)?\//.test(object.material.name)) object.renderOrder = 1;
    });
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType }), upload = new Upload(root), programs: Promise<unknown>[] = [];
    await inSlices((function* () {
      for (const piece of [...root.children, upload]) {
        const previous = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        try {
          programs.push(renderer.compileAsync(piece, camera, scene));
        } finally {
          renderer.setRenderTarget(previous);
        }
        yield;
      }
    })(), true);
    await Promise.all(programs);
    target.dispose();
    scene.add(upload);
    while (upload.next(UPLOAD_BYTES)) await betweenFrames();
    upload.removeFromParent();
  };
  /** Draws what a named view looks at: its room, with Pip just inside, or the city. */
  const visit = (name: string) => {
    const id = viewRooms.get(name);
    const room = id ? world.interiors.get(id)! : null;
    if (room !== places.room || places.busy) places.go(room);
  };

  const setPhase = (phase: Phase) => {
    gameStore.setState({ phase });
    if (phase === 'menu') places.reset();
    if (phase === 'menu' || fixedView === 'menu') greet();
    const playing = phase === 'playing' && fixedView === null;
    player.setEnabled(playing);
    rig.setEnabled((phase === 'playing' || phase === 'paused') && fixedView === null && !freeCamera);
    if (playing && !freeCamera && places.room === null) throwing?.thrower.start();
    else if (phase !== 'paused') throwing?.thrower.stop();
    events.emit('pause', { paused: phase === 'paused' });
  };

  finale = createFinale({
    events, camera, lights, player, pip,
    groundHeight: world.groundHeight,
    festival: npcs.festival,
    show: createShow(scene),
    setPhase,
    snapCamera: () => rig.snap(),
    keys: window,
  });
  // After whatever else moves Pip or the camera, and before the picture is drawn.
  systems.splice(systems.indexOf(view), 0, finale);
  const ending = finale;

  const aim = (name: string, sway: number) => {
    const named = views.get(name);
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

  let last = performance.now();
  let pendingStart: boolean | undefined;
  const frame = (now: number) => {
    const real = Math.min((now - last) / 1000, 0.1);
    last = now;
    const phase = gameStore.getState().phase;
    const dt = phase === 'paused' || frozen !== null ? 0 : real;
    time = frozen ?? time + dt;
    if (phase === 'playing' || phase === 'cinematic') gameStore.getState().addPlayTime(dt);
    meter.begin(now);
    if (phase === 'menu' && time > nextWave) {
      pip.play('wave');
      nextWave = time + 14;
    }
    // Before the others, so that a change of place behind the fade is complete before anything is drawn.
    if (phase === 'playing' || phase === 'cinematic') places.update(dt, time);
    if (phase !== 'paused') {
      doors.update(dt);
      for (const system of systems) system.update(dt, time);
    }
    if (places.room && !freeCamera && fixedView === null && phase !== 'menu') keepInside(camera, places.room);
    if (phase === 'playing' && throwing) {
      throwing.moveTargets();
      throwing.thrower.update(dt, time);
    }
    world.update(dt, time);
    if (!freeCamera) {
      if (fixedView !== null) aim(fixedView, 0);
      else if (phase === 'menu' || pendingStart !== undefined) aim('menu', gameStore.getState().settings.reducedMotion ? 0 : time);
    }
    audio.update(dt, time);
    view.render(dt);
    places.drawn();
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

  const start = (fresh: boolean, inside: ReturnType<typeof savedRoom>) => {
    const save = fresh ? gameStore.getState().resetSave() : gameStore.getState().save;
    pip.setLook(save.look);
    places.reset();
    const room = inside && world.interiors.get(inside.id);
    if (room && inside) {
      places.go(room);
      player.teleport(resumePosition(room, inside.position), room.entryFacing);
    } else {
      // A finished journey taken up near the Great Tree faces it, so that the camera behind has room.
      const [x, , z] = save.position;
      spawn(fresh ? undefined : save.position, !fresh && save.finished && Math.hypot(x, z) < 14 ? Math.atan2(-x, -z) : undefined);
    }
    rig.snap();
    setPhase('playing');
    canvas.focus();
  };
  let detailReady: Promise<void>;
  const handle: GameHandle = {
    events,
    start(fresh) {
      if (pendingStart !== undefined) return;
      const inside = fresh ? null : savedRoom(gameStore.getState().save, world.interiors);
      const loadingRoom = inside ? loadRoom(inside.id) : undefined;
      const [x, , z] = gameStore.getState().save.position;
      const loadingDistricts = fresh ? undefined : world.outer.needed(x, z);
      if (!detailBake?.pending && throwing && !loadingRoom && !loadingDistricts) {
        start(fresh, inside);
        return;
      }
      pendingStart = fresh;
      progress(throwing ? 50 : 0, 'Getting the street ready for Pip');
      showStartup();
      setPhase('loading');
      void Promise.all([
        prepareThrowing().then(() => progress(50, 'Snowballs are ready')),
        detailReady,
        loadingRoom?.then(() => inside, () => null) ?? inside,
        // Its arch stays shut if it fails.
        loadingDistricts?.catch(() => undefined),
      ]).then(([, , room]) => {
        pendingStart = undefined;
        progress(100, 'Ready to play');
        start(fresh, room);
        hideStartup();
      }, (error: unknown) => {
        pendingStart = undefined;
        console.error(error);
        setPhase('menu');
        hideStartup();
      });
    },
    pause: () => gameStore.getState().phase === 'playing' && setPhase('paused'),
    resume: () => gameStore.getState().phase === 'paused' && setPhase('playing'),
    quitToMenu: () => setPhase('menu'),
    applySettings(next) {
      if (next.quality !== storedQuality) forced = null;
      storedQuality = next.quality;
      useQuality(forced ?? next.quality);
      rig.applySettings(next);
      audio.applySettings(next);
    },
  };

  mark('systems');
  progress(80, 'Preparing lights and shadows');
  // Shaders are compiled before the first visible frame, so the game does not stutter as things come into view.
  // three.js builds other programs for the screen than for a render target, and the game draws into a target.
  renderer.setRenderTarget(warmup);
  const compiled = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  mark('shaders-queued');
  aim(fixedView ?? 'menu', 0);
  camera.updateMatrixWorld();
  view.prepare?.();
  mark('prepared');
  await compiled;
  warmup.dispose();
  mark('shaders');
  progress(95, 'Drawing the first picture');
  const audio = createAudio(context, world, player, pip, npcs, lamps, places);
  if (params.has('play')) await prepareThrowing();
  if (fixedView !== null) visit(fixedView);
  if (params.has('play') && fixedView === null) handle.start(false);
  else setPhase(fixedView === null ? 'menu' : 'playing');
  let pictureDrawn!: () => void;
  const firstPicture = new Promise<void>((resolve) => { pictureDrawn = resolve; });
  let firstFrame = true;
  renderer.setAnimationLoop((now) => {
    frame(now);
    if (firstFrame) {
      firstFrame = false;
      mark('first-frame');
      if (pendingStart === undefined) {
        progress(100, 'Ready to play');
        hideStartup(fixedView !== null || params.has('lookdev') || params.has('play'));
      }
      // Let the loading card finish revealing the menu before running room work.
      const leaving = document.getElementById('startup')?.getAnimations()
        .filter((animation) => animation instanceof CSSTransition) ?? [];
      void Promise.allSettled(leaving.map((animation) => animation.finished)).then(pictureDrawn);
    }
  });
  const roomsReady = firstPicture.then(() => deferRooms ? world.loadRooms(addRoom, view.prepareInterior) : undefined);
  void roomsReady.catch((error: unknown) => console.error(error));
  const fadeReady = firstPicture.then(async () => {
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    await rig.prepareFade((body) => {
      const previous = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      const compiling = renderer.compileAsync(body, camera, scene);
      renderer.setRenderTarget(previous);
      return compiling;
    }, async () => {
      await betweenFrames();
      await betweenFrames();
    });
    target.dispose();
  });
  void fadeReady.catch((error: unknown) => console.error(error));
  detailReady = (async () => {
    await detailBake?.run();
    if (detailBake) mark('world-detail');
  })();
  // A new game waits for the detail of the city. So the outer districts take no frames before that.
  const districtsReady = firstPicture.then(() => deferRooms ? world.outer.run({
    solid: (surfaces) => void physics.addColliders(surfaces),
    running: {
      free: Promise.allSettled([detailReady, roomsReady]),
      prepare: prepareDistrict,
      joined(id) {
        gates.get(id)?.();
        mark(`district:${id}`);
      },
    },
  }) : undefined);
  void districtsReady.catch((error: unknown) => console.error(error));
  const ready = (async () => {
    await Promise.all([detailReady, roomsReady, districtsReady, fadeReady]);
    if (debugThrowing) await prepareThrowing();
    await new Promise<void>((resolve) => {
      let left = 3;
      const tick = () => (left-- > 0 ? requestAnimationFrame(tick) : (mark('ready'), resolve()));
      tick();
    });
  })();
  void ready.catch(() => {});

  const debug: GameDebug = {
    ready,
    views: () => [...views.keys()],
    showView(name) {
      if (!views.has(name)) throw new Error(`Unknown view ${name}`);
      detailBake?.finish();
      fixedView = name;
      freeCamera = false;
      visit(name);
      setPhase('playing');
    },
    setCamera(position, target, fov = 50) {
      detailBake?.finish();
      freeCamera = true;
      throwing?.thrower.stop();
      rig.setEnabled(false);
      camera.position.set(...position);
      camera.lookAt(...target);
      camera.fov = fov;
      camera.updateProjectionMatrix();
    },
    teleport(position, heading) {
      detailBake?.finish();
      fixedView = null;
      freeCamera = false;
      places.cancel();
      player.teleport(position, heading ?? player.heading);
      places.show(places.roomAt(position));
      throwing?.thrower.clear();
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
    rendererMemory: () => ({ ...renderer.info.memory, programs: renderer.info.programs?.length ?? 0 }),
    lampIntensity(x, z) {
      let total = 0;
      for (const light of scene.children) {
        if (light instanceof PointLight && Math.hypot(light.position.x - x, light.position.z - z) < 1) {
          total += light.intensity;
        }
      }
      return total;
    },
    snowfolkPosition(id) {
      const person = roster.get(id);
      return person ? [person.x, world.groundHeight(person.x, person.z), person.z] : null;
    },
    snowballState: () => ({ ...shots, position: shots.position && [...shots.position] }),
    interiorState: () => ({ id: places.room?.id ?? null, melt: places.melt }),
    passTime: (seconds) => places.pass(seconds),
    finaleState: () => ({ screen: finaleView.getState().screen, time: ending.time }),
  };
  return { handle, debug };
}
