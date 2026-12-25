import { Quaternion, Vector3 } from 'three';
import type { Gesture, SnowfolkLook } from '../contracts';
import { lower, shoulder, upper, type Rig } from './rig';
import { clamp, sin, soften, sqrt } from './sculpt';

// Two-link IK. Bias the elbow out and down to keep the twigs clear of
// the scarf while the mittens warm, wave or tuck in under the chin.
export class Arm {
  private axis = new Vector3();
  private goal = new Vector3();
  private dir = new Vector3();
  private bend = new Vector3();
  private wrist = new Quaternion();
  private target = new Vector3();
  private gestureTarget = new Vector3();
  private posed = false;

  constructor(private side: number) {
    this.axis.x = side;
  }

  update(r: Rig, dt: number, t: number, swing: number, run: number, skate: number, air: number, turn: number,
    adjust: number, warm: number, lift: number, gesture: Gesture, weight: number, age: number, prop: SnowfolkLook['prop'],
    throwWeight = 0, stroke = 0) {
    const s = this.side;
    const { arm, elbow, hand } = r.arms[s < 0 ? 0 : 1];
    const a = r.bones[arm], b = r.bones[elbow], mitten = r.bones[hand];
    const target = this.target, end = this.gestureTarget;
    const wave = sin(t * 2.4 + s) * 0.009;
    const holding = s > 0 && !!prop;
    const sweeping = gesture === 'sweep' ? weight : 0;
    const sweepStroke = sweeping ? sin(7.5 * age) : 0;
    target.set(s * (0.488 - run * 0.027) + 0.026 * turn,
      0.263 + wave + 0.195 * run + 0.085 * swing * swing, 0.14 + s * 0.192 * swing - 0.289 * run);
    target.lerp(end.set(s * 0.62, 0.558 + 0.14 * turn * s, -0.035 + s * swing * 0.116), skate);
    target.lerp(end.set(s * 0.554, 0.68 + wave - 0.117 * lift, 0.137), air);
    if (holding) target.set(0.555, 0.592 + wave, 0.283 + swing * 0.06);
    if (prop === 'mug') target.lerp(end.set(s * 0.139, 0.555 + 0.012 * sin(t * 4), 0.441), warm);
    else if (!holding) target.lerp(end.set(s * 0.058, 0.594 + sin(t * 16) * s * 0.03, 0.412), warm);
    if (s > 0 && !holding) target.lerp(end.set(0.224, 0.634 + 0.026 * sin(10 * t), 0.35), adjust);
    if (weight > 0 && (!holding || sweeping)) {
      end.copy(target);
      if (gesture === 'wave' && s < 0) end.set(-0.445 + 0.127 * sin(17 * age), 0.845, 0.203);
      if (gesture === 'cheer') end.set(s * 0.477, 0.864 + 0.054 * sin(16 * age), 0.114);
      if (gesture === 'talk') end.set(s * (0.475 + 0.071 * sin(11 * age)), 0.531 + s * 0.091 * sin(11 * age), 0.337);
      if (gesture === 'point' && s < 0) end.set(-0.373, 0.644, 0.481);
      if (gesture === 'think' && s < 0) end.set(-0.139, 0.724, 0.361);
      if (gesture === 'pickup') end.set(s * 0.126, 0.325, 0.458);
      if (gesture === 'work') end.set(s * 0.254, 0.534 + s * 0.116 * sin(14 * age), 0.404);
      if (sweeping && s > 0) end.set(0.454 + sweepStroke * 0.118, 0.522 + 0.018 * sweepStroke * sweepStroke, 0.332 - sweepStroke * 0.055);
      if (gesture === 'throw' && s < 0) {
        const pitch = soften((age - 0.24) / 0.19);
        end.set(-0.448 + pitch * 0.203, 0.716 + sin(pitch * Math.PI) * 0.146, -0.236 + 0.692 * pitch);
      }
      target.lerp(end, weight);
    }
    const dir = this.dir, bend = this.bend;
    if (this.posed) this.goal.lerp(target, 1 - Math.exp(-19 * dt));
    else this.goal.copy(target);
    this.posed = true;
    // The mitten follows the timed stroke directly. A second easing here would
    // make release lag behind the forward motion, especially at running speed.
    const shot = s < 0 ? throwWeight : throwWeight * 0.44;
    if (s < 0) target.set(-0.49 + 0.21 * stroke, 0.718 + 0.132 * sin(stroke * Math.PI) - 0.095 * stroke,
      -0.19 + 0.64 * stroke);
    else target.set(0.43 + 0.09 * stroke, 0.605 - 0.077 * stroke, 0.279 - 0.39 * stroke);
    target.lerpVectors(this.goal, target, shot);
    dir.copy(target);
    dir.x -= s * shoulder;
    dir.y -= 0.527;
    dir.z -= 0.064;
    const reachScale = 1 + (prop === 'mug' ? 0.15 * warm : holding ? 0 : 0.156 * warm + 0.07 * adjust);
    a.scale.setScalar(reachScale);
    const reach = clamp(dir.length() / reachScale, 0.06, upper + lower - 0.002);
    dir.normalize();
    const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
    // At rest the elbow sits outside the belly, slightly behind the hand.
    // Drop it under the forearm as the hand comes up and reaches forward.
    const raised = soften((target.y - 0.29) / 0.22);
    bend.set(s * 0.86, -0.14 - 0.79 * raised, -0.31);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize().multiplyScalar(sqrt(upper * upper - along * along));
    bend.addScaledVector(dir, along);
    dir.multiplyScalar(reach).sub(bend).normalize();
    a.quaternion.setFromUnitVectors(this.axis, bend.normalize());
    this.wrist.setFromUnitVectors(this.axis, dir);
    b.quaternion.copy(a.quaternion).invert().multiply(this.wrist);
    mitten.rotation.set(s * -0.37 + (s < 0 ? 0.36 * shot * stroke : 0), 0,
      s * (-0.075 + weight * (gesture === 'wave' ? 0.36 * sin(age * 17) : 0)));
    if (holding) {
      const item = r.bones[r.prop];
      item.quaternion.copy(this.wrist).multiply(mitten.quaternion).invert();
      item.scale.setScalar(1 / reachScale);
      if (prop === 'broom' && sweeping) {
        // Tilt in chest space once the wrist rotation is cancelled.
        item.rotateX(-0.34 * sweeping);
        item.rotateZ(0.24 * sweepStroke * sweeping);
      }
    }
  }
}
