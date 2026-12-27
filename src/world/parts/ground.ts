import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { FAR, linearRgb, MID, NEAR, template, type Builder } from '../kit/builder';
import { InstanceSet } from '../kit/instances';
import { fbm2, lerp, noise2, smoothstep, steps } from '../kit/math';
import { surface } from '../kit/shapes';
import { cushionModel, SNOW } from '../kit/snow';
import { ALLEY, COURT, STREET, streetDistance, streetX, WALKS } from '../layout';
import { doorOf, gateOf, LANE, LANE_FIELD, LANE_HOMES, laneRise } from '../lanePlan';
import { BRANCHES, CAROUSEL, FIELD, WAY } from '../marketPlan';
import type { Site } from '../site';
import { cityHeight, ground, groundHeight, SETT_TOP, survey } from '../terrain';

/** Dry snow, the wet slush between bare setts, and what sky light a hollow loses by channel. */
const DRY = linearRgb(SNOW), WET = linearRgb('#b3c1da'), HOLLOW = [0.46, 0.37, 0.2] as const;

/** Distance to the edge of a tile within which it is drawn finely. Relief of a few centimetres is lost beyond. */
export const GROUND_REACH = 11;

/**
 * A grid of ground heights, surveyed once and then cut into tiles. Two layers share one rounded surface: packed snow
 * where people walk, loose snow beside it. Tiles near the camera show every line of the grid. Distant ones take
 * every `step`-th line with the heights between them averaged, and neighbours of both kinds agree along their border.
 */
class Sheet {
  private readonly xs: Float32Array;
  private readonly zs: Float32Array;
  private readonly packed: Float32Array;
  private readonly loose: Float32Array;
  private readonly fresh: Float64Array;
  private readonly bare: Float32Array;
  /** How much deeper than its surroundings a place lies, 0..1. Ruts and footmarks get less light from the sky. */
  private readonly dip: Float32Array;
  private readonly wall: Float32Array;
  /** Averaged layers at every `step`-th line. */
  private readonly farPacked: Float32Array;
  private readonly farLoose: Float32Array;
  private readonly farDip: Float32Array;
  private readonly farColumns: number;

