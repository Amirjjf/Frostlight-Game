import { Group, Mesh, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { activityRun, type Activity, type ActivityContext } from './activity';
import { ActivityProps, bulb, profile } from './props';
import { RangeRules, type RangeRounds } from './range-rules';
import type { SnowballTarget, SnowballThrowing } from './snowballs';

export type { RangeRound, RangeRounds, RangeTarget } from './range-rules';

export interface RangeOptions {
  /** Ground positions. Rotate the target faces toward the throwing line with facing. */
  rounds: RangeRounds;
  facing: number;
  thrower: Pick<SnowballThrowing, 'addTarget' | 'clear'>;
  idPrefix?: string;
  inPosition?(): boolean;
}

export interface SnowballRange extends Activity {
  readonly score: number;
  readonly round: number;
  startAt(checkpoint: string): void;
  checkpoint(): string;
}

export function createSnowballRange(context: ActivityContext, options: RangeOptions): SnowballRange {
  const { materials } = context;
  const rules = new RangeRules(options.rounds);
  const props = new ActivityProps(context.scene);
  props.root.name = 'Juniper’s range';
  const run = activityRun(context, 'snowballRange', options.rounds.length);
  const removers: (() => void)[] = [];
  const byId = new Map<string, { round: number; index: number }>();
  const foot = props.geometry(new RoundedBoxGeometry(0.66, 0.18, 0.47, 2, 0.061));
  const stem = props.geometry(new RoundedBoxGeometry(0.14, 1.1, 0.13, 2, 0.025));
  const disk = props.geometry(profile([[0, -0.07], [0.36, -0.07], [0.42, -0.05],
    [0.45, -0.015], [0.45, 0.03], [0.42, 0.07], [0, 0.07]], 32));
  const inset = props.geometry(profile([[0, 0], [0.95, 0], [1, 0.02], [0.97, 0.035], [0, 0.035]], 32));
  const timber = materials.surface('timber', { color: '#624538' });
  const cream = materials.surface('paint', { color: '#dbceb4' });
  const red = materials.surface('paint', { color: '#a63d42' });
  const green = materials.surface('paint', { color: '#367065' });
  const brass = materials.surface('metal', { color: '#b18850' });
  const snow = materials.surface('snow');
  const pads = options.rounds.map(({ targets }, round) => targets.map((data, index) => {
    const root = new Group();
    root.rotation.y = options.facing;
    const face = new Group();
    face.position.set(0, 1.15, 0);
    root.add(face);
    const support = new Mesh(stem, timber);
    support.position.set(0, 0.56, -0.055);
    support.rotation.z = (index % 2 ? 1 : -1) * 0.023;
    const base = new Mesh(foot, timber);
    base.position.y = 0.08;
    const drift = new Mesh(disk, snow);
    drift.position.set(-0.02, 0.09, 0);
    drift.scale.set(0.8, 1.45, 0.57);
    root.add(base, support, drift);
    const board = new Mesh(disk, timber);
    board.rotation.x = Math.PI / 2;
    face.add(board);
    const colors = [cream, round === 1 ? green : red, cream, brass];
    for (let ring = 0; ring < colors.length; ring++) {
      const piece = new Mesh(inset, colors[ring]);
      piece.rotation.x = Math.PI / 2;
      piece.position.z = 0.073 + ring * 0.012;
      const size = 0.404 - ring * 0.102;
      piece.scale.set(size, 0.37, size);
      face.add(piece);
    }
    const prize = bulb(props, '#ffb65c', 0.061);
    prize.position.set(0, 0, 0.139);
    face.add(prize);
    props.root.add(root);
    const id = `${options.idPrefix ?? 'range'}.${round}.${index}`;
    const target: SnowballTarget = {
      id, radius: data.radius ?? 0.56, position: new Vector3(), previous: new Vector3(), active: false,
    };
    byId.set(id, { round, index });
    removers.push(options.thrower.addTarget(target));
    return { data, root, face, prize, target, previous: target.previous! };
  }));

  function draw(reset = false) {
    const reduced = context.reducedMotion?.() ?? false;
    const inPosition = options.inPosition?.() ?? true;
    for (let round = 0; round < pads.length; round++) {
      for (let index = 0; index < pads[round].length; index++) {
        const { data, root, face, prize, target, previous } = pads[round][index];
        const seen = rules.present(round, index);
        const hit = rules.hitTargets[round][index] !== 0;
        const wasActive = target.active;
        target.active = seen && rules.shooting && inPosition && !hit;
        root.visible = round === rules.round;
        if (!root.visible) continue;
        // The base and stand remain visible before a surprise target pops up.
        face.visible = seen || (rules.complete && hit);
        face.rotation.x = hit && !reduced ? -0.7 : 0;
        prize.visible = hit || (data.kind === 'surprise' && seen);
        root.position.fromArray(data.position);
        if (data.kind === 'moving') {
          const travel = Math.sin(rules.elapsed * Math.PI * 2 / (data.period ?? 4.8));
          root.position.x += data.travel[0] * travel;
          root.position.y += data.travel[1] * travel;
          root.position.z += data.travel[2] * travel;
        }
        previous.copy(target.position);
        target.position.set(root.position.x, root.position.y + 1.15, root.position.z);
        if (reset || !wasActive) previous.copy(target.position);
      }
    }
  }

  function publish() {
    run.progress(rules.roundsFinished);
    if (rules.complete) run.complete(rules.score);
  }

  removers.push(context.events.on('snowball:hit', ({ target }) => {
    if (!run.playable || target === null) return;
    const entry = byId.get(target);
    if (!entry || !rules.hit(entry.round, entry.index)) return;
    // Keep previous centres intact for other balls still sweeping this frame.
    const pad = pads[entry.round][entry.index];
    pad.target.active = false;
    pad.prize.visible = true;
    pad.face.rotation.x = (context.reducedMotion?.() ?? false) ? 0 : -0.7;
    if (!rules.shooting) {
      for (const { target } of pads[entry.round]) target.active = false;
    }
    publish();
  }));

  const reset = (checkpoint?: string) => {
    options.thrower.clear();
    rules.reset();
    if (checkpoint) rules.restore(checkpoint);
    props.root.visible = true;
    draw(true);
  };
  const start = () => run.begin(() => reset());

  return {
    get running() { return run.running; },
    get score() { return rules.score; },
    get round() { return rules.round + 1; },
    start, replay: start,
    startAt(checkpoint) { run.begin(() => reset(checkpoint)); },
    checkpoint: () => rules.checkpoint(),
    stop() {
      run.stop();
      props.root.visible = false;
      for (const round of pads) for (const { target } of round) target.active = false;
    },
    update(dt) {
      if (!run.playable || dt <= 0) return;
      const lastRound = rules.round;
      if (options.inPosition?.() ?? true) rules.update(dt);
      if (lastRound !== rules.round) options.thrower.clear();
      draw();
      publish();
    },
    dispose() {
      run.dispose();
      for (const off of removers) off();
      removers.length = 0;
      props.dispose();
    },
  };
}
