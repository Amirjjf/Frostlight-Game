/** The snowfolk of the Row and the Square: their bodies, their days and talking with Pip. */
import { Vector3 } from 'three';
import { createSnowfolk } from '../character';
import type { GameContext, Interactable, Interactions, Player, Snowfolk, System, WorldBuild } from '../contracts';
import { gameStore } from '../state';
import { cast, type CastMember, SNOWPAL } from './cast';
import { createConversations } from './conversations';
import { mingle } from './crowd';
import { dialogue } from './dialogue';
import { Folk, type PipState, type Surroundings } from './folk';
import { roster, type Whereabouts } from './roster';
import { createSnowpal } from './snowman';
import { createObstacles } from './steering';

export { createDialogueStage } from './stage';

/** Pip can start a conversation this close, in metres. */
const REACH = 1.9;
/** A conversation is dropped when Pip is suddenly this far away, as after loading. */
const OUT_OF_EARSHOT = 4.5;
/** Seconds a talk gesture takes, after which a speaker still typing starts another. */
const TALK_GESTURE = 1.75;

export interface SpeakerPlace {
  x: number;
  y: number;
  z: number;
  height: number;
}

export interface Npcs extends System {
  /** Who Pip is talking with, or null. */
  readonly speaker: Readonly<SpeakerPlace> | null;
}

interface Townsperson {
  member: CastMember;
  brain: Folk;
  body: Snowfolk;
  gaze: Vector3;
  item: Interactable;
  whereabouts: Whereabouts;
  /** Frame time not yet given to this one, while updated less often. */
  owed: number;
  shadow: boolean;
}

/** Metres from the camera within which a shadow is worth its draw calls, with some give so it cannot flicker. */
const SHADOW_NEAR = 20;
const SHADOW_FAR = 24;

