/**
 * What Lantern Lane's people have about them: the little fir a family is trimming and their box of baubles, a child's
 * sledge that trails behind on its rope, the postmistress's satchel, and a door that stands open with the light of the
 * room behind it.
 */
import {
  BoxGeometry, type BufferGeometry, BufferAttribute, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, type Object3D, PlaneGeometry, TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { ColliderDesc, MaterialLibrary, WorldBuild } from '../../contracts';
import type { Folk } from '../folk';
import { createShape, type Shape } from './build';
import { bauble } from './items';

/** Where the family's fir stands in the cat cottage's garden, and their box. */
export const LANE_FIR = { x: -53.1, z: 4.4 } as const;
export const LANE_BOX = { x: -51.6, z: 3.55 } as const;

export function laneSolids(ground: WorldBuild['groundHeight']): ColliderDesc[] {
  return [
    { shape: 'cylinder', position: [LANE_FIR.x, ground(LANE_FIR.x, LANE_FIR.z) + 0.6, LANE_FIR.z], radius: 0.4, halfHeight: 0.6 },
    { shape: 'cylinder', position: [LANE_BOX.x, ground(LANE_BOX.x, LANE_BOX.z) + 0.2, LANE_BOX.z], radius: 0.22, halfHeight: 0.2 },
  ];
}

const TINTS = ['#ff3b4e', '#e2b04a', '#3f8cff', '#ff7fb0', '#35c46a'];
/** Distance from the child to the middle of the sledge. */
const TRAIL = 0.82;

function fir(s: Shape): void {
  s.add(new CylinderGeometry(0.2, 0.15, 0.24, 14), '#a8542f', { at: [0, 0.12, 0] });
  s.add(new TorusGeometry(0.2, 0.026, 6, 20), '#eef4ff', { at: [0, 0.24, 0], turn: [Math.PI / 2, 0, 0] });
  for (const [y, r, h] of [[0.52, 0.46, 0.5], [0.8, 0.37, 0.46], [1.05, 0.28, 0.42], [1.28, 0.18, 0.34]] as const) {
    s.add(new ConeGeometry(r, h, 16), '#1f6b46', { at: [0, y, 0] });
    s.add(new ConeGeometry(r * 0.55, h * 0.36, 16), '#e6efff', { at: [0, y + h * 0.33, 0] });
  }
  for (let i = 0; i < 14; i++) {
    const y = 0.38 + (i / 14) * 0.95, a = i * 2.4, r = 0.45 * (1.5 - y) / 1.1 + 0.04;
    bauble(s, TINTS[i % TINTS.length]!, Math.sin(a) * r, y, Math.cos(a) * r, 0.047);
  }
}

/** Bright enough to glow: the bulbs on the fir and the star on top of it. */
function bulbs(s: Shape): void {
  for (let i = 0; i < 26; i++) {
    const y = 0.34 + (i / 26) * 1.08, a = i * 1.45 + 0.7, r = 0.47 * (1.55 - y) / 1.2 + 0.03;
    s.add(new IcosahedronGeometry(0.017, 1), '#ffc566', { at: [Math.sin(a) * r, y, Math.cos(a) * r] });
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    s.add(new ConeGeometry(0.03, 0.1, 6), '#ffd884', { at: [Math.sin(a) * 0.065, 1.52 + Math.cos(a) * 0.065, 0], turn: [0, 0, -a] });
  }
  s.add(new IcosahedronGeometry(0.05, 0), '#ffd884', { at: [0, 1.52, 0] });
}

function crate(s: Shape): void {
  for (const [x, z, w, d] of [[0, 0.15, 0.42, 0.035], [0, -0.15, 0.42, 0.035], [0.19, 0, 0.035, 0.3], [-0.19, 0, 0.035, 0.3]] as const) {
    s.add(new RoundedBoxGeometry(w, 0.2, d, 2, 0.008), '#8a5a34', { at: [x, 0.11, z] });
  }
  s.add(new BoxGeometry(0.38, 0.04, 0.3), '#5a3a26', { at: [0, 0.03, 0] });
  for (let i = 0; i < 6; i++) bauble(s, TINTS[i % TINTS.length]!, ((i % 3) - 1) * 0.11, 0.2 + (i % 2) * 0.03, i < 3 ? -0.06 : 0.07, 0.058);
}

/** A child's sledge about its own middle, facing +z. */
function sledge(s: Shape): void {
  for (const x of [-0.14, 0.14]) {
    s.tube([[x, 0.025, -0.3], [x, 0.02, 0.08], [x, 0.03, 0.27], [x, 0.1, 0.37], [x, 0.18, 0.33]], 0.02, '#d9a24a', 14);
    for (const z of [-0.18, 0.14]) s.tube([[x, 0.02, z], [x, 0.15, z]], 0.018, '#5a3a26', 2);
  }
  for (const x of [-0.1, 0, 0.1]) s.add(new RoundedBoxGeometry(0.09, 0.03, 0.56, 2, 0.01), '#2f6aa8', { at: [x, 0.16, -0.03] });
  s.tube([[-0.14, 0.18, 0.33], [0, 0.19, 0.35], [0.14, 0.18, 0.33]], 0.016, '#5a3a26', 4);
}

/** Over one shoulder and down to the other hip, lying on the body; in the frame of the chest bone. */
function satchel(s: Shape): void {
  const strap: [number, number, number][] = [];
  // [turn round the body, height above the chest bone, radius there]
  for (const [a, y, r] of [[1.25, 0.34, 0.29], [0.75, 0.31, 0.325], [0.25, 0.25, 0.34], [-0.25, 0.18, 0.345], [-0.7, 0.11, 0.365], [-1.0, 0.06, 0.39]] as const) {
    strap.push([Math.sin(a) * (r + 0.02), y, 0.012 + Math.cos(a) * (r + 0.02)]);
  }
  s.tube(strap, 0.022, '#6a3f22', 24);
  const turn: [number, number, number] = [0, -0.82, 0.05];
  s.add(new RoundedBoxGeometry(0.25, 0.2, 0.11, 3, 0.04), '#9a5a2c', { at: [-0.34, 0.01, 0.31], turn });
  s.add(new RoundedBoxGeometry(0.262, 0.09, 0.125, 3, 0.035), '#7c4320', { at: [-0.34, 0.075, 0.31], turn });
  s.add(new IcosahedronGeometry(0.022, 1), '#e2b04a', { at: [-0.386, 0.042, 0.356] });
  // Two letters peeping out.
  s.add(new BoxGeometry(0.11, 0.07, 0.012), '#f3e6c6', { at: [-0.365, 0.135, 0.285], turn: [0, -0.82, 0.2] });
  s.add(new BoxGeometry(0.1, 0.07, 0.012), '#fff6e0', { at: [-0.3, 0.13, 0.34], turn: [0, -0.82, -0.15] });
}

/** A warm room as far as it can be seen from outside, darker towards the jambs and the floor. */
function room(): BufferGeometry {
  const plane = new PlaneGeometry(1.04, 2.1, 6, 8);
  plane.translate(0, 1.05, 0);
  const position = plane.getAttribute('position');
  const colour = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i) / 0.52, y = position.getY(i) / 2.1;
    const k = (1 - 0.62 * x * x) * (0.42 + 0.58 * Math.sin(Math.PI * Math.min(0.9, 0.18 + y * 0.72)));
    colour.set([1.05 * k, 0.52 * k, 0.19 * k], i * 3);
  }
  plane.setAttribute('color', new BufferAttribute(colour, 3));
  return plane;
}

