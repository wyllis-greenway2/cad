# photo-solve (THROWAWAY prototype)

Stage 0 of `docs/photo_to_sketch_plan.md`, first half. It decides nothing by itself. Never import this code from production code
(CLAUDE.md rule 9).

**Meant to learn:** can the app's solver hold a traced, cleaned-up outline as an ordinary sketch?

`node prototypes/photo-solve/run.ts` (a drawn plate) or `... run.ts raw.bin width height` (RGBA of a picture). Needs `npm ci` in `app/`.

## Learned (2026-12-24, in node; the drawn plate and the owner's gasket picture)
- The pieces go in through `sketchCommand` as they are: 16 to 18 pieces, no relation refused.
- With the cleanup's relations (level, upright, tangent, equal radius, same height / across): no conflicts, none redundant, solving in
  at most 24 ms. Lengthening the longest side by 2 mm solves, and every smooth join stays smooth.
- **`equalRadius` does nothing between arcs, and says nothing.** `compiler/solve.ts` takes it for two circles only (and `rows.ts` offers
  it for circles only). So after the one edit the plate's four equal corners came apart: 11.09, 12.15, 12.11, 11.26 mm (gasket 5.14 to
  6.20). The app needs equal radius for arcs before the dial can hold corners.
- A typed length moves only what it must (a 2 mm longer side moved corners 1.25 mm): "the first dimension scales the whole sketch" is
  new work, as the plan says.
- Not looked at: equal inset (no relation), more edits than the one, dimensions on radii, dragging.

**Still to do:** 3 to 5 real flat parts with caliper sizes, from the owner.

Since then `app/` takes Equal radius between arcs (`dec_equal_radius_arcs`); the trial has not been run again.
