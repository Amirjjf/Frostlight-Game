import { Color } from 'three';
import type { SnowfolkLook } from '../contracts';
import { createRandom } from '../core/random';
import { anchor, link, links, lower, pom, shoulder, sides, upper, type Rig } from './rig';
import { abs, cos, Finish, Sculpt, sin, sqrt, tau } from './sculpt';

const gold = '#ffbd38';
const cream = '#fff0c8';
const square = (x: number) => Math.sign(x) * sqrt(abs(x));

export function hat(g: Sculpt, r: Rig, look: SnowfolkLook) {
  const shape = look.hat;
  if (shape === 'none') return;
  const dye = look.hatColor;
  if (shape === 'earmuffs') {
    for (const s of sides) {
      g.pebble(r.hat, dye, Finish.Fluff, [s * 0.329, 0.94, 0], [0.058, 0.118, 0.104], g.small ? 14 : 26, 0.064);
    }
    const band: [number, number, number][] = [];
    for (let i = 0; i <= 20; i++) band.push([0.334 * cos(i * Math.PI / 20), 0.94 + 0.268 * sin(i * Math.PI / 20), 0]);
    g.tube(r.hat, dye, Finish.Yarn, band, 0.021);
    return;
  }
  const tall = shape === 'tophat', floppy = shape === 'pompom' || shape === 'bonnet';
  const poof = shape === 'baker', flat = shape === 'beret' || shape === 'postal';
  const n = g.small ? 36 : 108;
  const brim = tall ? 0.377 : 0.323;
  const slope = tall ? -0.035 : 0.083;
  const accent = new Color(look.wrapAccent);
  g.rings(r.hat, dye, Finish.Yarn, n, g.small ? 10 : 24, (p, a, t) => {
    const b = t * Math.PI / 2;
    const width = tall ? 0.257 * (1 + t * 0.095) * Math.min(1, (1 - t) * 15)
      : 0.31 * cos(b) * (1 + (poof ? 0.38 : flat ? 0.2 : 0.019) * sin(t * 5));
    const ribs = sin(a * (poof ? 10 : 7) + t * 2.8);
    const rad = width * (1 + (poof ? 0.085 : 0.021) * ribs);
    const x = rad * sin(a) - (floppy ? 0.16 : flat ? -0.058 : 0.017) * t;
    const h = tall ? 0.297 * t : (flat ? 0.151 : poof ? 0.241 : 0.223) * sin(b);
    p.set(x, 1.069 + slope * x + h, 0.022 + rad * cos(a) * 0.954 - 0.052 * t);
    p.u *= 1.875;
    p.v = t * 0.33;
    p.tint.multiplyScalar(0.9 + 0.091 * ribs + 0.12 * t);
    if (tall && t < 0.28) p.tint.lerp(accent, 0.82);
  });
  g.rings(r.hat, dye, Finish.Yarn, g.small ? 48 : 160, g.small ? 8 : 16, (p, a, t) => {
    const b = tau * t;
    const ridge = cos(a * 40);
    const rad = (tall ? 0.314 + 0.093 * cos(b) : brim + 0.032 * cos(b) - 0.014 * sin(b)) + 0.004 * ridge;
    const x = rad * sin(a);
    p.set(x, 1.11 + slope * x + (tall ? 0.018 : 0.049) * sin(b) + 0.005 * sin(a * 3),
      0.022 + rad * cos(a) * 0.928 + (shape === 'postal' ? 0.102 * Math.max(0, cos(a)) ** 4 : 0));
    p.u *= 2.1875;
    p.v *= 0.265;
    p.tint.multiplyScalar(1.16 + 0.34 * ridge);
  }, true);
  if (floppy) {
    // A little six-point embroidery stitched into the folded cuff.
    const angle = -0.71;
    function stitch(u: number, v: number): [number, number, number] {
      const a = angle + u / 0.35;
      const d = 0.359 - 0.22 * v - v * v * 8;
      return [d * sin(a), 1.105 + slope * d * sin(a) + v, 0.022 + d * cos(a) * 0.928];
    }
    for (let i = 0; i < 6; i++) {
      const a = tau * i / 6 + 0.12;
      const x = sin(a), y = cos(a);
      g.tube(r.hat, cream, Finish.Yarn, [stitch(0, 0), stitch(0.019 * x, 0.019 * y),
        stitch(0.034 * x, 0.034 * y)], [0.003, 0.0033, 0.0015], 5);
      for (const s of sides) {
        g.tube(r.hat, cream, Finish.Yarn, [stitch(0.017 * x, 0.017 * y),
          stitch(0.025 * x + 0.01 * y * s, 0.025 * y - 0.01 * x * s)], [0.0028, 0.001], 5);
      }
    }
    g.pebble(r.hat, gold, Finish.Brass, stitch(0, 0), [0.007, 0.007, 0.007], 7);
    const rnd = createRandom(25)('wool');
    g.pebble(r.puff, gold, Finish.Fluff, pom, [0.092, 0.089, 0.09], g.small ? 15 : 30, 0.055);
    for (let i = 0; i < (g.small ? 18 : 80); i++) {
      const a = i * 2.4, y = 2 * rnd() - 1, d = sqrt(1 - y * y);
      const size = 0.018 + rnd() * 0.008;
      g.pebble(r.puff, i % 4 ? gold : '#ffd76b', Finish.Fluff,
        [pom[0] + 0.075 * d * sin(a), pom[1] + y * 0.075, pom[2] + 0.075 * d * cos(a)],
        [size, size * 1.13, size], g.small ? 5 : 7, 0.064);
    }
    if (!g.small) {
      // Short clumps of flyaway wool break the silhouette in close-ups.
      for (let i = 0; i < 490; i++) {
        const a = i * 2.4, y = 2 * rnd() - 1, d = sqrt(1 - y * y);
        const x = d * sin(a), z = d * cos(a);
        const len = 0.093 + rnd() * 0.01;
        g.tube(r.puff, i % 4 === 1 ? '#ffe89b' : gold, Finish.Fluff, [
          [pom[0] + x * 0.082, pom[1] + y * 0.082, pom[2] + z * 0.082],
          [pom[0] + x * len + 0.008 * z, pom[1] + y * len, pom[2] + z * len - 0.008 * x],
        ], [0.004, 0.0008], 3);
      }
    }
    if (shape === 'bonnet') {
      for (const s of sides) g.pebble(r.hat, dye, Finish.Yarn, [s * 0.315, 0.973, 0.012], [0.047, 0.15, 0.1]);
    }
  } else if (flat) {
    g.pebble(r.hat, gold, Finish.Brass, [0.043, 1.221, -0.023], [0.031, 0.024, 0.03]);
  }
}

