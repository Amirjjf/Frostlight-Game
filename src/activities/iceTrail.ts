import { Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Uniform, Vector3 } from 'three';
import type { Player, Vec3 } from '../contracts';
import { activityRun, type Activity, type ActivityContext } from './activity';
import { IceTrace } from './ice-rules';
import { ActivityProps, bulb } from './props';

export { iceTrailGroundKind } from './ice-rules';
export type { IcePatch } from './ice-rules';

export interface IceTrailOptions {
  player: Pick<Player, 'position' | 'motion'>;
  /** Ordered ground-level points, in metres. */
  pattern: readonly Vec3[];
  tolerance?: number;
  teleportCount?(): number;
}

export interface IceTrail extends Activity {
  readonly done: number;
  startAt(done: number): void;
}

export function createIceTrail(context: ActivityContext, options: IceTrailOptions): IceTrail {
  const rules = new IceTrace(options.pattern, options.tolerance);
  const props = new ActivityProps(context.scene);
  props.root.name = 'Whispers under the ice';
  const run = activityRun(context, 'iceTrail', rules.checkpoints.length);
  const stone = props.geometry(new SphereGeometry(1, 12, 8));
  const mist = props.material(new MeshBasicMaterial({ color: '#54879f', transparent: true, opacity: 0.64, depthWrite: false }));
  const traced = props.material(new MeshBasicMaterial({ color: '#9fccdf', transparent: true, opacity: 0.34, depthWrite: false }));
  const waiting = props.material(new MeshBasicMaterial({ color: '#ffc683', transparent: true, opacity: 0.86, depthWrite: false }));
  const points = rules.checkpoints.map((point, index) => {
    const mark = new Mesh(stone, mist);
    mark.position.fromArray(point);
    mark.position.y += 0.022;
    mark.scale.set(0.093, 0.013, 0.093);
    props.root.add(mark);
    const next = rules.checkpoints[index + 1];
    if (!next) return { mark, stitch: null };
    const stitch = new Mesh(stone, traced);
    stitch.position.fromArray(point);
    stitch.position.set((point[0] + next[0]) / 2, (point[1] + next[1]) / 2 + 0.013, (point[2] + next[2]) / 2);
    stitch.rotation.y = Math.atan2(next[0] - point[0], next[2] - point[2]);
    stitch.scale.set(0.026, 0.008, Math.hypot(next[0] - point[0], next[2] - point[2]) * 0.50);
    props.root.add(stitch);
    return { mark, stitch };
  });
  const core = bulb(props, '#ffdb91', 0.18);
  core.scale.y = 0.34;
  const breath = new Uniform(1);
  const halo = new Mesh(props.geometry(new PlaneGeometry(3.2, 3.2)), props.material(new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { breath },
    vertexShader: `
      varying vec2 field;
      void main() {
        field = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 field;
      uniform float breath;
      void main() {
        float distanceFromLight = length(field);
        float falloff = 1.0 - smoothstep(0.05, 0.99, distanceFromLight);
        float heart = 1.0 - smoothstep(0.07, 0.44, distanceFromLight);
        float grain = 0.92 + 0.08 * sin(field.x * 38.0 + field.y * 59.0);
        vec3 light = mix(vec3(0.12, 0.50, 0.69), vec3(1.0, 0.69, 0.31), sqrt(heart));
        gl_FragColor = vec4(light, (0.55 * falloff * falloff * grain + 0.43 * heart) * breath);
        #include <colorspace_fragment>
      }
    `,
  })));
  halo.rotation.x = -Math.PI / 2;
  props.root.add(core, halo);
  const at = new Vector3();
  const nextAt = new Vector3();
  let lead = 0;
  let age = 0;
  let teleported = options.teleportCount?.();

  function draw(dt: number) {
    const { done, checkpoints } = rules;
    const last = checkpoints.length - 1;
    for (let i = 0; i <= last; i++) {
      const { mark, stitch } = points[i];
      mark.visible = i >= done - 3 && i <= done + 4;
      mark.material = i === done ? waiting : i < done ? traced : mist;
      if (stitch) stitch.visible = i >= done - 4 && i + 1 < done;
    }
    const reduced = context.reducedMotion?.() ?? false;
    // Let the glow swim a little in front of Pip, where the following camera can see it.
    // The amber mark still shows the next checkpoint when Pip approaches from the other shore.
    const goal = Math.min(last, done === 0 ? 0 : done + 1.6);
    lead = reduced ? goal : Math.min(goal, lead + dt * 5.5);
    age += dt;
    breath.value = reduced ? 1 : 0.92 + 0.08 * Math.cos(age * 3);
    const first = Math.floor(lead);
    at.fromArray(checkpoints[Math.min(first, last - 1)]);
    nextAt.fromArray(checkpoints[Math.min(last, first + 1)]).sub(at);
    at.addScaledVector(nextAt, first === last ? 1 : lead - first);
    const side = (0.58 + (reduced ? 0 : 0.09 * Math.sin(age * 3))) / Math.hypot(nextAt.x, nextAt.z);
    at.x += nextAt.z * side;
    at.z -= nextAt.x * side;
    core.position.set(at.x, at.y - 0.044, at.z);
    // The light is below the ice. Its transmitted patch also reads on opaque ice materials.
    halo.position.set(at.x, at.y + 0.020, at.z);
  }

  function startAt(saved: number) {
    const done = Number.isInteger(saved) && saved >= 0 && saved < rules.checkpoints.length ? saved : 0;
    run.begin(() => {
      rules.reset(done);
      lead = Math.min(rules.checkpoints.length - 1, done === 0 ? 0 : done + 1.6);
      age = 0;
      teleported = options.teleportCount?.();
      props.root.visible = true;
      draw(0);
    }, done);
  }
  const start = () => startAt(0);
  return {
    get running() { return run.running; },
    get done() { return rules.done; },
    start, replay: start, startAt,
    stop() { run.stop(); props.root.visible = false; },
    update(dt) {
      if (!run.playable || dt <= 0) return;
      const { position, motion } = options.player;
      const current = options.teleportCount?.();
      rules.update(dt, position.x, position.y, position.z, motion.grounded && motion.skating, current === teleported);
      teleported = current;
      draw(dt);
      run.progress(rules.done);
      if (rules.complete) {
        lead = rules.done - 1;
        draw(0);
        run.complete(rules.done);
      }
    },
    dispose() { run.dispose(); props.dispose(); },
  };
}
