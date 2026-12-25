import { Vector3, type PerspectiveCamera } from 'three';
import type { DistrictId, LampDesc, Motion, Vec3, WorldBuild } from '../contracts';
import type { Whereabouts } from '../npc/roster';
import { districts, lampPower, lampSeed, smooth as waveEase } from '../render/restoration';
import { LOTS, streetX } from '../world/layout';
import type { Play, Point } from './cues';
import { clamp, smooth } from './dsp';
import type { Mixer } from './mixer';
import type { SoundId } from './sounds';

const STREET_LOOPS = ['wind', 'hush', 'lampHum', 'windowHum', 'steam'] as const;

export const point = ([x, y, z]: Vec3): Point => ({ x, y, z });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const falloff = (metres: number, reach: number) => 1 - smooth((metres - 1) / Math.max(1, reach - 1));

export class ListenerSpace {
  private readonly right = new Vector3();
  gain = 1;
  pan = 0;

  constructor(private readonly camera: PerspectiveCamera) {}

  locate(at: Point, reach: number) {
    const eye = this.camera.position;
    const dx = at.x - eye.x;
    const dy = at.y - eye.y;
    const dz = at.z - eye.z;
    const length = Math.hypot(dx, dy, dz);
    this.right.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    this.pan = clamp((dx * this.right.x + dy * this.right.y + dz * this.right.z) / Math.max(2, length) * 0.84, -1, 1);
    this.gain = falloff(length, reach);
  }
}

interface LampSource {
  lamp: LampDesc;
  at: Point;
  seed: number;
}

interface Wave {
  elapsed: number;
  duration: number;
  starts: number;
  spread: number;
  lamps: { source: LampSource; delay: number; sounded: boolean }[];
}

interface Ringer {
  at: Point;
  cue: 'door' | 'sled';
  near: boolean;
}

class Walker {
  readonly feet: Point = { x: 0, y: 0, z: 0 };
  private x: number;
  private z: number;
  private stride = 0;
  private sweep = 0;

  constructor(private readonly id: string, private readonly person: Whereabouts) {
    this.x = person.x;
    this.z = person.z;
  }

  update(dt: number, world: WorldBuild, play: Play, eye: Point) {
    const { x, z, activity } = this.person;
    const travelled = Math.hypot(x - this.x, z - this.z);
    this.x = x;
    this.z = z;
    const near = (x - eye.x) ** 2 + (z - eye.z) ** 2 < 19 ** 2;
    if (activity === 'walk' && travelled < 1 && near) {
      this.stride += travelled;
      if (this.stride >= 0.49) {
        this.stride %= 0.49;
        this.feet.x = x;
        this.feet.y = world.groundHeight(x, z);
        this.feet.z = z;
        play(world.groundKind(x, z), 0.31, this.feet, 15, 0.93);
      }
    } else {
      this.stride = 0;
    }

    if (this.id !== 'baker' || activity !== 'work' || !near) {
      this.sweep = 0;
      return;
    }
    this.sweep -= dt;
    if (this.sweep > 0) return;
    this.sweep = 1.36; // Half of the baker's 2.3 rad/s sweep oscillator.
    this.feet.x = x;
    this.feet.y = world.groundHeight(x, z);
    this.feet.z = z;
    play('broom', 0.61, this.feet, 13);
  }
}

export class CityCues {
  private readonly lamps: LampSource[];
  private readonly windows: { at: Point; district: DistrictId }[] = [];
  private readonly ringers: Ringer[] = [];
  private readonly fires: Point[] = [];
  private readonly waves: Partial<Record<DistrictId, Wave>> = {};
  private readonly clock: Point | undefined;
  private readonly cocoa: Point | undefined;
  private readonly walkers: Walker[];
  private nextBell: number;
  private nextRing = 0;
  private nextFire = 0;
  private scan = 0;

  constructor(
    private readonly world: WorldBuild,
    lamps: readonly LampDesc[],
    folk: ReadonlyMap<string, Whereabouts>,
    private readonly camera: PerspectiveCamera,
    private readonly listener: ListenerSpace,
    private readonly restoration: (district: DistrictId) => number,
    private readonly play: Play,
    private readonly random: () => number,
  ) {
    this.lamps = lamps.map((lamp) => ({ lamp, at: point(lamp.position), seed: lampSeed(lamp.position) }));
    this.walkers = Array.from(folk, ([id, person]) => new Walker(id, person));
    const hall = LOTS.find((lot) => lot.spec.id === 'town-hall');
    const clockSpot = world.spots.get('audio.clock');
    if (clockSpot) this.clock = point(clockSpot.position);
    else if (hall && world.spots.has('square-door-town-hall')) this.clock = { x: hall.x, y: 19, z: hall.z - 1.35 };
    const cocoa = world.spots.get('audio.steam') ?? world.spots.get('row-shop-cocoa');
    if (cocoa) this.cocoa = { ...point(cocoa.position), y: cocoa.position[1] + 1 };
    for (const [id, spot] of world.spots) {
      if (id.startsWith('row-shop-')) {
        this.windows.push({ at: { ...point(spot.position), y: spot.position[1] + 1.3 }, district: spot.district });
        const door = world.spots.get(id.replace('row-shop-', 'row-door-'));
        if (door) this.ringers.push({ at: point(door.position), cue: 'door', near: false });
      } else if (id.startsWith('audio.sled.')) {
        this.ringers.push({ at: point(spot.position), cue: 'sled', near: false });
      } else if (id === 'flame.lantern' || id.startsWith('audio.fire.')) {
        this.fires.push(point(spot.position));
      }
    }
    if (world.spots.has('row-shop-bakery') && !this.ringers.some(({ cue }) => cue === 'sled')) {
      // The Row's decorative sledges do not yet have named anchors.
      for (const [z, offset] of [[77.4, 3.7], [75.8, -3.9], [45.2, 4.1]] as const) {
        const x = streetX(z) + offset;
        this.ringers.push({ at: { x, z, y: world.groundHeight(x, z) + 0.55 }, cue: 'sled', near: false });
      }
    }
    this.nextBell = 18 + random() * 18;
  }

