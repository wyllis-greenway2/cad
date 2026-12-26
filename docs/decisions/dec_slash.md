---
id: dec_slash
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3686, in_3687, in_3699
date: 2026-12-26
depends_on:
alternative_to:
---
# Slash: a drag cuts the part and drops the outer piece

One tool, **Slash**. A drag across the view cuts straight through along the line of sight and removes one side.

- The drag is fitted by a flat line, a circular arc or a spline, the simplest that follows it. A nearly level or upright line is made so. A button under the view changes the kind and fits the same drag again.
- A drag that stops inside the part is carried on until it is out.
- The piece removed is the one away from the middle of the part (judged from the part, not the screen). **Other side** takes the other one.
- Each slash is its own History step on the real solid: a flat slash leaves a flat face, an arc a round one. Sculpted surfaces are cut by the same shape.
- Pushing or pulling a face a slash left moves the slash itself (a round face stays the arc it was); it does not add a push / pull step, and it cannot give back more than the part had before the slash.
- A slash is never asked whether it goes all the way through; it is always long enough.

In the code the step is an extrude that cuts, both ways, of a figure it keeps (`math/slash.ts`, `interaction/slash.ts`), with the drag kept in the step so it can be fitted again. The swap of sides was proposed as tapping the other piece and built as a button.

## Rationale

A quick way to trim a shape by eye. Judging the side from the part keeps the result the same however the view is panned.
