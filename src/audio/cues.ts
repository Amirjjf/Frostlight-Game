import type { DistrictId, EventBus, Gesture, Motion, WorldBuild } from '../contracts';
import type { TalkState } from '../npc/dialogue';
import { CHARS_PER_SECOND } from '../npc/dialogue';
import { clamp } from './dsp';
import type { SoundId } from './sounds';

export interface Point {
  x: number;
  y: number;
  z: number;
}

export type Play = (id: SoundId, gain?: number, point?: Point, reach?: number, pitch?: number) => void;
type Ground = WorldBuild['groundKind'];

const REPLIES: Readonly<Partial<Record<Gesture, number>>> = {
  wave: 1.03, nod: 0.82, cheer: 1.13, think: 0.76, point: 0.9,
};

/** Match the base bob in character/movement: each half-cycle returns it to the snow. */
export class PipCues {
  private phase = 0;
  private speed = 0;
  private skate = 0;
  private airborne = false;
  private vertical = 0;
  private lastTeleport = -1;
  private clothWait = 0;
  private gestureWait = 0;

  constructor(private readonly play: Play, private readonly feet: Point, private readonly ground: Ground) {}

  update(dt: number, motion: Motion, height: number, scarf: boolean, teleport: number, playing: boolean) {
    if (dt <= 0) return;
    const blend = 1 - Math.exp(-10 * dt);
    this.speed += (clamp(motion.speed, 0, 6) - this.speed) * blend;
    this.skate += (Number(motion.skating) - this.skate) * blend;
    const previousStep = Math.floor(this.phase / Math.PI);
    this.phase += dt * (3.85 + this.speed * 1.82) * (1 - 0.732 * this.skate) * (1.35 / height) ** 0.35;
    const footfall = Math.floor(this.phase / Math.PI) !== previousStep;
    this.phase %= Math.PI;
    this.clothWait = Math.max(0, this.clothWait - dt);
    this.gestureWait = Math.max(0, this.gestureWait - dt);
    if (teleport !== this.lastTeleport || !playing) {
      this.lastTeleport = teleport;
      this.airborne = false;
      this.vertical = 0;
      return;
    }

    const wasAirborne = this.airborne;
    this.airborne = !motion.grounded && (Math.abs(motion.verticalSpeed) > 0.12 || wasAirborne);
    if (this.airborne && !wasAirborne && motion.verticalSpeed > 1) this.play('jump', 0.88, this.feet, 15);
    const landed = wasAirborne && motion.grounded && this.vertical < -0.75;
    if (landed) this.play('land', clamp(-this.vertical / 5.7, 0.32, 1), this.feet, 16);
    this.vertical = motion.verticalSpeed;
    if (!landed && motion.grounded && motion.speed > 0.45 && footfall) {
      const speed = clamp(motion.speed / 5.4);
      this.play(this.ground(this.feet.x, this.feet.z), 0.54 + 0.46 * speed, this.feet, 15, 0.94 + speed * 0.12);
    }

    const turning = clamp(Math.abs(motion.turn) / 5) * clamp(motion.speed / 2.2);
    if (scarf && this.clothWait === 0 && (turning > 0.43 || landed)) {
      this.clothWait = 0.64;
      this.play('scarf', 0.56 + 0.34 * turning, this.feet, 13);
    }
  }

  gesture(gesture: Gesture, scarf: boolean) {
    // Every throw is heard, however fast one follows another.
    if (gesture === 'throw') this.play('throw', 0.9, this.feet, 15);
    if (this.gestureWait > 0) return;
    const pitch = REPLIES[gesture];
    if (!pitch && !scarf) return;
    if (pitch) this.play('pip', 0.66, this.feet, 16, pitch);
    if (scarf && this.clothWait <= 0 && (gesture === 'wave' || gesture === 'cheer' || gesture === 'throw' || gesture === 'pickup')) {
      this.clothWait = 0.64;
      this.play('scarf', 0.58, this.feet, 13);
    }
    this.gestureWait = 0.38;
  }
}

