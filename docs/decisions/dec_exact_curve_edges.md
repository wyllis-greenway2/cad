---
id: dec_exact_curve_edges
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2268, in_2269, in_2271, in_2272, in_2273
date: 2026-12-08
depends_on:
  - dec_body_edge_pieces: the body's edges in a sketch's plane are the lines of the drawing and a figure made of them is copied into the sketch; a curve edge must go through both
  - dec_constraint_solver_small: a tangent to a curve needs a solver constraint the small solver does not have
alternative_to:
---
# A curve that is not an arc is one exact edge, not many short lines

**Approved (`in_2269`):** the human asked for the design to be written (`in_2268`), approved it and said to start with the ellipse prototype (`prototypes/ellipse-edge`: the kernel gives the exact ellipse of a cut face and an ellipse figure extrudes with the analytic volume, where 32 chords are 0.16 % short; step (c)'s call is shown to work, not yet through the app's own profile).

**The fault (model_62, `in_2253` to `in_2267`):** the kernel's cut face (`occt/sections.mjs`) gives an edge that is neither a line nor a circle as `CHORDS` (32) short straight pieces, each a line of the body (`compiler/body.ts`). So (1) a drawn line is offered a constraint to every piece (a flood of chips; stopped for now by `curvePieces` in `operation/anchors.ts`), (2) the curve is a hundred parts, picked and lit one by one, (3) nothing can be tangent to it, and (4) its geometry is a chord figure up to the sag of a chord inside the true curve, the same fault `in_2240` removed for walls.

**Proposed:** such a curve is **one edge** in the model, with its exact geometry, from the kernel to the constraint.
1. **The kernel gives the curve, not chords.** `sections.mjs` (and the body edges of `result.edges`, which already carry a `path` for some) says what the edge is: an ellipse (centre, axes, the arc of it) or a spline (its poles, knots, degree), read from the kernel's own edge, with the ends and a middle.
2. **The model has a curve edge kind** (a line part with `curve`: ellipse or spline data, replacing the `path` list of points for the ones that have exact data; `path` stays for any other). Drawing, picking and highlight sample it for the picture only.
3. **Figures follow it.** `operation/regions.ts` (now skips a body line with a `path`), `loops.ts`, `materialize.ts` (does not copy a figure with a `path`) and the kernel's profile (`compiler/graph.ts` `profile`, `loopSteps`, the kernel's sketch ops) take a side that is a curve edge: a region bounded by one is a figure, copied into the sketch as the same exact curve (a spline of the sketch), and the extrude, revolve, loft and sweep make it exactly.
4. **Constraints name the curve.** One part, so a hint is one chip. A tangent to a curve at the point where a line starts or ends is a new solver constraint (`tangentCurve`: the line's direction is the curve's direction at the point of it nearest the end, from its exact description); parallel, square and the rest keep to straight lines only, as the pieces have been left out of them.
5. **Old files.** A file that holds the pieces (a figure closed on chords) keeps working as it is while it is not changed; there is no re-reading of it into a curve (`in_2248`: old files are not supported).

**Order (each step leaves the app working):** (a) the kernel gives the curve and the model carries it, drawn and picked as one, with the pieces still made for figures (nothing breaks); (b) regions, loops and materialize follow a curve edge, and the pieces are not made; (c) the profile in the kernel makes a figure with a curve exactly; (d) the tangent constraint and its hint; (e) `curvePieces` is removed. Each step has a test on a real file (model_62) written when it is built.

**Step (a), ellipse, done (`in_2271`):** `sections.mjs` gives each ellipse of the cut face as one curve in `CutFace.curves` (a closed one as two halves that know each other, as a circle's are): the ends, a middle, 24 or 48 points along it and the ellipse's numbers; its chords are still in `edges`, each saying which curve it is of (`curve`). `compiler/body.ts` makes a line part for each curve (`curve`, `path`, `mid`, `twin`) and marks the chords `piece`; a `piece` is not picked (`picking.ts`) and is no line to lean on (`anchorLines`); regions and figures still use the chords (the curve has a `path`, which `regions.ts` skips). Checked in node on a cylinder cut at 30 degrees (two halves, 32 chords tagged, radii 11.547 and 10); **not** checked in a page or against a file, and model_62's curve is not an ellipse (it showed no `curve`: its pieces come from another kind of edge, to be read the same way next). Not done: the curve is not yet drawn or highlighted by its `path` (the chords still draw), steps (b) to (e), splines.

**What model_62's curves are (`in_2272`, read in node by opening the file and logging the type of each edge of the cut face):** four edges, each made into 32 chords: two `HYPERBOLA` (a plane cutting a cone aslant; chord length 1.414, starting at x 32.69 and 17.69, z 19 and 20) and two `BSPLINE_CURVE` (1.927 between their ends, at x 34.69 and 16.69, z 11), a mirror pair each. The rest of the cut face is lines and circles. So for this file the next kinds are the hyperbola (a conic like the ellipse: `gp_Hypr`, an open branch with two ends, so the same one-edge-with-ends form) and the spline (poles, knots, degree). **Hyperbola, done in part (`in_2273`):** `sections.mjs` gives a hyperbola as one curve like the ellipse (`curve.kind` is `"ellipse"` or `"hyperbola"`). The kernel build here does not bind `gp_Hypr` (nor `Geom_Hyperbola`), so `occt/conic.mjs` fits the conic to 33 points the kernel put on the curve and takes it apart (centre, real axis, the two radii, the parameters of the ends): on a cone cut aslant in node the fit lies on the curve to 1e-8, the radii agree between its two edges to about 2e-5 relative. It is **not** good enough for model_62: its two hyperbola arcs are 1.4 mm long and nearly straight, the fit is ill-posed for them (radii of 1e-5, residual 5e-4 and 0.09) and they stay as chords, so model_62 is unchanged. Ways on: (1) the cone and the plane give the hyperbola in closed form (the cone's apex, axis and half angle are in the face names); (2) bind `gp_Hypr` in the kernel build (`tools/kernel-build`, Docker, not run here); (3) leave short hyperbolas as chords and do the spline first.

**Costs and open points:** a spline of the sketch is a new drawn kind (so far: lines, arcs, circles), and its dragging, trimming and numbers are not decided here; the exact kernel call for a profile with a spline side is to be tried in a prototype first (`prototypes/`, rule 9); an ellipse could be a simpler first case than a spline. **Not decided:** whether a drawn spline (a person's own curve) comes with this or later.

**Rejected:** (A') tagging the pieces with their curve (`q_curve_in_pieces`): it keeps the chord geometry and every feature has to know the tag; (C) a tangent held to one piece: it says "parallel to 0.06 mm".

## Rationale

A constraint must name the thing the human means and be one the solver can keep, and a figure made of a curve must be that curve (`in_2240`: chords that stand a few hundredths inside a surface leave skins and invalid bodies). The cheaper ways (a tag, a tolerance, a cap on chips) keep the approximation and spread knowledge of it through every feature. One exact edge costs more once and is what other CAD programs exchange (`dec_scope_real_cad`).
