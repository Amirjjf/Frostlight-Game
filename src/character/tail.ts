import { Vector3 } from 'three';
import { anchor, link, links, type Rig } from './rig';
import { clamp, sin } from './sculpt';

const down = new Vector3(0, -1, 0);

// Integrate in chest space, where the hem can collide with a tapered body
// even if physics teleports the character. Bounded fixed steps avoid flutter.
export class Tail {
  private nodes = Array.from({ length: links + 1 }, (_, i) =>
    new Vector3(anchor[0] + i * 0.044, anchor[1] - link * i * 0.83, anchor[2] - 0.009 * i));
  private previous = this.nodes.map(p => p.clone());
  private delta = new Vector3();
  private remainder = 0;
  private speed = 0;
  private vertical = 0;

  update(r: Rig, dt: number, time: number, speed: number, turn: number, vertical: number, sway: number, heat: number) {
    const points = this.nodes, diff = this.delta;
    points[0].y = anchor[1] + 0.02 * heat;
    const h = 1 / 90;
    this.remainder += dt;
    while (this.remainder >= h) {
      this.remainder -= h;
      const wind = 0.67 * speed * speed;
      const inertia = clamp((vertical - this.vertical) * 24, -23, 24);
      const drag = clamp((speed - this.speed) * 13, -10, 14);
      this.vertical = vertical;
      this.speed = speed;
      for (let i = 1; i <= links; i++) {
        const p = points[i];
        diff.subVectors(p, this.previous[i]).multiplyScalar(0.963);
        this.previous[i].copy(p);
        p.add(diff);
        const flap = sin(time * 5.2 - i * 0.7);
        p.x += h * h * (2.9 + sway * 5 + turn * 6 + sin(time * 1.7 + i * 0.4) + flap * speed);
        p.y += h * h * (-9.8 - inertia + wind * (0.13 + 0.32 * flap));
        p.z -= h * h * (0.7 + wind + drag);
      }
      for (let pass = 0; pass < 5; pass++) {
        for (let i = 1; i <= links; i++) {
          const p = points[i], before = points[i - 1];
          diff.subVectors(p, before);
          diff.multiplyScalar((1 - link / Math.max(diff.length(), 1e-5)) * (i === 1 ? 1 : 0.5));
          p.sub(diff);
          if (i > 1) before.add(diff);
          const rad = 0.452 + 0.04 * heat * clamp((0.5 - p.y) * 4)
            - 0.31 * Math.max(0, p.y - 0.234) - 0.42 * Math.max(0, 0.15 - p.y);
          const push = Math.max(1, rad / Math.max(0.01, Math.hypot(p.x, p.z)));
          p.x *= push;
          p.z *= push;
          p.y = Math.max(0.087, p.y);
        }
      }
    }
    for (let i = 0; i <= links; i++) {
      const joint = r.bones[r.tail[i]], p = points[i];
      joint.position.set(p.x, p.y - 0.31, p.z);
      diff.subVectors(points[Math.min(i + 1, links)], points[Math.max(0, i - 1)]).normalize();
      joint.quaternion.setFromUnitVectors(down, diff);
    }
  }
}
