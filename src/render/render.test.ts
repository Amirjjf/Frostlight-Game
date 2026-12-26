import { describe, expect, it } from 'vitest';
import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, LOD, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, PointLight, Scene, Vector3 } from 'three';
import { streetInstances } from './instances';
import { CityLights, Lamp, selectLamps } from './lights';
import { WinterMaterials } from './materials';
import { presets } from './presets';
import { propContacts } from './propContacts';
import { reflections } from './reflections';
import { lampPower, lampSeed, Restoration } from './restoration';
import { SnowTrail } from './trail';

it('keeps instancing layouts separate while sharing the shader hooks and snow defines', () => {
  const library = new WinterMaterials(), scene = new Scene(), shape = new PlaneGeometry();
  const base = library.surface('snow', { vertexColors: true });
  const plain = new Mesh(shape, base), batch = new InstancedMesh(shape, base, 1);
  const tinted = new InstancedMesh(shape, base, 1), other = new InstancedMesh(shape, base, 1);
  tinted.setColorAt(0, new Color());
  other.setColorAt(0, new Color());
  scene.add(plain, batch, tinted, other);
  library.separateInstances(scene);
  expect(new Set([plain.material, batch.material, tinted.material]).size).toBe(3);
  expect(tinted.material).toBe(other.material);
  for (const mesh of [batch, tinted, other]) {
    expect(mesh.material.defines).toEqual(base.defines);
    expect(mesh.material.onBeforeCompile).toBe(base.onBeforeCompile);
    expect(mesh.material.customProgramCacheKey()).toBe(base.customProgramCacheKey());
    mesh.dispose();
  }
  library.dispose();
  shape.dispose();
});

it('keeps tints and snow with their branches on turns, LOD changes and shadow refreshes', () => {
  const root = new Group(), level = new LOD(), camera = new PerspectiveCamera(50, 1, 0.1, 50);
  const shape = new PlaneGeometry(1, 1, 6, 6), material = new MeshStandardMaterial();
  shape.computeBoundingSphere();
  const pine = new InstancedMesh(shape, material, 2), snow = new InstancedMesh(shape, material, 2);
  pine.castShadow = true;
  snow.instanceMatrix = pine.instanceMatrix;
  pine.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 5));
  pine.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -5));
  pine.setColorAt(0, new Color(1, 0, 0));
  pine.setColorAt(1, new Color(0, 1, 0));
  level.add(pine, snow);
  root.add(level);
  const street = streetInstances(root);
  street.select(camera, false);
  expect([pine.count, snow.count]).toEqual([1, 1]);
  expect(pine.instanceColor!.getY(0)).toBe(1);
  expect(snow.instanceMatrix.array[14]).toBe(-5);
  street.restore();
  street.select(camera, true);
  expect([pine.count, snow.count]).toEqual([2, 2]);
  street.restore();
  camera.rotation.y = Math.PI;
  street.select(camera, false);
  expect(pine.instanceColor!.getX(0)).toBe(1);
  expect(snow.instanceMatrix.array[14]).toBe(5);
  street.restore();
  pine.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -8));
  pine.instanceMatrix.needsUpdate = true;
  street.select(camera, false);
  expect([pine.visible, snow.visible]).toEqual([false, false]);
  street.restore();
  street.dispose();
  expect(level.autoUpdate && pine.visible && snow.visible).toBe(true);
  pine.dispose();
  snow.dispose();
  shape.dispose();
  material.dispose();
});

describe('district light waves', () => {
  it('clamps targets, supports immediate loads and restarts from current brightness', () => {
    const wave = new Restoration();
    wave.set(2, 0);
    expect(wave.value()).toBe(1);
    wave.set(-1, 2);
    wave.advance(1);
    expect(wave.value()).toBeCloseTo(0.5);
    wave.set(1, 0.5);
    expect(wave.value()).toBeCloseTo(0.5);
    wave.advance(1);
    expect(wave.value()).toBe(1);
  });

  it('reaches the origin first and even the furthest edge by the deadline', () => {
    const wave = new Restoration();
    wave.set(1, 4, [-50, 0, 20]);
    wave.advance(1);
    expect(wave.at([-50, 0, 20])).toBeGreaterThan(0.9);
    expect(wave.at([32, 0, 20])).toBe(0);
    wave.advance(3);
    expect(wave.at([100, 0, -80])).toBe(1);
  });

  it('keeps roughly one in three addresses lit and respects permanent lamps', () => {
    let count = 0;
    for (let x = -125; x <= 125; x++) {
      const seed = lampSeed([x, 0, -12]);
      expect(seed).toBeGreaterThanOrEqual(0);
      expect(seed).toBeLessThan(1);
      expect(lampPower(seed, 1)).toBe(1);
      expect(lampPower(seed, 0, true)).toBe(1);
      count += lampPower(seed, 0);
    }
    expect(count / 251).toBeCloseTo(0.35, 1);
  });
});

