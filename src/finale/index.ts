/**
 * The end of the story: from setting the star on the tree to free play. The quest system says `finale:start`; this
 * takes the camera, runs the course (see `course.ts`), says `finale:end` and waits on the closing screen. The story
 * is already saved as finished by then, so a tab closed at any moment comes back to the finished city.
 */
import { type PerspectiveCamera, Vector3 } from 'three';
import type { FinaleShow, GameContext, LightDirector, Phase, Player, Snowfolk, System, Vec3, WorldBuild } from '../contracts';
import type { Festival } from '../npc';
import { findArms } from '../npc/pose';
import { gameStore, type GameStore } from '../state';
import { AFTER_PLACE, COURSE, createCourse, type Course, dipAt, LIGHT_SECONDS, type Moment, PIP_PLACE, type Shot, shotAt, TREE_TOP } from './course';
import { finaleView } from './view';

/** Seconds of free play before the townsfolk go back to their errands. */
const STAY_ON = 35;
const SKIP_KEYS = ['KeyE', 'Escape'];

export interface FinaleDeps {
  events: GameContext['events'];
  camera: PerspectiveCamera;
  lights: Pick<LightDirector, 'setRestoration'>;
  player: Pick<Player, 'teleport'>;
  pip: Snowfolk;
  groundHeight: WorldBuild['groundHeight'];
  festival: Festival;
  show: FinaleShow;
  setPhase(phase: Phase): void;
  /** Puts the camera back behind Pip. */
  snapCamera(): void;
  /** Where the keys are heard. */
  keys: EventTarget;
  store?: GameStore;
}

export interface Finale extends System {
  /** Seconds into the scene, for tests. */
  readonly time: number;
  /** Where a save made now should put Pip, or null when the ending is not on. */
  savedPosition(): Vec3 | null;
}

