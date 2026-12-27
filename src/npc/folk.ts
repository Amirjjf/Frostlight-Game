/**
 * One townsperson as a small state machine. It follows a looping routine of walks and pauses, and three things
 * can interrupt it: a neighbour to chat with, Pip coming near, and Pip starting a conversation. After each it
 * carries on where it was. A snowball freezes the day for a moment without changing it. Nothing here draws; the
 * module reads the position, motion, look and gestures.
 */
import type { Gesture, Mood, Motion, Vec3 } from '../contracts';
import { type Item, type Pose, POSE_FOR } from './board';
import { clamp, crossesCircle, headingTo, type Obstacles, type Point, wrapAngle, yieldSpace } from './steering';

export type Activity = 'walk' | 'stand' | 'work' | 'chat' | 'notice' | 'talk' | 'react';

/** What a step of an errand does besides moving. */
export interface Errand {
  /** What is in the hands from now on. Left out, it stays as it was. */
  hold?: Item | null;
  /** Arms during this step, if not as the thing held asks. */
  pose?: Pose;
  /** Called as the step begins. */
  start?: () => void;
  /** Played as the step begins. */
  gesture?: Gesture;
  /** Called out as the step begins, for whoever is near enough to read it. */
  say?: string;
  /** The step is left out of this round unless this is true when it comes up. */
  when?: () => boolean;
  /** The door this step holds open, by the name of the spot outside it. */
  door?: string;
  /** On the way in at a door, or still behind it: who looks for them in the room finds them there. */
  within?: boolean;
}

/** One small thing to do while waiting. They are taken in turn. */
export interface Fidget {
  /** Arms, if the hands are empty. */
  pose?: Pose;
  gesture?: Gesture;
  /** Radians to look round, from the way the step faces. */
  turn?: number;
  /** Little hops, or how high in metres for a joyful one. */
  hop?: boolean | number;
}

/** Where something else is carrying somebody: a sledge, or a dancing partner. */
export interface Ride {
  x: number;
  z: number;
  heading: number;
  lift: number;
  /** What the legs should make of it. */
  speed: number;
}

export type Task =
  /**
   * Walk through the points in order. `through` is the way through a doorway: exactly along the line, waiting
   * while Pip is ahead. `keep` never gives a point up as out of reach.
   */
  | ({ go: readonly Point[]; through?: boolean; keep?: boolean } & Errand)
  /** Stay a while at the end of the last walk. */
  | ({
      do: 'stand' | 'work';
      /** Shortest and longest stay, in seconds. */
      time: readonly [number, number];
      heading?: number;
      /** Something to look at. */
      look?: Vec3;
      /** Played in turn, one every few seconds. */
      gestures?: readonly Gesture[];
      /** Seconds between two of them, for a livelier stay than usual. */
      every?: number;
      mood?: Mood;
      /** Radians the body swings to each side of `heading`, as when sweeping. */
      sweep?: number;
      /** Called when the stay is over. */
      end?: () => void;
      /** The stay goes on until this is true, or `patience` seconds are up. */
      until?: () => boolean;
      patience?: number;
      /** Something to be at meanwhile. */
      fidget?: readonly Fidget[];
      /** Indoors: nobody to be seen until the stay is over. */
      hidden?: boolean;
      /** Where they are while indoors. */
      at?: Point;
      /** The stay goes on until the door stands open and the way through is clear, however long that takes. */
      wait?: boolean;
      /** Height above the ground, below zero to duck. */
      lift?: number;
    } & Errand);

export interface FolkConfig {
  id: string;
  /** Model height, for where others look. */
  height: number;
  /** Walking speed in metres per second. */
  speed: number;
  home: Point;
  heading: number;
  mood?: Mood;
  /** Waves at neighbours in passing. */
  greets?: boolean;
  /** Takes a snowball as the best thing that happened all day. */
  child?: boolean;
  /**
   * Height above the ground of whatever they sit or stand on at home. Such a one stays put, turns only the
   * head, and is not pushed by walls or neighbours.
   */
  perch?: number;
  routine: readonly Task[];
  /** The step of the routine the day starts on. */
  startAt?: number;
  /** Too busy to stop for a chat. */
  busy?: boolean;
  /** What neighbours call them in passing. */
  greeting?: string;
  /** Those of one group may stand close together. */
  group?: string;
  /** Carried about: says where, every step. */
  mount?: (ride: Ride) => void;
}

export interface PipState {
  x: number;
  z: number;
  speed: number;
  /** Pip still has physical space behind the title card. */
  greetings?: boolean;
}