  restore(district: DistrictId, seconds: number, origin?: Point) {
    if (seconds <= 0) {
      this.waves[district] = undefined;
      return;
    }
    const starts = this.restoration(district);
    const lamps: Wave['lamps'] = [];
    for (const source of this.lamps) {
      if (source.lamp.district !== district || lampPower(source.seed, starts, source.lamp.alwaysOn) > 0.72) continue;
      const delay = origin ? Math.min(1, distance(origin, source.at) / 90) * 0.72 : 0;
      lamps.push({ source, delay, sounded: false });
    }
    this.waves[district] = { elapsed: 0, duration: seconds, starts, spread: origin ? 0.28 : 1, lamps };
    this.play('restoration', 0.87, undefined, undefined, clamp(3.62 / seconds, 0.60, 1.15));
  }

  reset() {
    for (const district of districts) this.waves[district] = undefined;
    this.nextRing = 0;
    for (const bell of this.ringers) bell.near = false;
  }

  /** Behind a closed door there is no wind, hum, bell or footstep from the street. */
  private hush(mixer: Mixer) {
    for (const id of STREET_LOOPS) mixer.loop(id, 0);
    this.scan = 0;
  }

  update(dt: number, mixer: Mixer | null, feet: Point, motion: Motion, playing: boolean, indoors = false) {
    if (dt <= 0) return;
    const eye = this.camera.position;
    // The street is out of earshot of a room, so its walkers and lamps stay silent there of their own accord.
    for (const walker of this.walkers) walker.update(dt, this.world, this.play, eye);
    for (const district of districts) {
      const wave = this.waves[district];
      if (!wave) continue;
      wave.elapsed += dt;
      const progress = wave.elapsed / wave.duration;
      for (const entry of wave.lamps) {
        if (entry.sounded || progress < entry.delay) continue;
        // The visual wave reaches this lamp when the local restoration drives it halfway on.
        const { source } = entry;
        const start = wave.starts;
        const level = start + (1 - start) * waveEase((progress - entry.delay) / wave.spread);
        if (progress >= 1 || lampPower(source.seed, level) >= 0.55) {
          entry.sounded = true;
          this.play('lamp', 0.7, source.at, 17);
        }
      }
      if (progress >= 1) this.waves[district] = undefined;
    }
    if (!mixer) return;
    if (indoors) return this.hush(mixer);

    this.nextBell -= dt;
    if (this.clock && this.nextBell <= 0) {
      this.nextBell = 39 + this.random() * 32;
      this.play('clock', 0.66, this.clock, 150);
    }

    // Proximity and smooth gain ramps keep changes to the ambience off the frame hot path.
    this.scan -= dt;
    if (this.scan > 0) return;
    this.scan = 0.08;
    const wind = this.world.districtAt(eye.x, eye.z);
    mixer.loop('wind', wind === 'lake' || wind === 'hill' ? 0.98 : wind === 'square' ? 0.78 : 0.61, -0.17);
    mixer.loop('hush', 0.76, 0.21);
    this.hum(mixer);
    if (this.cocoa) this.localLoop(mixer, 'steam', this.cocoa, 7, 0.8);
    this.nearby(eye, feet, motion, playing);
  }

  private localLoop(mixer: Mixer, id: SoundId, at: Point, reach: number, gain: number) {
    this.listener.locate(at, reach);
    mixer.loop(id, gain * this.listener.gain, this.listener.pan);
  }

  private hum(mixer: Mixer) {
    let gain = 0;
    let pan = 0;
    for (const source of this.lamps) {
      const { lamp } = source;
      this.listener.locate(source.at, Math.min(13, lamp.range * 1.25));
      if (this.listener.gain <= gain) continue;
      const power = lampPower(source.seed, this.restoration(lamp.district), lamp.alwaysOn);
      const score = this.listener.gain * power;
      if (score <= gain) continue;
      gain = score;
      pan = this.listener.pan;
    }
    mixer.loop('lampHum', 0.73 * gain, pan);
    gain = 0;
    pan = 0;
    for (const window of this.windows) {
      this.listener.locate(window.at, 8.5);
      const score = this.listener.gain * (0.25 + 0.75 * this.restoration(window.district));
      if (score <= gain) continue;
      gain = score;
      pan = this.listener.pan;
    }
    mixer.loop('windowHum', 0.66 * gain, pan);
  }

  private nearby(eye: Point, feet: Point, motion: Motion, playing: boolean) {
    this.nextRing -= 0.08;
    if (playing) {
      for (const ringer of this.ringers) {
        const gap = Math.hypot(feet.x - ringer.at.x, feet.z - ringer.at.z);
        if (ringer.near && gap > 2.95) ringer.near = false;
        if (ringer.near || gap >= 1.36 || Math.abs(feet.y - ringer.at.y) > 1.6 || motion.speed < 0.4) continue;
        ringer.near = true;
        if (this.nextRing > 0) continue;
        this.nextRing = 2.2;
        this.play(ringer.cue, 0.68, ringer.at, 13);
      }
    }
    this.nextFire -= 0.08;
    if (this.nextFire > 0) return;
    for (const fire of this.fires) {
      if (distance(fire, eye) > 8) continue;
      this.nextFire = 0.72 + this.random() * 1.4;
      this.play('fire', 0.69, fire, 9);
      break;
    }
  }
}
