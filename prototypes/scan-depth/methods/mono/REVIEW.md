# Review of track "mono" (skeptic's re-run, 2027-01-01)

Verdict: the table holds. Every number I re-made matches the report to the last printed digit. No truth leak
found in the method's path. No bug found, so no code was changed; `review.py` was added. Three things in the
report read rosier than the data: see "Where the report is too kind".

## What I ran
`review.py` (this folder): runs the network again on the 36 used frames, fits, fuses and scores with
`bench/score.py`, with its own cache folder (`DATA/mono_review/`). It reads `DATA/mono/` only to compare the cached
network output with the fresh one (difference: exactly 0 in all 9 cases). The baseline hull was scored again too,
not read from `baseline.json` (same numbers).

    export OMP_NUM_THREADS=2
    python3 review.py noisy=1 block__textured__clean cylinder__textured__clean cup__plain__phone bracket__plain__phone \
        block__plain__phone cylinder__plain__phone lump__plain__phone pocket_box__textured__clean plate_hole__plain__phone
    python3 review.py noisy=0 block__textured__clean cylinder__textured__clean lump__plain__phone cup__textured__clean
    python3 review.py noisy=1 swap=6 net=0 block__textured__clean cup__plain__phone cylinder__textured__clean pocket_box__textured__clean
    python3 depth_error.py CASE tol=3,2,1 step=6 noisy=1      # cup clean, pocket_box clean, bowl phone

## My numbers (baseline > mono, careful in brackets; all from hull files carved from TRUE outlines)
| case | cameras | overlap | cavity recall | false carve | result to truth med / 95% |
|---|---|---|---|---|---|
| block clean | noisy | 0.934 > 0.967 (0.956) | 0.07 > 0.73 (0.46) | 0.011 > 0.017 (0.011) | 0.20 / 4.38 > 0.20 / 1.01 |
| cylinder clean | noisy | 0.945 > 0.973 (0.968) | 0.04 > 1.00 (0.67) | 0.020 > 0.027 (0.020) | 0.26 / 3.52 > 0.33 / 0.64 |
| block phone | noisy | 0.938 > 0.968 (0.951) | 0.07 > 0.69 (0.31) | 0.007 > 0.014 (0.007) | 0.12 / 4.31 > 0.13 / 1.53 |
| cylinder phone | noisy | 0.946 > 0.965 (0.958) | 0.08 > 0.82 (0.43) | 0.021 > 0.028 (0.021) | 0.27 / 3.42 > 0.37 / 0.99 |
| cup phone | noisy | 0.227 > 0.564 (0.516) | 0.00 > 0.81 (0.74) | 0.078 > 0.113 (0.079) | 0.27 / 13.37 > 0.58 / 6.16 |
| bracket phone (35 views) | noisy | 0.820 > 0.861 (0.826) | 0.04 > 0.41 (0.09) | 0.015 > 0.035 (0.016) | 0.25 / 6.39 > 0.28 / 3.59 |
| lump phone | noisy | 0.962 > 0.945 (0.960) | 0.07 > 0.92 (0.09) | 0.021 > 0.054 (0.022) | 0.27 / 0.69 > 0.42 / 3.40 |
| pocket_box clean | noisy | 0.777 > 0.802 (0.861) | 0.01 > 0.94 (0.86) | 0.010 > 0.185 (0.107) | 0.25 / 5.37 > 0.45 / 8.11 |
| plate_hole phone | noisy | 0.820 > 0.912 (0.864) | 0.05 > 0.65 (0.34) | 0.013 > 0.020 (0.013) | 0.17 / 5.23 > 0.17 / 1.69 |
| block clean | true | 0.938 > 0.977 (0.961) | 0.02 > 0.70 (0.42) | 0.003 > 0.004 (0.003) | 0.11 / 4.32 > 0.10 / 1.08 |
| cylinder clean | true | 0.958 > 0.985 (0.980) | 0.02 > 1.00 (0.66) | 0.007 > 0.015 (0.007) | 0.10 / 3.54 > 0.19 / 0.38 |
| lump phone | true | 0.975 > 0.956 (0.976) | 0.03 > 0.89 (0.18) | 0.007 > 0.042 (0.009) | 0.09 / 0.30 > 0.21 / 3.50 |
| cup clean | true | 0.240 > 0.731 (0.724) | 0.00 > 0.97 (0.93) | 0.025 > 0.197 (0.121) | 0.09 / 12.84 > 0.21 / 1.76 |

