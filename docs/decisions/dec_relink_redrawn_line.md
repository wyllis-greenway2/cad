---
id: dec_relink_redrawn_line
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_3685
date: 2026-12-26
depends_on:
alternative_to:
---
# A lost sketch line drawn again in the same place is the same line

A line, arc or circle of a linked extrusion's sketch that is deleted and drawn again exactly where it was (same sketch,
same kind and shape, one for one, not construction) takes the lost one's name, and the body follows the sketch again;
the app says so and offers Unlink. A line drawn any other way is not taken for it. Unlink works on a body whose outline
is broken and keeps the sketch as it was last made.

## Rationale

The field test found that a redrawn line left the body broken with only Undo (item 9 of `docs/naming_field_test.md`).
Matching only an exact redraw avoids binding to the wrong line. The design is the AI's and was not reviewed.
