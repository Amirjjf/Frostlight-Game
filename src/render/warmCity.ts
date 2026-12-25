import {
  Color, HalfFloatType, InstancedMesh, Mesh, PerspectiveCamera, PlaneGeometry, PointLight,
  Scene, WebGLRenderTarget, type Material, type WebGLRenderer,
} from 'three';
import { limit } from './lights';
import type { WinterMaterials } from './materials';
import { createMoon, panorama } from './moon';

// Submit the expensive city programs while physics and the world are still
// ahead of us. Core's compileAsync on the full scene remains the ready gate.
export function warmCity(renderer: WebGLRenderer, library: WinterMaterials, paving: boolean) {
  performance.mark('frost:city-materials');
  const scene = new Scene();
  library.environment = panorama();
  const moon = createMoon(scene, library.environment);
  const lamps = Array.from({ length: limit }, () => new PointLight());
  scene.add(...lamps);
  const plane = new PlaneGeometry();
  const buffers: InstancedMesh[] = [];
  function instance(material: Material, tinted: boolean) {
    const mesh = new InstancedMesh(plane, material, 1);
    if (tinted) mesh.setColorAt(0, new Color());
    buffers.push(mesh);
    scene.add(mesh);
  }
  const vertex = { color: '#ffffff', vertexColors: true };
  for (const id of ['snow', 'metal', 'paint', 'plaster', 'stone', 'cloth', 'knit'] as const) {
    const surface = library.surface(id, vertex);
    scene.add(new Mesh(plane, surface));
    if (id === 'snow' || id === 'metal' || id === 'paint') {
      instance(surface, false);
      instance(surface, true);
    }
  }
  if (paving) instance(library.surface('cobble', vertex), true);
  scene.add(new Mesh(plane, library.surface('snow')));
  scene.add(new Mesh(plane, library.window('row', 1)), new Mesh(plane, library.window('row', 4)));
  const gold = library.glow('#ffd58a', 'row', { intensity: 3.4, twinkle: 0.5 });
  scene.add(new Mesh(plane, gold));
  instance(gold, false);
  instance(library.glow('#ffb65c', 'row', { intensity: 3 }), false);
  instance(library.glow('#ffffff', 'row', { intensity: 3, twinkle: 0.25 }), true);

  // Match the composer's linear target, not the sRGB canvas. Submission
  // is synchronous, then Three polls only the shared material programs.
  const previous = renderer.getRenderTarget();
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  try {
    performance.mark('frost:city-compile');
    renderer.setRenderTarget(target);
    void renderer.compileAsync(scene, new PerspectiveCamera());
    renderer.getContext().flush();
    performance.mark('frost:city-shaders-queued');
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
    for (const mesh of buffers) mesh.dispose();
    plane.dispose();
    for (const lamp of lamps) lamp.dispose();
    moon.dispose();
  }
}
