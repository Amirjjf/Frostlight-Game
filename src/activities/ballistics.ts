import { Vector3, type Object3D } from 'three';

export const SNOWBALL_RADIUS = 0.095;
export const SNOWBALL_GRAVITY = 14;
const MAX_AGE = 2.8;
const MAX_STEP = 1 / 120;

/** First contact along a segment with a sphere, in segment units. */
export function segmentSphere(from: Vector3, to: Vector3, radius: number): number {
  const c = from.lengthSq() - radius * radius;
  if (c <= 0) return 0;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const a = dx * dx + dy * dy + dz * dz;
  const b = from.x * dx + from.y * dy + from.z * dz;
  const discriminant = b * b - a * c;
  if (a === 0 || b >= 0 || discriminant < 0) return 1;
  return Math.min(1, c / (-b + Math.sqrt(discriminant)));
}

export interface SnowballTarget {
  readonly id: string;
  readonly radius: number;
  readonly position: Vector3;
  /** Set if the centre moved this frame, before the thrower updates. */
  readonly previous?: Vector3;
  /** A posed surface that can carry the snow until the hit reaction shakes it off. */
  readonly anchor?: Object3D;
  active: boolean;
}

/** Distance to the first solid contact, or maxDistance for a clear sweep. Direction is unit length. */
export type SnowballCast = (from: Vector3, direction: Vector3, maxDistance: number, radius: number,
  normal?: Vector3, point?: Vector3) => number;

export interface SnowballImpact {
  target: string | null;
  position: [number, number, number];
  normal: [number, number, number];
}

export const snowballImpact = (): SnowballImpact => ({ target: null, position: [0, 0, 0], normal: [0, 0, 0] });

class Contact {
  target: SnowballTarget | null = null;
  readonly normal = new Vector3();
  readonly point = new Vector3();
  private readonly direction = new Vector3();
  private readonly relativeFrom = new Vector3();
  private readonly relativeTo = new Vector3();

  trace(from: Vector3, to: Vector3, radius: number, targets: readonly SnowballTarget[],
    cast: SnowballCast, start: number, end: number, aiming = false, details = false): number {
    this.target = null;
    this.direction.subVectors(to, from);
    const length = this.direction.length();
    this.normal.set(0, 0, 0);
    this.point.set(NaN, NaN, NaN);
    let first = length > 0 ? cast(from, this.direction.multiplyScalar(1 / length), length, radius,
      details ? this.normal : undefined, details ? this.point : undefined) / length : 1;
    for (const target of targets) {
      if (!target.active) continue;
      const previous = aiming ? target.position : target.previous ?? target.position;
      this.relativeFrom.lerpVectors(previous, target.position, start).sub(from);
      this.relativeTo.lerpVectors(previous, target.position, end).sub(to);
      const hit = segmentSphere(this.relativeFrom, this.relativeTo, radius + target.radius);
      if (hit < first) {
        first = hit;
        this.target = target;
      }
    }
    if (details && first < 1) {
      if (this.target) {
        const current = this.target.position;
        const previous = aiming ? current : this.target.previous ?? current;
        this.point.lerpVectors(from, to, first);
        this.normal.lerpVectors(previous, current, start + (end - start) * first).negate().add(this.point).normalize();
        this.point.addScaledVector(this.normal, -radius);
      }
      if (this.normal.lengthSq() < 0.5) this.normal.copy(this.direction).negate();
      if (!Number.isFinite(this.point.x)) this.point.lerpVectors(from, to, first).addScaledVector(this.normal, -radius);
    }
    return first;
  }
}

export function flightPoint(out: Vector3, origin: Vector3, velocity: Vector3, time: number): Vector3 {
  out.copy(origin).addScaledVector(velocity, time);
  out.y -= 0.5 * SNOWBALL_GRAVITY * time * time;
  return out;
}

export class SnowballFlight {
  readonly balls;
  private readonly contact = new Contact();
  private readonly next = new Vector3();
  private cursor = 0;

  constructor(
    count: number,
    private readonly targets: readonly SnowballTarget[],
    private readonly cast: SnowballCast,
    private readonly hit: (impact: SnowballImpact, point: Vector3, normal: Vector3, velocity: Vector3,
      target: SnowballTarget | null) => void,
  ) {
    this.balls = Array.from({ length: count }, () => ({
      position: new Vector3(), velocity: new Vector3(), age: MAX_AGE, active: false, impact: snowballImpact(),
    }));
  }

  launch(origin: Vector3, velocity: Vector3, impact = snowballImpact()): boolean {
    for (let i = 0; i < this.balls.length; i++) {
      const index = (this.cursor + i) % this.balls.length;
      const ball = this.balls[index];
      if (ball.active) continue;
      ball.active = true;
      ball.age = 0;
      ball.position.copy(origin);
      ball.velocity.copy(velocity);
      ball.impact = impact;
      this.cursor = (index + 1) % this.balls.length;
      return true;
    }
    return false;
  }

  /** Intersect the actual play camera's centre ray to correct third-person parallax. */
  aimPoint(out: Vector3, from: Vector3, direction: Vector3, distance: number): Vector3 {
    out.copy(from).addScaledVector(direction, distance);
    const fraction = this.contact.trace(from, out, 0, this.targets, this.cast, 1, 1, true, true);
    if (this.contact.target) return out.copy(this.contact.target.position);
    out.lerpVectors(from, out, fraction);
    if (fraction < 1) out.addScaledVector(this.contact.normal, SNOWBALL_RADIUS * 0.99);
    return out;
  }

  /** The soft arc ends where the preview first hits the world or a current target. */
  preview(out: Vector3, from: Vector3, to: Vector3): number {
    const fraction = this.contact.trace(from, to, SNOWBALL_RADIUS, this.targets, this.cast, 1, 1, true);
    out.lerpVectors(from, to, fraction);
    return fraction;
  }

  clear(): void {
    for (const ball of this.balls) ball.active = false;
  }

  update(dt: number): void {
    if (dt <= 0) return;
    const count = Math.ceil(dt / MAX_STEP);
    const step = dt / count;
    for (const ball of this.balls) {
      if (!ball.active) continue;
      for (let i = 0; i < count; i++) {
        flightPoint(this.next, ball.position, ball.velocity, step);
        const fraction = this.contact.trace(ball.position, this.next, SNOWBALL_RADIUS,
          this.targets, this.cast, i / count, (i + 1) / count, false, true);
        if (fraction < 1) {
          this.next.lerpVectors(ball.position, this.next, fraction);
          ball.active = false;
          ball.velocity.y -= SNOWBALL_GRAVITY * step * fraction;
          const { target, point, normal } = this.contact;
          const impact = ball.impact;
          impact.target = target?.id ?? null;
          this.next.toArray(impact.position);
          normal.toArray(impact.normal);
          this.hit(impact, point, normal, ball.velocity, target);
          break;
        }
        ball.position.copy(this.next);
        ball.velocity.y -= SNOWBALL_GRAVITY * step;
        ball.age += step;
        if (ball.age >= MAX_AGE) {
          ball.active = false;
          break;
        }
      }
    }
  }
}
