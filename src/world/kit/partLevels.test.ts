import { Box3, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Builder } from './builder';
import { lead, partsOf, PartLevels, PartSheet, runsOf } from './partLevels';
import { box } from './shapes';

/** Bevelled blocks in a row along Z, each a part of its own. */
function row(places: readonly number[]) {
  const b = new Builder();
  for (const z of places) b.part(`block-${z}`, () => b.use('timber') && box(b, 0, 0, z, 0.4, 0.4, 0.4, 0.05));
  const parts = partsOf(b), [buffer] = b.buffers.values(), runs = runsOf(buffer, parts);
  const mesh = new Mesh(buffer.toGeometry(true, false, PartSheet.capacity(buffer, runs)));
  const sheet = new PartSheet(mesh, buffer, runs), all = [...parts.values()].filter((part) => !part.box.isEmpty());
  const levels = new PartLevels([...parts.values()], [sheet], new Box3(new Vector3(-1, -1, -200), new Vector3(1, 1, 200)), 10, 28, 90);
  const camera = new PerspectiveCamera();
  /** Looks from `z` towards the north, or towards the south. */
  const look = (z: number, south = false) => {
    camera.position.set(0, 0, z);
    camera.rotation.y = south ? Math.PI : 0;
    camera.updateMatrixWorld();
    levels.update(camera);
    return all.map((part) => part.level);
  };
  return { look, mesh, buffer };
}

describe('parts of a chunk', () => {
  it('measures how far a box reaches in front of the camera', () => {
    const cube = new Box3(new Vector3(-1, -1, -1), new Vector3(1, 1, 1));
    expect(lead(cube, new Vector3(0, 0, 5), new Vector3(0, 0, -1))).toBe(6);
    expect(lead(cube, new Vector3(0, 0, -5), new Vector3(0, 0, -1))).toBe(-4);
  });

  it('change their level one by one with the distance', () => {
    const { look } = row([0, -20, -60]);
    expect(look(5)).toEqual([0, 1, 2]);
    expect(look(-11)).toEqual([2, 0, 2]);
  });

  it('are fine again in the same frame when the camera turns round', () => {
    const { look } = row([-3, -5, 3, 5]);
    expect(look(0)).toEqual([0, 0, 2, 2]);
    expect(look(0, true).slice(2)).toEqual([0, 0]);
  });

  it('keep the coarse triangles of everything for the shadow map', () => {
    const { look, mesh, buffer } = row([0, -20]);
    look(5);
    const { drawRange, index } = mesh.geometry;
    expect(drawRange.start).toBe(buffer.farIndices);
    expect(drawRange.start + drawRange.count).toBeLessThanOrEqual(index!.count);
    expect([...index!.array.slice(0, buffer.farIndices)]).toEqual([...buffer.far.slice(0, buffer.farIndices)]);
  });
});
