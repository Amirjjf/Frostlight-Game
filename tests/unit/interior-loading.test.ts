import { Group, MeshBasicMaterial } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import type { InteriorBuild } from '../../src/contracts';
import { RoomQueue, type RoomEntrance } from '../../src/interiors/loading';

afterEach(() => vi.unstubAllGlobals());

test('a requested door takes priority over a room whose module is still loading', async () => {
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => setTimeout(() => callback(performance.now()), 0));
  const material = new MeshBasicMaterial();
  const built: string[] = [];
  function* build(entrance: RoomEntrance): Generator<void, InteriorBuild> {
    built.push(entrance.id);
    yield;
    return {
      id: entrance.id, doorSpot: entrance.doorSpot, root: new Group(),
      host: { npc: entrance.host, position: [400, 0, 0], facing: 0 },
      entry: [400, 0, 1], entryFacing: 0, exit: [400, 0, 2], fire: [400, 0, 0], height: 3,
      bounds: { min: [398, -2], max: [402, 2] }, colliders: [], lamps: [], views: new Map(), update() {},
    };
  }
  let releaseBakery!: () => void;
  const bakeryDownload = new Promise<void>((resolve) => { releaseBakery = resolve; });
  let bakeryStarted!: () => void;
  const bakeryRequested = new Promise<void>((resolve) => { bakeryStarted = resolve; });
  let releaseCover!: () => void;
  const cover = new Promise<void>((resolve) => { releaseCover = resolve; });
  let shopStarted!: () => void;
  const shopRequested = new Promise<void>((resolve) => { shopStarted = resolve; });
  const bakery: RoomEntrance = {
    id: 'bakery', doorSpot: 'row-door-bakery', host: 'baker', prompt: 'Go into the bakery',
    async load() {
      bakeryStarted();
      await bakeryDownload;
      return () => build(bakery);
    },
  };
  const shop: RoomEntrance = {
    id: 'christmas', doorSpot: 'row-door-toymaker', host: 'noelle', prompt: 'Go into the Christmas shop',
    async load() {
      shopStarted();
      return () => build(shop);
    },
  };
  const queue = new RoomQueue({
    quality: 'high', random: () => () => 0,
    materials: { surface: () => material, window: () => material, glow: () => material, sparks: () => material },
    lights: { addLamp() {}, setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  }, [bakery, shop]);
  const slot = queue.rooms.get('christmas')!;
  expect(slot.doorSpot).toBe(shop.doorSpot);
  expect(built).toEqual([]);
  const published: InteriorBuild[] = [];
  const ready = queue.run((room) => { published.push(room); }, true);
  try {
    await bakeryRequested;
    const shopReady = queue.request('christmas', cover);
    await shopRequested;
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    expect(built).toEqual([]);
    releaseCover();
    await shopReady;
    expect(built).toEqual(['christmas']);
    expect(published).toEqual([slot]);
    expect(slot.entry).toEqual([400, 0, 1]);
  } finally {
    releaseCover();
    releaseBakery();
    await ready;
    material.dispose();
  }
  expect(built).toEqual(['christmas', 'bakery']);
});
