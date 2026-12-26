import { Mesh, Quaternion, Vector3, type BufferAttribute, type BufferGeometry, type Object3D } from 'three';
import type { ColliderDesc, Door, LampDesc, Vec3 } from '../../contracts';
import { Builder, CLOSE, FAR, MID, NEAR, type MeshBuffer, type Moving } from '../kit/builder';
import { ball, box, pad, tube } from '../kit/shapes';
import { BRASS, IRON, TIMBER } from '../palette';
import type { Site } from '../site';
import { twigModel } from './fir';
import { bow } from './greenery';
import { HALL, hallMaterial, lightHall } from './hallway';
import type { DoorStyle } from './openings';

/** Doors that open. The leaf stays in the buffers of its house, so it costs no draw call and changes its detail with the house. */

/** What the building of a house leaves behind for its door. All places are in the world. */
export interface DoorPlan {
  hall: Builder;
  leaf: readonly Moving[];
  /** Two points on the line of the hinges. */
  foot: Vec3;
  head: Vec3;
  /** Direction in which the leaf turns inwards. */
  way: 1 | -1;
  threshold: Vec3;
  outward: Vec3;
  /** Where somebody stands behind the corner of the hallway. */
  corner: Vec3;
  width: number;
  /** Lamps of the hallway, and the place from which light falls into the snow: before the door, where the leaf is not in its way. */
  lamps: Vec3[];
  glow: Vec3;
}

export interface HingedDoor extends Door {
  /** Fills the way in while the door is shut. It is one of the colliders of the world; take it away to let Pip in. */
  readonly leaf: ColliderDesc;
  /** Round the corner of the hallway, where nobody in the street can see: `depth` straight in, then across to here. */
  readonly inside: Vec3;
  /** Light that falls out into the street. Its strength follows the leaf. */
  readonly lamp: LampDesc;
}

/** How far a door opens: past the wall of the hallway, into a niche that leaves the way in clear. */
const WIDE = 1.8;
/** Inner face of the leaf. The line of its hinges lies in this plane. */
const BACK = -0.26, FRONT = -0.2;
/** Width of the stops that narrow the opening on either side. */
const STOP = 0.032;

