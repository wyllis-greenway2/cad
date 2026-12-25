---
id: dec_sculpt
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3565
date: 2026-12-25
depends_on:
  - dec_mesh_bodies: a sculpted body is a mesh body; a change to what mesh bodies are changes this
  - prin_graph_is_truth: the sculpted mesh is kept in a History step, never edited outside it
alternative_to:
---
# Sculpting brushes

A Sculpt screen for one body: add, remove, smooth and flatten brushes that split, join and turn triangles under the brush, mirror,
and undo by stroke. Done keeps the finished mesh in a History step `sculpt`; the body is a mesh body from there on.

The rules for how fine it gets, approved by the owner:
1. The finest edge follows the brush size (radius over 6, 10 or 15 for Coarse, Medium, Fine).
2. It has a floor (0.5, 0.25, 0.2 mm).
3. Only bent places get that fine; flat places keep edges up to a third of the brush.
4. A body keeps at most 500,000 triangles; a meter shows the count, and at the limit the brush shapes without adding.

Built first for the whole body. Sculpting one face of an exact body, keeping the rest exact, is to follow.

## Rationale

Strokes are not replayed: the step keeps the finished mesh, so a long sculpt opens as fast as a short one. The price is that an edit
to an earlier step does not change a sculpted body.