  constructor(
    private readonly columns: number,
    private readonly rows: number,
    private readonly step: number,
    at: (i: number, j: number, point: [number, number]) => void,
    drop: number | ((x: number, z: number) => number) = 0,
    /** Tone of bare places in the distance, where the renderer lets the single stones sink into the slush. */
    private readonly worn: readonly [number, number, number] = WET,
  ) {
    if ((columns - 1) % step || (rows - 1) % step) throw new Error(`grid of ${columns} x ${rows} lines does not divide by ${step}`);
    const n = columns * rows, out = ground();
    const point: [number, number] = [0, 0];
    const field = () => new Float32Array(n);
    this.fresh = new Float64Array(n);
    [this.xs, this.zs, this.packed, this.loose, this.bare, this.wall] = [field(), field(), field(), field(), field(), field()];
    for (let j = 0, k = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++, k++) {
        at(i, j, point);
        const [x, z] = point;
        survey(x, z, out);
        this.xs[k] = x;
        this.zs[k] = z;
        const low = typeof drop === 'number' ? drop : drop(x, z);
        this.packed[k] = out.packed - low;
        this.loose[k] = out.loose - low;
        this.bare[k] = out.bare;
        this.wall[k] = out.wall;
      }
    }
    this.farColumns = (columns - 1) / step + 1;
    this.farPacked = this.average(this.packed);
    this.farLoose = this.average(this.loose);
    this.dip = this.hollows();
    this.farDip = this.average(this.dip);
  }

  private hollows(): Float32Array {
    const { columns, rows, packed, loose } = this;
    const top = packed.map((h, k) => Math.max(h, loose[k]));
    const smooth = (from: Float32Array, stride: number) => {
      const to = new Float32Array(from.length);
      for (let j = 0, k = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++, k++) {
          const at = stride === 1 ? i : j, last = (stride === 1 ? columns : rows) - 1;
          let sum = 0;
          for (let u = -3; u <= 3; u++) sum += from[k + (Math.min(last, Math.max(0, at + u)) - at) * stride];
          to[k] = sum / 7;
        }
      }
      return to;
    };
    return smooth(smooth(top, 1), columns).map((h, k) => Math.max(0, Math.min(1, (h - top[k]) / 0.038)));
  }

  private average(from: Float32Array): Float32Array {
    const { step, columns, rows, farColumns } = this;
    const farRows = (rows - 1) / step + 1;
    const to = new Float32Array(farColumns * farRows);
    for (let j = 0; j < farRows; j++) {
      for (let i = 0; i < farColumns; i++) {
        let sum = 0, weight = 0;
        for (let v = 1 - step; v < step; v++) {
          for (let u = 1 - step; u < step; u++) {
            const c = i * step + u, r = j * step + v;
            if (c < 0 || r < 0 || c >= columns || r >= rows) continue;
            const w = (step - Math.abs(u)) * (step - Math.abs(v));
            sum += from[r * columns + c] * w;
            weight += w;
          }
        }
        to[j * farColumns + i] = sum / weight;
      }
    }
    return to;
  }

  /** Height of the distant version at any fine grid point on one of its lines. */
  private between(far: Float32Array, i: number, j: number): number {
    const { step, farColumns } = this;
    const p = i / step, q = j / step;
    const a = Math.floor(p), c = Math.floor(q), u = p - a, v = q - c;
    const k = c * farColumns + a;
    if (u) return lerp(far[k], far[k + 1], u);
    return v ? lerp(far[k], far[k + farColumns], v) : far[k];
  }

  tile(b: Builder, i0: number, i1: number, j0: number, j1: number): void {
    const { step } = this;
    for (const layer of ['packed', 'loose'] as const) {
      b.only(NEAR, () => this.draw(b, layer, i0, i1, j0, j1, 1));
      b.only(MID | FAR, () => this.draw(b, layer, i0, i1, j0, j1, step));
    }
  }

  private draw(b: Builder, layer: 'packed' | 'loose', i0: number, i1: number, j0: number, j1: number, step: number): void {
    const { columns, xs, zs, bare, dip, wall, farPacked, farLoose, farDip, fresh } = this;
    const coarse = step > 1;
    const near = layer === 'packed' ? this.packed : this.loose, far = layer === 'packed' ? farPacked : farLoose;
    const key = layer === 'packed' ? 'snowPacked' : 'snow';
    const height = (i: number, j: number) => {
      if (coarse) return this.between(far, i, j);
      // The border of a fine tile follows the coarse lines of its neighbour.
      const border = (i === i0 || i === i1 || j === j0 || j === j1) && (i % this.step === 0 || j % this.step === 0);
      return border ? this.between(far, i, j) : near[j * columns + i];
    };
    // Coarse vertices always land on coarse grid points.
    const level = coarse ? (i: number, j: number) => far[(j / step) * this.farColumns + i / step] : (i: number, j: number) => near[j * columns + i];
    const gap = (i: number, j: number) => {
      if (coarse) {
        const k = (j / step) * this.farColumns + i / step;
        return farPacked[k] - farLoose[k];
      }
      const k = j * columns + i;
      return this.packed[k] - this.loose[k];
    };
    const width = (i1 - i0) / step + 1;
    const ids = new Int32Array(width * ((j1 - j0) / step + 1)).fill(-1);
    const vertex = (i: number, j: number): number => {
      const slot = ((j - j0) / step) * width + (i - i0) / step;
      if (ids[slot] >= 0) return ids[slot];
      const k = j * columns + i;
      const l = Math.max(0, i - step), r = Math.min(columns - 1, i + step), d = Math.max(0, j - step), u = Math.min(this.rows - 1, j + step);
      const ax = xs[j * columns + r] - xs[j * columns + l], ay = level(r, j) - level(l, j), az = zs[j * columns + r] - zs[j * columns + l];
      const bx = xs[u * columns + i] - xs[d * columns + i], by = level(i, u) - level(i, d), bz = zs[u * columns + i] - zs[d * columns + i];
      const x = xs[k], z = zs[k];
      // Both tones agree where the layers meet, so the border shows as texture and not as an outline.
      const clean = fresh[k] || (fresh[k] = 0.95 + 0.08 * noise2(x * 0.5, z * 0.5, 72));
      const shade = layer === 'loose' ? clean : lerp(clean, 0.88 + 0.12 * fbm2(x * 0.7, z * 0.7, 71), smoothstep(0.002, 0.035, gap(i, j)));
      const deep = coarse ? this.between(farDip, i, j) : dip[k];
      const wet = coarse ? this.worn : WET;
      const tone = (c: 0 | 1 | 2) => lerp(DRY[c], wet[c], bare[k]) * (1 - HOLLOW[c] * deep);
      b.rgb(tone(0), tone(1), tone(2));
      ids[slot] = b.v(x, height(i, j), z, ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx, x, z, shade);
      return ids[slot];
    };
    b.use(key, SNOW);
    const over = layer === 'packed' ? 1 : -1;
    for (let j = j0; j < j1; j += step) {
      for (let i = i0; i < i1; i += step) {
        const m = i + step, n = j + step;
        // Left out where the other layer covers all four corners, and inside houses.
        if (Math.max(gap(i, j) * over, gap(m, j) * over, gap(m, n) * over, gap(i, n) * over) < -0.004) continue;
        if (Math.max(wall[j * columns + i], wall[j * columns + m], wall[n * columns + m], wall[n * columns + i]) < -0.45) continue;
        const a = j * columns + i, c = n * columns + m;
        if (Math.abs((xs[c] - xs[a]) * (zs[c] - zs[a])) < 1e-7) continue;
        b.quad(vertex(i, j), vertex(m, j), vertex(m, n), vertex(i, n));
      }
    }
  }
}

