import { Color, DataTexture, PerspectiveCamera, PointLight, RedFormat, Scene, Vector3 } from 'three';
import type { DistrictId, LampDesc, LightDirector, Vec3 } from '../contracts';
import { createDistricts, districts, lampPower, lampSeed, smooth } from './restoration';

export const limit = 8;

export class Lamp {
  readonly seed: number;
  readonly colour: Color;
  power = 0;
  real = 0;
  score = 0;
  assigned = false;

  constructor(readonly desc: LampDesc) {
    this.seed = lampSeed(desc.position);
    this.colour = new Color(desc.color);
  }
}

// Fixed-size insertion list. Prefer incumbents near a tie so the pool doesn't
// continuously trade two lights as the camera sways between them.
export function selectLamps(lamps: readonly Lamp[], eye: Vector3, best: Lamp[]) {
  best.length = 0;
  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i];
    const d = lamp.desc;
    if (lamp.power <= 0) continue;
    const dx = eye.x - d.position[0], dy = eye.y - d.position[1], dz = eye.z - d.position[2];
    const distanceSq = dx * dx + dy * dy + dz * dz;
    const reach = d.range + 22;
    if (distanceSq >= reach * reach) continue;
    lamp.score = d.intensity * lamp.power * (lamp.assigned ? 1.22 : 1)
      * (1 - distanceSq / (reach * reach)) / (4 + distanceSq);
    let at = best.length;
    while (at > 0 && best[at - 1].score < lamp.score) at--;
    if (at >= limit) continue;
    for (let j = Math.min(best.length, limit - 1); j > at; j--) best[j] = best[j - 1];
    best[at] = lamp;
  }
}

class Slot {
  readonly light = new PointLight(0xffffff, 0, 1, 2);
  lamp: Lamp | null = null;
  fade = 0;

  release(step: number) {
    if (!this.lamp) return;
    this.fade = Math.max(0, this.fade - step);
    this.lamp.real = smooth(this.fade);
    this.light.intensity = this.lamp.desc.intensity * this.lamp.power * this.lamp.real;
    if (!this.fade) {
      this.lamp.assigned = false;
      this.lamp = null;
    }
  }

  illuminate(lamp: Lamp, step: number) {
    if (this.lamp !== lamp) {
      this.lamp = lamp;
      lamp.assigned = true;
      this.light.position.fromArray(lamp.desc.position);
      this.light.color.copy(lamp.colour);
      this.light.distance = lamp.desc.range;
    }
    this.fade = Math.min(1, this.fade + step);
    lamp.real = smooth(this.fade);
    this.light.intensity = lamp.desc.intensity * lamp.power * lamp.real;
  }
}

export class CityLights implements LightDirector {
  readonly waves = createDistricts();
  // The city fits in a 256 m square. Share always-on addresses with the
  // emissive shader, including lamps outside the eight-light pool.
  private readonly addresses = new Uint8Array(256 * 256);
  readonly permanent = new DataTexture(this.addresses, 256, 256, RedFormat);
  private readonly lamps: Lamp[] = [];
  get sources(): readonly Lamp[] { return this.lamps; }
  private readonly best: Lamp[] = [];
  private readonly slots = Array.from({ length: limit }, () => new Slot());
  key: Lamp | null = null;
  // Core aims named cameras after system updates. The view requests the final
  // selection just before drawing, while standalone directors update directly.
  deferred = false;

  constructor(private readonly scene: Scene, private readonly camera: PerspectiveCamera) {
    this.permanent.needsUpdate = true;
  }

  addLamp(desc: LampDesc) {
    if (this.lamps.length < limit) this.scene.add(this.slots[this.lamps.length].light);
    this.lamps.push(new Lamp(desc));
    if (desc.alwaysOn) {
      const x = Math.round(desc.position[0]) + 128, z = Math.round(desc.position[2]) + 128;
      if (x >= 0 && x < 256 && z >= 0 && z < 256) {
        this.addresses[z * 256 + x] = 255;
        this.permanent.needsUpdate = true;
      }
    }
  }

  setRestoration(id: DistrictId, value: number, seconds: number, origin?: Vec3) {
    this.waves[id].value.set(value, seconds, origin);
  }

  getRestoration(id: DistrictId) {
    return this.waves[id].value.value();
  }

  update(dt: number) {
    for (let i = 0; i < districts.length; i++) this.waves[districts[i]].value.advance(dt);
    if (!this.deferred) this.place(dt);
  }

  place(dt: number) {
    for (let i = 0; i < this.lamps.length; i++) {
      const lamp = this.lamps[i];
      const desc = lamp.desc;
      lamp.power = lampPower(lamp.seed, this.waves[desc.district].value.at(desc.position), desc.alwaysOn);
    }
    selectLamps(this.lamps, this.camera.position, this.best);
    // Frozen debug views must converge without advancing the simulation.
    const step = dt === 0 ? 1 : dt / 0.32;
    for (let i = 0; i < limit; i++) {
      const slot = this.slots[i];
      if (slot.lamp && this.best.includes(slot.lamp)) slot.illuminate(slot.lamp, step);
      else slot.release(step);
    }
    for (let i = 0; i < this.best.length; i++) {
      const lamp = this.best[i];
      if (lamp.assigned) continue;
      for (let j = 0; j < limit; j++) {
        if (!this.slots[j].lamp) {
          this.slots[j].illuminate(lamp, step);
          break;
        }
      }
    }
    // Hold near ties to keep the cached ground projection stable.
    const first = this.best[0];
    if (!first || !this.key || !this.best.includes(this.key) || first.score > this.key.score * 1.32)
      this.key = first ?? null;
  }

  dispose() {
    for (const slot of this.slots) {
      slot.release(1);
      slot.light.removeFromParent();
      slot.light.dispose();
    }
    this.lamps.length = this.best.length = 0;
    this.key = null;
    this.permanent.dispose();
  }
}
