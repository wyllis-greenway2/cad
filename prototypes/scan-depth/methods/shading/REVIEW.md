# Review of the "shading" track (skeptic's re-run, 2027-01-01)

Verdict: the main claim holds. Self-shadow carving (`selfshadow.py`) reproduced to the third decimal on every
case I ran, also on five cases the track never used, and on outline models it was not tuned on. It reads no
truth. The limits the report names are real, and two more showed up (the dark threshold, below).

Everything here was scored by running `bench/score.py` as its own program on the saved mesh (`review_run.py`,
`review_stress.py`). The outline mesh was scored again the same way; it matched `baseline.json` every time.
Every outline model is carved from TRUE outlines, as the report says. No run here found outlines from frames.

## What I checked in the code
- `selfshadow.py`, `shadow.py`, `common.py`, `relief.py` (the parts selfshadow uses): the method reads frames,
  `K`, `dist`, the noisy cameras (the `noisy` flag is passed in every call) and the bench's hull file. Truth
  (`truth_inside`, `meta["light_towards"]`) is read only after the mesh is made, for the printed diagnosis.
- No setting changes per shape. One set `P` for all cases. `near` was picked on cup and pocket box with truth in
  view, as the report says; 1.5 against 2.5 changes little: with near=2.5 cup 0.324, 0.40, 0.079; mug 0.357, 0.40,
  0.073; pocket box 0.863, 0.57, 0.029 (overlap, cavity recall, false carve; noisy cameras, plain phone).
- Numbers in the report match `results.jsonl` (lamp 0.28 to 2.80 degrees off over 40 runs, median 0.79; relief
  lowers overlap in all 40 runs; page shadow removes 0.00% in all 40; flatten rows).
