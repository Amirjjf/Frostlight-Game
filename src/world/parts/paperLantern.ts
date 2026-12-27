import type { Vec3 } from '../../contracts';
import { template, type Builder } from '../kit/builder';
import { lathe, tube, type Point2 } from '../kit/shapes';
import { TIMBER } from '../palette';

/** Paper lanterns of Lantern Lane: a lit skin of paper over bamboo hoops, between two wooden rings, on a short cord. */

export const LANTERN_SHAPES = ['round', 'tall', 'drum'] as const;
export type LanternShape = (typeof LANTERN_SHAPES)[number];

/** One lantern on its cord. */
export interface PaperLantern {
  shape: LanternShape;
  /** The point on the rope or the branch around which it swings. */
  at: Vec3;
  /** Height of its paper in metres. */
  size: number;
  /** Colour of the light behind the paper. */
  tint: string;
}

/** Soft oranges, from honey to embers. */
export const PAPER = ['#ff9238', '#ff7a2a', '#ffb04e', '#ff8630', '#ffc26a'] as const;

/** Length of the cord above a lantern of size one. */
const CORD = 0.34;

/** Radius by height of the paper, both in lantern sizes; the top is at 0 and the bottom at -1. */
const radiusOf: Record<LanternShape, (t: number) => number> = {
  round: (t) => 0.2 + 0.36 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)),
  tall: (t) => 0.17 + 0.17 * Math.max(0, 1 - Math.abs(2 * t - 1) ** 5) ** 0.6,
  drum: (t) => 0.24 + 0.3 * Math.max(0, 1 - Math.abs(2 * t - 1) ** 3.2) ** 0.7,
};
const HOOPS: Record<LanternShape, number> = { round: 9, tall: 11, drum: 8 };

/** The lit paper. It bulges a little between its hoops, so every pleat catches its own light. */
export const paperModel = (shape: LanternShape, fine: boolean): Builder =>
  template((b) => {
    const hoops = HOOPS[shape], per = fine ? 4 : 1, rows = fine ? hoops * per : 8;
    const profile = Array.from({ length: rows + 1 }, (_, i): Point2 => {
      const t = i / rows, pleat = fine ? Math.abs(Math.sin((t * hoops) * Math.PI)) * 0.016 : 0;
      return [radiusOf[shape](t) + pleat, -1 + t - CORD];
    });
    b.use('glow/#ffffff');
    lathe(b, profile, { segments: fine ? 26 : 12, crease: 9 });
  });

/** Rings, hoops, cord and tassel. */
export const frameModel = (shape: LanternShape, fine: boolean): Builder =>
  template((b) => {
    const r0 = radiusOf[shape](0), r1 = radiusOf[shape](1), n = fine ? 18 : 8;
    b.use('paint', TIMBER.dark);
    lathe(b, [[r1 - 0.02, -CORD - 0.04], [r1 + 0.035, -CORD - 0.03], [r1 + 0.03, -CORD + 0.05], [0, -CORD + 0.06]], { segments: n });
    lathe(b, [[0, -1 - CORD - 0.05], [r0 + 0.03, -1 - CORD - 0.05], [r0 + 0.035, -1 - CORD + 0.03], [r0 - 0.02, -1 - CORD + 0.04]], { segments: n });
    tube(b, [[0, 0, 0], [0, -CORD + 0.05, 0]], 0.012, 4);
    if (!fine) return;
    // Hoops show as thin darker lines through the paper.
    b.use('paint', '#a8481c');
    const hoops = HOOPS[shape];
    for (let i = 1; i < hoops; i++) {
      const t = i / hoops, r = radiusOf[shape](t) + 0.002, y = -1 + t - CORD;
      lathe(b, [[r, y - 0.006], [r + 0.006, y], [r, y + 0.006]], { segments: 26 });
    }
    b.use('cloth', '#b5432a');
    tube(b, [[0, -1 - CORD - 0.04, 0], [0, -1 - CORD - 0.16, 0]], (t) => 0.018 + t * 0.022, 6);
  });
