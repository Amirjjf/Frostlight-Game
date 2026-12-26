# Plan

Each phase ends with the lead merging, running all checks, playing in a real browser and reviewing screenshots.
A phase that fails its gate gets another round before the next one starts.

## Phase 1: foundation (lead)
Scaffold, pinned dependencies, core loop, debug hook, empty modules that satisfy the contracts, test commands.
**Gate:** build, typecheck and tests pass in the main directory and in every worktree.

## Phase 2: vertical slice
| Task | Agent | Needs |
|---|---|---|
| R1 renderer, quality presets, post chain, sky, fog, moon, material library | codex1 | phase 1 |
| W1 modelling kit, first three houses, lamp, street test scene | claude2 | phase 1 |
| P1 physics, controller, camera, on a grey test course | codex2 | phase 1 |
| U1 store, save, main menu, HUD, visual style of the interface | claude3 | phase 1 |
| C1 Pip: model, face, knitwear, animation set | codex1 | R1 |
| W2 Gingerbread Row and Star Square with the Great Tree | claude2 | W1, R1 |
| P2 browser test harness, screenshot views, performance capture | codex2 | P1 |
| R2 snowfall, footprints, lamp glow, snow sparkle | codex1 | C1 |
| V1, V2 independent visual reviews, see `VISUAL_REVIEW.md` | claude2, codex1 | all above |
| F1 fixes from the reviews | by owner | V1, V2 |

**Gate:** the slice passes `VISUAL_REVIEW.md`, including measured 60 FPS on the GTX 1660 Ti, and then the user approves the look.
The city does not grow before this gate.

## Phase 3: the city
Merry Market, Lantern Lane, canal and bridges, Mirror Lake with ice, Observatory Hill (claude2, codex1). NPC construction and variants (codex1), routines (claude3). Skating movement and level of detail (codex2).
**Gate:** the whole loop is walkable, collisions hold, budgets hold in every district.

## Phase 4: story
Quest engine, dialogue, five quests (claude3). Snowballs, targets, light puzzle, ice trail, beacons (codex2). Restoration waves (codex1). Quest set dressing and secrets (claude2).
**Gate:** an automated and a manual playthrough finish the story from a fresh save and from a mid-story save.

## Phase 5: finish
Settings, journal, cosmetics (claude3). Finale staging (claude2, codex1). Completion screen (claude3). Free play afterwards.
**Gate:** full playthrough with menus, reload and continue.

## Phase 6: quality
Cross reviews (Claude reviews Codex, Codex reviews Claude), performance pass, at least two rounds of `VISUAL_REVIEW.md` over all named views, bug fixing.
**Gate:** no known serious bugs, no console errors, measured 60 FPS target or a stated shortfall, all review questions in the art bible answered well.

## Road to the finished game (26 December)
The user: "after all of these planned things are done, let's focus on finishing the whole game and not unnecessary stuff". This list replaces the order of phases 3 to 6. Whatever is not on it waits until the game is finished: no more rooms, no extra figures, props or effects, no polishing of places that already look good.

1. Faster start (L3), smoother frames (F3): **done.**
2. **Merry Market** (MM1 to MM3) with "Light the Market" and "Snowball Champion".
3. **Mirror Lake** with skating and "Whispers Under the Ice", and the path from the market.
4. **Lantern Lane** with "The Missing Parcels", and the way from the square.
5. **Observatory Hill** with "The Last Fragment", the stairs from the lane and the path from the lake.
6. **The ending** (END1 done, the real star END2 in work): the star on the Great Tree, the celebration of the whole city, the closing screen, free play afterwards.
7. **One full check:** play the story from a new game and from a save in the middle, one visual review of all places, frame time in all places, fix what is broken. Then the game is finished.

For each district: one task for the place, then one for its people and one for its quest, at the same time. Only what the story or the approved concept picture needs.
