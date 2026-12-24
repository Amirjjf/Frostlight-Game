export function angleDifference(target: number, current: number): number {
  const delta = target - current;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

/** Analytic critically damped spring with damping frequency in inverse seconds. */
export class Spring {
  velocity = 0;

  constructor(public value: number) {}

  snap(value: number): void {
    this.value = value;
    this.velocity = 0;
  }

  update(target: number, frequency: number, dt: number): number {
    const offset = this.value - target;
    const impulse = this.velocity + frequency * offset;
    const decay = Math.exp(-frequency * dt);
    this.value = target + (offset + impulse * dt) * decay;
    this.velocity = (this.velocity - frequency * impulse * dt) * decay;
    return this.value;
  }
}
