import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, Points, ShaderMaterial, Uniform, Vector3 } from 'three';
import type { GameContext } from '../contracts';
import type { SnowmanController } from './controller';

const CUTS = 224;
const FLAKES = 48;
const CUT_LIFE = 8;
const FLAKE_LIFE = 0.62;
const SPACING = 0.14;

const opacity = `
  uniform float seconds;
  attribute float born;
  varying float age;
`;
const frost = `
  gl_FragColor = vec4(vec3(0.52, 0.73, 0.86), alpha);
  #include <colorspace_fragment>
`;

function movingAttribute(data: Float32Array, size: number): BufferAttribute {
  return new BufferAttribute(data, size).setUsage(DynamicDrawUsage);
}

/** Two shallow blade cuts and a few grains, all in fixed-size buffers. */
export function createSkateEffects(context: GameContext, player: SnowmanController) {
  const random = context.random('pip-ice-dust');
  const seconds = new Uniform(0);
  const cutGeometry = new BufferGeometry();
  const cutPosition = movingAttribute(new Float32Array(CUTS * 12 * 3), 3);
  const cutBirth = movingAttribute(new Float32Array(CUTS * 12).fill(-CUT_LIFE), 1);
  const edges = new Float32Array(CUTS * 12);
  for (let i = 0; i < CUTS * 2; i++) edges.set([-1, 1, -1, 1, 1, -1], i * 6);
  cutGeometry.setAttribute('position', cutPosition);
  cutGeometry.setAttribute('born', cutBirth);
  cutGeometry.setAttribute('edge', new BufferAttribute(edges, 1));
  const cutMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { seconds },
    vertexShader: `${opacity}
      attribute float edge;
      varying float lip;
      void main() {
        age = (seconds - born) / ${CUT_LIFE.toFixed(1)};
        lip = edge;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float age, lip;
      void main() {
        if (age >= 1.0) discard;
        float alpha = (1.0 - smoothstep(0.08, 1.0, abs(lip))) * (1.0 - age) * 0.39;
        ${frost}
      }
    `,
  });
  const cuts = new Mesh(cutGeometry, cutMaterial);
  cuts.name = 'Pip skate cuts';
  cuts.frustumCulled = false;
  cuts.visible = false;

  const dustGeometry = new BufferGeometry();
  const dustPosition = movingAttribute(new Float32Array(FLAKES * 3), 3);
  const dustVelocity = movingAttribute(new Float32Array(FLAKES * 3), 3);
  const dustBirth = movingAttribute(new Float32Array(FLAKES).fill(-FLAKE_LIFE), 1);
  dustGeometry.setAttribute('position', dustPosition);
  dustGeometry.setAttribute('velocity', dustVelocity);
  dustGeometry.setAttribute('born', dustBirth);
  const dustMaterial = new ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { seconds },
    vertexShader: `${opacity}
      attribute vec3 velocity;
      void main() {
        float elapsed = seconds - born;
        age = elapsed / ${FLAKE_LIFE};
        vec3 p = position + elapsed * velocity;
        p.y = max(position.y, p.y - 1.55 * elapsed * elapsed);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(13.0 / max(1.0, -mv.z), 1.0, 7.0);
      }
    `,
    fragmentShader: `
      varying float age;
      void main() {
        if (age >= 1.0) discard;
        float alpha = (1.0 - smoothstep(0.14, 0.5, length(gl_PointCoord - 0.5))) * (1.0 - age) * 0.53;
        ${frost}
      }
    `,
  });
  const dust = new Points(dustGeometry, dustMaterial);
  dust.name = 'Pip ice dust';
  dust.frustumCulled = false;
  dust.visible = false;
  context.scene.add(cuts, dust);

  const last = new Vector3();
  let teleport = player.teleportCount;
  let tracing = false;
  let cut = 0, flake = 0;
  let lastCut = -CUT_LIFE, lastFlake = -FLAKE_LIFE;

  function blade(slot: number, x: number, y: number, z: number, nx: number, nz: number, aside: number) {
    const ax = last.x + nx * (aside - 0.013), az = last.z + nz * (aside - 0.013);
    const bx = last.x + nx * (aside + 0.013), bz = last.z + nz * (aside + 0.013);
    const cx = x + nx * (aside - 0.013), cz = z + nz * (aside - 0.013);
    const dx = x + nx * (aside + 0.013), dz = z + nz * (aside + 0.013);
    const startY = last.y + 0.022, endY = y + 0.022;
    cutPosition.setXYZ(slot, ax, startY, az);
    cutPosition.setXYZ(slot + 1, bx, startY, bz);
    cutPosition.setXYZ(slot + 2, cx, endY, cz);
    cutPosition.setXYZ(slot + 3, bx, startY, bz);
    cutPosition.setXYZ(slot + 4, dx, endY, dz);
    cutPosition.setXYZ(slot + 5, cx, endY, cz);
  }

  return {
    update(dt: number, time: number, enabled: boolean, reduced: boolean) {
      seconds.value = time;
      if (teleport !== player.teleportCount) {
        teleport = player.teleportCount;
        tracing = false;
      }
      if (!enabled || dt <= 0 || !player.motion.skating || player.motion.speed < 0.26) {
        tracing = false;
      } else {
        const { x, y, z } = player.position;
        const dx = x - last.x, dz = z - last.z;
        const distance = Math.hypot(dx, dz);
        if (!tracing || distance > 0.85) {
          last.copy(player.position);
          tracing = true;
        } else if (distance >= SPACING) {
          const nx = -dz / distance, nz = dx / distance;
          const slot = cut * 12;
          blade(slot, x, y, z, nx, nz, -0.12);
          blade(slot + 6, x, y, z, nx, nz, 0.12);
          cutBirth.array.fill(time, slot, slot + 12);
          cutBirth.needsUpdate = cutPosition.needsUpdate = true;
          cut = (cut + 1) % CUTS;
          lastCut = time;
          last.copy(player.position);
          if (!reduced && time - lastFlake > 0.065 && player.motion.speed > 1.15) {
            const aside = (random() - 0.5) * 0.4;
            const scatter = aside * (1.5 + random() * 2.2);
            dustPosition.setXYZ(flake, x + nx * aside, y + 0.04, z + nz * aside);
            dustVelocity.setXYZ(flake, nx * scatter - dx * 1.6, 0.26 + random() * 0.59, nz * scatter - dz * 1.6);
            dustBirth.setX(flake, time);
            dustBirth.needsUpdate = dustPosition.needsUpdate = dustVelocity.needsUpdate = true;
            flake = (flake + 1) % FLAKES;
            lastFlake = time;
          }
        }
      }
      cuts.visible = enabled && time - lastCut < CUT_LIFE;
      dust.visible = enabled && !reduced && time - lastFlake < FLAKE_LIFE;
    },
    dispose() {
      cuts.removeFromParent();
      dust.removeFromParent();
      cutGeometry.dispose();
      cutMaterial.dispose();
      dustGeometry.dispose();
      dustMaterial.dispose();
    },
  };
}
