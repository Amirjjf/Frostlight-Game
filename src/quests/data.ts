/** The five chapters. Every id here is listed in docs/STORY_IDS.md for the world to provide. */
import type { DistrictId, QuestId } from '../contracts';
import type { Link, NpcId, QuestDef, Step } from './types';

export const DISTRICTS: readonly DistrictId[] = ['square', 'row', 'market', 'lane', 'lake', 'hill'];

/** How much of its light a district keeps before its fragment returns. Pip's home street welcomes the player. */
export const STARTING_LIGHT: Readonly<Record<DistrictId, number>> = { square: 0.3, row: 0.75, market: 0.1, lane: 0.1, lake: 0.1, hill: 0 };

export const NPC_NAMES: Readonly<Record<NpcId, string>> = {
  mayor: 'Mayor Marzipan',
  clove: 'Postmistress Clove',
  bram: 'Tinker Bram',
  juniper: 'Juniper',
  nettle: 'Nettle the boatkeeper',
};

/** Meeting the mayor opens the first four chapters. */
export const PROLOGUE = { npc: 'mayor', dialogue: 'mayor.welcome', line: 'Find Mayor Marzipan on Star Square' } as const;

/** A step that waits for one thing. */
function step(id: string, note: string, link: Link, extra: Pick<Step, 'restores' | 'findsFragment'> = {}): Step {
  return { id, line: link.line, note, parts: [{ id: 'only', label: link.line, chain: [link] }], ...extra };
}

const talk = (npc: NpcId, dialogue: string, line: string): Link => ({ on: 'talk', npc, dialogue, line });
const use = (id: string, prompt: string, line: string): Link => ({ on: 'interact', id, prompt, line });

function parcel(id: string, label: string, clue: string, pickUp: string, door: string, delivery: string): Step['parts'][number] {
  return {
    id,
    label,
    chain: [use(`parcel.${id}`, pickUp, clue), use(door, 'Deliver the parcel', delivery)],
  };
}

export const QUESTS: readonly QuestDef[] = [
  {
    id: 'parcels',
    giver: 'clove',
    place: 'Lantern Lane',
    blurb: 'Somebody on Lantern Lane has been counting parcels, and coming up short.',
    restores: { district: 'lane', spot: 'wave.lane', origin: [-50, 0, 0] },
    steps: [
      step('ask', 'Clove lost three parcels in the snow. I said I would look.', talk('clove', 'parcels.ask', 'Meet Postmistress Clove on Lantern Lane')),
      {
        id: 'deliver',
        line: 'Find the three lost parcels',
        note: 'All three parcels are behind the right doors.',
        parts: [
          parcel('sled', 'The parcel by the sled tracks', 'Follow the sled tracks', 'Pick up the parcel', 'door.holly', 'Take the parcel to the holly-wreath door'),
          parcel('musicbox', 'The humming parcel', 'Listen for a humming music box', 'Pick up the humming parcel', 'door.bell', 'Take the humming parcel to the door with the bell'),
          parcel('cat', 'The parcel on the porch roof', 'Climb the crates and the log store to reach the cat', 'Ask the cat for the parcel', 'door.candle', 'Take the parcel to the door with the candle'),
        ],
      },
      step('report', 'Clove stamped my mitten, to say thank you.', talk('clove', 'parcels.thanks', 'Tell Clove every parcel is home')),
    ],
  },
  {
    id: 'market',
    giver: 'bram',
    place: 'Merry Market',
    blurb: 'The market is open, but nobody can see what they are buying.',
    restores: { district: 'market', spot: 'wave.market', origin: [70, 0, -2] },
    steps: [
      step('ask', 'Tinker Bram’s light line is broken. His mittens are too thick to mend it.', talk('bram', 'market.ask', 'Meet Tinker Bram at the Merry Market')),
      step('light', 'I turned the lanterns until the glow found every stall.', { on: 'activity', activity: 'lightPuzzle', line: 'Turn the lanterns to lead the glow to every stall' }),
      step('thanks', 'Bram says I have a tinker’s eye. It is coal, but still.', talk('bram', 'market.thanks', 'Tell Tinker Bram the stalls are glowing')),
    ],
  },
  {
    id: 'snowballs',
    giver: 'juniper',
    place: 'Merry Market',
    blurb: 'A champion is wanted at the snowball range. Arms optional.',
    restores: { district: 'row', spot: 'wave.row', origin: [0, 0, 30] },
    steps: [
      step('ask', 'Juniper dared me: three rounds, and no crying if I miss.', talk('juniper', 'snowballs.ask', 'Meet Juniper at the snowball range')),
      step('range', 'Three rounds thrown. My twigs are still tingling.', { on: 'activity', activity: 'snowballRange', line: 'Play three rounds at the snowball range' }),
      step('prize', 'Juniper handed over the prize, a piece of the star.', talk('juniper', 'snowballs.prize', 'Collect your prize from Juniper')),
    ],
  },
  {
    id: 'ice',
    giver: 'nettle',
    place: 'Mirror Lake',
    blurb: 'Something is glimmering under the ice of Mirror Lake.',
    restores: { district: 'lake', spot: 'wave.lake', origin: [10, 0, -95] },
    steps: [
      step('ask', 'Nettle has seen a light swimming under the ice.', talk('nettle', 'ice.ask', 'Meet Nettle by the boathouse on Mirror Lake')),
      step('trace', 'I skated its pattern, and the light woke up.', { on: 'activity', activity: 'iceTrail', line: 'Follow the light under the ice and trace its pattern' }),
      step('lift', 'The fragment rose out of the lake, quite dry.', use('ice.fragment', 'Lift the fragment', 'Lift the fragment from the ice')),
    ],
  },
  {
    id: 'star',
    giver: 'mayor',
    place: 'Observatory Hill',
    blurb: 'Four pieces are home. The fifth has not shown itself yet.',
    restores: { district: 'square', spot: 'wave.square', origin: [0, 0, 0] },
    steps: [
      step('ask', 'The mayor thinks the old beacons on the hill can show us the last piece.', talk('mayor', 'star.ask', 'Take the four fragments to Mayor Marzipan')),
      step('flame', 'I borrowed a little flame, and promised to be careful with it.', use('flame.lantern', 'Take a flame', 'Fetch a flame at the foot of Observatory Hill')),
      step('beacons', 'Four beacons burn on the hill again.', { on: 'activity', activity: 'beacons', line: 'Carry the flame up and light the four beacons' },
        { restores: { district: 'hill', spot: 'wave.hill', origin: [-70, 14, -95] } }),
      step('find', 'There it was, shining where the beacons pointed.', use('fragment.hill', 'Take the last fragment', 'Take the last fragment on the hill'),
        { findsFragment: true }),
      step('place', 'I set the star back on the Great Tree. The whole city cheered.', use('tree.star', 'Set the star on the Great Tree', 'Bring the star home to the Great Tree')),
    ],
  },
];

export const QUEST: Readonly<Record<QuestId, QuestDef>> = Object.fromEntries(QUESTS.map((quest) => [quest.id, quest])) as Record<QuestId, QuestDef>;
