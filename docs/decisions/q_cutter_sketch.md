---
id: q_cutter_sketch
kind: question
status: open
origin: ai-unreviewed
human_input: in_3573
date: 2026-12-26
depends_on:
  - dec_part_cutter: the question is how the cutter's line is made
alternative_to:
---
# Should the cutter's line be a real sketch?

The person asked for the sketching engine to be reused whole (typed lengths, constraints), with lines that can fall on curved surfaces. The sketch and its solver are two-dimensional (`dec_constraint_solver_small`). The choices: (a) a real sketch on a plane facing the view, projected straight through the part: everything a sketch does comes with it, the cut is as before for one view, and a line drawn round the part is given up or kept as a second way; (b) the line stays on the surface and the sketch's features are built for it, with a solver in three dimensions that holds points on surfaces. The AI proposes (a). Not answered.

## Rationale

It decides whether the cutter's own drawing code stays.
