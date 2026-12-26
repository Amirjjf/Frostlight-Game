/** The hosts who are only ever met at home. Each comes with their room, and there is none until the room exists. */
import type { SnowfolkLook, WorldBuild } from '../contracts';
import type { CastMember } from './cast';
import { at, stay } from './places';

const HOSTS: readonly { id: string; name: string; look: SnowfolkLook }[] = [
  {
    id: 'noelle',
    name: 'Noelle',
    look: { height: 1.4, roundness: 0.6, hat: 'pompom', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#B3262E' },
  },
  {
    id: 'maple',
    name: 'Maple',
    look: { height: 1.32, roundness: 0.95, hat: 'beret', hatColor: '#9A5532', wrap: 'apron', wrapColor: '#EFE3C8', wrapAccent: '#6B3A4A', mittenColor: '#9A5532', prop: 'mug' },
  },
];

export function hosts(interiors: WorldBuild['interiors']): CastMember[] {
  const expected = new Set([...interiors.values()].map((room) => room.host.npc));
  return HOSTS.filter((host) => expected.has(host.id)).map((host) => ({
    ...host,
    height: host.look.height,
    greeting: host.name,
    speed: 0.7,
    // Never stood in: at home the room says where they are.
    home: at(0, 0),
    heading: 0,
    mood: 'happy',
    atHome: true,
    busy: true,
    routine: [stay(600, 600)],
  }));
}
