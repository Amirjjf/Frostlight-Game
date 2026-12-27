# Visual review procedure

Reviewers: Claude Opus 5.6 (claude2) and GPT-6.3 Astra (codex1), working independently. The lead gives both the same screenshots at
the same time, and neither sees the other's findings. Reviewers send no team messages, because those would reach the other reviewer.
Each reviews the whole picture, including their own work.

## Input
The lead captures the merged main branch in real Chrome on the GTX 1660 Ti, 1920x1080, quality "high":
- every named view, frozen at a fixed time;
- Pip close up from the front, side and back, at mid distance, and at 40 m;
- a sequence of frames from walking, running, jumping and idling, taken during real keyboard play;
- the same key views with the district dormant and restored;
- frame rate, 95th percentile frame time, draw calls and triangles for each view.

## Score each area from 1 to 5, naming the screenshot that shows it
1. Lighting: warm and cool balance, pools of light, readable depth, no blown or muddy areas
2. Shadows: soft, grounded, stable, coloured rather than black, contact under every object
3. Snow: thickness, rounded edges, blue shade, fine detail, sparkle, believable build-up
4. Architecture: silhouettes, roof variety, depth in facades, bevels, no visible repeats
5. Colour harmony: fits the palette, accents stay accents
6. Pip: appeal, expression, silhouette, material quality, life in the pose
7. Density: the city feels lived in, with quiet areas kept on purpose
8. Christmas atmosphere: would you want to stay in this picture?

5 means it could be a still from an animated Christmas film. 3 means competent but generic. Anything that looks like low-poly,
a bare primitive or a programming demo caps its area at 2.

## Findings
List the ten changes that would improve the picture most, in order: screenshot, place in the image, what is wrong, a concrete fix, the module that
owns it, and the likely frame cost. Say what already works and must not be lost.

## Gate
- Every area scores at least 4 from both reviewers and from the lead.
- Every named view holds 60 FPS (95th percentile at or under 16.6 ms) at 1080p "high" on the GTX 1660 Ti.
- Where the two conflict, find a cheaper way to get the same look before removing it.
- When reviewers disagree by 2 or more, the lead inspects that area and records the decision in `docs/DECISIONS.md`.
- Fix, capture again and repeat until the gate is met. Then the author reviews.
