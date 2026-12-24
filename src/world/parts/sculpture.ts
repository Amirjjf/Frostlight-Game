import type { Vec3 } from '../../contracts';
import { template, type Builder } from '../kit/builder';
import { blob, egg, melt, rod, type Field } from '../kit/blob';
import { InstanceSet } from '../kit/instances';
import { ball } from '../kit/shapes';
import { SNOW, snowMound } from '../kit/snow';
import type { Site } from '../site';
import { bow } from './greenery';

/** Animals that children of the city have shaped from snow. Each is about one unit tall, facing +Z. */

export type Sculpture = 'rabbit' | 'bear' | 'owl';

const FORMS: Record<Sculpture, { field: Field; min: Vec3; max: Vec3; eyes: readonly Vec3[]; nose: Vec3 }> = {
  rabbit: {
    field: melt(0.1,
      egg(0, 0.2, -0.05, 0.25, 0.23, 0.29), egg(0, 0.42, 0.1, 0.16, 0.2, 0.16), egg(0, 0.6, 0.16, 0.15, 0.14, 0.155),
      rod([-0.06, 0.7, 0.12], [-0.1, 0.97, 0.02], 0.046), rod([0.06, 0.7, 0.12], [0.15, 0.95, 0.06], 0.046),
      egg(0, 0.22, -0.35, 0.09), egg(-0.19, 0.1, 0.12, 0.09, 0.08, 0.15), egg(0.19, 0.1, 0.12, 0.09, 0.08, 0.15), rod([-0.07, 0.3, 0.2], [-0.07, 0.06, 0.27], 0.048), rod([0.07, 0.3, 0.2], [0.07, 0.06, 0.27], 0.048)),
    min: [-0.4, -0.06, -0.52], max: [0.4, 1.1, 0.46], eyes: [[-0.085, 0.645, 0.275], [0.085, 0.645, 0.275]], nose: [0, 0.59, 0.318],
  },
  bear: {
    field: melt(0.12,
      egg(0, 0.3, 0, 0.31, 0.32, 0.27), egg(0, 0.72, 0.05, 0.215, 0.195, 0.19), egg(0, 0.67, 0.22, 0.095, 0.075, 0.085),
      egg(-0.165, 0.885, 0.02, 0.07, 0.07, 0.045), egg(0.165, 0.885, 0.02, 0.07, 0.07, 0.045),
      rod([-0.25, 0.47, 0.05], [-0.3, 0.25, 0.22], 0.08), rod([0.25, 0.47, 0.05], [0.36, 0.62, 0.16], 0.08),
      rod([-0.17, 0.09, 0.12], [-0.23, 0.1, 0.37], 0.1), rod([0.17, 0.09, 0.12], [0.23, 0.1, 0.37], 0.1)),
    min: [-0.54, -0.06, -0.4], max: [0.54, 1.06, 0.58], eyes: [[-0.085, 0.77, 0.225], [0.085, 0.77, 0.225]], nose: [0, 0.695, 0.305],
  },
  owl: {
    field: melt(0.09,
      egg(0, 0.36, 0, 0.27, 0.36, 0.25), egg(0, 0.72, 0.03, 0.23, 0.2, 0.2), rod([-0.13, 0.85, 0.03], [-0.2, 0.97, 0.05], 0.036), rod([0.13, 0.85, 0.03], [0.2, 0.97, 0.05], 0.036),
      egg(-0.25, 0.4, -0.03, 0.075, 0.25, 0.17), egg(0.25, 0.4, -0.03, 0.075, 0.25, 0.17), egg(-0.09, 0.75, 0.19, 0.085, 0.085, 0.045), egg(0.09, 0.75, 0.19, 0.085, 0.085, 0.045),
      egg(-0.09, 0.03, 0.2, 0.07, 0.05, 0.1), egg(0.09, 0.03, 0.2, 0.07, 0.05, 0.1), egg(0, 0.12, -0.24, 0.13, 0.05, 0.16)),
    min: [-0.42, -0.06, -0.5], max: [0.42, 1.1, 0.42], eyes: [[-0.09, 0.755, 0.232], [0.09, 0.755, 0.232]], nose: [0, 0.68, 0.24],
  },
};

const model = (kind: Sculpture, fine: boolean) => template((b: Builder) => {
  const { field, min, max, eyes, nose } = FORMS[kind];
  b.use('snow', SNOW);
  blob(b, field, min, max, fine ? 0.034 : 0.075);
  if (!fine) return;
  b.use('coal', '#17171f');
  for (const [x, y, z] of eyes) ball(b, x, y, z, 0.026, 10, 7);
  if (kind === 'rabbit') b.use('paint', '#c9606a');
  if (kind === 'owl') b.use('carrot', '#d08a3a');
  ball(b, nose[0], nose[1], nose[2], kind === 'bear' ? 0.04 : 0.024, 10, 7, kind === 'owl' ? 1.7 : 0.8);
});

export function sculpture(site: Site, kind: Sculpture, x: number, z: number, height: number, turn: number, scarf: string | null = null): void {
  const { assembly, district, b } = site;
  const set = assembly.set(`sculpture-${kind}`, () => new InstanceSet(`sculpture-${kind}`, district, [
    { until: 14, model: assembly.model(`${kind}-near`, () => model(kind, true)) },
    { until: 70, model: assembly.model(`${kind}-far`, () => model(kind, false)) },
  ], { shadow: true }));
  set.addMatrix(b.toMatrix({ x, y: 0.03, z, ry: turn, s: height }));
  b.at({ x, z }, () => snowMound(b, height * 0.62, height * 0.6, 0.12, x));
  if (scarf) b.at({ x, y: 0.03, z, ry: turn, s: height }, () => bow(b, 0, kind === 'rabbit' ? 0.47 : 0.55, kind === 'rabbit' ? 0.27 : 0.275, 0.13, scarf));
  site.data.colliders.push({ shape: 'cylinder', position: [x, height / 2, z], radius: height * 0.34, halfHeight: height / 2 });
}
