/**
 * Going into homes and out again: the prompts at the doors, the fade, what is drawn on each side of it, and how
 * much Pip melts.
 */
import { type Light, type Object3D, type PerspectiveCamera, Vector3 } from 'three';
import type {
  EventBus, InteriorBuild, InteriorId, Interactions, Player, Snowfolk, System, Vec3, WorldBuild,
} from '../contracts';
import { Curtain } from './curtain';
import { Melt } from './melt';
import { placeView } from './view';

/**
 * Each home's way in and out. `step` is how far in front of the door spot Pip comes out, and `turn` how far the
 * camera is then swung from straight behind them. A lamp post stands against the bakery's door spot with the
 * house right behind, so Pip steps past it and the camera looks along the shop front.
 */
const DOORS: Readonly<Record<InteriorId, { prompt: string; step: number; turn: number }>> = {
  bakery: { prompt: 'Go into the bakery', step: 1, turn: 1.45 },
  christmas: { prompt: 'Go into the Christmas shop', step: 1, turn: 1.45 },
  cocoa: { prompt: 'Go into the cocoa house', step: 1, turn: 1.45 },
};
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
  player: Pick<Player, 'position' | 'teleport' | 'motion'> & { setHeld(held: boolean): void };
  pip: Pick<Snowfolk, 'root' | 'setMelt'>;
  rig: { snap(yaw?: number): void; setInterior(room: InteriorBuild | null): void };
  view: { setInterior?(room: InteriorBuild | null): void };
  npcs: {
    readonly speaker: unknown;
    /** Their own scene children, which they show and hide themselves. */
    readonly roots: ReadonlySet<Object3D>;
    setInterior(room: InteriorBuild | null): void;
  };
  interactions: Pick<Interactions, 'add'>;
  /** True while the game is being played and watched from behind Pip. */
  playing(): boolean;
  /** Told of every change of place, before anything outdoors is hidden. */
  changed?(room: InteriorBuild | null): void;
}

export interface Places extends System {
  /** The room that is being shown, or null for the city. */
  readonly room: InteriorBuild | null;
  /** True while a door's fade is under way. */
  readonly busy: boolean;
  /** 0 is frozen, 1 is as melted as it gets. */
  readonly melt: number;
  readonly melting: boolean;
  /** The room whose floor the point is on. */
  roomAt(position: Vec3): InteriorBuild | null;
  /** Draws the city or a room at once. Pip is not moved. */
  show(room: InteriorBuild | null): void;
  /** At once, with no fade: Pip just inside the room, or out in the street in front of the door just left. */
  go(room: InteriorBuild | null): void;
  /** Drops a fade where it is and gives Pip back the controls, as when something else moves them. */
  cancel(): void;
  /** Drops any fade and brings the city back, with Pip frozen. For the menu, new games and loads. */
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

  const tell = (fade: number, hint: string | null) => {
    const now = placeView.getState();
    if (now.fade !== fade || now.hint !== hint) placeView.setState({ fade, hint });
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
    const { step } = DOORS[of.id];
    return { position: [x + Math.sin(facing) * step, y, z + Math.cos(facing) * step], facing };
  };

  /** Moves Pip to the other side of a door and puts the camera where it can see them. */
  const cross = (next: InteriorBuild | null) => {
    let yaw: number | undefined;
    if (next) player.teleport(next.entry, next.entryFacing);
    else if (room) {
      const out = doorstep(room);
      if (out) {
        player.teleport(out.position, out.facing);
        yaw = out.facing + DOORS[room.id].turn;
      }
    }
    show(next);
    rig.snap(yaw);
  };

  const release = () => player.setHeld(false);

  const cancel = () => {
    curtain.cancel();
    release();
    tell(0, hintNow());
  };

  const through = (next: InteriorBuild | null) => {
    if (!curtain.start(() => cross(next), release)) return;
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
      if (!deps.playing() || curtain.busy) return;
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
        prompt: DOORS[each.id].prompt,
        enabled: () => room === null && !curtain.busy && player.motion.grounded,
      }));
    }
    // Offered once Pip has turned back towards the door, not the moment they arrive.
    const arrived = Math.hypot(each.entry[0] - each.exit[0], each.entry[2] - each.exit[2]);
    offs.push(interactions.add({
      id: `interior.exit.${each.id}`,
      position: new Vector3(...each.exit),
      radius: Math.max(0.65, Math.min(1, arrived - 0.05)),
      prompt: LEAVE_PROMPT,
      enabled: () => room === each && !curtain.busy,
    }));
  }

  return {
    get room() {
      return room;
    },
    get busy() {
      return curtain.busy;
    },
    get melt() {
      return melt.amount;
    },
    get melting() {
      return melt.melting;
    },

    roomAt([x, , z]) {
      for (const each of world.interiors.values()) {
        const { min, max } = each.bounds;
        if (x >= min[0] && x <= max[0] && z >= min[1] && z <= max[1]) return each;
      }
      return null;
    },

    show,

    go(next) {
      cancel();
      cross(next);
    },

    cancel,

    reset() {
      cancel();
      cross(null);
      melt.reset();
      applyMelt();
      hinted = false;
      hintLeft = 0;
      tell(0, null);
    },

    savedPosition() {
      return room ? (doorstep(room)?.position ?? null) : null;
    },

    pass(seconds) {
      for (let left = seconds; left > 0; left -= 0.25) warm(Math.min(0.25, left));
      tell(curtain.amount, hintNow());
    },

    update(dt) {
      if (dt <= 0) return;
      curtain.update(dt);
      if (deps.playing() && !curtain.busy) {
        hintLeft = Math.max(0, hintLeft - dt);
        warm(dt);
      }
      // Outside, the hint has nothing left to say.
      if (!room) hintLeft = 0;
      tell(curtain.amount, hintNow());
    },

    dispose() {
      offs.splice(0).forEach((off) => off());
      curtain.cancel();
      placeView.setState({ fade: 0, hint: null });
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
