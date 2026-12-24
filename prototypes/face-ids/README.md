# Proof of concept: ids at birth, carried by the kernel's record

**What it was meant to learn:** can a face and edge keep a permanent id through every step, so that nothing is re-found by position (`in_3172`)? **Learned:** mostly, not always; see below and `docs/reviews/stable_face_ids_2026-12-23.md`.

**Correction, found by a second agent after this was written.** "No silent wrong pick" below is false. After a merge, a deleted face's id lives on in the face it merged into, and a reference to it resolves there with no message (`break-merge.mjs`, `break-merge-rim.mjs`, run again and confirmed). The other breaks are in the report.

Scratch only. Not wired into the app, imports only the app's kernel loader (`oc.mjs`). No project test or browser run.

## Answer
For the audit's cases (a) to (j), on small models built here: carrying ids by ancestry keeps the right face, or stops and says so. No case picked a wrong face silently. It does not remove "I cannot tell which one you meant", and the design as written was not enough: four rules had to be added (below).

## Files and how to run (each with a timeout)
| File | What |
|---|---|
| `engine.mjs` | Document (JSON steps) rebuilt from nothing; ids; references; resolution. Asks no result shape about its geometry |
| `harness.mjs` | Stands in for the click and judges results (uses geometry) |
| `cases.mjs` | Cases a to j and extra probes. `node cases.mjs` (or `node cases.mjs e`). Output `out_cases.txt` has the ids |
| `gen.mjs`, `fuzz.mjs` | Random documents: `node fuzz.mjs 250 1 0.06 oriented`. Outputs `out_fuzz_*.txt` |
| `gaps.mjs` | Does every face get an id after fillet, chamfer, push/pull, hollow, turn, unify? `out_gaps.txt` |
| `diag.mjs`, `abl.mjs`, `timing.mjs` | Kinds of unresolvable reference; round wall without grouping; cost |

Operations: extrude (lines, arcs, circles, holes), loft, sweep along an arc, cut/fuse/combine, unify, rotate, translate, in-place mirror, linear copy, push/pull (out and in), fillet, chamfer, hollow (in and out).

## Audit cases
`cases.mjs`: 106 pass, 13 ambiguous, 2 fail, 3 notes. Both fails are ablations that show the design as written failing.

| Case | Verdict | Printed ids (ref) | Notes |
|---|---|---|---|
| a two prongs, one cut away | pass | `{s1/side(u2)}`; `{s1/end}` + neighbours `side(s1l1)`, `side(s2l1)` | Lowered or removed prong: face and edge say gone, later steps stop, other prong untouched |
| b two level bosses, pull one | pass | `{s2/end}` / `{s3/end}`; floors `{s2/start}` / `{s3/start}` | No swap, in or out, after depth edits. A slot later SPLITTING the pulled boss top: ambiguous |
| c pin in plate hole; groove island | pass | plate `{s1/end}`, pin `{s3/end}`; island and ring both `{s1/end}`, told apart by `side(in)` / `side(out)` | The app would have to send ids with each face; not wired here |
| d L face and square, turned | pass | both `{s1/end}`, told apart by groove walls `g1,g2` / `g4,g5` | 9 angles; pull after 5 and 45 degrees adds 38.00 |
| e face cut in two, cut moved | pass for a picked piece; ambiguous for a whole-face pick made before the cut | left `only=[side(s1l3), s2/side(s2l3)]` | Slot at x = 1, 3, 13.9, 14.1, 20, 27, faces and edges. Also ambiguous: picked piece cut again, slot turned inside out or turned a quarter. **Fail** without transparent blends |
| f profile gains a corner | pass for dragged corner and corner on another line; convention or ambiguous for a corner ON the picked line | `{s1/side(p2)}` | Unrelated new id: follows the half that kept the old id, silently. `parent` recorded: ambiguous. Line redrawn: gone |
| g edge pieces, second notch | pass; ambiguous if the new notch splits the picked piece | `{s1/side(s1l0)}|{s1/end}`, ends `side(s1l1), s2/side(s2l1)` | Lost piece is "gone", no other piece rounded. Whole edge picked, notched later: all pieces (policy) |
| h hollow inner rounds | pass | `{s3/in(s2/blend(r0))}`, `{s5/in(s3/side(s3c))}` | Third rounded edge, reordered list, inward and outward; third hole inserted |
| i turned cone faces | pass | `{s4/blend(c1)}`, fillet `{s6/blend(f0)}` | 30, 90, 120, 210 degrees; all-rounded box (26 faces) turned about a skew axis; lofted cone |
| j cut on a lofted face | pass; a slot right round: face ambiguous, rim still resolves | `{s1/side(a) + s1/side(b)}` | Rim fillet builds after each cut; twisted loft with two tools in one Combine |

