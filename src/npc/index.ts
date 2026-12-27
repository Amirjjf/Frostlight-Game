/** The snowfolk of the Row, the Square and Merry Market: their bodies, their days and talking with Pip. */
import { type BufferGeometry, type Object3D, Vector3 } from 'three';
import { createSnowfolk } from '../character';
import type { ColliderDesc, GameContext, InteriorBuild, Interactable, Interactions, Player, Snowfolk, System, WorldBuild } from '../contracts';
import { acrossDoor, alongDoor, createDoors, type Doors } from '../core/doors';
import { LINES } from '../quests/lines';
import { gameStore } from '../state';
import { createBoard, type Item } from './board';
import { cast, type CastMember } from './cast';
import { celebrationDay, createGathering, type Gathering, planGathering } from './celebration';
import { createConversations } from './conversations';
import { mingle } from './crowd';
import { type Detail, inSight, simplify } from './detail';
import { dialogue } from './dialogue';
import { createDoorsteps, THANKS } from './doorsteps';
import { Folk, NOTICE_RANGE, type PipState, type Surroundings } from './folk';
import { homecoming } from './homecoming';
import { hut } from './neighbours';
import { SNOWPAL, SOLIDS } from './places';
import { type Arms, findArms } from './pose';
import { createBubbles } from './props/bubbles';
import { createItems, type Held } from './props/items';
import { createLaneProps, LANE_FIR, laneSolids } from './props/lane';
import { createScenery } from './props/scenery';
import { createPrimer, shapesIn } from './props/warm';
import { roster, type Whereabouts } from './roster';
import { createSnowpal } from './snowman';
import { createObstacles } from './steering';
import { tow } from './tow';
import { inPicture, mayRest } from './zones';

export { createDialogueStage } from './stage';

/** Pip can start a conversation this close, in metres. */
const REACH = 1.9;
/** Indoors a counter may stand between the two. */
const HOST_REACH = 2.4;
/** Seconds the host stays in after Pip has left, before coming out by the door. */
const HOST_STAYS = 6;
/** Nobody starts a walk in from a place nearer than this that the camera can see. */
const SEEN_WITHIN = 45;
/** This near the middle of a doorway's line, and no further out than this, Pip is in the way. */
const IN_THE_WAY = 0.8;
const BEFORE_THE_DOOR = 1.2;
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
const WARM_UP = 0.6;
/** Metres beyond which a few updates a second look the same. */
const HALF_RATE = 16;
const QUARTER_RATE = 34;
/** Steam shows this close. */
const STEAM_SEEN = 22;
/** What is in somebody's hands is too small to see beyond this, but for the lamplighter's flame. */
const HELD_SEEN = 28;

export interface SpeakerPlace {
  x: number;
  y: number;
  z: number;
  height: number;
}

/** The townsfolk's part in the ending of the story. */
export interface Festival {
  /** Those near come round the Great Tree, the mayor in front, and look up. Meant to be called behind a fade. */
  gather(): void;
  /** Where they look, as the star climbs. */
  watch(x: number, y: number, z: number): void;
  /** The star is up: cheer, hop, hug and dance. */
  cheer(): void;
  /** Back to their errands, this many seconds from now. */
  release(after: number): void;
}

export interface Npcs extends System {
  readonly festival: Festival;
  /** Who Pip is talking with, or null. */
  readonly speaker: Readonly<SpeakerPlace> | null;
  /** Everything of this module's in the scene. It shows and hides these itself. */
  readonly roots: ReadonlySet<Object3D>;
  /** Indoors only the room's host is drawn, standing in their place. Null sends them back to their day. */
  setInterior(room: InteriorBuild | null): void;
  /** True while a townsperson is on the way through this door, or waiting at it. */
  inDoorway(door: string): boolean;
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
  /** Stepped indoors for a moment on an errand. */
  away: boolean;
  /** Left out altogether: the arch does not show them, and nothing of theirs is due. */
  asleep: boolean;
  arms: Arms | null;
  held: Held | null;
  /** How far from the camera when last looked. */
  distance: number;
  /** Frame time not yet given to this one, while updated less often. */
  owed: number;
  /** The door they are keeping open. */
  holding: { door: string; release: () => void } | null;
  unwatch: () => void;
}