export function scarf(g: Sculpt, r: Rig, look: SnowfolkLook) {
  const shawl = look.wrap === 'shawl';
  const dye = look.wrapColor, accent = new Color(look.wrapAccent);
  for (let i = 0; i < 2; i++) {
    g.rings(r.chest, dye, Finish.Yarn, g.small ? 38 : 88, g.small ? 10 : 22, (p, a, t) => {
      const b = tau * t;
      const rad = 0.288 - 0.014 * i + 0.079 * cos(b) - 0.017 * sin(b)
        + 0.006 * sin(4 * a + i) + (shawl ? 0.042 : 0);
      const x = rad * sin(a);
      const y = 0.638 + 0.052 * i + (i ? -0.12 : 0.13) * x + 0.009 * sin(2 * a + 1.8);
      p.set(x, y + (shawl ? 0.111 : 0.056) * sin(b) - (shawl ? 0.107 : 0),
        0.023 + rad * cos(a) * 0.96);
      p.u *= 2.1875;
      p.v = 0.46 * t;
      if ((!i && sin(b) < -0.18 && sin(b) > -0.86) || (i && sin(b) > 0.67)) p.tint.lerp(accent, 0.93);
      p.tint.multiplyScalar(0.92 + 0.08 * cos(b));
    }, true);
  }
  if (shawl) return;
  g.pebble(r.chest, dye, Finish.Yarn, anchor, [0.106, 0.083, 0.097], g.small ? 12 : 22, 0.054, -0.45);
  // Tail is bound straight down. Each section follows its two closest
  // Verlet nodes so the material stays attached during a sharp turn.
  g.rings(r.tail[0], dye, Finish.Yarn, g.small ? 10 : 20, links * 6, (p, a, t, j) => {
    const f = (1 - t) * links, i = Math.min(links - 1, Math.floor(f));
    const scale = j === 0 || j === links * 6 ? 0.01 : 1;
    const u = square(sin(a));
    const across = u * 0.083 * scale, depth = (square(cos(a)) * 0.024 + 0.009 * sin(u * 4)) * scale;
    p.set(anchor[0] + across * 0.73 - depth * 0.684, anchor[1] - link * f,
      anchor[2] + across * 0.684 + depth * 0.73);
    p.u *= 0.39;
    p.v *= link * links;
    p.joint = [r.tail[i], r.tail[i + 1], f - i];
    if ((j >= 3 && j <= 5) || (j >= 8 && j <= 9) || (j >= 29 && j <= 30)) p.tint.copy(accent);
  });
  for (let i = -4; i <= 4; i++) {
    const x = anchor[0] + 0.013 * i, z = anchor[2] + 0.012 * i, y = anchor[1] - links * link;
    g.tube(r.tail[links], i % 2 ? dye : accent, Finish.Yarn, [
      [x, y + 0.027, z], [x, y, z], [x + 0.004 * i, y - 0.041 + sin(i) * 0.007, z - 0.007],
      [x + 0.004 * i, y - 0.05 + sin(i) * 0.007, z - 0.006],
    ], [0.008, 0.009, 0.008, 0.001]);
  }
}