- Pictures `cup_shadow_carve.png`, `pocket_box_shadow_carve.png`, `cup_three_lamps.png`, `block_flatten.png`
  opened: they agree with the tables (wedge down to the lamp's rays, tunnel into one pocket wall, cap half gone).
- The report's table leaves out `extra` (volume added). It moves the right way (cup 3.06 to 1.89), so nothing
  was hidden by leaving it out.

## Re-run: default settings, noisy cameras, `hull_noisy_strict`
volume overlap | cavity recall | false carve | extra | result to truth median / 95% | truth to result median / 95%

| case | outline | shadow carve | same as report |
|---|---|---|---|
| cup__plain__phone | 0.227, 0.00, 0.078, 3.057, 0.27 / 13.37, 0.65 / 6.00 | 0.319, 0.38, 0.079, 1.888, 0.34 / 15.67, 0.55 / 6.00 | yes |
| pocket_box__plain__phone | 0.776, 0.03, 0.008, 0.280, 0.22 / 5.22, 0.31 / 15.47 | 0.867, 0.56, 0.022, 0.128, 0.27 / 4.91, 0.29 / 7.94 | yes |
| mug__textured__clean | 0.251, 0.00, 0.081, 2.659, 0.29 / 11.35, 0.56 / 6.00 | 0.348, 0.39, 0.081, 1.640, 0.35 / 13.72, 0.50 / 6.00 | yes |
| block__plain__phone (control) | 0.938, 0.07, 0.007, 0.059, 0.12 / 4.31, 0.13 / 3.95 | unchanged, 0.0 cm3 removed | yes |
| cylinder__plain__phone (control) | 0.946, 0.08, 0.021, 0.035, 0.27 / 3.42, 0.27 / 3.29 | unchanged, 0.0 cm3 removed | yes |
| bracket__plain__phone | 0.820, 0.04, 0.015, 0.201, 0.25 / 6.39, 0.27 / 5.99 | unchanged | yes |
| lump__plain__phone | 0.962, 0.07, 0.021, 0.018, 0.27 / 0.69, 0.27 / 1.00 | unchanged | yes |

Cases the track never ran (so nothing could have been tuned on them):

| case | outline | shadow carve |
|---|---|---|
| cup__glossy__clean | 0.229, 0.00, 0.072, 3.052, 0.27 / 13.11, 0.59 / 6.00 | 0.326, 0.40, 0.074, 1.845, 0.33 / 15.62, 0.50 / 6.00 |
| cup__textured__phone | 0.226, 0.00, 0.084, 3.056, 0.32 / 13.24, 0.69 / 6.00 | 0.323, 0.40, 0.086, 1.833, 0.40 / 15.60, 0.58 / 6.00 |
| cup__plain__clean | 0.226, 0.00, 0.086, 3.050, 0.32 / 13.09, 0.70 / 6.00 | 0.320, 0.39, 0.086, 1.854, 0.39 / 15.56, 0.58 / 6.00 |
| pocket_box__textured__phone | 0.770, 0.01, 0.013, 0.282, 0.25 / 5.39, 0.32 / 15.32 | 0.862, 0.56, 0.027, 0.128, 0.29 / 4.80, 0.31 / 7.97 |
| lump__glossy__clean | 0.960, 0.05, 0.022, 0.019, 0.27 / 0.87, 0.27 / 1.19 | unchanged |

So the report's "not run: any glossy case" is now run for two: the cup's gain is the same on glossy, and the
glossy lump is left alone. The pocket box's tunnel is a little worse on textured phone (false carve 0.013 to 0.027).

## Other outline models (none of these was used to pick settings)
Noisy cameras throughout. `hull_noisy` is carve.py's usual setting (8% of views may disagree). "grown 2 px" and
"shrunk 2 px" are new carves from the true outlines made 2 px fatter or thinner, a stand-in for a cut-out that
is a little wrong.

| case | outline model | outline: overlap, recall, false carve | shadow carve: overlap, recall, false carve |
|---|---|---|---|
| cup__plain__phone | hull_noisy | 0.239, 0.00, 0.002 | 0.341, 0.41, 0.010 |
| pocket_box__plain__phone | hull_noisy | 0.711, 0.00, 0.001 | 0.799, 0.54, 0.012 |
| block__plain__phone | hull_noisy | 0.854, 0.00, 0.001 | unchanged |
| cylinder__plain__phone | hull_noisy | 0.935, 0.00, 0.001 | unchanged |
| cup__plain__phone | grown 2 px | 0.237, 0.00, 0.002 | 0.334, 0.40, 0.011 |
| pocket_box__plain__phone | grown 2 px | 0.731, 0.00, 0.000 | 0.821, 0.56, 0.014 |
| block__plain__phone | grown 2 px | 0.876, 0.00, 0.000 | unchanged |
| cup__plain__phone | shrunk 2 px | 0.179, 0.01, 0.281 | 0.250, 0.39, 0.281 |
| pocket_box__plain__phone | shrunk 2 px | 0.739, 0.10, 0.074 | 0.817, 0.59, 0.088 |
| block__plain__phone | shrunk 2 px | 0.888, 0.36, 0.077 | unchanged |

The gain does not depend on the strict hull. On a fat outer bound the cup's false carve goes 0.002 to about
0.010: on a model that really is an outer bound, shadow carving cuts about 1% of the true cup. The report's
"0.078 to 0.079" hides this because the strict hull had already cut that part.

## Wrong lamp direction
The found direction turned sideways on purpose (`lamp=5`, `lamp=10` degrees round the upright axis):

| case | lamp off truth | overlap, recall, false carve |
|---|---|---|
| cup__plain__phone | 0.3 (as found) | 0.319, 0.38, 0.079 |
| | 2.6 | 0.317, 0.38, 0.079 |
| | 5.3 | 0.314, 0.37, 0.078 |
| pocket_box__plain__phone | 0.7 (as found) | 0.867, 0.56, 0.022 |
| | 2.0 | 0.879, 0.57, 0.011 |
| | 4.7 | 0.874, 0.57, 0.017 |

Not sensitive to 5 degrees. The pocket box's tunnel comes and goes with the lamp direction (0.011 to 0.022), so
it is a chance effect at one wall, not a steady cost.

## The dark threshold: the one setting that matters (new finding)
`margin` (default 0.15): a pixel is dark below "unlit level + margin x lamp strength".

| case | margin 0.05 | margin 0.15 (default) | margin 0.30 |
|---|---|---|---|
| cup__plain__phone | 0.312, 0.36, 0.078 | 0.319, 0.38, 0.079 | 0.341, 0.45, 0.081 |
| pocket_box__plain__phone | 0.867, 0.51, 0.008 | 0.867, 0.56, 0.022 | 0.811, 0.63, **0.100** |
| pocket_box__textured__clean | 0.868, 0.50, 0.010 | 0.876, 0.56, 0.017 | not run |
| pocket_box__textured__phone | 0.863, 0.51, 0.014 | 0.862, 0.56, 0.027 | not run |
| mug__plain__phone | 0.348, 0.37, 0.072 | 0.356, 0.40, 0.073 | not run |
| cup__textured__clean | 0.308, 0.36, 0.089 | 0.316, 0.39, 0.090 | not run |
| plate_hole__plain__phone | 0.824, 0.08, 0.013 | 0.824, 0.09, 0.013 | not run |
| block__plain__phone | unchanged | unchanged | unchanged (0.1 cm3 removed) |
| cylinder__plain__phone | not run | unchanged | unchanged |

(overlap, cavity recall, false carve; the outline's false carve is 0.078 cup, 0.008 / 0.010 / 0.013 pocket box,
0.071 mug.)
- Twice the margin removes 10% of the true pocket box and the overlap gain halves (0.776 to 0.811, not 0.867).
  The report did not say the result is this sensitive on that side.
- A third of the margin removes the tunnel in all three pocket box cases (false carve back at the outline's
  level) for 0.05 less cavity recall; cup and mug lose about 0.01 overlap. So the report's "still open" tunnel
  is a threshold effect. I did not change the default: picking it from these runs would be tuning on truth.
  A real lamp and a real camera's tone curve will not give the render's clean "unlit level", so on real video
  this threshold is the first thing to go wrong, and too high is the harmful side.

## Bounced light (the report reasoned "fails safe"; now measured, crudely)
`review_bounce.py` renders the cup again with the bench's `render.INSIDE` changed (light a point gets from
directions the object itself blocks; the bench uses 0.12). 1.0 means a hollow is as bright as open shade; 2.5 is
a crude stand-in for a pale cup whose lit wall lights the shaded one. Left and right halves of
`/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/shading/review/inside_compare.png` show 0.12 and 1.0.

