/**
 * Stages a conversation: Pip stands still and turns to the speaker, and the camera glides to frame the two,
 * then glides back. It runs after the camera rig, so what it writes is what gets drawn.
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
/** Angle of the camera from the line between the two: past 90° it would look back over the speaker. */
const SWING = 1.15;

export interface StageInput {
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** `orbit` lets the camera come back facing the way the player had left it. */
  player: Player & { readonly orbit?: { readonly yaw: { readonly value: number }; snap(heading: number): void } };
  rig: CameraRig;
  pip: Snowfolk;
  physics: PhysicsWorld;
  npcs: { readonly speaker: Readonly<SpeakerPlace> | null };
}

interface Pose {
  position: Vector3;
  turn: Quaternion;
  fov: number;
}

const pose = (): Pose => ({ position: new Vector3(), turn: new Quaternion(), fov: 50 });
const ease = (t: number) => t * t * (3 - 2 * t);

export function createDialogueStage({ camera, canvas, player, rig, pip, physics, npcs }: StageInput): System {
  const from = pose();
  const goal = pose();
  const shown = pose();
  const middle = new Vector3();
  const direction = new Vector3();
  const head = new Vector3();
  const look = new Matrix4();
  const up = new Vector3(0, 1, 0);
  const feet: [number, number, number] = [0, 0, 0];
  /** Where Pip looks. The model keeps the reference. */
  const eyes = new Vector3();
  let state: 'idle' | 'talking' | 'leaving' = 'idle';
  let elapsed = 0;
  let side = 1;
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

  /** The unit direction from the pair towards a camera on the given side, and how far it should stand. */
  const vantage = (speaker: Readonly<SpeakerPlace>, onSide: number): number => {
    const dx = speaker.x - player.position.x;
    const dz = speaker.z - player.position.z;
    const gap = Math.max(0.1, Math.hypot(dx, dz));
    const ux = dx / gap;
    const uz = dz / gap;
    const sin = Math.sin(SWING) * onSide;
    const cos = Math.cos(SWING);
    middle.set((player.position.x + speaker.x) / 2, (player.position.y + speaker.y) / 2, (player.position.z + speaker.z) / 2);
    direction.set(uz * sin - ux * cos, 0, -ux * sin - uz * cos);
    return clamp(2.3 + gap * 0.75, 2.9, 4.2);
  };

  /** How far the camera can go along the current direction before a wall or a post. */
  const clearance = (distance: number): number => {
    head.set(middle.x, middle.y + 1.1, middle.z);
    const hit = physics.raycast(head, direction, distance + 0.3);
    return hit ? Math.max(1.4, hit.distance - 0.3) : distance;
  };

  const frame = (speaker: Readonly<SpeakerPlace>) => {
    const distance = Math.min(vantage(speaker, side), room);
    goal.position.copy(middle).addScaledVector(direction, distance);
    goal.position.y = middle.y + 1.55;
    // Aimed low, so the two stand above the dialogue card.
    head.set(middle.x, middle.y + 0.4, middle.z);
    goal.turn.setFromRotationMatrix(look.lookAt(goal.position, head, up));
    goal.fov = FOV;
  };

  const enter = (speaker: Readonly<SpeakerPlace>) => {
    state = 'talking';
    elapsed = 0;
    read(from);
    // Keep the side the camera is already on, unless the other has clearly more room.
    let best = -Infinity;
    for (const candidate of [1, -1]) {
      const distance = vantage(speaker, candidate);
      const free = clearance(distance);
      const near = (from.position.x - middle.x) * direction.x + (from.position.z - middle.z) * direction.z > 0 ? 0.5 : 0;
      if (free + near <= best) continue;
      best = free + near;
      side = candidate;
      room = free;
    }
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
    from.position.copy(shown.position);
    from.turn.copy(shown.turn);
    from.fov = shown.fov;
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
        const t = gameStore.getState().settings.reducedMotion ? 1 : ease(Math.min(1, elapsed / ENTER_SECONDS));
        frame(speaker);
        write(from, goal, t);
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
        write(from, goal, ease(elapsed / LEAVE_SECONDS));
      }
    },
    dispose() {
      state = 'idle';
    },
  };
}