export function mittens(g: Sculpt, r: Rig, look: SnowfolkLook) {
  for (let i = 0; i < 2; i++) {
    const { arm, elbow, hand } = r.arms[i], s = sides[i];
    const x = shoulder + upper, h = x + lower;
    const bark = '#884431', dye = look.mittenColor;
    g.tube(arm, bark, Finish.Bark, [[0.232 * s, 0.531, 0.069], [0.34 * s, 0.519, 0.073],
      [0.401 * s, 0.532, 0.061], [x * s, 0.527, 0.064]], [0.032, 0.025, 0.022, 0.021]);
    g.pebble(elbow, bark, Finish.Bark, [x * s, 0.527, 0.064], [0.025, 0.026, 0.023], g.small ? 7 : 12, 0.12);
    g.tube(elbow, bark, Finish.Bark, [[x * s, 0.527, 0.064], [(x + 0.08) * s, 0.535, 0.062],
      [h * s, 0.527, 0.064]], [0.022, 0.019, 0.016]);
    g.tube(elbow, bark, Finish.Bark, [[(x + 0.044) * s, 0.529, 0.063],
      [(x + 0.066) * s, 0.576, 0.073], [(x + 0.089) * s, 0.584, 0.076]], [0.013, 0.009, 0.005]);
    g.pebble(hand, dye, Finish.Yarn, [s * h, 0.527, 0.064], [0.101, 0.079, 0.063], g.small ? 12 : 24, 0.036, s * 0.14);
    g.pebble(hand, dye, Finish.Yarn, [s * (h - 0.078), 0.527, 0.064], [0.025, 0.056, 0.055], g.small ? 8 : 12);
    g.pebble(hand, dye, Finish.Yarn, [s * (h - 0.016), 0.601, 0.109], [0.048, 0.051, 0.039], g.small ? 9 : 18, 0.042, -s * 0.45);
    g.rings(hand, dye, Finish.Yarn, g.small ? 14 : 40, g.small ? 8 : 14, (p, a, t) => {
      const b = t * tau, rad = 0.059 + 0.013 * square(cos(b)) + 0.002 * cos(14 * a);
      p.set(s * (h - 0.078) + 0.025 * square(sin(b)), 0.527 - rad * sin(a), 0.064 + rad * cos(a));
      p.u *= 0.37;
      p.v *= 0.14;
      if (abs(sin(b)) < 0.5) p.tint.set(cream);
    }, true);
  }
}
