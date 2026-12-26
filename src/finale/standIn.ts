/**
 * A stand-in for the star until `createFinaleShow` of `src/render/finale.ts` exists: one glowing five-pointed
 * star that flies from Pip to the top of the tree.
 */
import { AdditiveBlending, Color, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial, Shape, SphereGeometry, Vector3 } from 'three';
import type { FinaleShow, Vec3 } from '../contracts';
import { TREE_TOP } from './course';

function starShape(outer: number, inner: number): Shape {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const r = i % 2 ? inner : outer;
    if (i === 0) shape.moveTo(Math.sin(a) * r, Math.cos(a) * r);
    else shape.lineTo(Math.sin(a) * r, Math.cos(a) * r);
  }
  return shape;
}

export function createStandInShow(): FinaleShow {
  const root = new Group();
  root.visible = false;
  const geometry = new ExtrudeGeometry(starShape(0.8, 0.34), { depth: 0.14, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
  geometry.center();
  // Brighter than white, so that the bloom picks it up.
  const gold = new MeshBasicMaterial({ color: new Color('#ffd36a').multiplyScalar(3.2), fog: false });
  const halo = new MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.08, blending: AdditiveBlending, depthWrite: false, fog: false });
  const ball = new SphereGeometry(1.15, 16, 12);
  const star = new Mesh(geometry, gold);
  const glow = new Mesh(ball, halo);
  root.add(star, glow);

  const from = new Vector3();
  const top = new Vector3(...TREE_TOP);
  let flight = 0;
  let seconds = 0;

  const place = () => {
    const k = seconds > 0 ? Math.min(1, flight / seconds) : 1;
    const eased = k * k * (3 - 2 * k);
    root.position.lerpVectors(from, top, eased);
    // Out towards the viewer on the way, so that it does not fly through the boughs.
    const out = Math.sin(Math.PI * eased);
    root.position.z += out * 6.5;
    root.position.x += Math.sin(eased * Math.PI * 3) * 1.4 * out;
    // Small in Pip's mittens, full size on the tree.
    root.scale.setScalar(0.3 + 0.7 * eased);
  };

  return {
    root,
    begin(start: Vec3, duration: number) {
      from.set(...start);
      flight = 0;
      seconds = duration;
      root.visible = true;
      place();
    },
    settle() {
      flight = seconds = 0;
      from.copy(top);
      root.position.copy(top);
      root.scale.setScalar(1);
      root.visible = true;
    },
    clear() {
      flight = seconds = 0;
      root.visible = false;
    },
    update(dt, time) {
      if (!root.visible) return;
      if (flight < seconds) {
        flight += dt;
        place();
        star.rotation.y = (1 - Math.min(1, flight / seconds)) * 14;
      } else star.rotation.y = Math.sin(time * 0.4) * 0.35;
      glow.scale.setScalar(1 + Math.sin(time * 2.1) * 0.08);
    },
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      ball.dispose();
      gold.dispose();
      halo.dispose();
    },
  };
}
