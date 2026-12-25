/** The snowfolk of the Row and the Square: their bodies, their days and talking with Pip. */
import { type Object3D, Vector3 } from 'three';
import { createSnowfolk } from '../character';
import type { GameContext, InteriorBuild, Interactable, Interactions, Player, Snowfolk, System, WorldBuild } from '../contracts';
import { LINES } from '../quests/lines';
import { gameStore } from '../state';
import { cast, type CastMember, SNOWPAL } from './cast';
import { createConversations } from './conversations';
import { mingle } from './crowd';
import { type Detail, simplify } from './detail';
import { dialogue } from './dialogue';
import { Folk, type PipState, type Surroundings } from './folk';
import { roster, type Whereabouts } from './roster';
import { createSnowpal } from './snowman';
import { createObstacles } from './steering';

export { createDialogueStage } from './stage';

/** Pip can start a conversation this close, in metres. */
const REACH = 1.9;
/** Indoors a counter may stand between the two. */
const HOST_REACH = 2.4;
/**
 * The host stays in for a while after Pip has left, or they would stand right in front of them at the door. They are
 * back at their work once Pip is this far away and not looking, or so far that it does not matter.
 */
const HOST_RETURNS = 9;
const HOST_UNSEEN = 40;
/** Colliders that start above this are ceiling or beams, and in nobody's way. */
const OVERHEAD = 1.4;
/** A conversation is dropped when Pip is suddenly this far away, as after loading. */
const OUT_OF_EARSHOT = 4.5;
/** Seconds a talk gesture takes, after which a speaker still typing starts another. */
const TALK_GESTURE = 1.75;
/** How much light the square needs before the later neighbours come out. */
const COMES_OUT = 0.6;
/** A rise this steep in one frame is a load, not the wave of light: they are simply there. */
const SUDDEN = 0.35;
/** Where the roster has somebody who is not about, out of reach of snowballs and ears. */
const AWAY = -1000;
/** Seconds of its day a townsperson has behind it when first seen, so that nobody starts at attention. */
const WARM_UP = 1.6;
/** Metres beyond which a few updates a second look the same. */
const HALF_RATE = 16;
const QUARTER_RATE = 34;

export interface SpeakerPlace {
  x: number;
  y: number;
  z: number;
  height: number;
}

export interface Npcs extends System {
  /** Who Pip is talking with, or null. */
  readonly speaker: Readonly<SpeakerPlace> | null;
  /** Everything of this module's in the scene. It shows and hides these itself. */
  readonly roots: ReadonlySet<Object3D>;
  /** Indoors only the room's host is drawn, standing in their place. Null sends them back to their day. */
  setInterior(room: InteriorBuild | null): void;
}

interface Townsperson {
  member: CastMember;
  brain: Folk;
  body: Snowfolk;
  detail: Detail;
  gaze: Vector3;
  item: Interactable;
  whereabouts: Whereabouts;
  /** Out of doors. Some are not until the square is lit. */
  present: boolean;
  /** Frame time not yet given to this one, while updated less often. */
  owed: number;
}

/** The longest stretch a townsperson lives in one step, so nobody oversteps a corner. */
const LONGEST_STEP = 0.1;