export interface Surroundings {
  /** Null when the street is staged before Pip has been placed. */
  pip: PipState | null;
  folk: readonly Folk[];
  obstacles: Obstacles;
  /** True once the door stands open and nobody is in the way through. Left out, every door is. */
  ready?(door: string): boolean;
  /** How high the ground lies under a point, so that eyes meet on a slope. Left out, it is level. */
  floor?(x: number, z: number): number;
}

export const BODY_RADIUS = 0.3;
/** Pip closer than this gets looked at. */
export const GLANCE_RANGE = 5;
/** Pip closer than this may be greeted. */
export const NOTICE_RANGE = 3.2;
/** A walker waits for Pip who stands this close. */
const WAIT_RANGE = 2.1;
const WAIT_LIMIT = 7;
const TALK_DISTANCE = 1.2;
export const PIP_SPACE = 1.1;
const PIP_COMFORT = 1.37;
const FOLK_SPACE = 0.7;
const PIP_HEAD = 0.95;
const ACCELERATION = 1.1;
const BRAKING = 2.4;
const TURN_RATE = 3.6;
/** Seconds between two gestures of a routine pause. */
const GESTURE_GAP = 2.4;
const STUCK_AFTER = 3;
/** Seconds after a reaction in which another snowball only makes them blink, so that nobody can be pinned. */
const HIT_REST = 5;
const BLINK = 0.3;
/** A thrower further off than this is not turned to. */
const THROWER_RANGE = 18;
/** Somebody on the way through a doorway waits while Pip is this close ahead. */
const DOORWAY_HALT = 0.95;
/** Seconds it takes to hop up onto a seat, and how high the hop goes over it. */
const HOP_SECONDS = 0.7;
const HOP_ARC = 0.18;

/** What follows a snowball: a start, then gestures at their own seconds, and back to the day at `end`. */
interface Reaction {
  startle: number;
  steps: readonly (readonly [at: number, gesture: Gesture])[];
  end: number;
}

const BRUSH_AT = 0.6;
/** Brush the snow off, then laugh or wave. */
const laugh: Reaction = { startle: BRUSH_AT, steps: [[BRUSH_AT, 'work'], [1.9, 'cheer']], end: 3.3 };
const wave: Reaction = { startle: BRUSH_AT, steps: [[BRUSH_AT, 'work'], [1.9, 'wave']], end: 3.3 };
/** In the middle of a conversation: no goodbye, and nothing to wait for. */
const politely: Reaction = { startle: BRUSH_AT, steps: [[BRUSH_AT, 'work']], end: 1.9 };
/** Children throw their arms up. */
const delight: Reaction = { startle: 0.3, steps: [[0.3, 'cheer']], end: 1.9 };

export class Folk {
  readonly position: Point;
  heading: number;
  readonly motion: Motion = { speed: 0, turn: 0, grounded: true, verticalSpeed: 0, skating: false };
  activity: Activity = 'stand';
  mood: Mood;
  /** Where the head should turn, when `looking`. */
  readonly look = { x: 0, y: 0, z: 0 };
  looking = false;

  private gesture: Gesture | null = null;
  private fidget: Fidget | null = null;
  private fidgetClock = 0;
  private fidgetIndex = 0;
  private step = -1;
  private waypoint = 0;
  private left = 0;
  private gestureClock = 0;
  private gestureIndex = 0;
  private readonly anchor: Point;
  private interrupt: 'none' | 'chat' | 'notice' | 'talk' = 'none';
  private timer = 0;
  private waited = 0;
  private partner: Folk | null = null;
  private leads = false;
  private turnOfSpeech = -1;
  private noticeCooldown = 0;
  private chatCooldown: number;
  private greetCooldown = 0;
  private glance = true;
  private glanceClock = 0;
  private drive = 0;
  private stuck = 0;
  private closest = Infinity;
  /** Seconds spent trying to get back to the spot they were pushed from. */
  private returning = 0;
  private clock: number;
  private readonly phase: number;
  private reaction: Reaction | null = null;
  private reactionTime = 0;
  private reactionStep = 0;
  private rest = 0;
  private blink = 0;
  /** Height above the ground: on a seat, or on the way up to it. */
  lift: number;
  /** The way still to walk in, before the day begins. */
  private errand: readonly Point[] | null = null;
  /** How far through the hop onto a seat, or below zero. */
  private hop = -1;
  private readonly hopFrom: Point = { x: 0, z: 0 };
  /** What is in their hands. */
  hold: Item | null = null;
  /** True while indoors. */
  hidden = false;
  /** Seconds since the current step began. */
  stepTime = 0;
  /** Whom they have just greeted, until somebody takes note. */
  greeted: string | null = null;
  private patience = 0;
  private readonly ride: Ride;

