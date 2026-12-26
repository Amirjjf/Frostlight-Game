import type { SnowfolkLook, Vec3 } from '../contracts';
import { lower, shoulder, upper, type Rig } from './rig';
import { abs, cos, Finish, Sculpt, sin, sqrt, tau } from './sculpt';
import { scarf } from './wool';

export function wrap(g: Sculpt, r: Rig, look: SnowfolkLook) {
  const colour = look.wrapColor, trim = look.wrapAccent;
  if (look.wrap === 'bowtie') {
    for (const s of [-1, 1]) {
      g.pebble(r.chest, colour, Finish.Yarn, [s * 0.079, 0.658, 0.272], [0.09, 0.061, 0.035], 14, 0.054, s * 0.25, s * 0.29);
      g.pebble(r.chest, trim, Finish.Yarn, [s * 0.127, 0.67, 0.266], [0.015, 0.058, 0.033], 10, 0.046, -s * 0.14);
    }
    g.pebble(r.chest, trim, Finish.Yarn, [0, 0.661, 0.305], [0.046, 0.043, 0.038], 12);
  } else if (look.wrap === 'apron') {
    // Bib broadens over the belly, with a folded hem and a contrast sash.
    const hem = [0.421, 0.434, 0.445, 0.451, 0.454, 0.45, 0.434, 0.416, 0.387, 0.365, 0.359, 0.346, 0.328, 0.308, 0.281];
    g.rings(r.chest, colour, Finish.Yarn, 44, hem.length - 1, (p, a, t, j) => {
      const curve = hem[j] + 0.006 * cos(a * 9);
      const w = 1.055 - t * 0.53;
      const theta = w * sin(a);
      const d = curve + 0.008 * cos(a);
      p.set(d * sin(theta), 0.088 + 0.586 * t + 0.014 * sin(4 * a) * (1 - t), 0.017 + d * cos(theta) * 0.93);
      p.u *= 1.92;
      p.v *= 0.586;
      if (j === 1 || j === 2 || j >= 13 || abs(sin(a)) > 0.98) p.tint.set(trim);
      p.joint = [r.base, r.chest, Math.min(1, t * 1.51)];
    });
    g.rings(r.chest, trim, Finish.Yarn, 32, 8, (p, a, t) => {
      // The tie goes under the apron at both sides of the bib.
      const d = 0.328 + 0.019 * cos(t * tau);
      p.set(d * sin(a), 0.48 + 0.022 * sin(t * tau), 0.014 + d * 0.935 * cos(a));
      p.u *= 2.2;
      p.v *= 0.16;
    }, true);
  } else if (look.wrap !== 'none') scarf(g, r, look);
}

const brass = '#db9945', wood = '#975032', iron = '#627489';
const rounded = (x: number) => Math.sign(x) * sqrt(sqrt(abs(x)));

