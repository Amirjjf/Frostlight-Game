import { MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { GameEvents, Interactable, Motion, Vec3 } from '../contracts';
import { createEventBus } from '../core/events';
import { createRandom } from '../core/random';
import { createPhysics } from '../physics';
import { SnowballFlight, type SnowballImpact, type SnowballTarget } from './ballistics';
import { BeaconRules } from './beacon-rules';
import { IceTrace } from './ice-rules';
import { LightGraph } from './light-graph';
import { RangeRules } from './range-rules';
import {
  createBeacons, createIceTrail, createLightPuzzle, createSnowballRange, createSnowballThrowing,
  generateLightPuzzle, iceTrailGroundKind, type Activity, type RangeRounds,
} from './index';

function harness() {
  const scene = new Scene();
  const events = createEventBus();
  const shared = new MeshStandardMaterial();
  const disposeShared = vi.spyOn(shared, 'dispose');
  const materials = { surface: () => shared, glow: () => shared, window: () => shared, sparks: () => shared };
  const complete: GameEvents['activity:complete'][] = [];
  const progress: GameEvents['activity:progress'][] = [];
  const started: GameEvents['activity:start'][] = [];
  events.on('activity:complete', (event) => complete.push(event));
  events.on('activity:progress', (event) => progress.push(event));
  events.on('activity:start', (event) => started.push(event));
  const items = new Map<string, Interactable>();
  const interactions = {
    add(item: Interactable) {
      items.set(item.id, item);
      return () => { items.delete(item.id); };
    },
  };
  let allowed = true;
  let reduced = false;
  const context = { scene, events, materials, reducedMotion: () => reduced, canPlay: () => allowed };
  return {
    ...context, context, complete, progress, started, interactions, items,
    setReduced(value: boolean) { reduced = value; },
    permit(value: boolean) { allowed = value; },
    interact(id: string) { events.emit('interact', { id }); },
    clean() {
      expect(items.size).toBe(0);
      expect(scene.children).toHaveLength(0);
      expect(disposeShared).not.toHaveBeenCalled();
      disposeShared.mockRestore();
      shared.dispose();
    },
  };
}

function advance(system: Pick<Activity, 'update'>, frames: number, dt = 0.1) {
  for (let i = 0; i < frames; i++) system.update(dt, i * dt);
}

const noSolids = (_from: Vector3, _direction: Vector3, distance: number) => distance;

describe('snowball throwing', () => {
  it('sweeps through a moving sphere even when both endpoint positions miss', () => {
    const target: SnowballTarget = {
      id: 'mover', radius: 0.04, previous: new Vector3(3.2, 1, -3.2),
      position: new Vector3(3.2, 1, 3.2), active: true,
    };
    const hits: SnowballImpact[] = [];
    const pool = new SnowballFlight(1, [target], noSolids, (hit) => hits.push(hit));
    expect(pool.launch(new Vector3(0, 1, 0), new Vector3(64, 0, 0))).toBe(true);
    expect(pool.launch(new Vector3(), new Vector3())).toBe(false);
    pool.update(0.1);
    expect(hits[0].target).toBe('mover');
    expect(hits[0].position[0]).toBeCloseTo(3.1, 1);
    expect(hits).toHaveLength(1);
    expect(pool.balls[0].active).toBe(false);
    expect(pool.launch(new Vector3(), new Vector3())).toBe(true);
  });

  it('sweeps against Rapier solids before a target behind a thin wall', async () => {
    const physics = await createPhysics();
    try {
      physics.addColliders([{ shape: 'box', position: [1.3, 1, 0], halfSize: [0.002, 2, 1] }]);
      const target = { id: 'behind', position: new Vector3(2, 1, 0), radius: 0.15, active: true };
      const hits: SnowballImpact[] = [];
      const pool = new SnowballFlight(1, [target],
        (from, direction, length, radius) => physics.sphereCastDistance(from, direction, length, radius),
        (hit) => hits.push(hit));
      pool.launch(new Vector3(0, 1, 0), new Vector3(250, 0, 0));
      pool.update(0.1);
      expect(hits).toHaveLength(1);
      expect(hits[0].target).toBeNull();
      expect(hits[0].position[0]).toBeCloseTo(1.203, 2);
    } finally { physics.dispose(); }
  });

  it('takes press and release, cancels aim on pause, and removes all input and target hooks', () => {
    const env = harness();
    const window = new EventTarget();
    const document = Object.assign(new EventTarget(), { defaultView: window, pointerLockElement: null });
    const canvas = Object.assign(new EventTarget(), { ownerDocument: document }) as unknown as HTMLCanvasElement;
    const camera = new PerspectiveCamera();
    camera.position.set(0, 1, -4);
    camera.lookAt(0, 1, 5);
    const onThrow = vi.fn();
    const onHit = vi.fn();
    const hitEvent = vi.fn();
    env.events.on('snowball:hit', hitEvent);
    const thrower = createSnowballThrowing(env.context, {
      canvas, camera, player: { position: new Vector3(), heading: 0 }, castStatic: noSolids, onThrow, onHit,
    });
    const remove = thrower.addTarget({ id: 'target', position: new Vector3(0, 1, 5), radius: 0.52, active: true });
    const pointer = (kind: 'pointerdown' | 'pointerup') => Object.assign(new Event(kind), {
      pointerId: 1, button: 0, pointerType: 'mouse',
    });
    thrower.start();
    canvas.dispatchEvent(pointer('pointerdown'));
    advance(thrower, 3);
    expect(onThrow).not.toHaveBeenCalled();
    env.events.emit('pause', { paused: true });
    window.dispatchEvent(pointer('pointerup'));
    env.events.emit('pause', { paused: false });
    advance(thrower, 3);
    expect(onThrow).not.toHaveBeenCalled();
    canvas.dispatchEvent(pointer('pointerdown'));
    window.dispatchEvent(pointer('pointerup'));
    advance(thrower, 8);
    expect(onThrow).toHaveBeenCalledTimes(1);
    expect(onHit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ target: 'target' }));
    expect(hitEvent).toHaveBeenCalledTimes(1);
    remove();
    thrower.replay();
    canvas.dispatchEvent(pointer('pointerdown'));
    window.dispatchEvent(pointer('pointerup'));
    advance(thrower, 8);
    expect(onThrow).toHaveBeenCalledTimes(2);
    expect(onHit).toHaveBeenCalledTimes(1);
    thrower.dispose();
    thrower.start();
    canvas.dispatchEvent(pointer('pointerdown'));
    window.dispatchEvent(pointer('pointerup'));
    advance(thrower, 8);
    expect(onThrow).toHaveBeenCalledTimes(2);
    env.clean();
  });
});

