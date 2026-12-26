import { CatmullRomCurve3, Group, Uniform, Vector3, Vector4, type Scene } from 'three';
import type { FinaleShow } from '../contracts';
import { TREE_TOP } from '../finale/course';
import { christmasStar } from './christmasStar';
import { finaleSparks, ringStart, ringSpeed } from './finaleSparks';
import { smooth } from './restoration';

// The view is assembled before staging. Keep one set of uniforms per scene
// across quality changes, including in the lookdev page.
class Starlight {
  readonly source = new Uniform(new Vector4(0, 0, 0, 0));
  // Current height on the tree, radius on the snow, ring intensity and elapsed time.
  readonly wave = new Uniform(new Vector4(0, 0, 0, -1));
  aurora = 0;
  show?: FinaleShow;
}

const lights = new WeakMap<Scene, Starlight>();
export function finaleLight(scene: Scene) {
  let light = lights.get(scene);
  if (!light) {
    light = new Starlight();
    lights.set(scene, light);
  }
  return light;
}

export function createFinaleShow(scene: Scene): FinaleShow {
  const root = new Group();
  root.name = 'Finale';
  root.visible = false;
  const light = finaleLight(scene);
  const star = christmasStar(), dust = finaleSparks();
  root.add(star.root, dust.points);

  // The axis at 25.4 is the brass ring. The lower points straddle it
  // with the heart sitting just above the five tips of the cradle.
  const from = new Vector3(), top = new Vector3(...TREE_TOP);
  const socketDepth = 0.55;
  top.y += socketDepth;
  // The tracking shot looks up from the south. Sweep around the front
  // skirts first, then climb above the crown to complete the turn.
  const curve = new CatmullRomCurve3([
    from, new Vector3(-0.54, 2.02, 6.18), new Vector3(0.35, 2.95, 6.78),
    new Vector3(1.95, 4.52, 7.08), new Vector3(0.2, 6.1, 7.62),
    new Vector3(-3.85, 8.55, 6.15), new Vector3(-4.52, 11.6, 3.92),
    new Vector3(-1.3, 14.85, 5.26), new Vector3(3.43, 18.85, 3.7),
    new Vector3(4.16, 23.85, -0.45), new Vector3(0.34, 29.08, -1.42),
    new Vector3(-2.01, 28.38, 0.88), top,
  ], false, 'catmullrom');
  function path(k: number, out: Vector3) {
    // Ease the last few centimetres into the socket.
    const u = Math.max(0, (k - 0.92) / 0.08);
    curve.getPoint(k + 0.08 * u * u * (1 - u), out);
    // At release the hands can still be buried in the scarf. Carry the
    // light out in front of Pip before it floats up past the carrot.
    if (k < 0.08) {
      const release = smooth(k / 0.014) * (1 - smooth(k / 0.08));
      out.z += Math.max(0, 6.08 - from.z) * release;
      out.y += Math.max(0, 1.08 - from.y) * release;
    }
  }
  let elapsed = 0, duration = 0;
  let clock = 0;
  function place() {
    const age = elapsed - duration;
    const flying = age < 0;
    const k = flying ? elapsed / duration : 1;
    const size = 0.22 + 0.78 * smooth(k * 1.7);
    const flash = smooth((age + 0.11) / 0.34) * (1 - smooth((age - 0.23) / 1.48));
    const pos = root.position;
    if (flying) path(k, pos);
    else pos.copy(top);
    star.root.scale.setScalar(size);
    const bank = Math.sin(k * 5 * Math.PI) * Math.sin(k * Math.PI);
    star.update(clock, flash, 0.28 * smooth(k * 2.1), -0.19 + 0.58 * bank, 0.31 * bank);
    // Keep a little reflected gold on the brass after the wave subsides.
    const power = 0.17 + size * 0.29 - 0.22 * smooth(age / 9) + flash * 3;
    light.source.value.set(pos.x, pos.y, pos.z, power);
    // Keep the staging anchor on the socket and the trail in world space.
    star.root.position.y = socketDepth * smooth((k - 0.9) * 10);
    pos.y -= star.root.position.y;
    dust.points.position.copy(pos).negate();
    const ring = smooth((age - 3.55) / 0.53) * (1 - smooth((age - 7) / 2));
    light.wave.value.set(TREE_TOP[1] - age * 6.1, 6 + (age - ringStart) * ringSpeed, ring, age >= 0 && age < 9 ? age : -1);
    light.aurora = smooth(age / 1.9) * (1 - smooth((age - 3.4) / 5));
    dust.points.visible = age < 17.8;
    if (dust.points.visible) dust.update(age);
  }

  function settle() {
    duration = 0;
    elapsed = 18;
    root.visible = true;
    place();
  }
  function clear() {
    root.visible = false;
    light.source.value.w = light.aurora = 0;
    light.wave.value.set(0, 0, 0, -1);
  }
  const show: FinaleShow = {
    root,
    begin(start, seconds) {
      if (seconds <= 0) return settle();
      from.fromArray(start);
      elapsed = 0;
      duration = seconds;
      dust.launch(duration, path);
      root.visible = true;
      place();
    },
    settle,
    clear,
    update(dt, time) {
      clock = time;
      if (!root.visible) return;
      if (elapsed - duration >= 18) {
        star.update(clock, 0, 0.28, -0.19, 0);
        return;
      }
      elapsed += dt;
      place();
    },
    dispose() {
      clear();
      light.show = undefined;
      root.removeFromParent();
      star.dispose();
      dust.dispose();
    },
  };
  light.show = show;
  return show;
}