All 26 result meshes are closed. These 13 rows are the same as the report's rows.

## Wrong-picture control (new)
Each frame was given the depth picture of the frame 6 places on in its ring (90 degrees round). If the score
stayed, the gain would come from the fusion rules and not from the depth. Noisy cameras, "mono" setting:

| case | right pictures | wrong pictures |
|---|---|---|
| block clean | overlap 0.967, false carve 0.017 | 0.573, 0.425 (17 of 36 frames dropped by the scale rule) |
| pocket_box clean | 0.802, 0.185 | 0.706, 0.246 (15 dropped) |
| cup phone | 0.564, 0.113 | 0.553, 0.115 |
| cylinder clean | 0.973, 0.027 | 0.972, 0.028 |

So on shapes that look different from different sides the depth picture carries the result. Cup and cylinder look
the same from every side of a ring, so the control says nothing there (as expected, not a fault).

## Truth leaks: none found
- Read `mono.py`, `fuse.py`, `run_all.py`. `depth_true`, masks and `truth.npz` are read only by `depth_error.py`,
  `look_depth.py`, `pictures.py` (diagnosis) and by the scorer.
- Every `Case` call in the fit and fusion passes the `noisy` flag; the crop box always comes from the noisy cameras
  and the noisy hull.
- The start hull is carved from the TRUE outlines, and K and dist are exact. The report says both. This is the
  big open condition: no run here has a real cutout behind it.
- The baseline used for "noisy" is `hull_noisy_strict`, the strongest of the two noisy baselines on overlap
  (`hull_noisy` is lower on every case except the three hollow shapes, where the two are within 0.015), so the
  comparison is not flattered by the choice of baseline.

## Where the report is too kind
1. **"3 to 8 mm off inside hollows" leaves out the bowl.** `depth_error.py bowl__plain__phone noisy=1`: median
   error inside the hollow 21.5 mm (bias -21.5, 90% 39 mm; middle and high ring bias -30 and -27 mm), on an object
   32 mm high. That is the fit collapse the report describes further down; the bowl's table row exists only because
   15 to 21 of 36 frames are thrown away by the 0.3 rule. With noisy cameras I get 4.8 mm (cup clean) and 5.7 mm
   (pocket box clean) at the median, 10 and 19 mm at 90%, with a bias per ring from -7.4 to +7.0 mm.
2. **The "careful" brackets hide its cavity recall.** The report's table shows careful's overlap and false carve
   only. Its cavity recall is 0.09 on bracket, 0.09 to 0.18 on lump, 0.31 to 0.46 on block, 0.34 on plate_hole.
   So careful is safe mostly because it does little outside deep hollows. There is no setting that is both safe
   and finds the shallow things.
3. **No held-out shape.** The fusion settings, the 3, 2, 1 mm rule and the 0.3 drop rule were chosen by scoring
   these same cases against truth (cup clean and bowl mostly). They are one setting for all shapes, not per shape,
   but the table is a fit to the bench, not a test.

Smaller:
- "clean" rows are the textured look and "phone" rows the plain look, so clean against phone also changes the
  surface. The table header does not say so.
- "finds ... on every bench shape": on the bracket the recall is 0.38 to 0.51, and the lump gets worse on phone
  frames (0.962 > 0.945 noisy, 0.975 > 0.956 true). The report says both lower down.
- Result-to-truth 95% gets worse on pocket_box (5.4 > 8.1 mm) and lump (0.7 > 3.4 mm). In the table, not in the summary.

## Pictures
Opened `cup_clean_true.png`, `pocket_box_clean_true.png`, `lump_phone_noisy.png`, `bowl_phone_noisy.png`. They
agree with the table and with the report's words: cup floor punched through in a ring with a cone left in the
middle, pocket about 8 mm too deep and ragged, lump dent carved too deep, bowl with a hump left on the floor.
None of these is a model one would print as it is.

## Not run by me
- mug, bowl, relief_block and the clean bracket, plate_hole, lump fusions; the other 67 of the 80 runs.
- The network on the 36 odd frames (not used by the table).
- `tune.py`, `coefs.py`, the "what failed" list, the 72 against 36 frames claim, the page-anchor numbers.
- Anything with real cutouts or real video.