describe('range', () => {
  const rounds: RangeRounds = [
    { seconds: 1, targets: [{ kind: 'standing', position: [0, 0, 5] }] },
    { seconds: 1, targets: [{ kind: 'moving', position: [0, 0, 7], travel: [2, 0, 0] }] },
    { seconds: 1, targets: [{ kind: 'surprise', position: [0, 0, 9], delay: 0.3 }] },
  ];

  it('resumes during a break with the completed round and its score intact', () => {
    const first = new RangeRules(rounds);
    first.update(0.7);
    expect(first.hit(0, 0)).toBe(true);
    first.update(0.8);
    const resumed = new RangeRules(rounds);
    resumed.restore(first.checkpoint());
    resumed.restore(first.checkpoint());
    expect(resumed.roundsFinished).toBe(1);
    expect(resumed.score).toBe(10);
    expect(resumed.hit(0, 0)).toBe(false);
    resumed.update(0.5);
    expect(resumed.round).toBe(1);
    expect(resumed.hit(1, 0)).toBe(true);
    expect(resumed.score).toBe(30);
  });

  it('finishes every round with zero hits and scores each target once on replay', () => {
    const env = harness();
    const targets = new Map<string, SnowballTarget>();
    const game = createSnowballRange(env.context, {
      rounds, facing: Math.PI,
      thrower: { clear() {}, addTarget(target) {
        targets.set(target.id, target);
        return () => { targets.delete(target.id); };
      } },
    });
    const hit = (target: string) => env.events.emit('snowball:hit', { target, position: [0, 0, 0] });
    game.start();
    env.events.emit('pause', { paused: true });
    advance(game, 100);
    hit('range.0.0');
    expect(game.score).toBe(0);
    expect(game.round).toBe(1);
    env.events.emit('pause', { paused: false });
    advance(game, 60);
    expect(env.complete).toEqual([{ activity: 'snowballRange', score: 0 }]);
    expect(env.progress.map(({ done }) => done)).toEqual([0, 0, 1, 2, 3]);
    game.replay();
    hit('range.0.0');
    hit('range.0.0');
    expect(game.score).toBe(10);
    advance(game, 13);
    const mover = targets.get('range.1.0')!;
    expect(mover.active).toBe(true);
    expect(mover.position.x).not.toBe(mover.previous!.x);
    hit(mover.id);
    advance(game, 12);
    hit('range.2.0');
    expect(game.score).toBe(30);
    advance(game, 4);
    hit('range.2.0');
    expect(env.complete.at(-1)).toEqual({ activity: 'snowballRange', score: 60 });
    game.stop();
    expect([...targets.values()].every((target) => !target.active)).toBe(true);
    game.dispose();
    expect(targets.size).toBe(0);
    env.clean();
  });
});

