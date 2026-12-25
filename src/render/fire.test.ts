import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, PointLight, Scene, Texture, Vector3 } from 'three';
import { expect, it } from 'vitest';
import type { InteriorBuild } from '../contracts';
import { createFire } from './fire';
import { CityLights } from './lights';
import { createMoon } from './moon';
import { presets } from './presets';

function home(): InteriorBuild {
  return {
    id: 'bakery', root: new Group(), doorSpot: 'door', entry: [400, 0, 1], entryFacing: Math.PI,
    exit: [400, 0, 3], fire: [402, 0.5, -2.6], host: { npc: 'baker', position: [399, 0, -1.7], facing: 0 },
    bounds: { min: [396, -3], max: [404, 3] }, height: 3.6, colliders: [], views: new Map(), update() {},
    lamps: [
      { position: [402, 0.6, -2.6], color: '#ff7a2c', range: 3, intensity: 1, district: 'row', alwaysOn: true },
      { position: [400, 2, 0], color: '#ffcb8c', range: 5, intensity: 4, district: 'row', alwaysOn: true },
    ],
  };
}

it('reuses one shadow source and restores the cached moon lens, pose and fill after leaving', () => {
  const scene = new Scene(), env = new Texture();
  const light = createMoon(scene, env);
  const subject = new Vector3(-5, 0, 86);
  light.configure(presets.high);
  light.follow(subject);
  const key = scene.children.find(child => child instanceof DirectionalLight)!;
  const fill = scene.children.find(child => child instanceof HemisphereLight)!;
  const snapshot = () => [
    key.position.toArray(), key.target.position.toArray(), key.color.getHex(), key.intensity,
    fill.color.getHex(), fill.groundColor.getHex(), fill.intensity, scene.environmentIntensity,
    key.shadow.camera.uuid, key.shadow.radius, key.shadow.bias, key.shadow.normalBias, key.shadow.intensity,
  ];
  const before = snapshot();
  light.setInterior(home(), true);
  expect(key.shadow.camera).toBeInstanceOf(PerspectiveCamera);
  expect(key.shadow.autoUpdate).toBe(true);
  expect(scene.environmentIntensity).toBe(0);
  expect(fill.color.r).toBeGreaterThan(fill.color.b);
  light.flicker(0.94);
  light.setInterior(home(), false);
  expect(key.shadow.intensity).toBe(0);
  light.setInterior(null, false);
  light.follow(subject);
  expect(key.shadow.autoUpdate).toBe(false);
  expect(key.shadow.needsUpdate).toBe(true);
  expect(snapshot()).toEqual(before);
  light.dispose();
  env.dispose();
  expect(scene.children).toHaveLength(0);
});

it('switches lamp pools on the first frame and keeps the pendant steady while the fire pulses', () => {
  const scene = new Scene(), camera = new PerspectiveCamera(), room = home();
  const director = new CityLights(scene, camera);
  director.addLamp({ ...room.lamps[0], position: [0, 1, 0], intensity: 3 });
  for (const lamp of room.lamps) director.addLamp(lamp);
  const power = (x: number) => scene.children.reduce((sum, light) =>
    sum + (light instanceof PointLight && light.position.x === x ? light.intensity : 0), 0);
  director.place(0);
  expect(power(0)).toBe(3);
  camera.position.fromArray(room.entry);
  director.setInterior(room);
  director.place(0.001, 0.95);
  const low = power(402);
  expect(low).toBeGreaterThan(0);
  expect(power(0)).toBe(0);
  expect(power(400)).toBe(4);
  director.place(0.01, 1.05);
  expect(power(402)).toBeGreaterThan(low);
  expect(power(400)).toBe(4);
  camera.position.set(0, 0, 0);
  director.setInterior(null);
  director.place(0.001);
  expect(power(0)).toBe(3);
  expect(power(402)).toBe(0);
  director.dispose();
});

it('limits the speed of flicker and holds still in reduced motion', () => {
  const room = home(), fire = createFire(room, () => 0.5);
  let power = fire.update(0, false, 1080);
  for (let frame = 1; frame < 600; frame++) {
    const now = fire.update(frame / 60, false, 1080);
    expect(Math.abs(now - power)).toBeLessThan(0.007);
    expect(Math.abs(now - 1)).toBeLessThan(0.11);
    power = now;
  }
  expect(power).not.toBe(1);
  expect(fire.update(2, true, 1080)).toBe(1);
  expect(fire.update(8, true, 1080)).toBe(1);
  fire.dispose();
  expect(room.root.children).toHaveLength(0);
});
