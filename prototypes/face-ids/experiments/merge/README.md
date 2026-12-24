# Experiment 3: merged faces (throwaway)

**To learn:** when two faces merge and one region is later cut away, can a reference to it say "gone" instead of silently resolving to the survivor, with no false alarms on legitimate merges?

**Pass criterion (fixed before the run):** every case where the picked material is gone says gone, every case where it remains resolves to it, and there are no false alarms.

**Verdict: PARTIAL.** The "shadow pieces" rule passes all 38 fixed cases (with the engine's neighbour vote off) and 1100 aimed random documents, but has two confirmed classes of silent wrong pick outside them (curved inner wall of a hollow; a pushed/pulled wall strip), and as written it breaks every outward hollow of a fused body. See Attack.

## Rules compared (`engine.mjs`, `options.rule`; a copy of `../../engine.mjs`)
- `union`: as before (a merged face holds every source's id).
- `flag`: the report's proposal, ask when the found face holds an id it did not have at the pick.
- `shadow`: a merged face keeps one piece per source. The kernel's record says which pieces can be on a result face; a kernel Common (same surface) keeps only the part still there. The face's ids are the ids of its surviving pieces. Modeled geometry stays merged, as today. Pieces move with transforms, copies, push/pull and flat hollow offsets. Nothing is saved: rebuilt with the history.
- `nomerge`: never call SimplifyResult; coplanar kernel faces are grouped for picking only.

## Judge (`oracle.mjs`)
Truth from an exact voxel model of the documents' integer boxes (computed from the JSON, not the kernel shape): the picked unit face cells are tracked through every step; a cell once removed or buried stays gone. Which result face holds a sample is found by kernel point-to-face distance. Naming uses neither. Cylinder cases use hand-written truth.
Verdicts: ok-gone, ok-resolved, ok-split-ambiguous (material now on 2+ faces and it says ambiguous), SILENT-WRONG, SILENT-PARTIAL (one face, the material is also on another), FALSE-ambiguous, gone-said-ambiguous.

## Run
`timeout 300 node cases.mjs union|flag|shadow|nomerge [novote]`, `timeout 900 node fuzz.mjs <rule> <seed> <docs> [vote|novote] [aimed]`, `timeout 600 node probe.mjs`. Outputs: `out_*.txt`.

## Fixed cases (38)
| Rule | ok | silent wrong | silent partial | false ambiguous | gone said ambiguous | build fails |
|---|---:|---:|---:|---:|---:|---:|
| union | 22 | 14 | 1 | 0 | 1 | 0 |
| flag | 6 | 0 | 0 | 17 | 15 | 0 |
| shadow | 37 | 0 | 1 (#7) | 0 | 0 | 0 |
| shadow, novote | 38 | 0 | 0 | 0 | 0 | 0 |
| nomerge | 31 | 0 | 1 (#7) | 0 | 0 | 6 |

Correction made during the run: case 16's expected answer was first written wrongly (it dropped the plate's cells); fixed in the judge, all rules rerun.

#7 (and the one fuzz partial): a whole-face pick is cut in two and the engine picks one piece by its neighbours (`auto: true`). Not caused by merging. `novote` answers ambiguous instead and added no false alarm here.

## Random documents
Aimed (one extra cut aimed at one source's share of the picked plane), seeds 2 to 5, 1100 documents:
- shadow: 715 ok-gone, 363 ok-resolved, 21 ok-split, 1 silent partial (seed 5, gone with novote; seeds 2 and 5 rerun with novote are all ok). 0 silent wrong, 0 false alarms.
- union, same documents: 128 silent wrong.
- flag (seed 2, 200): 32 gone said ambiguous, 23 false ambiguous.

Unaimed (seeds 1 and 6) rarely remove the picked material, so they say little.

## Probes (`out_probe.txt`)
- **Hole, confirmed silent wrong:** a curved inner wall of a hollow gets ids `in(A)+in(B)` with no pieces (only flat ones are offset). Picked while the radii differ, radius edited level, upper part cut: resolves to the lower wall, expected gone.
- Flat inner face, same kind of edit: union silently wrong, shadow says gone.
- Cost, N flush boxes fused one by one then 5 pockets (build plus grouping): n=10 union 127 ms, shadow 625 ms; n=30 union 304 ms, shadow 3105 ms (2456 Commons). About quadratic in the number of sources on one face. Not optimised (no reuse for unchanged faces, no box prefilter).
- nomerge is near today's cost but the kernel face count grows (31 to 147 at n=30), hollow fails ("hollow not done") on a body with split flat faces, and push/pull needs work for a face in several pieces.

## Not covered
Edges (only face references judged); curved offset faces (hole above); pieces on rim and blend faces (their ids come from edges and keys, not from face material); push/pull or blend of a curved merged face; loft, sweep, sewn and imported bodies; tangent or near-coincident surfaces and tolerance slivers (Common area threshold 1e-7); random documents are boxes only, with no transforms; the app's own code paths.

## Attack (second agent, same criterion)
Run: `node attack-1.mjs`, `attack-2.mjs`, `attack-3.mjs`, `attack-4.mjs` (with `timeout`); outputs `out_attack*.txt`. Truth in attacks 1 and 2 is stated by hand from the boxes.

The original counts reproduce (38 fixed cases; aimed seeds 2 to 5: shadow 715/363/21/1, union 128 silent wrong). A stricter judge that also checks the candidate list of each split-ambiguous answer finds no wrong list on those 1100.

What breaks:
- **SILENT WRONG, new (attack-2 e1):** A recessed and lower than B; B's front pulled out; the pulled top strip picked (ids `p/side(s2/end)`). Upstream edit makes A flush and level; all of B is cut away. The reference resolves to A's strip. Push/pull walls are named after the neighbour faces, not their material, so a strip along a merged face holds both names and has no pieces.
- **Regression, new (attack-3):** outward hollow (`t < 0`) of 2 or 3 fused boxes, no cut: union builds 200 of 200, shadow fails 200 of 200 with "shadow: no piece covers a result face". The offset faces are wider than the translated pieces. Inward hollow: 0 new failures in 167.
- The curved inner hollow wall silent wrong (probe) reproduces.

What held: merged-then-unmerged by an upstream level edit with the pick made after the merge (4 cases, ambiguous, correct); slot unmerge; arc walls; cut before an oblique rotate. The rim-rename idea (attack-4 h) did not produce a failure and only exercised carried faces.

Corrections to the text above: "modeled geometry stays merged, as today" holds, but "Flat inner face ... shadow says gone" is for inward hollow only. "Silent wrong 0" applies to the listed cases and to box fuse/cut documents only.
