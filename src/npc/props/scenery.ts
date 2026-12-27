/**
 * The places the errands change: the baker's stand, the fir and its box, the snow walls, the second snowman, the
 * shovelled path, the sledge, lamps newly tended, snow in the air and steam off warm things. It only reads the
 * board and where people are.
 */
import {
  AdditiveBlending, type BufferAttribute, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture,
  DynamicDrawUsage, Float32BufferAttribute, Group, IcosahedronGeometry, InstancedMesh, LinearFilter, type Material,
  Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, Points, PointsMaterial, BufferGeometry as Geometry, Quaternion,
  TorusGeometry, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import type { MaterialLibrary, WorldBuild } from '../../contracts';
import { TRIMMED_FIR } from '../../world/layout';
import { firTips } from '../../world/parts/fir';
import { BAUBLES, type Board, LOAVES, PATH_STEPS } from '../board';
import type { Folk } from '../folk';
import { DRIFT } from '../lake';
import { BAUBLE_BOX, BREAD_STAND, FIR, HEAP, PATH, SNOWMAN, WALL_TURN, WALLS } from '../places';
import type { Arms } from '../pose';
import { createShape, type Shape } from './build';
import { bauble, hat, loaf } from './items';
import { SEAT_HEIGHT } from './sizes';

const SNOW = '#f2f7ff';
const BAUBLE_TINTS = ['#ff3b4e', '#e2b04a', '#3f8cff', '#ff7fb0', '#e2b04a', '#35c46a', '#ff3b4e'];
/** Radii and heights of the three balls of a snowman. */
const BALLS = [[0.31, 0.24], [0.22, 0.64], [0.16, 0.93]] as const;
const HALO_SECONDS = 45;
const STEAM_SOURCES = 10;
const PUFFS = 5;
const LUMPS = 6;

/** A soft round dot, for steam and glows. */
function softDot(): DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5) / 15.5;
      const a = Math.max(0, 1 - d);
      data.set([255, 255, 255, Math.round(255 * a * a)], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** A snow lump, patted rather than round. */
function lump(shape: Shape, radius: number, x: number, y: number, z: number, squash = 0.85, seed = 0): void {
  // Joined corners, or every little face would get its own shade.
  const raw = new IcosahedronGeometry(radius, 2);
  raw.deleteAttribute('uv');
  raw.deleteAttribute('normal');
  const geometry = mergeVertices(raw);
  raw.dispose();
  const position = geometry.getAttribute('position') as BufferAttribute;
  for (let i = 0; i < position.count; i++) {
    const px = position.getX(i) / radius, py = position.getY(i) / radius, pz = position.getZ(i) / radius;
    const bump = 1 + 0.07 * Math.sin(px * 5 + seed) * Math.sin(py * 6 - seed) + 0.05 * Math.sin(pz * 7 + seed * 2);
    position.setXYZ(i, px * radius * bump, py * radius * bump * squash, pz * radius * bump);
  }
  geometry.computeVertexNormals();
  shape.add(geometry, SNOW, { at: [x, y, z] });
}

export interface Actor {
  brain: Folk;
  arms: Arms | null;
}

export interface Scenery {
  readonly root: Group;
  /** The things that stand in one place, so that those out of sight can be left out. */
  readonly stands: readonly Object3D[];
  /** Steam rises here this frame. */
  steam(at: Vector3): void;
  update(time: number): void;
  dispose(): void;
}

export function createScenery(
  materials: MaterialLibrary,
  ground: WorldBuild['groundHeight'],
  board: Board,
  actor: (id: string) => Actor | null,
  chestnutPan: { x: number; z: number },
): Scenery {
  const white = { color: '#ffffff', vertexColors: true };
  const paint = materials.surface('paint', white);
  const snow = materials.surface('snow', white);
  const root = new Group();
  root.name = 'errands';
  const geometries: BufferGeometry[] = [];
  const owned: { dispose(): void }[] = [];
  const soft = softDot();
  owned.push(soft);

  const keep = <T extends BufferGeometry>(geometry: T): T => {
    geometries.push(geometry);
    return geometry;
  };
  const model = (draw: (shape: Shape) => void, material: Material = paint, parent: Object3D = root, casts = false) => {
    const shape = createShape();
    draw(shape);
    const mesh = new Mesh(keep(shape.build()), material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const stands: Group[] = [];
  const stand = (x: number, z: number) => {
    const group = new Group();
    group.position.set(x, ground(x, z), z);
    root.add(group);
    stands.push(group);
    return group;
  };

  // ---------------------------------------------------------------- the drift on Mirror Lake
  // Swept off the ice into a soft heap, where the one who is still learning keeps ending up. Out on the dark ice no
  // lamp reaches it, so it keeps a little of the sky's light of its own, as the banks have theirs baked in.
  const bright = new MeshStandardMaterial({ color: SNOW, vertexColors: true, roughness: 0.95, emissive: '#3b4763' });
  owned.push(bright);
  model((s) => {
    lump(s, 0.6, 0, 0.04, 0, 0.7, 1);
    lump(s, 0.42, 0.55, 0.02, -0.15, 0.6, 3);
    lump(s, 0.45, -0.52, 0.02, 0.12, 0.55, 5);
    lump(s, 0.3, 0.12, 0.02, -0.52, 0.55, 2);
    lump(s, 0.24, -0.3, 0.02, 0.56, 0.5, 4);
  }, bright, stand(DRIFT.x, DRIFT.z));

  // ---------------------------------------------------------------- the baker's stand
  const table = stand(BREAD_STAND.x, BREAD_STAND.z);
  model((s) => {
    // A broad top under a red cloth that hangs well down, so that it reads as a market stand from afar.
    s.add(new RoundedBoxGeometry(0.94, 0.05, 0.62, 2, 0.015), '#8a5a34', { at: [0, 0.6, 0] });
    s.add(new RoundedBoxGeometry(0.98, 0.022, 0.66, 2, 0.008), '#b3262e', { at: [0, 0.632, 0] });
    for (const z of [-0.335, 0.335]) {
      s.add(new RoundedBoxGeometry(0.98, 0.2, 0.014, 1, 0.004), '#b3262e', { at: [0, 0.54, z] });
      s.add(new RoundedBoxGeometry(0.99, 0.036, 0.02, 1, 0.004), '#f3e6c6', { at: [0, 0.49, z] });
      for (let i = 0; i < 9; i++) s.add(new IcosahedronGeometry(0.03, 1), '#f3e6c6', { at: [-0.44 + i * 0.11, 0.44, z], scale: [1, 1, 0.4] });
    }
    for (const x of [-0.42, 0.42]) for (const z of [-0.25, 0.25]) s.tube([[x * 1.06, 0, z * 1.1], [x, 0.58, z]], 0.032, '#5a3a26', 2);
    s.tube([[-0.42, 0.2, 0], [0.42, 0.2, 0]], 0.022, '#5a3a26', 2);
  }, paint, table, true);
  const tray = model((s) => {
    s.add(new RoundedBoxGeometry(0.82, 0.028, 0.46, 2, 0.01), '#a9744a', { at: [0, 0.657, 0] });
  }, paint, table);
  const loaves = Array.from({ length: LOAVES }, (_, i) => {
    const mesh = model((s) => loaf(s, 0, 0, 0, 1.75, 1.25 + (i % 3) * 0.22), paint, table);
    mesh.position.set(-0.29 + i * 0.193, 0.76, i % 2 ? 0.035 : -0.035);
    return mesh;
  });

  // ---------------------------------------------------------------- the fir
  const tree = stand(FIR.x, FIR.z);
  // The fir itself belongs to the street (`TRIMMED_FIR`). Here are only the things that get hung on it.
  const { tub, height: tall, turn } = TRIMMED_FIR, foot = 0.24 * tub;
  const hooks = firTips()
    .map(([x, y, z]) => new Vector3(x * Math.cos(turn) + z * Math.sin(turn), y, z * Math.cos(turn) - x * Math.sin(turn)).multiplyScalar(tall))
    // Within reach, on the ends that stand out, and on the sides that the street sees.
    .filter((p) => p.y > 0.3 && p.y < 1.75 && p.x > -0.12 && Math.hypot(p.x, p.z) > (1 - p.y / tall) * 0.26 * tall);
  // The first one hangs where the helper stands, every other as far as possible from those before.
  const chosen = [hooks.reduce((a, c) => (Math.hypot(c.x - 0.6, c.y - 1, c.z) < Math.hypot(a.x - 0.6, a.y - 1, a.z) ? c : a))];
  const gap = (p: Vector3) => Math.min(...chosen.map((q) => p.distanceTo(q)));
  while (chosen.length < BAUBLES) chosen.push(hooks.reduce((a, c) => (gap(c) > gap(a) ? c : a)));

  const baubleShape = createShape();
  bauble(baubleShape, '#ffffff', 0, 0, 0, 0.075);
  const baubles = new InstancedMesh(keep(baubleShape.build()), paint, BAUBLES);
  const matrix = new Matrix4();
  const tint = new Color();
  for (let i = 0; i < BAUBLES; i++) {
    const { x, y, z } = chosen[i]!;
    matrix.makeTranslation(x, foot + y - 0.085, z);
    baubles.setMatrixAt(i, matrix);
    baubles.setColorAt(i, tint.set(BAUBLE_TINTS[i % BAUBLE_TINTS.length]!));
  }
  baubles.computeBoundingSphere();
  tree.add(baubles);

  const flame = new MeshBasicMaterial({ color: '#ffd27a' });
  flame.color.multiplyScalar(3);
  owned.push(flame);
  const star = model((s) => {
    s.add(new IcosahedronGeometry(0.075, 0), '#ffffff');
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      s.add(new ConeGeometry(0.04, 0.13, 6), '#ffffff', { at: [Math.sin(a) * 0.1, Math.cos(a) * 0.1, 0], turn: [0, 0, -a] });
    }
  }, flame, tree);
  star.position.y = foot + tall + 0.05;
  star.receiveShadow = false;

  const box = stand(BAUBLE_BOX.x, BAUBLE_BOX.z);
  model((s) => {
    for (const [x, z, w, d] of [[0, 0.21, 0.54, 0.04], [0, -0.21, 0.54, 0.04], [0.25, 0, 0.04, 0.4], [-0.25, 0, 0.04, 0.4]] as const) {
      s.add(new RoundedBoxGeometry(w, 0.26, d, 2, 0.01), '#8a5a34', { at: [x, 0.15, z] });
    }
    s.add(new RoundedBoxGeometry(0.5, 0.04, 0.4, 1, 0.01), '#5a3a26', { at: [0, 0.04, 0] });
    for (let i = 0; i < 9; i++) bauble(s, BAUBLE_TINTS[i % BAUBLE_TINTS.length]!, ((i % 3) - 1) * 0.15, 0.26 + (i % 2) * 0.035, (Math.floor(i / 3) - 1) * 0.12, 0.075);
  }, paint, box, true);

  // ---------------------------------------------------------------- snow walls and the new snowman
  WALLS.forEach((wall, w) => {
    const group = stand(wall.x, wall.z);
    group.rotation.y = WALL_TURN;
    model((s) => {
      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 5 - row; i++) lump(s, 0.17 - row * 0.012, (row % 2) * 0.02, 0.09 + row * 0.19, (i - (4 - row) / 2) * 0.25, 0.8, i + row * 3 + w);
      }
      for (let i = 0; i < 3; i++) lump(s, 0.075, w ? 0.27 : -0.27, 0.05, (i - 1) * 0.16 + 0.1, 0.95, i);
    }, snow, group, true);
  });

  const snowman = stand(SNOWMAN.x, SNOWMAN.z);
  // Facing whoever comes to look, from the south-east.
  snowman.rotation.y = 0.5;
  const balls = BALLS.map(([radius, height], i) => {
    const mesh = model((s) => lump(s, radius, 0, 0, 0, 0.92, i * 2.1), snow, snowman);
    mesh.position.y = height;
    return mesh;
  });
  const face = model((s) => {
    for (const x of [-0.055, 0.05]) s.add(new IcosahedronGeometry(0.022, 1), '#1d1f2b', { at: [x, 0.96, 0.148] });
    s.add(new ConeGeometry(0.028, 0.13, 10), '#e8772e', { at: [0, 0.91, 0.2], turn: [Math.PI / 2, 0, 0] });
    for (const y of [0.7, 0.58]) s.add(new IcosahedronGeometry(0.024, 1), '#1d1f2b', { at: [0, y, 0.212] });
    for (const side of [-1, 1]) s.tube([[side * 0.18, 0.66, 0], [side * 0.34, 0.72, 0.03], [side * 0.48, 0.86, 0.02]], 0.014, '#4a2f22', 4);
  }, paint, snowman);
  const crown = model((s) => {
    hat(s, 1.05);
    s.add(new TorusGeometry(0.15, 0.036, 8, 22), '#1f5b43', { at: [0, -0.26, -0.01], turn: [Math.PI / 2, 0, 0] });
  }, paint, snowman);
  crown.position.y = 1.04;

  const rolling = model((s) => lump(s, 1, 0, 0, 0, 0.95, 5), snow);

  // ---------------------------------------------------------------- the path and its heap
  const cobble = materials.surface('cobble');
  const slabs = new InstancedMesh(keep(new RoundedBoxGeometry(0.66, 0.03, 0.86, 1, 0.012)), cobble, PATH_STEPS);
  slabs.receiveShadow = true;
  const ridgeShape = createShape();
  for (const z of [-0.5, 0.5]) for (let i = 0; i < 3; i++) lump(ridgeShape, 0.12, (i - 1) * 0.22, 0.02, z + 0.03 * Math.sin(i * 2), 0.6, i + z);
  const ridges = new InstancedMesh(keep(ridgeShape.build()), snow, PATH_STEPS);
  for (let i = 0; i < PATH_STEPS; i++) {
    const x = PATH[i]!.x - 0.72, z = PATH[i]!.z;
    matrix.makeTranslation(x, ground(x, z) + 0.022, z);
    slabs.setMatrixAt(i, matrix);
    ridges.setMatrixAt(i, matrix);
  }
  slabs.computeBoundingSphere();
  ridges.computeBoundingSphere();
  root.add(slabs, ridges);
  const heap = stand(HEAP.x, HEAP.z);
  model((s) => {
    lump(s, 0.3, 0, 0.1, 0, 0.75, 1);
    lump(s, 0.22, 0.27, 0.07, 0.08, 0.7, 2);
    lump(s, 0.2, -0.24, 0.06, -0.06, 0.7, 3);
    lump(s, 0.16, 0.02, 0.3, 0.02, 0.85, 4);
  }, snow, heap);

  // ---------------------------------------------------------------- the sledge
  const sledge = new Group();
  root.add(sledge);
  model((s) => {
    for (const side of [-0.21, 0.21]) {
      s.tube([[side, 0.03, -0.45], [side, 0.02, 0.1], [side, 0.03, 0.4], [side, 0.12, 0.54], [side, 0.24, 0.5]], 0.026, '#d9a24a', 14);
      for (const z of [-0.28, 0.22]) s.tube([[side, 0.03, z], [side, SEAT_HEIGHT, z]], 0.022, '#5a3a26', 2);
    }
    for (const x of [-0.15, 0, 0.15]) s.add(new RoundedBoxGeometry(0.135, 0.035, 0.82, 2, 0.01), '#b3262e', { at: [x, SEAT_HEIGHT, -0.05] });
    s.tube([[-0.21, 0.24, 0.5], [0, 0.25, 0.52], [0.21, 0.24, 0.5]], 0.022, '#5a3a26', 4);
    s.add(new RoundedBoxGeometry(0.46, 0.2, 0.04, 2, 0.015), '#1f5b43', { at: [0, SEAT_HEIGHT + 0.12, -0.45], turn: [-0.2, 0, 0] });
  }, paint, sledge);
  const rope = model((s) => s.add(new CylinderGeometry(0.012, 0.012, 1, 5), '#e8d3a2', { at: [0, 0.5, 0] }), paint);

  // ---------------------------------------------------------------- snow in the air
  const clodShape = createShape();
  lump(clodShape, 1, 0, 0, 0, 0.9, 7);
  const flying = new InstancedMesh(keep(clodShape.build()), snow, board.flings.length * LUMPS);
  flying.instanceMatrix.setUsage(DynamicDrawUsage);
  flying.frustumCulled = false;
  flying.count = 0;
  root.add(flying);

  // ---------------------------------------------------------------- tended lamps and steam
  const points = (count: number, material: PointsMaterial) => {
    const geometry = keep(new Geometry());
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage));
    geometry.setAttribute('color', new Float32BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage));
    const cloud = new Points(geometry, material);
    cloud.frustumCulled = false;
    owned.push(material);
    root.add(cloud);
    return geometry;
  };
  const halos = points(Math.max(1, board.lamps.length), new PointsMaterial({ size: 1.5, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending }));
  const haloColour = new Color('#ffb65c');
  board.lamps.forEach((lamp, i) => (halos.getAttribute('position') as BufferAttribute).setXYZ(i, lamp.x, ground(lamp.x, lamp.z) + 3.08, lamp.z));
  const steam = points(STEAM_SOURCES * PUFFS, new PointsMaterial({ size: 0.17, map: soft, vertexColors: true, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0.55 }));
  const sources = Array.from({ length: STEAM_SOURCES }, () => new Vector3());
  let steaming = 0;
  const urn = new Vector3(1.72, ground(1.72, 79.75) + 1.3, 79.75);
  const pan = new Vector3(chestnutPan.x, ground(chestnutPan.x, chestnutPan.z) + 1.22, chestnutPan.z);

  const hand = new Vector3();
  const tie = new Vector3();
  const up = new Vector3(0, 1, 0);
  const turned = new Quaternion();
  const size = new Vector3();
  const spot = new Vector3();
  let stroke = -1;
  let flights = 0;

  const shovelled = () => {
    const barnaby = actor('barnaby')?.brain;
    if (!barnaby || barnaby.activity !== 'work' || barnaby.hold !== 'shovel') {
      stroke = -1;
      return;
    }
    // One clod flies each time the blade comes up.
    const next = Math.floor((barnaby.stepTime + 0.45) / 1.2);
    if (next === stroke) return;
    const first = stroke < 0;
    stroke = next;
    if (first) return;
    const { x, z } = barnaby.position;
    board.fling('clod', 0.55, [x - 0.75, ground(x, z) + 0.5, z], [HEAP.x, ground(HEAP.x, HEAP.z) + 0.3, HEAP.z]);
  };

  const fly = () => {
    let used = 0;
    for (const fling of board.flings) {
      const k = (board.time - fling.start) / fling.seconds;
      if (k < 0 || k > 1.5) continue;
      const ball = fling.kind === 'snowball';
      const burst = k > 1;
      const many = burst ? LUMPS : ball ? 1 : 4;
      for (let i = 0; i < many; i++) {
        const t = Math.min(k, 1);
        spot.set(
          fling.from[0] + (fling.to[0] - fling.from[0]) * t,
          fling.from[1] + (fling.to[1] - fling.from[1]) * t + Math.sin(Math.PI * t) * 0.6,
          fling.from[2] + (fling.to[2] - fling.from[2]) * t,
        );
        let radius = ball && !burst ? 0.13 : 0.055;
        const a = i * 2.4;
        if (burst) {
          const spread = (k - 1) * 0.8;
          spot.x += Math.cos(a) * spread;
          spot.z += Math.sin(a) * spread;
          spot.y += spread * (0.6 - (i % 3) * 0.3);
          radius = 0.1 * (1.5 - k) * 2;
        } else if (!ball) {
          spot.x += Math.cos(a) * 0.07;
          spot.y += Math.sin(a * 1.7) * 0.07;
          spot.z += Math.sin(a) * 0.07;
        }
        matrix.compose(spot, turned.identity(), size.setScalar(radius));
        flying.setMatrixAt(used++, matrix);
      }
    }
    if (used === 0 && flights === 0) return;
    flights = used;
    flying.count = used;
    flying.instanceMatrix.needsUpdate = true;
  };

  const towed = () => {
    const { x, z, heading } = board.sledge;
    sledge.position.set(x, ground(x, z), z);
    sledge.rotation.y = heading;
    const arms = actor('hazel')?.arms;
    rope.visible = !!arms && sledge.visible;
    if (!arms) return;
    arms.right.hand.getWorldPosition(hand);
    tie.set(x + Math.sin(heading) * 0.52, ground(x, z) + 0.25, z + Math.cos(heading) * 0.52);
    rope.position.copy(tie);
    hand.sub(tie);
    const length = hand.length();
    rope.quaternion.setFromUnitVectors(up, hand.normalize());
    rope.scale.set(1, Math.min(length, 2), 1);
  };

  const rollBall = () => {
    const pim = actor('pim')?.brain;
    rolling.visible = !!pim && pim.pose === 'push';
    if (!rolling.visible) return;
    const full = BALLS[Math.min(board.stack, BALLS.length - 1)]![0];
    const radius = pim!.activity === 'walk' ? Math.min(full, 0.09 + pim!.stepTime * 0.05) : full;
    const { x, z } = pim!.position;
    const ahead = 0.34 + radius;
    const bx = x + Math.sin(pim!.heading) * ahead, bz = z + Math.cos(pim!.heading) * ahead;
    rolling.position.set(bx, ground(bx, bz) + radius * 0.85, bz);
    rolling.scale.setScalar(radius);
    // Turning over as it goes.
    rolling.rotation.set(pim!.activity === 'walk' ? pim!.stepTime * 2.6 : rolling.rotation.x, pim!.heading, 0, 'YXZ');
  };

  const glow = () => {
    const colour = halos.getAttribute('color') as BufferAttribute;
    for (let i = 0; i < board.lamps.length; i++) {
      const age = board.time - board.tended[i]!;
      const strength = age > HALO_SECONDS ? 0 : Math.min(1, age / 0.5) * (1 - age / HALO_SECONDS) * (age < 1.5 ? 1.5 : 1);
      colour.setXYZ(i, haloColour.r * strength, haloColour.g * strength, haloColour.b * strength);
    }
    colour.needsUpdate = true;
  };

  const rise = (time: number) => {
    const position = steam.getAttribute('position') as BufferAttribute;
    const colour = steam.getAttribute('color') as BufferAttribute;
    for (let s = 0; s < STEAM_SOURCES; s++) {
      const source = s === 0 ? urn : s === 1 ? pan : sources[s - 2]!;
      const live = s < 2 + steaming;
      for (let i = 0; i < PUFFS; i++) {
        const k = (time * 0.55 + i / PUFFS + s * 0.37) % 1;
        const at = s * PUFFS + i;
        const strength = live ? 0.5 * Math.sin(Math.PI * k) : 0;
        position.setXYZ(at, source.x + Math.sin(time * 2 + i * 1.7) * 0.05 * k, source.y + 0.04 + k * 0.42, source.z + Math.cos(time * 1.6 + i) * 0.05 * k);
        colour.setXYZ(at, strength * 0.8, strength * 0.85, strength);
      }
    }
    position.needsUpdate = colour.needsUpdate = true;
    steaming = 0;
  };

  return {
    root,
    stands,
    steam(at) {
      if (steaming < STEAM_SOURCES - 2) sources[steaming++]!.copy(at);
    },
    update(time) {
      tray.visible = board.bread > 0;
      for (let i = 0; i < loaves.length; i++) loaves[i]!.visible = i < board.bread;
      baubles.count = board.baubles;
      star.visible = board.baubles >= BAUBLES;
      star.rotation.z = Math.sin(time * 1.3) * 0.2;
      for (let i = 0; i < balls.length; i++) balls[i]!.visible = i < board.stack;
      face.visible = board.stack >= BALLS.length;
      crown.visible = board.hatted && board.stack >= BALLS.length;
      slabs.count = ridges.count = board.path;
      const grown = 0.45 + 0.17 * board.path;
      heap.scale.setScalar(grown);
      shovelled();
      fly();
      towed();
      rollBall();
      glow();
      rise(time);
    },
    dispose() {
      root.removeFromParent();
      for (const geometry of geometries) geometry.dispose();
      for (const each of owned) each.dispose();
      baubles.dispose();
      slabs.dispose();
      ridges.dispose();
      flying.dispose();
    },
  };
}
