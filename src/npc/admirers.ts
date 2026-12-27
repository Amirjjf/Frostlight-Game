/**
 * Small groups come to see the Great Tree: they look up, point at something in it, turn to each other and hug,
 * and the children hop for joy. Each group keeps one beat by the shared clock, so a hug is always returned, and
 * somebody held up by Pip or a snowball falls back in with the others.
 */
import type { SnowfolkLook } from '../contracts';
import { type Board } from './board';
import type { CastMember } from './cast';
import type { Fidget, Task } from './folk';
import { lines } from './errands';
import { at, eye, toward } from './places';
import type { Point } from './steering';

const TREE = at(0, 0);
/** High in the branches. */
const CROWN = eye(TREE, 14);

/** Seconds of each part of the beat: looking up, pointing, telling each other, and the hug. */
const BEAT = [6, 5, 4, 7] as const;
const ROUND = BEAT[0] + BEAT[1] + BEAT[2] + BEAT[3];

/** Which part of the beat a group is in. */
function part(time: number): number {
  let left = time % ROUND;
  let index = 0;
  while (left >= BEAT[index]!) left -= BEAT[index++]!;
  return index;
}

interface Admirer {
  id: string;
  name: string;
  greeting: string;
  spot: Point;
  /** Whom they turn to, and put an arm round. */
  to: Point;
  child?: boolean;
  look: SnowfolkLook;
  lines: readonly string[];
}

/** `offset` sets one group's beat apart from another's. */
function admirer(board: Board, group: string, offset: number, who: Admirer): CastMember {
  const up = toward(who.spot, TREE);
  const side = toward(who.spot, who.to);
  // Half turned to each other, so that faces are seen from the walk as well as from the tree.
  const between = Math.atan2(Math.sin(up) + Math.sin(side), Math.cos(up) + Math.cos(side));
  // Which of their own sides the other one is on.
  const right = Math.sin(side - up) > 0;
  const beat = (index: number, extra: { heading: number; look: readonly [number, number, number]; fidget: readonly Fidget[]; pose?: 'aim' | 'embraceR' | 'embraceL'; mood?: 'happy' | 'surprised' }): Task => ({
    do: 'stand',
    time: [0.2, 0.2],
    until: () => part(board.time + offset) !== index,
    patience: ROUND,
    ...extra,
  });
  const partner = eye(who.to, who.look.height * 0.8);
  return {
    id: who.id,
    name: who.name,
    greeting: who.greeting,
    group,
    busy: true,
    child: who.child,
    height: who.look.height,
    speed: 0.8,
    home: who.spot,
    heading: up,
    mood: 'happy',
    look: who.look,
    lines: lines(...who.lines),
    routine: who.child
      ? [
        beat(0, { heading: up, look: CROWN, fidget: [{ gesture: 'point' }, { hop: true }], mood: 'surprised' }),
        beat(1, { heading: up, look: CROWN, fidget: [{ hop: 0.17, gesture: 'cheer' }], pose: 'aim' }),
        beat(2, { heading: between, look: partner, fidget: [{ gesture: 'talk' }, { gesture: 'nod' }] }),
        beat(3, { heading: between, look: CROWN, fidget: [{ hop: 0.17, gesture: 'cheer' }] }),
      ]
      : [
        beat(0, { heading: up, look: CROWN, fidget: [{ gesture: 'think' }, { gesture: 'nod' }], mood: 'surprised' }),
        beat(1, { heading: up, look: CROWN, fidget: [{}], pose: 'aim' }),
        beat(2, { heading: between, look: partner, fidget: [{ gesture: 'talk' }, { gesture: 'nod' }] }),
        beat(3, { heading: up, look: CROWN, fidget: [{ turn: right ? -0.25 : 0.25, gesture: 'nod' }, {}], pose: right ? 'embraceR' : 'embraceL' }),
      ],
  };
}

