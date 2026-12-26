import { Box3, Group, InstancedMesh, LOD, Matrix4, Quaternion, Sphere, Vector3, type Camera } from 'three';
import type { LightDirector, MaterialLibrary, Ride, Vec3 } from '../contracts';
import { buildMarket, type MarketBake } from './districts/market';
import { flameMaterial, flames, type Flame } from './interiors/light';
import { steam } from './interiors/steam';
import { MeshBuffer } from './kit/builder';
import { resolveMaterial } from './kit/instances';
import { Dice, seeded } from './kit/math';
import { raise } from './kit/scene';
import { CAROUSEL } from './marketPlan';
import { DECK, SADDLE, SEATS, type Mount } from './parts/carousel';
import { createSmoke } from './parts/smoke';

interface Helper {
  worker: Worker;
  /** Settles as soon as it can take an order, or has failed. */
  awake: Promise<boolean>;
}

/** A browser only starts a worker while the page itself is idle, and the page is not while it builds the city. So it is woken early. */
function wake(): Helper | null {
  if (typeof Worker === 'undefined') return null;
  try {
    const worker = new Worker(new URL('./market.worker.ts', import.meta.url), { type: 'module' });
    const awake = new Promise<boolean>((resolve) => {
      worker.onmessage = () => resolve(true);
      worker.onerror = (event) => { event.preventDefault(); resolve(false); };
      // On a slow connection the city does not wait for it any longer. It answers later then.
      setTimeout(() => resolve(true), 1500);
    });
    return { worker, awake };
  } catch { return null; }
}

let early = wake();

/**
 * Merry Market in the running game. Its geometry comes from a worker, so the title does not wait for it: both halves of the
 * city are built at the same time. Resolves when the worker has its order, to a function that fetches the result. Without
 * workers, as in the tests, that function builds the market right here.
 */
export async function requestMarket(detail: number): Promise<() => Promise<MarketBake>> {
  const helper = early ?? wake();
  early = null;
  if (!helper) return async () => buildMarket(detail);
  const { worker, awake } = helper;
  if (!(await awake)) {
    worker.terminate();
    console.warn('The market is built without its worker');
    return async () => buildMarket(detail);
  }
  const answer = new Promise<MarketBake | null>((resolve) => {
    // The greeting of a slow worker may still come in between.
    worker.onmessage = ({ data }: MessageEvent<MarketBake | 'awake'>) => { if (data !== 'awake') resolve(data); };
    worker.onerror = (event) => { event.preventDefault(); console.warn('The market is built without its worker', event.message); resolve(null); };
  });
  worker.postMessage(detail);
  // The order only leaves when the page takes a breath.
  await new Promise((resolve) => setTimeout(resolve, 10));
  return async () => {
    const bake = await answer;
    worker.terminate();
    return bake ?? buildMarket(detail);
  };
}

/** Radians per second: once round in about forty seconds. */
const TURN = 0.155;
/** Rises and falls per second. */
const GALLOP = 0.24;
/** Beyond this distance the animals are drawn in their light version. */
const CLOSE_UP = 13;

/** Height of an animal's feet above the ground. */
const lift = (seat: number, time: number) => DECK.floor + (SEATS[seat].travel ? 0.06 + SEATS[seat].travel * (1 + Math.sin((time * GALLOP + SEATS[seat].phase) * Math.PI * 2)) : 0);

/** Animals of all kinds, one draw call per kind. Only their heights change, in the turning space of the carousel. */
class Herd extends LOD {
  private readonly herds: { seats: number[]; near: InstancedMesh; far: InstancedMesh }[] = [];
  private readonly eye = new Vector3();

