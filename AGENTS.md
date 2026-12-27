# Frostlight: The Lost Christmas Star

A cozy 3D browser game: a small snowman restores the Christmas magic of a snowy European city at night.
**Graphics are the highest priority.** A smaller beautiful game beats a larger plain one.

## Read what your task needs
- `docs/ART_BIBLE.md`: look, palette, materials, modelling rules. Required for anything visible.
- `docs/GAME_DESIGN.md`: city map with coordinates, quests, controls, tone.
- `docs/ARCHITECTURE.md`: modules, ownership, budgets, how to test.
- `src/contracts.ts`: the interfaces between modules.
- `docs/VISUAL_REVIEW.md`: how screenshots are judged. Build visible work to pass it.
- `docs/PLAN.md`, `docs/DECISIONS.md`, `docs/KNOWN_BUGS.md`: phases, settled choices, open bugs.

## Find code cheaply
A local code map of `main` (Graphify) saves reading whole files. Look up the place, then read only those lines.
```
graphify def NAME --graph "F:/Aalto/Snowman Game/graphify-out/graph.json"
```
Also: `callers NAME`, `callees NAME`, `importers FILE`, `outline FILE`. Skip the broad `query`: its answers are long.
The map does not know changes in your worktree, so check line numbers there. If the command is missing or refused, use search as usual.

## Team
| Name | Model | Worktree (names differ on purpose) | Owns |
|---|---|---|---|
| lead | Claude Opus 5.6 | main directory | contracts, `src/core`, `src/main.ts`, `tools`, dependencies, `docs` |
| claude2 | Claude Opus 5.6 | `.worktrees/claude-1` | `src/world` |
| claude3 | Claude Sonnet 5.6 | `.worktrees/claude-2` | `src/npc`, `src/quests`, `src/ui`, `src/state` |
| codex1 | GPT-6.3 Astra | `.worktrees/codex-2` | `src/render`, `src/character` |
| codex2 | GPT-6.2 Sol | `.worktrees/codex-3` | `src/player`, `src/physics`, `src/activities`, `tests` |

A task may assign other files. The task wins.

## Rules for workers
- Work only in your own worktree. Never touch another agent's.
- Do not commit, merge, push, switch branches or install packages. The lead integrates.
- Change `src/contracts.ts` only when the task says so. Otherwise request the change in your report.
- If a permission is denied, report it. Do not work around it.
- Finish with the TEAM-REPORT block from your prompt. List only checks you ran, with their real results.
- PowerShell expressions in parentheses are refused for Claude workers. Use plain commands.
- You run unattended. Decide, record the decision, and deliver working code, not proposals.

## Code
- TypeScript strict. No `any` across module boundaries. Small modules with one clear purpose.
- three.js runs the world, React renders UI only. React never touches the scene and world code never imports React.
- No allocation inside per-frame `update`. Dispose what you create.
- Randomness in world building uses the seeded generator, so screenshots are repeatable.
- The only music is the quiet music box in `src/audio/music.ts`. No network requests at runtime. Assets are original or CC0 and listed in `docs/ASSETS.md`.
- Before reporting: `npm run typecheck` and `npm test`. Full suites only through `npm test` and `npm run test:browser`: they wait for the tests of other worktrees, because two at once fill the memory. If one says that nothing was tested, run it again.
