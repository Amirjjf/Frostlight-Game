import { DataTexture, LinearFilter, RedFormat, Uniform, Vector3 } from 'three';
import type { Player, WorldBuild } from '../contracts';

const size = 256, density = 16, stride = 0.34, lifetime = 14;

// A single 64 KiB height field sampled by the snow itself. Rebuild only on
// a step or a fade tick. The origin snaps to texels so old prints stay put.
export class SnowTrail {
  private readonly field = new Uint8Array(size * size);
  readonly texture = new DataTexture(this.field, size, size, RedFormat);
  readonly centre = new Vector3();
  readonly visible = new Uniform(false);
  private readonly steps = Array.from({ length: 96 }, () => ({
    x: 0, z: 0, dx: 0, dz: 0, life: 0,
  }));
  private next = 0;
  private x = 0;
  private z = 0;
  private walking = false;
  private elapsed = 0;
  private enabled = true;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = LinearFilter;
    this.field.fill(128);
    this.texture.needsUpdate = true;
  }

  setEnabled(enabled: boolean) {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    this.walking = this.visible.value = false;
    this.elapsed = 0;
    for (const step of this.steps) step.life = 0;
    this.field.fill(128);
    this.texture.needsUpdate = true;
  }

  update(dt: number, player: Pick<Player, 'position' | 'motion'>, world: Pick<WorldBuild, 'groundKind'>) {
    if (!this.enabled) return;
    const { x, y, z } = player.position;
    const distance = Math.hypot(x - this.x, z - this.z);
    let dirty = false;
    if (!this.walking || distance > 1 || !player.motion.grounded || player.motion.skating) {
      this.x = x;
      this.z = z;
      this.walking = player.motion.grounded && !player.motion.skating;
    } else if (distance >= stride) {
      const dx = (x - this.x) / distance, dz = (z - this.z) / distance;
      for (let remaining = distance; remaining >= stride; remaining -= stride) {
        this.x += dx * stride;
        this.z += dz * stride;
        if (world.groundKind(this.x, this.z) !== 'snow') continue;
        const step = this.steps[this.next];
        step.x = this.x;
        step.z = this.z;
        step.dx = dx;
        step.dz = dz;
        step.life = lifetime;
        this.next = (this.next + 1) % this.steps.length;
        dirty = true;
      }
    }
    this.elapsed += dt;
    if (!dirty && (!this.visible.value || this.elapsed < 0.2)) return;
    this.centre.set(Math.round(x * density) / density, dirty ? y : this.centre.y, Math.round(z * density) / density);
    this.field.fill(128);
    this.visible.value = false;
    for (let i = 0; i < this.steps.length; i++) {
      const step = this.steps[i];
      if (step.life <= 0) continue;
      step.life -= Math.min(this.elapsed, 0.2);
      if (step.life <= 0) continue;
      this.visible.value = true;
      const cx = (step.x - this.centre.x) * density + size / 2 - 0.5;
      const cz = (step.z - this.centre.z) * density + size / 2 - 0.5;
      const side = i % 2 ? 1.55 : -1.55;
      for (let j = Math.max(0, Math.ceil(cz - 6)); j <= Math.min(size - 1, cz + 6); j++) {
        for (let k = Math.max(0, Math.ceil(cx - 6)); k <= Math.min(size - 1, cx + 6); k++) {
          const u = (k - cx) * step.dz - (j - cz) * step.dx;
          const v = (k - cx) * step.dx + (j - cz) * step.dz;
          const radius = (u - side) ** 2 * 0.43 + v * v * 0.21;
          const print = Math.max(0, 1 - radius) - 0.38 * Math.max(0, 1 - Math.abs(radius - 1.55));
          const groove = Math.max(0, 1 - u * u / 15) * Math.max(0, 1 - v * v / 27);
          const depth = (print * 90 + groove * 34) * step.life / lifetime;
          const index = j * size + k;
          if (Math.abs(depth) > Math.abs(this.field[index] - 128)) this.field[index] = Math.round(128 - depth);
        }
      }
    }
    this.texture.needsUpdate = true;
    this.elapsed = 0;
  }
}
