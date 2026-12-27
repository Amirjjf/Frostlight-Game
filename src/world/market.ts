import { Box3, Group, InstancedMesh, LOD, Matrix4, Quaternion, Sphere, Vector3, type Camera } from 'three';
import type { LightDirector, MaterialLibrary, Ride, WorldBuild } from '../contracts';
import { buildMarket, type MarketBake } from './districts/market';
import { flameMaterial, flames, type Flame } from './interiors/light';
import { steam } from './interiors/steam';
import { MeshBuffer } from './kit/builder';
import { BLEND, levelMaterial } from './kit/fade';
import { resolveMaterial } from './kit/instances';
import { Dice, seeded } from './kit/math';
import { raising } from './kit/scene';
import { CAROUSEL } from './marketPlan';
import { DECK, SADDLE, SEATS, type Mount } from './parts/carousel';
import { createSmoke } from './parts/smoke';
import { workshop } from './workshop';

/** Merry Market in the running game. */
export const requestMarket = workshop('market', () => new Worker(new URL('./market.worker.ts', import.meta.url), { type: 'module' }), buildMarket);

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
        const mesh = new InstancedMesh(buffer.toGeometry(true), levelMaterial(resolveMaterial(materials, 'paint', 'market'), {
          from: level === 'far' ? CLOSE_UP : 0, until: level === 'near' ? CLOSE_UP : Infinity, relative: false, pivot: CAROUSEL,
        }, false), seats.length);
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
    const d = Math.hypot(this.eye.x - CAROUSEL.x, this.eye.z - CAROUSEL.z);
    for (let i = 0; i < this.herds.length; i++) {
      this.herds[i].near.visible = d <= CLOSE_UP;
      this.herds[i].far.visible = d >= CLOSE_UP * (1 - BLEND);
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

const turned = (time: number) => (time * TURN) % (Math.PI * 2);

/** The seat follows from the time alone, so the ride is known before the carousel stands. */
export function marketRides(spots: WorldBuild['spots'], clock: { readonly time: number }): ReadonlyMap<string, Ride> {
  const pip = SEATS[0], up = new Vector3(0, 1, 0);
  return new Map([['market-carousel', {
    entry: spots.get('market-carousel-entry')!.position,
    seat(position, rotation) {
      const angle = pip.angle + turned(clock.time), x = Math.sin(angle) * pip.radius, z = Math.cos(angle) * pip.radius;
      position.set(CAROUSEL.x + x, lift(0, clock.time) + SADDLE[pip.kind] * pip.scale, CAROUSEL.z + z);
      rotation.setFromAxisAngle(up, angle + Math.PI / 2);
    },
  } satisfies Ride]]);
}

export interface Market {
  root: Group;
  update(time: number): void;
}

export function* raiseMarket(bake: MarketBake, { materials, lights }: { materials: MaterialLibrary; lights: Pick<LightDirector, 'getRestoration'> }): Generator<void, Market> {
  const root = yield* raising(materials, bake.town);
  root.name = 'market';
  const centre = new Vector3(CAROUSEL.x, 0, CAROUSEL.z);
  const carousel = yield* raising(materials, bake.body, centre), herd = new Herd(materials, bake.mounts);
  yield;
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

  const update = (time: number) => {
    clock.time.value = time;
    smoke.update(time);
    carousel.rotation.y = turned(time);
    carousel.updateMatrix();
    herd.gallop(time);
  };
  update(0);
  return { root, update };
}
