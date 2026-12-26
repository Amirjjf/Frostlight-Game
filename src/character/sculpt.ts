import { BufferGeometry, Color, Float32BufferAttribute, Uint16BufferAttribute, Vector3 } from 'three';
import type { Vec3 } from '../contracts';

export const enum Finish { Snow, Yarn, Bark, Coal, Glass, Glint, Carrot, Fluff, Brass, Glow, Felt }
export type Joint = number | [a: number, b: number, blend: number];
export type Dye = string | Color;
export const tau = 2 * Math.PI;
export const { sin, cos, sqrt, abs, exp, pow } = Math;
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const soften = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));

class Sample extends Vector3 {
  tint = new Color();
  u = 0;
  v = 0;
  joint: Joint = 0;
}

// A surface is a stack of cross sections. Duplicate the UV seam but weld
// the normals, including the seam on a closed profile (e.g. a folded cuff).
export class Sculpt {
  private xyz: number[] = [];
  private rgb: number[] = [];
  private uv: number[] = [];
  private finish: number[] = [];
  private bones: number[] = [];
  private weights: number[] = [];
  private indices: number[] = [];
  private seams: number[] = [];

  constructor(readonly small: boolean) {}

  rings(joint: Joint, colour: Dye, kind: Finish, sides: number, steps: number,
    sample: (p: Sample, a: number, t: number, row: number) => void, loop = false,
    poles: 'none' | 'tip' | 'both' = 'none') {
    const p = new Sample();
    const start = this.finish.length;
    const stride = sides + 1;
    const dye = new Color(colour);
    for (let j = 0; j <= steps; j++) {
      for (let i = 0; i <= sides; i++) {
        const k = this.finish.length;
        p.tint.copy(dye);
        p.joint = joint;
        p.u = i / sides;
        p.v = j / steps;
        sample(p, tau * (p.u - 0.5), p.v, j);
        this.xyz.push(p.x, p.y, p.z);
        this.rgb.push(p.tint.r, p.tint.g, p.tint.b);
        this.uv.push(p.u, p.v);
        this.finish.push(kind);
        if (typeof p.joint === 'number') {
          this.bones.push(p.joint, 0, 0, 0);
          this.weights.push(1, 0, 0, 0);
        } else {
          const [a, b, weight] = p.joint;
          this.bones.push(a, b, 0, 0);
          this.weights.push(1 - weight, weight, 0, 0);
        }
        if (i && j) {
          // A pole is a fan. Keep the seam UVs but omit the collapsed
          // triangle from each quad along a closed end.
          if (poles !== 'both' || j > 1) this.indices.push(k - stride - 1, k - stride, k);
          if (poles === 'none' || j < steps) this.indices.push(k - stride - 1, k, k - 1);
        }
        if (i === sides) this.seams.push(k - sides, k);
        if (loop && j === steps) this.seams.push(start + i, k);
      }
    }
  }

  pebble(joint: Joint, dye: Dye, kind: Finish, centre: Vec3, radii: Vec3,
    sides = this.small ? 8 : 16, irregular = 0.035, roll = 0, yaw = 0) {
    const [rx, ry, rz] = radii;
    this.rings(joint, dye, kind, sides, Math.ceil(sides * 0.63), (p, a, t) => {
      const b = (t - 0.5) * Math.PI;
      const r = 1 + irregular * (sin(3 * a + b) * cos(b) + 0.56 * sin(6 * b - a) * cos(b));
      const x = rx * sin(a) * cos(b) * r, y = ry * sin(b) * r, z = rz * cos(a) * cos(b) * r;
      const u = x * cos(roll) - y * sin(roll);
      p.set(centre[0] + u * cos(yaw) + z * sin(yaw), centre[1] + x * sin(roll) + y * cos(roll),
        centre[2] + z * cos(yaw) - u * sin(yaw));
      p.u *= tau * rx;
      p.v *= Math.PI * ry;
    }, false, 'both');
  }

  tube(joint: Joint, dye: Dye, kind: Finish, path: Vec3[], radius: number | number[],
    sides = this.small ? 6 : 10) {
    const n = new Vector3(), right = new Vector3(), forward = new Vector3();
    const up = new Vector3(0, 1, 0);
    const length = path.length - 1;
    let v = 0;
    this.rings(joint, dye, kind, sides, length, (p, a, _t, j) => {
      if (p.u === 0) {
        const prev = path[Math.max(0, j - 1)];
        n.fromArray(path[Math.min(j + 1, length)]).sub(p.fromArray(prev)).normalize();
        if (!j) {
          if (abs(n.y) > 0.9) up.set(0, 0, 1);
          right.crossVectors(n, up).normalize();
        }
        forward.crossVectors(right, n).normalize();
        right.crossVectors(n, forward).normalize();
        v += p.fromArray(path[j]).distanceTo(up.fromArray(prev));
      }
      const r = typeof radius === 'number' ? radius : radius[j];
      p.fromArray(path[j]).addScaledVector(right, sin(a) * r).addScaledVector(forward, cos(a) * r);
      p.u *= tau * r;
      p.v = v;
    }, false, typeof radius !== 'number' && radius[length] === 0 ? 'tip' : 'none');
  }

  build() {
    const g = new BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position', new Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('color', new Float32BufferAttribute(this.rgb, 3));
    g.setAttribute('uv', new Float32BufferAttribute(this.uv, 2));
    g.setAttribute('finish', new Float32BufferAttribute(this.finish, 1));
    g.setAttribute('skinIndex', new Uint16BufferAttribute(this.bones, 4));
    g.setAttribute('skinWeight', new Float32BufferAttribute(this.weights, 4));
    g.computeVertexNormals();
    const n = g.getAttribute('normal');
    const v = new Vector3(), w = new Vector3();
    for (let i = 0; i < this.seams.length; i += 2) {
      const a = this.seams[i], b = this.seams[i + 1];
      v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
    return g;
  }
}
