import { Mesh, PerspectiveCamera, Points, Scene, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { COURSE, shotAt, type Shot, TREE_TOP } from '../finale/course';
import { createShow } from '../finale/show';
import { finaleLight } from './finale';

const mittens = [0, 1.6, 5.8] as const;
const seconds = COURSE.arrive - COURSE.lift;

it('stays in the tracking shot, circles the crown and comes home on cue', () => {
  const scene = new Scene(), show = createShow(scene);
  const light = finaleLight(scene);
  const star = show.root.getObjectByName('Christmas Star')!;
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 600);
  const shot: Shot = { position: [0, 0, 0], target: [0, 0, 0], fov: 50 };
  const screen = new Vector3();
  show.begin(mittens, seconds);
  expect(show.root.position.toArray()).toEqual(mittens);
  let minX = 0, maxX = 0, north = false;
  for (let frame = 0; frame < 576; frame++) {
    const time = COURSE.lift + frame / 60;
    shotAt(time, false, shot);
    camera.position.fromArray(shot.position);
    camera.lookAt(...shot.target);
    camera.fov = shot.fov;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    star.getWorldPosition(screen);
    screen.project(camera);
    expect(Math.max(Math.abs(screen.x), Math.abs(screen.y)), 'at ' + time).toBeLessThan(0.9);
    minX = Math.min(minX, show.root.position.x);
    maxX = Math.max(maxX, show.root.position.x);
    if (show.root.position.z < 0) north = true;
    expect(show.root.position.z).toBeLessThan(12);
    expect(light.wave.value.w).toBe(-1);
    show.update(1 / 60, time + 1 / 60);
  }
  expect(minX).toBeLessThan(-3);
  expect(maxX).toBeGreaterThan(3);
  expect(north).toBe(true);
  expect(show.root.position.distanceTo(new Vector3(...TREE_TOP))).toBeCloseTo(0);
  show.update(2, 14);
  expect(light.wave.value.w).toBeCloseTo(2);
  expect(light.aurora).toBe(1);
  show.update(16, 30);
  expect(light.wave.value.w).toBe(-1);
  expect(light.aurora).toBe(0);
  expect(show.root.getObjectByName('Stardust')!.visible).toBe(false);
  show.dispose();
});

it('keeps the light on the glass through landing and sends the wave down before it spreads', () => {
  const scene = new Scene(), show = createShow(scene);
  const { source, wave } = finaleLight(scene);
  const star = show.root.getObjectByName('Christmas Star')!;
  const centre = new Vector3();
  show.begin([0.05, 0.7, 5.55], seconds);
  show.update(seconds - 0.25, 11.75);
  star.getWorldPosition(centre);
  expect(centre.distanceTo(new Vector3().copy(source.value))).toBeLessThan(0.001);
  show.update(0.25, 12);
  expect(wave.value.x).toBeCloseTo(TREE_TOP[1]);
  expect(source.value.w).toBeGreaterThan(1);
  show.update(2, 14);
  expect(wave.value.x).toBeGreaterThan(10);
  expect(wave.value.x).toBeLessThan(15);
  expect(wave.value.z).toBe(0);
  show.update(4, 18);
  expect(wave.value.y).toBeGreaterThan(30);
  expect(wave.value.z).toBe(1);
  show.update(12, 30);
  const resting = source.value.clone();
  expect(resting.w).toBeGreaterThan(0);
  expect(resting.w).toBeLessThan(0.5);
  show.clear();
  show.settle();
  expect(source.value).toEqual(resting);
  show.dispose();
});

it('cancels the whole show immediately, reuses the warmed materials and disposes them', () => {
  const scene = new Scene(), show = createShow(scene);
  const light = finaleLight(scene);
  let batches = 0, released = 0;
  show.root.traverse(node => {
    if (node instanceof Mesh || node instanceof Points) {
      batches++;
      node.geometry.addEventListener('dispose', () => released++);
      node.material.addEventListener('dispose', () => released++);
    }
  });
  expect(batches).toBeLessThanOrEqual(15);
  expect(show.root.visible).toBe(false);
  for (const at of [0, 2, seconds, seconds + 2, seconds + 12]) {
    show.begin(mittens, seconds);
    show.update(at, at);
    show.settle();
    let visible = 0;
    show.root.traverseVisible(node => {
      if (node instanceof Mesh || node instanceof Points) visible++;
    });
    expect(visible).toBeGreaterThan(0);
    expect(visible).toBeLessThanOrEqual(3);
    expect(light.aurora).toBe(0);
    expect(light.wave.value.w).toBe(-1);
    show.begin(mittens, seconds);
    show.update(at, at);
    show.clear();
    show.update(1, at + 1);
    expect(show.root.visible).toBe(false);
    expect(light.source.value.w).toBe(0);
    expect(light.wave.value.w).toBe(-1);
    expect(light.aurora).toBe(0);
  }
  expect(released).toBe(0);
  show.dispose();
  expect(released).toBe(batches * 2);
  expect(scene.children).toHaveLength(0);
  expect(light.show).toBeUndefined();
});
