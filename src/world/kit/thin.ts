import { Builder, type MeshBuffer } from './builder';

/**
 * A lighter copy of a model for the distance: vertices that share a cell of `cell` metres and face the same way become
 * one, and triangles that collapse are left out. Carved figures keep their outline and colours with a tenth of the triangles.
 */
export function thin(source: Pick<Builder, 'buffers'>, cell: number): Builder {
  const target = new Builder();
  for (const [key, from] of source.buffers) {
    target.use(key);
    const to = target.buffers.get(key)!;
    const slots = new Map<string, number>(), ids = new Uint32Array(from.vertices), weight: number[] = [];
    for (let i = 0; i < from.vertices; i++) {
      const o = i * 3, n = from.nor;
      const side = Math.abs(n[o]) > Math.abs(n[o + 1]) ? (Math.abs(n[o]) > Math.abs(n[o + 2]) ? (n[o] > 0 ? 0 : 1) : n[o + 2] > 0 ? 4 : 5) : Math.abs(n[o + 1]) > Math.abs(n[o + 2]) ? (n[o + 1] > 0 ? 2 : 3) : n[o + 2] > 0 ? 4 : 5;
      const slot = `${Math.round(from.pos[o] / cell)},${Math.round(from.pos[o + 1] / cell)},${Math.round(from.pos[o + 2] / cell)},${side}`;
      let id = slots.get(slot);
      if (id === undefined) {
        id = target.v(0, 0, 0, 0, 1, 0, from.uv[i * 2], from.uv[i * 2 + 1]);
        slots.set(slot, id);
        weight[id] = 0;
        for (const list of [to.pos, to.nor, to.col]) list.fill(0, id * 3, id * 3 + 3);
      }
      ids[i] = id;
      weight[id]++;
      for (let c = 0; c < 3; c++) {
        to.pos[id * 3 + c] += from.pos[o + c];
        to.nor[id * 3 + c] += from.nor[o + c];
        to.col[id * 3 + c] += from.col[o + c];
      }
    }
    for (let id = 0; id < to.vertices; id++) {
      const o = id * 3, l = Math.hypot(to.nor[o], to.nor[o + 1], to.nor[o + 2]) || 1;
      for (let c = 0; c < 3; c++) {
        to.pos[o + c] /= weight[id];
        to.nor[o + c] /= l;
        to.col[o + c] /= weight[id];
      }
    }
    triangles(from, ids, (a, b, c) => target.tri(a, b, c));
  }
  return target;
}

function triangles(from: MeshBuffer, ids: Uint32Array, tri: (a: number, b: number, c: number) => void): void {
  const seen = new Set<string>();
  for (let i = 0; i < from.indices; i += 3) {
    const a = ids[from.idx[i]], b = ids[from.idx[i + 1]], c = ids[from.idx[i + 2]];
    if (a === b || b === c || a === c) continue;
    const least = Math.min(a, b, c), key = least === a ? `${a},${b},${c}` : least === b ? `${b},${c},${a}` : `${c},${a},${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    tri(a, b, c);
  }
}
