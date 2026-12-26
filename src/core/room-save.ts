import type { InteriorBuild, InteriorId, SaveData, Vec3 } from '../contracts';
import { parseSave } from '../state';
import { browserStorage, readKey, SAVE_KEY } from '../state/storage';

interface RoomSave {
  id: InteriorId;
  position: Vec3;
}

type WithRoom = SaveData & { room?: unknown };

/** Keep the street position as the fallback for saves from a build without this room. */
export function savedRoom(save: WithRoom, rooms: ReadonlyMap<InteriorId, InteriorBuild>): RoomSave | null {
  let value = save.room;
  if (value === undefined) {
    const raw = readKey(browserStorage(), SAVE_KEY);
    if (raw && JSON.stringify(parseSave(raw)) === JSON.stringify(save)) {
      value = (JSON.parse(raw) as WithRoom).room;
    }
  }
  if (!value || typeof value !== 'object' || !('id' in value) || !('position' in value)) return null;
  const { id, position } = value;
  if (typeof id !== 'string' || !rooms.has(id as InteriorId) || !Array.isArray(position) || position.length !== 3) return null;
  const [x, y, z] = position as unknown[];
  return typeof x === 'number' && typeof y === 'number' && typeof z === 'number'
    && Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z) ? { id: id as InteriorId, position: [x, y, z] } : null;
}

export function resumePosition(room: InteriorBuild, position: Vec3): Vec3 {
  const [x, y, z] = position;
  const { min, max } = room.bounds;
  return x > min[0] && x < max[0] && z > min[1] && z < max[1] && y >= -0.05 && y < room.height - 1.4
    ? position : room.entry;
}