describe('lantern circuit', () => {
  const layoutFor = (seed: number) => generateLightPuzzle(createRandom(seed)('circuit'), [32, 4, -26], 0.85);

  it('makes varied, initially unpowered grids that are all solvable and reproducible', () => {
    const masks = new Set<string>();
    for (let seed = 0; seed < 80; seed++) {
      const layout = layoutFor(seed);
      masks.add(layout.nodes.map(({ ports }) => ports).join(','));
      expect(layout).toEqual(layoutFor(seed));
      const graph = new LightGraph(layout);
      graph.update(100);
      expect(graph.litStalls).toBe(0);
      for (let i = 0; i < layout.nodes.length; i++) while (graph.turns[i]) graph.turn(i);
      graph.update(0.1);
      expect(graph.flow(layout.edges[0], true)).toBeCloseTo(0.48 / 2.8);
      expect(graph.litStalls).toBe(0);
      graph.update(10);
      expect(graph.litStalls).toBe(4);
      graph.reset();
      graph.update(0.1, true);
      expect(graph.litStalls).toBe(0);
    }
    expect(masks.size).toBeGreaterThan(5);
  });

  it('keeps a powered stall lit while a second branch is connected', () => {
    const graph = new LightGraph({
      facing: 0,
      nodes: [
        { position: [0, 0, 0], kind: 'generator', ports: 3, initialTurn: 0 },
        { position: [0, 0, 1], kind: 'junction', ports: 5, initialTurn: 0 },
        { position: [1, 0, 0], kind: 'junction', ports: 10, initialTurn: 1 },
        { position: [0, 0, 2], kind: 'stall', ports: 4, initialTurn: 0 },
        { position: [2, 0, 0], kind: 'stall', ports: 8, initialTurn: 0 },
      ],
      edges: [
        { a: 0, b: 1, portA: 0, portB: 2, length: 1 },
        { a: 0, b: 2, portA: 1, portB: 3, length: 1 },
        { a: 1, b: 3, portA: 0, portB: 2, length: 1 },
        { a: 2, b: 4, portA: 1, portB: 3, length: 1 },
      ],
    });
    graph.update(1);
    expect(graph.litStalls).toBe(1);
    graph.turn(2);
    expect(graph.lit(3)).toBe(true);
    expect(graph.lit(4)).toBe(false);
    graph.update(1);
    expect(graph.litStalls).toBe(2);
    graph.turn(1);
    expect(graph.lit(3)).toBe(false);
    expect(graph.lit(4)).toBe(true);
  });

  it('completes via E events and replays with instant flow under reduced motion', () => {
    const env = harness();
    const layout = layoutFor(15);
    const game = createLightPuzzle(env.context, layout, env.interactions);
    const solve = () => {
      for (let i = 1; i <= 6; i++) {
        for (let count = layout.nodes[i].initialTurn; count > 0 && count < 4; count++) {
          expect(env.items.get(`lightPuzzle.junction.${i}`)?.enabled()).toBe(true);
          env.interact(`lightPuzzle.junction.${i}`);
        }
      }
    };
    game.start();
    solve();
    advance(game, 8);
    expect(env.complete).toHaveLength(0);
    advance(game, 100);
    expect(env.complete).toEqual([{ activity: 'lightPuzzle', score: 4 }]);
    env.setReduced(true);
    game.replay();
    expect(env.progress.at(-1)?.done).toBe(0);
    solve();
    advance(game, 1);
    expect(env.complete).toHaveLength(2);
    expect(env.started).toHaveLength(2);
    game.dispose();
    game.start();
    expect(env.started).toHaveLength(2);
    env.clean();
  });
});

