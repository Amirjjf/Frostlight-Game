import { CatmullRomCurve3, Vector3 } from 'three';
import { eyeX, eyeY, eyeZ, sides, type Rig } from './rig';
import { abs, clamp, cos, exp, Finish, Sculpt, sin, soften, sqrt } from './sculpt';

// Cross sections from sole to crown [radius, elevation, forward offset].
// One smooth spine through the skirt, belly, shoulders, chin and cheeks.
const contour = new CatmullRomCurve3([
  [0.001, -0.012, 0], [0.23, -0.012, 0], [0.284, -0.004, 0], [0.319, 0.016, 0],
  [0.348, 0.042, 0], [0.397, 0.096, 0], [0.429, 0.208, 0], [0.399, 0.32, 0.003],
  [0.348, 0.415, 0.007], [0.331, 0.516, 0.012], [0.301, 0.598, 0.015],
  [0.251, 0.68, 0.021], [0.249, 0.731, 0.027], [0.295, 0.787, 0.029],
  [0.335, 0.868, 0.032], [0.333, 0.94, 0.032], [0.309, 1.022, 0.029],
  [0.259, 1.099, 0.019], [0.16, 1.161, 0.018], [0.001, 1.19, 0.016],
].map(v => new Vector3(...v)));

const spot = (x: number, y: number) => exp(-x * x - y * y);
const coal = '#211c28';

export function sculptBody(g: Sculpt, r: Rig) {
  // Keep the same spline knots and 80-sided silhouette. Three intervals
  // per segment are ample along the smoother vertical profile.
  const profile = contour.getPoints(g.small ? 38 : 57);
  g.rings(r.base, '#f2f7ff', Finish.Snow, g.small ? 36 : 80, profile.length - 1, (p, a, _t, j) => {
    const { x: radius, y, z } = profile[j];
    const x = radius * sin(a);
    const front = soften(cos(a) * 2);
    const skirt = 1 - soften(y * 7.3);
    const uneven = sin(a * 3 + y * 7) + 0.55 * sin(a * 7 - y * 19) + 0.23 * sin(13 * a + y * 32);
    const rad = radius * (1 + uneven * (0.014 + skirt * 0.006));
    const cheek = front * spot((abs(x) - 0.19) / 0.072, (y - 0.868) / 0.044);
    const socket = front * spot((abs(x) - eyeX) / 0.062, (y - eyeY) / 0.07);
    const chin = front * spot(x / 0.157, (y - 0.808) / 0.088);
    const button = front * spot(x / 0.05, (y - clamp(Math.round((y - 0.204) / 0.14), 0, 2) * 0.14 - 0.204) / 0.05);
    p.set(rad * sin(a), y, z + rad * cos(a) * 0.91 + 0.011 * cheek
      - 0.012 * socket + 0.014 * chin - 0.007 * button);
    p.u *= 2;
    p.v = y;
    const shade = 0.99 - 0.45 * exp(-Math.abs(y - 0.666) * 18) - 0.34 * exp(-abs(y - 1.084) * 22)
      - 0.34 * socket - 0.42 * button - 0.65 * skirt;
    p.tint.multiplyScalar(shade);
    p.tint.r += 0.174 * cheek;
    p.tint.g *= 1 - 0.35 * cheek;
    p.tint.b *= 1 - 0.27 * cheek;
    p.joint = y < 0.5 ? [r.base, r.chest, soften((y - 0.18) / 0.31)]
      : [r.chest, r.head, soften((y - 0.644) / 0.127)];
  });
  for (let i = 0; i < 3; i++) {
    g.pebble([r.base, r.chest, soften((0.024 + i * 0.14) / 0.31)], '#302939', Finish.Coal, [sin(i * 3.8) * 0.009, 0.204 + i * 0.14,
      [0.388, 0.36, 0.315][i]], [0.038, 0.036, 0.024], g.small ? 8 : 17, 0.106, i * 1.8);
  }
  for (let i = 0; i < 2; i++) {
    const s = sides[i], { eye, brow, lid: eyelid } = r.face[i];
    const x = s * eyeX;
    g.pebble(eye, '#150f1e', Finish.Glass, [x, eyeY, eyeZ], [0.049, 0.058, 0.034], g.small ? 13 : 26, 0.008, -s * 0.08, s * 0.32);
    for (let k = 0; k < 2; k++) {
      const dx = k ? 0.014 : -0.013, dy = k ? 0.004 : 0.022;
      const size = k ? 0.0046 : 0.011;
      const z = eyeZ + (k ? 0.034 : 0.031) - s * dx * 0.25;
      g.pebble(eye, '#fff3d4', Finish.Glint, [x + dx, eyeY + dy, z], [size, size * 1.07, size * 0.59], g.small ? 6 : 12);
    }
    const lid: [number, number, number][] = [];
    const arch: [number, number, number][] = [];
    for (let k = -5; k <= 5; k++) {
      const t = k / 5;
      lid.push([x + t * 0.047, eyeY + 0.054 * sqrt(1 - t * t) - s * 0.004 * t, eyeZ + 0.008 - s * 0.015 * t]);
      arch.push([x + t * 0.039, 1.008 + 0.011 * (1 - t * t), 0.294 - s * t * 0.014 + t * t * 0.002]);
    }
    g.tube(eyelid, '#48303b', Finish.Coal, lid, lid.map((_, k) => 0.002 + 0.005 * sin(k * 0.314)));
    g.tube(brow, '#513133', Finish.Bark, arch, arch.map((_, k) => 0.001 + 0.008 * sin(k * 0.314)));
  }
  g.rings(r.carrot, '#ff751c', Finish.Carrot, g.small ? 12 : 26, g.small ? 10 : 30, (p, a, t) => {
    const groove = Math.min(0, sin(t * 34 + sin(3 * a) * 0.76)) * (0.5 + 0.5 * cos(a * 2 + t * 17));
    const rad = 0.055 * (1 - 0.81 * t) * sqrt(soften((1 - t) * 7)) * (1 + 0.067 * groove);
    p.set(rad * sin(a) + 0.012 * t * t, 0.879 - rad * cos(a) * 0.89 + 0.034 * t ** 3, 0.307 + t * 0.171);
    p.tint.multiplyScalar(1.04 + 0.33 * groove);
    p.tint.g += 0.089 * t;
  });
  for (let i = 0; i < r.mouth.length; i++) {
    const size = 0.0118 + 0.0015 * sin(i * 4);
    g.pebble(r.mouth[i], coal, Finish.Coal, [0, 0.8, 0.313], [size, size, size], g.small ? 7 : 12, 0.12, i);
  }
  // One close flake for the idle gaze to follow, in the same skin pass.
  if (!g.small) for (let i = 0; i < 6; i++) {
    const x = sin(i * Math.PI / 3), y = cos(i * Math.PI / 3);
    g.tube(r.crystal, '#d3efff', Finish.Glint, [[0, 0, 0], [0.013 * x, 0.013 * y, 0],
      [0.019 * x, 0.019 * y, 0]], [0.0016, 0.0018, 0.0004], 5);
    for (const s of sides) {
      g.tube(r.crystal, '#d3efff', Finish.Glint, [[0.008 * x, 0.008 * y, 0],
        [0.014 * x + 0.006 * y * s, 0.014 * y - 0.006 * x * s, 0]], [0.0016, 0.0006], 5);
    }
  }
}
