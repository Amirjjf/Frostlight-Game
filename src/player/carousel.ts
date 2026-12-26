import { Quaternion, Vector3 } from 'three';
import type { Ride } from '../contracts';
import { CAROUSEL } from '../world/marketPlan';

const HOP_SECONDS = 0.32;
const FORWARD = new Vector3(0, 0, 1);
const LATERAL = [0, -0.65, 0.65, -1.3, 1.3] as const;

/** Presentation follows the turning seat. The walking capsule stays at the boarding area. */
export class CarouselPassenger {
  readonly position = new Vector3();
  readonly saddle = new Vector3();
  readonly rotation = new Quaternion();
  readonly outward = new Vector3();
  readonly landing: [number, number, number] = [0, 0, 0];
  private readonly ahead = new Vector3();
  heading = 0;
  private hop = 0;

  constructor(private readonly ride: Ride) {}

  findLanding(clear: (x: number, y: number, z: number) => boolean, height: (x: number, z: number) => number) {
    const [x, , z] = this.ride.entry;
    for (const back of [0, 0.65, 1.3]) {
      for (const side of LATERAL) {
        const px = x - back, pz = z + side, y = height(px, pz);
        if (!clear(px, y, pz)) continue;
        this.landing[0] = px;
        this.landing[1] = y;
        this.landing[2] = pz;
        return true;
      }
    }
    return false;
  }

  begin(reducedMotion: boolean): void {
    this.hop = reducedMotion ? 0 : HOP_SECONDS;
    this.update(0);
  }

  update(dt: number): void {
    this.ride.seat(this.saddle, this.rotation);
    this.outward.set(this.saddle.x - CAROUSEL.x, 0, this.saddle.z - CAROUSEL.z).normalize();
    this.ahead.copy(FORWARD).applyQuaternion(this.rotation);
    this.heading = Math.atan2(this.ahead.x, this.ahead.z);
    this.hop = Math.max(0, this.hop - dt);
    const remaining = this.hop / HOP_SECONDS;
    // The saddle marker shares the pole's axis. Sit on the back of the pad with the pole within reach.
    this.position.copy(this.saddle).addScaledVector(this.ahead, -0.30)
      .addScaledVector(this.outward, 0.65 * remaining * remaining);
    this.position.y += 0.32 * Math.sin(Math.PI * remaining) - 0.12 * remaining - 0.06;
  }
}
