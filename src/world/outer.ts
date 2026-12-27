import { Group, type Object3D } from 'three';
import type { ColliderDesc, DistrictId, LightDirector, MaterialLibrary, Ride, Spot, Vec3, WorldBuild } from '../contracts';
import { betweenFrames, inSlices } from '../interiors/loading';
import laneFacts from './facts/lane.json';
import lakeFacts from './facts/lake.json';
import hillFacts from './facts/hill.json';
import marketFacts from './facts/market.json';
import { raiseHill, requestHill } from './hill';
import { raiseLake, requestLake } from './lake';
import { raiseLane, requestLane } from './lane';
import { districtAt } from './layout';
import { marketRides, raiseMarket, requestMarket } from './market';
import { bulbPlaces, surfacesOf, type DistrictBake, type Facts } from './outerFacts';
import { AfterSight, EAST_ARCH, Sight, WEST_ARCH, type Passage } from './sight';

/**
 * The districts around the city. The title does not wait for them: their facts are known from the start, and each is built in
 * a worker and joins in small steps behind the title. One entry in `OUTER` adds a district, see docs/ARCHITECTURE.md.
 */
export interface OuterDistrict<Bake extends DistrictBake = DistrictBake> {
  id: DistrictId;
  /** Written by `npx vitest run src/world/outer.test.ts -u`. */
  facts: unknown;
  /** Where Pip comes in. A game that starts near it or inside waits for the district. */
  entrance: readonly [x: number, z: number];
  /** The arch through which it and the square see each other. Without one it is always drawn. */
  passage?: Passage | 'lake-path' | 'hill-ways';
  /** Where else Pip can come in. */
  back?: readonly [x: number, z: number];
  /** From `workshop`: orders the bake and resolves to what fetches it. */
  request(detail: number): Promise<() => Promise<Bake>>;
  raise(bake: Bake, tools: Tools): Generator<void, Raised>;
  /** Rides are there from the start, so a seat may only depend on the clock. */
  rides?(spots: WorldBuild['spots'], clock: { readonly time: number }): ReadonlyMap<string, Ride>;
}

interface Tools {
  materials: MaterialLibrary;
  lights: Pick<LightDirector, 'addLamp' | 'getRestoration'>;
}

interface Raised {
  root: Group;
  update(time: number): void;
}

export const OUTER: readonly OuterDistrict[] = [
  { id: 'market', facts: marketFacts, entrance: [EAST_ARCH.city, 0], passage: EAST_ARCH, request: requestMarket, raise: raiseMarket, rides: marketRides },
  { id: 'lane', facts: laneFacts, entrance: [WEST_ARCH.city, 0], passage: WEST_ARCH, request: requestLane, raise: raiseLane },
  { id: 'lake', facts: lakeFacts, entrance: [85, -21], passage: 'lake-path', request: requestLake, raise: raiseLake },
  { id: 'hill', facts: hillFacts, entrance: [-76, -32], back: [-31.5, -97], passage: 'hill-ways', request: requestHill, raise: raiseHill },
];

/** From farther away Pip needs more than ten seconds to the entrance. */
const NEAR = 60;
/** Workers at the same time. More of them would take the running game its processor time. */
const WORKERS = 2;

/** The hill has two ways in, and a district only one gate, so this is a surface: a wall across each of them, seen from both sides. */
function hillGates(): ColliderDesc {
  const walls = [[-78.6, -32.6, -73.2, -31.4], [-31.4, -99.8, -31.6, -94]] as const, vertices: number[] = [], indices: number[] = [];
  for (const [ax, az, bx, bz] of walls) {
    const n = vertices.length / 3;
    vertices.push(ax, -1, az, bx, -1, bz, bx, 8, bz, ax, 8, az);
    indices.push(n, n + 1, n + 2, n, n + 2, n + 3, n, n + 2, n + 1, n, n + 3, n + 2);
  }
  return { shape: 'mesh', vertices: new Float32Array(vertices), indices: new Uint32Array(indices) };
}

interface Job {
  district: OuterDistrict;
  /** In the city from the start, and empty until the district joins. */
  root: Group;
  stands: boolean;
  joined: Promise<void>;
  settle: { resolve(): void; reject(error: unknown): void };
}

type Orders = ReadonlyMap<DistrictId, () => Promise<DistrictBake>>;

/** For whoever wants to see everything at once: the workers build beside the city. */
export async function orderAll(detail: number, districts = OUTER): Promise<Orders> {
  return new Map(await Promise.all(districts.map(async ({ id, request }) => [id, await request(detail)] as const)));
}

/** The game that the districts join. */
export interface Host {
  /** Takes the solid things that were too long for the facts. */
  solid(surfaces: readonly ColliderDesc[]): void;
  /** For a game that is already running: the rest is only for it, and the work goes in small steps between its frames. */
  running?: {
    /** The workers begin at once. What the running game has to do itself waits for this, unless somebody needs a district. */
    free: Promise<unknown>;
    /** Whatever has to be ready before a district is drawn. */
    prepare(root: Object3D): Promise<void>;
    joined(id: DistrictId): void;
  };
}

