---
id: q_curve_in_pieces
kind: question
status: open
origin: ai-unreviewed
human_input: in_2266
date: 2026-12-08
depends_on:
  - dec_body_edge_pieces: the body's edges in a sketch's plane are the lines of the drawing; this asks what a curve held as many short straight edges is
alternative_to:
---
# A curve the body holds as many short straight edges: what is the line tangent to?

`in_2266` asked for a tangent target for the whole curve. Found while building it (model_62): the body holds the curve as 131 straight `LINE` edges 0.06 long, with no circle, no `mid`, no `path`; `curvePieces` (`operation/anchors.ts`) now leaves them out of the lines a sketch can lean on. A tangent to "the whole curve" needs a thing to be tangent to, and the solver has none: `tangentCircle` / `tangentArc` / `tangentCircles` are for circles and arcs; a chain of pieces has no centre and radius, and a tangent held to one piece is a parallel to 0.06 mm of it, which is true of nothing else on the curve.

Options (the AI recommends A):
- **A. Find the curve where the body is made.** Where the kernel makes the edges (`occt/`), a run of edges that came from one curved edge of the shape (a spline, an ellipse, a fillet of a polyline) is given as one edge with its `path`; the pieces are not parts at all. A tangent to it is then a new solver constraint on a path (the direction at the point of the curve nearest the line's end). Cost: a new constraint kind and a kernel change; fixes it for every use of the edge (picking, fillet, selection), not only hints.
- **B. Chain the pieces after the fact** (in `bodyParts`): the same run found by the turn between neighbours, one part with a `path`. Cheaper, but the same new constraint, and a chain depends on a guess (25 degrees) about what is a curve.
- **C. Tangent at the start corner only**: offer the direction of the chain at a corner the line starts on, held as a parallel to the piece there. No new solver work, but the constraint says parallel to a piece, which is not what is meant, and moves if the curve is cut finer.

The design that replaces these options is `dec_exact_curve_edges` (proposed, `in_2268`).

**Found when starting stage 1 of A (`in_2267`):** the pieces are made by `sections.mjs` (`CHORDS`, 32 to an edge) and become body lines in `compiler/body.ts`. One edge with a `path` instead would take the curve out of the regions: `operation/regions.ts` (line 116) skips body lines with a `path`, and `materialize.ts` (line 41) does not copy a figure with one, so the cut face's outline with such a curve would stop being a figure to extrude or turn. So A needs regions, loops, materialize and the kernel's profile to follow a path first. **A'** (the AI now recommends it instead): keep the pieces (regions and figures keep working) and have `sections.mjs` give each piece the name of its curve (`chain`), so hints, picking and highlight take the chain as one thing; a tangent to a chain is then the later, solver-side step.

Not built: nothing of this; waiting for a choice.

## Rationale

A constraint must name the thing the human means, and be one the solver can keep (`dec_constraint_solver_small`). A and B change what a curve is in the model; C only draws a picture of it.


## What the sketch's exact curve is (`in_2277`)
Steps (b) and (c) of `dec_exact_curve_edges` need the sketch to hold a curve exactly, because a figure of the body's edges is copied into the sketch before a step is made. Options: **S1** a new drawn curve kind `Line.curve` (conic or spline as numbers relative to its chord, so it moves with its ends), made by the copy, and every consumer (regions, solver, kernel, view, picking, files) taught it; **S2** make the existing drawn spline exact in the kernel (a B-spline through its points, not arcs) and copy a body's curve as a spline through its points: no new kind, but a conic is then a fit, not exact. The AI would take S1 for the conics and splines the kernel gives, and S2 first if a smaller step is wanted. Not decided.

## The human's aim (`in_2280`)
The human wants a real solid CAD system and asked whether going without real curves would come back later. The AI's answer: yes. A real CAD exchanges exact curves (STEP and IGES carry conics and splines; the app already reads and writes them) and a figure made of chords is a hair off the true surface (`in_2240`). The AI's first advice to wait for a file that needs it (`in_2279`) was wrong for this aim. Recommended: S1, in stages (the kind drawn from its definition, picked, saved and carried with its ends; the copy from a body edge; regions crossing it; the kernel; the solver's tangent), a testing session before the first. Not approved yet.

Answered: S1, approved (`in_2281`): `dec_sketch_exact_curve`.
