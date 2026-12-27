import {
  AdditiveBlending, BufferGeometry, Color, DataTexture, Float32BufferAttribute, Group, LinearFilter, Mesh,
  MeshStandardMaterial, Sprite, SpriteMaterial,
} from 'three';
import type { Vec3 } from '../contracts';
import type { ActivityProps } from './props';

/** A broken ray of the star, with a bright edge and a raised ridge on each face. */
export function makeStarFragment(props: ActivityProps, at: Vec3): Group {
  const outline: readonly Vec3[] = [
    [-0.20, -0.18, 0], [0.03, -0.13, 0], [0.33, -0.08, 0],
    [0.11, 0.045, 0], [0.045, 0.34, 0], [-0.095, 0.13, 0],
  ];
  const edge: readonly Vec3[] = outline.map(([x, y]) => [x * 0.92, y * 0.92, 0.035]);
  const gold = ['#b9561c', '#ffc55b', '#a94b18', '#ffdf94', '#f08c31', '#f8aa46'].map((hex) => new Color(hex));
  const bevel = new Color('#ffe3a3').multiplyScalar(1.7);
  const positions: number[] = [], colors: number[] = [];
  function face(a: Vec3, b: Vec3, c: Vec3, shade: Color, depth: number) {
    for (const [x, y, z] of depth > 0 ? [a, b, c] : [c, b, a]) {
      positions.push(x, y, z * depth);
      colors.push(shade.r, shade.g, shade.b);
    }
  }
  for (const depth of [1, -1]) {
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      face(edge[i], edge[next], [0.016, 0.027, 0.145], gold[i], depth);
      face(outline[i], outline[next], edge[next], bevel, depth);
      face(outline[i], edge[next], edge[i], bevel, depth);
    }
  }
  const facets = props.geometry(new BufferGeometry());
  facets.setAttribute('position', new Float32BufferAttribute(positions, 3));
  facets.setAttribute('color', new Float32BufferAttribute(colors, 3));
  facets.computeVertexNormals();
  const finish = props.material(new MeshStandardMaterial({
    vertexColors: true, emissive: '#fff5df', emissiveIntensity: 1.05, metalness: 0.53, roughness: 0.26,
  }));
  // Keep the bevel and each pane legible even out of reach of a lantern.
  finish.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;');
  };
  const crystal = new Mesh(facets, finish);

  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot((x + 0.5) * 2 / size - 1, (y + 0.5) * 2 / size - 1);
    pixels.set([255, 255, 255, Math.round(150 * Math.max(0, 1 - r) ** 3)], (y * size + x) * 4);
  }
  const halo = new DataTexture(pixels, size, size);
  halo.magFilter = halo.minFilter = LinearFilter;
  halo.needsUpdate = true;
  const glow = new Sprite(props.material(new SpriteMaterial({
    map: halo, color: '#ffb248', opacity: 0.65, blending: AdditiveBlending, depthWrite: false,
  })));
  glow.material.addEventListener('dispose', () => halo.dispose());
  glow.scale.set(1.65, 1.65, 1);
  const piece = new Group();
  piece.name = 'Star fragment';
  piece.position.fromArray(at);
  piece.add(crystal, glow);
  props.root.add(piece);
  return piece;
}
