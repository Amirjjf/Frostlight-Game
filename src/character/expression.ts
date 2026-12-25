import type { Mood } from '../contracts';
import { eyeY, sides, type Rig } from './rig';
import { abs, sin, soften } from './sculpt';

export class Expression {
  mood: Mood = 'neutral';
  joy = 0;
  sad = 0;
  surprise = 0;
  curious = 0;

  update(r: Rig, blend: number, t: number, talk: number, cheer: number, squint: number, heat: number) {
    this.joy += (Math.max(cheer, this.mood === 'happy' ? 1 : 0) - this.joy) * blend;
    this.sad += ((this.mood === 'sad' ? 1 : 0) - this.sad) * blend;
    this.surprise += ((this.mood === 'surprised' ? 1 : 0) - this.surprise) * blend;
    this.curious += ((this.mood === 'curious' ? 1 : 0) - this.curious) * blend;
    const { surprise, curious } = this;
    const worry = soften((heat - 0.77) / 0.23);
    const cosy = soften(heat / 0.58) * (1 - worry);
    const joy = Math.max(this.joy, cosy * 0.85);
    const sad = Math.max(this.sad, worry * 0.62);
    squint = Math.max(squint, 0.92 * cosy);
    const cycle = t % 9.7;
    const blink = 1 - soften((Math.min(abs(cycle - 2.45), abs(cycle - 6.93), abs(cycle - 7.24)) - 0.026) / 0.089);
    for (let i = 0; i < 2; i++) {
      const s = sides[i], feature = r.face[i];
      const eye = r.bones[feature.eye], brow = r.bones[feature.brow];
      const lift = 0.009 * surprise - 0.005 * joy + 0.012 * sad + 0.011 * s * curious + 0.003 * s * sin(t * 2.6);
      brow.position.y = 0.281 + lift;
      brow.position.z = 0.262 - lift * 0.59;
      brow.rotation.z = -s * (0.13 + sad * 0.39 - joy * 0.19) + curious * 0.18;
      eye.scale.y = (1 - 0.977 * blink) * (1 + surprise * 0.15 - joy * 0.21 - sad * 0.09 - 0.34 * squint + s * 0.081 * curious);
      eye.scale.x = 1 + surprise * 0.13;
      eye.position.y = eyeY - 0.735 + joy * 0.006 - sad * 0.005 - blink * 0.008;
      eye.rotation.z = -s * sad * 0.2;
      const lid = r.bones[feature.lid];
      lid.position.copy(eye.position);
      lid.position.z = 0.284 + blink * 0.004;
      lid.scale.set(eye.scale.x, eye.scale.y + 0.236 * blink, 1);
      lid.rotation.z = eye.rotation.z;
      eye.position.z = 0.284 - blink * 0.053;
    }
    r.bones[r.carrot].rotation.x = 0.14 * this.sad - 0.075 * surprise - 0.09 * this.joy + talk * 0.072 + 0.29 * heat;
    for (let i = 0; i < 7; i++) {
      const b = r.bones[r.mouth[i]];
      const u = (i - 3) / 3;
      const smile = 0.033 + joy * 0.016 - sad * 0.057 - curious * 0.017 + worry * 0.016;
      const x = u * (0.097 + joy * 0.017 - 0.026 * sad) * (1 - surprise) + surprise * 0.024 * sin(i * 0.898);
      const y = 0.797 + (u * u * smile + sad * 0.021 + u * curious * 0.013 + talk * (u * u - 1) * 0.014) * (1 - surprise)
        + surprise * (0.012 + 0.019 * Math.cos(i * 0.898));
      b.position.set(x, y - 0.735, 0.296 + (y - 0.8) * 0.48 - x * x * 1.64);
      b.scale.setScalar(1 - surprise * 0.23 + 0.08 * joy);
    }
  }
}