it('finds late prop feet below a broad tabletop and distinguishes a solid base', () => {
  const scene = new Scene(), errands = new Group(), table = new Group(), crate = new Group();
  expect(propContacts(scene)).toEqual([]);
  errands.name = 'errands';
  scene.add(errands);
  const legs = new BufferGeometry(), base = new BufferGeometry(), paint = new MeshStandardMaterial();
  legs.setAttribute('position', new Float32BufferAttribute([
    -0.46, 0, 0.26, 0.42, 0.01, -0.3, 0.66, 0.62, 0.43, 0, 0.2, 0,
  ], 3));
  base.setAttribute('position', new Float32BufferAttribute([0.3, 0, 0, 0, 0, 0.2, 0, 0.3, 0], 3));
  table.add(new Mesh(legs, paint));
  crate.add(new Mesh(base, paint));
  const tree = new Group(), ornaments = new InstancedMesh(base, paint, 1), star = new Mesh(base, paint);
  star.position.y = 2.6;
  tree.add(ornaments, star);
  errands.add(table, crate, tree);
  const contacts = propContacts(scene);
  expect(contacts).toHaveLength(3);
  expect(contacts[0].legs).toBe(true);
  expect(contacts[0].footX).toBeCloseTo(0.44);
  expect(contacts[0].footZ).toBeCloseTo(0.28);
  expect(contacts[0].h).toBeCloseTo(0.62);
  expect(contacts[1].legs).toBe(false);
  expect(contacts[2]).toMatchObject({ root: tree, w: 0.26, d: 0.26, h: 2.6, legs: false });
  ornaments.dispose();
  legs.dispose();
  base.dispose();
  paint.dispose();
});

it('reflects each bulb once and invalidates the map on motion and restoration', () => {
  const scene = new Scene(), camera = new PerspectiveCamera();
  const lights = new CityLights(scene, camera);
  const glass = new MeshStandardMaterial(), shape = new PlaneGeometry();
  const bulb = new InstancedMesh(shape, glass, 1);
  bulb.name = 'bulb-row-festive:glow/#ffffff';
  bulb.setMatrixAt(0, new Matrix4().makeTranslation(3, 5, 7));
  bulb.setColorAt(0, new Color('#ff3b4e'));
  const socket = bulb.clone(), distant = bulb.clone();
  socket.name = 'bulb-row-festive:metal';
  scene.add(bulb, socket, distant);
  const map = reflections(scene, lights);
  let draws = 0;
  const draw = () => map.draw({
    autoClear: true, clear() {}, setRenderTarget() {},
    render(batch) {
      draws++;
      expect(batch.children).toHaveLength(1);
      const mesh = batch.children[0] as Mesh;
      const source = mesh.geometry.getAttribute('source'), colour = mesh.geometry.getAttribute('glass');
      expect(source.count).toBe(1);
      expect(source.getZ(0)).toBe(7);
      expect(colour.getX(0)).toBeGreaterThan(colour.getY(0));
    },
  }, camera);
  draw();
  camera.rotateY(0.5);
  draw();
  expect(draws).toBe(1);
  camera.position.x++;
  draw();
  lights.setRestoration('row', 1, 2);
  lights.update(1);
  draw();
  lights.update(1);
  draw();
  draw();
  expect(draws).toBe(4);
  map.dispose();
  lights.dispose();
  for (const mesh of [bulb, socket, distant]) mesh.dispose();
  shape.dispose();
  glass.dispose();
});

