import { Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3 } from 'three';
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
}

export function createIceTrail(context: ActivityContext, options: IceTrailOptions): Activity {
  const rules = new IceTrace(options.pattern, options.tolerance);
  const props = new ActivityProps(context.scene);
  props.root.name = 'Whispers under the ice';
  const run = activityRun(context, 'iceTrail', rules.checkpoints.length);
  const stone = props.geometry(new SphereGeometry(1, 12, 8));
  const mist = props.material(new MeshBasicMaterial({ color: '#54879f', transparent: true, opacity: 0.64, depthWrite: false }));
  const traced = props.material(new MeshBasicMaterial({ color: '#b3e4eb', transparent: true, opacity: 0.82, depthWrite: false }));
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
    stitch.scale.set(0.041, 0.014, Math.hypot(next[0] - point[0], next[2] - point[2]) * 0.50);
    props.root.add(stitch);
    return { mark, stitch };
  });
  const core = bulb(props, '#ffdb91', 0.18);
  core.scale.y = 0.34;
  const halo = new Mesh(props.geometry(new PlaneGeometry(1.5, 1.5)), props.material(new ShaderMaterial({
    transparent: true, depthWrite: false,
    vertexShader: `
      varying vec2 field;
      void main() {
        field = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 field;
      void main() {
        float distanceFromLight = length(field);
        float falloff = 1.0 - smoothstep(0.05, 0.99, distanceFromLight);
        vec3 light = mix(vec3(0.33, 0.72, 0.84), vec3(1.0, 0.76, 0.36),
          1.0 - smoothstep(0.06, 0.52, distanceFromLight));
        gl_FragColor = vec4(light, falloff * falloff * 0.83);
        #include <colorspace_fragment>
      }
    `,
  })));
  halo.rotation.x = -Math.PI / 2;
  props.root.add(core, halo);
  const at = new Vector3();
  const nextAt = new Vector3();
  let lead = 0;

  function draw(dt: number) {
    const { done, checkpoints } = rules;
    const last = checkpoints.length - 1;
    for (let i = 0; i <= last; i++) {
      const { mark, stitch } = points[i];
      mark.visible = i <= done + 2;
      mark.material = i < done ? traced : mist;
      if (stitch) stitch.visible = i + 1 < done;
    }
    const reduced = context.reducedMotion?.() ?? false;
    const goal = Math.min(last, done);
    lead = reduced ? goal : Math.min(goal, lead + dt * 2.5);
    const first = Math.floor(lead);
    at.fromArray(checkpoints[first]);
    nextAt.fromArray(checkpoints[Math.min(last, first + 1)]);
    at.lerp(nextAt, lead - first);
    core.position.set(at.x, at.y - 0.044, at.z);
    // The light is below the ice. Its transmitted patch also reads on opaque ice materials.
    halo.position.set(at.x, at.y + 0.020, at.z);
  }

  const reset = () => {
    rules.reset();
    lead = 0;
    props.root.visible = true;
    draw(0);
  };
  const start = () => run.begin(reset);
  return {
    get running() { return run.running; },
    start, replay: start,
    stop() { run.stop(); props.root.visible = false; },
    update(dt) {
      if (!run.playable || dt <= 0) return;
      const { position, motion } = options.player;
      rules.update(dt, position.x, position.y, position.z, motion.grounded && motion.skating);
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
