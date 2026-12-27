import type { Vec3 } from '../contracts';

export interface FlameShelter {
  position: Vec3;
  radius: number;
}

export const BEACON_REACH = 1.7;
const KINDLING = 0.39;
const PERIOD = 8.6;
const CALM = 5.0;

export class BeaconRules {
  readonly lit = new Uint8Array(4);
  warmth = 1;
  gust = 0;
  done = 0;
  private time = 0;

  constructor(
    readonly positions: readonly [Vec3, Vec3, Vec3, Vec3],
    readonly shelters: readonly FlameShelter[],
  ) {}

  get ready() { return this.warmth >= KINDLING; }
  get complete() { return this.done === this.lit.length; }

  get mask(): number {
    return this.lit[0] | this.lit[1] << 1 | this.lit[2] << 2 | this.lit[3] << 3;
  }

  reset(mask = 0): void {
    this.done = this.gust = this.time = 0;
    for (let i = 0; i < this.lit.length; i++) {
      this.lit[i] = (mask >> i) & 1;
      this.done += this.lit[i];
    }
    this.warmth = 1;
  }

  update(dt: number, x: number, y: number, z: number): void {
    if (dt <= 0 || this.complete) return;
    this.time += dt;
    let sheltered = false;
    for (const { position, radius } of this.shelters) {
      if (Math.abs(y - position[1]) < 2 && (x - position[0]) ** 2 + (z - position[2]) ** 2 <= radius ** 2) {
        sheltered = true;
        break;
      }
    }
    const phase = this.time % PERIOD;
    this.gust = sheltered || phase <= CALM ? 0 : Math.sin(Math.PI * (phase - CALM) / (PERIOD - CALM));
    const target = 1 - this.gust * 0.87;
    const rate = sheltered ? 4.1 : this.gust > 0 ? 2.4 : 1.35;
    this.warmth += (target - this.warmth) * (1 - Math.exp(-rate * dt));
  }

  ignite(index: number, x: number, y: number, z: number): boolean {
    const spot = this.positions[index];
    if (!spot || this.lit[index] || !this.ready) return false;
    if (Math.abs(y - spot[1]) >= 2 || (x - spot[0]) ** 2 + (z - spot[2]) ** 2 > BEACON_REACH ** 2) return false;
    this.lit[index] = 1;
    this.done++;
    return true;
  }
}