  constructor(readonly config: FolkConfig, private readonly random: () => number) {
    this.position = { ...config.home };
    this.anchor = { ...config.home };
    this.heading = config.heading;
    this.lift = config.perch ?? 0;
    this.mood = config.mood ?? 'neutral';
    this.phase = random() * Math.PI * 2;
    this.clock = random() * 20;
    this.chatCooldown = 6 + random() * 20;
    this.ride = { x: this.position.x, z: this.position.z, heading: this.heading, lift: 0, speed: 0 };
    this.begin();
  }

  /** The arms this moment calls for. */
  get pose(): Pose | null {
    const carried = this.hold ? POSE_FOR[this.hold] : null;
    // While greeting or talking the hands are free, unless they are full.
    if (this.interrupt !== 'none' || this.reaction || this.errand) return carried;
    return (this.hold ? undefined : this.fidget?.pose) ?? this.config.routine[this.step]?.pose ?? carried;
  }

  private begin(): void {
    this.startFrom(this.config.startAt ?? 0);
  }

  private startFrom(index: number): void {
    this.step = index - 1;
    this.hold = null;
    // What earlier steps of the loop would have left in the hands.
    for (let i = 0; i <= this.step; i++) {
      const { hold } = this.config.routine[i]!;
      if (hold !== undefined) this.hold = hold;
    }
    this.next();
  }

  /** At home at once, the day starting over. */
  settle(): void {
    this.restart(this.config.home);
    this.heading = this.config.heading;
    this.lift = this.config.perch ?? 0;
    this.begin();
  }

  /** Starts at the first point, walks through the rest, and then begins the day. */
  enter(path: readonly Point[]): void {
    this.restart(path[0]!);
    this.errand = path.slice(1);
    this.heading = headingTo(path[0]!.x, path[0]!.z, path[1]!.x, path[1]!.z);
    this.lift = 0;
    // No stopping for a chat on the way.
    this.chatCooldown = 40;
  }

  /** True while still on the way in. */
  get arriving(): boolean {
    return this.errand !== null || this.hop >= 0;
  }

  private restart(from: Point): void {
    this.position.x = this.anchor.x = from.x;
    this.position.z = this.anchor.z = from.z;
    this.errand = null;
    this.hop = -1;
    this.step = -1;
    this.waypoint = 0;
    this.stuck = 0;
    this.closest = Infinity;
    this.drive = 0;
    this.interrupt = 'none';
    this.partner = null;
    this.reaction = null;
    this.gesture = this.greeted = null;
    this.rest = this.blink = this.returning = this.waited = this.greetCooldown = this.noticeCooldown = 0;
    this.chatCooldown = 6 + this.random() * 20;
    this.motion.speed = this.motion.turn = 0;
    this.activity = 'stand';
    this.hidden = false;
    this.hold = null;
  }

  get id(): string {
    return this.config.id;
  }

  /** The gesture started since the last call, if any. */
  takeGesture(): Gesture | null {
    const gesture = this.gesture;
    this.gesture = null;
    return gesture;
  }

  play(gesture: Gesture): void {
    this.gesture = gesture;
  }

  get talking(): boolean {
    return this.interrupt === 'talk';
  }

  get canChat(): boolean {
    const task = this.config.routine[this.step];
    if (this.config.busy || this.config.mount || this.hold || this.hidden || task?.door || (task && 'do' in task && task.until)) return false;
    return this.interrupt === 'none' && !this.reaction && this.chatCooldown <= 0 && this.hop < 0;
  }

  /** The door the present step needs, if any. */
  get door(): string | null {
    return this.errand ? null : (this.config.routine[this.step]?.door ?? null);
  }

  /** True while waiting at a door to go through it. */
  get waitingAtDoor(): boolean {
    const task = this.config.routine[this.step];
    return !this.errand && !!task && 'do' in task && task.wait === true;
  }

  /** True from setting off for a door to go in until coming out of it again. */
  get within(): boolean {
    return !this.errand && this.config.routine[this.step]?.within === true;
  }

  /** True on the way through a doorway. */
  get passing(): boolean {
    const task = this.config.routine[this.step];
    return !this.errand && !!task && 'go' in task && task.through === true;
  }

