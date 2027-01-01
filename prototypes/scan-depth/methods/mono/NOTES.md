# Track "mono": single-picture depth, tied to the hull, fused into the hull

Throwaway prototype. What it is meant to learn: can the app's depth model (Depth Anything V2 Small, one picture at a
time) take out of the outline hull what outlines cannot see (hollows, pockets, inner corners), measured on the bench.

Every run here starts from a bench hull file (`hull.npz` or `hull_noisy_strict.npz`). Those are carved from the TRUE
outlines, so all numbers below have true outlines behind them. "true" runs also use the true cameras (a ceiling).
"noisy" runs use only the noisy cameras, K, dist and the frames, plus that hull.

Files: `mono.py` (network, crop, per-frame fit), `fuse.py` (fusion and score of one case), `depth_error.py`
(per-frame depth error against depth_true), `tune.py` (settings), `run_depth.py` (network on all frames, cached),
`run_all.py` (the table), `pictures.py` (cross-sections), `look_depth.py` (one frame's depth pictures).
Data and caches: `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/mono/`.

The machine was shared with many other jobs all night (load 10 to 18 on 4 cores), so times below are 3 to 5 times
what they would be alone: the network took 2 to 3 s a frame, a fusion and score of one case 2 to 4 minutes.

## Log

### 1. Per-frame depth error (cup, textured clean, true cameras, crop 1.15 x the hull's box, 518 px)
Error = aligned depth minus depth_true on object pixels, mm: bias, median |e|, 90% |e|. "hollow": pixels where the
true surface is more than 3 mm behind the hull. "hull right": within 1 mm of it.

| fit | all | hollow | hull right | median per ring (20, 45, 65 degrees down) |
|---|---|---|---|---|
| scale + shift on the page only | -2.90 9.57 18.64 | +8.80 9.17 18.15 | -8.14 9.87 18.85 | 7.2 11.8 9.6 |
| scale + shift, page and hull rim, half each | -0.98 4.20 18.45 | +11.89 11.92 23.15 | -2.41 2.58 12.47 | 1.3 2.6 14.4 |
| scale + shift on hull pixels only | +0.40 2.41 23.00 | +13.74 13.77 33.62 | -0.19 1.02 7.50 | 1.1 0.9 14.2 |
| the same + tilt across the picture (6 numbers) | +0.28 0.75 6.30 | +2.10 3.75 9.37 | +0.15 0.41 1.47 | 0.45 0.66 1.50 |
| tilt, hull with 10% page | +0.24 0.78 5.75 | +2.21 3.46 9.10 | +0.08 0.45 1.62 | 0.44 0.65 1.64 |
| tilt, page and hull half each | +0.38 1.71 15.78 | +6.47 6.97 25.80 | -0.16 0.90 3.56 | 1.4 1.6 1.9 |
| tilt + a squared term, hull only | +0.04 0.74 6.24 | -0.49 2.94 14.35 | +0.08 0.42 1.83 | 0.50 0.54 1.46 |

What this says:
- The page is a bad anchor. The network does not put page and object on one scale (as the earlier trials found:
  good for shape, poor for size). Fitting on the page alone is 10 mm off on the object.
- The hull is a good anchor: fit on hull pixels near the outline, then on all hull pixels the depth agrees with
  (3 mm), so a hollow drops out of the fit by itself.
- Scale and shift are not enough. Looking down into the cup (high ring) the error was 14 mm. Letting scale and shift
  each tilt across the picture (1/z = a*inv + b, with a and b planes in picture x, y) brings the high ring to 1.5 mm
  and the hollow from 13.8 to 3.75 mm (median), 9.4 mm at 90%.
- A squared term does not help (median a little better, 90% worse). Not used.
- So the depth is about 0.4 mm right where the hull is right and 3 to 4 mm right inside a hollow 84 mm deep, with
  a bias of +2 mm (too deep). Good enough for hollows and pockets, not for 1 to 2 mm relief.

The same on two more shapes (12 frames each), and the agreement limit tightened from 3 mm to 3, 2, 1 mm over the
rounds of the fit (`tol`):

| case | tol | all | hollow (or cap) | hull right |
|---|---|---|---|---|
| pocket_box | 3 | -0.32 1.12 13.14 | -1.50 6.91 23.79 | -0.13 0.38 1.83 |
| pocket_box | 3,2,1 | -0.22 0.93 12.25 | -0.67 6.45 19.79 | -0.11 0.35 1.67 |
| block (its "hollow" is the cap the hull leaves on the flat top) | 3 | -1.17 1.29 4.92 | -3.51 3.51 9.84 | -0.20 0.36 1.93 |
| block | 3,2,1 | -0.77 0.88 4.16 | -2.30 2.30 8.86 | -0.19 0.35 1.57 |
| cup | 3,2,1 | +0.25 0.75 6.67 | +1.75 3.27 9.72 | +0.12 0.42 1.85 |

- With 3 mm the fit was pulled towards the hull's cap on flat tops. 3, 2, 1 is kept.
- The pocket box is the bad case: 6.5 mm median error inside the pockets. Looking at frames 56 and 62 the
  network puts the floor of the 25 mm pocket about 7 mm too deep in every view (pictures from `look_depth.py`).
  Because every view pushes the flat floor down along its own ray, the views still agree with each other on a
  flat floor that is too deep. So fusing more views cannot remove this error; only something that measures
  (matching texture between views, or shading) can.

### 2. Fusion
Rule (`fuse.decide`): for each voxel of the hull and each view, s = depth seen at its pixel minus its own depth.
Views with s < -trunc say nothing (the voxel is hidden behind what they see). The voxel is air when more than `frac`
of the views with a say have s > margin, and at least kmin views have a say. Pixels next to a depth jump (more than
8 mm within 5 px of the 518 px crop) are not used; depth is clamped between the hull and the page.
Settings are written trunc:margin:kmin:frac. 36 of the 72 frames (every second), textured clean, true cameras.

| case | setting | overlap | cavity recall | false carve | extra | to truth med / 95 / 99 | from truth |
|---|---|---|---|---|---|---|---|
| cup | baseline hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00 |
| cup | first try (mean of clipped s, margin 2) | 0.674 | 0.91 | 0.144 | 0.270 | 0.17 / 4.10 / 7.03 | 0.17 / 3.89 / 6.00 |
| cup | 6:0:4:0.5 | 0.733 | 0.95 | 0.154 | 0.154 | 0.22 / 2.43 / 4.14 | 0.23 / 3.51 / 5.20 |
| cup | 3:0:4:0.5 | 0.603 | 0.95 | 0.308 | 0.148 | 0.32 / 2.70 / 4.79 | 0.33 / 3.68 / 5.06 |
| cup | 3:1:4:0.5 | 0.667 | 0.95 | 0.223 | 0.166 | 0.17 / 2.85 / 5.12 | 0.17 / 3.84 / 5.10 |
| cup | 3:0:4:0.65 | 0.664 | 0.94 | 0.223 | 0.169 | 0.24 / 2.87 / 5.20 | 0.24 / 3.75 / 5.16 |
| cup | 3:0:8:0.5 | 0.422 | 0.67 | 0.154 | 1.004 | 0.29 / 15.03 / 20.23 | 0.31 / 6.00 / 6.00 |
| cup | 6:1:4:0.65 | 0.694 | 0.90 | 0.089 | 0.312 | 0.17 / 3.12 / 5.70 | 0.20 / 3.90 / 5.65 |
| cup | 6:0:4:0.5 after fitting every frame again to the first fused model | 0.695 | 0.93 | 0.163 | 0.204 | 0.28 / 2.51 / 4.26 | 0.31 / 4.30 / 11.27 |
| block | baseline hull | 0.938 | 0.02 | 0.003 | 0.063 | 0.11 / 4.32 / 6.34 | 0.11 / 4.02 / 6.01 |
| block | 6:0:4:0.5 | 0.977 | 0.69 | 0.004 | 0.020 | 0.09 / 1.49 / 1.64 | 0.09 / 1.49 / 1.63 |
| block | 6:1:4:0.5 | 0.961 | 0.42 | 0.003 | 0.038 | 0.10 / 2.19 / 2.32 | 0.10 / 2.19 / 2.31 |
| block | 6:2:4:0.5 | 0.952 | 0.27 | 0.003 | 0.048 | 0.11 / 2.89 / 3.01 | 0.11 / 2.88 / 3.00 |
| block | 6:1:4:0.65 | 0.952 | 0.26 | 0.003 | 0.048 | 0.11 / 2.96 / 3.21 | 0.11 / 2.95 / 3.20 |
| pocket_box | baseline hull | 0.781 | 0.00 | 0.003 | 0.276 | 0.09 / 5.14 / 12.56 | 0.12 / 15.15 / 20.00 |
| pocket_box | 6:0:4:0.5 | 0.800 | 0.93 | 0.185 | 0.018 | 0.21 / 7.99 / 9.61 | 0.12 / 4.53 / 9.43 |
| pocket_box | 6:1:4:0.5 | 0.814 | 0.90 | 0.163 | 0.029 | 0.17 / 7.93 / 9.60 | 0.11 / 3.68 / 8.96 |
| pocket_box | 6:2:4:0.5 | 0.832 | 0.88 | 0.139 | 0.034 | 0.17 / 7.84 / 9.53 | 0.12 / 3.24 / 8.54 |
| pocket_box | 6:1:4:0.65 | 0.861 | 0.86 | 0.106 | 0.039 | 0.16 / 7.61 / 9.49 | 0.11 / 2.77 / 7.05 |

(These rows were made with tol 3; the table at the end uses tol 3, 2, 1.)

- trunc 3 mm is worse than 6 on the cup (false carve 0.31 against 0.15). With a 4 mm wall the views that look at
  the wall's outside are what protects it from the views that look in; a short trunc silences them.
- kmin 8 of 36 leaves the cup's lower part uncarved: only the 12 high views see the floor.
- Fitting each frame again to the fused model (all pixels, the hollow too) made things worse, not better: it only
  feeds the fused model's own error back in.
- No setting is best everywhere: margin 0 is best on the block's cap, margin 1 with frac 0.65 on the pocket box.
  Two settings are carried into the table: "mono" = 6:0:4:0.5 (the plain median) and "careful" = 6:1:4:0.65.
- The control gets better, not worse: the cap on the block's flat top goes from up to 6 mm to 1.5 mm, and the
  solid loses nothing (false carve 0.003 to 0.004).

### 3. Why the bowl was poor, a fix that failed and one that worked
Per-frame depth error on the bowl (textured clean, true cameras, 12 frames): hollow bias -10 mm in the low ring,
-3 in the middle ring and -27 mm in the high ring (the hollow is only 27 mm deep: the high ring saw no hollow at
all). Printing each frame's fitted numbers (`coefs.py`) shows why: the scale `a` (inverse depth per unit of the
network's number) is 0.10 to 0.17 in the low ring and about -0.01 to -0.02 in most middle and high frames. From
above, nearly all the hull a view sees is the flat lid over the bowl. The fit can agree with that lid everywhere by
setting a to 0 and letting the tilt terms make the plane. The network is switched off.

- Tried: fit on the rim band only, 12 or 25 px wide, no "agree" step. Worse on the bowl (-18 and -28 mm): the band
  is lid too, the bowl's rim is only 5 mm wide. On the block the rim band alone was better (cap bias -0.4 against
  -2.3 mm), on the cup noisier (hull-right 1.3 against 0.4 mm). Not adopted.
