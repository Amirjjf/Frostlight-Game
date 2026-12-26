import { Group } from 'three';
import type { InteriorBuild, InteriorId, Vec3, WorldInput } from '../contracts';

/** A factory that yields can split construction into small steps. A plain factory runs in one call. */
type RoomBuild = InteriorBuild | Generator<void, InteriorBuild>;
type Builder = (input: WorldInput) => RoomBuild;
const BUILD_BUDGET_MS = 8;

/** What the city knows about a room before it is built. */
export interface RoomEntrance {
  id: InteriorId;
  doorSpot: string;
  prompt: string;
  host: string;
  load(): Promise<Builder>;
}

const entrances: readonly RoomEntrance[] = [
  { id: 'bakery', doorSpot: 'row-door-bakery', prompt: 'Go into the bakery', host: 'baker',
    load: () => import('../world/interiors/bakery').then(({ bakeryRoom }) => bakeryRoom) },
  { id: 'christmas', doorSpot: 'row-door-toymaker', prompt: 'Go into the Christmas shop', host: 'noelle',
    load: () => import('../world/interiors/christmas').then(({ christmasRoom }) => christmasRoom) },
  { id: 'cocoa', doorSpot: 'row-door-cocoa', prompt: 'Go into the cocoa house', host: 'maple',
    load: () => import('../world/interiors/cocoa').then(({ cocoaRoom }) => cocoaRoom) },
];

export function entrancePrompt(id: InteriorId): string {
  return entrances.find((entrance) => entrance.id === id)?.prompt ?? 'Go inside';
}

export function roomAt(rooms: ReadonlyMap<InteriorId, InteriorBuild>, x: number, z: number, margin = 0): InteriorBuild | null {
  if (x < 300) return null;
  for (const room of rooms.values()) {
    const { min, max } = room.bounds;
    if (x >= min[0] - margin && x <= max[0] + margin && z >= min[1] - margin && z <= max[1] + margin) return room;
  }
  return null;
}

const empty: Vec3 = [0, 0, 0];

/** Holds the street door and host identity until the room data can be published in place. */
function waiting(entrance: RoomEntrance): InteriorBuild {
  const root = new Group();
  root.visible = false;
  return {
    id: entrance.id, doorSpot: entrance.doorSpot, root,
    host: { npc: entrance.host, position: empty, facing: 0 },
    entry: empty, entryFacing: 0, exit: empty, fire: empty, height: 0,
    bounds: { min: [Infinity, Infinity], max: [-Infinity, -Infinity] },
    colliders: [], lamps: [], views: new Map(), update() {},
  };
}

let lastTurn: Promise<void> = Promise.resolve();

