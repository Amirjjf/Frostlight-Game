/**
 * Arms for carrying and doing. The character animates its own arms every update; this lays a second pose over
 * them: each hand is given a point in front of the chest, and the two bones are bent to reach it.
 */
import { type Bone, type Object3D, Quaternion, Vector3 } from 'three';
import { snowfolkImpactBone } from '../character';
import type { Pose } from './board';

/** The character's proportions, in model units, in the frame of the chest bone. */
const SHOULDER = { x: 0.255, y: 0.217, z: 0.064 };
const UPPER = 0.184;
const LOWER = 0.183;

const smooth = (k: number) => {
  const c = k < 0 ? 0 : k > 1 ? 1 : k;
  return c * c * (3 - 2 * c);
};

/** Where a hand wants to be, `side` +1 for the one that holds things. False leaves that arm to the character. */
function reach(out: Vector3, pose: Pose, side: 1 | -1, t: number, full: boolean): boolean {
  const right = side > 0;
  // A fixed thing in the right mitten, as a lantern or a mug, keeps that arm busy.
  if (right && full) return false;
  switch (pose) {
    case 'carry':
      out.set(side * 0.19, 0.15, 0.4);
      return true;
    case 'cradle':
      out.set(0.2, 0.19, 0.36);
      return right;
    case 'cup': {
      // A sip every few seconds.
      const phase = t % 3.4;
      const sip = smooth((phase - 2) / 0.35) * smooth((3.2 - phase) / 0.35);
      out.set(0.24 - 0.17 * sip, 0.17 + 0.23 * sip, 0.37 + 0.03 * sip);
      return right;
    }
    case 'offer':
      out.set(side * 0.14, 0.22, 0.46);
      return true;
    case 'shovel': {
      // Push, lift, toss to the side and back.
      const k = (t % 1.2) / 1.2;
      const push = smooth(k / 0.4) * smooth((0.75 - k) / 0.2);
      const lift = smooth((k - 0.4) / 0.2) * smooth((1 - k) / 0.2);
      if (right) out.set(0.2 - 0.06 * lift, 0.2 + 0.08 * lift, 0.2 + 0.1 * push);
      else out.set(-0.03 - 0.14 * lift, 0.03 + 0.24 * lift, 0.34 + 0.12 * push);
      return true;
    }
    case 'rest':
      out.set(0.27, 0.2, 0.3);
      return right;
    case 'pole':
      out.set(-0.38, 0.19, 0.27);
      return !right;
    case 'reach':
      out.set(side * 0.16, 0.47 + 0.02 * Math.sin(t * 7), 0.3);
      return true;
    case 'knock':
      // Three raps, then a listen; the other arm keeps the parcel.
      if (right) out.set(0.2, 0.38, 0.38 + (t % 1.6 < 0.9 ? 0.08 * Math.max(0, Math.sin((t % 1.6) * 20)) : 0));
      else out.set(-0.24, 0.12, 0.3);
      return true;
    case 'clap':
      out.set(side * (0.04 + 0.11 * Math.abs(Math.sin(t * 8))), 0.27, 0.41);
      return true;
    case 'dance':
      if (right) out.set(0.16, 0.3 + 0.05 * Math.sin(t * 3.1), 0.42);
      else out.set(-0.46, 0.4 + 0.08 * Math.sin(t * 2.3), 0.16);
      return true;
    case 'tow':
      out.set(0.34, 0.03, -0.17);
      return right;
    case 'push':
      out.set(side * 0.18, -0.02, 0.41);
      return true;
    case 'hold':
      out.set(-0.27, 0.22, 0.34);
      return !right;
    case 'aim':
      // One mitten held up at something high.
      out.set(0.34, 0.5 + 0.015 * Math.sin(t * 3), 0.24);
      return right;
    case 'embraceR':
      // Round the back of whoever stands at that side; the other arm is left to itself.
      out.set(0.6, 0.2, -0.08);
      return right;
    case 'embraceL':
      out.set(-0.6, 0.2, -0.08);
      return !right;
    case 'pour':
      // The pot high in one mitten, the mug under its spout in the other.
      // The sellers' work is held high, to be seen over the goods on the counter.
      if (right) out.set(0.24, 0.46 + 0.025 * Math.sin(t * 2.2), 0.36);
      else out.set(-0.16, 0.28, 0.42);
      return true;
    case 'wrap':
      // One holds, the other goes round and round with the ribbon.
      if (right) out.set(0.16 + 0.06 * Math.cos(t * 3.4), 0.36 + 0.07 * Math.sin(t * 3.4), 0.4);
      else out.set(-0.18, 0.31, 0.39);
      return true;
    case 'sort': {
      // From the one side over to the other and back, with a little lift on the way.
      const k = 0.5 - 0.5 * Math.cos(t * 2.4);
      if (right) out.set(0.38 - 0.42 * k, 0.32 + 0.18 * Math.sin(k * Math.PI), 0.41);
      else out.set(-0.26, 0.3, 0.38);
      return true;
    }
    case 'dip':
      out.set(side * 0.24, 0.45 + 0.09 * Math.sin(t * 1.5), 0.4);
      return true;
    case 'knit':
      out.set(side * (0.11 + 0.015 * Math.sin(t * 9 + side)), 0.35 + 0.022 * Math.sin(t * 9 + side * 1.6), 0.4);
      return true;
    case 'hail':
      // A big slow wave with one mitten; the other stays on the pole.
      if (right) out.set(0.42 + 0.1 * Math.sin(t * 6), 0.48 + 0.03 * Math.cos(t * 12), 0.14);
      else out.set(-0.05, 0.2, 0.4);
      return true;
    case 'grip':
      out.set(side * 0.06, 0.2 + side * 0.04, 0.4);
      return true;
    case 'balance':
      // Arms wide and going, on skates that have their own ideas.
      out.set(side * 0.56, 0.3 + 0.13 * Math.sin(t * 6.5 + side * 1.7), 0.1);
      return true;
    case 'handR':
      // Held out low to whoever skates at that side; the other arm swings free.
      out.set(0.54, 0.07, 0.03);
      return right;
    case 'handL':
      out.set(-0.54, 0.07, 0.03);
      return !right;
    case 'free':
      return false;
  }
}