/**
 * Domed stone, one unit wide and deep, with its top at zero. It fills one block of the cobble finish, so its rim runs
 * into the pale packed joint of that finish. `kind` picks another block and another outline.
 */
const settModel = (kind: number, corners: number, rings: number) =>
  template((b) => {
    b.use('cobble', '#ffffff');
    const column = [0, 2, 3][kind], row = [0, 1, 2][kind];
    const u0 = ((column + 0.5 - row * 0.5) / 6) * 1.25, v0 = ((row + 0.5) / 8) * 1.25;
    // Way out from the centre, height, and slope of the dome; the last ring lies below the slush.
    const profile = [[0.26, -0.0012, 0.05], [0.42, -0.0058, 0.2], [0.505, -0.0155, 0.75], [0.54, -0.038, 1.4]] as const;
    const used = rings === 4 ? profile : rings === 3 ? profile.slice(1) : [[0.52, -0.026, 0.4] as const];
    const centre = b.v(0, 0, 0, 0, 1, 0, u0, v0, 1.08);
    let last: number[] | null = null;
    for (const [r, y, slope] of used) {
      const ring = Array.from({ length: corners }, (_, k) => {
        const a = ((k + 0.5) / corners) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        // Between a square and a circle, worn differently at each corner.
        const worn = 1 + (noise2(c * 1.3 + kind * 5, s * 1.3, 76) - 0.5) * 0.17;
        const px = Math.sign(c) * Math.abs(c) ** 0.52 * r * worn, pz = Math.sign(s) * Math.abs(s) ** 0.52 * r * worn;
        // The model is squeezed to about 0.15 m, and its slopes grow by as much.
        return b.v(px, y, pz, c * slope * 0.15, 1, s * slope * 0.15, u0 + px * 0.185, v0 + pz * 0.139, r < 0.45 ? 1 : 0.86);
      });
      for (let k = 0; k < corners; k++) {
        const n = (k + 1) % corners;
        // The outline runs from +X towards +Z, so faces turn the other way round to look up.
        if (last) b.quad(last[k], last[n], ring[n], ring[k]);
        else b.tri(centre, ring[n], ring[k]);
      }
      last = ring;
    }
  });

const SETT_TONES = ['#8f9fc6', '#9ca3bf', '#aaa6b2', '#7d8cb0', '#b4adb0', '#7689b0'] as const;