describe('ice trail', () => {
  const pattern: Vec3[] = [[13, 2, -8], [17, 2, -8], [17, 2, -4], [13, 2, -4]];

  it('keeps progress through misses and accepts only grounded, nearby sequential checkpoints', () => {
    const rules = new IceTrace(pattern);
    rules.update(0.1, 13, 2, -8, false);
    rules.update(0.1, 13, 4, -8, true);
    rules.update(0.1, 13, 2, -4, true);
    expect(rules.done).toBe(0);
    rules.update(0.1, 13, 2, -8.7, true);
    rules.update(0.1, 17, 2, -4, true);
    expect(rules.done).toBe(1);
    rules.update(0.1, 14.2, 2, -7.3, true);
    expect(rules.done).toBe(2);
    const ground = iceTrailGroundKind(() => 'cobble', [{ center: [15, 2, -6], radius: 4 }]);
    expect(ground(13, -8)).toBe('ice');
    expect(ground(3, -8)).toBe('cobble');
  });

  it('completes on a translated pattern and resets on replay', () => {
    const env = harness();
    const motion: Motion = { speed: 3, grounded: true, verticalSpeed: 0, skating: true, turn: 0 };
    const player = { motion, position: new Vector3() };
    const game = createIceTrail(env.context, { player, pattern });
    const trace = new IceTrace(pattern);
    for (const replay of [false, true]) {
      if (replay) game.replay();
      else game.start();
      expect(env.progress.at(-1)?.done).toBe(0);
      for (const point of trace.checkpoints) {
        player.position.fromArray(point);
        advance(game, 1);
      }
      expect(env.complete.at(-1)).toEqual({ activity: 'iceTrail', score: trace.checkpoints.length });
    }
    expect(env.complete).toHaveLength(2);
    game.dispose();
    env.clean();
  });

  it('resumes at the saved checkpoint without crediting a jump across the trail', () => {
    const env = harness();
    const motion: Motion = { speed: 3, grounded: true, verticalSpeed: 0, skating: true, turn: 0 };
    const player = { motion, position: new Vector3() };
    const points = new IceTrace(pattern, 0.1).checkpoints;
    let teleportCount = 0;
    const game = createIceTrail(env.context, { player, pattern, tolerance: 0.1, teleportCount: () => teleportCount });
    const middle = points[2];
    player.position.fromArray(middle).add(new Vector3(-0.3, 0, 0));
    game.startAt(2);
    expect(env.progress.map(({ done }) => done)).toEqual([2]);
    advance(game, 1);
    teleportCount++;
    player.position.x += 0.6;
    advance(game, 1);
    expect(game.done).toBe(2);
    for (const point of points.slice(2)) {
      player.position.fromArray(point);
      advance(game, 1);
    }
    expect(env.complete.at(-1)?.score).toBe(points.length);
    game.dispose();
    env.clean();
  });
});