describe('real light budget', () => {
  it('follows a door lamp from closed through a changing spill and back', () => {
    const scene = new Scene(), director = new CityLights(scene, new PerspectiveCamera());
    const door = lamp(1).desc;
    door.intensity = 0;
    director.addLamp(door);
    director.update(0);
    expect(director.local).toHaveLength(0);
    const point = scene.children[0] as PointLight;
    for (const intensity of [3, 8, 2, 0]) {
      door.intensity = intensity;
      director.update(0.32);
      expect(point.intensity).toBe(intensity);
    }
    expect(director.key).toBeNull();
    director.dispose();
  });

  it('lights the near lamp before the far one in a six-second restoration', () => {
    const scene = new Scene(), camera = new PerspectiveCamera();
    const director = new CityLights(scene, camera);
    for (const x of [0, 24]) {
      director.addLamp({ position: [x, 2, 0], intensity: 30, range: 11, color: '#ffb65c', district: 'row' });
    }
    director.setRestoration('row', 0, 0);
    director.setRestoration('row', 1, 6, [0, 2, 0]);
    director.update(1);
    const [near, far] = scene.children as PointLight[];
    expect(near.intensity).toBeGreaterThan(far.intensity);
    director.update(5);
    expect(near.intensity).toBe(30);
    expect(far.intensity).toBe(30);
    director.dispose();
  });

  function lamp(x: number) {
    const entry = new Lamp({
      position: [x, 2, 0], intensity: 30, range: 8, color: '#ffb65c', district: 'row', alwaysOn: true,
    });
    entry.power = 1;
    return entry;
  }

  it('keeps the most important eight and excludes dark or distant lamps', () => {
    const source = Array.from({ length: 14 }, (_, i) => lamp(13 - i));
    const selected: Lamp[] = [];
    source[13].power = 0;
    selectLamps(source, new Vector3(), selected);
    expect(selected.map(l => l.desc.position[0])).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    selectLamps(source, new Vector3(80, 2, 0), selected);
    expect(selected).toHaveLength(0);
  });

  it('fades out before moving a slot and disposes every light', () => {
    const scene = new Scene(), camera = new PerspectiveCamera();
    const director = new CityLights(scene, camera);
    for (let i = 0; i < 9; i++) director.addLamp(lamp(i * 2).desc);
    director.update(0);
    expect(scene.children).toHaveLength(8);
    const first = scene.children[0] as PointLight;
    expect(first.intensity).toBe(30);
    camera.position.x = 16;
    director.update(0.1);
    expect(first.position.x).toBe(0);
    expect(first.intensity).toBeLessThan(30);
    expect(first.intensity).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) director.update(0.1);
    expect(first.position.x).toBe(16);
    expect(first.intensity).toBeGreaterThan(0);
    director.dispose();
    expect(scene.children).toHaveLength(0);
  });

  it('keeps the ground key on a near tie, then follows the strongest lamp', () => {
    const scene = new Scene(), camera = new PerspectiveCamera();
    const director = new CityLights(scene, camera);
    director.addLamp(lamp(0).desc);
    director.addLamp(lamp(8).desc);
    director.update(0);
    expect(director.key).toBe(director.sources[0]);
    camera.position.x = 4.1;
    director.update(0.1);
    expect(director.key).toBe(director.sources[0]);
    camera.position.x = 8;
    director.update(0.1);
    expect(director.key).toBe(director.sources[1]);
    camera.position.x = 55;
    director.update(0);
    expect(director.key).toBeNull();
    director.dispose();
  });

  it('crossfades each lamp between real and projected spill', () => {
    const scene = new Scene(), camera = new PerspectiveCamera();
    const director = new CityLights(scene, camera);
    director.addLamp(lamp(0).desc);
    const source = director.sources[0];
    const point = scene.children[0] as PointLight;
    director.update(0.16);
    expect(source.real).toBeCloseTo(0.5);
    expect(point.intensity + 30 * (1 - source.real)).toBeCloseTo(30);
    director.update(0.16);
    expect(source.real).toBe(1);
    camera.position.x = 40;
    director.update(0.32);
    expect(source.real).toBe(0);
    expect(point.intensity).toBe(0);
    director.dispose();
  });
});

it('marks only grounded snow travel and lets the prints fade away', () => {
  const trail = new SnowTrail();
  const player = {
    position: new Vector3(),
    motion: { speed: 4, turn: 0, grounded: true, verticalSpeed: 0, skating: false },
  };
  const snow = { groundKind: () => 'snow' as const };
  const field = trail.texture.image.data as Uint8Array;
  trail.update(0, player, snow);
  player.position.z = 0.4;
  trail.update(0.1, player, { groundKind: () => 'ice' });
  player.motion.grounded = false;
  player.position.z = 0.8;
  trail.update(0.1, player, snow);
  player.motion.grounded = true;
  player.position.z = 4;
  trail.update(0.1, player, snow);
  expect(field.every(x => x === 128)).toBe(true);
  player.position.z = 4.4;
  trail.update(0.1, player, snow);
  expect(field.some(x => x < 80)).toBe(true);
  expect(trail.visible.value).toBe(true);
  for (let i = 0; i < 150; i++) trail.update(0.1, player, snow);
  expect(field.every(x => x === 128)).toBe(true);
  expect(trail.visible.value).toBe(false);
  trail.texture.dispose();
});

it('clears tracks on low and resumes from the current foot position', () => {
  const trail = new SnowTrail();
  const player = {
    position: new Vector3(),
    motion: { speed: 2, turn: 0, grounded: true, verticalSpeed: 0, skating: false },
  };
  const step = () => {
    player.position.z += 0.4;
    trail.update(0.1, player, { groundKind: () => 'snow' });
  };
  step();
  step();
  expect(trail.visible.value).toBe(true);
  trail.setEnabled(false);
  const version = trail.texture.version;
  step();
  step();
  expect(trail.texture.version).toBe(version);
  expect(trail.visible.value).toBe(false);
  trail.setEnabled(true);
  step();
  expect(trail.visible.value).toBe(false);
  step();
  expect(trail.visible.value).toBe(true);
  trail.texture.dispose();
});

it('bounds preset costs and keeps the high shadow budget', () => {
  const levels = [presets.low, presets.medium, presets.high, presets.ultra];
  for (let i = 1; i < levels.length; i++) {
    for (const key of ['pixelRatio', 'shadowSize', 'snowCount', 'aoSamples', 'bloomLevels'] as const) {
      expect(levels[i][key]).toBeGreaterThanOrEqual(levels[i - 1][key]);
    }
  }
  expect(presets.high.shadowSize).toBe(2048);
  expect(presets.high.aoSamples).toBeGreaterThan(0);
  expect(presets.high.smaa).toBe('high');
  expect(presets.low.aoSamples).toBe(0);
});