export function admirers(board: Board): CastMember[] {
  // In the middle of the way up from the Row, under the tree.
  const posy = at(0.95, 11.3), hal = at(1.55, 11.3);
  // A family west of the way, and a grown-up with a little one to the east, both well clear of the Mayor's walk
  // so that the story's prompt is not taken from the Mayor.
  const mum = at(-4.75, 9.0), bean = at(-4.15, 9.2), pea = at(-5.35, 9.2);
  const gran = at(3.95, 8.1), kit = at(4.5, 7.95);
  return [
    admirer(board, 'sweethearts', 16, {
      id: 'marigold', name: 'Marigold', greeting: 'Marigold', spot: posy, to: hal,
      look: { height: 1.36, roundness: 0.45, hat: 'beret', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#EFE3C8', wrapAccent: '#B3262E', mittenColor: '#B3262E' },
      lines: ['We had one look at the tree. That was an hour ago.', 'Count the lights with me. I got to nine and he hugged me.'],
    }),
    admirer(board, 'sweethearts', 16, {
      id: 'rowan', name: 'Rowan', greeting: 'Rowan', spot: hal, to: posy,
      look: { height: 1.55, roundness: 0.5, hat: 'earmuffs', hatColor: '#1F5B43', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#1F5B43' },
      lines: ['It is a very big tree. I am being very brave about it.', 'My arm is cold. That is why it is round Marigold.'],
    }),
    admirer(board, 'family', 0, {
      id: 'clover', name: 'Mrs. Clover', greeting: 'Clover', spot: mum, to: bean,
      look: { height: 1.5, roundness: 0.85, hat: 'bonnet', hatColor: '#486388', wrap: 'scarf', wrapColor: '#E2B04A', wrapAccent: '#6B3A4A', mittenColor: '#486388' },
      lines: ['Every year they say it cannot be prettier. Every year, hopping.', 'Look up, dears. No, further. Further than that.'],
    }),
    admirer(board, 'family', 0, {
      id: 'bean', name: 'Bean', greeting: 'Bean', spot: bean, to: mum, child: true,
      look: { height: 0.92, roundness: 0.8, hat: 'pompom', hatColor: '#3F7C76', wrap: 'scarf', wrapColor: '#B3262E', wrapAccent: '#EFE3C8', mittenColor: '#E2B04A' },
      lines: ['That light is mine. The one next to the other one.', 'I am not jumping. The ground is excited.'],
    }),
    admirer(board, 'family', 0, {
      id: 'pea', name: 'Pea', greeting: 'Pea', spot: pea, to: mum, child: true,
      look: { height: 0.82, roundness: 0.9, hat: 'earmuffs', hatColor: '#E2B04A', wrap: 'bowtie', wrapColor: '#1F5B43', wrapAccent: '#E2B04A', mittenColor: '#963849' },
      lines: ['Big! Big big big.', 'I saw a bauble. It had me in it.'],
    }),
    admirer(board, 'little-one', 9, {
      id: 'olive', name: 'Granny Olive', greeting: 'Olive', spot: gran, to: kit,
      look: { height: 1.28, roundness: 1, hat: 'bonnet', hatColor: '#6B3A4A', wrap: 'shawl', wrapColor: '#5E7391', wrapAccent: '#EFE3C8', mittenColor: '#6B3A4A' },
      lines: ['I have seen seventy of these. This one is showing off.', 'The little one points, I agree. That is the arrangement.'],
    }),
    admirer(board, 'little-one', 9, {
      id: 'kit', name: 'Kit', greeting: 'Kit', spot: kit, to: gran, child: true,
      look: { height: 0.88, roundness: 0.55, hat: 'pompom', hatColor: '#B3262E', wrap: 'shawl', wrapColor: '#3F7C76', wrapAccent: '#E2B04A', mittenColor: '#3F7C76' },
      lines: ['Gran says wish on a light. There are lots. I am busy.', 'Higher! I can see it better when I hop.'],
    }),
  ];
}
