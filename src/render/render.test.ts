import { describe, expect, it } from 'vitest';
import { PerspectiveCamera, PointLight, Scene, Vector3 } from 'three';
import { CityLights, Lamp, selectLamps } from './lights';
import { presets } from './presets';
import { lampPower, lampSeed, Restoration } from './restoration';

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

describe('real light budget', () => {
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
