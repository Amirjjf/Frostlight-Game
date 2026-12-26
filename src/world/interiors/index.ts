import type { InteriorBuild, InteriorId, WorldInput } from '../../contracts';
import { bakeryRoom } from './bakery';
import { christmasRoom } from './christmas';
import { cocoaRoom } from './cocoa';

/** Every room Pip can enter, hidden until they do. */
export function buildInteriors(input: WorldInput): ReadonlyMap<InteriorId, InteriorBuild> {
  const rooms = new Map<InteriorId, InteriorBuild>();
  for (const room of [bakeryRoom(input), christmasRoom(input), cocoaRoom(input)]) {
    room.root.visible = false;
    rooms.set(room.id, room);
  }
  return rooms;
}

/** All rooms stand east of this. The city ends long before it. */
const ROOMS_FROM = 300;

export function roomAt(rooms: ReadonlyMap<InteriorId, InteriorBuild>, x: number, z: number): InteriorBuild | null {
  if (x < ROOMS_FROM) return null;
  for (const room of rooms.values()) {
    const { min, max } = room.bounds;
    if (x >= min[0] - 1 && x <= max[0] + 1 && z >= min[1] - 1 && z <= max[1] + 1) return room;
  }
  return null;
}
