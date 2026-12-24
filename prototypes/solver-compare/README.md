# solver-compare: the two sketch solvers on the same sketches

**Meant to learn** (`in_1896`, `dec_refactor_old_app` item 4): whether the rebuild's sketch solver (`next/src/engine/sketch/solver.ts`) is clearly better than the old app's (`app/src/compiler/solver/solver.mjs`), before one is put in the place of the other. The judgement until now was from reading only.

**Run:** from the repository root, `node --experimental-strip-types prototypes/solver-compare/compare.ts` (about a minute; nothing to install). Each sketch is written once in neither solver's words and handed to both; an answer counts as right only if every constraint holds to 1e-5 by this script's own measure and nothing has collapsed. The sketches are the same every run (a fixed random sequence).

**What it does not cover:** the layers above the cores (the old app's soft holds and remembered sides in `compiler/solve.ts`; the new app's helpers and offers), arcs, angles, equal lengths, point-to-line distances, ranges, and how a drag feels.

## What it learned (2026-12-05, Node 22)

| | Old | New |
|---|---|---|
| Ordinary sketches drawn up to 30 mm off (rectangle, triangle, tangent line, points on a circle and a line; 200 each) | all right | all right |
| Staircase by parallel and square only, one line a quarter turn off (200) | 200 | 200 |
| The same staircase drawn as far off as a step is long (200) | 200 | 193 |
| Time, small sketches | 0.1 to 1 ms | 0.2 to 5 ms |
| Row of 20 rectangles (42 points, 102 constraints) | 2.5 ms | 24 ms |
| Row of 40 | 6 ms | 142 ms |
| Row of 60 | 9 ms | 360 ms |
| Row of 100 | 16 to 20 ms | **throws** `Maximum call stack size exceeded` (`nullSpace`, `solver.ts:520`), after about 1.3 s |
| An impossible rectangle: what is named | `lw, lh, diag` | `lw, lh, diag` (the same, every run) |
| A row of 20 with one impossible width | says conflict in 4 ms, **names nothing** | names the three that clash (`w3, w4, bad`) in 400 ms |
| A corner dragged, the sketch free or stretchy | same answer | same answer |
| A corner dragged where it cannot go | refuses (the old app then tries a soft pin) | leaves it where it was |
| How far the sketch moves to its answer | the same within 1 to 7% | the same |

**Read:** the new solver is not clearly better as a core. It is as right on ordinary sketches, a little less sure from a badly scrambled start, 2 to 40 times slower as a sketch grows (it works on full tables where the old one works on sparse ones), and it fails outright on a large connected sketch. The old solver's weakness that reading predicted (a stall on lines a quarter turn off) did not show. The one thing the new solver does that the old does not is name the smallest set of constraints that clash in a large sketch.

> `next/`, which this prototype imports, was removed from the tree (`in_3380`): to run it again, take `next/` from the branch `archive/next-rebuild`.
