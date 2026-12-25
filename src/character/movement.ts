import { Vector3, type Group } from 'three';
import type { Gesture, Motion, SnowfolkLook } from '../contracts';
import { Arm } from './arms';
import { Expression } from './expression';
import { pom, type Rig } from './rig';
import { abs, clamp, cos, exp, sin, soften } from './sculpt';
import { Tail } from './tail';

const duration: Record<Gesture, number> = {
  wave: 1.53, nod: 0.8, talk: 1.7, cheer: 1.48, point: 1.4, think: 2.15, throw: 0.82, pickup: 1.1, work: 1.72,
  sweep: 1.8, warm: 1.8,
};
const pulse = (t: number, start: number, end: number) => soften((t - start) * 2.3) * soften((end - t) * 2.3);

class Spring {
  value = 0;
  velocity = 0;

  step(dt: number, target: number, frequency: number) {
    const n = Math.ceil(dt * 90);
    for (let i = 0; i < n; i++) {
      const h = dt / n;
      this.velocity += ((target - this.value) * frequency * frequency - this.velocity * frequency * 1.03) * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

export class Movement {
  readonly expression = new Expression();
  motion: Motion = { speed: 0, turn: 0, verticalSpeed: 0, skating: false, grounded: true };
  target: Vector3 | null = null;
  throwWeight = 0;
  throwStroke = 0;
  melt = 0;
  indoors = false;
  private gaze = new Vector3();
  private yaw = 0;
  private pitch = 0;
  private gesture: Gesture = 'nod';
  private age = 10;
  private phase = 0;
  private speed = 0;
  private skate = 0;
  private turn = 0;
  private air = 0;
  private wasAirborne = false;
  private jump = 1;
  private landing = 1;
  private drop = 0;
  private arms = [new Arm(-1), new Arm(1)];
  private scarf = new Tail();
  private hat = new Spring();
  private fluff = new Spring();
  private bounce = new Spring();

  play(gesture: Gesture) {
    // The activity already drives the corresponding physical throw pose.
    if (gesture === 'throw' && this.throwWeight > 0) return;
    this.gesture = gesture;
    this.age = 0;
  }

  update(root: Group, r: Rig, look: SnowfolkLook, dt: number, t: number) {
    const m = this.motion, face = this.expression;
    const base = r.bones[r.base], chest = r.bones[r.chest], head = r.bones[r.head];
    const blend = 1 - exp(-10 * dt);
    this.speed += (clamp(m.speed, 0, 6) - this.speed) * blend;
    this.turn += (clamp(m.turn / 4, -1, 1) - this.turn) * blend;
    this.skate += ((m.skating ? 1 : 0) - this.skate) * blend;
    const { turn, speed } = this;
    const airborne = !m.grounded && (abs(m.verticalSpeed) > 0.12 || this.wasAirborne);
    if (airborne && !this.wasAirborne && m.verticalSpeed > 1) this.jump = 0;
    if (!airborne && this.wasAirborne) this.landing = 0;
    this.wasAirborne = airborne;
    this.air += ((airborne ? 1 : 0) - this.air) * blend;
    this.jump += dt;
    this.landing += dt;
    if (airborne) this.drop = clamp(-m.verticalSpeed / 5);
    // Motion starts at takeoff. Compress for the first two frames before
    // unfurling, then transfer the downward impulse to the landing spring.
    const tuck = 1 - soften((this.jump - 0.028) / 0.055);
    const stretch = pulse(4 * this.jump, 0.11, 1.38);
    const land = this.drop * sin(29 * this.landing) * exp(-9.2 * this.landing);
    const lift = clamp(m.verticalSpeed / 6, -1, 1);
    const air = this.air;
    const move = soften(speed / 1.52) * (1 - air);
    const skate = this.skate * move, walk = move - skate;
    const run = walk * soften((speed - 2.62) / 2.46);
    this.phase += dt * (3.85 + speed * 1.82) * (1 - 0.732 * this.skate) * (1.35 / look.height) ** 0.35;
    const stride = sin(this.phase), step = stride * stride;
    const roll = walk * stride * 0.107 + skate * stride * 0.166;
    const bob = (0.022 * walk + 0.066 * run) * step;
    const breathe = sin(t * 2.81) * (1 - move);

    this.age += dt;
    // Existing work routines can keep their cadence when carrying a prop.
    let g = this.gesture;
    if (g === 'work' && look.prop === 'broom') g = 'sweep';
    if (g === 'work' && look.prop === 'mug') g = 'warm';
    const age = this.age;
    const active = soften(age / 0.173) * soften((duration[g] - age) / 0.243);
    const cheer = g === 'cheer' ? active : 0;
    const talk = g === 'talk' ? active * (0.5 + 0.5 * sin(age * 21)) : 0;
    const bend = active * (g === 'pickup' ? 0.62 : g === 'work' ? 0.221 : 0);
    const idle = (1 - move) * (1 - active) * (1 - air);
    const clock = (t + 24) % 24;
    const adjust = idle * pulse(clock, 4.5, 6.6);
    const flake = this.target || this.indoors ? 0 : idle * pulse(clock, 10.1, 14.6);
    const crystal = r.bones[r.crystal];
    const drift = 0.29 * sin(1.94 * clock) + 0.063;
    const fall = 1.56 - 0.126 * clamp(clock - 10.1, 0, 4.5);
    crystal.position.set(drift, fall, 0.68 + 0.04 * sin(clock * 2.67));
    crystal.rotation.set(0.35 * sin(clock * 3), clock * 1.65, clock * 2.2);
    crystal.scale.setScalar(Math.max(0.0001, flake));
    const warm = idle * pulse(clock, 18, 21.3) + (g === 'warm' ? active : 0);
    const sweep = g === 'sweep' ? active * sin(7.5 * age) : 0;
    const tilt = 0.11 * turn + roll;
    const throwTurn = this.throwWeight * (-0.35 + 0.87 * this.throwStroke);
    const scale = 1 + breathe * 0.009 + (step - 0.5) * (walk * 0.052 + run * 0.041)
      - 0.118 * tuck + 0.115 * stretch - 0.232 * land + 0.048 * cheer * sin(age * 14) - bend * 0.22;
    // Let the skirt spread against the floor. Undo most of the widening at
    // the shoulders and most of the squash at the chin to keep the face round.
    const heat = this.melt;
    const width = (1.48 - scale * 0.48) * (1 + 0.15 * heat);
    base.scale.set(width, scale * (1 - 0.155 * heat), width);
    chest.scale.set(1 - 0.08 * heat, 1, 1 - 0.08 * heat);
    head.scale.y = 1 + 0.136 * heat;
    r.bones[r.collar].rotation.x = 0.103 * heat;
    base.position.set(0.044 * stride * move, bob + 0.031 * abs(tilt), 0);
    base.rotation.set(0.04 * walk + 0.026 * run + 0.09 * throwTurn,
      -0.128 * walk * cos(this.phase) + 0.32 * throwTurn, -0.48 * tilt);
    chest.rotation.set(0.167 * run + 0.139 * skate + bend + 0.049 * warm + breathe * 0.017 + 0.18 * throwTurn,
      (g === 'throw' ? 0.67 * active * (2 * soften((age - 0.22) / 0.25) - 1) : 0) + 0.073 * stride * move + 0.14 * sweep + throwTurn,
      -0.58 * tilt + 0.021 * breathe - 0.042 * adjust);
    face.update(r, blend, t, talk, cheer, Math.max(warm, land, tuck), heat);

    let yaw = idle * (0.128 * sin(1.18 * t) + 0.216 * sin(0.55 * t - 0.8)) * (1 - flake) + 1.36 * flake * drift
      + 0.249 * adjust + turn * 0.224;
    let pitch = -0.061 - 0.044 * sin(t * 1.45) * idle - flake * (fall - 0.94) + 0.16 * warm + adjust * 0.19;
    if (this.target) {
      root.worldToLocal(this.gaze.copy(this.target));
      const d = this.gaze;
      yaw = clamp(Math.atan2(d.x, d.z), -0.86, 0.86);
      pitch = clamp(-Math.atan2(d.y - 0.675 * look.height, Math.hypot(d.x, d.z)), -0.49, 0.28);
    }
    this.yaw += (yaw - this.yaw) * blend;
    this.pitch += (pitch - this.pitch) * blend;
    const nod = g === 'nod' ? active * 0.174 * sin(age * 15 - 1) : 0;
    head.rotation.set(this.pitch - 0.123 * run + nod + 0.081 * talk + 0.113 * face.sad
      - 0.127 * face.surprise - 0.092 * cheer - 0.076 * lift, this.yaw + 0.109 * walk * cos(this.phase),
      0.041 * sin(1.97 * t) + 0.151 * face.curious + tilt * 0.62 - (g === 'think' ? active * 0.14 : 0), 'YXZ');
    head.rotation.y -= 0.92 * throwTurn;
    const drag = this.hat.step(dt, tilt - 0.31 * head.rotation.z, 15);
    const flick = this.fluff.step(dt, drag + 0.104 * stride * walk, 20);
    const bounce = this.bounce.step(dt, scale - 1 + 0.094 * lift, 22);
    r.bones[r.hat].position.y = 0.33 + 0.003 * heat;
    r.bones[r.hat].rotation.set(-0.085 * bounce, -0.084 * turn, 0.45 * (drag - tilt) + 0.071 * heat);
    r.bones[r.hat].scale.y = 1 - 0.046 * heat;
    r.bones[r.puff].position.set(pom[0] + 0.136 * (flick - tilt), pom[1] - 1.065 + 0.159 * (bounce - scale + 1),
      pom[2] - 0.022 - 0.043 * run + 0.024 * breathe);
    for (let i = 0; i < 2; i++) {
      this.arms[i].update(r, dt, t, sin(this.phase - 0.37) * move * (1 - run * 0.81), run, skate, air,
        turn, adjust, warm, lift, g, active, age, look.prop, this.throwWeight, this.throwStroke);
    }
    if (look.wrap === 'scarf') this.scarf.update(r, dt, t, speed, turn, m.verticalSpeed, tilt, heat);
  }
}