- Tried ("steady=fix"): take the case's usual scale (upper quarter point over the frames) and fit the collapsed
  frames again with that scale given. FAILED badly: the bowl was carved away (overlap 0.134, false carve 0.87).
  The scale is not the same in every frame. With the best straight line to the TRUE depth, the bowl's scale is
  0.12 in the low ring, 0.075 in the middle ring and 0.052 in the high ring. So a scale cannot be borrowed from
  other rings. (On the cup the fitted scale runs 0.11 to 0.14 low, 0.096 to 0.100 middle, 0.09 to 0.105 high.)
- Adopted ("steady=drop"): a frame whose fitted scale is under 0.3 of the case's usual one is not used at all.
  Bowl, textured clean, true cameras: 15 of 36 frames dropped, overlap 0.551 to 0.673, result-to-truth 95%
  14.3 to 3.3 mm. Careful setting: 0.219 to 0.577 with false carve 0.027.
  In the full set only the bowl cases drop many frames (15 to 21 of 36); one bracket case drops 1; no other case
  drops any, so their results are the same to the last digit.
- Also tried: a depth-jump limit of 3 mm in place of 8 (drops surfaces seen at a flatter angle). Bowl 0.541
  (was 0.551), pocket box 0.831 (was 0.812), cup 0.692 (was 0.731). No clear gain, left at 8.
