import { InstancedMesh, Mesh, type Object3D } from 'three';

// Errand props arrive after the world, some without any physics shape.
// Measure the bottom of the supporting mesh once, in its group's space.
// The footprint then follows the group's visibility, translation and turn.
export function propContacts(scene: Object3D) {
  const props = [];
  for (const root of scene.getObjectByName('errands')?.children ?? []) {
    const support = root.children[0];
    if (!(support instanceof Mesh)) continue;
    // The decorators now hang instanced baubles on a world-built fir.
    // Its planter is roughly a fifth as wide as the height of the star.
    // Sampling the bauble template would give it a 7 cm footprint.
    if (support instanceof InstancedMesh) {
      const h = root.children[1]?.position.y ?? 0;
      if (h > 0) props.push({ root, w: h * 0.1, d: h * 0.1, h, legs: false, footX: 0, footZ: 0 });
      continue;
    }
    const vertices = support.geometry.getAttribute('position');
    let w = 0, d = 0, h = 0, innerX = Infinity, innerZ = Infinity;
    for (let i = 0; i < vertices.count; i++) {
      const y = vertices.getY(i) + support.position.y;
      h = Math.max(h, y);
      if (y > 0.075) continue;
      const x = Math.abs(vertices.getX(i)), z = Math.abs(vertices.getZ(i));
      w = Math.max(w, x);
      d = Math.max(d, z);
      innerX = Math.min(innerX, x);
      innerZ = Math.min(innerZ, z);
    }
    if (!w || !d) continue;
    const legs = innerX > w * 0.6 && innerZ > d * 0.6;
    props.push({ root, w, d, h, legs, footX: (w + innerX) / 2, footZ: (d + innerZ) / 2 });
  }
  return props;
}
