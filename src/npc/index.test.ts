/** The snowfolk module among the real streets: shadows, slow frames and the reduced motion setting. */
import { Mesh } from 'three';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import type { WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { dialogue } from './dialogue';
import { Folk, type Surroundings } from './folk';
import { createNpcs } from './index';
import { buildStreet, createContext, createStandingPip, noInteractions } from './testStreet';

let world: WorldBuild;
beforeAll(async () => {
  world = await buildStreet();
}, 30_000);

afterEach(() => {
  dialogue.abandon();
  gameStore.getState().updateSettings({ reducedMotion: false });
  vi.restoreAllMocks();
});

async function street() {
  const context = await createContext(world);
  gameStore.setState({ phase: 'playing' });
  const player = createStandingPip(40, 40);
  const npcs = createNpcs(context, world, player, noInteractions);
  return { ...context, npcs, player };
}

test('moving snowfolk never join the cached moon shadow, however the camera comes and goes', async () => {
  const { scene, camera, npcs, physics } = await street();
  const casting = () => {
    let count = 0;
    for (const root of scene.children.filter((child) => child.name === 'Snowfolk')) {
      root.traverse((part) => void (count += part instanceof Mesh && part.castShadow ? 1 : 0));
    }
    return count;
  };
  for (const z of [90, 200, 90, -200, 60, 30]) {
    camera.position.set(0, 2, z);
    for (let i = 0; i < 8; i++) npcs.update(1 / 60, i / 60);
    expect(casting()).toBe(0);
  }
  npcs.dispose();
  physics.dispose();
});

test('at ten frames a second, walkers updated every fourth frame still report their speed', async () => {
  const { camera, npcs, physics } = await street();
  const original = Folk.prototype.update;
  const steps: Array<{ id: string; dt: number; speed: number }> = [];
  vi.spyOn(Folk.prototype, 'update').mockImplementation(function (this: Folk, dt: number, around: Surroundings) {
    original.call(this, dt, around);
    steps.push({ id: this.id, dt, speed: this.motion.speed });
  });
  // Far off, so that everyone takes a turn every fourth frame.
  camera.position.set(0, 2, 300);
  for (let i = 0; i < 40; i++) npcs.update(0.1, i * 0.1);
  expect(Math.min(...steps.map((step) => step.dt))).toBeGreaterThan(0.05);
  expect(Math.max(...steps.map((step) => step.dt))).toBeLessThanOrEqual(0.1 + 1e-9);
  // The speed the legs see is that of the last step of a turn.
  expect(steps.filter((step) => step.id === 'stroller').at(-1)!.speed).toBeGreaterThan(0.3);
  npcs.dispose();
  physics.dispose();
});

test('turning reduced motion on mid-conversation shows this line and the next ones at once', async () => {
  const { events, npcs, physics, player } = await street();
  player.teleport([-5.67, 0, 88.24]);
  events.emit('interact', { id: 'npc.baker' });
  npcs.update(0.05, 0);
  const talk = () => dialogue.store.getState().talk!;
  expect(talk().shown).toBeLessThan(talk().text.length);

  gameStore.getState().updateSettings({ reducedMotion: true });
  npcs.update(0.016, 0);
  expect(talk().shown).toBe(talk().text.length);
  dialogue.press();
  expect(talk().line).toBe(1);
  expect(talk().shown).toBe(talk().text.length);

  // And typing comes back when it is turned off again.
  gameStore.getState().updateSettings({ reducedMotion: false });
  dialogue.press();
  if (dialogue.store.getState().talk) expect(talk().shown).toBe(0);
  npcs.dispose();
  physics.dispose();
});