- Also tried on the bowl (jump limit 3): frac 0.4 in place of 0.5 gives 0.656 but false carve 0.21.

### 4. Depth error with noisy cameras and phone frames (12 frames each; bias, median |e|, 90% |e| in mm)
| case | cameras | all | hollow | hull right |
|---|---|---|---|---|
| cup textured clean | true | +0.25 0.75 6.67 | +1.75 3.27 9.72 | +0.12 0.42 1.85 |
| cup textured clean | noisy | +1.10 1.59 7.01 | +2.83 4.78 9.98 | +0.37 0.67 2.12 |
| cup plain phone | true | -0.06 0.99 7.57 | -1.76 4.37 11.06 | +0.05 0.50 2.82 |
| cup plain phone | noisy | +0.44 1.38 9.91 | -2.87 5.67 14.09 | +0.47 0.74 2.87 |
| block plain phone | noisy | -0.82 1.16 4.47 | -3.08 3.09 9.56 (the cap) | -0.14 0.64 1.80 |
| pocket_box plain phone | noisy | -0.73 1.50 10.97 | -1.39 4.83 16.72 | -0.17 0.80 2.23 |

With noisy cameras the "true" depth is still measured from the true camera, so 1 to 2 mm of this is the camera.
Plain colour, blur and noise cost about 1 mm in the hollow. The network does not need the texture.

### 5. More views do not help
All 72 frames in place of 36 (kmin 8), true cameras:

| case | 36 frames: overlap, false carve, result to truth 95% | 72 frames |
|---|---|---|
| cup textured clean | 0.731, 0.197, 1.76 | 0.734, 0.195, 1.68 |
| pocket_box plain phone | 0.886, 0.091, 6.55 | 0.893, 0.085, 5.71 |

The error left is mostly the network's own, the same in every view, not noise that averages out.

## Final table
36 of the 72 frames of each case, fit "hull" with tilt, tol 3, 2, 1, depth-jump limit 8 mm, collapsed frames
dropped (section 3). "mono" = median rule 6:0:4:0.5, "mono_careful" = 6:1:4:0.65. Scored by `bench/score.py`.
Rows "hull" and "hull_noisy_strict" are the bench baseline (`baseline.json`) that each run started from.
Cameras "true": true cameras and `hull.npz`, a ceiling. Cameras "noisy": noisy cameras and `hull_noisy_strict.npz`.
Every run has the TRUE outlines behind it (the hull files), and K and dist are exact.
Distances: median / 95% in mm. All 80 runs were made; every result mesh is closed.