/** The time after the next picture. Everybody who loads in the background gets a frame alone, so that their work never adds up. */
export function betweenFrames(): Promise<void> {
  return lastTurn = lastTurn.then(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
}

/** Does something long in small pieces between the frames, or, if not `staged`, all of it now. */
export async function inSlices<T>(steps: Generator<void, T>, staged: boolean): Promise<T> {
  for (;;) {
    if (staged) await betweenFrames();
    const start = performance.now();
    let step;
    do step = steps.next(); while (!step.done && (!staged || performance.now() - start < BUILD_BUDGET_MS));
    const duration = performance.now() - start;
    if (staged && duration > 2 * BUILD_BUDGET_MS) performance.measure('frost:slice-overrun', { start, duration });
    if (step.done) return step.value;
  }
}

interface RoomJob {
  entrance: RoomEntrance;
  ready: Promise<void>;
  resolve(): void;
  reject(error: unknown): void;
  load?: Promise<Builder>;
  steps?: Generator<void, InteriorBuild>;
  result?: InteriorBuild;
  preparation?: Promise<void>;
}

function job(entrance: RoomEntrance): RoomJob {
  let resolve!: () => void;
  let reject!: (error: unknown) => void;
  const ready = new Promise<void>((success, failure) => { resolve = success; reject = failure; });
  void ready.catch(() => {});
  return { entrance, ready, resolve, reject };
}

/** Runs a single room at a time. A door request takes precedence at the next yield. */
export class RoomQueue {
  readonly rooms: ReadonlyMap<InteriorId, InteriorBuild>;
  private readonly jobs: ReadonlyMap<InteriorId, RoomJob>;
  private readonly pending: Set<InteriorId>;
  private priority?: { id: InteriorId; curtain?: Promise<void> };
  private wake?: () => void;
  private task: Promise<void> | undefined;

  constructor(private readonly input: WorldInput, catalogue = entrances) {
    this.rooms = new Map(catalogue.map((entrance) => [entrance.id, waiting(entrance)]));
    this.jobs = new Map(catalogue.map((entrance) => [entrance.id, job(entrance)]));
    this.pending = new Set(this.jobs.keys());
  }

  request(id: InteriorId, curtain?: Promise<void>): Promise<void> {
    if (this.pending.has(id)) {
      this.priority = { id, curtain };
      this.wake?.();
    }
    return this.jobs.get(id)?.ready ?? Promise.reject(new Error(`Unknown room ${id}`));
  }

  run(publish: (room: InteriorBuild) => void, staged: boolean, prepare?: (room: InteriorBuild) => Promise<void>): Promise<void> {
    return this.task ??= this.build(publish, staged, prepare);
  }

  /** While I/O or the driver runs, a door request can switch which job we wait for. */
  private async wait<T>(operation: Promise<T>): Promise<boolean> {
    const priorityChanged = new Promise<false>((resolve) => { this.wake = () => resolve(false); });
    try {
      return await Promise.race([operation.then(() => true), priorityChanged]);
    } finally {
      this.wake = undefined;
    }
  }

  private async build(publish: (room: InteriorBuild) => void, staged: boolean, prepare?: (room: InteriorBuild) => Promise<void>): Promise<void> {
    while (this.pending.size) {
      if (staged) await betweenFrames();
      const id = this.priority?.id ?? this.pending.values().next().value!;
      const work = this.jobs.get(id)!;
      const { entrance } = work;
      try {
        if (!work.result) {
          let build: Builder | undefined;
          if (!work.steps) {
            work.load ??= entrance.load();
            if (staged) {
              if (!await this.wait(work.load)) continue;
              await betweenFrames();
              if (this.priority && this.priority.id !== id) continue;
            }
            build = await work.load;
          }
          const priority = this.priority;
          if (priority && priority.id !== id) continue;
          if (priority?.curtain) {
            if (!await this.wait(priority.curtain)) continue;
            if (staged) await betweenFrames();
            if (this.priority !== priority) continue;
            priority.curtain = undefined;
          }
          this.slice(work, build, staged);
          if (!work.result || staged) continue;
        }
        const room = work.result;
        if (room.id !== id || room.doorSpot !== entrance.doorSpot || room.host.npc !== entrance.host) {
          throw new Error(`Room ${id} does not match its entrance`);
        }
        if (prepare) {
          if (!work.preparation) {
            const start = performance.now();
            work.preparation = prepare(room);
            performance.measure(`frost:room-prepare:${id}`, { start, end: performance.now() });
          }
          if (!await this.wait(work.preparation)) continue;
          if (staged) await betweenFrames();
          if (this.priority && this.priority.id !== id) continue;
        }
        const start = performance.now();
        room.root.visible = false;
        const slot = Object.assign(this.rooms.get(id)!, room);
        publish(slot);
        if (staged) performance.measure(`frost:room-publish:${id}`, { start, end: performance.now() });
        work.resolve();
      } catch (cause) {
        Object.assign(this.rooms.get(id)!, waiting(entrance));
        work.reject(cause);
      }
      this.pending.delete(id);
      work.load = work.result = work.steps = work.preparation = undefined;
      if (this.priority?.id === id) this.priority = undefined;
    }
    await Promise.all([...this.jobs.values()].map(({ ready }) => ready));
  }

  private slice(work: RoomJob, build: Builder | undefined, staged: boolean): void {
    const start = performance.now();
    if (build) {
      const result = build(this.input);
      if ('next' in result) work.steps = result;
      else work.result = result;
    }
    while (work.steps && (!staged || performance.now() - start < BUILD_BUDGET_MS)) {
      const step = work.steps.next();
      if (step.done) {
        work.steps = undefined;
        work.result = step.value;
      }
    }
    if (staged) performance.measure(`frost:room-slice:${work.entrance.id}`, { start, end: performance.now() });
  }
}