export function createFinale(deps: FinaleDeps): Finale {
  const { events, camera, lights, player, pip, festival, show, store = gameStore } = deps;
  const held = new Set<string>();
  /** Found anew for each ending: a new look gives Pip a new body. */
  let arms: ReturnType<typeof findArms> = null;
  const shot: Shot = { position: [0, 0, 0], target: [0, 0, 0], fov: 50 };
  const hands = new Vector3();
  const other = new Vector3();
  const star = new Vector3();
  const [pipX, pipZ] = PIP_PLACE;
  const pipY = deps.groundHeight(pipX, pipZ);
  const after: Vec3 = [AFTER_PLACE[0], deps.groundHeight(...AFTER_PLACE), AFTER_PLACE[1]];
  let course: Course | null = null;
  let gathered = false;
  let lifted = false;
  let arrived = false;
  let fovBefore = camera.fov;
  /** Whether the star is on the tree as far as the save says. Null before the first look. */
  let crowned: boolean | null = null;

  /** Puts the star on the tree, or takes it off, as the save says. */
  const crown = () => {
    if (course) return;
    const { save } = store.getState();
    const done = save.finished || save.quests.star.status === 'done';
    if (done === crowned) return;
    crowned = done;
    if (done) show.settle();
    else show.clear();
  };

  const view = (time: number) => {
    shotAt(time, store.getState().settings.reducedMotion, shot);
    camera.position.set(...shot.position);
    camera.lookAt(...shot.target);
    if (camera.fov !== shot.fov) {
      camera.fov = shot.fov;
      camera.updateProjectionMatrix();
    }
  };

  const gather = () => {
    if (gathered) return;
    gathered = true;
    // Facing whoever has come, with the tree behind.
    player.teleport([pipX, pipY, pipZ], 0);
    festival.gather();
    pip.setMood('happy');
  };

  /** Between Pip's mittens, raised. */
  const inMittens = () => {
    if (!arms) return hands.set(pipX, pipY + 1.3, pipZ + 0.3);
    arms.left.hand.getWorldPosition(hands);
    arms.right.hand.getWorldPosition(other);
    hands.add(other).multiplyScalar(0.5);
    hands.y += 0.12;
    return hands;
  };

  const lift = () => {
    lifted = true;
    const from = inMittens();
    show.begin([from.x, from.y, from.z], COURSE.arrive - COURSE.lift);
  };

  const arrive = () => {
    arrived = true;
    // The light runs down the tree and out across the square.
    lights.setRestoration('square', 1, LIGHT_SECONDS, TREE_TOP);
    events.emit('district:restoring', { district: 'square', seconds: LIGHT_SECONDS, origin: TREE_TOP });
    festival.cheer();
    pip.play('cheer');
  };

  const finish = (skipped: boolean) => {
    gather();
    if (skipped || !arrived) {
      arrived = true;
      show.settle();
      lights.setRestoration('square', 1, 0);
      festival.cheer();
    }
    festival.watch(...TREE_TOP);
    pip.lookAt(null);
    crowned = true;
    view(COURSE.end);
    held.clear();
    events.emit('finale:end', {});
    finaleView.setState({ screen: 'end', dip: 0, hold: 0, played: store.getState().playedSeconds() });
  };

  const on = (moment: Moment) => {
    if (moment === 'gather') gather();
    else if (moment === 'lift') lift();
    else if (moment === 'arrive') arrive();
    else finish(course!.time >= COURSE.end && course!.hold >= 1);
  };

  /** Leaves the scene or the closing screen behind. */
  const close = () => {
    if (finaleView.getState().screen === 'none') return;
    course = null;
    held.clear();
    camera.fov = fovBefore;
    camera.updateProjectionMatrix();
    finaleView.setState({ screen: 'none', dip: 0, hold: 0 });
    crowned = null;
    crown();
  };

  const keep = () => {
    if (finaleView.getState().screen !== 'end') return;
    close();
    festival.release(STAY_ON);
    // A few steps back and turned to the tree, so that the camera has room and looks up at the star.
    player.teleport(after, Math.PI);
    deps.setPhase('playing');
    deps.snapCamera();
  };

  const keyDown = (event: Event) => {
    const { code, repeat } = event as KeyboardEvent;
    // Only a press made during the scene counts, not the E that set the star.
    if (course && !course.done && !repeat && SKIP_KEYS.includes(code)) held.add(code);
  };
  const keyUp = (event: Event) => void held.delete((event as KeyboardEvent).code);
  const blur = () => held.clear();
  deps.keys.addEventListener('keydown', keyDown);
  deps.keys.addEventListener('keyup', keyUp);
  deps.keys.addEventListener('blur', blur);

  const offs = [
    events.on('finale:start', () => {
      course = createCourse();
      gathered = lifted = arrived = false;
      held.clear();
      fovBefore = camera.fov;
      arms = findArms(pip.root);
      // The save already says the star is home. It is still in Pip's mittens.
      show.clear();
      deps.setPhase('cinematic');
      finaleView.setState({ screen: 'scene', dip: 0, hold: 0, keep });
    }),
    store.subscribe((state, before) => {
      // Quitting to the title, a new game, or anything else that takes over drops whatever is on.
      if (state.phase !== before.phase && state.phase !== 'cinematic') close();
      if (state.save !== before.save) crown();
    }),
  ];
  finaleView.setState({ keep });
  crown();

  return {
    get time() {
      return course?.time ?? 0;
    },
    savedPosition: () => (course ? after : null),
    update(dt, time) {
      show.update(dt, time);
      if (!course || course.done) return;
      course.update(dt, held.size > 0, on);
      if (course.done) return;
      const now = course.time;
      const dip = dipAt(now);
      const { hold } = course;
      const shown = finaleView.getState();
      // Most of the scene neither changes, and the interface is left alone.
      if (dip !== shown.dip || hold !== shown.hold) finaleView.setState({ dip, hold });
      if (!gathered) return;
      view(now);
      // Pip holds the star up, and lets it go.
      const raised = now < COURSE.lift + 1.2;
      arms?.apply(raised ? 'reach' : null, time, dt, !!store.getState().save.look.prop);
      // Everybody watches the star on its way.
      const k = lifted ? Math.min(1, (now - COURSE.lift) / (COURSE.arrive - COURSE.lift)) : 0;
      const eased = k * k * (3 - 2 * k);
      star.set(pipX, pipY + 1.5, pipZ).lerp(other.set(...TREE_TOP), eased);
      festival.watch(star.x, star.y, star.z);
      pip.lookAt(star);
    },
    dispose() {
      offs.splice(0).forEach((off) => off());
      deps.keys.removeEventListener('keydown', keyDown);
      deps.keys.removeEventListener('keyup', keyUp);
      deps.keys.removeEventListener('blur', blur);
      show.dispose();
      finaleView.setState({ screen: 'none', dip: 0, hold: 0, keep: () => {} });
    },
  };
}