/** What stands in that room, flat against its back wall: boards, panelling, a picture, a coat rail, a little tree and a lamp. */
function furnishings(s: Shape): void {
  const flat: [number, number, number] = [1, 1, 0.08];
  const slab = (x: number, y: number, w: number, h: number, tint: string, z = 0.008) => s.add(new BoxGeometry(w, h, 0.004), tint, { at: [x, y, z] });
  slab(0, 0.06, 1.04, 0.12, '#6b3d22');
  slab(0, 0.45, 1.04, 0.66, '#a5663a', 0.004);
  for (const x of [-0.34, 0, 0.34]) slab(x, 0.45, 0.022, 0.66, '#7c4828');
  slab(0, 0.8, 1.04, 0.045, '#6b3d22');
  // A winter picture.
  slab(-0.24, 1.52, 0.3, 0.24, '#6b3d22');
  slab(-0.24, 1.52, 0.24, 0.18, '#4c6c94', 0.012);
  for (const [y, r] of [[1.48, 0.045], [1.545, 0.03]] as const) s.add(new IcosahedronGeometry(r, 1), '#f3ead8', { at: [-0.24, y, 0.016], scale: flat });
  // Coats on their rail.
  slab(0.27, 1.66, 0.36, 0.035, '#6b3d22');
  slab(0.18, 1.39, 0.085, 0.5, '#a8323a', 0.012);
  for (const y of [1.2, 1.3]) slab(0.18, y, 0.087, 0.022, '#e8cfa0', 0.016);
  s.add(new IcosahedronGeometry(0.085, 2), '#2f6a5a', { at: [0.36, 1.63, 0.014], scale: [1.1, 0.8, 0.08] });
  s.add(new IcosahedronGeometry(0.03, 1), '#e8cfa0', { at: [0.36, 1.71, 0.018], scale: flat });
  // A tree in the corner.
  for (const [y, r, h] of [[0.34, 0.2, 0.3], [0.52, 0.16, 0.27], [0.68, 0.11, 0.23]] as const) s.add(new ConeGeometry(r, h, 10), '#2c5c3c', { at: [0.31, y, 0.012], scale: [1, 1, 0.04] });
  for (const [i, [x, y]] of ([[0.24, 0.29], [0.37, 0.34], [0.3, 0.47], [0.36, 0.55], [0.27, 0.62], [0.32, 0.72]] as const).entries()) {
    s.add(new IcosahedronGeometry(0.022, 1), TINTS[i % TINTS.length]!, { at: [x, y, 0.02], scale: flat });
  }
  s.add(new IcosahedronGeometry(0.035, 0), '#ffe29a', { at: [0.31, 0.82, 0.018], scale: flat });
  // The lamp.
  slab(-0.02, 2.02, 0.012, 0.16, '#5a3a26');
  s.add(new ConeGeometry(0.13, 0.13, 14), '#b3402e', { at: [-0.02, 1.9, 0.012], scale: [1, 1, 0.08] });
  s.add(new IcosahedronGeometry(0.045, 1), '#fff2c0', { at: [-0.02, 1.825, 0.016], scale: flat });
}

