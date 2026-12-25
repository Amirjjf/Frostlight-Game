import {
  DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  Uniform, Vector3, type Group,
} from 'three';
import type { Motion } from '../contracts';
import type { Rig } from './rig';
import { clamp, cos, sin, soften } from './sculpt';
import { waterFragment, waterVertex } from './waterShader';

const poolCount = 4, beads = 10, stars = 12;
const capacity = poolCount + beads + stars;
const attribute = (size: number) => new InstancedBufferAttribute(new Float32Array(size * capacity), size).setUsage(DynamicDrawUsage);

export class Meltwater {
  private readonly centres = attribute(3);
  private readonly shapes = attribute(4);
  private readonly clock = new Uniform(0);
  private readonly poolBounds = new Uniform(new Vector3());
  readonly mesh: Mesh<InstancedBufferGeometry, ShaderMaterial>;
  private readonly pools = Array.from({ length: poolCount }, () => ({ at: new Vector3(), size: 0, life: 0 }));
  private readonly drops = Array.from({ length: beads }, () => ({ at: new Vector3(), falling: false, floor: 0 }));
  private readonly point = new Vector3();
  private readonly other = new Vector3();
  private count = 0;
  private previous = 0;
  private frost = 0;
  private current = -1;
  private drying = false;

  constructor(private readonly root: Group) {
    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute('position', quad.attributes.position);
    geometry.setAttribute('centre', this.centres);
    geometry.setAttribute('shape', this.shapes);
    geometry.instanceCount = 0;
    const material = new ShaderMaterial({
      uniforms: { feet: new Uniform(root.position), clock: this.clock, poolBounds: this.poolBounds },
      transparent: true, depthWrite: false, vertexShader: waterVertex, fragmentShader: waterFragment,
    });
    this.mesh = new Mesh(geometry, material);
    this.mesh.name = 'Meltwater';
    this.mesh.frustumCulled = false;
    root.add(this.mesh);
  }

  private draw(at: Vector3, width: number, height: number, style: number, opacity: number) {
    this.centres.setXYZ(this.count, at.x, at.y, at.z);
    this.shapes.setXYZW(this.count++, width, height, style, opacity);
  }

  private puddles(heat: number, motion: Motion, dt: number) {
    const feet = this.root.position;
    // Frozen debug views and freshly teleported actors have zero vertical
    // speed before the first physics tick reports a floor.
    // Outside the snow takes up the drips. Let the old patch dry where
    // it formed instead of stamping a new flat pool on uneven ground.
    const resting = !this.frost && motion.speed < 0.22 && (motion.grounded || (dt === 0 && motion.verticalSpeed === 0));
    if (!resting || heat <= 0 || (this.current >= 0 && this.pools[this.current].at.distanceToSquared(feet) > 0.04)) {
      this.current = -1;
    }
    if (resting && heat > 0 && this.current < 0) {
      for (let i = 0; i < poolCount; i++) {
        const patch = this.pools[i];
        if (patch.life > 0 && patch.at.distanceToSquared(feet) < 0.04) {
          this.current = i;
          break;
        }
        if (patch.life === 0) this.current = i;
      }
      if (this.current >= 0 && !this.pools[this.current].life) {
        const patch = this.pools[this.current];
        patch.at.copy(feet);
        patch.at.y += 0.009;
        patch.size = 0;
      }
    }
    this.drying = false;
    for (let i = 0; i < poolCount; i++) {
      const patch = this.pools[i];
      if (i === this.current) {
        patch.life = 1;
        patch.size = dt === 0 ? heat : Math.min(heat, patch.size + dt * 0.52);
      } else patch.life = Math.max(0, patch.life - dt / 13);
      if (patch.life <= 0) continue;
      this.drying = true;
      if (patch.at.distanceToSquared(feet) > 18 * 18) continue;
      const radius = (0.36 + 0.25 * Math.sqrt(patch.size)) * (0.53 + 0.47 * patch.life);
      if (i === this.current) this.poolBounds.value.set(patch.at.x, patch.at.z, radius);
      this.draw(patch.at, radius, radius * 0.92, 0, soften(patch.life) * soften(patch.size * 5));
    }
  }

