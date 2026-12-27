import { Group, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import type { Player, Vec3 } from '../contracts';
import { flameMaterial, flames, type Flame } from '../world/interiors/light';
import { activityRun, type Activity, type ActivityContext, type ActivityInteractions } from './activity';
import { BEACON_REACH, BeaconRules, type FlameShelter } from './beacon-rules';
import { ActivityProps, profile } from './props';

export type { FlameShelter } from './beacon-rules';

export interface BeaconOptions {
  player: Pick<Player, 'position' | 'heading'>;
  positions: readonly [Vec3, Vec3, Vec3, Vec3];
  shelters: readonly FlameShelter[];
  interactions: ActivityInteractions;
  windHeading?: number;
  idPrefix?: string;
  /** The player's lantern already carries the flame in the city. */
  carriedByPlayer?: boolean;
  /** The permanent fires take over as the hill's restoration spreads. */
  worldFire?(): number;
  onLight?(index: number): void;
}

interface Beacons extends Activity {
  startAt(mask: number): void;
  readonly mask: number;
}

const KINDLING: readonly Flame[] = [
  { position: [0, 0, 0], height: 0.81, radius: 0.36, heat: 0.05, sway: 1 },
  { position: [0.12, 0, -0.08], height: 0.61, radius: 0.25, heat: 0.45, sway: 0.9 },
  { position: [-0.05, 0, 0.05], height: 0.39, radius: 0.17, heat: 1, sway: 0.7 },
];

export function createBeacons(context: ActivityContext, options: BeaconOptions): Beacons {
  const { materials } = context;
  const rules = new BeaconRules(options.positions, options.shelters);
  const props = new ActivityProps(context.scene);
  props.root.name = 'Observatory beacons';
  const run = activityRun(context, 'beacons', options.positions.length);
  const stone = materials.surface('stone', { color: '#767181' });
  const snow = materials.surface('snow');
  const dark = materials.surface('metal', { color: '#604b4d' });
  const brass = materials.surface('metal', { color: '#b7905f' });
  const ember = materials.surface('coal');
  const orange = props.material(new MeshBasicMaterial({ color: '#ff9b4d' }));
  const light = props.material(new MeshBasicMaterial({ color: '#ffdd91' }));
  light.color.multiplyScalar(2.5);
  const carriedShell = props.material(orange.clone());
  const carriedCore = props.material(light.clone());
  const fireTime = { value: 0 }, kindling = { value: 1 };
  const bowlFire = options.worldFire && props.material(flameMaterial({ time: fireTime }));
  if (bowlFire) {
    bowlFire.uniforms.kindling = kindling;
    bowlFire.fragmentShader = `uniform float kindling;\n${bowlFire.fragmentShader}`
      .replace('* strength, 1.0)', '* strength * kindling, 1.0)');
  }
  const base = props.geometry(profile([[0, 0], [0.42, 0], [0.46, 0.06], [0.44, 0.14],
    [0.34, 0.23], [0.28, 0.27], [0.24, 0.84], [0.32, 0.91], [0.32, 0.98], [0, 0.98]], 12));
  const drift = props.geometry(profile([[0, 0], [0.43, 0], [0.455, 0.045], [0.42, 0.09], [0.30, 0.11],
    [0.24, 0.17], [0, 0.17]], 16));
  const dish = props.geometry(profile([[0, 0], [0.19, 0], [0.21, 0.08], [0.34, 0.16],
    [0.40, 0.23], [0.40, 0.27], [0.36, 0.28], [0.34, 0.23], [0.24, 0.14], [0, 0.12]], 24));
  const petal = props.geometry(profile([[0, 0], [0.12, 0.01], [0.17, 0.10], [0.15, 0.20],
    [0.11, 0.31], [0.064, 0.44], [0.019, 0.57], [0, 0.65]], 16));
  const bed = props.geometry(profile([[0, 0], [0.24, 0], [0.25, 0.035], [0.19, 0.08], [0, 0.092]], 14));

  function flame(shell = orange, heart = light) {
    const group = new Group();
    const tongue = new Mesh(petal, shell);
    const core = new Mesh(petal, heart);
    const curl = new Mesh(petal, shell);
    tongue.rotation.z = -0.15;
    core.rotation.z = 0.09;
    core.position.set(0.04, -0.015, 0.064);
    core.scale.set(0.55, 0.66, 0.60);
    curl.rotation.z = 0.41;
    curl.position.x = -0.063;
    curl.scale.set(0.59, 0.54, 0.70);
    group.add(tongue, curl, core);
    return group;
  }

  const carried = options.carriedByPlayer ? undefined : new Group();
  const spark = carried && flame(carriedShell, carriedCore);
  if (carried && spark) {
    const cup = new Mesh(dish, brass);
    cup.scale.setScalar(0.38);
    spark.position.y = 0.086;
    carried.add(cup, spark);
    props.root.add(carried);
  }
  const removers: (() => void)[] = [];
  const ids = new Map<string, number>();
  const sites = options.positions.map((position, index) => {
    const root = new Group();
    root.position.fromArray(position);
    if (!options.worldFire) {
      root.rotation.y = index * 0.31;
      const column = new Mesh(base, stone);
      const snowCap = new Mesh(drift, snow);
      snowCap.position.set(0, 0.087, -0.017);
      const bowl = new Mesh(dish, brass);
      bowl.position.y = 0.94;
      const fuel = new Mesh(bed, ember);
      fuel.position.y = 1.11;
      const collar = new Mesh(dish, dark);
      collar.position.y = 0.86;
      collar.scale.set(0.68, 0.42, 0.68);
      root.add(column, snowCap, collar, bowl, fuel);
    }
    const bowl = bowlFire ? flames(bowlFire, KINDLING, `beacon-kindling-${index + 1}`) : null;
    if (bowl) {
      props.geometry(bowl.geometry);
      removers.push(() => bowl.dispose());
    }
    const fire = bowl ?? flame();
    fire.position.y = bowl ? 1.16 : 1.17;
    root.add(fire);
    props.root.add(root);
    const id = `${options.idPrefix ?? 'beacons'}.${index + 1}`;
    ids.set(id, index);
    const item = {
      id, position: new Vector3().fromArray(position), radius: BEACON_REACH, prompt: 'Light beacon',
      enabled: () => run.playable && !rules.lit[index],
    };
    removers.push(options.interactions.add(item));
    return { fire, item };
  });
  let time = 0;

  function draw() {
    const reduced = context.reducedMotion?.() ?? false;
    if (carried && spark) {
      const { position, heading } = options.player;
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      carried.visible = !rules.complete;
      carried.position.set(position.x + 0.51 * cos + 0.27 * sin, position.y + 0.74,
        position.z - 0.51 * sin + 0.27 * cos);
      carried.rotation.y = options.windHeading ?? 0;
      const wobble = reduced ? 0 : Math.sin(time * 10) * 0.045;
      spark.rotation.z = reduced ? 0 : -rules.gust * 0.81 + wobble;
      spark.scale.set(0.49, 0.17 + rules.warmth * 0.51 + wobble, 0.49);
      carriedShell.color.copy(orange.color).multiplyScalar(0.44 + 0.56 * rules.warmth);
      carriedCore.color.copy(light.color).multiplyScalar(0.31 + 0.69 * rules.warmth);
    }
    // The permanent fire grows into the shape of the kindling at the same bowl.
    const restoration = rules.complete ? options.worldFire?.() ?? 0 : 0;
    kindling.value = 1 - Math.min(1, Math.max(0, (restoration - 0.25) / 0.29));
    fireTime.value = reduced ? 0 : time;
    for (let i = 0; i < sites.length; i++) {
      const { fire, item } = sites[i];
      fire.visible = rules.lit[i] !== 0 && kindling.value > 0;
      if (!bowlFire) fire.scale.y = reduced || rules.complete ? 1 : 1 + Math.sin(time * 6 + i * 2.3) * 0.095;
      item.prompt = rules.ready ? 'Light beacon' : 'Let the flame recover';
    }
  }

  removers.push(context.events.on('interact', ({ id }) => {
    const index = ids.get(id);
    if (index === undefined || !run.playable) return;
    const { x, y, z } = options.player.position;
    if (!rules.ignite(index, x, y, z)) return;
    draw();
    if (!rules.complete) options.onLight?.(index);
    run.progress(rules.done);
    if (rules.complete) run.complete(rules.done);
  }));
  const startAt = (mask: number) => {
    // The final beacon and the new story step are committed together.
    const saved = mask & 15;
    const partial = saved === 15 ? 0 : saved;
    run.begin(() => {
      rules.reset(partial);
      time = 0;
      props.root.visible = true;
      draw();
    }, (partial & 1) + ((partial >> 1) & 1) + ((partial >> 2) & 1) + ((partial >> 3) & 1));
  };
  const start = () => startAt(0);
  return {
    get running() { return run.running; },
    get mask() { return rules.mask; },
    start, replay: start, startAt,
    stop() { run.stop(); props.root.visible = false; },
    update(dt) {
      if (options.worldFire && rules.complete && props.root.visible) {
        time += dt;
        draw();
        if (kindling.value === 0) props.root.visible = false;
        return;
      }
      if (!run.playable || dt <= 0) return;
      time += dt;
      const { x, y, z } = options.player.position;
      rules.update(dt, x, y, z);
      draw();
    },
    dispose() {
      run.dispose();
      for (const off of removers) off();
      removers.length = 0;
      props.dispose();
    },
  };
}