describe('beacons', () => {
  const positions = [[-3, 1, 2], [4, 1, 2], [4, 1, 6], [-3, 1, 6]] as const;

  it('dims in a gust, recovers in shelter and in the open, and never extinguishes', () => {
    const rules = new BeaconRules(positions, [{ position: [0, 1, 0], radius: 1 }]);
    const step = (x: number, z: number, frames: number) => {
      for (let i = 0; i < frames; i++) rules.update(0.05, x, 1, z);
    };
    step(-3, 2, 140);
    expect(rules.warmth).toBeGreaterThan(0);
    expect(rules.ready).toBe(false);
    expect(rules.ignite(0, -3, 1, 2)).toBe(false);
    step(0, 0, 8);
    expect(rules.ready).toBe(true);
    rules.reset();
    step(-3, 2, 140);
    expect(rules.ready).toBe(false);
    step(-3, 2, 75);
    expect(rules.ignite(0, -3, 1, 2)).toBe(true);
    expect(rules.ignite(1, -3, 1, 2)).toBe(false);
  });

  it('lights four beacons in any order, rejects repeats and completes again on replay', () => {
    const env = harness();
    const player = { position: new Vector3(), heading: 0 };
    const game = createBeacons(env.context, { player, positions, shelters: [], interactions: env.interactions });
    for (const order of [[3, 0, 2, 1], [1, 2, 0, 3]]) {
      game.replay();
      const start = env.progress.length - 1;
      env.permit(false);
      player.position.fromArray(positions[order[0]]);
      env.interact(`beacons.${order[0] + 1}`);
      expect(env.progress.at(-1)?.done).toBe(0);
      env.permit(true);
      for (const index of order) {
        player.position.fromArray(positions[index]);
        env.interact(`beacons.${index + 1}`);
        env.interact(`beacons.${index + 1}`);
        expect(env.items.get(`beacons.${index + 1}`)?.enabled()).toBe(false);
      }
      expect(env.progress.slice(start).map(({ done }) => done)).toEqual([0, 1, 2, 3, 4]);
    }
    expect(env.complete).toEqual(Array.from({ length: 2 }, () => ({ activity: 'beacons', score: 4 })));
    game.dispose();
    env.clean();
  });

  it('resumes the specific lit beacons and commits the fourth through completion', () => {
    const env = harness();
    const player = { position: new Vector3(), heading: 0 };
    const checkpoints: number[] = [];
    const game = createBeacons(env.context, {
      player, positions, shelters: [], interactions: env.interactions,
      onLight: (index) => checkpoints.push(index),
    });
    game.startAt(0b1010);
    expect(env.progress.at(-1)?.done).toBe(2);
    expect(env.items.get('beacons.2')?.enabled()).toBe(false);
    expect(env.items.get('beacons.4')?.enabled()).toBe(false);
    player.position.fromArray(positions[2]);
    env.interact('beacons.3');
    expect(game.mask).toBe(0b1110);
    player.position.fromArray(positions[0]);
    env.interact('beacons.1');
    expect(checkpoints).toEqual([2]);
    expect(env.complete).toEqual([{ activity: 'beacons', score: 4 }]);
    game.dispose();
    env.clean();
  });

  it('keeps the lit bowls visible until the district fires take over', () => {
    const env = harness();
    const player = { position: new Vector3(), heading: 0 };
    let restored = 0;
    const game = createBeacons(env.context, {
      player, positions, shelters: [], interactions: env.interactions,
      carriedByPlayer: true, worldFire: () => restored,
    });
    game.startAt(0b0111);
    const root = env.scene.getObjectByName('Observatory beacons')!;
    expect(root.getObjectByName('beacon-kindling-4')?.visible).toBe(false);
    player.position.fromArray(positions[3]);
    env.interact('beacons.4');
    expect(root.getObjectByName('beacon-kindling-4')?.visible).toBe(true);
    restored = 0.4;
    game.update(0.1, 0.1);
    expect(root.visible).toBe(true);
    restored = 0.55;
    game.update(0.1, 0.2);
    expect(root.visible).toBe(false);
    game.dispose();
    env.clean();
  });
});
