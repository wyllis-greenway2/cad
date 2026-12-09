# Kernel research (brainstorm, parked)

Findings from a long design conversation on `claude/exciting-ptolemy-rdfums` (2026-12-09, `in_2311` to `in_2348`; the questions are in `docs/human-input.md`). **Nothing here is decided.** It is the AI's reading of the discussion, kept so it can be found later. The parked build idea is `q_own_kernel_build`. No code was written; no measurement was made, so every "guess" below is a guess.

## 1. Face pulls in the rebuild (`next/`)
- Code `edit` = UI "Move" (change the step that made the face); `push` = UI "Extrude" (outline prism); `move`/`moveFace` = UI "Extend" (plane moves, neighbours carried on until they meet, refused at the collapse distance); `offset` = round walls. **The code and UI names for Move and Extend are crossed.**
- One rule fits all pulls (offered, not written as an entry): pull = body ∪ region; push = body ∖ (region ∩ body), never another body; Move, Extend and Extrude are three choices of the region (`dec_extrude_cut_or_add_rule` is the sketch case).

## 2. The surface model
A body is the region left by persistent surfaces plus a combination tree (CSG over half-spaces). Surface identity comes from construction. Fillets and chamfers are ordered decorations on "edge = surface A meets surface B". Related: option C in `dec_edits_saturate`, `dec_rounds_belong_to_edges`. Limits: free-form surfaces, bending, tolerance on coincidence, export.

**Smallest element set (offered):** (1) a surface answers "inside, on or outside" (a function f, negative inside); (2) combination by min / max / max(f, −g); (3) offset f − r (push, pull, wall thickness, rounds as offset out then in). Edge cases move out of the modelling steps into display and export.

## 3. What is hard about a kernel (seven problems)
1. **Meaning of intent** (a fillet bigger than the wall, a pull that merges bodies): no algorithm computes it; every case is a rule we invent. The largest problem and no engine removes it.
2. **Degenerate cases** (coincident, tangent, touching): knife-edge decisions; exact rationals settle planes only.
3. **Tolerance:** "equal" is not yes/no and not transitive.
4. **Curved intersections:** plane/quadric conics, cylinder or cone against a quadric explicit (the offset cross-hole seam has a one-square-root formula); tori, splines and tangent contact are the hard ones.
5. **Topology** (trim, classify, stitch to a valid body): the bulk of the code and bugs.
6. **Naming** (what survives an edit): persistent surfaces help the most.
7. **Exchange and validity** (STEP in and out; strict checkers).

Precision is not the core problem: exact structure matters, not exact arithmetic; a grid snap does not help. A circle of radius 10 needs about 220 segments for 0.001 mm and about 7,000 for 1e-6. Fillets as machining reality: offset out by r then in by r; run-out and variable radius make it total; sibling edges are a user question.

## 4. Architectures discussed
- **Sandwich (A):** exact front end, mesh engine, exact reconstruction at export; the recipe stays the truth, the mesh is the pen. Fault lines: export needs a B-rep, references to derived geometry, two evaluators must agree, degenerate disagreement, late failure, picking via triangle labels, measurement.
- **Exact kernel plus a generic mesh-trace intersection oracle (C):** closed form where known; otherwise mesh the two surfaces, trace, polish onto the true surfaces, fit. Helps problem 4 only (neutral or slightly bad for 2, 3, 6, 7; none for 1 and 5). Fitted curves must be a derived cache, never recipe content. New problems: easy/hard dispatch, tolerance joins between fitted and exact edges, fit quality, reference stability.
- **Surfaces as pure math with the mesh finder only for complex pairs** (the latest, `in_2342`): the fitted curve is not stored at all; the pair is the truth. Strongest for 1, 2 (planes), 3 and 6; export (7) becomes the single hard step.
- **All planes, curves as many planes** (`in_2343`): rational planes are exact and tiny to code, but a circle is hundreds of planes, error accumulates, tangent blends become near-parallel planes, intent is lost and export needs re-fitting. The human judged it probably bad.
- **Surfaces as grids of curves** (`in_2344`): one representation for free-form shapes (NURBS-like), but intersection stays hard, patches meet only within tolerance and have boundaries. Suggested split: analytic surfaces for ordinary geometry, patches only for free-form.

## 5. Where the time goes (evidence)
The repo's own measurements point at our retries more than at OpenCASCADE (a hollow's wrong way 4015 ms against 329 ms the right way). A sandwich would not simplify the kernel unless profiling shows OCCT time dominates. Not profiled.

## 6. Test shapes to see whether a model holds
- **Should hold:** box; box with blind and cross holes; flush faces; sphere; cylinder, cone; ellipse extrusion.
- **Tests the intersection finder:** torus; torus against cylinder; cylinder through sphere (control); two cylinders at a shallow or tangent angle; filleted box edge; three-edge fillet corner.
- **Beyond quadrics:** screw thread; spring; loft; variable-radius fillet; shell (cusps); bent sheet (probably out of scope).
- **Stress:** 0.01 mm wall; bodies touching at a point; large part with a tiny feature; a thousand holes.
- **Suggested short list:** sphere, torus meeting a cylinder, filleted box with a corner, a screw thread, a loft.

## 7. Open choices (none made)
Sandwich or exact kernel plus oracle; whether free-form patches are in scope; which of `dec_pull_is_a_region_rule`, `dec_surface_model` to write as provisional entries; a prototype under `prototypes/` (four-pair intersection test, planar rational kernel, export of a surface-defined body to a B-rep); a profiling run on real slow models.
