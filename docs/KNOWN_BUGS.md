# Known bugs

| Id | Severity | Where | What | Owner | Status |
|---|---|---|---|---|---|
| B1 | Planned | story | After the mayor, quests 1 to 4 cannot be played: their people, places and activities come with later districts | lead | fixed: the whole story can be played |
| B2 | Low | debug | Loading a save through `__frost.load` during a conversation can skip a briefing | lead | open |
| B3 | Medium | world, core | Title screen after about 7.6 s in a cold production start, target 5 s (was 14 s). Building the city takes 3.7 s of it, the last shaders 1.2 s, the first picture 0.6 s | codex2 | open, improved in L1 |
| B4 | High | activities | Snowballs look fake (25 Dec): impact splats are flat, unlit and tilted off walls, and the ball leaves before Pip's arm moves | claude2 | fixed in P3, waits for the author's opinion |
| B5 | Low | activities | Snowball targets of the two snowfolk on the bench are probably about 0.5 m too low, because the seat height is ignored | claude2 | fixed in P3 |
| B6 | Medium | render | Close up, snow under a street lamp looked tan like sand | codex1 | fixed in M1 |
| B7 | Low | world | Bakery room: the view through the windows is crude, the door side is dark and a little empty | codex1 | with H3b |
| B8 | Low | ui | Closing screen in a very small window (800 x 450): the button "Title screen" lies under the key hints | claude3 | open |
