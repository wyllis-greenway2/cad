# Three experiments on permanent ids, 2026-12-24

The owner asked for them (`in_3366`). Throwaway prototypes in `prototypes/face-ids/experiments/`, each attacked by a second agent. Nothing here is a decision, and no app code was changed. Each pass criterion was fixed before the run. **None passed.**

| Experiment | Verdict | What failed |
|---|---|---|
| Edges (`edges/`) | **Fail** | Silent wrong picks: a half-round groove moved across the box, a box widened from 40 to 60, a notch widened past the picked edge. Part of a split edge dropped silently. The two rims of a cross-drilled bar cannot be referenced at all. |
| Missing ids (`births/`) | **Partial** | Lofts, fillets and pushed faces get ids from kernel history on the app's build paths (46 cases, 43 pass, 1310 faces, none without an id). But two walls can share one id (a notched loft top pulled; an extrusion with a sibling figure), and a size edit that notches a filleted edge renames the round. |
| Merged faces (`merge/`) | **Partial** | "Shadow pieces" (keep one piece per source inside a merged face): no silent wrong pick on the fixed cases or 1100 random box documents, where the union of ids had 14 of 38 and 128. Attacked: one new silent wrong pick (push/pull walls), one on a curved inner wall of a hollow, and outward hollow of fused boxes fails to build in 200 of 200. Cost grows about with the square of the number of sources on a face. |

## Reading them
- The edge failures are in the prototype's reference rule, which stores only the face pair when the pair had one edge at pick time. Storing end faces and walk direction for every reference might fix some; not tried. They do not show that no rule on kernel-carried ids can work.
- The missing-id rules need information the app does not expose today (see `births/README.md`).
- All shapes are small and simple. Not covered: saved files, sweep, sewn and imported bodies, vertices, the app itself. `permid.mjs` was not used by the edge and merge experiments.

## A second try at edges (`in_3368`): still fails

A stricter rule saves, for each picked edge, the two faces and also the faces where the edge starts and ends (`experiments/edges/engine-fixed.mjs`). The pass mark is unchanged. A second agent attacked it.

Size changes only, random values, 11400 picks per seed (seed 1):

| | old rule | new rule |
|---|---|---|
| right | 10611 | 9748 |
| silently wrong | 545 | 0 |
| only part returned, silently | 6 | 0 |
| says "I can't tell" | 237 | 1609 |

- **Adding, removing or inserting a step** still picks silently wrong: a widened notch swallowing the edge plus one more cut, a mirror added before a groove, a part sawn in two, a hole drilled from the other side.
- **A new fault of the stricter rule:** adding an ordinary chamfer at both ends of a picked edge now answers "I can't tell" where the old rule was right, so a later fillet stops.
- **Why it is hard:** two different documents can give identical saved names where the edge is gone in one and only longer in the other. A rule reading only names cannot be right in both.
