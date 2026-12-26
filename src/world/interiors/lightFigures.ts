import type { Point2 } from '../kit/shapes';
import { SPARK } from '../palette';
import type { Room } from './room';

type Figure = 'deer' | 'sleigh' | 'snowman' | 'cane' | 'star';

/** Bent strands hung flat against the plaster, with the origin at the feet. */
export function figure(r: Room, name: Figure, x: number, y: number, z: number, h: number): void {
  const white = SPARK.white, red = SPARK.ruby;
  const ice = r.festive ? SPARK.cool : white, trim = r.festive ? SPARK.green : red;
  const step = 0.036, radius = h * 0.014;
  function line(color: string, ...points: Point2[]) {
    let next = 0;
    for (let i = 1; i < points.length; i++) {
      const [a, b] = points[i - 1], dx = points[i][0] - a, dy = points[i][1] - b;
      const d = Math.hypot(dx, dy);
      for (; next < d; next += step) r.spark(x + h * (a + dx * next / d), y + h * (b + dy * next / d), z, color, radius);
      next -= d;
    }
  }
  function circle(cx: number, cy: number, q: number) {
    line(ice, ...Array.from({ length: 33 }, (_, i): Point2 =>
      [cx + q * Math.cos(i * Math.PI / 16), cy + q * Math.sin(i * Math.PI / 16)]));
  }

  switch (name) {
    case 'deer':
      line(white, [-.44,.52], [-.3,.46], [.07,.5], [.22,.74], [.34,.77], [.52,.68], [.48,.6],
        [.33,.61], [.24,.35], [.1,.27], [-.12,.25], [-.3,.3], [-.44,.52]);
      line(white, [-.25,.34], [-.32,.19], [-.48,.06], [-.44,.03], [-.23,.13], [-.14,.26]);
      line(white, [-.12,.25], [-.09,.12], [-.23,.02]);
      line(white, [.09,.29], [.25,.12], [.32,.01], [.38,.02], [.32,.15], [.2,.33]);
      line(white, [.22,.35], [.46,.28], [.43,.13]);
      line(white, [.25,.75], [.09,.84], [.04,.99]);
      line(white, [.12,.82], [-.03,.86], [-.08,.94]);
      line(white, [.3,.76], [.28,.91], [.22,1]);
      line(white, [.28,.87], [.39,.98]);
      line(red, [.16,.6], [.29,.51]);
      r.spark(x + h * .53, y + h * .665, z, red, radius * 2.4);
      break;
    case 'sleigh':
      line(red, [-.51,.71], [-.39,.7], [-.21,.47], [.14,.43], [.34,.49], [.45,.65],
        [.41,.33], [.29,.21], [-.32,.21], [-.43,.32], [-.51,.71]);
      line(white, [-.54,.06], [.36,.06], [.53,.13], [.57,.24], [.5,.29], [.45,.23]);
      for (const a of [-.26,.23]) line(white, [a,.21], [a - .05,.06]);
      line(trim, [-.27,.55], [-.27,.8], [.02,.8], [.02,.49]);
      line(white, [-.12,.48], [-.12,.82], [-.24,.94], [-.17,.98], [-.12,.82], [-.02,.96], [.03,.9], [-.12,.82]);
      break;
    case 'snowman':
      circle(0,.24,.23);
      circle(0,.64,.17);
      line(red, [-.2,.48], [.21,.48], [.16,.42], [.28,.28]);
      line(trim, [-.25,.78], [.25,.78]);
      line(trim, [-.14,.78], [-.16,.98], [.16,.98], [.14,.78]);
      for (const sign of [-1,1]) {
        line(white, [sign * .19,.37], [sign * .42,.56]);
        line(white, [sign * .34,.49], [sign * .34,.6]);
        r.spark(x + sign * .062 * h, y + .69 * h, z, white, radius);
      }
      for (const a of [.14,.24,.34,.61]) r.spark(x, y + a * h, z, red, radius * 1.4);
      break;
    case 'cane':
      for (let i = 0; i < 32; i++) {
        const a = (i - 22) * Math.PI / 9;
        const u = i < 22 ? .14 : .14 * Math.cos(a), v = i < 22 ? i * .038 : .836 + .14 * Math.sin(a);
        r.spark(x + Math.sign(x) * h * (u + .12 - .24 * v), y + h * v, z, i % 6 < 3 ? red : white, radius * 1.52);
      }
      break;
    case 'star':
      line(white, ...Array.from({ length: 11 }, (_, i): Point2 => {
        const q = i % 2 ? .22 : .5;
        return [q * Math.sin(i * Math.PI / 5), .5 + q * Math.cos(i * Math.PI / 5)];
      }));
  }
}

/** A procession above the railway, leaving the moving carriages in front. */
export function procession(r: Room, y: number): void {
  const order: Figure[] = ['cane', 'snowman', 'star', 'sleigh', 'deer', 'deer', 'star', 'snowman', 'cane'];
  order.forEach((name, i) => {
    const h = name === 'star' ? .33 : .56;
    figure(r, name, (i - 4) * .74, y + (.56 - h) / 2, .125, h);
  });
}
