# Art bible

**One line:** a handmade miniature Christmas city, lit from inside, seen through soft falling snow.
Stylized animated-film look: exaggerated friendly shapes with believable materials. Never flat low-poly.

## Light
- The night is blue-violet, the people are gold. Cool ambient fills; every warm pool of light means life.
- One shadow-casting moon, high from the north-west, pale blue. Hemisphere fill: violet sky, blue-grey ground.
- Northern lights hang over the northern sky: green hem, teal, violet, rose top. Softer while the city is dim, full once it is restored. They drift slowly and never outshine the lamps and the tree.
- Warm lamps are the main storytelling light. A dormant district keeps about 35% of its lamps and few windows; a restored one glows fully.
- No pure black: the darkest shadow is a deep blue. No pure white except small sparkles and bulb cores.
- Bloom affects light sources only. Lit snow must never bloom.
- Fog is layered: thin near the player, denser and bluer with distance and near the lake.

## Palette (sRGB, before lighting)
| Use | Colours |
|---|---|
| Sky top / horizon | `#0B1030` / `#3A3566` |
| Snow lit / shaded | `#E9F0FA` / `#8FA3CF` |
| Window and lamp glow | `#FFB65C`, deep `#FF8A3C` |
| Festive bulbs | ruby `#FF3B4E`, green `#35C46A`, blue `#3F8CFF`, pink `#FF7FB0`, plus orange, violet and ice (`FESTIVE` in `palette.ts`) |
| Christmas red / green / gold | `#B3262E` / `#1F5B43` / `#E2B04A` |
| Plaster | ochre `#C98F4E`, rose `#B9695E`, sage `#7F9278`, cream `#D9C7A3`, slate blue `#5E7391` |
| Timber / stone | `#4A2F22` / `#6F6A72` |
| Ice | `#7FB7CF` with violet depths |

Coloured bulbs are used freely: every fir wears them, and each house has its own colour mood (`MOODS` in `palette.ts`), always with some gold in reach. Lamps and windows stay warm, so the gold and blue mood holds.
**Full of light** (user, 26 December; models: the New York Stock Exchange tree, the Lotte New York Palace tree, the Holiday House in Bay Ridge, Dyker Heights): trees carry thousands of small lights from the heart to the tips, not a few coloured bulbs. Figures such as reindeer, sleigh, snowman and candy cane are made of light. Some houses overflow with light, their neighbours stay calmer so that they shine. All of it is drawn as `sparks`, which cost one draw call per set and no triangles.
Red and green are accents. In any view, at least 70% of the frame stays in the cool night or plaster range.

## Shape rules
- No untouched primitives. Every visible hard edge has a bevel that catches light.
- Nothing perfectly straight or identical: ridges sag, chimneys lean, stones and planks vary. Keep it subtle (1 to 3 degrees).
- Buildings read in three layers: silhouette (roof, gable, dormer, chimney), structure (timber, sills, doors, bays), dressing (wreath, garland, snow, sign, bulbs).
- Neighbouring houses differ in at least three of: height, roof type, width, plaster colour, facade pattern, ground floor.
- Roof types: steep gable, stepped gable, half-hip, mansard, turret cone.
- Snow is a modelled layer with thickness, rounded lips and slight overhang on roofs, sills, lamps, benches and branches. It is never just a white top colour.

## Materials
Physically based. Detail must hold at 2 m from the camera.
- **Snow:** soft fine normal detail, blue-tinted shade, tiny view-dependent sparkle, faint light scatter at edges.
- **Plaster:** uneven tone, slight stains under sills. **Timber:** grain along the beam, worn edges.
- **Cobbles:** packed snow between stones, wet gloss near warm light.
- **Glass:** warm interior with depth hints (curtains, sill objects, varied brightness), frost toward the edges.
- **Ice:** cracks at two depths, clear swept areas and snowy edges, reflections of the lights around it.
- **Knit:** visible stitch pattern in normals, soft fuzzy edge light.

## The hero: Pip
- About 1.35 m tall with the hat. Three soft, slightly squashed snow volumes that blend together, not stacked balls.
- Head is large (about 40% of height). Big glossy dark eyes with highlights, small brows, cheeks with a faint warm blush, short upturned carrot nose, coal smile.
- Moss-green knitted hat with a folded brim and a gold pompom, long red scarf with cream stripes and a loose moving tail, three coal buttons, twig arms with small knitted mittens.
- Silhouette test: recognizable from 40 m by pompom, nose and scarf tail.
- Movement is a springy waddle: squash on landing, lean into turns, scarf and pompom follow late. Idle: looks around, adjusts scarf, watches snowflakes, warms mittens.

Other snowfolk use the same construction with different proportions, headwear, wraps, props and gait.

## Composition
- Every street ends in something worth looking at. The Great Tree is visible from every district entrance.
- Frame views with foreground (branch, sign, lamp), middle ground (life) and background (roofs, tree, sky).
- Leave quiet snow areas. Detail clusters at doors, stalls and corners.

## District identities
| District | Character | Accent light |
|---|---|---|
| Star Square | grand facades, wide plaza, Great Tree | gold |
| Gingerbread Row | crooked bakeries and shops, bulbs strung across the street | amber and red |
| Lantern Lane | quiet terraced homes on a slope, paper lanterns, gardens | soft orange |
| Merry Market | striped stalls, steam, crates, carousel | mixed warm colours |
| Mirror Lake | open ice, pines, boathouse, low mist | teal and gold |
| Observatory Hill | old stone, dark pines, stairs, wide view | cold blue, then gold |

## Interface
Feels like a hand-printed Christmas card: warm cream, deep night blue, gold foil lines, small snow or star ornaments.
Display type with storybook character, readable humanist text type, both bundled locally. No dashboard cards or glass panels.

## Review questions for every screenshot
1. Would this frame work as a still from an animated film?
2. What is the first thing that looks like a primitive, a repeat or a floating object?
3. Is the snow layered and shaded, or only white?
4. Are warm and cool balanced, with no blown highlights?
5. Is there life in the frame?
