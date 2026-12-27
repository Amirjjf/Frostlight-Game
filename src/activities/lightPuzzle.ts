import {
  Color, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, QuadraticBezierCurve3, SphereGeometry,
  TubeGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { activityRun, type Activity, type ActivityContext, type ActivityInteractions } from './activity';
import { LightGraph, type LightPuzzleLayout } from './light-graph';
import { ActivityProps, profile } from './props';
import { bramGenerator } from './market-generator';

export { generateLightPuzzle } from './light-graph';
export type { LightPuzzleLayout } from './light-graph';

const QUARTER = Math.PI / 2;
const BEADS = 12;

export interface LightPuzzle extends Activity {
  startAt(turns: string): void;
  checkpoint(): string;
  showCompleted(): void;
  showIdle(): void;
  setInView(visible: boolean): void;
}

export function createLightPuzzle(
  context: ActivityContext, layout: LightPuzzleLayout, interactions: ActivityInteractions, idPrefix = 'lightPuzzle',
  market = false,
): LightPuzzle {
  const graph = new LightGraph(layout);
  const props = new ActivityProps(context.scene);
  props.root.name = 'Bram’s lantern circuit';
  // The parent can be culled without changing the state or scenery of the puzzle.
  const circuit = new Group();
  props.root.add(circuit);
  const run = activityRun(context, 'lightPuzzle', graph.stallCount);
  const { materials } = context;
  const removers: (() => void)[] = [];
  const switches = new Map<string, number>();
  const stone = materials.surface('stone', { color: '#767180' });
  const metal = materials.surface('metal', { color: '#9e8058' });
  const green = materials.surface('paint', { color: '#285a53' });
  const red = materials.surface('paint', { color: '#93534a' });
  const amber = market ? materials.surface('paint', { color: '#92683f' }) : green;
  const snow = materials.surface('snow');
  const copper = materials.surface('metal', { color: '#64505a' });
  const live = props.material(new MeshBasicMaterial({ color: '#ffd084' }));
  live.color.multiplyScalar(2.6);
  const cold = materials.surface('glass', { color: '#6e8198' });
  const plinth = props.geometry(new RoundedBoxGeometry(0.75, 0.23, 0.71, 2, 0.10));
  const caseShape = props.geometry(profile([[0, 0.13], [0.23, 0.13], [0.29, 0.20],
    [0.29, 0.25], [0.21, 0.35], [0.17, 0.40], [0, 0.40]], 12));
  const hood = props.geometry(profile([[0, 0.65], [0.18, 0.65], [0.25, 0.695], [0.25, 0.735],
    [0.19, 0.755], [0.14, 0.82], [0.054, 0.85], [0.037, 0.90], [0, 0.91]], 12));
  const ribs = Array.from({ length: 4 }, (_, i) => new RoundedBoxGeometry(0.035, 0.28, 0.041, 1, 0.012)
    .translate(0, 0.53, 0.156).rotateY(QUARTER * i + Math.PI / 4));
  const cage = props.geometry(mergeGeometries(ribs));
  for (const rib of ribs) rib.dispose();
  const collar = props.geometry(profile([[0, 0], [0.26, 0], [0.28, 0.025], [0.27, 0.055], [0, 0.055]]));
  const arm = props.geometry(new RoundedBoxGeometry(0.077, 0.052, 0.26, 2, 0.022));
  const glass = props.geometry(new SphereGeometry(1, 16, 10));
  const nodes = layout.nodes.map((node, index) => {
    const root = new Group();
    root.position.fromArray(node.position);
    root.rotation.y = layout.facing;
    if (market && node.kind === 'generator') bramGenerator(props, root, materials);
    const foot = new Mesh(plinth, stone);
    const cap = new Mesh(plinth, snow);
    cap.position.set(0.012, 0.103, -0.02);
    cap.scale.set(0.95, 0.63, 0.91);
    root.add(foot, cap);
    const dial = new Group();
    dial.position.y = 0.21;
    root.add(dial);
    const ring = new Mesh(collar, metal);
    const paint = node.kind === 'generator' ? red : node.kind === 'stall' ? amber : green;
    const body = new Mesh(caseShape, paint);
    const roof = new Mesh(hood, paint);
    const frame = new Mesh(cage, metal);
    const lamp = new Mesh(glass, cold);
    lamp.position.y = 0.54;
    lamp.scale.set(0.187, 0.21, 0.187);
    dial.add(ring, body, roof, frame, lamp);
    const output = new Mesh(glass, metal);
    output.position.y = 0.90;
    output.scale.setScalar(0.060);
    dial.add(output);
    for (let port = 0; port < 4; port++) {
      if (!(node.ports & (1 << port))) continue;
      const direction = port * QUARTER;
      const connector = new Mesh(arm, metal);
      connector.position.set(Math.sin(direction) * 0.30, 0.025, Math.cos(direction) * 0.30);
      connector.rotation.y = direction;
      dial.add(connector);
    }
    if (node.kind === 'junction') {
      const id = `${idPrefix}.junction.${index}`;
      switches.set(id, index);
      removers.push(interactions.add({
        id, position: root.position, radius: 1.65, prompt: 'Turn lantern',
        enabled: () => run.playable,
      }));
    }
    circuit.add(root);
    return { dial, lamp, output };
  });

  const matrix = new Matrix4();
  const beads = new InstancedMesh(props.geometry(new SphereGeometry(0.037, 8, 6)),
    props.material(new MeshBasicMaterial({ color: '#ffffff' })), layout.edges.length * BEADS);
  const lit = new Color('#ffe1a0').multiplyScalar(2.4);
  const unlit = new Color('#58657c');
  const glow = new Color('#ffb65c');
  const edges = layout.edges.map((edge, index) => {
    const start = new Vector3().fromArray(layout.nodes[edge.a].position);
    const end = new Vector3().fromArray(layout.nodes[edge.b].position);
    const directionA = layout.facing + edge.portA * QUARTER;
    const directionB = layout.facing + edge.portB * QUARTER;
    start.x += Math.sin(directionA) * 0.43;
    start.z += Math.cos(directionA) * 0.43;
    end.x += Math.sin(directionB) * 0.43;
    end.z += Math.cos(directionB) * 0.43;
    start.y += 0.24;
    end.y += 0.24;
    const middle = start.clone().lerp(end, 0.5);
    middle.y -= 0.38;
    const line = new QuadraticBezierCurve3(start, middle, end);
    const cable = new Mesh(props.geometry(new TubeGeometry(line, 16, 0.025, 6, false)), copper);
    circuit.add(cable);
    for (let i = 0; i < BEADS; i++) {
      const point = line.getPoint((i + 1) / (BEADS + 1));
      beads.setMatrixAt(index * BEADS + i, matrix.makeTranslation(point.x, point.y, point.z));
    }
    return { edge, colors: new Int8Array(BEADS).fill(-1) };
  });
  circuit.add(beads);

  function draw(dt: number, snap = false) {
    const reduced = context.reducedMotion?.() ?? false;
    for (let i = 0; i < nodes.length; i++) {
      const { dial, lamp, output } = nodes[i];
      const goal = graph.turns[i] * QUARTER;
      if (snap || reduced) dial.rotation.y = goal;
      else {
        const difference = goal - dial.rotation.y;
        const turn = Math.atan2(Math.sin(difference), Math.cos(difference));
        dial.rotation.y += turn * (1 - Math.exp(-14 * dt));
      }
      const on = graph.lit(i);
      lamp.material = on ? live : cold;
      output.material = on ? live : metal;
    }
    let dirty = false;
    for (let i = 0; i < edges.length; i++) {
      const { edge, colors } = edges[i];
      const a = graph.flow(edge, true);
      const b = graph.flow(edge, false);
      for (let j = 0; j < BEADS; j++) {
        const t = (j + 1) / (BEADS + 1);
        const on = t <= a || 1 - t <= b;
        const head = !reduced && ((a < 1 && a >= t && a - t < 0.15) || (b < 1 && b >= 1 - t && b - 1 + t < 0.15));
        const state = on ? (head ? 2 : 1) : 0;
        if (colors[j] === state) continue;
        colors[j] = state;
        dirty = true;
        beads.setColorAt(i * BEADS + j, state === 2 ? lit : state === 1 ? glow : unlit);
      }
    }
    if (dirty && beads.instanceColor) beads.instanceColor.needsUpdate = true;
  }

  // Populate the instance color buffer once, before the first update.
  draw(0, true);
  removers.push(context.events.on('interact', ({ id }) => {
    const node = switches.get(id);
    if (node === undefined || !run.playable) return;
    graph.turn(node);
  }));
  const reset = (turns?: string) => {
    graph.reset();
    if (turns) graph.restore(turns);
    props.root.visible = true;
    draw(0, true);
  };
  const start = () => run.begin(() => reset());
  return {
    get running() { return run.running; },
    setInView(visible) { circuit.visible = visible; },
    start, replay: start,
    startAt(turns) { run.begin(() => reset(turns)); },
    checkpoint: () => graph.turns.join(''),
    showIdle() { run.stop(); reset(); },
    showCompleted() {
      run.stop();
      graph.restore('0'.repeat(layout.nodes.length));
      graph.update(1, true);
      props.root.visible = true;
      draw(0, true);
    },
    stop() { run.stop(); props.root.visible = false; },
    update(dt) {
      if (!run.playable || dt <= 0) return;
      graph.update(dt, context.reducedMotion?.());
      draw(dt);
      const done = graph.litStalls;
      run.progress(done);
      if (done === graph.stallCount) {
        draw(0, true);
        run.complete(done);
      }
    },
    dispose() {
      run.dispose();
      for (const off of removers) off();
      removers.length = 0;
      beads.dispose();
      props.dispose();
    },
  };
}
