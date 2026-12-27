import { Group, InstancedMesh, LOD, MeshBasicMaterial, PerspectiveCamera } from 'three';
import { afterEach, expect, test, vi } from 'vitest';
import type { ColliderDesc, Spot, Vec3 } from '../contracts';
import { raise } from './kit/scene';
import { OUTER, OuterDistricts, type Host, type OuterDistrict } from './outer';
import { bulbPlaces, factsOf, type DistrictBake, type Facts } from './outerFacts';
import { EAST_ARCH } from './sight';

afterEach(() => vi.unstubAllGlobals());

const material = new MeshBasicMaterial();
const materials = { surface: () => material, glow: () => material, window: () => material, sparks: () => material };
const lights = { addLamp() {}, getRestoration: () => 0 };

/** One entry per line, so that a change can be read. */
const written = (facts: Facts) => `{\n${Object.entries(facts).map(([key, list]) => `${JSON.stringify(key)}: [\n${(list as unknown[]).map((entry) => JSON.stringify(entry)).join(',\n')}\n]`).join(',\n')}\n}\n`;

/** Every bulb of a district as the mirror image of the paving finds it: place, size and colour. */
function mirrored(root: Group): { names: string[]; numbers: number[] } {
  const names: string[] = [], numbers: number[] = [];
  root.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !/^bulb-.*:glow\//.test(o.name) || names.includes(o.name)) return;
    names.push(o.name);
    for (let i = 0; i < o.count; i++) {
      const at = o.instanceMatrix.array.slice(i * 16, i * 16 + 16);
      if (at[13] <= 9) numbers.push(at[12], at[13], at[14], at[5], ...(o.instanceColor?.array.slice(i * 3, i * 3 + 3) ?? []));
    }
  });
  return { names, numbers };
}

// If one of these fails after a change to a district: npx vitest run src/world/outer.test.ts -u
test.each(OUTER.map((district) => [district.id, district] as const))('the facts of %s are those of the district', async (id, { request }) => {
  const bake = await (await request(1))();
  await expect(written(factsOf(bake))).toMatchFileSnapshot(`facts/${id}.json`);
  const places = new Group();
  places.add(...bulbPlaces(materials, id, factsOf(bake)));
  const real = mirrored(raise(materials, bake.town)), known = mirrored(places);
  expect(known.names).toEqual(real.names);
  expect(known.numbers.length).toBe(real.numbers.length);
  expect(Math.max(...known.numbers.map((value, i) => Math.abs(value - real.numbers[i])))).toBeLessThan(0.001);
  // The game relies on the same places at every quality. Only the bulbs hang a little closer together at the higher ones.
  const plain = written({ ...factsOf(await (await request(0.4))()), bulbs: [] });
  expect(plain === written({ ...factsOf(bake), bulbs: [] })).toBe(true);
}, 60_000);

const host: Host = { solid() {}, running: { free: Promise.resolve(), async prepare() {}, joined() {} } };
const spot = (id: string): Spot => ({ id, position: [70, 0, 0], facing: 0, district: 'market' });
const surface: ColliderDesc = { shape: 'mesh', vertices: new Float32Array(9), indices: new Uint32Array(3) };

function small(id: 'market' | 'lane', log: string[], fail = false): OuterDistrict {
  const bake: DistrictBake = { town: { chunks: [], sets: [], sparks: [] }, colliders: [surface], spots: [], paths: [], lamps: [] };
  return {
    id, entrance: [id === 'market' ? 34 : -34, 0], passage: id === 'market' ? EAST_ARCH : undefined,
    facts: { spots: [spot(`${id}-spot`)], paths: [], colliders: [], lamps: [], bulbs: [] } satisfies Facts,
    async request() {
      log.push(`order ${id}`);
      if (fail) throw new Error('no worker');
      return async () => bake;
    },
    *raise() {
      const root = new Group();
      for (let i = 0; i < 3; i++) { root.add(new Group()); yield; }
      return { root, update: (time) => void log.push(`update ${id} ${time}`) };
    },
  };
}

function city(districts: readonly OuterDistrict[]) {
  vi.stubGlobal('requestAnimationFrame', (call: FrameRequestCallback) => setTimeout(() => call(performance.now()), 0));
  const root = new Group(), spots = new Map<string, Spot>(), data = { spots, paths: new Map<string, readonly Vec3[]>(), colliders: [] as ColliderDesc[] };
  return { root, spots, outer: new OuterDistricts(root, { materials, lights }, 1, data, districts) };
}

test('a district is known from the start and appears in one go, prepared', async () => {
  const log: string[] = [], { root, spots, outer } = city([small('market', log)]), market = root.getObjectByName('market')!;
  expect(spots.has('market-spot')).toBe(true);
  expect(outer.gates.get('market')).toMatchObject({ shape: 'box' });
  outer.update(4);
  const note = (what: string) => log.push(`${what} ${market.visible} ${market.children.length}`);
  let release!: () => void;
  const done = outer.run({
    solid: (surfaces) => note(`solid ${surfaces.length}`),
    running: { free: new Promise<void>((resolve) => { release = resolve; }), prepare: async (raised) => void note(`prepare ${raised.children.length}`), joined: (id) => note(`joined ${id}`) },
  });
  await new Promise((resolve) => setTimeout(resolve, 50));
  // The worker has its order, and the game its peace.
  expect(log).toEqual(['order market']);
  release();
  await done;
  expect(log).toEqual(['order market', 'prepare 3 false 0', 'solid 1 false 0', 'update market 4', 'joined market true 3']);
  (root.getObjectByName('sight') as LOD).update(new PerspectiveCamera());
});

test('a game waits only for what is near, and that comes first', async () => {
  const log: string[] = [], { outer } = city([small('market', log), small('lane', log)]);
  expect(outer.needed(0, 88)).toBeUndefined();
  const lane = outer.needed(-80, 10);
  expect(lane).toBeInstanceOf(Promise);
  // It does not even wait until the running game has time.
  const all = outer.run({ ...host, running: { ...host.running!, free: new Promise(() => {}) } });
  await lane;
  expect(log[0]).toBe('order lane');
  await all;
  expect(outer.needed(-80, 10)).toBeUndefined();
});

test('a district that fails does not keep the others away', async () => {
  const log: string[] = [], { root, outer } = city([small('market', log, true), small('lane', log)]);
  await expect(outer.run(host)).rejects.toThrow('no worker');
  expect(root.getObjectByName('lane')!.visible).toBe(true);
  expect(root.getObjectByName('market')!.visible).toBe(false);
});
