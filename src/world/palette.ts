/** World colours, taken from docs/ART_BIBLE.md with small neighbours for variety. sRGB before lighting. */

export const PLASTER = {
  ochre: '#c98f4e',
  rose: '#b9695e',
  sage: '#7f9278',
  cream: '#d9c7a3',
  slate: '#5e7391',
  honey: '#d3a566',
  brick: '#a85a4a',
  mint: '#94a894',
  dusk: '#76819f',
  sand: '#c9b18c',
} as const;

export const TIMBER = { dark: '#4a2f22', brown: '#5d3d2a', ink: '#38302f', warm: '#6d4730' } as const;
export const STONE = { grey: '#6f6a72', light: '#8d8890', dark: '#565260', warm: '#837668' } as const;
export const ROOF = { red: '#8a4638', brown: '#6d4438', slate: '#4d5670', plum: '#5f4354', moss: '#4f5c50' } as const;
export const PAINT = {
  cream: '#e6d9bd',
  white: '#dcdfe2',
  red: '#b3262e',
  wine: '#7d2430',
  green: '#1f5b43',
  pine: '#2b5046',
  blue: '#35537a',
  teal: '#2f6a70',
  gold: '#e2b04a',
  mustard: '#c08a35',
} as const;
export const WOOD = { plank: '#8a6242', pale: '#a87e55', old: '#6e5a4c' } as const;
export const IRON = '#2e3038';
export const BRASS = '#b88a3e';
export const FIR = { deep: '#1d4a38', mid: '#2a6147', light: '#3d7757' } as const;

/** Glass of lanterns, brighter than any bulb. */
export const LANTERN = '#ffcc70';

/** Warm bulbs, the clear majority. Few, because each is its own material. */
export const BULB = { amber: '#ffb65c', gold: '#ffd58a' } as const;
/** Festive bulbs. They tint one shared white material, so a new colour costs no draw call. */
export const FESTIVE = { orange: '#ff8a3c', ruby: '#ff3b4e', green: '#35c46a', blue: '#3f8cff', pink: '#ff7fb0', violet: '#a47bff', ice: '#a9dcff' } as const;
/** Tiny lights by the thousand. White here is warm; `cool` is for ice, angels and stars. */
export const SPARK = { white: '#ffdca6', warm: '#ffc070', cool: '#bfe0ff', ruby: '#ff3040', green: '#2fd467', blue: '#3a7dff', pink: '#ff6fae', violet: '#9a6bff', gold: '#ffb030', orange: '#ff8428' } as const;
/** Mixtures for trees, hedges and facades, one light after the other. White holds all of them together. */
export const LIGHT = {
  white: [SPARK.white, SPARK.white, SPARK.warm, SPARK.white, SPARK.white],
  classic: [SPARK.white, SPARK.white, SPARK.ruby, SPARK.white, SPARK.white, SPARK.green, SPARK.white, SPARK.gold],
  party: [SPARK.ruby, SPARK.white, SPARK.blue, SPARK.gold, SPARK.green, SPARK.white, SPARK.pink, SPARK.orange, SPARK.white, SPARK.violet],
  ice: [SPARK.cool, SPARK.cool, SPARK.blue, SPARK.cool, SPARK.white],
  blue: [SPARK.blue, SPARK.cool, SPARK.blue],
  ruby: [SPARK.ruby, SPARK.ruby, SPARK.orange, SPARK.ruby, SPARK.white],
  green: [SPARK.green, SPARK.green, SPARK.white],
  rose: [SPARK.pink, SPARK.white, SPARK.pink, SPARK.violet],
  gold: [SPARK.gold, SPARK.warm, SPARK.white],
} as const;
export type LightMix = readonly string[];
export type BulbColor = keyof typeof BULB | keyof typeof FESTIVE;
/** The small light that matches a glass bulb. */
export const sparkOf = (color: BulbColor): string => (color === 'amber' ? SPARK.warm : color === 'gold' ? SPARK.white : color === 'ice' ? SPARK.cool : SPARK[color]);

const PARTY = ['ruby', 'green', 'blue', 'pink'] as const;
/** Every other bulb is festive, in turn; the others keep the warm colour. `start` shifts the order. */
export const festive = (warm: BulbColor, i: number, start = 0): BulbColor => (i % 2 ? PARTY[((i >> 1) + start) % 4] : warm);
/** Christmas trees: mostly colours, with gold between them that holds the tree together. */
export const PARTY_MIX: readonly BulbColor[] = ['ruby', 'gold', 'green', 'blue', 'gold', 'pink', 'orange'];
/** Colours that belong together on one house or one market stall. */
export const MOODS: readonly (readonly BulbColor[])[] = [
  ['ruby', 'gold', 'green', 'blue', 'gold', 'pink', 'orange'],
  ['ice', 'blue', 'ice', 'gold'],
  ['ruby', 'gold', 'gold'],
  ['pink', 'gold', 'violet', 'gold'],
  ['green', 'gold', 'ruby', 'gold'],
  ['orange', 'ruby', 'amber', 'pink'],
  ['blue', 'green', 'ice', 'violet'],
];
