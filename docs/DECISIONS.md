# Decisions

| Date | Decision | Reason |
|---|---|---|
| 2026-12-24 | Plain three.js for the world, React only for UI | Full control of frame cost, instancing and post-processing; clean split between agents |
| 2026-12-24 | WebGL 2 renderer, not WebGPU | `postprocessing` and `n8ao` target it, and it runs in every modern desktop browser |
| 2026-12-24 | `three` pinned to 0.187.x | `postprocessing` 6.39 requires a version below 0.188 |
| 2026-12-24 | Custom modelling kit in code; CC0 textures only where they beat generated ones | One coherent original style; Blender is not installed |
| 2026-12-24 | Workers never commit | Codex's sandbox cannot write the shared git directory, and the lead must review first |
| 2026-12-24 | One worker per VS Code terminal, fed from a shared queue in `.team/` | The author watches the workers and talks only to the lead |
| 2026-12-24 | Districts start partly lit: Row 0.75, Square 0.3, others 0 to 0.1 (`STARTING_LIGHT`) | The first street must feel warm at once, while the Great Tree still visibly waits for its light |
| 2026-12-25 | Visual review round 1 failed (light, shadows, snow, architecture, density). One cached lamp shadow is allowed on high and ultra while p95 stays at or under 14 ms | Both reviewers saw missing shadows as a main fault, and the slowest view takes 12.4 ms |
| 2026-12-25 | The city gets slightly more colourful lights: about one bulb in four on strings, garlands and firs is ruby, green, blue or pink | The author wanted a bit more colour. Lamps and windows stay warm, so the gold and blue mood holds |
| 2026-12-25 | The sound set is approved as it is | The author listened to it and likes it. New sounds keep the same style |
| 2026-12-25 | Rooms are separate places east of x = 400, entered through a short fade; the city is hidden while Pip is inside | A room can be roomier than its house, the camera has space, and the frame stays cheap |
| 2026-12-25 | The bakery is built before the review of the slice, other rooms after it | The author asked for rooms; one shows the idea, and the look is judged before more are built |
| 2026-12-26 | Coloured lights everywhere, a small market on Star Square, people with errands; the triangle limit rises to 2 million | The author found the city dull, wants many coloured lights and shiny trees, and disliked houses and trees that sharpen only close up |
| 2026-12-26 | Thousands of tiny lights as points (`MaterialLibrary.sparks`, `SparkSet`). The Great Tree has more than 10,000 and keeps 70% of them before the restoration; its amber spiral is gone | The author wants trees that glow all over, like the one at the New York Stock Exchange. The frame has no room for more meshes, and the tree must impress from the first minute |
| 2026-12-26 | The other districts follow four concept pictures (`.team/concepts`, made with Higgsfield, only on this computer). Order: Merry Market, Mirror Lake, Lantern Lane, Observatory Hill | The author saw all four and approved them. The market comes first because it lies beside the square and is the liveliest; the hill comes last because the story ends there. The pictures guide the look and never go into the game |
| 2026-12-27 | A small music box plays in the background while you play. It replaces the rule "no music" | The author asked for it: Christmas-like, quiet, like a lullaby from a music box |
| 2026-12-27 | Version 1.0.0 is released before the full check of all places | The story is complete and all tests pass. The visual review, frame times and start time follow after the release |
