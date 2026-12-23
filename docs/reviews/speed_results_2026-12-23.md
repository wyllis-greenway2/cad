# Speed work: before and after, 2026-12-23 (`in_3172`, `dec_speed_audit_fixes`)

Old = commit b89c9b45. New = this branch. Measured on a shared 4-core cloud machine, not the owner's computer (which the file's own timing shows to be several times slower; why is not known).

## The owner's file (`model.cad_85`)

In a real page (headless Chromium, software graphics, two runs each):

| | old | new |
|---|---|---|
| Open | 16.8 s, 18.6 s | 9.1 s, 9.8 s |
| Move the section plane, until the exact cut is drawn (8 moves a run) | 2.5 to 3.2 s | 0.47 to 0.96 s |

Kernel time for the slower steps of its history, in Node (`tools/speed_bench.ts`):

| Step | old | new |
|---|---|---|
| 2 | 0.63 s | 0.30 s |
| 3 | 1.23 s | 0.55 s |
| 5 | 1.01 s | 0.52 s |
| 7 | 1.14 s | 0.80 s |
| 10 | 1.91 s | 1.26 s |
| 11 | 2.48 s | 1.35 s |
| 12 | 1.64 s | 0.56 s |
| 13 | 1.62 s | 0.48 s |
| 14 | 1.58 s | 0.50 s |

## All 145 samples (`app/test/fixtures` and the owner's file), opened in Node

- Total 443 s to 397 s (10% less). **The typical sample did not change** (median 0.6% faster).
- Large gains: the owner's file 13.7 to 6.7 s, `hollow-pushed` 14.8 to 4.7 s, `tilted-wall-rounds` 9.9 to 6.0 s.
- **The slowest samples are about as slow as before:** `hollow-thin` 35 s, `deleted-gears-preview` 25 s, `bevel-seat` 21 s, `hollow-pockets` 18 s, `wheel-notch` 17 s.
- `pin-two-arms-jamb` looked slower in the run; three more runs of each showed it was not.

## Are the results the same?

142 of 145 are identical in volume, faces, edges, names, boxes and which steps failed or were skipped. Section cuts were compared again more strictly (where each cut face lies, its edges and curves) on the 8 samples that have a section plane and the owner's file; 7 of the 9 have a cut, and all matched. The other three:

- One lists the same edges in another order.
- `hollow-pockets` and `hollow-thin` list the same faces, edges and names in another order. In `hollow-pockets` two straight edges also have their two ends swapped, and the volume differs in the tenth digit. **The old version already did either,** depending on whether the model was replayed step by step or built in one go (pinned in the roadmap).

## What was done (numbers as in the audit)

- **A1 to A5, and A7 in part:** exact box only when read; edge lines cut from the edge curves; kernel failures remembered (not memory ones); the hollow cavity check once; a hidden fillet with nothing to do copies nothing; no size search for hidden fillets.
- **D:** no boolean for a section sheet that misses a body; no cut faces made for pieces that drop them.
- **C (spirals):** no second whole job queued after the rough one, and no rough one when only a section sheet moved.
- **B2 (approved):** the shape is sent before its section cut. A newer change skips the cut (not a drag frame, which still waits for it). On the owner's file the exact cut follows quickly, so this is hard to see.
- **B5 (approved), narrower than proposed:** the hollow method is kept across reloads only for the same hollow (the body's volume, edge places and face areas, the thickness, the open faces) and only when the usual order found it, so that a reload builds the wall a fresh browser would. `hollow-pockets` opened a second time: 12.2 to 2.1 s. It does not help a wall that cannot be made (`hollow-thin`).
- **The stale-hole fault** (two holes moved apart drawn where they had been) is mended, with a test.
- **To find the next slow one:** a saved snapshot now lists the last 30 kernel jobs with their times and slowest steps; `tools/speed_bench.ts` times any project file and compares two runs.

## Not done

- **The rest of A7:** a failed fillet in a drag answer still searches for the size that would work.
- **The rest of D:** the section cut is still made twice when both orders run, drag answers still run the cavity check, and the page's own time on long histories is unexplored.
- **A6** (no section cuts while replaying): a later command can bind to a cut edge, and those cannot be told apart by name, so results could change.
- **The corner fillet that cannot be made** (up to 22 full fillets tried) and **intersecting lofted bevel gears** (15 to 19 s inside the kernel): no fix that leaves results alone was found.
- **B1** (one order of rounds instead of two) and **B4** (looser check on complex bodies): not approved. B1 is still the largest known gain for every edit on a model like the owner's.
- **B3** (keep built shapes between sessions): design only, `design_saved_shapes_2026-12-23.md`.

## Checks

Typecheck, layer rules, record check; the targeted test files for what was touched; headless page runs as above. One test fails, the same way as before this work (`pieces.test.ts` test 10, roadmap). The full test suite was not run (`in_3172`). The look of curved edge lines was seen in one screenshot only: they are now cut into fewer pieces (about half, by the review's measure), within the same tolerance.