export class OuterDistricts {
  readonly rides: ReadonlyMap<string, Ride>;
  /** Boxes that fill the passages, so that nobody walks into a district that does not stand yet, however slow the computer is. */
  readonly gates: ReadonlyMap<DistrictId, ColliderDesc>;
  private readonly clock = { time: 0 };
  private readonly standing: Raised[] = [];
  private readonly sight: Sight;
  private readonly jobs: readonly Job[];
  private readonly waiting: Job[];
  /** Somebody already waits for a district, behind the loading screen. */
  private readonly hurry: Promise<void>;
  private hurried!: () => void;

  constructor(city: Group, private readonly tools: Tools, private readonly detail: number,
    data: { spots: Map<string, Spot>; paths: Map<string, readonly Vec3[]>; colliders: ColliderDesc[] }, districts = OUTER) {
    this.sight = new Sight(city);
    this.hurry = new Promise((resolve) => { this.hurried = resolve; });
    const rides = new Map<string, Ride>(), gates = new Map<DistrictId, ColliderDesc>();
    this.jobs = districts.map((district) => {
      const { id, passage } = district, facts = district.facts as Facts, root = new Group();
      for (const spot of facts.spots) data.spots.set(spot.id, spot);
      for (const [name, points] of facts.paths) data.paths.set(name, points);
      data.colliders.push(...facts.colliders);
      for (const lamp of facts.lamps) tools.lights.addLamp(lamp);
      for (const [name, ride] of district.rides?.(data.spots, this.clock) ?? []) rides.set(name, ride);
      if (passage === 'lake-path') {
        gates.set(id, { shape: 'box', position: [85, 2, -21], halfSize: [4, 2, 0.6] });
      } else if (passage === 'hill-ways') {
        gates.set(id, hillGates());
      } else if (passage) {
        const { city: near, far, z0, z1, crown } = passage;
        gates.set(id, { shape: 'box', position: [(near + far) / 2, crown / 2, (z0 + z1) / 2], halfSize: [Math.abs(far - near) / 2, crown / 2, (z1 - z0) / 2] });
      }
      root.name = id;
      root.visible = false;
      root.matrixAutoUpdate = false;
      for (const bulbs of bulbPlaces(tools.materials, id, facts)) root.add(bulbs);
      let settle!: Job['settle'];
      const joined = new Promise<void>((resolve, reject) => { settle = { resolve, reject }; });
      void joined.catch(() => {});
      return { district, root, stands: false, joined, settle };
    });
    this.rides = rides;
    this.gates = gates;
    this.waiting = [...this.jobs];
    // First in line, because it decides about the others.
    city.children.unshift(this.sight);
    this.sight.parent = city;
    city.add(...this.jobs.map(({ root }) => root), new AfterSight(this.sight));
  }

  /** What has to stand before a game can start here, or undefined if all of it does or is far away. Moves it to the front. */
  needed(x: number, z: number): Promise<unknown> | undefined {
    const near = this.jobs.filter(({ stands, district: { id, entrance, back } }) => !stands && (districtAt(x, z) === id || Math.hypot(x - entrance[0], z - entrance[1]) < NEAR
      || (!!back && Math.hypot(x - back[0], z - back[1]) < NEAR)));
    if (!near.length) return undefined;
    this.hurried();
    this.waiting.sort((a, b) => Number(near.includes(b)) - Number(near.includes(a)));
    return Promise.all(near.map(({ joined }) => joined));
  }

  /** Builds all of them. */
  async run(host: Host, orders?: Orders): Promise<void> {
    const work = async () => {
      for (let job = this.waiting.shift(); job; job = this.waiting.shift()) {
        try {
          await this.build(job, host, orders?.get(job.district.id));
          job.stands = true;
          job.settle.resolve();
        } catch (error) { job.settle.reject(error); }
      }
    };
    await Promise.all(Array.from({ length: host.running ? WORKERS : 1 }, work));
    await Promise.all(this.jobs.map(({ joined }) => joined));
  }

  private async build({ district, root }: Job, { solid, running }: Host, order?: () => Promise<DistrictBake>): Promise<void> {
    const { id, passage } = district, staged = !!running, bake = await (order ?? await district.request(this.detail))();
    if (running) await Promise.race([running.free, this.hurry]);
    const raised = await inSlices(district.raise(bake, this.tools), staged);
    await running?.prepare(raised.root);
    if (staged) await betweenFrames();
    solid(surfacesOf(bake));
    const pieces = [...raised.root.children], open = passage && await inSlices(this.sight.open(passage, root, pieces), staged);
    if (staged) await betweenFrames();
    // From here on all in one go, so that no picture shows half of it.
    const start = performance.now();
    root.remove(...root.children.filter(({ name }) => name.startsWith('bulb-')));
    root.add(...pieces);
    open?.();
    root.visible = true;
    raised.update(this.clock.time);
    this.standing.push(raised);
    running?.joined(id);
    if (staged) performance.measure(`frost:district-publish:${id}`, { start, end: performance.now() });
  }

  update(time: number): void {
    this.clock.time = time;
    for (let i = 0; i < this.standing.length; i++) this.standing[i].update(time);
  }
}