Ambiguous in any scheme (seen here): washer drilled across (two halves, identical neighbours); whole face chosen then split; line deleted and redrawn; merged face later unmerged.

## Rules the design did not have (found by running)
1. **Logical faces.** Touching kernel faces with identical ids are one face. Without this, clicking half of a round wall (the app keeps circles as two halves) is ambiguous (`out_halves.txt`).
2. **Look through blends.** A blend records what it lies between; neighbours see through it. Without this, rounding a piece's two own edges reports the piece "gone" (case e).
3. **Walk direction for edges.** End faces do not tell apart the two lines or arcs where a cylinder cuts a plane (any half-round groove). The B-rep's boundary orientation does, with no coordinates. An in-place mirror flips it, so the step records that. Tested under move, turn, mirror.
4. **Cyclic order (or exact neighbour set) for face pieces** when no neighbour is unique to the piece.

## Random documents (249 docs of boxes and cylinders; 5863 faces, 14133 edges)
Unresolvable with **no edit at all**:

| | faces | edges |
|---|---|---|
| Design as written (plus rules 1, 2) | 62 (1.1%) | 836 (5.9%) |
| plus exact neighbour set | 18 | 836 |
| plus rules 3 and 4 | 11 (0.2%) | 43 (0.3%) |

The 43 and 11 left: cylinder meeting cylinder or a split face where ends and direction agree, and pieces with identical neighbours. Not all were examined one by one.

With rules 3 and 4, after edits:

| Edit | Faces | Edges |
|---|---|---|
| Far unrelated feature inserted early | 5852 of 5852 right | 14090 of 14090 right |
| One tool removed, or one added (judged only where the identical face/edge still exists) | 9110 of 9113 right, 3 ambiguous | 23275 of 23307 right, 21 ambiguous, 11 falsely "gone" |
| All tools nudged 0.03 mm (same face ids) | 3011 of 3011 right | 6965 of 6969, 4 "gone" (not examined) |
| All tools nudged up to 1 mm (same face ids) | 2090 of 2090 right | of 4751: 70 gone, 21 ambiguous (not examined), 1 flagged wrong by the oracle. Inspected: the oracle was wrong (two parallel groove lips) |

No silent wrong answer was found, but the oracle cannot judge a face or edge whose shape the edit changed. The falsely "gone" ones are safe failures: 10 of the 11 failed the piece or direction check; in the three looked at, a split face's pieces had joined again, so the distinguishing neighbour vanished (diagnosed with a script since removed).

Gaps: 712 fillet, chamfer, push/pull, hollow, turn and unify steps on random bodies built with **0 faces lacking an id**. 87 more were refused by the kernel itself (mostly hollow).

## Cost (4 cores, medians; `timing.mjs`)
| Model | faces | kernel | carrying ids | faces+adjacency | logical edges | one ref |
|---|---|---|---|---|---|---|
| 100 holes | 106 | 379 ms | 11 ms | 9 ms | 3 ms | < 0.1 ms |
| 400 holes | 406 | 1688 ms | 48 ms | 36 ms | 11 ms | < 0.2 ms |
| 100 cut steps | 506 | 3905 ms | 345 ms (9%) | 40 ms | 25 ms | < 0.3 ms |

Carrying is 3 to 10% of kernel time on the big models, up to 40 to 70% on trivial operations (under 1 ms). Adjacency and logical edges are needed once for each body state a step takes a reference on, so a long history where every step has a reference pays about 65 ms a step at 500 faces (worked out from the table, not run). Not optimised. Not compared with the cost of today's `nameFaces`.

## Where geometry was used
- **To identify anything: nowhere.** `engine.mjs` has no surface, point, box, normal, mass or distance query (checked by grep).
- To build inputs from the document's coordinates.
- Push/pull takes its direction as a step value; the app would read the face's normal to perform the pull.
- The harness: the simulated click and the oracle.
- Non-geometric choices that are still choices: neighbour vote when a whole face is split (ring groove picks the outer ring); "all pieces" for a fillet or hollow opening picked whole.
- Unify: the history object is not callable in this build, so a fuse with nothing then `SimplifyResult`.

## Not covered
Full revolve (the audit's 9 and 15 include it; the design prototype ran its flat faces), STEP/IGES/mesh import, `reshape` and hand-built operations, sketch trim/split records (`parent` only simulated), gear and text keys, body identity after a split into two solids, push/pull of a two-half wall, the app's fuzzy-retry booleans, incremental rebuild and caches, saved files and conversion, any real app model. Random documents held no rounds, hollows or pushes in the reference tests (only in the gap test). Hand cases were written by the same author as the engine.
