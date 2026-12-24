import { Uniform, Vector3 } from 'three';
import type { DistrictId, Vec3 } from '../contracts';

export const districts: readonly DistrictId[] = ['square', 'row', 'market', 'lane', 'lake', 'hill'];

export function smooth(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

// One GLSL struct per district. At the end even the furthest lights reach the target.
export class Restoration {
  from = 0;
  to = 0;
  progress = 1;
  duration = 0;
  origin = new Vector3();
  spread = 0;

  set(value: number, seconds: number, origin?: Vec3) {
    this.from = this.value();
    this.to = Math.max(0, Math.min(1, value));
    this.duration = Math.max(0, seconds);
    this.progress = this.duration > 0 ? 0 : 1;
    this.spread = origin ? 0.72 : 0;
    if (origin) this.origin.set(...origin);
  }

  advance(dt: number) {
    if (this.progress < 1) this.progress = Math.min(1, this.progress + dt / this.duration);
  }

  value() {
    return this.from + (this.to - this.from) * smooth(this.progress);
  }

  at(point: Vec3) {
    if (this.progress === 1) return this.to;
    const o = this.origin;
    const distance = this.spread ? Math.hypot(point[0] - o.x, point[1] - o.y, point[2] - o.z) : 0;
    const delay = Math.min(1, distance / 90) * this.spread;
    return this.from + (this.to - this.from) * smooth((this.progress - delay) / (1 - this.spread));
  }
}

export function createDistricts() {
  const values = {} as Record<DistrictId, Uniform<Restoration>>;
  for (const id of districts) values[id] = new Uniform(new Restoration());
  return values;
}

// Match the emitter shader's small integer hash exactly, even on negative city blocks.
export function lampSeed([x, , z]: Vec3) {
  const key = Math.floor(x + 0.5) * 73 + Math.floor(z + 0.5) * 151 + 47;
  const n = key - 251 * Math.floor(key / 251);
  return ((n * (n + 59) + 17) % 251) / 251;
}

export function lampPower(seed: number, value: number, alwaysOn = false) {
  return alwaysOn || seed < 0.35 ? 1 : smooth((value - (seed - 0.35)) / 0.35);
}
