# Architecture

## Stack
Vite, strict TypeScript, three.js, `postprocessing` with `n8ao`, Rapier, React and zustand for UI, Vitest, Playwright.
Versions are pinned by the lead. `three` stays on 0.187.x: `postprocessing` 6.39 does not support 0.188.

## Shape
```
index.html            canvas plus #ui root
src/contracts.ts      interfaces between modules (lead)
src/core/             game loop, event bus, seeded random, bootstrap, debug hook (lead)
src/render/           renderer, quality presets, post chain, sky, fog, lights, materials, snowfall, footprints (codex1)
src/character/        snowfolk construction, animation, cloth motion (codex1)
src/world/            layout data, building kit, props, vegetation, districts (claude2)
src/physics/          Rapier world, colliders from world data, triggers (codex2)
src/player/           input, controller, third-person camera (codex2)
src/activities/       snowballs, targets, skating, light puzzle, beacons (codex2)
src/npc/              schedules, greeting, dialogue triggers (claude3)
src/quests/           quest data and state machine (claude3)
src/state/            zustand store and local save (claude3)
src/ui/               menus, HUD, dialogue, journal, settings, ending (claude3)
tests/                unit, browser, screenshots, performance (codex2)
```

## Flow
- `core` builds a `GameContext`, creates each `System`, and calls `update(dt, time)` in a fixed order: input, player, physics, NPCs, activities, world, camera, render.
- Physics steps at a fixed 60 Hz and interpolates. Rendering runs at display rate.
- Modules communicate through the typed event bus and the store, not by importing each other's internals.
- World code describes collisions as plain `ColliderDesc` data. Physics builds them, so the world needs no Rapier.
- World code registers lamps with `LightDirector`. The director owns the few real lights and gives them to the most important lamps near the camera; the rest glow through emissive materials and light sprites.
- Every glowing material belongs to a district. One uniform per district drives its restoration from 0 to 1.

## Outer districts
The title never waits for a district outside the city. `OUTER` in `src/world/outer.ts` lists them, and one entry adds one:
```ts
{ id: 'lake', facts: lakeFacts, entrance: [70, -55], request: requestLake, raise: raiseLake },
```
- **Facts** (`src/world/facts/ID.json`): spots, paths, solid things, lamps and bulb places, known from the first moment. People, quests, physics and activities may read them at the start. After every change to a district: `npx vitest run src/world/outer.test.ts -u`, and check the difference. For a new district write `{}` into the file first; the same command fills it. Colliders of shape `mesh`, such as a hill, are left out and join with the houses.
- **request**: `workshop(...)` with the district's worker, as in `lane.ts`. The bake holds at least `town`, `colliders`, `spots`, `paths` and `lamps` (`DistrictBake`).
- **raise**: a generator that makes the scene from the bake. Use `yield* raising(...)` and `yield` between other long steps, so that no step takes more than a few milliseconds.
- **entrance**: a game that starts within 60 m of it, or inside the district, waits behind the loading screen. **passage**, optional: the arch through which the district and the square see each other. It is shut until the district stands. Without one the district is always drawn. **rides**, optional: known from the start, so a seat may only depend on the clock.
- **Observatory Hill** sees everything at once. From up there `HillWing` in `sight.ts` replaces the houses of the city by light copies (`farTown` in `districts/hill.ts`); the Great Tree, the strings of light and the figures stay real. Change a house of the square, and its copy changes with the bake.

After the title at most two workers build at a time. Once the detail of the city is done, each district is raised, compiled (`prepareDistrict` in `src/core/game.ts`) and sent to the graphics card between the frames, and appears in one go. Everybody who loads in the background takes turns through `betweenFrames` in `src/interiors/loading.ts`. With `?view=` everything is built before the first picture.

## Geometry quality without external models
A shared modelling kit (rounded boxes, bevelled extrusions, lathes, swept tubes, displaced snow caps) builds merged meshes.
Repeated parts are instanced with per-instance variation. Ambient occlusion for static geometry is baked into vertex colours at load or build time.

## Budgets at 1080p, "high", GTX 1660 Ti
| | Limit |
|---|---|
| Frame time | 16.6 ms |
| Draw calls | 350 |
| Triangles in view | 1.5 million |
| Real point or spot lights | 8, without shadows |
| Shadow map | one, 2048, static casters cached |
| Load to menu | 5 s from a local build |

Presets: low, medium, high, ultra. This machine also has Intel UHD graphics, so every measurement records the GPU name from
`WEBGL_debug_renderer_info`. A result without it does not count.

## Testing
- `window.__frost` (see `DebugApi`) exposes teleport, named views, frozen time, stats and state. URL: `?view=square-south&quality=high&seed=1&freeze=1`.
- Browser tests use that hook and also drive real keyboard and mouse input.
- The screenshot set covers every named view. The lead passes images to both visual reviewers.
- Worktrees share the main directory's `node_modules` through normal parent lookup. Do not install in a worktree.

## Code map
Git hooks (`post-commit`, `post-merge` in `.git/hooks`, local to this computer) refresh the Graphify map in `graphify-out` after every commit or merge on `main`. The result is in `graphify-out/hook.log`.