const place = new Vector3(), size = new Vector3(), lean = new Quaternion(), euler = new Euler();
const spot = ground();

/** How deep the snow may cover the middle of a stone whose rim still looks out of it. Patches fade out over such stones. */
const HALF_BURIED = 0.012;

/** Lays one stone if the snow is worn away at this place. `drop` is how much lower than surveyed the snow is drawn here. */
function sett(site: Site, x: number, z: number, w: number, d: number, turn: number, v: number, drop = 0): void {
  survey(x, z, spot);
  if (spot.wall >= 0 && crown(v) + HALF_BURIED >= Math.max(spot.packed, spot.loose)) layStone(site, x, z, w, d, turn, v, drop);
}

/** How high the middle of a stone lies. */
const crown = (v: number) => SETT_TOP + 0.002 + (v - 0.5) * 0.007;

/** On the way to the lake all of them have one shape, which saves six draw calls. */
function layStone(site: Site, x: number, z: number, w: number, d: number, turn: number, v: number, drop: number): void {
  const { assembly, district } = site, top = crown(v);
  const kind = district === 'lake' ? 0 : Math.floor(v * 977) % 3;
  const model = (corners: number, rings: number) => assembly.model(`sett-${kind}-${corners}`, () => settModel(kind, corners, rings));
  const name = `sett-${district}-${kind}`;
  const set = assembly.set(name, () => new InstanceSet(name, district, [{ until: 4.5, model: model(12, 4) }, { until: 11, model: model(8, 3) }, { until: /^(market|lane|lake)$/.test(district) ? 19 : 36, model: model(6, 1) }], { grounded: true, blend: 0.08 }));
  const tilt = (n: number) => (noise2(x * 21, z * 21, 98 + n) - 0.5) * 0.09;
  lean.setFromEuler(euler.set(tilt(0), turn + (v > 0.5 ? Math.PI : 0), tilt(1), 'YXZ'));
  set.addMatrix(new Matrix4().compose(place.set(x, top - drop, z), lean, size.set(w, 1, d)), SETT_TONES[Math.floor(v * 7919) % SETT_TONES.length]);
}

/** A course of stones of different widths from one side to the other. */
function course(from: number, to: number, seed: number, lay: (middle: number, width: number, v: number) => void): void {
  let d = from + noise2(seed * 1.7, 1.3, 77) * 0.12;
  for (let i = 0; d < to; i++) {
    const v = noise2(i * 1.37 + 0.5, seed * 1.91, 74), width = 0.108 + 0.088 * v;
    lay(d + width / 2, width, noise2(i * 2.71, seed * 3.13, 73));
    d += width + 0.006;
  }
}

/** The Row in six pieces, one behind the other. */
export function rowGround(site: Site): void {
  const { north, south } = STREET;
  const z0 = north + 3.4, z1 = south + 2, tiles = 6, lines = 88;
  const across = [...steps(-9, -4.8, 0.26), ...steps(-4.8, 4.8, 0.1).slice(1), ...steps(4.8, 9, 0.26).slice(1)];
  if (across.length % 2 === 0) throw new Error('the Row needs an odd number of lines');
  let z = 0, centre = 0;
  const sheet = new Sheet(across.length, tiles * lines + 1, 2, (i, j, point) => {
    if (i === 0) {
      z = z1 + ((z0 - z1) * j) / (tiles * lines);
      centre = streetX(z);
    }
    point[0] = centre + across[i];
    point[1] = z;
  });
  for (let t = 0; t < tiles; t++) sheet.tile(site.chunk(`row-${t}-ground`, GROUND_REACH).b, 0, across.length - 1, t * lines, (t + 1) * lines);
  if (site.detail < 0.5) return;
  // Setts laid in shallow arcs, as European streets have them.
  for (let z = z0 + 0.1, row = 0; z < z1; z += 0.152, row++) {
    course(-4.4, 4.4, row, (d, width, v) => {
      const fan = ((d + 60) % 1.5) / 1.5 - 0.5;
      const pz = z - fan * fan * 0.62 + (v - 0.5) * 0.014;
      sett(site, streetX(pz) + d, pz, width, 0.136 + v * 0.014, -fan * 0.7 + (v - 0.5) * 0.16, v);
    });
  }
}

