import { InstancedMesh, LOD, MeshBasicMaterial, MeshStandardMaterial, PerspectiveCamera, Vector4, type Material } from 'three';
import { describe, expect, it } from 'vitest';
import type { MaterialLibrary } from '../../contracts';
import { template } from './builder';
import { BLEND, fadeOver, joinFade, leaveFade, levelMaterial, partMaterials } from './fade';
import { scatter } from './instances';
import { box } from './shapes';

const base = new MeshStandardMaterial();
const library = { surface: () => base, glow: () => base, window: () => base } as unknown as MaterialLibrary;

/** The uniforms that a level adds to the shader of its material. */
function uniformsOf(material: Material): Record<string, { value: unknown }> {
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <fog_vertex>', fragmentShader: '#include <clipping_planes_fragment>' };
  material.onBeforeCompile(shader as never, null as never);
  expect(shader.vertexShader).toContain('levelShare');
  expect(shader.fragmentShader).toContain('discard');
  return shader.uniforms;
}

describe('detail levels of a set', () => {
  const block = template((b) => { b.use('timber'); box(b, 0, 0, 0, 1, 1, 1, 0); });
  const places = Array.from({ length: 80 }, (_, i) => i * 0.5);
  const source = new Float32Array(places.flatMap((z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -z, 1]));
  const set = scatter(library, { name: 'blocks', district: 'row', levels: [{ until: 10, model: block }, { until: Infinity, model: block }], options: {}, source, tints: null }) as LOD;
  const [near, far] = set.children as InstancedMesh[];
  const depths = (mesh: InstancedMesh) => Array.from({ length: mesh.count }, (_, i) => -mesh.instanceMatrix.array[i * 16 + 14]);

  it('are both there wherever the shader mixes them, until the next sorting', () => {
    const camera = new PerspectiveCamera();
    for (const eye of [0, 0.4, 3, 3.3, 9]) {
      camera.position.z = -eye;
      camera.updateMatrixWorld();
      set.update(camera);
      const close = new Set(depths(near)), wide = new Set(depths(far));
      for (const z of places) {
        const d = Math.abs(z - eye);
        if (d < 10) expect(close.has(z), `near at ${d}`).toBe(true);
        if (d > 10 * (1 - BLEND)) expect(wide.has(z), `far at ${d}`).toBe(true);
        // Far from the border nothing is drawn twice.
        if (d < 10 * (1 - BLEND) - 1.3 || d > 11.3) expect(close.has(z) && wide.has(z), `both at ${d}`).toBe(false);
      }
    }
  });

  it('begin exactly where the one before ends', () => {
    const [ends, begins] = [near, far].map((mesh) => uniformsOf(mesh.material as Material).levelSpan.value as Vector4);
    expect([begins.x, begins.y]).toEqual([ends.z, ends.w]);
  });

  it('share their material between sets and leave the one of the library alone', () => {
    const other = new MeshBasicMaterial(), span = { from: 0, until: 5, relative: false };
    expect(levelMaterial(other, span, false)).toBe(levelMaterial(other, span, false));
    expect(levelMaterial(other, span, false)).not.toBe(levelMaterial(other, { ...span, until: 6 }, false));
    let gone = 0;
    levelMaterial(other, span, false).addEventListener('dispose', () => gone++);
    other.dispose();
    expect(gone).toBe(1);
  });
});

describe('the clock for parts of a street', () => {
  it('lets changes of one frame begin together and others wait', () => {
    const start = 1e6, first = joinFade(start), time = uniformsOf(partMaterials(base)[0]).levelTime;
    expect(first).toBeGreaterThan(0);
    // Another part of the same chunk, and another chunk.
    expect(joinFade(start + 1, first)).toBe(first);
    expect(joinFade(start + 2)).toBe(first);
    expect(joinFade(start + 60)).toBe(0);
    expect(fadeOver(first, start + 100)).toBe(false);
    expect(time.value).toBeGreaterThan(0.1);
    expect(time.value).toBeLessThan(0.4);
    expect(fadeOver(first, start + 700)).toBe(true);
    leaveFade(first);
    // The other one has still to be drawn at its end.
    expect(joinFade(start + 700)).toBe(0);
    expect(time.value).toBeGreaterThan(0.1);
    leaveFade(first);
    const second = joinFade(start + 5000);
    expect(second).toBeGreaterThan(first);
    // One that is never drawn again holds nobody up for long.
    expect(joinFade(start + 5700)).toBe(0);
    expect(joinFade(start + 5000)).toBe(second);
    // Whoever missed the end of the round before must not begin it again.
    expect(fadeOver(first, start + 5001)).toBe(true);
    expect(fadeOver(second, start + 5001)).toBe(false);
  });
});