export function createNpcs(context: GameContext, world: WorldBuild, player: Player, interactions: Interactions): Npcs {
  const { scene, camera, events, materials } = context;
  const snowpal = createSnowpal(materials);
  const snowpalY = world.groundHeight(SNOWPAL.x, SNOWPAL.z);
  snowpal.root.position.set(SNOWPAL.x, snowpalY, SNOWPAL.z);
  scene.add(snowpal.root);
  const snowpalSolid = { shape: 'cylinder', position: [SNOWPAL.x, snowpalY + 0.5, SNOWPAL.z], radius: SNOWPAL.radius, halfHeight: 0.5 } as const;
  const removeSolid = context.physics.addColliders([snowpalSolid]);
  const obstacles = createObstacles([...world.colliders, snowpalSolid]);

  const conversations = createConversations(events, dialogue, () => gameStore.getState().save);
  const chance = context.random('npc:mingle');
  let talking: Townsperson | null = null;
  const speaker: SpeakerPlace = { x: 0, y: 0, z: 0, height: 0 };
  let line = -1;
  let gestureLeft = 0;
  let frame = 0;

  const folk: Townsperson[] = cast(world, world.colliders, obstacles).map((member) => {
    const brain = new Folk(member, context.random(`npc:${member.id}`));
    const body = createSnowfolk(materials, member.look, 'npc');
    body.setMotion(brain.motion);
    scene.add(body.root);
    const whereabouts: Whereabouts = { name: member.name, x: 0, z: 0, activity: brain.activity };
    roster.set(member.id, whereabouts);
    const item: Interactable = {
      id: `npc.${member.id}`,
      position: new Vector3(),
      radius: REACH,
      prompt: `Talk to ${member.name}`,
      enabled: () => talking === null && player.motion.grounded,
    };
    return { member, brain, body, gaze: new Vector3(), item, whereabouts, owed: 0, shadow: true };
  });
  const brains = folk.map((person) => person.brain);
  const pip: PipState = { x: 0, z: 0, speed: 0 };
  const around: Surroundings = { pip, folk: brains, obstacles };
  const forward = new Vector3();

  const release = () => {
    talking?.brain.endTalk();
    talking = null;
  };

  const begin = (person: Townsperson) => {
    talking = person;
    line = -1;
    person.brain.beginTalk();
    const showAtOnce = gameStore.getState().settings.reducedMotion;
    if (!conversations.begin({ id: person.member.id, name: person.member.name }, release, showAtOnce)) release();
    else place(person);
  };

  /** Moves the body and what follows it to where the brain stands. */
  const place = (person: Townsperson) => {
    const { brain, body, item, whereabouts } = person;
    const { x, z } = brain.position;
    if (x !== body.root.position.x || z !== body.root.position.z) body.root.position.set(x, world.groundHeight(x, z), z);
    body.root.rotation.y = brain.heading;
    item.position.copy(body.root.position);
    whereabouts.x = x;
    whereabouts.z = z;
    whereabouts.activity = brain.activity;
    if (person !== talking) return;
    speaker.x = x;
    speaker.y = body.root.position.y;
    speaker.z = z;
    speaker.height = person.member.height;
  };

  const offs = [
    events.on('interact', ({ id }) => {
      if (talking) return;
      const person = folk.find((each) => each.item.id === id);
      if (person) begin(person);
    }),
    gameStore.subscribe((state, before) => {
      // A new game starts with everyone a stranger.
      if (state.phase === 'menu' && before.phase !== 'menu') conversations.forget();
    }),
  ];
  for (const person of folk) {
    offs.push(interactions.add(person.item));
    place(person);
  }

  /** The townsperson's turn to think and move, with the time it has been owed. */
  const step = (person: Townsperson, time: number, joyful: boolean) => {
    const { brain, body, gaze } = person;
    // Long gaps are taken in small steps, so nobody oversteps a corner.
    for (let left = person.owed; left > 0; left -= 0.1) brain.update(Math.min(left, 0.1), around);
    const gesture = brain.takeGesture();
    if (gesture) body.play(gesture);
    body.setMood(joyful ? 'happy' : brain.mood);
    if (brain.looking) {
      gaze.set(brain.look.x, brain.look.y, brain.look.z);
      body.lookAt(gaze);
    } else body.lookAt(null);
    place(person);
    body.update(person.owed, time + person.member.height * 37);
    person.owed = 0;
  };

  return {
    get speaker() {
      return talking ? speaker : null;
    },

    update(dt, time) {
      const { phase, save } = gameStore.getState();
      const inScene = phase === 'playing' || phase === 'cinematic';
      pip.x = player.position.x;
      pip.z = player.position.z;
      pip.speed = player.motion.speed;
      around.pip = inScene ? pip : null;

      if (talking) {
        const far = Math.hypot(pip.x - talking.brain.position.x, pip.z - talking.brain.position.z) > OUT_OF_EARSHOT;
        if (!inScene || far) {
          dialogue.abandon();
          release();
        } else {
          dialogue.tick(dt);
          const talk = dialogue.store.getState().talk;
          gestureLeft -= dt;
          // A gesture with each new line, and more while a long one is still coming out.
          if (talk && (talk.line !== line || (talk.shown < talk.text.length && gestureLeft <= 0))) {
            line = talk.line;
            gestureLeft = TALK_GESTURE;
            talking.brain.play('talk');
          }
        }
      }

      // Frozen time, as for screenshots, changes nobody's plans.
      if (dt > 0) mingle(brains, around.pip, chance);
      camera.getWorldDirection(forward);
      frame++;
      for (let i = 0; i < folk.length; i++) {
        const person = folk[i]!;
        person.owed = Math.min(person.owed + dt, 0.4);
        const dx = person.brain.position.x - camera.position.x;
        const dz = person.brain.position.z - camera.position.z;
        const distance = Math.hypot(dx, dz);
        const shadow = distance < (person.shadow ? SHADOW_FAR : SHADOW_NEAR);
        if (shadow !== person.shadow) {
          person.shadow = shadow;
          person.body.root.traverse((part) => void (part.castShadow = shadow));
        }
        // Far away or behind the camera, a few updates a second look the same.
        const behind = distance > 10 && dx * forward.x + dz * forward.z < 0;
        const every = person === talking ? 1 : behind || distance > 45 ? 4 : distance > 24 ? 2 : 1;
        if ((frame + i) % every === 0) step(person, time, save.finished);
      }
    },

    dispose() {
      offs.splice(0).forEach((off) => off());
      dialogue.abandon();
      talking = null;
      for (const person of folk) {
        roster.delete(person.member.id);
        person.body.dispose();
      }
      snowpal.dispose();
      removeSolid();
    },
  };
}