export function createNpcs(context: GameContext, world: WorldBuild, player: Player, interactions: Interactions): Npcs {
  const { scene, camera, events, materials, lights } = context;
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
  /** The room Pip is in, with its host and the day the host left outside. */
  let inside: {
    around: Surroundings;
    host: { person: Townsperson; outdoors: Folk; wasOut: boolean } | null;
  } | null = null;
  /** A host who is still indoors, out of sight, after Pip has gone. */
  let lingering: Townsperson | null = null;
  let meltStage = 0;
  const roots = new Set<Object3D>([snowpal.root]);
  const speaker: SpeakerPlace = { x: 0, y: 0, z: 0, height: 0 };
  let line = -1;
  let gestureLeft = 0;
  let frame = 0;
  /** The square's light as last seen, and whether the later neighbours are out. */
  let light = 0;
  let out = false;

  const folk: Townsperson[] = cast(world, world.colliders, obstacles).map((member) => {
    const brain = new Folk(member, context.random(`npc:${member.id}`));
    const body = createSnowfolk(materials, member.look, 'npc');
    body.setMotion(brain.motion);
    const detail = simplify(body.root);
    roots.add(body.root);
    const whereabouts: Whereabouts = { name: member.name, x: AWAY, z: AWAY, activity: brain.activity, body: body.root };
    roster.set(member.id, whereabouts);
    const item: Interactable = {
      id: `npc.${member.id}`,
      position: new Vector3(),
      radius: REACH,
      prompt: `Talk to ${member.name}`,
      enabled: () => person.present && talking === null && player.motion.grounded,
    };
    const person: Townsperson = { member, brain, body, detail, gaze: new Vector3(), item, whereabouts, present: false, owed: 0 };
    return person;
  });
  /** Those out of doors, who see and make way for each other. */
  const brains: Folk[] = [];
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
    const { id, name, lines } = person.member;
    // At home, the host talks about home, and about the state of their guest.
    const key = inside?.host?.person === person ? [meltStage ? `${id}.melt${meltStage}` : '', `${id}.indoors`].find((each) => each in LINES) : undefined;
    if (!conversations.begin({ id, name, lines, key }, release)) release();
    else place(person);
  };

  /** Moves the body and what follows it to where the brain stands. */
  const place = (person: Townsperson) => {
    const { brain, body, item, whereabouts } = person;
    const { x, z } = brain.position;
    const { position } = body.root;
    if (x !== position.x || z !== position.z) position.set(x, world.groundHeight(x, z) + brain.lift, z);
    else if (brain.arriving) position.y = world.groundHeight(x, z) + brain.lift;
    body.root.rotation.y = brain.heading;
    item.position.copy(position);
    whereabouts.x = x;
    whereabouts.z = z;
    whereabouts.activity = brain.activity;
    if (person !== talking) return;
    speaker.x = x;
    speaker.y = position.y;
    speaker.z = z;
    speaker.height = person.member.height;
  };

  /** The townsperson's turn to think and move, with the time it has been owed. */
  const step = (person: Townsperson, time: number, joyful: boolean, surroundings: Surroundings = around) => {
    const { brain, body, gaze } = person;
    // Long gaps are taken in equal steps. A sliver left over by rounding would read as standing still.
    const steps = Math.ceil(person.owed / LONGEST_STEP - 1e-6);
    for (let i = 0; i < steps; i++) brain.update(person.owed / steps, surroundings);
    const gesture = brain.takeGesture();
    if (gesture) body.play(gesture);
    body.setMood(brain.snowballMood ?? (joyful ? 'happy' : brain.mood));
    if (brain.looking) {
      gaze.set(brain.look.x, brain.look.y, brain.look.z);
      body.lookAt(gaze);
    } else body.lookAt(null);
    place(person);
    body.update(person.owed, time + person.member.height * 37);
    person.owed = 0;
  };

  /** Puts somebody out of doors: at home and in the middle of something, or walking in from their door. */
  const appear = (person: Townsperson, walking: boolean) => {
    const { brain, body, member } = person;
    if (walking && member.arrives) brain.enter(member.arrives);
    else brain.settle();
    person.present = true;
    person.owed = 0;
    brains.push(brain);
    scene.add(body.root);
    body.root.visible = inside === null;
    place(person);
    if (walking) return;
    const { pip: seen } = around;
    around.pip = null;
    for (let t = 0; t < WARM_UP; t += LONGEST_STEP) {
      person.owed = LONGEST_STEP;
      step(person, t, false);
    }
    around.pip = seen;
  };

  const retire = (person: Townsperson) => {
    if (person === talking) {
      dialogue.abandon();
      release();
    }
    person.present = false;
    const at = brains.indexOf(person.brain);
    if (at >= 0) brains.splice(at, 1);
    scene.remove(person.body.root);
    person.whereabouts.x = person.whereabouts.z = AWAY;
  };

  /** The later neighbours come out as the square lights up, and are gone again in a new game. */
  const watchLight = () => {
    const now = lights.getRestoration('square');
    const sudden = now - light > SUDDEN;
    light = now;
    if (now >= COMES_OUT === out) return;
    out = !out;
    for (const person of folk) {
      if (!person.member.arrives) continue;
      if (out) appear(person, !sudden);
      else retire(person);
    }
  };

  /** Sends the host back to their day, and everyone outside back into view. */
  const goOut = () => {
    if (!inside) return;
    if (talking) {
      dialogue.abandon();
      release();
    }
    const { host } = inside;
    inside = null;
    if (host) {
      const { person, outdoors, wasOut } = host;
      person.brain = outdoors;
      person.item.radius = REACH;
      retire(person);
      if (wasOut) lingering = person;
    }
    for (const person of folk) person.body.root.visible = true;
    snowpal.root.visible = true;
  };

  /** Lets the host back into the street, where Pip cannot see them appear. */
  const letOut = (inScene: boolean) => {
    if (!lingering) return;
    if (inScene) {
      const { home } = lingering.member;
      const dx = home.x - camera.position.x, dz = home.z - camera.position.z;
      camera.getWorldDirection(forward);
      const seen = dx * forward.x + dz * forward.z > 0 && Math.hypot(dx, dz) < HOST_UNSEEN;
      if (seen || Math.hypot(home.x - pip.x, home.z - pip.z) < HOST_RETURNS) return;
    }
    const person = lingering;
    lingering = null;
    appear(person, false);
  };

  /** The host stands at their place in the room, on a short day of their own. */
  const welcome = (person: Townsperson, room: InteriorBuild) => {
    const [x, , z] = room.host.position;
    const { facing } = room.host;
    const home = { x, z };
    const brain = new Folk({
      ...person.member,
      home,
      heading: facing,
      perch: undefined,
      mood: 'happy',
      // The first gesture is the greeting.
      routine: [{ do: 'stand', time: [600, 600], heading: facing, look: [room.entry[0], 1, room.entry[2]], gestures: ['wave', 'nod', 'think', 'nod'], every: 4 }],
    }, context.random(`npc:${person.member.id}:indoors`));
    const host = { person, outdoors: person.brain, wasOut: person.present || lingering === person };
    lingering = null;
    person.brain = brain;
    person.present = true;
    person.owed = 0;
    person.item.radius = HOST_REACH;
    scene.add(person.body.root);
    person.body.root.visible = true;
    person.body.setMotion(brain.motion);
    person.detail.setDistance(0);
    place(person);
    return host;
  };

  const offs = [
    events.on('melt:stage', ({ stage }) => {
      // The host notices.
      if (stage > meltStage && talking === null) inside?.host?.person.brain.play('point');
      meltStage = stage;
    }),
    events.on('interact', ({ id }) => {
      if (talking) return;
      const person = folk.find((each) => each.item.id === id);
      if (person?.present) begin(person);
    }),
    events.on('snowball:hit', ({ target }) => {
      folk.find((each) => each.present && each.member.id === target)?.brain.hit();
    }),
    gameStore.subscribe((state, before) => {
      // A new game starts with everyone a stranger.
      if (state.phase === 'menu' && before.phase !== 'menu') conversations.forget();
    }),
  ];
  for (const person of folk) offs.push(interactions.add(person.item));
  for (const person of folk) if (!person.member.arrives) appear(person, false);

  return {
    get speaker() {
      return talking ? speaker : null;
    },

    roots,

    setInterior(room) {
      goOut();
      if (!room) return;
      if (talking) {
        dialogue.abandon();
        release();
      }
      const person = folk.find((each) => each.member.id === room.host.npc);
      const walls = room.colliders.filter((solid) => solid.shape === 'mesh'
        || solid.position[1] - (solid.shape === 'box' ? solid.halfSize[1] : solid.halfHeight) < OVERHEAD);
      inside = { around: { pip, folk: [], obstacles: createObstacles(walls) }, host: null };
      for (const each of folk) each.body.root.visible = false;
      snowpal.root.visible = false;
      if (person) inside.host = welcome(person, room);
    },

    update(dt, time) {
      const { phase, save } = gameStore.getState();
      const inScene = phase === 'playing' || phase === 'cinematic';
      pip.x = player.position.x;
      pip.z = player.position.z;
      pip.speed = player.motion.speed;
      around.pip = inScene ? pip : null;
      watchLight();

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

      // Indoors the street waits, and only the host goes on living.
      if (inside) {
        inside.around.pip = around.pip;
        const person = inside.host?.person;
        if (!person) return;
        person.owed = Math.min(person.owed + dt, 0.4);
        step(person, time, save.finished, inside.around);
        return;
      }

      letOut(inScene);
      // Frozen time, as for screenshots, changes nobody's plans.
      if (dt > 0) mingle(brains, around.pip, chance);
      camera.getWorldDirection(forward);
      frame++;
      for (let i = 0; i < folk.length; i++) {
        const person = folk[i]!;
        if (!person.present) continue;
        person.owed = Math.min(person.owed + dt, 0.4);
        const dx = person.brain.position.x - camera.position.x;
        const dz = person.brain.position.z - camera.position.z;
        const distance = Math.hypot(dx, dz);
        person.detail.setDistance(distance);
        // Far away or behind the camera, a few updates a second look the same.
        const behind = distance > 10 && dx * forward.x + dz * forward.z < 0;
        const every = person === talking ? 1 : behind || distance > QUARTER_RATE ? 4 : distance > HALF_RATE ? 2 : 1;
        if ((frame + i) % every === 0) step(person, time, save.finished);
      }
    },

    dispose() {
      goOut();
      offs.splice(0).forEach((off) => off());
      dialogue.abandon();
      talking = null;
      for (const person of folk) {
        roster.delete(person.member.id);
        person.detail.dispose();
        person.body.dispose();
      }
      snowpal.dispose();
      removeSolid();
    },
  };
}