const CAST_PITCH: Readonly<Record<string, number>> = {
  baker: 0.81, lamplighter: 0.88, mayor: 0.73, pim: 1.34, dot: 1.47, cocoa: 1.11,
  stroller: 0.96, clove: 1.06, bram: 0.77, juniper: 1.23, nettle: 0.84,
};

export function voicePitch(npc: string) {
  const known = CAST_PITCH[npc];
  if (typeof known === 'number') return known;
  let hash = 0;
  for (let i = 0; i < npc.length; i++) hash = (Math.imul(hash, 31) + npc.charCodeAt(i)) >>> 0;
  return 0.76 + (hash % 71) / 100;
}

export class DialogueCues {
  private npc = '';
  private line = -1;
  private shown = 0;
  private next = 0;

  constructor(private readonly play: Play, private readonly random: () => number) {}

  update(dt: number, talk: TalkState | null, at: Point) {
    if (!talk) {
      this.line = -1;
      return;
    }
    const newLine = talk.npc !== this.npc || talk.line !== this.line || talk.shown < this.shown;
    if (newLine) {
      this.npc = talk.npc;
      this.line = talk.line;
      this.shown = 0;
      this.next = 0;
    } else {
      this.next -= dt;
    }
    const delta = talk.shown - this.shown;
    const char = talk.text.charCodeAt(talk.shown - 1);
    this.shown = talk.shown;
    // A skip or reduced-motion line arrives fully shown. Speak only incremental glyphs.
    if (delta <= 0 || delta > Math.ceil(dt * CHARS_PER_SECOND) + 1 || talk.shown >= talk.text.length || this.next > 0) return;
    if (char === 32 || char === 44 || char === 46 || char === 63 || char === 33 || char === 8230) return;
    this.next = 0.14 + this.random() * 0.095;
    this.play('mumble', 0.69, at, 13, voicePitch(talk.npc));
  }
}

/** A ball whose centre stops this close to the ground has burst in the snow. */
const ON_THE_GROUND = 0.16;
/** Snowballs fly a long way, so their landing carries further than a footstep. */
const SPLAT_REACH = 30;

/**
 * The burst where a snowball lands. The hit only says who was struck and where, so anything off the ground
 * that is nobody counts as a wall.
 */
export function bindSnowballCues(events: EventBus, play: Play, active: () => boolean, groundHeight: WorldBuild['groundHeight']) {
  const at: Point = { x: 0, y: 0, z: 0 };
  return events.on('snowball:hit', ({ target, position: [x, y, z] }) => {
    if (!active()) return;
    at.x = x;
    at.y = y;
    at.z = z;
    if (target !== null) play('splatFolk', 0.95, at, SPLAT_REACH);
    else play(y - groundHeight(x, z) <= ON_THE_GROUND ? 'splatSnow' : 'splatWall', 0.85, at, SPLAT_REACH);
  });
}

export function bindStoryCues(
  events: EventBus,
  play: Play,
  active: () => boolean,
  find: (id: string) => Point | undefined,
  wave: (district: DistrictId, seconds: number, origin?: Point) => void,
  pause: (paused: boolean) => void,
  feet: Point,
) {
  const origin: Point = { x: 0, y: 0, z: 0 };
  const offs = [
    events.on('fragment:collected', () => { if (active()) play('fragment'); }),
    events.on('item:collected', ({ kind, id }) => { if (active()) play(kind, 0.9, find(id) ?? feet, 19); }),
    events.on('district:restoring', ({ district, seconds, origin: position }) => {
      if (position) {
        origin.x = position[0];
        origin.y = position[1];
        origin.z = position[2];
      }
      if (active()) wave(district, seconds, position ? origin : undefined);
    }),
    events.on('interact', ({ id }) => {
      if (!active()) return;
      // The shop bell, at Pip's own ear.
      if (id.startsWith('interior.')) play('shopBell', 0.9);
      if (id.startsWith('door.') || id.startsWith('row-door-')) play('door', 0.75, find(id) ?? feet, 13);
      if (id === 'parcel.sled' || id.startsWith('sled.')) play('sled', 0.84, find(id) ?? feet, 13);
    }),
    events.on('pause', ({ paused }) => pause(paused)),
  ];
  return () => { for (const off of offs) off(); };
}
