/**
 * The one owner of the doors that open. Whoever needs a door open holds it, and lets go when through. It swings at
 * one pace for everybody, its leaf leaves the physics while it is more than a crack open, and it never closes on
 * somebody who stands in it.
 */
import type { Door, PhysicsWorld } from '../contracts';

/** Seconds from shut to wide open. */
export const SWING_SECONDS = 0.5;
/** Open further than this, the leaf is out of the way of Pip and of the townsfolk. */
const CRACK = 0.08;
/** A body's radius, and how far in front of the threshold it can still be caught by the closing leaf. */
const BODY = 0.3;
const IN_FRONT = 0.1;
/** The leaf hinges this far behind the threshold. */
const HINGES = 0.26;
/** How far the hallway reaches to the side and behind the threshold, for somebody who may not be shut in. */
const HALL_ACROSS = 3;
const HALL_BACK = 2.4;

/** How far a point is in front of a door's threshold, towards the street; negative inside. */
export const alongDoor = (door: Door, x: number, z: number) =>
  (x - door.position[0]) * Math.sin(door.facing) + (z - door.position[2]) * Math.cos(door.facing);
/** How far a point is to the side of the middle of a door's way in. */
export const acrossDoor = (door: Door, x: number, z: number) =>
  (x - door.position[0]) * Math.cos(door.facing) - (z - door.position[2]) * Math.sin(door.facing);

export interface Doors {
  get(name: string): Door | undefined;
  /**
   * Keeps the door open until the returned function is called. Any number may hold one door. With `now` it is
   * open at once, for a door first seen open.
   */
  hold(name: string, now?: boolean): () => void;
  /** 0 is shut, 1 wide open, eased as the leaf is. */
  amount(name: string): number;
  /**
   * Somebody who may be in a doorway, or null while they are nowhere. Nobody's door closes on them; `anywhere`
   * in the hallway, for somebody who could otherwise be shut in.
   */
  watch(body: () => { readonly x: number; readonly z: number } | null, anywhere?: boolean): () => void;
  update(dt: number): void;
  /** Everything shut at once and every hold forgotten, as for the menu, a new game or a load. */
  reset(): void;
  dispose(): void;
}

interface State {
  door: Door;
  holds: Set<symbol>;
  /** 0 to 1 at an even pace; the leaf eases it. */
  swung: number;
  /** Takes the shut leaf out of the physics, while it is in there. */
  removeLeaf: (() => void) | null;
}

const ease = (t: number) => t * t * (3 - 2 * t);

export function createDoors(doors: ReadonlyMap<string, Door> | undefined, physics: Pick<PhysicsWorld, 'addColliders'>): Doors {
  const states = new Map<string, State>();
  for (const [name, door] of doors ?? []) {
    states.set(name, { door, holds: new Set(), swung: 0, removeLeaf: physics.addColliders([door.leaf]) });
  }
  /** The same, walked every frame without making an iterator. */
  const all = [...states.values()];
  const watched = new Set<{ body: () => { readonly x: number; readonly z: number } | null; anywhere: boolean }>();

  const set = (state: State, swung: number) => {
    state.swung = swung;
    const amount = ease(swung);
    state.door.setOpen(amount);
    if (amount > CRACK) {
      state.removeLeaf?.();
      state.removeLeaf = null;
    } else state.removeLeaf ??= physics.addColliders([state.door.leaf]);
  };

  const occupied = ({ door }: State) => {
    for (const each of watched) {
      const at = each.body();
      if (!at) continue;
      const along = alongDoor(door, at.x, at.z);
      if (along > IN_FRONT) continue;
      const across = Math.abs(acrossDoor(door, at.x, at.z));
      if (each.anywhere ? along > -HALL_BACK && across < HALL_ACROSS : along > -(HINGES + door.width + BODY) && across < door.width / 2 + BODY) return true;
    }
    return false;
  };

  return {
    get: (name) => states.get(name)?.door,

    hold(name, now = false) {
      const state = states.get(name);
      if (!state) return () => {};
      const token = Symbol(name);
      state.holds.add(token);
      if (now) set(state, 1);
      return () => void state.holds.delete(token);
    },

    amount(name) {
      const state = states.get(name);
      return state ? ease(state.swung) : 0;
    },

    watch(body, anywhere = false) {
      const each = { body, anywhere };
      watched.add(each);
      return () => void watched.delete(each);
    },

    update(dt) {
      if (dt <= 0) return;
      for (let i = 0; i < all.length; i++) {
        const state = all[i]!;
        const step = dt / SWING_SECONDS;
        if (state.holds.size > 0) {
          if (state.swung < 1) set(state, Math.min(1, state.swung + step));
        } else if (state.swung > 0) {
          // Somebody in the way: it swings open again and waits for them.
          if (!occupied(state)) set(state, Math.max(0, state.swung - step));
          else if (state.swung < 1) set(state, Math.min(1, state.swung + step));
        }
      }
    },

    reset() {
      for (const state of states.values()) {
        state.holds.clear();
        set(state, 0);
      }
    },

    dispose() {
      for (const state of states.values()) {
        state.holds.clear();
        state.door.setOpen(0);
        state.removeLeaf?.();
        state.removeLeaf = null;
      }
      watched.clear();
    },
  };
}
