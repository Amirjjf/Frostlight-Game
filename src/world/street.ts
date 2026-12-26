import { clamp, smoothstep } from './kit/math';

/** The line of Gingerbread Row and its lamps. Apart from the layout, so that roofs can use it too. */

export const STREET = { north: 30, south: 95, half: 4.5 } as const;

/** Centre line of Gingerbread Row: a gentle S. */
export const streetX = (z: number) => {
  const t = clamp((z - STREET.north) / (STREET.south - STREET.north), 0, 1);
  return 2.3 * Math.sin(t * Math.PI * 2) * smoothstep(0, 0.12, t) * smoothstep(1, 0.9, t);
};

const places: readonly (readonly [z: number, side: -1 | 1])[] = [
  [92.6, 1], [86.4, -1], [81.0, 1], [76.6, -1], [70.6, 1], [68.4, -1], [59.8, 1], [58.6, -1], [54.2, 1], [50.2, -1], [47.0, 1], [40.4, -1], [39.6, 1], [33.6, -1],
];

/** Street lamps, alternating along both sides. */
export const ROW_LAMPS = places.map(([z, side]) => ({ x: streetX(z) + side * 3.72, z, side }));