/** The plaza in square tiles, so that shovelled banks keep their form far from the tree as well. */
export function squareGround(site: Site): void {
  const half = 34.4, tiles = 5, lines = 96, n = tiles * lines;
  const sheet = new Sheet(n + 1, n + 1, 2, (i, j, point) => {
    // Corners of the grid are pulled in to a circle; houses stand on them anyway.
    const x = -half + (2 * half * i) / n, z = half - (2 * half * j) / n, r = Math.hypot(x, z);
    const k = r > 35 ? 35 / r : 1;
    point[0] = x * k;
    point[1] = z * k;
  });
  for (let j = 0; j < tiles; j++) {
    for (let i = 0; i < tiles; i++) sheet.tile(site.chunk(`square-${i}${j}-ground`, GROUND_REACH).b, i * lines, (i + 1) * lines, j * lines, (j + 1) * lines);
  }
  if (site.detail < 0.5) return;
  // Rings around the tree, then straight rows on the walks.
  for (let r = 8.5, ring = 0; r < 13.1; r += 0.156, ring++) {
    course(0, Math.PI * 2 * r - 0.1, ring + 500, (along, width, v) => {
      const a = along / r, d = r + (v - 0.5) * 0.014;
      sett(site, Math.sin(a) * d, Math.cos(a) * d, width, 0.14 + v * 0.014, a + (v - 0.5) * 0.16, v);
    });
  }
  WALKS.forEach(([dx, dz], i) => {
    const turn = Math.atan2(dx, dz);
    for (let along = 13.1, row = 0; along < 33; along += 0.152, row++) {
      course(-2, 2, row + 900 + i * 200, (across, width, v) => {
        const x = dx * along + dz * across, z = dz * along - dx * across;
        sett(site, x, z, width, 0.136 + v * 0.014, turn + (v - 0.5) * 0.16, v);
      });
    }
  });
}

/** The snow of the court lies a little below that of the street, where both overlap. */
const COURT_DROP = 0.014;

export function courtGround(site: Site): void {
  // Starts below the street patch, which ends nine metres from the bent centre line.
  const x0 = streetX(ALLEY.z) + 8.4, x1 = COURT.x1 + 0.4, z0 = COURT.z0 - 0.4, z1 = COURT.z1 + 0.4, columns = 120, rows = 106;
  const sheet = new Sheet(columns + 1, rows + 1, 2, (i, j, point) => {
    point[0] = x0 + ((x1 - x0) * i) / columns;
    point[1] = z1 + ((z0 - z1) * j) / rows;
  }, COURT_DROP);
  sheet.tile(site.chunk('row-court-ground', GROUND_REACH).b, 0, columns, 0, rows);
  if (site.detail < 0.5) return;
  for (let z = COURT.z0, row = 0; z < COURT.z1; z += 0.152, row++) {
    course(x0 + 0.4, COURT.x1, row + 2000, (x, width, v) => sett(site, x, z + (v - 0.5) * 0.014, width, 0.136 + v * 0.014, (v - 0.5) * 0.16, v, COURT_DROP));
  }
}

/** North of this line, just behind the sign, the setts are laid by the way to the lake. */
const WORN_FROM = -18.2;

