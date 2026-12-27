import {
  HalfFloatType, Mesh, NoToneMapping, PCFShadowMap, SRGBColorSpace, Vector3, WebGLRenderer, WebGLRenderTarget, Scene,
  type PerspectiveCamera,
} from 'three';
import type { GameContext, InteriorBuild, InteriorId, LightDirector, MaterialLibrary, Player, QualityLevel, RenderView, WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { createFire, warmCasters } from './fire';
import { CityLights } from './lights';
import { groundLight } from './groundLight';
import { streetInstances } from './instances';
import { finaleStudy, mountLookdev } from './lookdev';
import { WinterMaterials } from './materials';
import { mirrorLake } from './mirrorLake';
import { createMoon } from './moon';
import { createPost } from './post';
import { pipStudy } from './pipStudy';
import { presets } from './presets';
import { districts } from './restoration';
import { createSky } from './sky';
import { createSnowfall } from './snowfall';
import { warmCity } from './warmCity';
import { finaleLight } from './finale';

export function createRenderer(canvas: HTMLCanvasElement, quality: QualityLevel): WebGLRenderer {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, presets[quality].pixelRatio));
  renderer.shadowMap.enabled = true;
  // Reading the logs makes the page wait for every shader, about a second in all at the first picture.
  renderer.debug.checkShaderErrors = import.meta.env.DEV;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}

export function createMaterials(renderer: WebGLRenderer, quality: QualityLevel): MaterialLibrary {
  const library = new WinterMaterials();
  if (renderer.extensions.has('KHR_parallel_shader_compile')) {
    // Let the loading screen paint. Core queues world construction in the
    // same way after physics, so this task goes to the driver first.
    requestAnimationFrame(() => setTimeout(() => warmCity(renderer, library, quality !== 'low')));
  }
  return library;
}

export function createLights(scene: Scene, camera: PerspectiveCamera, _quality: QualityLevel): LightDirector {
  return new CityLights(scene, camera);
}