export function carry(g: Sculpt, r: Rig, prop: SnowfolkLook['prop']) {
  if (!prop) return;
  // Put the mug handle through the mitten, leaving the other side free
  // for the second hand to cup the cocoa.
  const x = shoulder + upper + lower - (prop === 'mug' ? 0.118 : 0), y = 0.527, z = 0.064;
  const at = (u: number, v: number, w = 0): Vec3 => [x + u, y + v, z + w];
  function sweep(dye: string, a: Vec3, b: Vec3, rad: number, end = rad) {
    const start: Vec3 = [a[0], a[1] - 0.001, a[2] - 0.001];
    const stop: Vec3 = [b[0], b[1] + 0.001, b[2] + 0.001];
    g.tube(r.prop, dye, dye === wood ? Finish.Bark : Finish.Brass, [start, a, b, stop], [0.001, rad, end, 0.001], 9);
  }
  function block(dye: string, u: number, v: number, w: number, rx: number, ry: number, rz: number, kind = Finish.Brass) {
    g.rings(r.prop, dye, kind, 12, 8, (p, a, t) => {
      const b = (t - 0.5) * Math.PI;
      p.set(x + u + rx * rounded(sin(a) * cos(b)), y + v + ry * rounded(sin(b)), z + w + rz * rounded(cos(a) * cos(b)));
    });
  }
  if (prop === 'parcel') {
    block('#28745a', 0, 0, 0.151, 0.121, 0.092, 0.096);
    block(brass, 0, 0, 0.151, 0.022, 0.095, 0.101);
    block(brass, 0, 0, 0.151, 0.125, 0.021, 0.102);
    for (const s of [-1, 1]) g.pebble(r.prop, brass, Finish.Yarn, at(0.034 * s, 0.105, 0.15), [0.043, 0.02, 0.024], 9, 0.08, s * 0.39);
  } else if (prop === 'lantern' || prop === 'basket') {
    const basket = prop === 'basket';
    const width = basket ? 0.148 : 0.083;
    const handle: Vec3[] = [];
    for (let i = 0; i <= 12; i++) handle.push(at(width * cos(Math.PI * i / 12), -0.162 + 0.19 * sin(Math.PI * i / 12)));
    g.tube(r.prop, basket ? wood : brass, Finish.Brass, handle, 0.012, 7);
    if (basket) {
      sweep(wood, at(0, -0.286), at(0, -0.147), 0.11, 0.159);
      for (let i = 0; i < 3; i++) {
        const h = -0.25 + 0.049 * i;
        sweep(brass, at(0, h), at(0, h + 0.013), 0.133 + 0.017 * i);
        g.pebble(r.prop, '#dc5537', Finish.Coal, at((i - 1) * 0.079, -0.141, sin(i * 3.9) * 0.059), [0.053, 0.051, 0.05], 9);
      }
    } else {
      // One turn of the square glazing. A unit of U spans one pane.
      g.rings(r.prop, '#ffc65a', Finish.Glow, 4, 1, (p, a, t) => {
        p.set(x + 0.092 * sin(a + Math.PI / 4), y - 0.336 + 0.17 * t, z + 0.092 * cos(a + Math.PI / 4));
        p.u *= 4;
      });
      const shade = '#8d5129';
      const profile = [
        [0, -0.375], [0.092, -0.375], [0.103, -0.364], [0.104, -0.353],
        [0.111, -0.348], [0.111, -0.339], [0.101, -0.33], [0, -0.33],
        [0, -0.17], [0.113, -0.17], [0.122, -0.165], [0.122, -0.155],
        [0.11, -0.151], [0.057, -0.103], [0.029, -0.1], [0, -0.1],
      ];
      g.rings(r.prop, shade, Finish.Brass, 12, profile.length - 1, (p, a, _t, j) => {
        const [radius, rise] = profile[j];
        p.set(x + radius * sin(a), y + rise, z + radius * cos(a));
        if (j === 4 || j === 5 || j === 10 || j === 11 || j === 13) p.tint.set(brass);
        else if (j <= 3 || j === 9) p.tint.set(iron);
      });
      for (const s of [-1, 1]) for (const k of [-1, 1]) {
        g.tube(r.prop, shade, Finish.Brass, [at(s * 0.069, -0.34, k * 0.069), at(s * 0.069, -0.16, k * 0.069)], 0.013, 7);
      }
    }
  } else if (prop === 'mug') {
    sweep('#aa2632', at(0, -0.066, 0.026), at(0, 0.081, 0.026), 0.077, 0.086);
    sweep('#ffeecc', at(0, 0.077, 0.026), at(0, 0.093, 0.026), 0.089);
    g.pebble(r.prop, '#562b27', Finish.Coal, at(0, 0.093, 0.026), [0.074, 0.005, 0.074], 12);
    g.tube(r.prop, '#aa2632', Finish.Brass, [at(0.06, 0.065, 0.026), at(0.132, 0.058, 0.026),
      at(0.131, -0.036, 0.026), at(0.058, -0.042, 0.026)], 0.018);
  } else if (prop === 'telescope') {
    sweep(brass, at(0, -0.009, -0.126), at(0, 0.104, 0.384), 0.038, 0.084);
    sweep(iron, at(0, 0.091, 0.315), at(0, 0.109, 0.389), 0.092);
    sweep('#375395', at(0, 0.107, 0.389), at(0, 0.11, 0.395), 0.073);
  } else if (prop === 'wrench') {
    sweep(iron, at(0, -0.154), at(0, 0.199), 0.029);
    for (const s of [-1, 1]) g.tube(r.prop, iron, Finish.Brass,
      [at(0, 0.175), at(s * 0.063, 0.21), at(s * 0.059, 0.268), at(s * 0.044, 0.29)], [0.036, 0.031, 0.021, 0.004]);
  } else {
    sweep(wood, at(-0.027, -0.409), at(0.047, 0.59), 0.021);
    for (let i = -4; i <= 4; i++) sweep('#cc893f', at(i * 0.031 - 0.041, -0.544 + sin(i) * 0.012),
      at(i * 0.008 - 0.016, -0.315), 0.034, 0.016);
    sweep('#a82a32', at(-0.02, -0.384), at(-0.017, -0.344), 0.073, 0.062);
  }
}
