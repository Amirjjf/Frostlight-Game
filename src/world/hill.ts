import { Matrix4, Quaternion, Vector3 } from 'three';
import type { LightDirector, MaterialLibrary } from '../contracts';
import { buildHill } from './districts/hill';
import { BEACONS, FLAME, hillFloor, OBSERVATORY, STAIRS, TERRACE, terraceSnow, TOP_GRID } from './hillPlan';
import { smoothstep } from './kit/math';
import { flameMaterial, flames, type Flame } from './interiors/light';
import { raising } from './kit/scene';
import { firelight, type Pool } from './parts/firelight';
import { WINDOWS } from './parts/observatory';
import { workshop } from './workshop';

/** Observatory Hill in the running game. */
export const requestHill = workshop('hill', () => new Worker(new URL('./hill.worker.ts', import.meta.url), { type: 'module' }), buildHill);

/** Each fire has a cloak, two tongues and a heart. */
const TONGUES: readonly Omit<Flame, 'position'>[] = [
  { height: 1.5, radius: 0.52, heat: 0.05, sway: 1 }, { height: 1.12, radius: 0.36, heat: 0.45, sway: 0.9 }, { height: 0.72, radius: 0.25, heat: 1, sway: 0.7 },
];
const OFF = [[0, 0], [0.12, -0.08], [-0.05, 0.05]] as const;

/** Where the stairs reach the terrace. */
const ARRIVAL = STAIRS[12];
/** The gold on the snow of the terrace: round the four fires, below the windows and before the door. */
const beside = (heading: number, out: number, radius: number, color: Pool['color']): Pool => ({ x: OBSERVATORY.x + Math.sin(OBSERVATORY.door + heading) * out, z: OBSERVATORY.z + Math.cos(OBSERVATORY.door + heading) * out, radius, color });
const POOLS: readonly Pool[] = [
  ...BEACONS.map(([x, z]): Pool => ({ x, z, radius: 8, color: [6.4, 2.75, 0.75] })),
  ...WINDOWS.map((heading) => beside(heading, OBSERVATORY.radius + 1.7, 3.8, [4.4, 2, 0.5])),
  beside(0, OBSERVATORY.radius + 2.9, 4, [4.4, 2, 0.5]),
];
/** The lanterns on the wall and at the top of the stairs have painted their light on the snow already, so this one ends softly before them. */
const onTerrace = (x: number, z: number) => (Math.hypot(x - OBSERVATORY.x, z - OBSERVATORY.z) < OBSERVATORY.radius ? 0
  : smoothstep(13.5, 12.2, Math.hypot(x - TERRACE.x, z - TERRACE.z)) * (0.22 + 0.78 * smoothstep(2.2, 6.4, Math.hypot(x - ARRIVAL[0], z - ARRIVAL[1]))));

export function* raiseHill(bake: ReturnType<typeof buildHill>, { materials, lights }: { materials: MaterialLibrary; lights: Pick<LightDirector, 'getRestoration'> }) {
  const root = yield* raising(materials, bake.town), far = yield* raising(materials, bake.far);
  root.name = 'hill';
  far.name = 'hill-far-town';
  root.add(...far.children);
  const clock = { time: { value: 0 } };
  const list = BEACONS.flatMap(([x, z]) => TONGUES.map((tongue, i): Flame => ({ ...tongue, position: [x + OFF[i][0], TERRACE.y + 2.88, z + OFF[i][1]] })));
  const fire = flameMaterial(clock), fires = flames(fire, list, 'hill-beacons'), low = hillFloor(...FLAME) + 0.62;
  // The brazier at the foot of the stairs is lit from the start.
  const brazier = TONGUES.map((tongue, i): Flame => ({ ...tongue, height: tongue.height * 0.62, radius: tongue.radius * 0.6, position: [FLAME[0] + OFF[i][0] * 0.5, low, FLAME[1] + OFF[i][1] * 0.5] }));
  root.add(fires, flames(fire, brazier, 'hill-brazier'));
  yield;
  const glow = { value: 0 }, shine = firelight(glow, clock, POOLS, (x, z) => TERRACE.y + Math.max(0, terraceSnow(x, z)), onTerrace, TOP_GRID);
  // `Sight` hides the floor of the terrace from places below it, and the light on it goes along.
  (root.children.find(({ name }) => name === 'hill-top-ground') ?? root).add(shine);
  // All of it comes up with the light of the hill.
  const matrix = new Matrix4(), turn = new Quaternion(), at = new Vector3(), size = new Vector3();
  let shown = -1;
  const burn = (k: number) => {
    if (Math.abs(k - shown) < 0.004) return;
    shown = k;
    glow.value = k;
    fires.visible = shine.visible = k > 0.004;
    for (let i = 0; i < list.length; i++) {
      const { position: [x, y, z], radius, height } = list[i];
      fires.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn, size.set(radius * (0.4 + 0.6 * k), height * k + 0.001, radius * (0.4 + 0.6 * k))));
    }
    fires.instanceMatrix.needsUpdate = true;
  };
  return { root, update(time: number) {
    clock.time.value = time;
    burn(lights.getRestoration('hill'));
  } };
}
