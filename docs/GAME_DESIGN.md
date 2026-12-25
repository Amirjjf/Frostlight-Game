# Game design

Pip, a small snowman, wakes on Gingerbread Row. The star of the Great Tree burst into five fragments and the city's lights
faded with it. Pip helps the snowfolk, and each fragment brings a district back to life. No punishing timers, no combat, no failure.

## City map
Metres. +X is east, -Z is north, Y is up. The world is about 220 x 200.

| Place | Position | Notes |
|---|---|---|
| Star Square | centre (0, 0), radius 30 | Great Tree at the centre, 26 m tall; six market stalls around it (baubles, bakery, toys, sweets, knits, candles) with spots `square-stall-N-seller`, `-buyer` and `-buyer-2` |
| Gingerbread Row | (0, 30) to (0, 95), 9 m wide, gentle S-curve | start at (0, 88) facing north to the tree. **First slice** |
| Merry Market | x 45..95, z -20..25 | stalls, carousel, snowball range |
| Lantern Lane | x -45..-105, z -30..30, climbs 4 m | curved, terraced homes and gardens |
| Canal | along z = -42, 8 m wide | frozen; arched bridges at x = -14 and x = 22 |
| Mirror Lake | centre (10, -95), radius 34 | skating, boathouse, pine shore |
| Observatory Hill | (-70, -95), 14 m high | stairs from Lantern Lane, path from the lake |

The routes form a loop: Square, Market, east path (70, -55), Lake, Hill, Lantern Lane, Square.
Soft borders: deep snow banks, walls, water and pines. No invisible walls in open space.

## Controls
WASD or arrows move, mouse turns the camera, wheel zooms, Shift runs, Space jumps, E interacts, left mouse aims and throws a snowball,
J journal, Esc pause. Walk 2.6 m/s, run 5.4 m/s, jump about 1.1 m.

## Main story
Quests 1 to 4 open after meeting Mayor Marzipan on the square and can be done in any order. Quest 5 needs the other four.

1. **The Missing Parcels** (Lantern Lane). Postmistress Clove lost three parcels. Follow different clues: sled tracks, a humming music box, a cat on a roof reached by climbing terraces. Return each to the right door.
2. **Light the Market** (Merry Market). Tinker Bram's light line is broken. Turn junction lanterns so the glow travels from the generator to all stalls. A gentle spatial puzzle with visible flow.
3. **Snowball Champion** (Merry Market). Juniper's range: standing, moving and surprise targets in three short rounds. Any finish wins the fragment; higher scores earn cosmetics.
4. **Whispers Under the Ice** (Mirror Lake). Skating with real glide. Follow a light moving below the ice, trace its pattern to wake it, and the fragment rises.
5. **The Last Fragment** (Observatory Hill). Carry a flame up the hill and light four beacons. They reveal the final fragment. Return to the square, place the star, and the city celebrates.

Each fragment visibly restores its district: lamps, windows, garlands, chimney smoke and more snowfolk appear in a wave of light.
After the finale the whole city stays open in full celebration.

## Exploration
- 12 hidden presents and 30 candy canes, placed where the view or the climb is its own reward.
- Small discoveries: ringing bells, a snow angel spot, a bench with the best view, a music box, a shy fox, a wishing well.
- Cosmetics (hats, scarves, mittens, buttons) unlock from presents, candy canes and side goals.

## Homes Pip can enter
Asked for by the user on 2026-12-25. First Crumble's bakery, then the cocoa house and one family home.
- E at the door, a short fade with the shop bell, and Pip stands inside. The host is there and greets them.
- Inside everything is golden: honey-coloured wood, candle and lamp light, bread, a big stone fireplace with a living fire, blue night in the windows.
- Pip melts a little if they stay: nothing for the first 20 seconds, then slowly over about 90 seconds, up to three times faster close to the fire.
  Pip gets lower and rounder, shines wet, drips, and stands in a small puddle; hat and carrot droop. It stops at "a little" and stays cute. It never fails, hurts or ends anything.
- The host notices and jokes about it. Outside, Pip freezes back within about 15 seconds, with a crisp little sparkle.
- No snowball throwing indoors.

## Snowfolk
At least 14, each with a place, a routine and a reason to be there: baker, postmistress, tinker, mayor, skaters, carollers (silent, gesturing),
children building a snowman, lamplighter, cocoa seller, stargazer. They look at Pip and greet when close. Dialogue is short, warm and a little funny.
