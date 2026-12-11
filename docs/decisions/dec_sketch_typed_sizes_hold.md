---
id: dec_sketch_typed_sizes_hold
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2584
date: 2026-12-11
depends_on:
  - dec_dimensions_measure_then_lock: its rule 5 (Enter makes the figure with the typed numbers as locked dimensions) is what the first point carries out
---
# A sketch's typed sizes hold, a line has an angle, an offset past the middle is refused

From the walkthrough's sketch group (the human said to fix it, `in_2584`): `sketch-typed-lock-is-not-a-constraint`, `sketch-line-tab-concatenates`, `sketch-offset-inside-out`.

1. **The sizes typed for a rectangle (width, height), a circle (diameter) or a line (length) become locked dimensions of the figure made** (`length`, `diameter` relations with `locked: true`), as rule 5 of `dec_dimensions_measure_then_lock` says and as the closed padlock on the chip promised. A size not typed stays live. If the solver refuses the lock the figure is still made, without it.
2. **A line has two fields, Length and Angle** (degrees from the plane's first axis, counter-clockwise). Tab goes from one to the other, as in the rectangle; before, Tab did nothing and the digits of the two numbers ran together. A typed angle alone keeps the length the pointer gives. The angle is not made a constraint (nothing to measure it against yet).
3. **An offset that reaches past the middle of the figure makes nothing and says so** ("that offset leaves nothing of the figure…"): every side of the offset outline must still run the way the side it came from ran, which the sign of the area alone did not see when both sizes were passed.

**Not done, and why (for the human):** `sketch-line-no-chain` asks for a polyline (each click goes on from the last); `in_150` chose the other way (a click on a vertex goes on, anything else drops the mode), and `sketch-drag-closed-not-joined` runs against `dec_hints_place_only`. Both are questions, not fixes.

## Rationale

A padlock that says "locked" over a number that is not kept is a false statement, and the accepted rule already says what it should do. Tab that does nothing is the one key the other tools use to change field. An offset by more than the figure holds has no right answer, and a figure turned inside out is a wrong one that looks like an answer.
