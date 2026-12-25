import { smoothstep } from './kit/math';

/**
 * What people and sleds have pressed into the snow. Traces are part of the height of the ground, not something
 * laid on top of it, so they have no rims of their own and catch the light like every other hollow.
 */

export type Line = readonly (readonly [number, number])[];

interface Segment {
  x: number;
  z: number;
  dx: number;
  dz: number;
  length: number;
  /** Way from the start of the trace, so that steps go on across corners. */
  start: number;
  total: number;
  sled: boolean;
}

/** Reach of the widest trace beside its line. */
const REACH = 0.52;
const STEP = 0.37;
const GAUGE = 0.27;

export class Traces {
  private readonly cells = new Map<number, Segment[]>();

  private static key(x: number, z: number): number {
    return (Math.floor(x) + 512) * 1024 + Math.floor(z) + 512;
  }

  /** Snowfolk have no feet: they waddle, and leave a shallow groove that swings from side to side. */
  waddle(points: Line): void {
    this.add(points, false);
  }

  /** A pair of runners. */
  sled(points: Line): void {
    this.add(points, true);
  }

  private add(points: Line, sled: boolean): void {
    let total = 0;
    for (let i = 1; i < points.length; i++) total += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
    let start = 0;
    for (let i = 1; i < points.length; i++) {
      const [p, q] = [points[i - 1], points[i]];
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (length < 1e-4) continue;
      const segment: Segment = { x: p[0], z: p[1], dx: (q[0] - p[0]) / length, dz: (q[1] - p[1]) / length, length, start, total, sled };
      for (let x = Math.floor(Math.min(p[0], q[0]) - REACH); x <= Math.max(p[0], q[0]) + REACH; x++) {
        for (let z = Math.floor(Math.min(p[1], q[1]) - REACH); z <= Math.max(p[1], q[1]) + REACH; z++) {
          const key = Traces.key(x, z), cell = this.cells.get(key);
          if (cell) cell.push(segment);
          else this.cells.set(key, [segment]);
        }
      }
      start += length;
    }
  }

  /** Depth at a point: 1 is the bottom of a fresh trace, slightly below 0 is snow pushed aside by it. */
  at(x: number, z: number): number {
    const cell = this.cells.get(Traces.key(x, z));
    if (!cell) return 0;
    let depth = 0, pushed = 0;
    for (let i = 0; i < cell.length; i++) {
      const s = cell[i];
      const px = x - s.x, pz = z - s.z;
      const t = Math.max(0, Math.min(s.length, px * s.dx + pz * s.dz));
      const ox = px - s.dx * t, oz = pz - s.dz * t;
      const gap = Math.hypot(ox, oz);
      if (gap > REACH) continue;
      const side = px * s.dz - pz * s.dx > 0 ? gap : -gap;
      const way = s.start + t;
      const fresh = smoothstep(0, 0.5, way) * smoothstep(0, 0.5, s.total - way);
      if (s.sled) {
        const off = Math.abs(Math.abs(side) - GAUGE);
        depth = Math.max(depth, 0.62 * smoothstep(0.125, 0.02, off) * fresh);
        continue;
      }
      // Every step presses one side of the groove deeper and shoves a little snow ahead of it.
      const phase = way / STEP, step = Math.round(phase), along = (phase - step) * STEP;
      const foot = side - (step % 2 ? 0.085 : -0.085);
      const r = (foot * foot) / 0.021 + (along * along) / 0.032;
      const groove = Math.max(0, 1 - (side * side) / 0.055);
      depth = Math.max(depth, Math.max(1 - r, 0.62 * groove * groove) * fresh);
      if (r > 1 && along > 0) pushed = Math.max(pushed, 0.24 * Math.max(0, 1 - Math.abs(r - 1.7) / 0.7) * fresh);
    }
    return depth > 0.04 ? depth : -pushed;
  }
}
