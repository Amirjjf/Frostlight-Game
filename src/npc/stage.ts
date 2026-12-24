/**
 * Stages a conversation: Pip stands still and turns to the speaker, and the camera glides to frame the two,
 * then glides back. It runs after the camera rig, so what it writes is what gets drawn. Where walls leave no
 * room for the shot, the follow camera's picture is kept.
 */
import { Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { CameraRig, Gesture, PhysicsWorld, Player, Snowfolk, System, Vec3 } from '../contracts';
import { gameStore } from '../state';
import { dialogue } from './dialogue';
import type { SpeakerPlace } from './index';
import { clamp, headingTo, wrapAngle } from './steering';

const ENTER_SECONDS = 0.9;
const LEAVE_SECONDS = 0.7;
const FOV = 42;
/**
 * Angles of the camera from the line between the two, best first. The others are for tight spots: over Pip's
 * shoulder, side on, and from a little beyond the speaker.
 */
const SWINGS = [1.15, 0.75, 1.55, 1.95];
/** Heights above the middle of the two. The aim is low, so that they stand above the dialogue card. */
const LENS_HEIGHT = 1.55;
const AIM_HEIGHT = 0.4;
/** Closer than this the two no longer fit in the picture. */
const MIN_ROOM = 1.9;
/** The space kept between the lens and anything solid. */
const LENS_RADIUS = 0.25;
/** Metres from the Great Tree, which stands at the origin, within which its low boughs hang before the lens. */
const BOUGHS = 10;
/** Where the follow camera holds its boom, above Pip's feet. */
const RIG_ANCHOR = 1.1;

export interface StageInput {
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** `orbit` lets the camera come back facing the way the player had left it. */
  player: Player & { readonly orbit?: { readonly yaw: { readonly value: number }; snap(heading: number): void } };
  rig: CameraRig;
  pip: Snowfolk;
  /** `sphereCastDistance` is the follow camera's own sweep. A ray alone can graze past a corner. */
  physics: PhysicsWorld & { sphereCastDistance?(from: Vector3, direction: Vector3, distance: number, radius: number): number };
  npcs: { readonly speaker: Readonly<SpeakerPlace> | null };
}

interface Pose {
  position: Vector3;
  turn: Quaternion;
  fov: number;
}

const pose = (): Pose => ({ position: new Vector3(), turn: new Quaternion(), fov: 50 });
const copy = (into: Pose, from: Pose) => {
  into.position.copy(from.position);
  into.turn.copy(from.turn);
  into.fov = from.fov;
};
const ease = (t: number) => t * t * (3 - 2 * t);

export function createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs }: StageInput): System {
  const from = pose();
  const goal = pose();
  const shown = pose();
  /** The follow camera's picture as the conversation began. */
  const follow = pose();
  const middle = new Vector3();
  const direction = new Vector3();
  const head = new Vector3();
  /** Above the middle of the two, level with the shot's lens. */
  const lens = new Vector3();
  const anchor = new Vector3();
  /** A point with a clear view of the picture the current glide started from. */
  const clear = new Vector3();
  const origin = new Vector3();
  const look = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const feet: [number, number, number] = [0, 0, 0];
  /** Where Pip looks. The model keeps the reference. */
  const eyes = new Vector3();
  let state: 'idle' | 'talking' | 'leaving' = 'idle';
  let elapsed = 0;
  /** The angle the shot is taken from, negative on the other side, or 0 for the follow camera's picture. */
  let swing = 0;
  /** How far out the shot stands. */
  let room = Infinity;
  let savedYaw = 0;
  let hadMouse = false;

  const read = (into: Pose) => {
    into.position.copy(camera.position);
    into.turn.copy(camera.quaternion);
    into.fov = camera.fov;
  };

  const write = (a: Pose, b: Pose, t: number) => {
    camera.position.lerpVectors(a.position, b.position, t);
    camera.quaternion.slerpQuaternions(a.turn, b.turn, t);
    const fov = a.fov + (b.fov - a.fov) * t;
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  };

  /** Points `direction` from the pair towards a camera at the given angle, and says how far it should stand. */
  const vantage = (speaker: Readonly<SpeakerPlace>, angle: number): number => {
    const dx = speaker.x - player.position.x;
    const dz = speaker.z - player.position.z;
    const gap = Math.max(0.1, Math.hypot(dx, dz));
    const ux = dx / gap;
    const uz = dz / gap;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    middle.set((player.position.x + speaker.x) / 2, (player.position.y + speaker.y) / 2, (player.position.z + speaker.z) / 2);
    lens.set(middle.x, middle.y + LENS_HEIGHT, middle.z);
    direction.set(uz * sin - ux * cos, 0, -ux * sin - uz * cos);
    return clamp(2.3 + gap * 0.75, 2.9, 4.2);
  };

  /** How far a lens can go from `start` along `direction` before it touches something. */
  const reach = (start: Vector3, distance: number): number => {
    if (physics.sphereCastDistance) {
      const free = physics.sphereCastDistance(start, direction, distance, LENS_RADIUS);
      return free < distance ? Math.max(0, free - 0.02) : distance;
    }
    const hit = physics.raycast(start, direction, distance + LENS_RADIUS);
    return hit ? clamp(hit.distance - LENS_RADIUS, 0, distance) : distance;
  };

  /**
   * A glide is a straight line, which can cut a corner. The lens stays on the near side of whatever is in the
   * way, seen from a point that moves from where the first picture had a clear view to where the last one has.
   */
  const keepOut = (first: Vector3, last: Vector3, t: number) => {
    origin.lerpVectors(first, last, t);
    direction.copy(camera.position).sub(origin);
    const length = direction.length();
    if (length === 0) return;
    direction.divideScalar(length);
    const free = reach(origin, length);
    if (free < length) camera.position.copy(origin).addScaledVector(direction, free);
  };

  /** Sets `goal` to the shot from the chosen side. False when the walls no longer leave room for it. */
  const frame = (speaker: Readonly<SpeakerPlace>, dt: number): boolean => {
    const wanted = vantage(speaker, swing);
    const free = reach(lens, wanted);
    if (free < MIN_ROOM) return false;
    // Pulled in at once, let out gently.
    room = free < room ? free : room + (free - room) * (1 - Math.exp(-4 * dt));
    const close = 1 - room / wanted;
    goal.position.copy(lens).addScaledVector(direction, room);
    // Closer in, the aim comes up and the view widens, so both heads stay in the picture.
    head.set(middle.x, middle.y + AIM_HEIGHT + 0.4 * close, middle.z);
    goal.turn.setFromRotationMatrix(look.lookAt(goal.position, head, up));
    goal.fov = FOV + 20 * close;
    return true;
  };

  /** The best angle with room for both, or 0 when there is none. */
  const choose = (speaker: Readonly<SpeakerPlace>): number => {
    let best = -Infinity;
    let chosen = 0;
    for (const angle of SWINGS) {
      for (const candidate of [angle, -angle]) {
        const wanted = vantage(speaker, candidate);
        const free = reach(lens, wanted);
        if (free < MIN_ROOM) continue;
        // Keep the side the camera is already on, unless the other has clearly more room.
        const near = (camera.position.x - middle.x) * direction.x + (camera.position.z - middle.z) * direction.z > 0 ? 0.5 : 0;
        // Under the Great Tree, getting away from its boughs counts for more than either.
        const tree = Math.min(BOUGHS, Math.hypot(middle.x + direction.x * free, middle.z + direction.z * free));
        const score = free + near + 5 * tree;
        if (score <= best) continue;
        best = score;
        chosen = candidate;
      }
      if (chosen) break;
    }
    return chosen;
  };

  const enter = (speaker: Readonly<SpeakerPlace>) => {
    state = 'talking';
    elapsed = 0;
    read(from);
    copy(follow, from);
    copy(shown, from);
    room = Infinity;
    // The rig holds its picture in clear view of this point.
    clear.set(player.position.x, player.position.y + RIG_ANCHOR, player.position.z);
    swing = choose(speaker);
    savedYaw = player.orbit?.yaw.value ?? player.heading;
    hadMouse = document.pointerLockElement === canvas;
  };

  const leave = () => {
    pip.lookAt(null);
    if (gameStore.getState().phase !== 'playing') {
      // The menu has its own camera.
      state = 'idle';
      return;
    }
    player.setEnabled(true);
    rig.setEnabled(true);
    rig.snap();
    player.orbit?.snap(savedYaw);
    // The rig only takes up the restored direction on its next update, so hold the picture for this frame.
    state = 'leaving';
    elapsed = 0;
    copy(from, shown);
    write(from, from, 0);
    // Give the mouse back to the camera, if it had it. A refusal leaves clicking the scene to do it.
    if (hadMouse) void canvas.requestPointerLock?.()?.catch(() => undefined);
  };

  return {
    update(dt) {
      const reply: Gesture | null = dialogue.takeReply();
      if (reply) pip.play(reply);
      const speaker = npcs.speaker;
      const playing = gameStore.getState().phase === 'playing';

      if (speaker && playing) {
        if (state !== 'talking') enter(speaker);
        // Asked every frame, because resuming from a pause enables both again.
        player.setEnabled(false);
        rig.setEnabled(false);

        const heading = headingTo(player.position.x, player.position.z, speaker.x, speaker.z);
        const off = wrapAngle(heading - player.heading);
        if (Math.abs(off) > 0.03) {
          feet[0] = player.position.x;
          feet[1] = player.position.y;
          feet[2] = player.position.z;
          player.teleport(feet satisfies Vec3, player.heading + off * (1 - Math.exp(-9 * dt)));
        }
        pip.lookAt(eyes.set(speaker.x, speaker.y + speaker.height * 0.68, speaker.z));

        elapsed += dt;
        if (swing && !frame(speaker, dt)) {
          // The walls have closed in, as when the speaker steps back: another angle, or else the follow camera.
          clear.copy(lens);
          copy(from, shown);
          elapsed = dt;
          room = Infinity;
          swing = choose(speaker);
          if (swing) frame(speaker, dt);
        }
        if (!swing) copy(goal, follow);
        const t = gameStore.getState().settings.reducedMotion ? 1 : ease(Math.min(1, elapsed / ENTER_SECONDS));
        write(from, goal, t);
        // A held follow picture is left exactly as the rig made it.
        if (swing || (t < 1 && from.position.distanceToSquared(goal.position) > 1e-6)) {
          anchor.set(player.position.x, player.position.y + RIG_ANCHOR, player.position.z);
          keepOut(clear, swing ? lens : anchor, t);
        }
        read(shown);
        return;
      }
      if (state === 'talking') {
        leave();
        return;
      }
      if (state === 'leaving') {
        elapsed += dt;
        // With reduced motion the rig's picture is left as it is: a cut.
        if (elapsed >= LEAVE_SECONDS || !playing || gameStore.getState().settings.reducedMotion) {
          state = 'idle';
          return;
        }
        // The rig has just written where it wants to be; go part of the way there.
        read(goal);
        const t = ease(elapsed / LEAVE_SECONDS);
        write(from, goal, t);
        anchor.set(player.position.x, player.position.y + RIG_ANCHOR, player.position.z);
        keepOut(swing ? lens : anchor, anchor, t);
      }
    },
    dispose() {
      state = 'idle';
    },
  };
}
