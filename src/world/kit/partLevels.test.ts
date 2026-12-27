import { Box3, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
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
  return { look, mesh, buffer, sheet };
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

  it('fade in sight, with every triangle of the old and the new level in its own mesh', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1e7);
    const { look, mesh, buffer, sheet } = row([-12, -60]), [comes, goes] = sheet.twins;
    const shown = (each: Mesh) => (each.visible ? each.geometry.drawRange.count : 0), far = buffer.farIndices / 2;
    expect(look(0)).toEqual([1, 2]);
    expect([shown(comes), shown(goes)]).toEqual([0, 0]);
    // Two steps closer the first block is in the reach of its fine level.
    look(-1.5);
    expect(look(-3)).toEqual([0, 2]);
    expect([shown(comes), shown(goes)]).toEqual([buffer.indices / 2, buffer.midIndices / 2]);
    expect(shown(mesh)).toBe(far);
    clock.mockReturnValue(1e7 + 200);
    look(-3);
    expect(shown(comes)).toBeGreaterThan(0);
    clock.mockReturnValue(1e7 + 1000);
    look(-3);
    expect([shown(comes), shown(goes), shown(mesh)]).toEqual([0, 0, buffer.indices / 2 + far]);
    clock.mockRestore();
  });

  it('go on casting their shadow while they fade, even if nothing else is left in the mesh', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(2e7), { look, mesh, buffer } = row([-12]);
    look(0);
    look(-1.5);
    expect(look(-3)).toEqual([0]);
    expect(mesh.geometry.drawRange.count).toBe(0);
    expect(mesh.visible).toBe(true);
    mesh.onBeforeShadow(...([] as unknown as Parameters<Mesh['onBeforeShadow']>));
    expect(mesh.geometry.drawRange.count).toBe(buffer.farIndices);
    clock.mockRestore();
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