  /**
   * Indoors at once, at the step of the day that is spent there, to come out by the door after `rest` seconds.
   * False for somebody whose day never takes them in.
   */
  goIndoors(rest: number): boolean {
    const index = this.config.routine.findIndex((task) => 'do' in task && task.hidden === true && task.at !== undefined);
    if (index < 0) return false;
    this.restart(this.config.home);
    this.startFrom(index);
    this.left = rest;
    return true;
  }

  /** The face a snowball puts on for a moment, over the mood of the day. Null otherwise. */
  get snowballMood(): Mood | null {
    if (this.blink > 0) return 'surprised';
    if (!this.reaction) return null;
    return this.reactionTime < this.reaction.startle ? 'surprised' : 'happy';
  }

  /** A snowball has landed. */
  hit(): void {
    if (this.reaction || this.rest > 0) {
      this.blink = BLINK;
      return;
    }
    if (this.interrupt === 'chat') {
      this.partner?.endChat();
      this.endChat();
    } else if (this.interrupt === 'notice') this.interrupt = 'none';
    if (this.config.child) this.reaction = delight;
    else if (this.talking) this.reaction = politely;
    else this.reaction = this.random() < 0.6 ? laugh : wave;
    this.reactionTime = 0;
    this.reactionStep = 0;
    // The head ducks, and whatever the hands were doing stops.
    this.play('nod');
  }

  beginTalk(): void {
    // Pip has something to say: the snow can wait.
    this.reaction = null;
    this.blink = 0;
    this.partner?.endChat();
    this.endChat();
    this.interrupt = 'talk';
    this.activity = 'talk';
  }

  endTalk(): void {
    if (this.interrupt !== 'talk') return;
    this.interrupt = 'none';
    // A moment of peace before the next greeting.
    this.noticeCooldown = 20;
    this.waited = WAIT_LIMIT;
    this.play('wave');
  }

  startChat(partner: Folk, seconds: number, leads: boolean): void {
    this.interrupt = 'chat';
    this.activity = 'chat';
    this.partner = partner;
    this.leads = leads;
    this.timer = seconds;
    this.turnOfSpeech = -1;
  }

  endChat(): void {
    if (this.interrupt !== 'chat') return;
    this.interrupt = 'none';
    this.partner = null;
    this.chatCooldown = 35 + this.random() * 30;
  }

  /** A passing wave to a neighbour, for those who greet. */
  greet(name?: string): void {
    if (!this.config.greets || this.greetCooldown > 0 || this.interrupt !== 'none' || this.reaction || this.hidden) return;
    this.greetCooldown = 14;
    this.greeted = name ?? null;
    this.play('wave');
  }

  update(dt: number, around: Surroundings): void {
    if (dt <= 0) return;
    const fromX = this.position.x;
    const fromZ = this.position.z;
    const fromHeading = this.heading;
    this.clock += dt;
    this.noticeCooldown -= dt;
    this.chatCooldown -= dt;
    this.greetCooldown -= dt;
    this.rest -= dt;
    this.blink -= dt;
    this.stepTime += dt;

    const pip = around.pip;
    const pipDistance = pip ? Math.hypot(pip.x - this.position.x, pip.z - this.position.z) : Infinity;
    if (pipDistance > WAIT_RANGE + 0.6) this.waited = 0;
    const passing = this.passing;
    if (pip && pip.greetings !== false && this.interrupt === 'none' && !this.reaction && this.hop < 0 && !this.hidden && !passing) {
      this.considerNotice(pip, pipDistance);
    }

    if (this.reaction && this.interrupt !== 'talk') this.recover(dt, pip, pipDistance);
    else {
      switch (this.interrupt) {
        case 'talk':
          if (pip) this.face(headingTo(this.position.x, this.position.z, pip.x, pip.z), dt);
          this.halt(dt);
          if (pip) this.keepDistance(pip.x, pip.z, TALK_DISTANCE, 0.8, dt);
          break;
        case 'notice':
          this.notice(dt, pip, pipDistance);
          break;
        case 'chat':
          this.chat(dt);
          break;
        default:
          this.routine(dt, around);
      }
    }
    if (this.reaction) this.playOut(dt);

    if (this.config.mount && !this.errand) {
      this.config.mount(this.ride);
      // The sledge has its own steering. Dancers move under their own legs.
      const dx = this.ride.x - fromX;
      const dz = this.ride.z - fromZ;
      const fraction = this.ride.speed > 0 ? Math.min(1, this.ride.speed * dt / (Math.hypot(dx, dz) || 1)) : 1;
      this.position.x = fromX + dx * fraction;
      this.position.z = fromZ + dz * fraction;
      if (pip && this.ride.speed > 0) yieldSpace(this.position, fromX, fromZ, pip, PIP_SPACE, around.obstacles, BODY_RADIUS, this.heading);
      this.anchor.x = this.position.x;
      this.anchor.z = this.position.z;
      // Talking or laughing, they may turn to whom they please.
      if (this.interrupt === 'none' && !this.reaction) this.heading = this.ride.heading;
      this.lift = this.ride.lift;
    } else if (this.config.perch !== undefined && !this.errand) {
      // Seated, or hopping up: only the head follows what goes on.
      if (this.hop < 0) this.heading = this.config.heading;
    } else if (!this.hidden && !passing && !this.passing) {
      for (const other of around.folk) {
        if (other === this || other.config.mount || this.alongside(other)) continue;
        this.keepDistance(other.position.x, other.position.z, FOLK_SPACE, 0.9, dt);
      }
      if (pip) this.keepDistance(pip.x, pip.z, PIP_COMFORT, 1.8, dt);
      around.obstacles.resolve(this.position, BODY_RADIUS);
      if (pip) yieldSpace(this.position, fromX, fromZ, pip, PIP_SPACE, around.obstacles, BODY_RADIUS, this.heading);
    }

    // What the legs animate is the distance really covered, however it came about.
    const speed = Math.hypot(this.position.x - fromX, this.position.z - fromZ) / dt;
    this.motion.speed = this.config.mount ? Math.min(this.ride.speed, speed * 2) : speed;
    this.motion.turn = wrapAngle(this.heading - fromHeading) / dt;
    this.aim(dt, pip, pipDistance, around.floor);
  }

