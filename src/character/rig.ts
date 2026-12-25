import { Bone, Skeleton } from 'three';
import type { Vec3 } from '../contracts';

export const sides = [-1, 1] as const;
export const shoulder = 0.255;
export const upper = 0.184;
export const lower = 0.183;
export const eyeX = 0.124;
export const eyeY = 0.933;
export const eyeZ = 0.306;
export const pom: Vec3 = [-0.166, 1.307, -0.035];
export const anchor: Vec3 = [0.238, 0.68, -0.193];
export const link = 0.085;
export const links = 7;

export function makeRig() {
  const bones: Bone[] = [];
  function joint(parent: number, x: number, y: number, z: number) {
    const b = new Bone();
    b.position.set(x, y, z);
    if (parent >= 0) bones[parent].add(b);
    return bones.push(b) - 1;
  }
  const base = joint(-1, 0, 0, 0);
  const crystal = joint(base, 0, 0, 0);
  const chest = joint(base, 0, 0.31, 0);
  const collar = joint(chest, 0, 0.35, 0);
  const head = joint(chest, 0, 0.425, 0.022);
  const hat = joint(head, 0, 0.33, 0);
  const puff = joint(hat, pom[0], pom[1] - 1.065, pom[2] - 0.022);
  const carrot = joint(head, 0, 0.144, 0.297);
  const face = sides.map(s => ({
    eye: joint(head, s * eyeX, eyeY - 0.735, eyeZ - 0.022),
    lid: joint(head, s * eyeX, eyeY - 0.735, eyeZ - 0.022),
    brow: joint(head, s * eyeX, 0.281, 0.262),
  }));
  const mouth = Array.from({ length: 7 }, () => joint(head, 0, 0.065, 0.291));
  const arms = sides.map(s => {
    const arm = joint(chest, s * shoulder, 0.217, 0.064);
    const elbow = joint(arm, s * upper, 0, 0);
    const hand = joint(elbow, s * lower, 0, 0);
    return { arm, elbow, hand };
  });
  const prop = joint(arms[1].hand, 0, 0, 0);
  const snowball = joint(arms[0].hand, -0.084, 0.064, 0.018);
  const tail = Array.from({ length: links + 1 }, (_, i) =>
    joint(chest, anchor[0], anchor[1] - 0.31 - i * link, anchor[2]));
  bones[base].updateMatrixWorld(true);
  const skeleton = new Skeleton(bones);
  return { bones, skeleton, base, crystal, chest, collar, head, hat, puff, carrot, face, mouth, arms, tail, prop, snowball };
}

export type Rig = ReturnType<typeof makeRig>;
