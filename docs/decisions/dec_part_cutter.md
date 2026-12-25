---
id: dec_part_cutter
kind: decision
status: accepted
origin: human
human_input: in_3543, in_3558
date: 2026-12-25
depends_on:
  - dec_split_screen: the splitter draws its cuts with the same tool, and the cut's going straight through was chosen there
alternative_to:
---
# The Part cutter

The human's: a tool of its own with a scissors icon, with the body operations, picked and let go like any tool. A single line is drawn on the part, one segment at a time from dot to dot, with good snapping (edges, level, upright, lined up with its own dots, so that a flat cut is easy), and the dots can be dragged. The splitter uses the same tool.

As built, never run: **Shape, Part cutter** (and a key a person may give it in Settings). Click dots on a body; a double click, Enter or the check cuts the body along the line, straight through the way the view looked when the second dot was put down, as one step of History; a click on the first dot closes a shape. The pieces stay where they are, in the body's place. Dots are dragged before the cut; Backspace or Undo takes back the last one, Esc lets the tool go. In the splitter (**Cut as, Draw cuts**) finished lines' dots can be dragged too.

The AI's own, not reviewed: the angle step of 15 degrees; an open end runs on 1 mm, or just past a near outline; a line that separates nothing is refused; the dots of a cut already made cannot be changed (undo, and draw again).

The line is drawn only where the part is seen (`in_3558`); the far side shows when the view is turned to it. The cut itself still goes straight through.

## Rationale

The person draws where the cut is wanted; one tool for the model and the splitter keeps one way to learn.