| shape | capture | cameras | run | overlap | cavity recall | false carve | result to truth med / 95% | truth to result med / 95% |
|---|---|---|---|---|---|---|---|---|
| block | textured clean | true | hull | 0.938 | 0.02 | 0.003 | 0.11 / 4.32 | 0.11 / 4.02 |
| block | textured clean | true | **mono** | 0.977 | 0.70 | 0.004 | 0.10 / 1.08 | 0.10 / 1.08 |
| block | textured clean | true | **mono_careful** | 0.961 | 0.42 | 0.003 | 0.11 / 2.37 | 0.11 / 2.36 |
| cylinder | textured clean | true | hull | 0.958 | 0.02 | 0.007 | 0.10 / 3.54 | 0.10 / 3.41 |
| cylinder | textured clean | true | **mono** | 0.985 | 1.00 | 0.015 | 0.19 / 0.38 | 0.19 / 0.40 |
| cylinder | textured clean | true | **mono_careful** | 0.980 | 0.66 | 0.007 | 0.10 / 1.20 | 0.10 / 1.18 |
| cup | textured clean | true | hull | 0.240 | 0.00 | 0.025 | 0.09 / 12.84 | 0.17 / 6.00 |
| cup | textured clean | true | **mono** | 0.731 | 0.97 | 0.197 | 0.21 / 1.76 | 0.23 / 5.15 |
| cup | textured clean | true | **mono_careful** | 0.724 | 0.93 | 0.121 | 0.17 / 2.26 | 0.21 / 3.76 |
| mug | textured clean | true | hull | 0.267 | 0.00 | 0.022 | 0.09 / 10.79 | 0.16 / 6.00 |
| mug | textured clean | true | **mono** | 0.711 | 0.95 | 0.198 | 0.26 / 2.39 | 0.27 / 2.85 |
| mug | textured clean | true | **mono_careful** | 0.732 | 0.91 | 0.094 | 0.15 / 2.76 | 0.15 / 3.30 |
| bowl | textured clean | true | hull | 0.213 | 0.00 | 0.016 | 0.10 / 32.00 | 0.15 / 5.00 |
| bowl | textured clean | true | **mono** | 0.673 | 0.92 | 0.129 | 0.35 / 3.29 | 0.18 / 2.12 |
| bowl | textured clean | true | **mono_careful** | 0.577 | 0.81 | 0.027 | 0.14 / 5.04 | 0.14 / 3.98 |
| bracket | textured clean | true | hull | 0.823 | 0.01 | 0.006 | 0.18 / 6.45 | 0.19 / 6.08 |
| bracket | textured clean | true | **mono** | 0.884 | 0.45 | 0.016 | 0.16 / 3.22 | 0.18 / 3.08 |
| bracket | textured clean | true | **mono_careful** | 0.842 | 0.14 | 0.006 | 0.17 / 5.23 | 0.19 / 5.14 |
| plate_hole | textured clean | true | hull | 0.817 | 0.02 | 0.006 | 0.14 / 5.34 | 0.13 / 4.63 |
| plate_hole | textured clean | true | **mono** | 0.905 | 0.57 | 0.008 | 0.13 / 1.89 | 0.13 / 1.87 |
| plate_hole | textured clean | true | **mono_careful** | 0.860 | 0.29 | 0.006 | 0.13 / 2.92 | 0.13 / 2.90 |
| pocket_box | textured clean | true | hull | 0.781 | 0.00 | 0.003 | 0.09 / 5.14 | 0.12 / 15.15 |
| pocket_box | textured clean | true | **mono** | 0.812 | 0.93 | 0.173 | 0.20 / 8.01 | 0.12 / 4.40 |
| pocket_box | textured clean | true | **mono_careful** | 0.867 | 0.87 | 0.100 | 0.15 / 7.33 | 0.11 / 2.57 |
| relief_block | textured clean | true | hull | 0.922 | 0.02 | 0.002 | 0.15 / 4.89 | 0.17 / 4.91 |
| relief_block | textured clean | true | **mono** | 0.972 | 0.70 | 0.004 | 0.11 / 1.26 | 0.13 / 1.57 |
| relief_block | textured clean | true | **mono_careful** | 0.952 | 0.43 | 0.002 | 0.15 / 2.39 | 0.17 / 2.60 |
| lump | textured clean | true | hull | 0.975 | 0.03 | 0.007 | 0.09 / 0.35 | 0.09 / 1.13 |
| lump | textured clean | true | **mono** | 0.976 | 0.65 | 0.017 | 0.17 / 0.90 | 0.17 / 1.02 |
| lump | textured clean | true | **mono_careful** | 0.977 | 0.18 | 0.007 | 0.09 / 0.68 | 0.09 / 0.97 |
| block | textured clean | noisy | hull_noisy_strict | 0.934 | 0.07 | 0.011 | 0.20 / 4.38 | 0.20 / 4.02 |
| block | textured clean | noisy | **mono** | 0.967 | 0.73 | 0.017 | 0.20 / 1.01 | 0.21 / 1.00 |
| block | textured clean | noisy | **mono_careful** | 0.956 | 0.46 | 0.011 | 0.20 / 2.29 | 0.20 / 2.29 |
| cylinder | textured clean | noisy | hull_noisy_strict | 0.945 | 0.04 | 0.020 | 0.26 / 3.52 | 0.26 / 3.39 |
| cylinder | textured clean | noisy | **mono** | 0.973 | 1.00 | 0.027 | 0.33 / 0.64 | 0.33 / 0.67 |
| cylinder | textured clean | noisy | **mono_careful** | 0.968 | 0.67 | 0.020 | 0.26 / 1.34 | 0.26 / 1.32 |
| cup | textured clean | noisy | hull_noisy_strict | 0.225 | 0.00 | 0.089 | 0.28 / 13.03 | 0.74 / 6.00 |
| cup | textured clean | noisy | **mono** | 0.660 | 0.93 | 0.203 | 0.45 / 2.67 | 0.47 / 3.57 |
| cup | textured clean | noisy | **mono_careful** | 0.625 | 0.88 | 0.150 | 0.57 / 3.29 | 0.63 / 3.81 |
| mug | textured clean | noisy | hull_noisy_strict | 0.251 | 0.00 | 0.081 | 0.29 / 11.35 | 0.56 / 6.00 |
| mug | textured clean | noisy | **mono** | 0.651 | 0.95 | 0.258 | 0.53 / 2.55 | 0.52 / 2.42 |
| mug | textured clean | noisy | **mono_careful** | 0.681 | 0.91 | 0.148 | 0.43 / 2.82 | 0.42 / 2.74 |
| bowl | textured clean | noisy | hull_noisy_strict | 0.204 | 0.01 | 0.060 | 0.35 / 32.20 | 0.45 / 4.91 |
| bowl | textured clean | noisy | **mono** | 0.662 | 0.97 | 0.255 | 0.43 / 2.39 | 0.38 / 2.06 |
| bowl | textured clean | noisy | **mono_careful** | 0.634 | 0.88 | 0.083 | 0.40 / 4.28 | 0.37 / 3.50 |
| bracket | textured clean | noisy | hull_noisy_strict | 0.811 | 0.05 | 0.026 | 0.23 / 6.31 | 0.25 / 5.97 |
| bracket | textured clean | noisy | **mono** | 0.867 | 0.51 | 0.045 | 0.33 / 2.94 | 0.35 / 2.88 |
| bracket | textured clean | noisy | **mono_careful** | 0.835 | 0.20 | 0.026 | 0.23 / 5.02 | 0.25 / 4.87 |
| plate_hole | textured clean | noisy | hull_noisy_strict | 0.818 | 0.09 | 0.018 | 0.21 / 5.20 | 0.21 / 4.45 |
| plate_hole | textured clean | noisy | **mono** | 0.906 | 0.68 | 0.031 | 0.28 / 1.67 | 0.28 / 1.65 |
| plate_hole | textured clean | noisy | **mono_careful** | 0.874 | 0.44 | 0.018 | 0.20 / 2.70 | 0.21 / 2.69 |
| pocket_box | textured clean | noisy | hull_noisy_strict | 0.777 | 0.01 | 0.010 | 0.25 / 5.37 | 0.34 / 15.40 |
| pocket_box | textured clean | noisy | **mono** | 0.802 | 0.94 | 0.185 | 0.45 / 8.11 | 0.36 / 4.64 |
| pocket_box | textured clean | noisy | **mono_careful** | 0.861 | 0.86 | 0.107 | 0.38 / 8.01 | 0.31 / 2.52 |
| relief_block | textured clean | noisy | hull_noisy_strict | 0.917 | 0.05 | 0.010 | 0.20 / 4.90 | 0.24 / 4.88 |
| relief_block | textured clean | noisy | **mono** | 0.963 | 0.72 | 0.015 | 0.17 / 1.18 | 0.21 / 1.42 |
| relief_block | textured clean | noisy | **mono_careful** | 0.948 | 0.47 | 0.010 | 0.20 / 2.32 | 0.24 / 2.45 |
| lump | textured clean | noisy | hull_noisy_strict | 0.962 | 0.05 | 0.020 | 0.24 / 0.73 | 0.25 / 1.00 |
| lump | textured clean | noisy | **mono** | 0.961 | 0.71 | 0.034 | 0.38 / 1.07 | 0.38 / 1.20 |
| lump | textured clean | noisy | **mono_careful** | 0.966 | 0.30 | 0.021 | 0.25 / 0.81 | 0.25 / 1.05 |
| block | plain phone | true | hull | 0.940 | 0.02 | 0.003 | 0.11 / 4.38 | 0.12 / 4.11 |
| block | plain phone | true | **mono** | 0.968 | 0.57 | 0.006 | 0.08 / 1.81 | 0.08 / 1.81 |
| block | plain phone | true | **mono_careful** | 0.954 | 0.28 | 0.003 | 0.11 / 3.21 | 0.11 / 3.18 |
| cylinder | plain phone | true | hull | 0.957 | 0.02 | 0.007 | 0.10 / 3.56 | 0.11 / 3.47 |
| cylinder | plain phone | true | **mono** | 0.977 | 0.80 | 0.015 | 0.22 / 0.92 | 0.22 / 0.92 |
| cylinder | plain phone | true | **mono_careful** | 0.969 | 0.36 | 0.007 | 0.10 / 2.52 | 0.11 / 2.51 |
| cup | plain phone | true | hull | 0.240 | 0.00 | 0.024 | 0.09 / 12.99 | 0.17 / 6.00 |
| cup | plain phone | true | **mono** | 0.596 | 0.81 | 0.054 | 0.26 / 6.26 | 0.29 / 5.08 |
| cup | plain phone | true | **mono_careful** | 0.547 | 0.74 | 0.025 | 0.14 / 7.32 | 0.17 / 5.81 |
| mug | plain phone | true | hull | 0.268 | 0.00 | 0.021 | 0.10 / 10.73 | 0.16 / 6.00 |
| mug | plain phone | true | **mono** | 0.642 | 0.83 | 0.059 | 0.25 / 5.23 | 0.27 / 3.92 |
| mug | plain phone | true | **mono_careful** | 0.589 | 0.75 | 0.022 | 0.14 / 6.51 | 0.16 / 5.39 |
| bowl | plain phone | true | hull | 0.213 | 0.00 | 0.018 | 0.10 / 32.27 | 0.15 / 5.00 |
| bowl | plain phone | true | **mono** | 0.706 | 0.94 | 0.152 | 0.21 / 2.61 | 0.20 / 2.58 |
| bowl | plain phone | true | **mono_careful** | 0.686 | 0.90 | 0.073 | 0.23 / 4.54 | 0.13 / 2.86 |
| bracket | plain phone | true | hull | 0.823 | 0.01 | 0.006 | 0.17 / 6.49 | 0.19 / 6.08 |
| bracket | plain phone | true | **mono** | 0.867 | 0.38 | 0.022 | 0.18 / 3.69 | 0.20 / 3.57 |
| bracket | plain phone | true | **mono_careful** | 0.828 | 0.05 | 0.006 | 0.17 / 6.13 | 0.18 / 5.84 |
| plate_hole | plain phone | true | hull | 0.820 | 0.02 | 0.006 | 0.13 / 5.20 | 0.13 / 4.54 |
| plate_hole | plain phone | true | **mono** | 0.910 | 0.59 | 0.008 | 0.11 / 1.84 | 0.12 / 1.82 |
| plate_hole | plain phone | true | **mono_careful** | 0.860 | 0.28 | 0.006 | 0.12 / 3.05 | 0.13 / 3.03 |
| pocket_box | plain phone | true | hull | 0.778 | 0.01 | 0.003 | 0.13 / 5.30 | 0.18 / 15.29 |
| pocket_box | plain phone | true | **mono** | 0.886 | 0.91 | 0.091 | 0.16 / 6.55 | 0.12 / 2.44 |
| pocket_box | plain phone | true | **mono_careful** | 0.912 | 0.79 | 0.033 | 0.18 / 3.82 | 0.16 / 2.64 |
| relief_block | plain phone | true | hull | 0.923 | 0.02 | 0.002 | 0.15 / 4.85 | 0.17 / 4.85 |
| relief_block | plain phone | true | **mono** | 0.971 | 0.68 | 0.004 | 0.12 / 1.48 | 0.14 / 1.73 |
| relief_block | plain phone | true | **mono_careful** | 0.948 | 0.38 | 0.002 | 0.15 / 2.69 | 0.17 / 2.84 |
| lump | plain phone | true | hull | 0.975 | 0.03 | 0.007 | 0.09 / 0.30 | 0.09 / 1.14 |
| lump | plain phone | true | **mono** | 0.956 | 0.89 | 0.042 | 0.21 / 3.50 | 0.20 / 1.43 |
| lump | plain phone | true | **mono_careful** | 0.976 | 0.18 | 0.009 | 0.09 / 1.84 | 0.09 / 0.92 |
| block | plain phone | noisy | hull_noisy_strict | 0.938 | 0.07 | 0.007 | 0.12 / 4.31 | 0.13 / 3.95 |
| block | plain phone | noisy | **mono** | 0.968 | 0.69 | 0.014 | 0.13 / 1.53 | 0.15 / 1.52 |
| block | plain phone | noisy | **mono_careful** | 0.951 | 0.31 | 0.007 | 0.12 / 2.97 | 0.13 / 2.95 |
| cylinder | plain phone | noisy | hull_noisy_strict | 0.946 | 0.08 | 0.021 | 0.27 / 3.42 | 0.27 / 3.29 |
| cylinder | plain phone | noisy | **mono** | 0.965 | 0.82 | 0.028 | 0.37 / 0.99 | 0.38 / 1.03 |
| cylinder | plain phone | noisy | **mono_careful** | 0.958 | 0.43 | 0.021 | 0.27 / 2.37 | 0.27 / 2.35 |
| cup | plain phone | noisy | hull_noisy_strict | 0.227 | 0.00 | 0.078 | 0.27 / 13.37 | 0.65 / 6.00 |
| cup | plain phone | noisy | **mono** | 0.564 | 0.81 | 0.113 | 0.58 / 6.16 | 0.62 / 4.47 |
| cup | plain phone | noisy | **mono_careful** | 0.516 | 0.74 | 0.079 | 0.51 / 7.56 | 0.63 / 5.34 |
| mug | plain phone | noisy | hull_noisy_strict | 0.255 | 0.00 | 0.071 | 0.25 / 10.80 | 0.54 / 6.00 |
| mug | plain phone | noisy | **mono** | 0.605 | 0.83 | 0.124 | 0.52 / 5.25 | 0.54 / 3.84 |
| mug | plain phone | noisy | **mono_careful** | 0.564 | 0.76 | 0.073 | 0.44 / 6.40 | 0.51 / 4.56 |
| bowl | plain phone | noisy | hull_noisy_strict | 0.205 | 0.01 | 0.059 | 0.34 / 31.90 | 0.47 / 4.89 |
| bowl | plain phone | noisy | **mono** | 0.687 | 0.95 | 0.187 | 0.35 / 2.43 | 0.35 / 2.70 |
| bowl | plain phone | noisy | **mono_careful** | 0.662 | 0.91 | 0.112 | 0.42 / 3.89 | 0.37 / 2.69 |
| bracket | plain phone | noisy | hull_noisy_strict | 0.820 | 0.04 | 0.015 | 0.25 / 6.39 | 0.27 / 5.99 |
| bracket | plain phone | noisy | **mono** | 0.861 | 0.41 | 0.035 | 0.28 / 3.59 | 0.30 / 3.41 |
| bracket | plain phone | noisy | **mono_careful** | 0.826 | 0.09 | 0.016 | 0.25 / 5.98 | 0.27 / 5.81 |
| plate_hole | plain phone | noisy | hull_noisy_strict | 0.820 | 0.05 | 0.013 | 0.17 / 5.23 | 0.17 / 4.48 |
| plate_hole | plain phone | noisy | **mono** | 0.912 | 0.65 | 0.020 | 0.17 / 1.69 | 0.19 / 1.67 |
| plate_hole | plain phone | noisy | **mono_careful** | 0.864 | 0.34 | 0.013 | 0.16 / 2.92 | 0.17 / 2.90 |
| pocket_box | plain phone | noisy | hull_noisy_strict | 0.776 | 0.03 | 0.008 | 0.22 / 5.21 | 0.31 / 15.47 |
| pocket_box | plain phone | noisy | **mono** | 0.890 | 0.91 | 0.088 | 0.25 / 6.17 | 0.21 / 2.72 |
| pocket_box | plain phone | noisy | **mono_careful** | 0.912 | 0.82 | 0.037 | 0.29 / 4.01 | 0.28 / 2.53 |
| relief_block | plain phone | noisy | hull_noisy_strict | 0.921 | 0.07 | 0.007 | 0.16 / 4.80 | 0.19 / 4.69 |
| relief_block | plain phone | noisy | **mono** | 0.965 | 0.72 | 0.013 | 0.14 / 1.35 | 0.17 / 1.57 |
| relief_block | plain phone | noisy | **mono_careful** | 0.949 | 0.46 | 0.008 | 0.16 / 2.56 | 0.19 / 2.68 |
| lump | plain phone | noisy | hull_noisy_strict | 0.962 | 0.07 | 0.021 | 0.27 / 0.69 | 0.27 / 1.00 |
| lump | plain phone | noisy | **mono** | 0.945 | 0.92 | 0.054 | 0.42 / 3.40 | 0.41 / 1.31 |
| lump | plain phone | noisy | **mono_careful** | 0.960 | 0.09 | 0.022 | 0.28 / 0.79 | 0.28 / 1.04 |