  /**
   * Stands still after a snowball, and turns to the thrower once over the surprise. The routine is not run, so
   * its step, its walk and its clocks are all where they were afterwards.
   */
  private recover(dt: number, pip: PipState | null, distance: number): void {
    this.activity = 'react';
    this.halt(dt);
    if (pip && distance < THROWER_RANGE && this.reactionTime >= this.reaction!.startle) {
      this.face(headingTo(this.position.x, this.position.z, pip.x, pip.z), dt);
    }
  }

  private playOut(dt: number): void {
    const { steps, end } = this.reaction!;
    this.reactionTime += dt;
    const next = steps[this.reactionStep];
    if (next && this.reactionTime >= next[0]) {
      this.reactionStep++;
      this.play(next[1]);
    }
    if (this.reactionTime < end) return;
    this.reaction = null;
    this.rest = HIT_REST;
    // They have just laughed or waved: no second greeting straight after.
    this.noticeCooldown = Math.max(this.noticeCooldown, 8);
  }

  private considerNotice(pip: PipState, distance: number): void {
    // Busy hands and active work say what the person is here to do. A glance can still acknowledge Pip.
    if (this.hold || this.activity === 'work' || this.config.mount) return;
    const waits = this.activity === 'walk' && distance < WAIT_RANGE && pip.speed < 1 && this.waited < WAIT_LIMIT;
    if (!waits && (this.noticeCooldown > 0 || distance > NOTICE_RANGE)) return;
    this.interrupt = 'notice';
    this.activity = 'notice';
    this.timer = 1.7 + this.random() * 0.8;
    if (this.noticeCooldown > 0) return;
    this.noticeCooldown = 22 + this.random() * 16;
    this.play(this.random() < 0.6 ? 'wave' : 'nod');
  }

  private notice(dt: number, pip: PipState | null, distance: number): void {
    if (pip) this.face(headingTo(this.position.x, this.position.z, pip.x, pip.z), dt);
    this.halt(dt);
    this.timer -= dt;
    if (!pip) {
      this.interrupt = 'none';
      return;
    }
    const holding = distance < WAIT_RANGE && pip.speed < 1 && this.waited < WAIT_LIMIT;
    if (holding) this.waited += dt;
    else if (this.timer <= 0) this.interrupt = 'none';
  }

  private chat(dt: number): void {
    const partner = this.partner!;
    this.face(headingTo(this.position.x, this.position.z, partner.position.x, partner.position.z), dt);
    this.halt(dt);
    this.timer -= dt;
    // Turns of speech: one talks while the other nods.
    const turn = Math.floor(this.timer / 1.8);
    if (turn !== this.turnOfSpeech) {
      this.turnOfSpeech = turn;
      this.play((turn % 2 === 0) === this.leads ? 'talk' : 'nod');
    }
    if (this.timer <= 0 || partner.partner !== this) {
      this.endChat();
      this.play('wave');
    }
  }