class Arm {
  /** The mitten's place, eased, in the chest's frame. */
  readonly at = new Vector3();
  private weight = 0;
  private readonly goal = new Vector3();
  private readonly shoulder: Vector3;
  private started = false;

  constructor(private readonly upper: Object3D, private readonly elbow: Object3D, readonly hand: Object3D, private readonly side: 1 | -1) {
    this.shoulder = new Vector3(side * SHOULDER.x, SHOULDER.y, SHOULDER.z);
    this.at.set(side * 0.45, 0, 0.14);
  }

  apply(pose: Pose | null, t: number, dt: number, full: boolean): void {
    const wanted = pose !== null && reach(this.goal, pose, this.side, t, full);
    // The first pose is taken up at once, so that a still picture already shows it.
    const blend = this.started && dt > 0 ? 1 - Math.exp(-11 * dt) : 1;
    this.started = true;
    this.weight += ((wanted ? 1 : 0) - this.weight) * blend;
    if (wanted) this.at.lerp(this.goal, blend);
    if (this.weight < 0.01) return;

    dir.copy(this.at).sub(this.shoulder);
    const length = Math.min(Math.max(dir.length(), 0.08), UPPER + LOWER - 0.004);
    dir.normalize();
    const along = (UPPER * UPPER - LOWER * LOWER + length * length) / (2 * length);
    // The elbow goes out, down and a little back.
    bend.set(this.side * 0.86, -0.7, -0.31);
    bend.addScaledVector(dir, -bend.dot(dir)).normalize().multiplyScalar(Math.sqrt(UPPER * UPPER - along * along));
    bend.addScaledVector(dir, along);
    dir.multiplyScalar(length).sub(bend).normalize();
    axis.set(this.side, 0, 0);
    first.setFromUnitVectors(axis, bend.normalize());
    second.setFromUnitVectors(axis, dir);
    second.premultiply(undo.copy(first).invert());
    this.upper.quaternion.slerp(first, this.weight);
    this.elbow.quaternion.slerp(second, this.weight);
    this.upper.scale.lerp(one, this.weight);
  }
}

const dir = new Vector3();
const bend = new Vector3();
const axis = new Vector3();
const first = new Quaternion();
const second = new Quaternion();
const undo = new Quaternion();
const one = new Vector3(1, 1, 1);

export interface Arms {
  readonly chest: Object3D;
  /** The arm that throws, and the arm that holds. */
  readonly left: Arm;
  readonly right: Arm;
  /** `full` when the model already has something fixed in its right mitten. */
  apply(pose: Pose | null, t: number, dt: number, full: boolean): void;
}

/** The bone with a shoulder on either side. Pip's model does not say which it is, as the townsfolk's do. */
function searchChest(root: Object3D): Object3D | undefined {
  const shoulder = (bone: Object3D, side: number) =>
    bone.children.some((child) => Math.abs(child.position.x - side * SHOULDER.x) < 1e-3 && Math.abs(child.position.y - SHOULDER.y) < 1e-3);
  let found: Object3D | undefined;
  root.traverse((node) => {
    if (!found && shoulder(node, -1) && shoulder(node, 1)) found = node;
  });
  return found;
}

/** The arms of one snowfolk model, or null should it not be built the way this expects. */
export function findArms(root: Object3D): Arms | null {
  const chest = (snowfolkImpactBone(root, false) as Bone | undefined) ?? searchChest(root);
  if (!chest) return null;
  const at = (side: 1 | -1) =>
    chest.children.find((bone) => Math.abs(bone.position.x - side * SHOULDER.x) < 1e-3 && Math.abs(bone.position.y - SHOULDER.y) < 1e-3);
  const make = (side: 1 | -1) => {
    const upper = at(side);
    const elbow = upper?.children[0];
    const hand = elbow?.children[0];
    return upper && elbow && hand ? new Arm(upper, elbow, hand, side) : null;
  };
  const left = make(-1);
  const right = make(1);
  if (!left || !right) return null;
  return {
    chest,
    left,
    right,
    apply(pose, t, dt, full) {
      left.apply(pose, t, dt, full);
      right.apply(pose, t, dt, full);
    },
  };
}