What the table says:
- Overlap rises on every shape with a hollow, a pocket, a hole or an inner corner, with both camera kinds and
  both captures: cup 0.23-0.24 to 0.56-0.73, mug 0.25-0.27 to 0.61-0.71, bowl 0.20-0.21 to 0.66-0.71,
  pocket box 0.78 to 0.80-0.89, plate with hole 0.82 to 0.91, bracket 0.81-0.82 to 0.86-0.88.
- The controls get better, not worse: block 0.93-0.94 to 0.97, cylinder 0.95-0.96 to 0.965-0.985, relief block
  0.92 to 0.96-0.97. The gain is the cap the outlines leave on a flat top (95% distance 4.3 to about 1 to 1.8 mm).
- One regression with "mono": the lump on plain phone frames, 0.975 to 0.956 (true cameras) and 0.962 to 0.945
  (noisy). The round dent is carved about 8 mm too deep (`pictures/lump_phone_noisy.png`). "mono_careful" holds
  the lump at 0.976 and 0.960 (baseline 0.975 and 0.962).
- The price is false carve: up to 0.26 of the true solid on the thin-walled shapes (cup, mug, bowl) and 0.09 to
  0.19 on the pocket box, whose 25 mm pocket comes out about 8 mm too deep. "mono_careful" roughly halves that
  and is never more than 0.002 under the baseline's overlap, but it finds less (bracket and lump hardly move).