  constructor(materials: MaterialLibrary, mounts: MarketBake['mounts']) {
    super();
    this.name = 'carousel-animals';
    const matrix = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0), at = new Vector3(), size = new Vector3();
    for (const kind of Object.keys(mounts) as Mount[]) {
      const seats = SEATS.flatMap((seat, i) => (seat.kind === kind ? [i] : []));
      const [near, far] = (['near', 'far'] as const).map((level) => {
        const buffer = MeshBuffer.revive(mounts[kind][level].buffers.get('paint')!);
        const mesh = new InstancedMesh(buffer.toGeometry(true), resolveMaterial(materials, 'paint', 'market'), seats.length);
        mesh.name = `carousel-${kind}-${level}`;
        mesh.receiveShadow = true;
        seats.forEach((seat, i) => {
          const { angle, radius, scale } = SEATS[seat];
          mesh.setMatrixAt(i, matrix.compose(at.set(Math.sin(angle) * radius, lift(seat, 0), Math.cos(angle) * radius), turn.setFromAxisAngle(up, angle + Math.PI / 2), size.setScalar(scale)));
        });
        mesh.computeBoundingSphere();
        this.add(mesh);
        return mesh;
      });
      this.herds.push({ seats, near, far });
    }
  }

  override update(camera: Camera): void {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    const close = Math.hypot(this.eye.x - CAROUSEL.x, this.eye.z - CAROUSEL.z) < CLOSE_UP;
    for (let i = 0; i < this.herds.length; i++) {
      this.herds[i].near.visible = close;
      this.herds[i].far.visible = !close;
    }
  }

  gallop(time: number): void {
    for (let k = 0; k < this.herds.length; k++) {
      const { seats, near, far } = this.herds[k];
      for (let i = 0; i < seats.length; i++) near.instanceMatrix.array[i * 16 + 13] = far.instanceMatrix.array[i * 16 + 13] = lift(seats[i], time);
      near.instanceMatrix.needsUpdate = far.instanceMatrix.needsUpdate = true;
    }
  }
}

export interface Market {
  root: Group;
  rides: ReadonlyMap<string, Ride>;
  update(time: number): void;
}

export function raiseMarket(bake: MarketBake, { materials, lights }: { materials: MaterialLibrary; lights: Pick<LightDirector, 'getRestoration'> }): Market {
  const root = raise(materials, bake.town);
  root.name = 'market';
  const centre = new Vector3(CAROUSEL.x, 0, CAROUSEL.z);
  const carousel = raise(materials, bake.body, centre), herd = new Herd(materials, bake.mounts);
  carousel.name = 'carousel';
  carousel.position.copy(centre);
  carousel.add(herd);

  const clock = { time: { value: 0 } };
  const air = steam(clock, bake.vents, new Dice(seeded(780).next));
  // Its vents lie together, so it can be left out like everything else that is not in view.
  const puffs = new Box3().setFromPoints(bake.vents.map(({ position }) => new Vector3(...position))).expandByScalar(2.5);
  air.geometry.boundingBox = puffs;
  air.geometry.boundingSphere = puffs.getBoundingSphere(new Sphere());
  air.frustumCulled = true;
  const smoke = createSmoke(bake.smoke, seeded(781).next, lights);
  const tongues = bake.fires.flatMap(([x, y, z]): Flame[] => [
    ...[0, 1, 2, 3, 4].map((i): Flame => ({ position: [x + Math.sin(i * 1.26) * 0.12, y - 0.04, z + Math.cos(i * 1.26) * 0.12], height: 0.62 + (i % 3) * 0.13, radius: 0.13, heat: 0.35, sway: 0.75 })),
    { position: [x, y - 0.02, z], height: 0.7, radius: 0.12, heat: 1, sway: 0.5 },
  ]);
  const fire = flames(flameMaterial(clock), tongues, 'market-fire');
  root.add(carousel, air, smoke.mesh, fire);
  for (const mesh of [air, smoke.mesh, fire]) {
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
  }

  const pip = SEATS[0], up = new Vector3(0, 1, 0);
  let now = 0, turned = 0;
  const update = (time: number) => {
    now = time;
    clock.time.value = time;
    smoke.update(time);
    turned = (time * TURN) % (Math.PI * 2);
    carousel.rotation.y = turned;
    carousel.updateMatrix();
    herd.gallop(time);
  };
  update(0);
  const entry = bake.spots.find(({ id }) => id === 'market-carousel-entry')!.position as Vec3;
  return {
    root, update,
    rides: new Map([['market-carousel', {
      entry,
      seat(position, rotation) {
        const angle = pip.angle + turned, x = Math.sin(angle) * pip.radius, z = Math.cos(angle) * pip.radius;
        position.set(CAROUSEL.x + x, lift(0, now) + SADDLE[pip.kind] * pip.scale, CAROUSEL.z + z);
        rotation.setFromAxisAngle(up, angle + Math.PI / 2);
      },
    } satisfies Ride]]),
  };
}
