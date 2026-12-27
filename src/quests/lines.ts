/**
 * Everything the snowfolk say. A key is a dialogue key of the story (see docs/STORY_IDS.md) or the id of a
 * townsperson. Each key has variations: the first is heard first, the others take turns after that.
 * Pip never speaks, and answers with a gesture: a line may name the one Pip gives on moving past it.
 */
import type { Gesture } from '../contracts';

export type Line = string | readonly [text: string, reply: Gesture];
export type Speech = readonly Line[];

export const LINES: Readonly<Record<string, readonly Speech[]>> = {
  // ------------------------------------------------------------ Gingerbread Row and Star Square
  baker: [
    [
      ['Oh! A customer. Or a very round one of my own loaves.', 'wave'],
      ['No? Good. Loaves do not wear hats.', 'nod'],
      'I am Crumble. I sweep the snow so the gingerbread can see out.',
    ],
    [
      'Look at that window. Forty-two biscuits, not one of them crooked.',
      ['Well. One. His name is Gerald and we do not mention it.', 'nod'],
    ],
    [
      'Every time I sweep the step, the snow comes back.',
      ['I admire that kind of persistence. I also resent it.', 'think'],
    ],
    [
      'If you smell cinnamon, that is the shop.',
      ['If you smell burnt cinnamon, run and tell me.', 'nod'],
    ],
  ],
  // Crumble at home, and as Pip softens by the fire.
  'baker.indoors': [
    [
      ['In you come! Wipe your… well. You are all snow. Just come in.', 'wave'],
      ['This is the warmest room on the Row. I am very proud, and a little worried for you.', 'nod'],
    ],
    [
      'Loaf, loaf, loaf, bun. The bun knows what it did.',
      ['It rose without being asked.', 'think'],
    ],
    [
      'The oven has a name. It is Maud.',
      ['Say something nice to Maud. She can hear you, and she burns things.', 'wave'],
    ],
    [
      ['I would offer you a warm roll, but that is how we lost the last snowman’s hat.', 'think'],
      ['He is fine. He is shorter.', 'nod'],
    ],
  ],
  'baker.melt1': [
    [
      ['Pip, dear, you are dripping on my clean floor.', 'think'],
      ['No, no, stay. It was due a mop. It was due one in spring.', 'nod'],
    ],
    [['You have gone all shiny. Like a glazed bun. Do not let anyone butter you.', 'nod']],
  ],
  'baker.melt2': [
    [
      ['Oh my. You are more puddle than customer.', 'think'],
      ['Still a very handsome puddle. Pop outside and you will crisp right up.', 'nod'],
    ],
    [['Your carrot is pointing at the floor. Out you pop, love, before it gets ideas.', 'wave']],
  ],
  // The hosts met only at home, in the Christmas shop and the cocoa house.
  'noelle.indoors': [
    [
      ['Come in, come in! Careful with your elbows. Everything here is round and hopeful.', 'wave'],
      ['I am Noelle. I sell Christmas, by the piece.', 'nod'],
    ],
    [
      'The little train has gone round since breakfast. It has not arrived anywhere.',
      ['It seems perfectly happy. I have stopped asking.', 'think'],
    ],
    [
      ['That globe is Star Square. There is a very small tree and a very small fuss.', 'nod'],
      'Shake it gently. Somebody in there has just swept.',
    ],
    [
      'The music box knows one tune. It is very sure about it.',
      ['By New Year so am I.', 'think'],
    ],
    [
      ['The rocking horse is not for snowmen. He knows what happened last time.', 'nod'],
      'Damp saddle. We do not speak of it.',
    ],
  ],
  'noelle.melt1': [
    [['Pip, darling, you are dripping on the tinsel. It has never looked so shiny, but still.', 'think']],
    [['You are going soft round the middle. So does everybody in December.', 'nod']],
  ],
  'noelle.melt2': [
    [['Oh, you dear puddle! Out into the frost, quickly, before I have to gift-wrap you in a bucket.', 'wave']],
  ],
  'maple.indoors': [
    [
      ['A snowman! In a cocoa house! You brave, brave thing.', 'wave'],
      ['I am Maple. I will pour you a cup, and you may hold it at a distance.', 'nod'],
    ],
    [
      'My secret is a pinch of salt and far too much cream.',
      ['It is not a very good secret. I tell everyone.', 'think'],
    ],
    [
      'The marshmallows float round and round. I named them.',
      ['I try not to get attached. It never works.', 'nod'],
    ],
    [
      ['Cold day? Sit. Warm day? Sit. Snowman? Sit over there, by the door.', 'nod'],
      'It is for your own good. Mostly for my floor.',
    ],
    [['Nobody leaves here unhappy. Some of them leave a bit sticky.', 'wave']],
  ],
  'maple.melt1': [
    [['You are steaming, love. That is my job. Hop outside before you catch it from me.', 'think']],
    [['Your buttons are sliding south. The marshmallows are very interested.', 'nod']],
  ],
  'maple.melt2': [
    [['Right, out you go! Come back crisp. I will keep your cup warm, and you well away from it.', 'wave']],
  ],
  lamplighter: [
    [
      ['Evening. I am Wick. I look after the lamps.', 'wave'],
      'Since the star went, half of them only pretend to be lit.',
      ['I can tell. They will not look me in the eye.', 'think'],
    ],
    [
      'This one is fine. That one is fine. That one is sulking.',
      ['A quick polish usually cheers it up.', 'nod'],
      'Past the west arch they hang paper lanterns. Lovely. Not one of them is mine.',
    ],
    ['I have walked this street nine thousand times.', ['Still no idea where the left mittens go.', 'think']],
    ['Mind your head under the bulbs.', ['Or don’t. You are not very tall.', 'nod']],
  ],
  pim: [
    [['We are building a snowman! He is a bit short.', 'nod'], ['Not as short as me. Don’t say it.', 'nod']],
    ['Dot says he needs a nose. I say he needs a sword.', ['We are voting. You don’t get a vote. Sorry.', 'think']],
    [['If he wakes up, he can be your cousin.', 'cheer'], ['Up the lane there is a cat on a porch. I waved. It did not.', 'think']],
    [['Through the arch there is a horse that goes round! I asked to keep it.', 'think'], ['They said no.', 'nod']],
  ],
  dot: [
    [['Shh. He is still sleeping.', 'nod'], 'Well, his eyes are in. But they are resting.'],
    ['I am in charge of patting.', ['It is very serious work. Watch. Pat. Pat.', 'cheer']],
    [['Is your scarf warm? Mine is mostly soup.', 'think']],
    [['The market sells gingerbread people. I bought one.', 'nod'], ['We are friends until supper.', 'think']],
  ],
  cocoa: [
    [
      ['Cocoa, love? Oh, but you would melt. Silly me.', 'nod'],
      'I am Mrs. Nutmeg. I warm my mittens on the mug. Best of both.',
    ],
    ['Two marshmallows for the brave. Three for the Mayor.', ['He is having a week.', 'think']],
    ['When the street is bright again, free cocoa for everyone.', ['Stone cold for snowfolk. I am not a monster.', 'cheer']],
    [
      ['Careful on the step. I have tripped on it twice today.', 'nod'],
      ['Postmistress Clove, up Lantern Lane, never stops for cocoa. I do worry.', 'think'],
    ],
  ],
  stroller: [
    [
      ['Just looking. I am always just looking.', 'wave'],
      'Thimble is the name. Windows are my hobby.',
    ],
    ['The toyshop has a wooden horse I have visited for eleven Christmases.', ['We are very close. Neither of us has said so.', 'think']],
    [
      'Lovely night for a stroll. So was yesterday.',
      ['I am hoping to make a habit of it.', 'nod'],
      'Lantern Lane goes uphill. I strolled up it. I rolled a little on the way down.',
    ],
    [['Have you seen the bakery window? Gerald is leaning again.', 'think']],
  ],

  // ------------------------------------------------------------ Mayor Marzipan
  'mayor.welcome': [
    [
      ['Oh, Pip! You are awake. Good. Well. Not good.', 'wave'],
      'The star on the Great Tree burst into five pieces, and the city’s lights went dim with it.',
      'I would fetch them myself, but I am a mayor. I am mostly ribbon-cutting.',
      ['Lantern Lane, the market and the lake all need help. Will you go?', 'nod'],
      ['Splendid. I shall stay here and worry at a professional level.', 'cheer'],
    ],
  ],
  'star.locked': [
    ['Pieces of the star are still out there.', ['I can tell, because I am still like this.', 'nod']],
    ['I tried counting the lit windows to calm down.', ['There were not enough to count to ten.', 'think']],
    [['The tree looks so bare on top. Like me without my hat.', 'nod']],
  ],
  'star.ask': [
    [
      ['Four pieces! Oh, Pip, I could hug you. We might stick.', 'cheer'],
      'The old beacons on Observatory Hill can show us the last one.',
      ['Take a flame from the foot of the hill. Carry it carefully. You are, after all, snow.', 'nod'],
    ],
  ],
  'star.remind': [
    [['The beacons on the hill, Pip. A flame first, then up you go.', 'nod']],
    [['I am not pacing. This is a very small parade.', 'think']],
  ],
  'star.after': [
    ['Look at it. Just look.', ['I have run out of worries. What do people do all day?', 'think']],
    [['The city is bright, and I have a ribbon to cut. Best night of my term.', 'cheer']],
    [['If anyone asks, we planned it together. Mostly you.', 'wave']],
  ],

  // ------------------------------------------------------------ Postmistress Clove
  'parcels.locked': [
    [['Three parcels short. Have you seen the Mayor? He ought to hear of it.', 'think']],
    [['I cannot leave my post. It is a post office. That is the joke.', 'nod']],
  ],
  'parcels.ask': [
    [
      'Three parcels, gone. I counted twice, then counted my mittens, which were also wrong.',
      'There are sled tracks, a humming box, and a very smug cat. Try the crates beside its porch.',
      ['Would you? Each one has a door waiting for it.', 'nod'],
    ],
  ],
  'parcels.remind': [
    [['Sled tracks, something humming, something furry. Follow your carrot.', 'nod']],
    [['No sign of them? The cat knows. The cat always knows.', 'think']],
  ],
  'parcels.thanks': [
    [['All three home! I shall stamp your mitten.', 'cheer'], ['First class, naturally.', 'wave']],
  ],
  'parcels.after': [
    [['Every parcel where it belongs. I hardly know myself.', 'nod']],
    [['A letter came for you. No, wait. It is a snowflake.', 'think']],
  ],

  // ------------------------------------------------------------ Tinker Bram
  'market.locked': [
    [['Dark as a boot in here. The Mayor will want to know.', 'think']],
    [['I am fixing things. Mostly making them into other broken things.', 'nod']],
  ],
  'market.ask': [
    [
      'My light line is broken, and my mittens are too thick to mend it.',
      ['Turn the junction lanterns until the glow finds every stall, would you?', 'nod'],
    ],
  ],
  'market.remind': [
    [['Turn a lantern, watch where the glow goes. Turn it back. Very scientific.', 'nod']],
    [['Start at the generator. It is the thing going putt.', 'think']],
  ],
  'market.thanks': [
    [['Every stall glowing! You have a tinker’s eye.', 'cheer'], ['It is coal, but still.', 'nod']],
  ],
  'market.after': [
    [['Look at that. Not a single thing on fire.', 'cheer']],
    [['I could make it brighter. Everyone has asked me not to.', 'think']],
  ],

  // ------------------------------------------------------------ Juniper
  'snowballs.locked': [
    [['The range is shut until there is something to win. Ask the Mayor.', 'think']],
    [['Practise your throwing. You will need it.', 'throw']],
  ],
  'snowballs.ask': [
    [
      'Three rounds. Standing, moving and surprise. Any finish wins the prize.',
      ['No crying if you miss. It only makes you smaller.', 'nod'],
    ],
  ],
  'snowballs.remind': [
    [['The targets are waiting. They look smug.', 'throw']],
    [['Three rounds, champion. I have faith. Some faith.', 'nod']],
  ],
  'snowballs.prize': [
    [['Finished! Here: a piece of the star. I kept it under my hat.', 'cheer'], 'It is a little warm. Don’t ask.'],
  ],
  'snowballs.after': [
    [['Rematch any time. I have been practising in secret.', 'wave']],
    [['My record stands. So do most of my targets.', 'think']],
  ],

  // ------------------------------------------------------------ Nettle the boatkeeper
  'ice.locked': [
    [['Something glimmers under there. Tell the Mayor before I fall in looking.', 'think']],
    [['No boats tonight. The lake has gone hard.', 'nod']],
  ],
  'ice.ask': [
    [
      'There is a light swimming under the ice. Round and round, like it lost something.',
      ['Skate after it and trace its path. My knees are not what they were.', 'nod'],
    ],
  ],
  'ice.remind': [
    [['Follow the glow, and lean into the turns.', 'nod']],
    [['It waited this long. It can wait while you get up again.', 'think']],
  ],
  'ice.after': [
    [['Quiet water, bright shore. Just how I like it.', 'nod']],
    [['I miss it swimming about. Don’t tell anyone.', 'wave']],
  ],
};

/** What to say this time, after `heard` earlier tellings of the same key. */
export function speech(key: string, heard: number): Speech {
  const variations = LINES[key];
  if (!variations) return [];
  if (heard === 0 || variations.length === 1) return variations[0]!;
  return variations[1 + ((heard - 1) % (variations.length - 1))]!;
}