- Noisy cameras cost 0.03 to 0.07 overlap on the thin-walled shapes and little elsewhere.
- Plain phone frames are worse than textured clean ones on cup and mug (0.73 to 0.60, 0.71 to 0.64, true
  cameras; the hollow is carved less deep) and better on pocket box and bowl.
- Relief of 1 to 2 mm is not found. The relief block's gain is its cap only.

## The two things learned
1. The network's depth must be tied to the object, not the page, and scale and shift are not enough. Fitted to the
   hull where the hull is right, with a tilt across the picture, it is right to about 0.4 mm on those parts and to
   3 to 7 mm inside hollows 25 to 84 mm deep. Tied to the page it is 10 mm off.
2. What is left is a bias the views share, so fusing cannot remove it: the pocket is 8 mm too deep from every
   view, the bowl too shallow, 72 views score the same as 36, and fitting frames again to the fused model made it
   worse. Single-picture depth finds that a hollow is there and roughly how deep; it cannot measure it. Something
   that measures (matching texture across views, shading, or the page's print seen through a hole) has to set
   the depth; this track's output is a good starting guess and a good mask of where to look.

## What failed
- The page as anchor (10 mm error). Scale and shift without tilt (14 mm when looking down into the cup).
- A squared term in the fit. Fitting to a rim band only. A short trunc (3 mm) in the fusion.
- Fitting every frame again to the fused model.
- Borrowing the scale from other frames for frames whose fit collapsed (the bowl was carved away).
- A tighter depth-jump limit. More views.
- No single fusion setting is best: the median rule finds more and cuts more, the careful one the other way.
- The fit collapses on views that show mostly a flat lid of the hull (bowl from above). Those frames are now
  dropped, which works on this bench, but the test (scale under 0.3 of the case's upper quarter) is a rule of
  thumb made on one shape.

## Not run
- Real cutouts: every run used hulls made from the TRUE outlines. With real cutouts the hull is worse and the
  fit leans on it.
- Any real video (the owner's mug scan included), any glossy case, the real page finder.
- The bench says it itself: rendered frames are no proof for a depth network. The hollows here are darker and
  flatter than real ones.
- All 72 frames for the table (36 used; 72 tried on two cases only). A wider crop round the object. Averaging
  the network over a mirrored picture. OpenVINO on a graphics chip.
- `hull_noisy.npz` (8% of views may disagree) as the start; only `hull_noisy_strict.npz` was used with noisy cameras.
- Speed alone: the machine was shared. Under load the network took 2.3 to 3.5 s a frame at 2 threads.

## What to try next
1. Let stereo or shading set the depth inside the regions this track marks as hollow (mono as the first guess
   and the search range, a few mm either side).
2. The page's print is known. Where a view sees the page's own print through the object's outline (plate hole,
   under a handle), that is a measured through hole; and where it does not, a floor guard (never carve the last
   2 mm above the page) would stop the punched-through cup floor.
3. A fit that cannot collapse: bound the scale from the frames of the same ring that see the hull's sides, or
   fit all frames of a ring together.
4. Weight each view by how square it looks at the surface, in place of the plain median.
5. A real video of the mug, with the app's own cutouts.

## Reproduce
From `prototypes/scan-depth/methods/mono/`, with the bench's cases in place (BENCH.md):

    export OMP_NUM_THREADS=2
    S="block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump"
    A=""; B=""; for s in $S; do A="$A ${s}__textured__clean"; B="$B ${s}__plain__phone"; done
    python3 run_depth.py $A $B                       # the network on every frame, cached (about 1 hour here)
    for n in 0 1; do python3 run_all.py noisy=$n steady=drop $A $B; done     # fuse and score, 2 settings each
    python3 make_table.py steady=drop careful=1      # the final table
    python3 depth_error.py cup__textured__clean modes=page,page+rim,hull,hull+page,page+hull warp=0 step=3   # section 1
    python3 depth_error.py cup__textured__clean tol=3,2,1 step=6 [noisy=1]
    python3 tune.py cup__textured__clean steady=drop 6:0:4:0.5 6:1:4:0.65    # settings on one case
    python3 coefs.py bowl__textured__clean           # each frame's fitted scale
    python3 pictures.py CASE DATA/cases/CASE/result_mono.npz pictures/NAME.png [noisy=1]

Result meshes: `DATA/cases/<case>/result_mono.npz` (true cameras), `result_mono_noisy.npz`, and the same with
`_careful`. (run_all.py writes them with `_drop` at the end of the name; they were renamed by hand.)
Scores: `DATA/mono/<case>/score_mono[_noisy][_careful]_drop.json`; without `_drop`: before frames were dropped.
Tables and logs: `DATA/mono/table_final_careful.md`, `table_v1.md` (before dropping), `tune*.log`, `de*.log`.
Pictures: `pictures/` (truth grey, hull red, mono blue; slices through the middle).