/** The market in twelve tiles. Below the arch it slips under the edge of the plaza. */
export function marketGround(site: Site): void {
  const { x0, x1, z0, z1 } = FIELD, across = 4, down = 3, lines = 112, rows = 108;
  const sheet = new Sheet(across * lines + 1, down * rows + 1, 2, (i, j, point) => {
    point[0] = x0 + ((x1 - x0) * i) / (across * lines);
    point[1] = z1 + ((z0 - z1) * j) / (down * rows);
  }, (x) => (x < 35.2 ? COURT_DROP : 0), linearRgb('#80767c'));
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) sheet.tile(site.chunk(`market-${i}${j}-ground`, GROUND_REACH).b, i * lines, (i + 1) * lines, j * rows, (j + 1) * rows);
  if (site.detail < 0.5) return;
  // Straight courses along the ways, which bend with them.
  const lane = (points: readonly (readonly [number, number])[], half: number, seed: number) => {
    let row = seed, next = 0;
    for (let i = 1; i < points.length; i++) {
      const [px, pz] = points[i - 1], l = Math.hypot(points[i][0] - px, points[i][1] - pz), dx = (points[i][0] - px) / l, dz = (points[i][1] - pz) / l;
      // Each course turns a little towards the direction of the next stretch.
      const turnOf = (k: number) => { const p = points[Math.max(0, k - 1)], q = points[Math.min(points.length - 1, k + 1)]; return Math.atan2(q[0] - p[0], q[1] - p[1]); };
      const from = turnOf(i - 1), to = turnOf(i);
      for (; next < l; next += 0.152, row++) {
        const turn = lerp(from, to, next / l), nx = Math.cos(turn), nz = -Math.sin(turn), cx = px + dx * next, cz = pz + dz * next;
        // Behind the sign the setts belong to the way to the lake.
        if (cx < 34.2 || (cx > 78 && cz < WORN_FROM)) continue;
        course(-half, half, row, (side, width, v) => sett(site, cx + nx * side, cz + nz * side, width, 0.136 + v * 0.014, turn + (v - 0.5) * 0.16, v));
      }
      next -= l;
    }
  };
  lane(WAY, 1.9, 3000);
  BRANCHES.forEach((branch, i) => lane(branch, 1.3, 4000 + i * 300));
  for (let r = CAROUSEL.ring - 1.7, ring = 0; r < CAROUSEL.ring + 1.8; r += 0.156, ring++) {
    course(0, Math.PI * 2 * r - 0.1, ring + 5000, (along, width, v) => {
      const a = along / r, d = r + (v - 0.5) * 0.014, x = CAROUSEL.x + Math.sin(a) * d, z = CAROUSEL.z + Math.cos(a) * d;
      // Where the way arrives, its own courses run on.
      if (x < 68.4 && Math.abs(z) < 1.9) return;
      sett(site, x, z, width, 0.14 + v * 0.014, a + (v - 0.5) * 0.16, v);
    });
  }
}