export function createView(context: GameContext, world: WorldBuild, player: Player, roomsBuilt = true):
  RenderView & { prepareInterior(room: InteriorBuild): Promise<void> } {
  const { camera, renderer, lights, materials } = context;
  const params = new URLSearchParams(location.search);
  const scene = params.get('lookdev') === 'pip' ? new Scene() : context.scene;
  const study = scene === context.scene ? null : pipStudy({ ...context, scene }, params);
  const library = materials instanceof WinterMaterials ? materials : null;
  library?.separateInstances(scene);
  // Both layers of snow use the expensive crystal and scattering shader.
  // Let buildings, paving and actors fill depth first.
  world.root.traverse(object => {
    if (!(object instanceof Mesh) || object.renderOrder !== 0) return;
    const name = object.material.name;
    if (name?.startsWith('snow/') || name?.startsWith('snowPacked/')) object.renderOrder = 1;
  });
  const director = lights instanceof CityLights ? lights : null;
  if (director) {
    library?.connect(director.waves, director.permanent);
    director.deferred = true;
  }
  const moon = createMoon(scene, library?.environment);
  const sky = createSky(scene, context.random('night-sky'));
  const lake = world.root.getObjectByName('lake');
  let ice: ReturnType<typeof mirrorLake> | undefined;
  // In play the district joins after the title. Let the whole group arrive before
  // reading its fir matrices, but catch them before the first LOD selection.
  function prepareLake() {
    lake!.removeEventListener('childadded', prepareLake);
    queueMicrotask(() => {
      if (!released) ice = mirrorLake(lake!, sky.skyUniforms, lights, context.random('skate-marks'));
    });
  }
  let released = false;
  if (lake && !study) {
    if (lake.getObjectByName('lake-ground')) prepareLake();
    else lake.addEventListener('childadded', prepareLake);
  }
  const snow = createSnowfall(scene, context.random('snowfall'));
  const starlight = finaleLight(scene);
  const preview = params.get('lookdev') === 'finale' ? finaleStudy(context, params) : null;
  const unmount = !study && !preview && params.has('lookdev') ? mountLookdev(context, world) : null;
  const ground = !study && director && library ? groundLight(scene, world, director, context.quality !== 'low') : null;
  const street = study ? null : streetInstances(world.root);
  if (library && ground) {
    library.ground.value = ground.texture;
    library.bulbReflections.value = ground.reflections;
    library.groundCentre.value = ground.centre.value;
  }

  let current = presets[context.quality];
  library?.trail.setEnabled(!study && current !== presets.low);
  const previousAutoClear = renderer.autoClear;
  const feet = study?.feet ?? player.position;
  let post = createPost(renderer, scene, camera, current, feet);
  let width = renderer.domElement.clientWidth || 300, height = renderer.domElement.clientHeight || 150;
  let ratio = window.devicePixelRatio;
  function resize(w: number, h: number, pixelRatio: number) {
    width = Math.max(2, w);
    height = Math.max(2, h);
    ratio = pixelRatio;
    renderer.setPixelRatio(Math.min(current.pixelRatio, ratio));
    post.resize(width, height);
    sky.resize(renderer.domElement.height);
    snow.resize(renderer.domElement.height, current.snowCount);
    if (library) library.screen.value = renderer.domElement.height;
  }
  moon.configure(current);
  const focus = new Vector3();
  resize(width, height, ratio);

  const fires = new Map<InteriorId, ReturnType<typeof createFire>>();
  function addFire(room: InteriorBuild): void {
    fires.set(room.id, createFire(room, context.random('hearth:' + room.id)));
    room.root.traverse(object => {
      if (object instanceof Mesh && object.material.isMeshStandardMaterial) {
        object.receiveShadow = true;
        object.castShadow = !object.name.startsWith('shell:');
      }
    });
  }
  if (!study && roomsBuilt) for (const room of world.interiors.values()) addFire(room);
  let releaseCasters = fires.size ? warmCasters(scene) : null;
  let casterPrograms: Promise<unknown> | undefined;
  async function prepareInterior(room: InteriorBuild): Promise<void> {
    if (study) return;
    library?.separateInstances(room.root);
    addFire(room);
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      let interiorPrograms: Promise<unknown>;
      try {
        if (!releaseCasters) {
          const casters = new Scene();
          releaseCasters = warmCasters(casters);
          casterPrograms = renderer.compileAsync(casters, camera, scene);
        }
        interiorPrograms = renderer.compileAsync(room.root, camera, scene);
      } finally {
        renderer.setRenderTarget(previous);
      }
      await Promise.all([interiorPrograms, casterPrograms]);
    } catch (error) {
      fires.get(room.id)?.dispose();
      fires.delete(room.id);
      throw error;
    } finally {
      target.dispose();
    }
  }
  let room: InteriorBuild | null = null;
  let timeNow = 0;
  function setInterior(next: InteriorBuild | null) {
    room = next;
    const shadows = current === presets.high || current === presets.ultra;
    moon.setInterior(next, shadows);
    director?.setInterior(next);
    sky.setVisible(!next);
    snow.setVisible(!next);
    post.setInterior(next);
    if (library) {
      const p = moon.position;
      library.hearth.value.set(p.x, p.y, p.z, next ? 1 : 0);
    }
    for (const actor of scene.children) {
      if (actor.name === 'Pip' || actor.name === 'Snowfolk') actor.traverse(object => {
        if (object instanceof Mesh && object.material.name === 'Snowfolk') object.castShadow = !!next && shadows;
      });
    }
  }

  return {
    setInterior,
    prepareInterior,
    prepare() {
      if (study) return;
      ground?.prepare();
      sky.draw(renderer);
      camera.getWorldDirection(focus).multiplyScalar(12).add(camera.position);
      moon.follow(focus);
      // The first composite uploads the visible geometry and fills the shadow map
      // with the actual light positions. A separate scene render repeats that work.
    },
    update(dt, time) {
      study?.update(dt, time);
      preview?.update(dt, time);
      timeNow = time;
      library?.update(time, !study);
      if (room) return;
      library?.trail.update(dt, player, world);
      let sum = 0;
      for (let i = 0; i < districts.length; i++) sum += lights.getRestoration(districts[i]);
      sky.update(time, sum / districts.length + starlight.aurora * 2.4);
      snow.update(time);
    },
    render(dt) {
      if (room) {
        const power = fires.get(room.id)?.update(timeNow, gameStore.getState().settings.reducedMotion,
          renderer.domElement.height) ?? 1;
        moon.flicker(power);
        director?.place(dt, power);
        post.render(dt);
        return;
      }
      preview?.aim();
      if (study) study.aim();
      else director?.place(dt);
      // Follow the player in play and the actual subject in remote views.
      if (camera.position.distanceToSquared(feet) > 144) {
        camera.getWorldDirection(focus).multiplyScalar(12).add(camera.position);
      } else focus.copy(feet);
      moon.follow(study?.centre ?? focus);
      sky.draw(renderer);
      ground?.draw(renderer, camera, focus, current === presets.high || current === presets.ultra);
      ice?.draw(renderer, camera);
      street?.select(camera, moon.updatingShadow);
      try {
        post.render(dt);
      } finally {
        street?.restore();
      }
    },
    resize,
    setQuality(level) {
      if (current === presets[level]) return;
      current = presets[level];
      library?.trail.setEnabled(!study && current !== presets.low);
      post.dispose();
      post = createPost(renderer, scene, camera, current, feet);
      moon.configure(current);
      if (room) setInterior(room);
      resize(width, height, ratio);
    },
    dispose() {
      if (room) setInterior(null);
      for (const fire of fires.values()) fire.dispose();
      releaseCasters?.();
      unmount?.();
      preview?.dispose();
      study?.dispose();
      if (director) director.deferred = false;
      post.dispose();
      renderer.autoClear = previousAutoClear;
      snow.dispose();
      released = true;
      lake?.removeEventListener('childadded', prepareLake);
      ice?.dispose();
      sky.dispose();
      moon.dispose();
      ground?.dispose();
      street?.dispose();
      library?.dispose();
    },
  };
}