  private next(): void {
    const { routine } = this.config;
    // Hopping ends with the wait it filled.
    const before = routine[this.step];
    if (this.fidget?.hop && before && 'do' in before) this.lift = before.lift ?? 0;
    this.fidget = null;
    this.fidgetClock = 0.7;
    this.fidgetIndex = 0;
    // Bounded, should every step ever ask to be left out.
    for (let tried = 0; tried < routine.length; tried++) {
      this.step = (this.step + 1) % routine.length;
      if (routine[this.step]!.when?.() !== false) break;
    }
    this.waypoint = 0;
    this.stuck = 0;
    this.closest = Infinity;
    const task = routine[this.step]!;
    this.stepTime = 0;
    if (task.say !== undefined) this.greeted = task.say;
    this.hidden = 'do' in task && task.hidden === true;
    if (this.hidden && 'do' in task && task.at) {
      this.position.x = this.anchor.x = task.at.x;
      this.position.z = this.anchor.z = task.at.z;
      this.drive = 0;
    }
    if (task.hold !== undefined) this.hold = task.hold;
    task.start?.();
    if (task.gesture) this.play(task.gesture);
    if ('go' in task) return;
    this.patience = task.patience ?? 25;
    this.left = task.time[0] + this.random() * (task.time[1] - task.time[0]);
    // Errands are short: the first gesture must not come after the step is over.
    this.gestureClock = 0.2 + this.random() * 0.4;
    this.gestureIndex = 0;
  }

  /** True for one of the same group, who may stand close. */
  alongside(other: Folk): boolean {
    return this.config.group !== undefined && other.config.group === this.config.group;
  }

  private routine(dt: number, around: Surroundings): void {
    if (this.hop >= 0) {
      this.climb(dt, around.pip);
      return;
    }
    if (this.errand) {
      this.mood = this.config.mood ?? 'neutral';
      this.follow(this.errand, dt, around);
      return;
    }
    const task = this.config.routine[this.step]!;
    this.mood = ('do' in task ? task.mood : undefined) ?? this.config.mood ?? 'neutral';
    if ('go' in task) {
      if (task.through) this.pass(task.go, dt, around.pip);
      else this.follow(task.go, dt, around, task.keep);
      return;
    }

    // Pushed aside, by Pip perhaps: go back once there is room.
    const away = Math.hypot(this.anchor.x - this.position.x, this.anchor.z - this.position.z);
    if (this.config.perch === undefined && !this.config.mount && !this.hidden && away > (this.activity === 'walk' ? 0.12 : 0.35) && !crowded(this.anchor, this, around)) {
      this.returning += dt;
      if (this.returning < STUCK_AFTER) {
        this.activity = 'walk';
        this.walk(this.anchor, away, true, dt, around);
        return;
      }
      // Round and round a neighbour is no way back: here will do.
      this.anchor.x = this.position.x;
      this.anchor.z = this.position.z;
    }
    this.returning = 0;
    this.activity = task.do;
    if (task.fidget) {
      this.fidgetClock -= dt;
      if (this.fidgetClock <= 0) {
        this.fidget = task.fidget[this.fidgetIndex++ % task.fidget.length]!;
        this.fidgetClock = 1.5 + this.random() * 0.7;
        if (this.fidget.gesture) this.play(this.fidget.gesture);
      }
    }
    if (task.heading !== undefined) {
      const swing = task.sweep ? Math.sin(this.clock * 2.3 + this.phase) * task.sweep : 0;
      this.face(task.heading + swing + (this.fidget?.turn ?? 0), dt);
    }
    this.halt(dt);
    if (this.config.perch === undefined) {
      const high = this.fidget?.hop;
      const hop = high ? Math.abs(Math.sin(this.clock * 7)) * (high === true ? 0.07 : high) : 0;
      this.lift += clamp((task.lift ?? 0) + hop - this.lift, -1.6 * dt, 1.6 * dt);
    }
    this.gestureClock -= dt;
    if (task.gestures && this.gestureClock <= 0) {
      this.play(task.gestures[this.gestureIndex++ % task.gestures.length]!);
      this.gestureClock = task.do === 'work' ? 1.8 : (task.every ?? GESTURE_GAP) + this.random() * 1.5;
    }
    this.left -= dt;
    if (this.left > 0) return;
    if (task.wait && task.door && around.ready && !around.ready(task.door)) return;
    if (task.until) {
      this.patience -= dt;
      if (!task.until() && this.patience > 0) return;
    }
    task.end?.();
    this.next();
  }