/** The longest stretch a townsperson lives in one step, so nobody oversteps a corner. */
const LONGEST_STEP = 0.1;

/** `shared` is the game's owner of the doors. Without one, the townsfolk look after the doors themselves. */
export function createNpcs(context: GameContext, world: WorldBuild, player: Player, interactions: Interactions, shared?: Doors): Npcs {
  const { scene, camera, events, materials, lights } = context;
  const snowpal = createSnowpal(materials);
  const snowpalY = world.groundHeight(SNOWPAL.x, SNOWPAL.z);
  snowpal.root.position.set(SNOWPAL.x, snowpalY, SNOWPAL.z);
  scene.add(snowpal.root);
  // What stands among the errands, and in the lane's garden, is solid to Pip too.
  const solids = [...SOLIDS, ...laneSolids(world.groundHeight)];
  const removeSolid = context.physics.addColliders(solids);
  // Only west of the square does the ground rise.
  const floor = (x: number, z: number) => (x < -37 ? world.groundHeight(x, z) : 0);
  const doors = shared ?? createDoors(world.doors, context.physics);
  const leaves = new Map<ColliderDesc, () => boolean>();
  for (const [name, door] of world.doors ?? []) leaves.set(door.leaf, () => doors.amount(name) > 0);
  const obstacles = createObstacles([...world.colliders, ...solids], leaves, floor);
  const board = createBoard();
  const items = createItems(materials);
  const laneProps = createLaneProps(materials, world.groundHeight);

  const conversations = createConversations(events, dialogue, () => gameStore.getState().save);
  const chance = context.random('npc:mingle');
  let talking: Townsperson | null = null;
  /** The room Pip is in, with its host and the day the host left outside. */
  let inside: {
    around: Surroundings;
    host: { person: Townsperson; outdoors: Folk; wasOut: boolean; skipWayIn: () => boolean } | null;
  } | null = null;
  /** Those due to walk in, once nobody can see where they start. */
  const coming: Townsperson[] = [];
  let meltStage = 0;
  const roots = new Set<Object3D>([snowpal.root]);
  const speaker: SpeakerPlace = { x: 0, y: 0, z: 0, height: 0 };
  let line = -1;
  let gestureLeft = 0;
  let frame = 0;
  /** The square's light as last seen, and whether the later neighbours are out. */
  let light = 0;
  let out = false;
  let stageOpening = false;

  const folk: Townsperson[] = cast(world, world.colliders, obstacles, board).map((member) => {
    const brain = new Folk(member, context.random(`npc:${member.id}`));
    const body = createSnowfolk(materials, member.look, 'npc');
    // Over forwards in their own frame, whichever way they face.
    if (member.tip) body.root.rotation.order = 'YXZ';
    body.setMotion(brain.motion);
    const detail = simplify(body.root);
    const arms = findArms(body.root);
    if (arms && member.satchel) laneProps.satchel(arms.chest);
    const carried = new Set(member.routine.flatMap((task): Item[] => (task.hold ? [task.hold] : [])));
    const held = arms && carried.size ? items.give(arms, carried) : null;
    roots.add(body.root);
    const whereabouts: Whereabouts = { name: member.name, x: AWAY, z: AWAY, activity: brain.activity, body: body.root };
    roster.set(member.id, whereabouts);
    const item: Interactable = {
      id: `npc.${member.id}`,
      position: new Vector3(),
      radius: member.reach ?? REACH,
      prompt: `Talk to ${member.name}`,
      enabled: () => person.present && !person.away && !person.brain.passing && talking === null && player.motion.grounded,
    };
    const person: Townsperson = {
      member, brain, body, detail, gaze: new Vector3(), item, whereabouts, present: false, away: false, asleep: false, arms, held, distance: 0, owed: 0,
      holding: null,
      unwatch: doors.watch(() => (person.present && !person.away ? person.brain.position : null)),
    };
    return person;
  });
  /** Those out of doors, who see and make way for each other. */
  const brains: Folk[] = [];
  const byId = new Map(folk.map((person) => [person.member.id, person]));
  const actor = (id: string) => {
    const person = byId.get(id);
    return person?.present ? person : null;
  };
  const { centre, turn } = hut(world.spots);
  const scenery = createScenery(materials, world.groundHeight, board, actor, {
    x: centre.x + Math.sin(turn) * 1.45,
    z: centre.z + Math.cos(turn) * 1.45,
  });
  const bubbles = createBubbles(
    folk.map((person) => person.member.greeting).filter((name): name is string => !!name),
    [...folk.flatMap(({ member }) => [...member.routine.map((task) => task.say), member.comesIn].filter((say): say is string => !!say)), ...THANKS],
  );
  const doorsteps = createDoorsteps(materials, scene, world.groundHeight, laneProps, bubbles);
  const towing = folk.find((person) => person.member.trails);
  scene.add(scenery.root, laneProps.root, bubbles.root);
  roots.add(scenery.root).add(laneProps.root).add(bubbles.root);
  // Everything that will ever be drawn is loaded now, the people who are indoors or still to come included.
  const shapes = new Set<BufferGeometry>();
  for (const person of folk) {
    shapesIn(person.body.root, shapes);
    for (const shape of person.detail.shapes) shapes.add(shape);
  }
  shapesIn(scenery.root, shapes);
  shapesIn(laneProps.root, shapes);
  for (const shape of doorsteps.shapes) shapes.add(shape);
  const primer = createPrimer(shapes, bubbles.cards);
  scene.add(primer.root);
  const sledger = byId.get('hazel');
  const warm = new Vector3();
  const pip: PipState = { x: 0, z: 0, speed: 0 };
  const pipInDoorway = (name: string) => {
    const door = doors.get(name);
    if (!door) return false;
    const along = alongDoor(door, pip.x, pip.z);
    return along < BEFORE_THE_DOOR && along > -door.depth - 0.3 && Math.abs(acrossDoor(door, pip.x, pip.z)) < IN_THE_WAY;
  };
  const around: Surroundings = { pip, folk: brains, obstacles, floor, ready: (door) => doors.amount(door) > 0.95 && !pipInDoorway(door) };
  const forward = new Vector3();

  /** Keeps open the door the present step needs, and lets go of any other. */
  const tendDoor = (person: Townsperson) => {
    const wanted = person.present ? person.brain.door : null;
    if (wanted === (person.holding?.door ?? null)) return;
    person.holding?.release();
    person.holding = null;
    // With Pip in the way they wait with it shut.
    if (wanted && !(person.brain.waitingAtDoor && pipInDoorway(wanted))) person.holding = { door: wanted, release: doors.hold(wanted) };
  };

  /** True where the camera cannot catch somebody appearing: far off, out of the picture or behind the houses. */
  const unseen = ({ x, z }: { x: number; z: number }) => {
    const dx = x - camera.position.x, dz = z - camera.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance > SEEN_WITHIN || !inSight(x, z, camera.position)) return true;
    camera.getWorldDirection(forward);
    const level = Math.hypot(forward.x, forward.z);
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect) + 0.15;
    return level > 0.3 && (dx * forward.x + dz * forward.z) / (distance * level) < Math.cos(half);
  };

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
    // What carries a rider says itself how high it is.
    position.set(x, person.member.seat ? brain.lift : world.groundHeight(x, z) + brain.lift, z);
    body.root.rotation.y = brain.heading;
    if (person.member.tip) body.root.rotation.x = person.member.tip();
    item.position.copy(position);
    // Somebody indoors is out of reach of snowballs and ears.
    whereabouts.x = person.away ? AWAY : x;
    whereabouts.z = person.away ? AWAY : z;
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
    person.member.watch?.(brain);
    for (let i = 0; i < steps; i++) brain.update(person.owed / steps, surroundings);
    // Also in a frozen picture, where nobody's day moves on.
    person.member.seat?.(brain);
    if (brain.hidden !== person.away) indoors(person, brain.hidden);
    tendDoor(person);
    if (brain.greeted !== null) {
      const { height, card } = person.member;
      bubbles.say(brain.greeted, body.root, height, person.distance, card?.x, card?.z);
      brain.greeted = null;
    }
    const gesture = brain.takeGesture();
    if (gesture) body.play(gesture);
    body.setMood(brain.snowballMood ?? (joyful ? 'happy' : brain.mood));
    if (brain.looking) {
      gaze.set(brain.look.x, brain.look.y, brain.look.z);
      body.lookAt(gaze);
    } else body.lookAt(null);
    place(person);
    body.update(person.owed, time + person.member.height * 37);
    // After the character's own animation, so that full hands stay where the things are.
    const moment = time + person.member.height * 11;
    person.arms?.apply(brain.pose, moment, person.owed, !!person.member.look.prop);
    const small = person.distance > HELD_SEEN && brain.hold !== 'pole';
    person.held?.update(small ? null : brain.hold, brain.pose, moment);
    person.owed = 0;
  };

  /** In the scene only while out of doors and somewhere the picture or the day has a use for them. */
  const stage = (person: Townsperson) => {
    const { root } = person.body;
    const wanted = person.present && !person.away && !person.asleep;
    if (wanted === (root.parent === scene)) return;
    if (wanted) scene.add(root);
    else scene.remove(root);
  };

  const rest = (person: Townsperson, asleep: boolean) => {
    person.asleep = asleep;
    if (asleep) {
      person.holding?.release();
      person.holding = null;
      person.owed = 0;
    }
    stage(person);
  };

  /** Steps in at a door, or out again. */
  const indoors = (person: Townsperson, away: boolean) => {
    person.away = away;
    const at = brains.indexOf(person.brain);
    if (away) {
      if (person === talking) {
        dialogue.abandon();
        release();
      }
      if (at >= 0) brains.splice(at, 1);
    } else {
      // A host coming in at home is not one of the street.
      if (at < 0 && inside?.host?.person !== person) brains.push(person.brain);
    }
    stage(person);
  };

  /** Puts somebody out of doors: at home and in the middle of something, or walking in from their door. */
  const appear = (person: Townsperson, walking: boolean) => {
    const { brain, body, member } = person;
    if (walking && member.arrives) brain.enter(member.arrives);
    else brain.settle();
    person.present = true;
    person.asleep = false;
    person.owed = 0;
    indoors(person, brain.hidden);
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
    person.away = false;
    person.asleep = false;
    tendDoor(person);
    const at = brains.indexOf(person.brain);
    if (at >= 0) brains.splice(at, 1);
    stage(person);
    person.whereabouts.x = person.whereabouts.z = AWAY;
  };

  const opening = () => {
    disperse();
    board.reset();
    const rider = byId.get('button')!.member;
    board.sledge.x = rider.home.x;
    board.sledge.z = rider.home.z;
    board.sledge.heading = rider.heading;
    out = false;
    light = 0;
    coming.length = 0;
    for (const person of folk) retire(person);
    for (const person of folk) if (atStart(person)) appear(person, false);
    bubbles.clear();
  };
  /** Out of doors from the first moment. */
  const atStart = ({ member }: Townsperson) => !member.arrives && !member.atHome;

  /** The later neighbours come out as the square lights up, and are gone again in a new game. */
  const watchLight = () => {
    const now = lights.getRestoration('square');
    const sudden = now - light > SUDDEN;
    light = now;
    if (now >= COMES_OUT === out) return;
    out = !out;
    coming.length = 0;
    for (const person of folk) {
      if (!person.member.arrives) continue;
      if (!out) retire(person);
      else if (sudden) appear(person, false);
      else coming.push(person);
    }
  };

  /** Lets in those whose way in starts where nobody is looking. */
  const letIn = () => {
    for (let i = coming.length - 1; i >= 0; i--) {
      const person = coming[i]!;
      if (!unseen(person.member.arrives![0]!)) continue;
      coming.splice(i, 1);
      appear(person, true);
    }
  };

  /** Those at the ending, each with their own day put by, and where the celebration has got to. */
  let party: {
    gathering: Gathering;
    guests: Map<Townsperson, Folk>;
    /** Guests who are back where their own day waits. */
    back: Townsperson[];
    /** Seconds until they go home. */
    homeIn: number;
    /** Until those who cannot leave their seat or sledge cheer again. */
    beat: number;
  } | null = null;
  const festive: Surroundings = { ...around, pip: null };

  /** Gives somebody another day to live, in their place among the others in the street. */
  const swap = (person: Townsperson, brain: Folk) => {
    const at = brains.indexOf(person.brain);
    person.holding?.release();
    person.holding = null;
    person.brain = brain;
    if (at >= 0) brains[at] = brain;
    person.away = brain.hidden;
    person.asleep = false;
    stage(person);
    person.body.setMotion(brain.motion);
    person.held?.update(null, null, 0);
    person.owed = 0;
    place(person);
  };

  /** Everybody takes up their own day again at once. */
  const disperse = () => {
    if (!party) return;
    const { guests } = party;
    party = null;
    for (const [person, own] of guests) swap(person, own);
  };

  const festival: Festival = {
    gather() {
      goOut();
      disperse();
      if (talking) {
        dialogue.abandon();
        release();
      }
      const gathering = createGathering();
      const guests = new Map<Townsperson, Folk>();
      const back: Townsperson[] = [];
      party = { gathering, guests, back, homeIn: Infinity, beat: 0 };
      // Whoever is carried or still on the way somewhere goes on as before.
      const free = folk.filter(({ present, away, brain, member }) => present && !away && !brain.arriving && !member.mount && !member.seat && member.group !== 'sledge');
      const candidates = free.map(({ member, brain }) => ({
        id: member.id,
        x: brain.position.x,
        z: brain.position.z,
        rooted: !!member.card || member.perch !== undefined,
      }));
      planGathering(candidates, obstacles).forEach((part, index) => {
        const person = byId.get(part.id)!;
        const day = celebrationDay(person.member, part, index, gathering, () => back.push(person));
        person.brain.endChat();
        guests.set(person, person.brain);
        swap(person, new Folk(day, context.random(`npc:${part.id}:ending`)));
      });
    },
    watch(x, y, z) {
      if (!party) return;
      const { look } = party.gathering;
      look[0] = x;
      look[1] = y;
      look[2] = z;
    },
    cheer() {
      if (party && party.gathering.cue === 0) party.gathering.cue = 1;
    },
    release(after) {
      if (party) party.homeIn = after;
    },
  };

  /** Moves the celebration on. */
  const revel = (dt: number) => {
    if (!party) return;
    const { gathering, guests, back } = party;
    party.homeIn -= dt;
    if (party.homeIn <= 0) gathering.cue = 2;
    party.beat -= dt;
    if (gathering.cue === 1 && party.beat <= 0) {
      party.beat = 2.6;
      // Those on benches, sledges and each other's arms join in from there.
      for (const person of folk) {
        if (person.present && (person.member.mount || person.member.perch !== undefined)) person.brain.play('cheer');
      }
    }
    for (let i = back.length - 1; i >= 0; i--) {
      const person = back[i]!;
      if (person === talking) continue;
      back.splice(i, 1);
      const own = guests.get(person);
      guests.delete(person);
      if (own) swap(person, own);
    }
    if (guests.size === 0 && gathering.cue === 2) party = null;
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
    for (const person of folk) person.body.root.visible = true;
    for (const root of doorsteps.roots) root.visible = true;
    snowpal.root.visible = scenery.root.visible = laneProps.root.visible = true;
    bubbles.clear();
    if (host) {
      const { person, outdoors, wasOut } = host;
      person.brain = outdoors;
      person.item.radius = person.member.reach ?? REACH;
      retire(person);
      if (!wasOut) return;
      // Still at home as far as the street knows: they come out by their own door presently.
      if (!outdoors.goIndoors(HOST_STAYS)) appear(person, false);
      else {
        person.present = true;
        person.owed = 0;
        indoors(person, true);
        place(person);
      }
    }
  };

  /** The host stands at their place in the room, or follows Pip in from the street, on a short day of their own. */
  const welcome = (person: Townsperson, room: InteriorBuild) => {
    const late = person.present && !person.brain.within;
    const { config, skipWayIn } = homecoming(person.member, room, late ? pip : null);
    const brain = new Folk(config, context.random(`npc:${person.member.id}:indoors`));
    const host = { person, outdoors: person.brain, wasOut: person.present, skipWayIn };
    person.holding?.release();
    person.holding = null;
    // Out of the street's sight and ways while at home.
    const at = brains.indexOf(person.brain);
    if (at >= 0) brains.splice(at, 1);
    person.brain = brain;
    person.present = true;
    person.away = brain.hidden;
    person.asleep = false;
    person.owed = 0;
    person.item.radius = HOST_REACH;
    stage(person);
    person.body.root.visible = true;
    person.held?.update(null, null, 0);
    person.body.setMotion(brain.motion);
    person.distance = 0;
    person.detail.setDistance(0);
    person.detail.setSeen(true);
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
      if (state.phase === before.phase) return;
      if (state.phase === 'menu') {
        disperse();
        conversations.forget();
        stageOpening = true;
      } else if (state.phase === 'playing' && (before.phase === 'menu' || before.phase === 'loading')) {
        stageOpening = true;
      }
    }),
  ];
  for (const person of folk) if (!person.member.seat && !person.member.quiet) offs.push(interactions.add(person.item));
  for (const person of folk) if (atStart(person)) appear(person, false);

  return {
    get speaker() {
      return talking ? speaker : null;
    },

    roots,
    festival,

    inDoorway(door) {
      // Asked every frame by the prompt at the door, so no iterator and no closure.
      for (let i = 0; i < folk.length; i++) {
        const person = folk[i]!;
        if (person.present && !person.away && person.brain.door === door) return true;
      }
      return false;
    },

    setInterior(room) {
      goOut();
      if (!room) return;
      disperse();
      if (talking) {
        dialogue.abandon();
        release();
      }
      const person = folk.find((each) => each.member.id === room.host.npc);
      inside = { around: { pip, folk: [], obstacles: createObstacles(room.colliders) }, host: null };
      for (const each of folk) each.body.root.visible = false;
      for (const root of doorsteps.roots) root.visible = false;
      snowpal.root.visible = scenery.root.visible = laneProps.root.visible = false;
      bubbles.clear();
      if (person) inside.host = welcome(person, room);
    },

    update(dt, time) {
      primer.update();
      const { phase, save } = gameStore.getState();
      const inScene = phase === 'playing' || phase === 'cinematic';
      if (stageOpening) {
        stageOpening = false;
        if (board.time > 0) opening();
      }
      pip.x = player.position.x;
      pip.z = player.position.z;
      board.pip.x = pip.x;
      board.pip.z = pip.z;
      pip.speed = player.motion.speed;
      pip.greetings = inScene;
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

      if (!shared) doors.update(dt);
      // Indoors the street waits, and only the host goes on living.
      if (inside) {
        inside.around.pip = around.pip;
        if (!inside.host) return;
        const { person, skipWayIn } = inside.host;
        // Frozen time, as for screenshots: the host is at home already.
        if (dt === 0 && skipWayIn()) person.brain.settle();
        person.owed = Math.min(person.owed + dt, 0.4);
        step(person, time, save.finished, inside.around);
        bubbles.update(dt);
        return;
      }

      letIn();
      revel(dt);
      // Frozen time, as for screenshots, changes nobody's plans.
      if (dt > 0) mingle(brains, around.pip, chance);
      board.time += dt;
      board.clock = time;
      if (sledger?.present) tow(board, sledger.brain, around);
      camera.getWorldDirection(forward);
      frame++;
      for (let i = 0; i < folk.length; i++) {
        const person = folk[i]!;
        if (!person.present) continue;
        // Across the arch from the camera and with nowhere to be, they cost nothing.
        const { x, z } = person.brain.position;
        const resting = person !== talking && mayRest(x, z, camera.position, !!person.member.roams);
        if (resting !== person.asleep) rest(person, resting);
        if (resting) continue;
        person.owed = Math.min(person.owed + dt, 0.4);
        const dx = person.brain.position.x - camera.position.x;
        const dz = person.brain.position.z - camera.position.z;
        const distance = Math.hypot(dx, dz);
        person.distance = distance;
        person.detail.setDistance(distance);
        const seen = inPicture(x, z, camera.position) && inSight(x, z, camera.position);
        person.detail.setSeen(seen);
        // Out of sight or behind the camera, a few updates a second look the same.
        const behind = distance > 10 && dx * forward.x + dz * forward.z < 0;
        const nearPip = (person.brain.position.x - pip.x) ** 2 + (person.brain.position.z - pip.z) ** 2 < NOTICE_RANGE ** 2;
        // Whoever rides goes too fast to be seen to in turns.
        const every = person === talking || nearPip || (seen && person.member.seat) ? 1 : !seen || behind || distance > QUARTER_RATE ? 4 : distance > HALF_RATE ? 2 : 1;
        // At the ending they look up at the tree, not at Pip.
        if ((frame + i) % every === 0) step(person, time, save.finished, party && party.gathering.cue < 2 && party.guests.has(person) ? festive : around);
        const { hold } = person.brain;
        if (seen && distance < STEAM_SEEN && !person.away && person.arms && (hold === 'mug' || hold === 'cone' || hold === 'pouring')) {
          person.arms.right.hand.getWorldPosition(warm);
          warm.y += 0.12;
          scenery.steam(warm);
        }
      }
      scenery.update(time);
      for (let i = 0; i < scenery.stands.length; i++) {
        const stand = scenery.stands[i]!;
        const { x, z } = stand.position;
        stand.visible = inPicture(x, z, camera.position) && inSight(x, z, camera.position);
      }
      snowpal.root.visible = inPicture(SNOWPAL.x, SNOWPAL.z, camera.position) && inSight(SNOWPAL.x, SNOWPAL.z, camera.position);
      laneProps.root.visible = inPicture(LANE_FIR.x, LANE_FIR.z, camera.position) && inSight(LANE_FIR.x, LANE_FIR.z, camera.position);
      if (towing?.present) laneProps.trail(towing.brain, towing.arms?.right.hand ?? null);
      doorsteps.update(dt, time, pip);
      bubbles.update(dt);
    },

    dispose() {
      goOut();
      disperse();
      offs.splice(0).forEach((off) => off());
      dialogue.abandon();
      talking = null;
      for (const person of folk) {
        person.holding?.release();
        person.unwatch();
        roster.delete(person.member.id);
        person.held?.dispose();
        person.detail.dispose();
        person.body.dispose();
      }
      doorsteps.dispose();
      items.dispose();
      laneProps.dispose();
      scenery.dispose();
      bubbles.dispose();
      snowpal.dispose();
      removeSolid();
      if (!shared) doors.dispose();
    },
  };
}