  update(r: Rig, heat: number, motion: Motion, dt: number, t: number) {
    if (!heat && !this.previous && !this.frost && !this.drying && !this.mesh.visible) return;
    this.count = 0;
    this.clock.value = t;
    this.frost = heat < this.previous ? 1 : heat > this.previous ? 0 : Math.max(0, this.frost - 1.8 * dt);
    this.previous = heat;
    this.puddles(heat, motion, dt);
    const base = r.bones[r.base], chest = r.bones[r.chest], p = this.point;
    if (heat || this.frost) chest.updateWorldMatrix(true, false);
    for (let i = 0; i < beads && heat; i++) {
      const drop = this.drops[i];
      const rate = 0.51 + 0.036 * (i % 5);
      const cycle = t * rate + i * 0.347;
      const phase = cycle - Math.floor(cycle);
      const slide = clamp(phase / 0.67);
      const a = i * 2.4 + 0.55 + 0.051 * sin(7 * slide + i);
      const y = 0.548 - 0.344 * slide ** 1.6;
      // Follow the same skirt/chest weights as the sculpt, then let go
      // in world space so the bead cannot follow a turning or jumping Pip.
      if (!drop.falling || slide < 1 || drop.at.distanceToSquared(this.root.position) > 4) {
        const rad = 0.333 + 0.099 * soften((0.46 - y) / 0.24) + 0.006 * sin(3 * a + y * 7);
        p.set(rad * sin(a), y, 0.01 + 0.91 * rad * cos(a));
        this.other.copy(p);
        this.other.y -= 0.31;
        drop.at.copy(p.applyMatrix4(base.matrixWorld)).lerp(this.other.applyMatrix4(chest.matrixWorld), soften((y - 0.18) / 0.31));
        drop.floor = this.root.position.y;
      }
      drop.falling = slide === 1;
      const fall = Math.max(0, phase - 0.67) / rate;
      p.copy(drop.at);
      p.y -= 0.32 * fall + 4.9 * fall * fall;
      const size = (0.013 + 0.008 * slide) * soften(phase * 7) * soften((heat - (i % 3) * 0.17) * 3);
      if (!size) continue;
      if (p.y > drop.floor + size) {
        this.draw(p, size, size * (1.3 + slide * 0.49), 1, 1);
      } else if (this.current >= 0) {
        const patch = this.pools[this.current];
        const since = fall - (Math.sqrt(0.32 ** 2 + 19.6 * Math.max(0, drop.at.y - drop.floor - size)) - 0.32) / 9.8;
        p.y = patch.at.y + 0.001;
        if (since < 0.22 && p.distanceToSquared(patch.at) < 0.25) {
          const radius = size + 0.27 * since;
          this.draw(p, radius, radius, 3, 0.65 * (1 - since / 0.22) * soften(heat * 3));
        }
      }
    }
    for (let i = 0; i < stars && this.frost; i++) {
      const cycle = t * 1.36 + i * 0.414;
      const phase = cycle - Math.floor(cycle);
      if (phase > 0.53) continue;
      const a = 2.4 * i + 0.4 * Math.floor(cycle);
      const rad = 0.42 + 0.075 * phase;
      p.set(rad * sin(a), 0.21 + 0.18 * (i % 5) + phase * 0.13, rad * cos(a));
      p.applyMatrix4(base.matrixWorld);
      const shine = sin(phase * 5.92) * this.frost;
      this.draw(p, 0.038 * shine, 0.054 * shine, 2, shine);
    }
    this.mesh.visible = this.count > 0;
    this.mesh.geometry.instanceCount = this.count;
    if (this.count) this.centres.needsUpdate = this.shapes.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