  /** Through a doorway: exactly along the line, round its corners, and no shoving. */
  private pass(path: readonly Point[], dt: number, pip: PipState | null): void {
    this.activity = 'walk';
    let target = path[this.waypoint]!;
    let dx = target.x - this.position.x;
    let dz = target.z - this.position.z;
    let distance = Math.hypot(dx, dz);
    if (pip && distance > 0) {
      const px = pip.x - this.position.x;
      const pz = pip.z - this.position.z;
      const gap = Math.hypot(px, pz);
      if (gap < DOORWAY_HALT && px * dx + pz * dz > 0.3 * gap * distance) {
        this.drive = 0;
        return;
      }
    }
    this.accelerate(this.config.speed, dt);
    let stride = this.drive * dt;
    for (;;) {
      if (distance > 0) this.face(Math.atan2(dx, dz), dt);
      if (distance > stride) {
        this.position.x += (dx / distance) * stride;
        this.position.z += (dz / distance) * stride;
        return;
      }
      this.position.x = target.x;
      this.position.z = target.z;
      stride -= distance;
      if (this.waypoint === path.length - 1) break;
      target = path[++this.waypoint]!;
      dx = target.x - this.position.x;
      dz = target.z - this.position.z;
      distance = Math.hypot(dx, dz);
    }
    this.anchor.x = target.x;
    this.anchor.z = target.z;
    this.next();
  }

  /** Walks a leg of the routine, or the way in. */
  private follow(path: readonly Point[], dt: number, around: Surroundings, keep = false): void {
    this.activity = 'walk';
    let target = path[this.waypoint]!;
    let last = this.waypoint === path.length - 1;
    let distance = Math.hypot(target.x - this.position.x, target.z - this.position.z);
    if (distance < this.closest - 0.1) {
      this.closest = distance;
      this.stuck = 0;
    } else this.stuck += dt;
    // Someone standing on the spot must not stop the whole day.
    if (distance < (last ? 0.12 : 0.35) || (this.stuck > STUCK_AFTER && !keep)) {
      this.stuck = 0;
      this.closest = Infinity;
      if (last) {
        this.anchor.x = target.x;
        this.anchor.z = target.z;
        const entering = path === this.errand;
        this.errand = null;
        if (entering && this.config.perch !== undefined) {
          this.hop = 0;
          this.hopFrom.x = this.position.x;
          this.hopFrom.z = this.position.z;
          this.drive = 0;
          return;
        }
        this.next();
        // Coming to rest takes a moment more.
        this.halt(dt);
        return;
      }
      // Straight on towards the following point, without breaking step.
      target = path[++this.waypoint]!;
      last = this.waypoint === path.length - 1;
      distance = Math.hypot(target.x - this.position.x, target.z - this.position.z);
    }
    this.walk(target, distance, last, dt, around);
  }

  /** The hop from the ground onto the seat, turning to face the way they will sit. */
  private climb(dt: number, pip: PipState | null): void {
    const { home, heading, perch } = this.config;
    this.activity = 'stand';
    if (pip && crossesCircle(this.position.x, this.position.z, home, pip, PIP_SPACE)) return;
    this.hop = Math.min(1, this.hop + dt / HOP_SECONDS);
    const t = this.hop * this.hop * (3 - 2 * this.hop);
    this.position.x = this.hopFrom.x + (home.x - this.hopFrom.x) * t;
    this.position.z = this.hopFrom.z + (home.z - this.hopFrom.z) * t;
    this.lift = perch! * t + Math.sin(Math.PI * this.hop) * HOP_ARC;
    this.face(heading, dt);
    if (this.hop < 1) return;
    this.hop = -1;
    this.lift = perch!;
    this.heading = heading;
    this.anchor.x = home.x;
    this.anchor.z = home.z;
    this.next();
  }