/** Lantern Lane in twelve tiles, on the slope of its hill. Below the arch it slips under the edge of the plaza. */
export function laneGround(site: Site): void {
  const { x0, x1, z0, z1 } = LANE_FIELD, across = 4, down = 3, lines = 108;
  const low = (x: number, z: number) => (x > -35.5 ? COURT_DROP : 0) - laneRise(x, z);
  const sheet = new Sheet(across * lines + 1, down * lines + 1, 2, (i, j, point) => {
    point[0] = x0 + ((x1 - x0) * i) / (across * lines);
    point[1] = z1 + ((z0 - z1) * j) / (down * lines);
  }, low, linearRgb('#80767c'));
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) sheet.tile(site.chunk(`lane-${i}${j}-ground`, GROUND_REACH).b, i * lines, (i + 1) * lines, j * lines, (j + 1) * lines);
  if (site.detail < 0.5) return;
  const pave = (points: readonly (readonly [number, number])[], half: number, seed: number) => {
    const turnOf = (k: number) => { const p = points[Math.max(0, k - 1)], q = points[Math.min(points.length - 1, k + 1)]; return Math.atan2(q[0] - p[0], q[1] - p[1]); };
    let row = seed, next = 0;
    for (let i = 1; i < points.length; i++) {
      const [px, pz] = points[i - 1], l = Math.hypot(points[i][0] - px, points[i][1] - pz), dx = (points[i][0] - px) / l, dz = (points[i][1] - pz) / l;
      // The shorter way round, because the lane turns through south.
      const from = turnOf(i - 1), turn = ((turnOf(i) - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      for (; next < l; next += 0.152, row++) {
        const a = from + (turn * next) / l, nx = Math.cos(a), nz = -Math.sin(a), cx = px + dx * next, cz = pz + dz * next;
        if (cx > -34.4) continue;
        course(-half, half, row, (side, width, v) => {
          const x = cx + nx * side, z = cz + nz * side;
          sett(site, x, z, width, 0.136 + v * 0.014, a + (v - 0.5) * 0.16, v, low(x, z));
        });
      }
      next -= l;
    }
  };
  pave(LANE.map(([x, z]) => [x, z] as const), 1.95, 6000);
  LANE_HOMES.forEach((lot, i) => {
    const gate = gateOf(lot), door = doorOf(lot, 1), l = Math.hypot(door[0] - gate.x, door[1] - gate.z);
    pave([[gate.x - ((door[0] - gate.x) / l) * 0.9, gate.z - ((door[1] - gate.z) / l) * 0.9], door], 0.7, 7000 + i * 200);
  });
}

/** Old setts in straight courses across a way that is drawn as plain snow, wherever `bare` says that feet have worn it off. */
export function wornSetts(site: Site, start: number, end: number, half: number, at: (s: number) => { x: number; z: number; dx: number; dz: number }, bare: (x: number, z: number) => number): void {
  if (site.detail < 0.5) return;
  for (let s = start, row = 8000; s < end; s += 0.152, row++) {
    const { x, z, dx, dz } = at(s), turn = Math.atan2(dx, dz);
    if (z > WORN_FROM) continue;
    course(-half, half, row, (side, width, v) => {
      const px = x + dz * side, pz = z - dx * side;
      if (bare(px, pz) > 0.45 + 0.3 * v) layStone(site, px, pz, width, 0.136 + v * 0.014, turn + (v - 0.5) * 0.16, v, 0);
    });
  }
}

/** Height of the quiet snow beyond the streets. It dips below the ground of the districts. */
export function quietSnow(x: number, z: number): number {
  const away = streetDistance(x, z);
  return (z < -20 && (x > 57 || z < -46)) || away <= 0 ? -0.12 : -0.12 + (cityHeight(x, z) + 0.12) * smoothstep(3, 11, away);
}

/** Quiet snow beyond the streets, drawn coarsely and kept just below the detailed patches. */
export function outerGround(site: Site): void {
  const { b } = site;
  const xs = steps(-122, 122, 4), zs = steps(100 + 30, -100, 4);
  b.use('snow', SNOW, 0.96);
  surface(b, xs.length, zs.length, (i, j, out) => {
    const x = xs[i], z = zs[j];
    out[0] = x;
    out[1] = quietSnow(x, z);
    out[2] = z;
  }, { uv: (i, j) => [xs[i], zs[j]] });
}

/** Lumps thrown up by shovels, lying along the edge of a cleared walk. */
export function clods(site: Site, points: readonly (readonly [number, number])[], spread: number, perMetre = 3): void {
  const { assembly, dice, district } = site;
  const set = assembly.set(`clod-${district}`, () => new InstanceSet(`clod-${district}`, district, [
    { until: 8, model: assembly.model('clod-near', () => cushionModel(12, 6, 3)) },
    { until: 26, model: assembly.model('clod-far', () => cushionModel(6, 3, 3)) },
  ]));
  for (let i = 1; i < points.length; i++) {
    const [p, q] = [points[i - 1], points[i]];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    // Every shovelful breaks into one or two lumps and a scatter of crumbs.
    for (let n = Math.round((l * perMetre) / 5 + dice.next() - 0.5); n > 0; n--) {
      const t = dice.next();
      const cx = p[0] + (q[0] - p[0]) * t + dice.spread(spread), cz = p[1] + (q[1] - p[1]) * t + dice.spread(spread);
      for (let k = 0; k < 6; k++) {
        const x = cx + dice.spread(0.12 + k * 0.07), z = cz + dice.spread(0.12 + k * 0.07);
        const s = k ? dice.range(0.02, 0.06) : dice.range(0.07, 0.13);
        set.add([x, groundHeight(x, z) - s * 0.25, z], [s, s * dice.range(0.6, 0.95), s * dice.range(0.7, 1.1)], dice.range(0, 6));
      }
    }
  }
}
