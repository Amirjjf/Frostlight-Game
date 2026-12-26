// Run with Node from the project root on each revision and compare the JSON.
import { createHash } from 'node:crypto';
import { createServer } from 'vite';

const server = await createServer({ logLevel: 'error', server: { middlewareMode: true, ws: false } });
try {
  const { buildWorld } = await server.ssrLoadModule('/src/world/index.ts');
  const { createRandom } = await server.ssrLoadModule('/src/core/random.ts');
  const { DetailBake } = await server.ssrLoadModule('/src/world/kit/detailBake.ts');
  const { MeshBasicMaterial } = await server.ssrLoadModule('three');
  const material = new MeshBasicMaterial();
  const lamps = [];
  const quality = process.argv[2] ?? 'high';
  const seed = Number(process.argv[3] ?? 1224);
  const detail = process.argv.includes('--staged') ? new DetailBake() : undefined;
  const world = await buildWorld({
    quality,
    random: createRandom(seed),
    materials: { surface: () => material, glow: () => material, window: () => material, sparks: () => material },
    lights: { addLamp: (lamp) => lamps.push(lamp), setRestoration() {}, getRestoration: () => 0, update() {}, dispose() {} },
  }, detail);
  detail?.finish();

  const positions = createHash('sha256');
  const appearance = createHash('sha256');
  let vertices = 0, instances = 0, geometries = 0;
  const seen = new Set();
  const bytes = (array) => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
  const rounded = (array) => bytes(Int32Array.from(array, (x) => Math.round(x * 100_000)));
  const visit = (object) => {
    positions.update(object.name).update(rounded(object.matrix.elements));
    if (object.isInstancedMesh) {
      instances += object.count;
      positions.update(rounded(object.instanceMatrix.array));
      if (object.instanceColor) appearance.update(bytes(object.instanceColor.array));
    }
    const geometry = object.geometry;
    if (!geometry?.attributes.position || seen.has(geometry)) return;
    seen.add(geometry);
    geometries++;
    vertices += geometry.attributes.position.count;
    positions.update(rounded(geometry.attributes.position.array));
    // Include indices, colour, UVs and normals so matching positions alone cannot hide a change.
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (name !== 'position') appearance.update(name).update(bytes(attribute.array));
    }
    if (geometry.index) appearance.update(bytes(geometry.index.array));
    appearance.update(JSON.stringify(geometry.drawRange));
  };
  for (const root of [world.root, ...Array.from(world.interiors.values(), (room) => room.root)]) {
    root.updateMatrixWorld(true);
    root.traverse(visit);
  }
  const layout = createHash('sha256');
  for (const data of [world.colliders, [...world.spots], [...world.paths], [...world.views], lamps]) {
    layout.update(JSON.stringify(data));
  }
  console.log(JSON.stringify({
    seed, quality, geometries, vertices, instances, colliders: world.colliders.length,
    roundedPositions: positions.digest('hex'), appearance: appearance.digest('hex'), layout: layout.digest('hex'),
  }));
} finally {
  await server.close();
}
