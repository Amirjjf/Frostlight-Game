import type { Vec3 } from '../contracts';

export interface LightNode {
  position: Vec3;
  kind: 'generator' | 'junction' | 'stall';
  /** Socket bits in +Z, +X, -Z, -X order in the layout's local coordinates. */
  ports: number;
  initialTurn: number;
}

export interface LightEdge {
  a: number;
  b: number;
  portA: number;
  portB: number;
  length: number;
}

export interface LightPuzzleLayout {
  facing: number;
  nodes: readonly LightNode[];
  edges: readonly LightEdge[];
}

export function turnPorts(ports: number, turn: number): number {
  return ((ports << turn) | (ports >>> (4 - turn))) & 15;
}

/** Fit a seeded, switchable cable grid to a flat patch. Rotation zero solves its spanning tree. */
export function generateLightPuzzle(
  random: () => number, origin: Vec3, facing = 0, spacing = 2.8,
): LightPuzzleLayout {
  if (!Number.isFinite(spacing) || spacing <= 0) throw new Error('Light grid needs positive spacing');
  const sin = Math.sin(facing);
  const cos = Math.cos(facing);
  const nodes: LightNode[] = [];
  function node(x: number, z: number, kind: LightNode['kind']) {
    nodes.push({
      position: [origin[0] + spacing * (cos * x + sin * z), origin[1],
        origin[2] + spacing * (cos * z - sin * x)],
      kind, ports: 0, initialTurn: 0,
    });
  }
  node(0, -1, 'generator');
  for (let z = 0; z < 2; z++) for (let x = 0; x < 3; x++) node(x, z, 'junction');
  for (let x = 0; x < 3; x++) node(x, 2, 'stall');
  node(3, 0, 'stall');
  const edge = (a: number, b: number, portA: number): LightEdge =>
    ({ a, b, portA, portB: (portA + 2) % 4, length: spacing });
  const fixed = [edge(0, 1, 0), edge(4, 7, 0), edge(5, 8, 0), edge(6, 9, 0), edge(3, 10, 1)];
  const grid = [edge(1, 2, 1), edge(2, 3, 1), edge(4, 5, 1), edge(5, 6, 1),
    edge(1, 4, 0), edge(2, 5, 0), edge(3, 6, 0)];
  for (let i = grid.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [grid[i], grid[j]] = [grid[j], grid[i]];
  }
  const sets = nodes.map((_, i) => i);
  const root = (i: number) => {
    while (sets[i] !== i) i = sets[i];
    return i;
  };
  for (const { a, b, portA, portB } of [...fixed, ...grid]) {
    const groupA = root(a);
    const groupB = root(b);
    if (groupA === groupB) continue;
    sets[groupB] = groupA;
    nodes[a].ports |= 1 << portA;
    nodes[b].ports |= 1 << portB;
  }
  for (let i = 1; i <= 6; i++) nodes[i].initialTurn = Math.floor(random() * 4);
  // Keep the generator's first socket blocked initially, even for a symmetric first switch.
  while (turnPorts(nodes[1].ports, nodes[1].initialTurn) & (1 << 2)) {
    nodes[1].initialTurn = (nodes[1].initialTurn + 1) % 4;
  }
  return { facing, nodes, edges: [...fixed, ...grid] };
}

const FLOW_SPEED = 4.8;

/** An undirected graph whose sockets open or close when a junction turns. */
export class LightGraph {
  readonly turns: Uint8Array;
  readonly stallCount: number;
  private readonly ports: Uint8Array;
  private readonly distances: Float64Array;
  private readonly visited: Uint8Array;
  private readonly wasLit: Uint8Array;
  private readonly adjacent: LightEdge[][];
  private front = 0;