  private walk(target: Point, distance: number, last: boolean, dt: number, around: Surroundings): void {
    let bias = 0;
    let room = 1;
    const sin = Math.sin(this.heading);
    const cos = Math.cos(this.heading);
    const count = around.folk.length + (around.pip ? 1 : 0);
    for (let i = 0; i < count; i++) {
      const other = i < around.folk.length ? around.folk[i]!.position : around.pip!;
      if (other === this.position) continue;
      const dx = other.x - this.position.x;
      const dz = other.z - this.position.z;
      const gap = Math.hypot(dx, dz);
      const personal = i === around.folk.length;
      const range = personal ? 2.45 : 1.7;
      if (gap > range || gap === 0) continue;
      const ahead = (dx * sin + dz * cos) / gap;
      if (ahead < 0.2) continue;
      // Positive lateral is on the left. Pass on the right unless they are clearly there already.
      const lateral = dx * cos - dz * sin;
      bias += (lateral > -0.15 ? -1 : 1) * (range - gap) * (personal ? 1 : 0.8);
      if (ahead > 0.6) room = Math.min(room, clamp((gap - (personal ? PIP_SPACE : 0.6)) / 0.7, 0.25, 1));
    }
    bias = clamp(bias, -1.1, 1.1) * Math.min(1, distance);

    let error = wrapAngle(headingTo(this.position.x, this.position.z, target.x, target.z) - this.heading);
    // While turning round, a swerve could flip the way of turning back and forth, and nobody would get anywhere.
    if (Math.abs(error) < 1.6) error = wrapAngle(error + bias);
    this.turnBy(error, dt);
    // Turn on the spot before setting off backwards, and slow into corners.
    const aligned = Math.max(0, Math.cos(error)) ** 2;
    let wanted = this.config.speed * (1 + 0.1 * Math.sin(this.clock * 0.43 + this.phase));
    if (last) wanted = Math.min(wanted, Math.sqrt(2 * ACCELERATION * distance) + 0.08);
    if (distance < 0.7) wanted = Math.min(wanted, distance * 2 + 0.1);
    this.accelerate(wanted * aligned * room, dt);
    this.advance(dt);
  }

  private halt(dt: number): void {
    this.accelerate(0, dt);
    this.advance(dt);
  }

  private accelerate(wanted: number, dt: number): void {
    this.drive += clamp(wanted - this.drive, -BRAKING * dt, ACCELERATION * dt);
  }

  private advance(dt: number): void {
    this.position.x += Math.sin(this.heading) * this.drive * dt;
    this.position.z += Math.cos(this.heading) * this.drive * dt;
  }

  private face(heading: number, dt: number): void {
    this.turnBy(wrapAngle(heading - this.heading), dt);
  }

  private turnBy(error: number, dt: number): void {
    const step = clamp(error * 6, -TURN_RATE, TURN_RATE) * dt;
    this.heading = wrapAngle(this.heading + (Math.abs(step) > Math.abs(error) ? error : step));
  }

  /** Steps away from a point that is too close, at no more than `pace` metres per second. */
  private keepDistance(x: number, z: number, space: number, pace: number, dt: number): void {
    const dx = this.position.x - x;
    const dz = this.position.z - z;
    const squared = dx * dx + dz * dz;
    if (squared >= space * space || squared === 0) return;
    const distance = Math.sqrt(squared);
    const step = Math.min(space - distance, pace * dt) / distance;
    this.position.x += dx * step;
    this.position.z += dz * step;
  }

  private aim(dt: number, pip: PipState | null, pipDistance: number, floor: Surroundings['floor']): void {
    this.glanceClock -= dt;
    if (this.glanceClock <= 0) {
      this.glance = !this.glance;
      this.glanceClock = this.glance ? 1.8 + this.random() * 1.6 : 2.5 + this.random() * 4;
    }
    const engaged = this.interrupt === 'talk' || this.interrupt === 'notice' || this.reaction !== null;
    if (pip && (engaged || (this.interrupt === 'none' && this.glance && pipDistance < GLANCE_RANGE))) {
      this.lookAt(pip.x, PIP_HEAD + (floor?.(pip.x, pip.z) ?? 0), pip.z);
      return;
    }
    if (this.partner) {
      const { x, z } = this.partner.position;
      this.lookAt(x, this.partner.config.height * 0.68 + (floor?.(x, z) ?? 0), z);
      return;
    }
    // None yet for somebody still on the way in.
    const task = this.config.routine[this.step];
    if (this.activity !== 'walk' && task && 'do' in task && task.look) this.lookAt(task.look[0], task.look[1], task.look[2]);
    else this.looking = false;
  }

  private lookAt(x: number, y: number, z: number): void {
    this.looking = true;
    this.look.x = x;
    this.look.y = y;
    this.look.z = z;
  }
}

/** True when Pip or a neighbour is standing about where `self` wants to be. */
function crowded(point: Point, self: Folk, around: Surroundings): boolean {
  if (around.pip && Math.hypot(around.pip.x - point.x, around.pip.z - point.z) < PIP_COMFORT) return true;
  for (const other of around.folk) {
    if (other === self || self.alongside(other)) continue;
    if (Math.hypot(other.position.x - point.x, other.position.z - point.z) < FOLK_SPACE) return true;
  }
  return false;
}
