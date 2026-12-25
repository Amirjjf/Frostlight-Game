# Known bugs

| Id | Severity | Where | What | Owner | Status |
|---|---|---|---|---|---|
| B1 | Planned | story | After the mayor, quests 1 to 4 cannot be played: their people, places and activities come with later districts | lead | Phase 3 |
| B2 | Low | debug | Loading a save through `__frost.load` during a conversation can skip a briefing | lead | open |
| B3 | Medium | world | Title screen after about 8 to 9 s, target 5 s. Shaders now compile while the city is built (R4); building the city itself takes 4.7 s and has to be split, the Row first | claude2 | open, after the rooms |
| B4 | High | activities | Snowballs look fake (user, 25 Dec): impact splats are flat, unlit and tilted off walls, and the ball leaves before Pip's arm moves | claude2 | fixed in P3, waits for the user's opinion |
| B5 | Low | activities | Snowball targets of the two snowfolk on the bench are probably about 0.5 m too low, because the seat height is ignored | claude2 | fixed in P3 |
| B6 | Medium | render | Close up, snow under a street lamp looks tan like sand. It should stay cream white with a golden tint | codex1 | with H3 |
