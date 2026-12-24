// Periodic value noise on a unit tile. The lattice wraps before interpolation,
// including when a warped sample crosses a tile edge.
export function noiseTile(random: () => number) {
  const values = Float32Array.from({ length: 256 * 256 }, random);
  const at = (x: number, y: number) => values[(y & 255) * 256 + (x & 255)];
  return (u: number, v: number, cells: number, rows = cells) => {
    const x = (u - Math.floor(u)) * cells, y = (v - Math.floor(v)) * rows;
    const i = Math.floor(x), j = Math.floor(y);
    let s = x - i, t = y - j;
    s *= s * (3 - 2 * s);
    t *= t * (3 - 2 * t);
    const right = (i + 1) % cells, top = (j + 1) % rows;
    return (at(i, j) * (1 - s) + at(right, j) * s) * (1 - t)
      + (at(i, top) * (1 - s) + at(right, top) * s) * t;
  };
}
