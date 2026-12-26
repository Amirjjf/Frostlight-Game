/**
 * Going into homes and out again: the prompts at the doors, the walk through (or a plain fade), what is drawn on
 * each side, and how much Pip melts.
 */
import { type Light, type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import type {
  EventBus, InteriorBuild, InteriorId, Interactions, Player, Snowfolk, System, Vec3, WorldBuild,
} from '../contracts';
import type { Doors } from '../core/doors';
import { Curtain } from './curtain';
import { entrancePrompt, roomAt } from './loading';
import { Melt } from './melt';
import { Passage } from './passage';
import { placeView } from './view';

/**
 * Each home's way in and out. `step` is how far in front of the door spot Pip comes out, and `turn` how far the
 * camera is then swung from straight behind them: the house is right behind, and a lamp post stands by the
 * bakery's door, so the camera looks along the shop front and sees the door shut.
 */
const STEP_OUT = 1;
const TURN_OUT = 1.45;
export const LEAVE_PROMPT = 'Go outside';
export const MELT_HINT = 'It is warm in here. Pip is getting a little soft.';
const HINT_SECONDS = 7;
/** How far from the door spot towards the house the way in is offered, clear of whoever stands in the street. */
const AT_THE_DOOR = 0.45;
const DOOR_REACH = 1.35;
/** The space kept between a lens and the walls, floor and ceiling. */
const LENS_GAP = 0.15;

export interface PlacesDeps {
  events: EventBus;
  world: Pick<WorldBuild, 'root' | 'spots' | 'interiors'>;
  scene: { readonly children: readonly Object3D[] };
  player: Pick<Player, 'position' | 'heading' | 'teleport' | 'motion'> & { setHeld(held: boolean): void };
  pip: Pick<Snowfolk, 'root' | 'setMelt'> & Partial<Pick<Snowfolk, 'setMotion'>>;
  rig: { snap(yaw?: number): void; setInterior(room: InteriorBuild | null): void; setEnabled?(enabled: boolean): void };
  /**
   * What it takes for Pip to walk through a door that opens: the doors, the camera and the ground. Without them
   * there is only the fade.
   */
  walk?: {
    doors: Doors;
    camera: PerspectiveCamera;
    groundHeight(x: number, z: number): number;
    /** The picture as drawn, to melt from. */
    picture?: HTMLCanvasElement;
    /** True for those who ask for less movement: they get the plain fade. */
    reducedMotion?(): boolean;
  };
  view: { setInterior?(room: InteriorBuild | null): void };
  npcs: {
    readonly speaker: unknown;
    /** Their own scene children, which they show and hide themselves. */
    readonly roots: ReadonlySet<Object3D>;
    setInterior(room: InteriorBuild | null): void;
    /** True while a townsperson is using a door. */
    inDoorway?(door: string): boolean;
  };
  interactions: Pick<Interactions, 'add'>;
  /** Requests a room if its scene is still being prepared. */
  load?(id: InteriorId, curtain: Promise<void>): Promise<void> | undefined;
  /** True while the game is being played and watched from behind Pip. */
  playing(): boolean;
  /** Told of every change of place, before anything outdoors is hidden. */
  changed?(room: InteriorBuild | null): void;
}

export interface Places extends System {
  /** The room that is being shown, or null for the city. */
  readonly room: InteriorBuild | null;
  /** True while Pip is going through a door. */
  readonly busy: boolean;
  /** Has to run after the physics and before Pip and the camera move: it holds both while Pip walks through. */
  readonly actor: System;
  /** To be called once the picture is drawn. */
  drawn(): void;
  addExit(room: InteriorBuild): void;
  /** 0 is frozen, 1 is as melted as it gets. */
  readonly melt: number;
  readonly melting: boolean;
  /** The room whose floor the point is on. */
  roomAt(position: Vec3): InteriorBuild | null;
  /** Draws the city or a room at once. Pip is not moved. */
  show(room: InteriorBuild | null): void;
  /** At once, with no fade: Pip just inside the room, or out in the street in front of the door just left. */
  go(room: InteriorBuild | null): void;
  /** Drops a passage where it is and gives Pip back the controls, as when something else moves them. */
  cancel(): void;
  /** Drops any passage, shuts every door and brings the city back, Pip frozen. For the menu, new games, loads. */
  reset(): void;
  /** Where the game should be saved as standing, when that is not where Pip is. */
  savedPosition(): Vec3 | null;
  /** Lets the warmth or the cold work for this long at once. For tests. */
  pass(seconds: number): void;
}

export function createPlaces(deps: PlacesDeps): Places {
  const { events, world, scene, player, pip, rig, view, npcs, interactions } = deps;
  const curtain = new Curtain();
  const melt = new Melt();
  /** What this module has hidden, and has to show again. */
  const hidden: Object3D[] = [];
  let room: InteriorBuild | null = null;
  let applied = 0;
  let stage = 0;
  let hinted = false;
  let hintLeft = 0;
  let preparing: Promise<void> | undefined;
  let cover: (() => void) | undefined;
  const { walk } = deps;
  const passage = walk && rig.setEnabled && pip.setMotion ? new Passage({
    doors: walk.doors, camera: walk.camera, player, groundHeight: walk.groundHeight,
    pip: { setMotion: (motion) => pip.setMotion!(motion) },
    rig: { snap: (yaw) => rig.snap(yaw), setEnabled: (enabled) => rig.setEnabled!(enabled) },
  }) : null;
  // Pip is never shut into a hallway.
  const unwatch = walk?.doors.watch(() => (room ? null : player.position), true);
  const busy = () => curtain.busy || !!passage?.busy;

  const tell = (fade: number, hint: string | null) => {
    const now = placeView.getState();
    const glow = passage?.glow ?? 0, still = passage?.still ?? 0;
    if (now.fade !== fade || now.hint !== hint || now.glow !== glow || now.still !== still) {
      placeView.setState({ fade, hint, glow, still });
    }
  };
  const hintNow = () => (hintLeft > 0 ? MELT_HINT : null);

  const show = (next: InteriorBuild | null) => {
    if (next === room) return;
    const left = room;
    if (left) {
      // Undone in the reverse order, so each side restores exactly what it found.
      for (const object of hidden.splice(0)) object.visible = true;
      npcs.setInterior(null);
      view.setInterior?.(null);
      rig.setInterior(null);
      left.root.visible = false;
      world.root.visible = true;
    }
    room = next;
    if (left) events.emit('interior:leave', { id: left.id });
    deps.changed?.(next);
    if (!next) return;
    // Whatever the renderer adds for the room from here on is left alone.
    const outdoors = [...scene.children];
    world.root.visible = false;
    next.root.visible = true;
    rig.setInterior(next);
    view.setInterior?.(next);
    npcs.setInterior(next);
    for (const object of outdoors) {
      // Lights stay, as taking one away would rebuild every shader. The renderer dims them instead.
      if (!object.visible || object === pip.root || object === next.root || (object as Light).isLight || npcs.roots.has(object)) continue;
      object.visible = false;
      hidden.push(object);
    }
    events.emit('interior:enter', { id: next.id });
  };

  const doorOf = (of: InteriorBuild) => world.spots.get(of.doorSpot);

  /** Where Pip comes out, in the street in front of the door and facing away from it. */
  const doorstep = (of: InteriorBuild): { position: Vec3; facing: number } | null => {
    const door = doorOf(of);
    if (!door) return null;
    const [x, y, z] = door.position;
    const facing = door.facing ?? 0;
    return { position: [x + Math.sin(facing) * STEP_OUT, y, z + Math.cos(facing) * STEP_OUT], facing };
  };

  /** Moves Pip to the other side of a door and puts the camera where it can see them. */
  const cross = (next: InteriorBuild | null) => {
    let yaw: number | undefined;
    if (next) player.teleport(next.entry, next.entryFacing);
    else if (room) {
      const out = doorstep(room);
      if (out) {
        player.teleport(out.position, out.facing);
        yaw = out.facing + TURN_OUT;
      }
    }
    show(next);
    rig.snap(yaw);
  };

  const release = () => player.setHeld(false);

  const cancel = () => {
    cover?.();
    cover = undefined;
    preparing = undefined;
    passage?.cancel();
    curtain.cancel();
    release();
    tell(0, hintNow());
  };

  /** Pip walks through, if the room's door in the street opens. */
  const walkThrough = (next: InteriorBuild | null): boolean => {
    const of = next ?? room;
    if (!passage || !of || walk!.reducedMotion?.()) return false;
    const out = doorstep(of);
    return !!out && passage.start({
      door: of.doorSpot,
      room: of,
      inward: next !== null,
      outside: { ...out, turn: TURN_OUT },
      change: show,
      done: () => {},
    });
  };

  const through = (next: InteriorBuild | null) => {
    if (busy()) return;
    if (next && deps.load) {
      const curtain = new Promise<void>((resolve) => { cover = resolve; });
      const loading = deps.load(next.id, curtain);
      if (loading) {
        preparing = loading;
        void loading.then(() => {
          if (preparing === loading) preparing = undefined;
        }, (error: unknown) => {
          if (preparing !== loading) return;
          cancel();
          const out = doorstep(next);
          if (out) player.teleport(out.position, out.facing);
          rig.snap();
          console.error(error);
        });
      } else cover = undefined;
    }
    if (walkThrough(next)) return;
    if (!curtain.start(() => {
      cover?.();
      cover = undefined;
      if (preparing) return false;
      cross(next);
      return true;
    }, release)) return;
    player.setHeld(true);
  };

  const applyMelt = () => {
    if (melt.amount !== applied) {
      applied = melt.amount;
      pip.setMelt?.(applied);
    }
    if (melt.stage !== stage) {
      stage = melt.stage;
      events.emit('melt:stage', { stage: melt.stage });
    }
  };

  const warm = (dt: number) => {
    const fire = room?.fire;
    melt.update(dt, {
      indoors: room !== null,
      fireDistance: fire ? Math.hypot(player.position.x - fire[0], player.position.z - fire[2]) : Infinity,
      held: npcs.speaker !== null,
    });
    applyMelt();
    if (melt.melting && !hinted) {
      hinted = true;
      hintLeft = HINT_SECONDS;
    }
  };

  const offs = [
    events.on('interact', ({ id }) => {
      if (!deps.playing() || busy()) return;
      for (const each of world.interiors.values()) {
        if (id === `interior.enter.${each.id}` && !room) through(each);
        else if (id === `interior.exit.${each.id}` && room === each) through(null);
      }
    }),
  ];

  for (const each of world.interiors.values()) {
    const door = doorOf(each);
    if (door) {
      const [x, y, z] = door.position;
      offs.push(interactions.add({
        id: `interior.enter.${each.id}`,
        position: new Vector3(x - Math.sin(door.facing) * AT_THE_DOOR, y, z - Math.cos(door.facing) * AT_THE_DOOR),
        radius: DOOR_REACH,
        prompt: entrancePrompt(each.id),
        enabled: () => room === null && !busy() && player.motion.grounded && !npcs.inDoorway?.(each.doorSpot),
      }));
    }
    if (!deps.load) addExit(each);
  }

  function addExit(each: InteriorBuild): void {
    // Offered once Pip has turned back towards the door, not the moment they arrive.
    const arrived = Math.hypot(each.entry[0] - each.exit[0], each.entry[2] - each.exit[2]);
    offs.push(interactions.add({
      id: `interior.exit.${each.id}`,
      position: new Vector3(...each.exit),
      radius: Math.max(0.65, Math.min(1, arrived - 0.05)),
      prompt: LEAVE_PROMPT,
      enabled: () => room === each && !busy(),
    }));
  }

  return {
    get room() {
      return room;
    },
    get busy() {
      return busy();
    },
    actor: {
      update(dt) {
        if (dt > 0) passage?.pose();
      },
      dispose() {},
    },
    drawn() {
      if (!passage?.turning) return;
      cover?.();
      cover = undefined;
      if (preparing) return;
      const { canvas } = placeView.getState();
      const picture = walk!.picture;
      const paper = canvas?.getContext('2d');
      if (canvas && picture && paper) {
        canvas.width = picture.width;
        canvas.height = picture.height;
        paper.drawImage(picture, 0, 0);
      }
      passage.change();
      tell(curtain.amount, hintNow());
    },
    addExit,
    get melt() {
      return melt.amount;
    },
    get melting() {
      return melt.melting;
    },

    roomAt([x, , z]) {
      return roomAt(world.interiors, x, z);
    },

    show,

    go(next) {
      cancel();
      cross(next);
    },

    cancel,

    reset() {
      cancel();
      walk?.doors.reset();
      cross(null);
      melt.reset();
      applyMelt();
      hinted = false;
      hintLeft = 0;
      tell(0, null);
    },

    savedPosition() {
      const of = passage?.room ?? room;
      return of ? (doorstep(of)?.position ?? null) : null;
    },

    pass(seconds) {
      for (let left = seconds; left > 0; left -= 0.25) warm(Math.min(0.25, left));
      tell(curtain.amount, hintNow());
    },

    update(dt) {
      if (dt <= 0) return;
      curtain.update(dt);
      passage?.update(dt);
      if (deps.playing() && !busy()) {
        hintLeft = Math.max(0, hintLeft - dt);
        warm(dt);
      }
      // Outside, the hint has nothing left to say.
      if (!room) hintLeft = 0;
      tell(curtain.amount, hintNow());
    },

    dispose() {
      offs.splice(0).forEach((off) => off());
      passage?.cancel();
      unwatch?.();
      curtain.cancel();
      placeView.setState({ fade: 0, hint: null, glow: 0, still: 0 });
    },
  };
}

/** The last word on the camera indoors: whatever set it, it stays between the walls, floor and ceiling. */
export function keepInside(camera: PerspectiveCamera, { bounds, height }: InteriorBuild): void {
  const { position } = camera;
  position.x = Math.max(bounds.min[0] + LENS_GAP, Math.min(bounds.max[0] - LENS_GAP, position.x));
  position.y = Math.max(LENS_GAP, Math.min(height - LENS_GAP, position.y));
  position.z = Math.max(bounds.min[1] + LENS_GAP, Math.min(bounds.max[1] - LENS_GAP, position.z));
}