export interface Doorframe {
  root: Group;
  /** 0 is shut, 1 swung right open. */
  swing(open: number): void;
}

export interface LaneProps {
  /** The fir, the box and the sledge. */
  readonly root: Group;
  /** Draws the child's sledge after them, on a rope to the mitten that pulls it. */
  trail(brain: Folk, mitten: Object3D | null): void;
  /** A satchel for this chest. */
  satchel(chest: Object3D): void;
  /** A door of this colour, to be placed by the caller. */
  doorway(color: string): Doorframe;
  /** A wrapped parcel, resting on its own base. */
  parcel(paper: string, ribbon: string): Mesh;
  dispose(): void;
}

export function createLaneProps(materials: MaterialLibrary, ground: WorldBuild['groundHeight']): LaneProps {
  const paint = materials.surface('paint', { color: '#ffffff', vertexColors: true });
  const glow = new MeshBasicMaterial({ vertexColors: true });
  glow.color.setScalar(2.4);
  const lit = new MeshBasicMaterial({ vertexColors: true });
  const geometries: BufferGeometry[] = [];
  const keep = <T extends BufferGeometry>(geometry: T): T => {
    geometries.push(geometry);
    return geometry;
  };
  const model = (draw: (shape: Shape) => void, material = paint as Mesh['material']) => {
    const shape = createShape();
    draw(shape);
    const mesh = new Mesh(keep(shape.build()), material);
    mesh.receiveShadow = true;
    return mesh;
  };

  const root = new Group();
  root.name = 'lane-folk';
  const tree = model(fir);
  tree.add(model(bulbs, glow));
  tree.position.set(LANE_FIR.x, ground(LANE_FIR.x, LANE_FIR.z) - 0.02, LANE_FIR.z);
  const box = model(crate);
  box.position.set(LANE_BOX.x, ground(LANE_BOX.x, LANE_BOX.z) - 0.02, LANE_BOX.z);
  box.rotation.y = 0.5;
  const sled = model(sledge);
  sled.rotation.order = 'YXZ';
  const rope = model((s) => s.add(new CylinderGeometry(0.009, 0.009, 1, 5), '#e8d3a2', { at: [0, 0.5, 0] }));
  root.add(tree, box, sled, rope);
  const hand = new Vector3(), tie = new Vector3(), up = new Vector3(0, 1, 0);
  let placed = false;

  const bag = model(satchel);
  const warm = keep(room());
  return {
    root,
    trail(brain, mitten) {
      const { x, z } = brain.position;
      let dx = x - sled.position.x, dz = z - sled.position.z;
      let gap = Math.hypot(dx, dz);
      // Set down behind them at first, and again after a jump, as on loading.
      if (!placed || gap > 2) {
        placed = true;
        dx = Math.sin(brain.heading) * TRAIL;
        dz = Math.cos(brain.heading) * TRAIL;
        gap = TRAIL;
        sled.position.x = x - dx;
        sled.position.z = z - dz;
      } else if (gap > 0) {
        const pull = (gap - TRAIL) / gap;
        sled.position.x += dx * pull;
        sled.position.z += dz * pull;
      }
      const ux = dx / gap, uz = dz / gap;
      const front = ground(sled.position.x + ux * 0.3, sled.position.z + uz * 0.3);
      const back = ground(sled.position.x - ux * 0.3, sled.position.z - uz * 0.3);
      sled.position.y = (front + back) / 2;
      sled.rotation.set(-Math.atan2(front - back, 0.6), Math.atan2(dx, dz), 0);
      rope.visible = mitten !== null;
      if (!mitten) return;
      mitten.getWorldPosition(hand);
      tie.set(sled.position.x + ux * 0.34, sled.position.y + 0.19, sled.position.z + uz * 0.34);
      rope.position.copy(tie);
      hand.sub(tie);
      const length = hand.length();
      rope.quaternion.setFromUnitVectors(up, hand.normalize());
      rope.scale.set(1, Math.min(length, 1.5), 1);
    },
    satchel(chest) {
      chest.add(bag);
    },
    doorway(color) {
      const frame = new Group();
      const inside = new Mesh(warm, lit);
      const leaf = new Group();
      // Hinged on the side away from where parcels are left.
      leaf.position.set(-0.52, 0, 0.02);
      leaf.add(model((s) => {
        for (let i = 0; i < 5; i++) s.add(new RoundedBoxGeometry(0.205, 2.08, 0.05, 1, 0.012), color, { at: [0.104 + i * 0.208, 1.05, 0] });
        for (const y of [0.34, 1.72]) s.add(new RoundedBoxGeometry(0.98, 0.09, 0.07, 1, 0.014), color, { at: [0.52, y, 0] });
        s.add(new TorusGeometry(0.19, 0.055, 8, 22), '#1f5b43', { at: [0.52, 1.35, 0.06] });
        for (const side of [-1, 1]) s.add(new TorusGeometry(0.05, 0.02, 6, 12), '#b3262e', { at: [0.52 + side * 0.05, 1.14, 0.09] });
        s.add(new IcosahedronGeometry(0.04, 1), '#e2b04a', { at: [0.9, 0.98, 0.05] });
      }));
      frame.add(inside, model(furnishings, lit), leaf);
      return {
        root: frame,
        swing(open) {
          leaf.rotation.y = -1.9 * open;
        },
      };
    },
    parcel(paper, ribbon) {
      return model((s) => {
        s.add(new RoundedBoxGeometry(0.36, 0.28, 0.3, 2, 0.022), paper);
        s.add(new BoxGeometry(0.055, 0.288, 0.308), ribbon);
        s.add(new BoxGeometry(0.368, 0.05, 0.308), ribbon);
        for (const side of [-1, 1]) s.add(new TorusGeometry(0.046, 0.016, 6, 14), ribbon, { at: [side * 0.046, 0.17, 0], turn: [0.3, 0, side * 0.5] });
      });
    },
    dispose() {
      root.removeFromParent();
      bag.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      glow.dispose();
      lit.dispose();
    },
  };
}