  constructor(readonly layout: LightPuzzleLayout) {
    if (layout.nodes.filter(({ kind }) => kind === 'generator').length !== 1) {
      throw new Error('Light puzzle needs one generator');
    }
    this.stallCount = layout.nodes.filter(({ kind }) => kind === 'stall').length;
    if (this.stallCount === 0) throw new Error('Light puzzle needs stalls');
    this.turns = new Uint8Array(layout.nodes.length);
    this.ports = new Uint8Array(layout.nodes.length);
    this.distances = new Float64Array(layout.nodes.length);
    this.visited = new Uint8Array(layout.nodes.length);
    this.wasLit = new Uint8Array(layout.nodes.length);
    this.adjacent = layout.nodes.map(() => []);
    for (const edge of layout.edges) {
      if (!this.adjacent[edge.a] || !this.adjacent[edge.b] || edge.a === edge.b
        || ![edge.portA, edge.portB].every((port) => Number.isInteger(port) && port >= 0 && port < 4)
        || !Number.isFinite(edge.length) || edge.length <= 0) throw new Error('Invalid light cable');
      this.adjacent[edge.a].push(edge);
      this.adjacent[edge.b].push(edge);
    }
    this.resolve(); // Zero turns must solve any supplied layout.
    for (let i = 0; i < layout.nodes.length; i++) {
      if (layout.nodes[i].kind === 'stall' && !Number.isFinite(this.distances[i])) {
        throw new Error('Light puzzle has an unreachable stall at zero turns');
      }
    }
    this.reset();
  }

  get litStalls(): number {
    let done = 0;
    for (let i = 0; i < this.layout.nodes.length; i++) {
      if (this.layout.nodes[i].kind === 'stall' && this.lit(i)) done++;
    }
    return done;
  }

  lit(node: number): boolean {
    return Number.isFinite(this.distances[node]) && this.distances[node] <= this.front;
  }

  socket(node: number, port: number): boolean { return (this.ports[node] & (1 << port)) !== 0; }

  /** Both fronts are drawn so loops can be fed by either end. */
  flow(edge: LightEdge, fromA: boolean): number {
    const source = fromA ? edge.a : edge.b;
    const distance = this.distances[source];
    if (!this.socket(source, fromA ? edge.portA : edge.portB) || !Number.isFinite(distance)) return 0;
    if (this.distances[edge.a] === 0 && this.distances[edge.b] === 0
      && this.socket(edge.a, edge.portA) && this.socket(edge.b, edge.portB)) return 1;
    return Math.max(0, Math.min(1, (this.front - distance) / edge.length));
  }

  reset(): void {
    for (let i = 0; i < this.turns.length; i++) {
      this.turns[i] = this.layout.nodes[i].initialTurn & 3;
    }
    this.resolve();
  }

  restore(turns: string): void {
    if (turns.length !== this.turns.length || !/^[0-3]+$/.test(turns)) return;
    for (let i = 0; i < turns.length; i++) this.turns[i] = Number(turns[i]);
    this.resolve();
  }

  turn(node: number): void {
    if (this.layout.nodes[node]?.kind !== 'junction') return;
    for (let i = 0; i < this.wasLit.length; i++) this.wasLit[i] = Number(this.lit(i));
    this.turns[node] = (this.turns[node] + 1) & 3;
    this.resolve(true);
  }

  update(dt: number, reducedMotion = false): void {
    if (dt <= 0) return;
    this.front = reducedMotion ? Infinity : this.front + dt * FLOW_SPEED;
  }

  private resolve(preserve = false) {
    const { nodes } = this.layout;
    this.front = 0;
    this.distances.fill(Infinity);
    for (let i = 0; i < nodes.length; i++) {
      const { kind, ports } = nodes[i];
      this.ports[i] = kind === 'junction' ? turnPorts(ports, this.turns[i]) : ports;
      if (kind === 'generator') this.distances[i] = 0;
    }
    this.spread();
    if (!preserve) return;
    // Already-lit nodes keep supplying the front if the new circuit still connects them.
    for (let i = 0; i < nodes.length; i++) {
      if (this.wasLit[i] && Number.isFinite(this.distances[i])) this.distances[i] = 0;
    }
    this.spread();
  }

  private spread() {
    this.visited.fill(0);
    // The few switches are faster to scan than to maintain in a priority queue.
    for (let step = 0; step < this.distances.length; step++) {
      let nearest = -1;
      let distance = Infinity;
      for (let i = 0; i < this.distances.length; i++) {
        if (this.visited[i] || this.distances[i] >= distance) continue;
        distance = this.distances[i];
        nearest = i;
      }
      if (nearest < 0) return;
      this.visited[nearest] = 1;
      for (const edge of this.adjacent[nearest]) {
        if (!this.socket(edge.a, edge.portA) || !this.socket(edge.b, edge.portB)) continue;
        const next = edge.a === nearest ? edge.b : edge.a;
        this.distances[next] = Math.min(this.distances[next], distance + edge.length);
      }
    }
  }
}
