---
id: dec_sketch_exact_curve
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2281, in_2280, in_2286, in_2287, in_2288, in_2290, in_2293, in_2295
date: 2026-12-08
depends_on:
  - dec_exact_curve_edges: the model's curve edges are exact from the kernel; this is how the sketch holds one, since a figure of the body's edges is copied into the sketch before a step is made
  - dec_body_edge_pieces: the copy into the sketch is made by materializeFigures; this changes what it draws for a curve
  - dec_spline_and_cams: the drawn spline is the nearest kind (a curve side stored relative to its chord) and is the pattern for what a new kind must teach each consumer
alternative_to:
---
# The sketch holds an exact curve: a drawn side with the curve's own numbers

**Approved (`in_2281`, `in_2280`):** the human wants a real solid CAD system, built right from the start: S1 of `q_curve_in_pieces`, ellipse and spline first, old files untouched, made from a body's edge only (the person does not draw one yet).

## The kind
A drawn line with `exact` (an `ExactSide`) beside its two corners `a` and `b`. The numbers are **relative to the chord from `a` to `b`** (`t` along it as a fraction of its length `L`, `u` out from it to the left, also in `L`), the way `Line.spline` is, so the curve goes with its ends when they are moved, turned or the chord is scaled (a similarity: the curve stays the same curve):
- **ellipse:** its centre `(t, u)`, the angle of its major axis from the chord, the two radii in `L`, the parameters of its two ends (an arc of it, never closed: a closed ellipse is two sides that know each other, as a circle's halves are);
- **spline:** the degree, the poles `(t, u)`, the knots and their multiplicities, the weights when rational.
- (a **hyperbola** is not in the first round: the kernel's build has no `gp_Hypr`. It is held as a spline through its points until the build has one.)
It is no new part kind: `Line.exact` set means this side is that curve and not the chord; `bulge`, `spline` and `center` are not set with it.

## What it must do (each is a stage with its own check; a stage is done when its check passes in node or a page, and the testing session is run after it)
1. **Stage 1, the kind alone (built, `in_2286`, test written and not yet run).** `part.ts` (type, `curveOf`: the exact side as points in the world, one function every consumer samples, cached by its numbers), drawn and picked from those points (`ui/view/highlight.ts`, picking, hit test), saved and read back (`commands.ts`, the file format, a version note), carried by moves, turns, stretches and by its ends dragged (`handles.ts`, `repeat.ts`, `paste.ts`, `offset.ts`, `exportsketch.ts`). Figures still use the chord: nothing about a step changes. Check: a node test that makes one by hand, samples it, saves it, reads it back, moves it; a page check that it is drawn, picked as one part and follows an end.
2. **Stage 2, the copy (built, `in_2287`, test written and not yet run).** `materializeFigures` (`operation/materialize.ts`): a run of chords that are pieces (`Line.piece`) of one curve (`Line.curve` on the body part) and cover it is drawn as one `exact` side with the body part's numbers made chord-relative (`drawChain` in `build.ts`), not 32 lines. A run that does not cover the curve (a drawn line crossed it) stays as chords. Check: model_62-like and the tilted cylinder: the copy has one side.
3. **Stage 3, regions (built, `in_2288`, test written and not yet run).** `operation/regions.ts`: an `exact` side is a fourth curve (`k: "exact"`: points for the splitting, the crossing of a drawn line with it found by bisection on the sampled curve then Newton on the exact one, to 1e-9), so a line drawn across it cuts a figure as one across an arc does. Until this stage a figure with an `exact` side is its chord's. Check: a line across an ellipse side makes two figures with the right areas.
4. **Stage 4, the kernel (built, `in_2290`).** `graph.ts` `profile` sends the side with its numbers (in the sketch's own plane, `to2d`), `interpreter.mjs` makes the edge: an ellipse as an elliptical arc (replicad's `ellipseTo` or `gp_Elips`), a spline as a `Geom2d_BSplineCurve` (to be tried in `prototypes/` first, `prototypes/ellipse-edge` showed the ellipse). Check: extrude and revolve of a figure with an ellipse side: the volume is the analytic one to 1e-9 (the chord figure is 0.16 % short).
5. **Stage 5, the solver (built, `in_2291`).** `compiler/solve.ts`: tangent of a line to an `exact` side (the direction of the curve at the point nearest the line's end), a new constraint (`tangentCurve`); the hint in `interaction/hints.ts`. Check: the hint on model-62-like files; the solver keeps it when an end is dragged.
6. **Stage 6, nothing left over (built, `in_2295`; `curvePieces` and `piece` kept for the hyperbola).** The chords (`piece`) are no longer made for a curve that stage 2 to 4 take whole (`sections.mjs` stops emitting them, `curvePieces` is removed), and the check for what is left behind (`leftovers-browser`).

## Not done / not decided
Drawing one by hand, trimming and offsetting one (offset of a spline is not a spline), a dimension on one, the hyperbola exactly, a closed ellipse in one piece, files from before (kept as chords, never converted: `in_2248`). Each stage lists in its handoff what it left.

## Rationale
A real solid CAD exchanges exact curves (STEP and IGES carry conics and splines, which the app reads and writes) and builds solids from them; a figure of chords is a hair off the true surface (`in_2240`) and nothing can be tangent to it. Storing the numbers relative to the chord is what the drawn spline already does, so every move, turn and stretch of the ends is the one the app already handles; sampling one function for every consumer keeps drawing, picking and the regions in agreement. Stage by stage, with the chord kept until a stage takes its place, keeps every file working while it is built.
