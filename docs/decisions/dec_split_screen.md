---
id: dec_split_screen
kind: decision
status: accepted
origin: human
human_input: in_3425, in_3640
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the app makes the cuts and the person then changes them by hand, on the same lines
alternative_to:
---
# Split part: the Part cutter's lines, made by the app

The human's: a part too big to make is split under Fabricate by giving the largest piece size; it is built on the Part cutter (`dec_part_cutter`) and nothing else. The earlier screen of its own (grids of planes with grips, pie slices, its own drawn cuts, loose dowels, a copy of the model kept apart) is removed.

As built, never run: **Fabricate, Split part** draws cutter lines on the body selected (or the only one): for each cut across X or Y a line on the top of the part's box, for each across Z one on its front, evenly spaced so that no piece is longer than the largest, once in the middle at least on a side of 20 mm or more (eight pieces to start). A box at the top holds the largest piece (starting 220 mm); typed again, the lines are made afresh. The lines are dragged, deleted or added to as any cut's; Enter shows the pieces, applying keeps them in the body's place as one "Cut" of History; Escape gives up and takes the lines away.

The AI's own, not reviewed: everything in the paragraph above beyond the human's words. A dragged line is not stopped where a piece would grow past the largest size. There are no keys or dowels now.

## Rationale

One way of cutting to learn and to keep working: what the app makes is what a person could have drawn.