/** The leaf in its closed place. Origin on the threshold, like the door around it. */
export function doorLeaf(site: Site, s: DoorStyle, { id, side }: { id: string; side: -1 | 1 }): void {
  const { b, dice } = site;
  const { w, h } = s, hinge = (-side * w) / 2;
  const leaf = b.moving(() => {
    const lw = w - 0.022, y0 = 0.012, y1 = h - 0.014, planks = 5, pw = lw / planks, gw = (pw * 3) / 2;
    const low = h * 0.41, high = h * 0.87, mid = (FRONT + BACK) / 2;
    for (let i = 0; i < planks; i++) {
      b.use('planks', s.color, dice.range(0.86, 1.1));
      const x = -lw / 2 + pw * (i + 0.5), glazed = i > 0 && i < planks - 1;
      box(b, x, (y0 + (glazed ? low : y1)) / 2, mid, pw - 0.004, (glazed ? low : y1) - y0, FRONT - BACK, 0.009);
    }
    // Dark core, so that no light falls through the joints.
    b.use('planks', s.color, 0.3);
    box(b, 0, (y0 + low) / 2, mid, lw - 0.02, low - y0 - 0.02, 0.03, 0.002);
    // Raised field with a moulding below the glass.
    const fy = (0.26 + low - 0.05) / 2, fh = low - 0.05 - 0.26;
    b.use('planks', s.color, 1.2);
    pad(b, 0, fy, pw * 3 - 0.04, fh, FRONT - 0.004, FRONT + 0.02, 0.018);
    b.use('planks', s.color, 0.9);
    pad(b, 0, fy, pw * 3 - 0.13, fh - 0.09, FRONT + 0.015, FRONT + 0.03, 0.02);

    b.use(`window/${s.variant ?? 0}`);
    b.quad(b.v(-gw, low, FRONT, 0, 0, 1, 0, 0), b.v(gw, low, FRONT, 0, 0, 1, 1, 0), b.v(gw, high, FRONT, 0, 0, 1, 1, 1), b.v(-gw, high, FRONT, 0, 0, 1, 0, 1));
    b.quad(b.v(gw, low, BACK + 0.015, 0, 0, -1, 0, 0), b.v(-gw, low, BACK + 0.015, 0, 0, -1, 1, 0), b.v(-gw, high, BACK + 0.015, 0, 0, -1, 1, 1), b.v(gw, high, BACK + 0.015, 0, 0, -1, 0, 1));
    b.use('planks', s.color, 1.12);
    const rail = (y: number, tall: number, z1: number) => box(b, 0, y, (z1 + BACK) / 2, pw * 3 + 0.03, tall, z1 - BACK, 0.012);
    rail(low + 0.005, 0.07, FRONT + 0.035);
    rail((high + y1) / 2, y1 - high, FRONT + 0.02);
    rail(h * 0.64, 0.034, FRONT + 0.022);
    box(b, 0, (low + high) / 2, (FRONT + BACK) / 2 + 0.01, 0.034, high - low, 0.08, 0.008);
    for (const end of [-1, 1]) box(b, end * gw, (low + high) / 2, (FRONT + BACK) / 2 + 0.008, 0.03, high - low, 0.078, 0.008);

    // Brass foot plate, straps of the hinges, and the handle on the free side.
    b.use('paint', '#c8923c');
    pad(b, 0, 0.125, lw - 0.06, 0.17, FRONT - 0.002, FRONT + 0.008, 0.004);
    b.use('metal', BRASS);
    const grip = side * w * 0.385;
    pad(b, grip, h * 0.46, 0.075, 0.25, FRONT - 0.002, FRONT + 0.012, 0.006);
    const ring: Vec3[] = Array.from({ length: 12 }, (_, i) => [grip + Math.cos((i / 12) * Math.PI * 2) * 0.046, h * 0.445 + Math.sin((i / 12) * Math.PI * 2) * 0.046, FRONT + 0.03]);
    tube(b, ring, 0.01, 5, true);
    ball(b, grip, h * 0.445 + 0.05, FRONT + 0.02, 0.021, 8, 5);
    ball(b, grip, h * 0.45, BACK - 0.03, 0.03, 8, 6);
    b.use('metal', IRON);
    for (const y of [0.31, h - 0.16]) pad(b, hinge + side * 0.18, y, 0.27, 0.036, FRONT - 0.002, FRONT + 0.012, 0.005);
    leafWreath(b, h * 0.655, FRONT + 0.055, w * 0.235);
  });
  // Stops on the frame, against which the leaf shuts. They cover the joints around it.
  b.use('timber', TIMBER.dark, 0.85);
  for (const e of [-1, 1]) box(b, e * (w / 2 - STOP / 2), h / 2, FRONT + 0.034, STOP, h, 0.06, 0.008, 2);
  box(b, 0, h - STOP / 2, FRONT + 0.034, w, STOP, 0.06, 0.008, 2);
  const { corner, length, depth } = HALL, z = -(corner + depth) / 2, p = b.toWorld(0, 0, 0), q = b.toWorld(0, 0, 0.1), l = Math.hypot(q[0] - p[0], q[2] - p[2]);
  site.data.doors.set(id, {
    hall: new Builder(), leaf, foot: b.toWorld(hinge, 0, BACK), head: b.toWorld(hinge, h, BACK), way: side, threshold: p, outward: [(q[0] - p[0]) / l, 0, (q[2] - p[2]) / l],
    corner: b.toWorld(side * (w / 2 + length - 0.5), 0, z), width: w - STOP * 2, lamps: [], glow: b.toWorld(0, 1.5, 0.55),
  });
}

/** Fir wreath as one piece with the leaf. Those on fixed doors are instances, and these would stay behind when it opens. */
function leafWreath(b: Builder, y: number, z: number, radius: number): void {
  const s = 0.55 + radius;
  for (const [level, model, count] of [[NEAR, 1, 12], [MID, 3, 12], [FAR, 4, 8]] as const) {
    b.only(level, () => {
      const twig = twigModel(model);
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        b.at({ x: Math.cos(a) * radius, y: y + Math.sin(a) * radius, z, rz: a }, () => b.stamp(twig, { rx: Math.PI / 2, s }));
      }
    });
  }
  b.only(CLOSE, () => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.75;
      b.use('paint', ['#e2b04a', '#c8303a'][i % 2], 1.2);
      ball(b, Math.cos(a) * radius, y + Math.sin(a) * radius, z + 0.07, 0.024, 9, 6);
    }
  });
  bow(b, 0, y - radius * 0.98, z + 0.08, radius * 0.52);
}

