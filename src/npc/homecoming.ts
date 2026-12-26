/**
 * A host's short day while Pip is visiting: at their place in the room. One who was out in the street when Pip went
 * in is not there yet, but comes in by the door a few seconds later with the tray, so that nobody is in two places.
 */
import type { InteriorBuild } from '../contracts';
import type { CastMember } from './cast';
import type { FolkConfig, Task } from './folk';
import { at } from './places';
import { headingTo, type Point } from './steering';

/** Seconds after Pip that somebody from the street gets to the door. */
const BEHIND = 2.5;
/** Clear of the wall the door is in. */
const INSIDE_THE_DOOR = 0.25;
/** To the side of Pip's place on the way past, just outside the room Pip is given. */
const PAST_PIP = 1.4;
/** With Pip this near the door, nobody comes through it. */
const IN_THE_DOORWAY = 1;

export interface Homecoming {
  config: FolkConfig;
  /** Leaves out the way in, if there is any of it left. The day then has to be started again. */
  skipWayIn(): boolean;
}

/** `pip` is where Pip is, for one who has to follow in by the door, and null for one who is at home already. */
export function homecoming(member: CastMember, room: InteriorBuild, pip: Readonly<Point> | null): Homecoming {
  const [x, , z] = room.host.position;
  const { facing } = room.host;
  const home = at(x, z);
  let there = !pip;
  const coming = () => !there;

  // Into the room is `ahead`, and `side` is across it towards the host's place.
  const [entryX, , entryZ] = room.entry;
  const [exitX, , exitZ] = room.exit;
  const ahead = at(Math.sin(room.entryFacing), Math.cos(room.entryFacing));
  const hand = (x - entryX) * ahead.z - (z - entryZ) * ahead.x < 0 ? -1 : 1;
  const side = at(ahead.z * hand, -ahead.x * hand);
  const door = at(exitX + ahead.x * INSIDE_THE_DOOR, exitZ + ahead.z * INSIDE_THE_DOOR);
  const beside = at(door.x + ahead.x * 0.35 + side.x, door.z + ahead.z * 0.35 + side.z);
  const past = at(entryX + side.x * PAST_PIP, entryZ + side.z * PAST_PIP);
  const look: [number, number, number] = [room.entry[0], 1, room.entry[2]];

  const wayIn: Task[] = [
    {
      do: 'stand', time: [BEHIND, BEHIND], hidden: true, at: door, when: coming,
      until: () => !pip || Math.hypot(pip.x - door.x, pip.z - door.z) > IN_THE_DOORWAY, patience: Infinity,
    },
    { go: [beside, past], hold: 'tray', when: coming },
    { go: [home], say: member.comesIn, when: coming },
    // The last few centimetres, to stand exactly where the room has its host.
    { go: [home], through: true, when: coming },
    // Set down by the counter, which is on the side they came by.
    { do: 'stand', time: [1.2, 1.2], heading: headingTo(0, 0, side.x, side.z), pose: 'offer', when: coming, end: () => void (there = true) },
  ];
  return {
    config: {
      ...member,
      home,
      heading: facing,
      perch: undefined,
      mount: undefined,
      startAt: 0,
      mood: 'happy',
      routine: [
        ...(pip ? wayIn : []),
        // The first gesture is the greeting.
        { do: 'stand', time: [600, 600], hold: null, heading: facing, look, gestures: ['wave', 'nod', 'think', 'nod'], every: 4 },
      ],
    },
    skipWayIn() {
      if (there) return false;
      there = true;
      return true;
    },
  };
}