| cup__plain__phone, noisy cameras | overlap, recall, false carve |
|---|---|
| outline | 0.227, 0.00, 0.078 |
| inside 0.12 (the bench) | 0.319, 0.38, 0.079 |
| inside 1.0 | 0.301, 0.33, 0.078 |
| inside 2.5 | 0.227, 0.00, 0.078 (0.0 cm3 removed) |

It does fail safe here: less is carved, nothing wrong is carved. This is not a real inter-reflection render, only
a brighter hollow, and only the cup was tried.

## What does not hold, or is weaker than it reads
- "56% of the pocket box's pocket" comes with the tunnel, and both hang on `margin`. The safe reading is about
  50% with no extra false carve (margin 0.05).
- "leaves shapes without a dark hollow untouched": true on every control I ran, with every outline model and
  margin up to 0.30. But the lump's 15 mm dent and the bowl also get nothing, so "untouched" includes hollows
  the method cannot see.
- The method needs a single lamp with a shadow edge on the page, a hollow darker than the shaded outside faces,
  and outlines good enough for the hull. All as the report says. None of it has met a real frame.
- Result-to-truth 95% gets worse on cup and mug in every run (about 13 to 15.6 mm): the new floor of the wedge
  is far from any true surface. The report says this plainly.

## Not run by me
- `relief.py`, `flatten.py`, `detect.py`, `combine.py`, `multilamp.py`, `wavy.py`, `shadow_ideal.py`: not re-run.
  Their rows in `results.jsonl` match the report; the three-lamp numbers, the wavy block numbers and the
  detector's precision and recall were not checked against a fresh run.
- True cameras (the ceiling rows) were not re-run.
- Outlines cut from frames, the real page finder, real video, two lamps at once, a lower or higher lamp.

## Mistakes of my own while reviewing
- My first `hull_noisy` runs used true cameras by a parsing slip in `review_run.py`. Fixed, rows dropped, run
  again; the table above is the noisy camera run. (With true cameras the cup gave 0.337, 0.39, 0.008.)
- No code of the track was changed. No bug was found that needed a fix.

## Files
- `review_run.py`, `review_stress.py`, `review_bounce.py` in this folder.
- Meshes and rows: `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/shading/review/`
  (`rows.jsonl`, `stress_rows.jsonl`, `*.npz`; bounce cases under `extra/cases/`).

## Commands
From this folder with `OMP_NUM_THREADS=2`, `R=/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/shading/review`:

    python3 review_run.py cup__plain__phone pocket_box__plain__phone block__plain__phone cylinder__plain__phone bracket__plain__phone mug__textured__clean lump__plain__phone cup__glossy__clean cup__textured__phone pocket_box__textured__phone lump__glossy__clean cup__plain__clean
    python3 review_run.py cup__plain__phone:hull_noisy pocket_box__plain__phone:hull_noisy block__plain__phone:hull_noisy cylinder__plain__phone:hull_noisy
    python3 review_stress.py cup__plain__phone pocket_box__plain__phone block__plain__phone grow=2      # also grow=-2
    python3 review_stress.py cup__plain__phone pocket_box__plain__phone lamp=5                           # also lamp=10
    python3 review_stress.py cup__plain__phone pocket_box__plain__phone block__plain__phone cylinder__plain__phone margin=0.3
    python3 review_stress.py cup__plain__phone pocket_box__plain__phone mug__plain__phone pocket_box__textured__clean pocket_box__textured__phone plate_hole__plain__phone block__plain__phone cup__textured__clean margin=0.05
    python3 review_stress.py cup__plain__phone pocket_box__plain__phone mug__plain__phone near=2.5
    SCAN_DEPTH_DATA=$R/extra python3 review_bounce.py cup plain phone 1.0 2.5
    SCAN_DEPTH_DATA=$R/extra python3 review_run.py $R/extra/cases/cup__plain__phone__inside100 $R/extra/cases/cup__plain__phone__inside250
