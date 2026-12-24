# Story ids

What the world, activities and dialogue tasks must provide for the five quests. The quest data is `src/quests/data.ts`;
a test fails if it names an id that is missing here.

## How it connects
- **World spots** (`WorldBuild.spots`). `createQuests` registers an E prompt (1.8 m reach, height difference under 2 m) for every
  interact spot it finds, and shows it only while the story waits for it. A missing spot is skipped without a warning, so nothing
  breaks before the world has it, but the story cannot pass that step.
- **People.** Whoever runs dialogue (task N1) calls `conversation(readStory(save), npcId)`, shows the lines for the returned `key`,
  and emits `dialogue:close { npc }` once they have been read to the end. Do not emit it for an abandoned conversation.
- **Activities** emit `activity:complete { activity, score }`, and may emit `activity:progress`, which the HUD line counts.
  A completion only counts while the quest waits for it, so every activity must stay playable again.
- **Light.** The quest system calls `lights.setRestoration` itself and emits `district:restored` when the wave has arrived.
- **Finale.** The quest system emits `finale:start` when the star is set on the tree. Whoever stages it emits `finale:end`.

## People (claude2 places them; npc ids are used in dialogue events)
| npc id | Name | Spot id | Where | Gives |
|---|---|---|---|---|
| `mayor` | Mayor Marzipan | `npc.mayor` | Star Square, facing the tree's south side | opens quests 1 to 4, gives `star` |
| `clove` | Postmistress Clove | `npc.clove` | Lantern Lane, by a small post office near the square end | `parcels` |
| `bram` | Tinker Bram | `npc.bram` | Merry Market, by the generator | `market` |
| `juniper` | Juniper | `npc.juniper` | Merry Market, at the snowball range | `snowballs` |
| `nettle` | Nettle the boatkeeper | `npc.nettle` | Mirror Lake, by the boathouse | `ice` |

## Interact spots (required; the story stops without them)
| Spot id | Quest | What is there |
|---|---|---|
| `parcel.sled` | parcels | parcel at the end of a trail of sled tracks |
| `parcel.musicbox` | parcels | parcel hidden beside a humming music box |
| `parcel.cat` | parcels | cat sitting on a parcel, on a roof reached by climbing terraces |
| `door.holly` | parcels | door with a holly wreath (the sled parcel) |
| `door.bell` | parcels | door with a brass bell (the humming parcel) |
| `door.candle` | parcels | door with a candle in the window (the roof parcel) |
| `ice.fragment` | ice | where the fragment rises, reachable on the ice |
| `flame.lantern` | star | lantern or brazier at the foot of the Observatory Hill stairs |
| `fragment.hill` | star | where the beacons point, on the hill top |
| `tree.star` | star | foot of the Great Tree |

A spot's `position` is where Pip stands or reaches, at ground (or roof) level.

To hide a parcel once it is picked up, read `save.quests.parcels.flags['deliver.<sled|musicbox|cat>.0']`; `.1` means delivered.
When `parcels` is `done`, all are delivered. `quest:changed` fires on every change, including a single parcel.

## Clue dressing (required for the clues to make sense; not spots the story reads)
| Id | What |
|---|---|
| `clue.sledTracks` | sled tracks in the snow from near Clove to `parcel.sled` |
| `clue.musicbox` | the music box; its humming leads to `parcel.musicbox` (no music: a short mechanical hum) |
| `clue.cat` | the cat, and the terraces up to it |

## Activities (codex2 builds them, claude2 dresses their places)
| Activity id | Quest | Suggested place spot | What it is |
|---|---|---|---|
| `lightPuzzle` | market | `activity.lightPuzzle` | generator, junction lanterns, stalls |
| `snowballRange` | snowballs | `activity.snowballRange` | three rounds; any finish counts |
| `iceTrail` | ice | `activity.iceTrail` | the light under the ice and its pattern |
| `beacons` | star | `activity.beacons` | four beacons on the hill, carried flame |

## Wave origins (optional)
Where each district's light starts. Without the spot, a fixed point from the city map is used.
| Spot id | District | Restored by | Fallback (x, y, z) |
|---|---|---|---|
| `wave.lane` | lane | parcels done | -50, 0, 0 |
| `wave.market` | market | market done | 70, 0, -2 |
| `wave.row` | row | snowballs done | 0, 0, 30 |
| `wave.lake` | lake | ice done | 10, 0, -95 |
| `wave.hill` | hill | four beacons lit | -70, 14, -95 |
| `wave.square` | square | star placed | 0, 0, 0 |

## Dialogue keys (task N1 writes the lines)
- Meeting: `mayor.welcome`.
- Steps that move the story: `parcels.ask`, `parcels.thanks`, `market.ask`, `market.thanks`, `snowballs.ask`, `snowballs.prize`,
  `ice.ask`, `star.ask`.
- For each quest id also `<quest>.locked` (before it opens), `<quest>.remind` (under way) and `<quest>.after` (finished).
  In practice `parcels.locked` and friends are heard before meeting the mayor, and `star.locked` is the mayor while fragments are missing.
  `ice` has no `thanks`: lifting the fragment ends it.

## Collectibles
Presents `present.01` to `present.12`, candy canes `candy.01` to `candy.30`. Whoever picks them up emits
`item:collected { kind, id }`; the save and the journal already count them.