interface Piece {
  position: BufferAttribute;
  normal: BufferAttribute;
  places: Float32Array;
  normals: Float32Array;
  /** Where the leaf lies in both attributes. Handed to the renderer again and again, so that moving it makes no garbage. */
  from: number;
  ranges: readonly [{ start: number; count: number }, { start: number; count: number }];
}

const quaternion = new Quaternion(), axis = new Vector3(), point = new Vector3();

class SwingingDoor implements HingedDoor {
  readonly position: Vec3;
  readonly facing: number;
  readonly width: number;
  readonly depth = HALL.reach;
  readonly inside: Vec3;
  readonly lamp: LampDesc;
  private readonly pieces: Piece[];
  private readonly foot: Vector3;
  private readonly line: Vector3;
  private readonly way: number;
  private amount = 0;

  constructor(plan: DoorPlan, geometries: ReadonlyMap<MeshBuffer, BufferGeometry>, readonly leaf: ColliderDesc, private readonly hall: Mesh) {
    this.position = plan.threshold;
    this.facing = Math.atan2(plan.outward[0], plan.outward[2]);
    this.width = plan.width;
    this.inside = plan.corner;
    this.way = plan.way;
    this.foot = new Vector3(...plan.foot);
    // The house leans a little, and its door turns about the leaning post.
    this.line = new Vector3(...plan.head).sub(this.foot).normalize();
    this.lamp = { position: plan.glow, color: '#ffb866', intensity: 0, range: 7, district: 'row', alwaysOn: true };
    this.pieces = plan.leaf.map(({ buffer, from, to }) => {
      const geometry = geometries.get(buffer)!, position = geometry.getAttribute('position') as BufferAttribute, normal = geometry.getAttribute('normal') as BufferAttribute;
      return {
        position, normal, places: (position.array as Float32Array).slice(from * 3, to * 3), normals: (normal.array as Float32Array).slice(from * 3, to * 3), from: from * 3,
        ranges: [{ start: 0, count: 0 }, { start: 0, count: 0 }],
      };
    });
  }

  setOpen(amount: number): void {
    const next = Math.min(1, Math.max(0, amount));
    if (next === this.amount) return;
    this.amount = next;
    this.hall.visible = next > 0;
    this.lamp.intensity = LIGHT * Math.min(1, next * 1.4);
    quaternion.setFromAxisAngle(axis.copy(this.line), this.way * WIDE * next);
    for (const { position, normal, places, normals, from, ranges } of this.pieces) {
      const p = position.array, n = normal.array;
      for (let i = 0; i < places.length; i += 3) {
        if (next === 0) point.fromArray(places, i);
        else point.fromArray(places, i).sub(this.foot).applyQuaternion(quaternion).add(this.foot);
        point.toArray(p, from + i);
        point.fromArray(normals, i);
        if (next !== 0) point.applyQuaternion(quaternion);
        point.toArray(n, from + i);
      }
      this.send(position, ranges[0], from, places.length);
      this.send(normal, ranges[1], from, places.length);
    }
  }

  private send(attribute: BufferAttribute, range: { start: number; count: number }, start: number, count: number): void {
    // The renderer joins neighbouring ranges in place and empties the list once they are sent.
    range.start = start;
    range.count = count;
    if (!attribute.updateRanges.includes(range)) attribute.updateRanges.push(range);
    attribute.needsUpdate = true;
  }
}

/** Candela of the light in an open door. */
const LIGHT = 8;

/** Hangs every door on its hinges, and puts its hallway behind it. A hallway is only drawn while its door is open. */
export function createDoors(plans: ReadonlyMap<string, DoorPlan>, geometries: ReadonlyMap<MeshBuffer, BufferGeometry>, leafOf: (id: string) => ColliderDesc, root: Object3D): Map<string, HingedDoor> {
  const doors = new Map<string, HingedDoor>(), material = hallMaterial();
  for (const [id, plan] of plans) {
    const [buffer] = plan.hall.buffers.values();
    lightHall(buffer, plan.lamps);
    const hall = new Mesh(buffer.toGeometry(true), material);
    hall.name = `hall-${id}`;
    hall.visible = false;
    hall.matrixAutoUpdate = false;
    root.add(hall);
    const door = new SwingingDoor(plan, geometries, leafOf(id), hall);
    // For looking at an open door from the console and in screenshots.
    hall.userData.door = door;
    doors.set(`row-door-${id}`, door);
  }
  return doors;
}
