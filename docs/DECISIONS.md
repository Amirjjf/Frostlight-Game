# Decisions

| Date | Decision | Reason |
|---|---|---|
| 2026-12-24 | Plain three.js for the world, React only for UI | Full control of frame cost, instancing and post-processing; clean split between agents |
| 2026-12-24 | WebGL 2 renderer, not WebGPU | `postprocessing` and `n8ao` target it, and it runs in every modern desktop browser |
| 2026-12-24 | `three` pinned to 0.187.x | `postprocessing` 6.39 requires a version below 0.188 |
| 2026-12-24 | Custom modelling kit in code; CC0 textures only where they beat generated ones | One coherent original style; Blender is not installed |
| 2026-12-24 | Workers never commit | Codex's sandbox cannot write the shared git directory, and the lead must review first |
| 2026-12-24 | One worker per VS Code terminal, fed from a shared queue in `.team/` | The user watches the workers and talks only to the lead |
