# Track "cams": page cameras refined with feature tracks

Throwaway prototype, 2027-01-01, CPU only, 2 threads. Meant to learn: can feature tracks between frames make the
page finder's cameras better while the page stays the frame of reference, can a wild frame be caught without truth,
and what do the outline carve, round 1 stereo and round 1 mono gain from it?

All numbers are from scripts in this folder, scored with `bench/score.py` or measured against the true cameras
(truth is used for scoring only). Outlines are the TRUE ones in every downstream run. Logs: `DATA/cams/logs/`,
`DATA = /tmp/claude-0/s/895284824290/scratchpad/scan-depth-data`. This track was run in two sittings (the first was
cut off at 12:53 in the half-frame runs; `resume*.sh` did the rest). Nothing was run twice on purpose.

## The step (`refine.py`, `feats.py`, `ba.py`)
1. Each frame is drawn flattened onto the table with its own page camera (0.4 mm a pixel, the sheet and 50 mm round
   it). The print on the sheet then looks the same from every side, so SIFT matches across rings. Feature pixels are
   mapped back to the frame through the same camera, so a page camera that is a little off moves nothing.
2. SIFT (3000 a frame) and verified matches with pycolmap (BSD) between frames whose page cameras look within 35
   degrees of each other, plus each frame's next two frames. About 520 pairs for 72 frames.
3. Tracks are triangulated with the page cameras; rows that miss by 12 then 6 px are dropped.
4. A frame whose features do not fit its page camera gets a camera from the other frames' points (PnP, RANSAC). If
   that camera puts the sheet more than 8 px from where the page camera puts it, the page camera is judged wild and
   the feature camera is used ("features"). Too few features to tell: the page camera is kept ("page").
5. Bundle adjustment of cameras and points (own Levenberg-Marquardt, numpy and scipy, Huber 2 px). The page camera is
   a soft prior: the sheet's 20 mm grid points as the page camera sees them must stay within sigma = 3.5 px each.
   So the result stays in the page's place, turn, scale and level with no alignment afterwards. Option: free lens
   numbers (f, k1, k2, cx, cy). Rows that still miss by 3 px are dropped and the adjustment is run again.
6. `cams_refined[_tag].npz` in the case: R, t for every frame, status, keep, K, dist, page_gap_px, n_obs, feature_px.
   Reads only frames, K, dist and the page cameras.
7. `checks.py`: a second check without truth, after a carve: the share of each frame's outline covered by the
   picture of the tolerant (8%) outline carve. A frame far below the others is wild.

## Table 1: camera error before and after, bench page cameras (`table.py cams`)
Cells: median / 95% / worst over frames. "Object px": how far the truth mesh lands from where the true camera puts it.
Seconds are at 2 threads on a machine shared with three other agents (load 4 to 12).

| case | frames refined / page kept / from features / dropped | position mm, page | refined | turn degrees, page | refined | object px, page | refined | seconds: features + matching + adjust |
|---|---|---|---|---|---|---|---|---|
| block__plain__phone | 72 / 0 / 0 / 0 | 2.17 / 6.04 / 11.12 | 0.31 / 0.68 / 1.40 | 0.26 / 0.72 / 1.28 | 0.04 / 0.08 / 0.19 | 0.53 / 1.41 / 1.99 | 0.10 / 0.19 / 0.32 | 133 + 37 + 9 |
| block__textured__clean | 72 / 0 / 0 / 0 | 2.28 / 6.38 / 7.80 | 0.20 / 0.32 / 0.51 | 0.28 / 0.71 / 0.85 | 0.02 / 0.04 / 0.06 | 0.59 / 1.39 / 1.83 | 0.06 / 0.10 / 0.20 | 127 + 63 + 15 |
| bowl__plain__phone | 72 / 0 / 0 / 0 | 1.99 / 4.74 / 5.28 | 0.26 / 0.54 / 1.00 | 0.25 / 0.54 / 0.62 | 0.03 / 0.07 / 0.17 | 0.51 / 1.12 / 1.89 | 0.08 / 0.16 / 0.76 | 73 + 17 + 6 |
| bowl__textured__clean | 72 / 0 / 0 / 0 | 2.49 / 7.04 / 8.69 | 0.41 / 0.63 / 0.80 | 0.30 / 0.80 / 0.98 | 0.05 / 0.08 / 0.09 | 0.59 / 1.01 / 1.24 | 0.09 / 0.15 / 0.18 | 85 + 35 + 9 |
| bracket__textured__clean | 72 / 0 / 0 / 0 | 2.12 / 6.59 / 11.11 | 0.24 / 0.59 / 0.73 | 0.26 / 0.71 / 1.23 | 0.03 / 0.07 / 0.08 | 0.56 / 1.01 / 1.22 | 0.10 / 0.14 / 0.17 | 202 + 94 + 16 |
| cup__glossy__clean | 72 / 0 / 0 / 0 | 2.33 / 6.56 / 8.39 | 0.33 / 0.76 / 1.06 | 0.25 / 0.72 / 0.90 | 0.04 / 0.09 / 0.12 | 0.65 / 1.51 / 2.00 | 0.07 / 0.16 / 0.20 | 90 + 33 + 7 |
| cup__plain__phone | 72 / 0 / 0 / 0 | 2.78 / 6.82 / 10.13 | 0.36 / 0.89 / 1.21 | 0.32 / 0.74 / 1.05 | 0.04 / 0.11 / 0.17 | 0.67 / 1.57 / 2.45 | 0.09 / 0.20 / 0.24 | 163 + 28 + 10 |
| cup__textured__clean | 72 / 0 / 0 / 0 | 2.46 / 6.51 / 11.23 | 0.25 / 0.42 / 0.47 | 0.26 / 0.71 / 1.23 | 0.03 / 0.05 / 0.05 | 0.63 / 1.70 / 2.67 | 0.07 / 0.14 / 0.20 | 128 + 56 + 12 |
| cup__textured__phone | 72 / 0 / 0 / 0 | 2.57 / 6.43 / 11.62 | 0.38 / 0.68 / 0.85 | 0.32 / 0.69 / 1.27 | 0.05 / 0.08 / 0.15 | 0.70 / 1.49 / 2.06 | 0.08 / 0.19 / 0.35 | 143 + 51 + 9 |
| cylinder__textured__clean | 72 / 0 / 0 / 0 | 2.21 / 5.03 / 7.34 | 0.19 / 0.35 / 0.44 | 0.27 / 0.59 / 0.83 | 0.03 / 0.04 / 0.05 | 0.47 / 1.05 / 1.49 | 0.07 / 0.11 / 0.13 | 128 + 61 + 9 |
| lump__plain__phone | 72 / 0 / 0 / 0 | 2.36 / 6.45 / 9.22 | 0.32 / 0.95 / 1.27 | 0.26 / 0.67 / 1.07 | 0.05 / 0.10 / 0.13 | 0.58 / 1.32 / 1.52 | 0.08 / 0.25 / 0.51 | 89 + 22 + 6 |
| lump__textured__clean | 72 / 0 / 0 / 0 | 2.08 / 7.49 / 11.30 | 0.26 / 0.49 / 0.70 | 0.25 / 0.86 / 1.22 | 0.03 / 0.06 / 0.08 | 0.53 / 1.15 / 1.57 | 0.08 / 0.14 / 0.17 | 79 + 35 + 8 |
| mug__plain__phone | 72 / 0 / 0 / 0 | 2.29 / 6.77 / 10.02 | 0.53 / 0.96 / 1.39 | 0.27 / 0.74 / 1.10 | 0.06 / 0.11 / 0.18 | 0.73 / 1.46 / 2.08 | 0.16 / 0.30 / 0.52 | 76 + 17 + 7 |
| mug__textured__clean | 72 / 0 / 0 / 0 | 2.87 / 7.77 / 9.78 | 0.23 / 0.41 / 0.69 | 0.36 / 0.80 / 1.07 | 0.03 / 0.06 / 0.08 | 0.59 / 1.49 / 2.10 | 0.10 / 0.16 / 0.19 | 88 + 23 + 9 |
| plate_hole__plain__phone | 72 / 0 / 0 / 0 | 2.00 / 5.44 / 7.52 | 0.31 / 0.87 / 1.22 | 0.27 / 0.65 / 0.83 | 0.04 / 0.12 / 0.18 | 0.47 / 0.84 / 1.06 | 0.09 / 0.15 / 0.20 | 143 + 43 + 15 |
| pocket_box__plain__phone | 72 / 0 / 0 / 0 | 2.28 / 5.92 / 9.42 | 0.45 / 0.92 / 1.12 | 0.29 / 0.68 / 1.04 | 0.06 / 0.11 / 0.12 | 0.53 / 1.34 / 2.03 | 0.10 / 0.22 / 0.25 | 163 + 56 + 15 |
| pocket_box__textured__clean | 72 / 0 / 0 / 0 | 2.43 / 6.74 / 7.52 | 0.25 / 0.44 / 0.57 | 0.29 / 0.77 / 0.87 | 0.03 / 0.06 / 0.08 | 0.59 / 1.34 / 1.76 | 0.07 / 0.13 / 0.16 | 115 + 56 + 15 |

17 cases. Median position error: page 1.99 to 2.87 mm, refined 0.19 to 0.53 mm. Object px: page 0.47 to 0.73, refined 0.06 to 0.16. Time 96 to 311 s.

No frame was dropped and no page camera was judged wild in any of these runs, which is right: the bench's page
cameras hold no wild frame.

## Table 2: the same features adjusted in other ways (`variants.py`)
Columns: position mm | turn degrees | object px (median / 95% / worst) | lens found | time of the adjustment.

| cup__textured__clean | page cameras | 2.46 / 6.51 / 11.23 | 0.26 / 0.71 / 1.23 | 0.63 / 1.70 / 2.67 | | |
| cup__textured__clean | prior, sigma 3.5 (the step) | 0.25 / 0.42 / 0.47 | 0.03 / 0.05 / 0.05 | 0.07 / 0.14 / 0.20 |  | 10 s |
| cup__textured__clean | prior, sigma 1 | 0.64 / 1.35 / 1.79 | 0.07 / 0.15 / 0.20 | 0.15 / 0.43 / 0.69 |  | 10 s |
| cup__textured__clean | prior, sigma 10 | 0.22 / 0.38 / 0.46 | 0.03 / 0.04 / 0.05 | 0.07 / 0.10 / 0.15 |  | 10 s |
| cup__textured__clean | prior, sigma 100 | 0.23 / 0.38 / 0.46 | 0.03 / 0.04 / 0.05 | 0.07 / 0.10 / 0.15 |  | 11 s |
| cup__textured__clean | no prior, robust similarity onto page cameras | 0.38 / 0.62 / 0.74 | 0.06 / 0.08 / 0.09 | 0.51 / 0.60 / 0.63 |  | 13 s |
| cup__textured__clean | prior, focal length free | 0.30 / 0.45 / 0.49 | 0.03 / 0.05 / 0.05 | 0.07 / 0.14 / 0.20 | f +0.02%, k1 +0.0000, k2 +0.0000 | 12 s |
| cup__textured__clean | prior, f, k1, k2 free | 0.23 / 0.40 / 0.48 | 0.03 / 0.05 / 0.05 | 0.07 / 0.14 / 0.20 | f +0.01%, k1 -0.0035, k2 +0.0105 | 11 s |
| block__textured__clean | page cameras | 2.28 / 6.38 / 7.80 | 0.28 / 0.71 / 0.85 | 0.59 / 1.39 / 1.83 | | |
| block__textured__clean | prior, sigma 3.5 (the step) | 0.20 / 0.32 / 0.51 | 0.02 / 0.04 / 0.06 | 0.06 / 0.10 / 0.20 |  | 9 s |
| block__textured__clean | prior, sigma 1 | 0.63 / 1.32 / 1.50 | 0.08 / 0.16 / 0.19 | 0.16 / 0.33 / 0.71 |  | 8 s |
| block__textured__clean | prior, sigma 10 | 0.19 / 0.33 / 0.51 | 0.02 / 0.04 / 0.06 | 0.06 / 0.10 / 0.14 |  | 10 s |
| block__textured__clean | prior, sigma 100 | 0.18 / 0.33 / 0.52 | 0.02 / 0.04 / 0.06 | 0.06 / 0.10 / 0.14 |  | 10 s |
| block__textured__clean | no prior, robust similarity onto page cameras | 0.31 / 0.53 / 0.59 | 0.03 / 0.05 / 0.07 | 0.56 / 0.77 / 0.78 |  | 9 s |
| block__textured__clean | prior, focal length free | 0.33 / 0.46 / 0.61 | 0.02 / 0.04 / 0.06 | 0.06 / 0.11 / 0.20 | f +0.05%, k1 +0.0000, k2 +0.0000 | 9 s |
| block__textured__clean | prior, f, k1, k2 free | 0.28 / 0.39 / 0.55 | 0.02 / 0.04 / 0.06 | 0.06 / 0.11 / 0.20 | f +0.02%, k1 +0.0059, k2 -0.0522 | 10 s |
| cup__plain__phone | page cameras | 2.78 / 6.82 / 10.13 | 0.32 / 0.74 / 1.05 | 0.67 / 1.57 / 2.45 | | |
| cup__plain__phone | prior, sigma 3.5 (the step) | 0.36 / 0.89 / 1.21 | 0.04 / 0.11 / 0.17 | 0.09 / 0.20 / 0.24 |  | 8 s |
| cup__plain__phone | prior, sigma 1 | 1.06 / 2.45 / 3.25 | 0.13 / 0.28 / 0.36 | 0.25 / 0.52 / 0.90 |  | 8 s |
| cup__plain__phone | prior, sigma 10 | 0.30 / 0.85 / 1.32 | 0.04 / 0.09 / 0.18 | 0.08 / 0.20 / 0.23 |  | 8 s |
| cup__plain__phone | prior, sigma 100 | 0.30 / 0.86 / 1.37 | 0.04 / 0.09 / 0.18 | 0.09 / 0.21 / 0.23 |  | 8 s |
| cup__plain__phone | no prior, robust similarity onto page cameras | 0.72 / 1.34 / 1.83 | 0.10 / 0.16 / 0.23 | 1.47 / 1.90 / 2.00 |  | 8 s |
| cup__plain__phone | prior, focal length free | 0.37 / 0.87 / 1.24 | 0.04 / 0.11 / 0.17 | 0.09 / 0.20 / 0.24 | f +0.03%, k1 +0.0000, k2 +0.0000 | 9 s |
| cup__plain__phone | prior, f, k1, k2 free | 0.34 / 0.88 / 1.23 | 0.04 / 0.11 / 0.17 | 0.09 / 0.20 / 0.25 | f +0.03%, k1 -0.0030, k2 +0.0150 | 10 s |
| block__plain__phone | page cameras | 2.17 / 6.04 / 11.12 | 0.26 / 0.72 / 1.28 | 0.53 / 1.41 / 1.99 | | |
| block__plain__phone | prior, sigma 3.5 (the step) | 0.31 / 0.68 / 1.40 | 0.04 / 0.08 / 0.19 | 0.10 / 0.19 / 0.32 |  | 9 s |
| block__plain__phone | prior, sigma 1 | 0.71 / 2.19 / 3.17 | 0.08 / 0.26 / 0.36 | 0.20 / 0.47 / 0.74 |  | 8 s |
| block__plain__phone | prior, sigma 10 | 0.26 / 0.61 / 1.23 | 0.03 / 0.08 / 0.13 | 0.09 / 0.20 / 0.45 |  | 9 s |
| block__plain__phone | prior, sigma 100 | 0.26 / 0.61 / 1.26 | 0.03 / 0.08 / 0.14 | 0.09 / 0.19 / 0.51 |  | 9 s |
| block__plain__phone | no prior, robust similarity onto page cameras | 0.64 / 1.08 / 1.75 | 0.09 / 0.12 / 0.18 | 0.71 / 1.01 / 1.23 |  | 8 s |
| block__plain__phone | prior, focal length free | 0.35 / 0.67 / 1.36 | 0.04 / 0.08 / 0.19 | 0.10 / 0.19 / 0.32 | f +0.05%, k1 +0.0000, k2 +0.0000 | 9 s |
| block__plain__phone | prior, f, k1, k2 free | 0.36 / 0.66 / 1.35 | 0.04 / 0.08 / 0.19 | 0.10 / 0.19 / 0.32 | f +0.07%, k1 -0.0068, k2 +0.0556 | 10 s |

- Sigma 3.5 to 100 give the same cameras; sigma 1 (trusting the page more than it deserves) is 3 times worse.
- No prior, then a robust similarity onto the page cameras: the shape of the camera set is as good, but the fit back
  onto noisy page cameras leaves 0.5 to 1.5 px of shared shift. The prior inside the adjustment is the better way.
- Freeing the lens costs nothing when the lens is already right (f moves 0.01 to 0.07%).
- Features from the frames as they are in place of the flattened frames (`feat=frame`, log `framefeat.log`):
  cup plain phone 0.56 mm / 0.17 px with 2 frames left at their page camera (flattened: 0.36 mm / 0.09 px, none
  left); cup textured clean 0.38 mm / 0.10 px (flattened: 0.25 mm / 0.07 px). Half the tracks. Flattening is kept.

## Table 3: downstream, bench page cameras against refined (`table.py scores ref`)
Cells: volume overlap / cavity recall / false carve / result-to-truth 95% mm. Outlines are the TRUE ones.
| case | method | page cameras | refined cameras | change in overlap | true cameras (ceiling) |
|---|---|---|---|---|---|
| block__plain__phone | outline, strict | 0.938 / 0.07 / 0.007 / 4.31 | 0.940 / 0.03 / 0.003 / 4.43 | +0.002 | 0.940 / 0.02 / 0.003 / 4.38 |
| block__plain__phone | outline, 8% | 0.854 / 0.00 / 0.001 / 5.78 | 0.855 / 0.00 / 0.001 / 5.78 | +0.001 |  |
| block__plain__phone | stereo (from 8%) | 0.784 / 0.20 / 0.127 / 6.96 | 0.783 / 0.22 / 0.134 / 6.92 | -0.001 |  |
| block__plain__phone | mono (from strict) | 0.968 / 0.69 / 0.014 / 1.53 | 0.967 / 0.58 / 0.007 / 1.80 | -0.000 | 0.968 / 0.57 / 0.006 / 1.81 |
| block__textured__clean | outline, strict | 0.934 / 0.07 / 0.011 / 4.38 | 0.937 / 0.01 / 0.003 / 4.34 | +0.003 | 0.938 / 0.02 / 0.003 / 4.32 |
| block__textured__clean | outline, 8% | 0.856 / 0.00 / 0.001 / 5.70 | 0.856 / 0.00 / 0.001 / 5.78 | +0.000 |  |
| block__textured__clean | stereo (from 8%) | 0.993 / 1.00 / 0.006 / 0.33 | 0.994 / 1.00 / 0.004 / 0.29 | +0.001 | 0.995 / 1.00 / 0.005 / 0.31 |
| block__textured__clean | mono (from strict) | 0.967 / 0.73 / 0.017 / 1.01 | 0.977 / 0.70 / 0.004 / 1.09 | +0.010 | 0.977 / 0.70 / 0.004 / 1.08 |
| bracket__textured__clean | outline, strict | 0.811 / 0.05 / 0.026 / 6.31 | 0.823 / 0.02 / 0.006 / 6.34 | +0.012 | 0.823 / 0.01 / 0.006 / 6.45 |
| bracket__textured__clean | outline, 8% | 0.658 / 0.00 / 0.003 / 10.59 | 0.659 / 0.00 / 0.001 / 10.57 | +0.001 |  |
| bracket__textured__clean | stereo (from 8%) | 0.975 / 1.00 / 0.014 / 0.37 | 0.987 / 1.00 / 0.008 / 0.31 | +0.012 | 0.988 / 1.00 / 0.011 / 0.36 |
| bracket__textured__clean | mono (from strict) | 0.865 / 0.50 / 0.045 / 3.03 | 0.886 / 0.46 / 0.015 / 3.19 | +0.022 | 0.885 / 0.45 / 0.015 / 3.23 |
| cup__plain__phone | outline, strict | 0.227 / 0.00 / 0.078 / 13.37 | 0.240 / 0.00 / 0.027 / 12.70 | +0.012 | 0.240 / 0.00 / 0.024 / 12.99 |
| cup__plain__phone | outline, 8% | 0.239 / 0.00 / 0.002 / 13.07 | 0.240 / 0.00 / 0.001 / 12.82 | +0.001 |  |
| cup__plain__phone | stereo (from 8%) | 0.537 / 0.90 / 0.264 / 15.86 | 0.560 / 0.91 / 0.265 / 7.57 | +0.022 | 0.557 / 0.90 / 0.265 / 11.20 |
| cup__plain__phone | mono (from strict) | 0.564 / 0.81 / 0.113 / 6.16 | 0.596 / 0.81 / 0.056 / 6.16 | +0.032 | 0.596 / 0.81 / 0.054 / 6.26 |
| cup__textured__clean | outline, strict | 0.225 / 0.00 / 0.089 / 13.03 | 0.241 / 0.00 / 0.023 / 12.86 | +0.016 | 0.240 / 0.00 / 0.025 / 12.84 |
| cup__textured__clean | outline, 8% | 0.239 / 0.00 / 0.002 / 13.44 | 0.240 / 0.00 / 0.001 / 13.09 | +0.001 |  |
| cup__textured__clean | stereo (from 8%) | 0.896 / 0.98 / 0.055 / 0.87 | 0.937 / 0.99 / 0.032 / 0.46 | +0.041 | 0.922 / 0.99 / 0.055 / 0.45 |
| cup__textured__clean | mono (from strict) | 0.660 / 0.93 / 0.203 / 2.67 | 0.733 / 0.97 / 0.196 / 1.76 | +0.073 | 0.731 / 0.97 / 0.197 / 1.76 |
| cup__textured__phone | outline, strict | 0.226 / 0.00 / 0.084 / 13.24 | 0.239 / 0.00 / 0.028 / 13.03 | +0.014 | 0.240 / 0.00 / 0.025 / 13.14 |
| cup__textured__phone | outline, 8% | 0.239 / 0.00 / 0.002 / 12.69 | 0.240 / 0.00 / 0.001 / 12.77 | +0.001 |  |
| cup__textured__phone | stereo (from 8%) | 0.873 / 0.97 / 0.046 / 1.10 | 0.909 / 0.98 / 0.040 / 0.81 | +0.036 | 0.895 / 0.98 / 0.063 / 0.79 |
| plate_hole__plain__phone | outline, strict | 0.820 / 0.05 / 0.013 / 5.23 | 0.820 / 0.02 / 0.007 / 5.18 | +0.001 | 0.820 / 0.02 / 0.006 / 5.20 |
| plate_hole__plain__phone | outline, 8% | 0.744 / 0.00 / 0.004 / 7.08 | 0.745 / 0.00 / 0.003 / 7.07 | +0.001 |  |
| plate_hole__plain__phone | stereo (from 8%) | 0.868 / 0.67 / 0.043 / 5.57 | 0.875 / 0.72 / 0.047 / 5.44 | +0.008 |  |
| plate_hole__plain__phone | mono (from strict) | 0.912 / 0.65 / 0.020 / 1.69 | 0.912 / 0.60 / 0.009 / 1.83 | +0.000 | 0.910 / 0.59 / 0.008 / 1.84 |
| pocket_box__plain__phone | outline, strict | 0.776 / 0.03 / 0.008 / 5.21 | 0.779 / 0.01 / 0.003 / 5.34 | +0.003 | 0.778 / 0.01 / 0.003 / 5.30 |
| pocket_box__plain__phone | outline, 8% | 0.711 / 0.00 / 0.001 / 6.77 | 0.710 / 0.00 / 0.001 / 6.83 | -0.000 |  |
| pocket_box__plain__phone | stereo (from 8%) | 0.756 / 0.90 / 0.181 / 5.96 | 0.754 / 0.91 / 0.188 / 6.30 | -0.002 |  |
| pocket_box__plain__phone | mono (from strict) | 0.890 / 0.91 / 0.088 / 6.17 | 0.888 / 0.91 / 0.089 / 6.53 | -0.002 | 0.886 / 0.91 / 0.091 / 6.55 |
| pocket_box__textured__clean | outline, strict | 0.777 / 0.01 / 0.010 / 5.37 | 0.782 / 0.01 / 0.003 / 5.32 | +0.005 | 0.781 / 0.00 / 0.003 / 5.14 |
| pocket_box__textured__clean | outline, 8% | 0.710 / 0.00 / 0.001 / 6.78 | 0.711 / 0.00 / 0.001 / 6.59 | +0.002 |  |
| pocket_box__textured__clean | stereo (from 8%) | 0.967 / 0.95 / 0.013 / 0.62 | 0.982 / 0.96 / 0.006 / 0.49 | +0.015 | 0.983 / 0.97 / 0.008 / 0.51 |
| pocket_box__textured__clean | mono (from strict) | 0.802 / 0.94 / 0.185 / 8.11 | 0.811 / 0.94 / 0.174 / 8.06 | +0.009 | 0.812 / 0.93 / 0.173 / 8.01 |

- The "true cameras" stereo and mono cells are round 1's own files. Stereo with refined cameras scores above them on
  the cups (0.937 against 0.922): repeat runs differ by about 0.01, and fewer stray votes is all it takes. Read it
  as "refined cameras are as good as true cameras for stereo", not as better than truth.
- Outline carve, 8% tolerant: no change (it was already blind to camera error of this size, that is its point).
- Outline carve, strict: false carve falls to the true-camera level on every case (cup 0.089 to 0.023).
- Time of round 1's methods on refined cameras: stereo 102 to 201 s, mono 37 to 119 s a case (depth pictures reused).

## Table 4: half the frames (36, every second; `table.py cams half`, `table.py scores half_ref half_page`)
Pairs within 35 degrees:

|---|---|---|---|---|---|---|---|---|
| block__plain__phone | 36 / 0 / 0 / 0 | 2.39 / 6.50 / 11.12 | 0.34 / 0.99 / 1.20 | 0.32 / 0.74 / 1.28 | 0.05 / 0.11 / 0.17 | 0.53 / 1.45 / 1.79 | 0.11 / 0.21 / 0.26 | 30 + 4 + 2 |
| block__textured__clean | 36 / 0 / 0 / 0 | 2.61 / 5.72 / 7.11 | 0.13 / 0.27 / 0.29 | 0.31 / 0.64 / 0.80 | 0.02 / 0.03 / 0.04 | 0.44 / 1.36 / 1.57 | 0.04 / 0.06 / 0.08 | 33 + 8 + 4 |
| bracket__textured__clean | 36 / 0 / 0 / 0 | 2.17 / 6.94 / 11.11 | 0.45 / 0.60 / 0.82 | 0.26 / 0.74 / 1.23 | 0.06 / 0.08 / 0.10 | 0.56 / 0.90 / 1.04 | 0.15 / 0.20 / 0.22 | 34 + 8 + 4 |
| cup__plain__phone | 36 / 0 / 0 / 0 | 2.81 / 6.81 / 10.13 | 0.47 / 1.01 / 1.53 | 0.32 / 0.76 / 1.05 | 0.05 / 0.12 / 0.19 | 0.64 / 1.30 / 2.45 | 0.14 / 0.20 / 0.31 | 34 + 5 + 2 |
| cup__textured__clean | 36 / 0 / 0 / 0 | 2.12 / 6.15 / 7.43 | 0.23 / 0.38 / 0.41 | 0.23 / 0.69 / 0.80 | 0.03 / 0.05 / 0.05 | 0.63 / 1.45 / 1.94 | 0.09 / 0.15 / 0.18 | 55 + 14 + 8 |
| plate_hole__plain__phone | 36 / 0 / 0 / 0 | 2.34 / 4.97 / 5.92 | 0.38 / 0.73 / 0.75 | 0.28 / 0.61 / 0.71 | 0.05 / 0.09 / 0.09 | 0.47 / 0.83 / 0.92 | 0.13 / 0.18 / 0.22 | 40 + 6 + 3 |
| pocket_box__plain__phone | 36 / 0 / 0 / 0 | 2.55 / 5.91 / 7.13 | 0.34 / 0.82 / 0.94 | 0.32 / 0.66 / 0.80 | 0.05 / 0.10 / 0.10 | 0.49 / 1.33 / 1.39 | 0.10 / 0.20 / 0.31 | 34 + 4 + 2 |
| pocket_box__textured__clean | 36 / 0 / 0 / 0 | 2.43 / 5.48 / 7.15 | 0.23 / 0.37 / 0.50 | 0.30 / 0.62 / 0.81 | 0.04 / 0.05 / 0.06 | 0.54 / 1.22 / 1.36 | 0.07 / 0.11 / 0.11 | 35 + 8 + 4 |

8 cases. Median position error: page 2.12 to 2.81 mm, refined 0.13 to 0.47 mm. Object px: page 0.44 to 0.64, refined 0.04 to 0.15. Time 36 to 77 s.

Pairs within 70 degrees (tag half70): no better.

8 cases. Median position error: page 2.12 to 2.81 mm, refined 0.16 to 0.46 mm. Object px: page 0.44 to 0.64, refined 0.04 to 0.16. Time 48 to 60 s.

Cells: volume overlap / cavity recall / false carve / result-to-truth 95% mm. Outlines are the TRUE ones.
| case | method | page cameras | refined cameras | change in overlap | true cameras (ceiling) |
|---|---|---|---|---|---|
| block__plain__phone | outline, strict | 0.938 / 0.06 / 0.006 / 4.33 | 0.939 / 0.02 / 0.003 / 4.45 | +0.000 | 0.939 / 0.01 / 0.002 / 4.46 |
| block__plain__phone | outline, 8% | 0.852 / 0.00 / 0.001 / 6.48 | 0.850 / 0.00 / 0.001 / 6.55 | -0.002 |  |
| block__textured__clean | outline, strict | 0.933 / 0.05 / 0.010 / 4.41 | 0.934 / 0.01 / 0.002 / 4.37 | +0.002 | 0.935 / 0.01 / 0.002 / 4.37 |
| block__textured__clean | outline, 8% | 0.851 / 0.00 / 0.001 / 6.54 | 0.852 / 0.00 / 0.001 / 6.54 | +0.001 |  |
| bracket__textured__clean | outline, strict | 0.811 / 0.04 / 0.021 / 6.28 | 0.823 / 0.02 / 0.005 / 6.31 | +0.013 | 0.822 / 0.01 / 0.005 / 6.36 |
| bracket__textured__clean | outline, 8% | 0.656 / 0.00 / 0.003 / 10.73 | 0.655 / 0.00 / 0.001 / 10.72 | -0.001 |  |
| cup__plain__phone | outline, strict | 0.232 / 0.00 / 0.059 / 13.10 | 0.242 / 0.00 / 0.017 / 12.77 | +0.010 | 0.242 / 0.00 / 0.014 / 13.07 |
| cup__plain__phone | outline, 8% | 0.238 / 0.00 / 0.002 / 13.33 | 0.239 / 0.00 / 0.001 / 13.34 | +0.001 |  |
| cup__plain__phone | mono (from strict) | 0.423 / 0.62 / 0.085 / 14.99 | 0.418 / 0.58 / 0.042 / 15.02 | -0.004 |  |
| cup__textured__clean | outline, strict | 0.233 / 0.00 / 0.054 / 13.13 | 0.242 / 0.00 / 0.014 / 13.00 | +0.010 | 0.242 / 0.00 / 0.016 / 13.18 |
| cup__textured__clean | outline, 8% | 0.238 / 0.00 / 0.003 / 13.25 | 0.239 / 0.00 / 0.001 / 13.08 | +0.001 |  |
| cup__textured__clean | stereo (from 8%) | 0.869 / 0.98 / 0.061 / 1.06 | 0.921 / 0.99 / 0.036 / 0.61 | +0.052 |  |
| plate_hole__plain__phone | outline, strict | 0.817 / 0.04 / 0.010 / 5.23 | 0.818 / 0.02 / 0.005 / 5.21 | +0.001 | 0.817 / 0.01 / 0.005 / 5.25 |
| plate_hole__plain__phone | outline, 8% | 0.721 / 0.00 / 0.003 / 7.60 | 0.719 / 0.00 / 0.003 / 7.64 | -0.002 |  |
| pocket_box__plain__phone | outline, strict | 0.776 / 0.02 / 0.004 / 5.24 | 0.777 / 0.01 / 0.002 / 5.39 | +0.001 | 0.777 / 0.01 / 0.002 / 5.43 |
| pocket_box__plain__phone | outline, 8% | 0.709 / 0.00 / 0.001 / 7.55 | 0.708 / 0.00 / 0.000 / 7.65 | -0.001 |  |
| pocket_box__textured__clean | outline, strict | 0.776 / 0.01 / 0.009 / 5.35 | 0.782 / 0.01 / 0.002 / 5.13 | +0.006 | 0.782 / 0.00 / 0.002 / 5.30 |
| pocket_box__textured__clean | outline, 8% | 0.709 / 0.00 / 0.001 / 7.55 | 0.709 / 0.00 / 0.001 / 7.53 | -0.000 |  |

(The "true cameras" column of this table is the strict carve with true cameras on the same 36 frames.)
Mono on 36 frames uses every second of those (18 depth pictures) and is poor with either camera set.

## Table 5: wild frames, put in on purpose
Page cameras spoiled before the refinement (`wild.py page`, log `wild_page.log`): cup plain phone, then cylinder
textured clean.

| frame | spoiled how | page camera off mm / px | status after | page gap px | camera off after mm / px |
| 10 | sheet the wrong way round | 846.9 / 119.0 | features | 402.7 | 0.29 / 0.06 |
| 33 | 30 mm sideways | 28.4 / 67.8 | features | 65.5 | 0.18 / 0.08 |
| 55 | 8 mm sideways | 9.6 / 17.5 | features | 16.5 | 0.44 / 0.09 |
other frames after: 0.38 / 0.98 / 2.04 | 0.05 / 0.12 / 0.24 | 0.10 / 0.21 / 0.24; other frames not 'refined': []
largest page gap among the other frames: 1.4 px
| frame | spoiled how | page camera off mm / px | status after | page gap px | camera off after mm / px |
| 10 | sheet the wrong way round | 846.1 / 93.0 | features | 405.1 | 0.14 / 0.07 |
| 33 | 30 mm sideways | 30.5 / 67.8 | features | 66.1 | 0.14 / 0.04 |
| 55 | 8 mm sideways | 7.4 / 17.6 | features | 16.8 | 0.28 / 0.05 |
other frames after: 0.18 / 0.36 / 0.76 | 0.03 / 0.04 / 0.09 | 0.06 / 0.09 / 0.11; other frames not 'refined': []
largest page gap among the other frames: 1.2 px

One camera moved sideways after a good carve, outline check of `checks.py` (`wild.py outline`):

cup__textured__clean: outline overlap with no frame spoiled: median 0.991, lowest 0.990, flagged []
| moved mm | frame 5 | frame 30 | frame 60 |
| 1 | 0.985 missed | 0.981 missed | 0.981 missed |
| 2 | 0.972 missed | 0.967 missed | 0.966 missed |
| 3 | 0.959 missed | 0.952 missed | 0.951 missed |
| 4 | 0.946 missed | 0.938 caught | 0.936 caught |
| 6 | 0.918 caught | 0.908 caught | 0.905 caught |
| 8 | 0.890 caught | 0.879 caught | 0.876 caught |
| 16 | 0.780 caught | 0.764 caught | 0.755 caught |
| 391 | 0.000 caught | 0.000 caught | 0.000 caught |
block__plain__phone: outline overlap with no frame spoiled: median 0.989, lowest 0.982, flagged []
| moved mm | frame 5 | frame 30 | frame 60 |
| 1 | 0.973 missed | 0.988 missed | 0.992 missed |
| 2 | 0.958 missed | 0.980 missed | 0.983 missed |
| 3 | 0.943 missed | 0.966 missed | 0.963 missed |
| 4 | 0.928 caught | 0.953 missed | 0.943 missed |
| 6 | 0.898 caught | 0.923 caught | 0.902 caught |
| 8 | 0.868 caught | 0.894 caught | 0.863 caught |
| 16 | 0.753 caught | 0.779 caught | 0.706 caught |
| 391 | 0.000 caught | 0.000 caught | 0.000 caught |

Outline check on the nine refined cases, nothing spoiled (`ref_outline_check2.log`): median 0.984 to 0.992, lowest
0.973, no frame flagged. The first version of the check (intersection over union) flagged 6 good frames of the
bracket (`ref_outline_check.log`); the version kept (share of the outline covered) does not.

## Table 6: started from the cameras and lens scan-fresh really found (track "real", `real_run.py`)
Ten `__v144` cases held `cams_real.npz` when this was run. Frames the pipeline did not locate are left out.
Columns: frames refined / page kept / from features / dropped | position mm | turn degrees | object px | lens.

| block__plain__phone__v144 | real cameras, found lens | 70 | 5.28 / 6.14 / 6.41 | 0.33 / 0.49 / 0.52 | 1.97 / 2.37 / 2.56 |  | 0 s |
| block__plain__phone__v144 | refined, found lens kept | 70 / 0 / 0 / 0 | 4.64 / 5.61 / 5.72 | 0.27 / 0.32 / 0.34 | 2.04 / 2.33 / 2.41 | f 1067.3 (true 1066.7), k1 +0.024 (+0.060), k2 -0.081 (-0.120), middle 360.4, 640.4 | 97 s |
| block__plain__phone__v144 | refined, focal free | 70 / 0 / 0 / 0 | 4.14 / 5.12 / 5.24 | 0.27 / 0.32 / 0.34 | 2.04 / 2.32 / 2.39 | f 1066.0 (true 1066.7), k1 +0.024 (+0.060), k2 -0.081 (-0.120), middle 360.4, 640.4 | 6 s |
| block__plain__phone__v144 | refined, f, k1, k2 free | 70 / 0 / 0 / 0 | 5.09 / 5.96 / 6.04 | 0.27 / 0.32 / 0.34 | 2.09 / 2.33 / 2.43 | f 1066.4 (true 1066.7), k1 +0.054 (+0.060), k2 -0.118 (-0.120), middle 360.4, 640.4 | 7 s |
| block__plain__phone__v144 | refined, f, k1, k2, cx, cy free | 70 / 0 / 0 / 0 | 5.76 / 6.54 / 6.57 | 0.24 / 0.28 / 0.29 | 2.09 / 2.34 / 2.41 | f 1067.8 (true 1066.7), k1 +0.053 (+0.060), k2 -0.125 (-0.120), middle 359.3, 638.9 | 7 s |
| block__textured__phone__v144 | real cameras, found lens | 72 | 11.14 / 14.12 / 14.97 | 0.65 / 1.11 / 1.17 | 1.76 / 3.72 / 3.99 |  | 0 s |
| block__textured__phone__v144 | refined, found lens kept | 72 / 0 / 0 / 0 | 10.18 / 11.82 / 12.01 | 0.39 / 0.59 / 0.63 | 1.73 / 2.08 / 2.26 | f 1032.5 (true 1066.7), k1 +0.053 (+0.060), k2 -0.192 (-0.120), middle 360.4, 640.4 | 110 s |
| block__textured__phone__v144 | refined, focal free | 72 / 0 / 0 / 0 | 3.46 / 4.82 / 5.11 | 0.38 / 0.47 / 0.53 | 1.86 / 2.16 / 2.29 | f 1061.7 (true 1066.7), k1 +0.053 (+0.060), k2 -0.192 (-0.120), middle 360.4, 640.4 | 6 s |
| block__textured__phone__v144 | refined, f, k1, k2 free | 72 / 0 / 0 / 0 | 3.92 / 5.16 / 5.32 | 0.38 / 0.47 / 0.52 | 1.85 / 2.18 / 2.31 | f 1062.4 (true 1066.7), k1 +0.054 (+0.060), k2 -0.110 (-0.120), middle 360.4, 640.4 | 7 s |
| block__textured__phone__v144 | refined, f, k1, k2, cx, cy free | 72 / 0 / 0 / 0 | 3.78 / 5.05 / 5.18 | 0.36 / 0.43 / 0.47 | 1.84 / 2.19 / 2.30 | f 1061.9 (true 1066.7), k1 +0.055 (+0.060), k2 -0.113 (-0.120), middle 359.4, 640.9 | 7 s |
| cup__plain__phone__v144 | real cameras, found lens | 72 | 3.17 / 5.75 / 6.33 | 0.31 / 0.58 / 0.66 | 1.94 / 2.34 / 2.60 |  | 0 s |
| cup__plain__phone__v144 | refined, found lens kept | 72 / 0 / 0 / 0 | 2.15 / 2.97 / 3.28 | 0.19 / 0.26 / 0.34 | 1.73 / 1.95 / 2.05 | f 1060.4 (true 1066.7), k1 +0.017 (+0.060), k2 +0.033 (-0.120), middle 360.4, 640.4 | 131 s |
| cup__plain__phone__v144 | refined, focal free | 72 / 0 / 0 / 0 | 4.03 / 4.44 / 4.62 | 0.19 / 0.25 / 0.35 | 1.74 / 1.97 / 2.07 | f 1065.1 (true 1066.7), k1 +0.017 (+0.060), k2 +0.033 (-0.120), middle 360.4, 640.4 | 8 s |
| cup__plain__phone__v144 | refined, f, k1, k2 free | 72 / 0 / 0 / 0 | 5.06 / 5.45 / 5.66 | 0.20 / 0.25 / 0.34 | 1.80 / 2.05 / 2.16 | f 1065.6 (true 1066.7), k1 +0.054 (+0.060), k2 -0.102 (-0.120), middle 360.4, 640.4 | 10 s |
| cup__plain__phone__v144 | refined, f, k1, k2, cx, cy free | 72 / 0 / 0 / 0 | 5.48 / 5.92 / 6.15 | 0.16 / 0.21 / 0.28 | 1.78 / 2.07 / 2.21 | f 1066.6 (true 1066.7), k1 +0.051 (+0.060), k2 -0.095 (-0.120), middle 359.3, 639.3 | 10 s |
| cup__textured__phone__v144 | real cameras, found lens | 72 | 3.03 / 4.83 / 4.95 | 0.40 / 0.54 / 0.57 | 1.45 / 2.10 / 2.34 |  | 0 s |
| cup__textured__phone__v144 | refined, found lens kept | 72 / 0 / 0 / 0 | 1.74 / 2.97 / 3.50 | 0.28 / 0.36 / 0.42 | 1.41 / 1.66 / 1.71 | f 1056.8 (true 1066.7), k1 +0.023 (+0.060), k2 -0.023 (-0.120), middle 360.4, 640.4 | 107 s |
| cup__textured__phone__v144 | refined, focal free | 72 / 0 / 0 / 0 | 3.27 / 4.07 / 4.73 | 0.28 / 0.33 / 0.38 | 1.43 / 1.67 / 1.75 | f 1064.1 (true 1066.7), k1 +0.023 (+0.060), k2 -0.023 (-0.120), middle 360.4, 640.4 | 8 s |
| cup__textured__phone__v144 | refined, f, k1, k2 free | 72 / 0 / 0 / 0 | 4.50 / 5.14 / 5.75 | 0.28 / 0.33 / 0.37 | 1.50 / 1.77 / 1.83 | f 1065.1 (true 1066.7), k1 +0.058 (+0.060), k2 -0.111 (-0.120), middle 360.4, 640.4 | 10 s |
| cup__textured__phone__v144 | refined, f, k1, k2, cx, cy free | 72 / 0 / 0 / 0 | 4.79 / 5.35 / 5.99 | 0.26 / 0.28 / 0.34 | 1.51 / 1.75 / 1.85 | f 1065.8 (true 1066.7), k1 +0.056 (+0.060), k2 -0.109 (-0.120), middle 359.7, 639.6 | 8 s |
| mug__plain__phone__v144 | real cameras, found lens | 72 | 4.16 / 7.80 / 8.58 | 0.43 / 0.75 / 0.83 | 2.07 / 3.04 / 3.08 |  | 0 s |
| mug__plain__phone__v144 | refined, found lens kept | 72 / 0 / 0 / 0 | 3.60 / 4.35 / 4.54 | 0.34 / 0.40 / 0.43 | 1.92 / 2.12 / 2.19 | f 1062.3 (true 1066.7), k1 +0.046 (+0.060), k2 -0.204 (-0.120), middle 360.4, 640.4 | 93 s |
| mug__plain__phone__v144 | refined, focal free | 72 / 0 / 0 / 0 | 4.12 / 4.77 / 4.98 | 0.35 / 0.39 / 0.42 | 1.91 / 2.13 / 2.20 | f 1063.6 (true 1066.7), k1 +0.046 (+0.060), k2 -0.204 (-0.120), middle 360.4, 640.4 | 6 s |
| mug__plain__phone__v144 | refined, f, k1, k2 free | 72 / 0 / 0 / 0 | 5.48 / 5.93 / 6.15 | 0.35 / 0.38 / 0.41 | 1.96 / 2.19 / 2.20 | f 1065.6 (true 1066.7), k1 +0.056 (+0.060), k2 -0.116 (-0.120), middle 360.4, 640.4 | 8 s |
| mug__plain__phone__v144 | refined, f, k1, k2, cx, cy free | 72 / 0 / 0 / 0 | 5.90 / 6.30 / 6.52 | 0.31 / 0.33 / 0.34 | 1.96 / 2.17 / 2.23 | f 1066.6 (true 1066.7), k1 +0.053 (+0.060), k2 -0.115 (-0.120), middle 359.2, 639.2 | 9 s |
| mug__textured__phone__v144 | real cameras, found lens | 68 | 8.43 / 12.64 / 13.38 | 0.52 / 1.02 / 1.12 | 1.73 / 3.23 / 3.35 |  | 0 s |
| mug__textured__phone__v144 | refined, found lens kept | 68 / 0 / 0 / 0 | 7.41 / 7.90 / 7.99 | 0.25 / 0.33 / 0.44 | 1.46 / 1.77 / 1.84 | f 1074.7 (true 1066.7), k1 +0.020 (+0.060), k2 -0.015 (-0.120), middle 360.4, 640.4 | 83 s |
| mug__textured__phone__v144 | refined, focal free | 68 / 0 / 0 / 0 | 3.58 / 3.95 / 4.23 | 0.25 / 0.32 / 0.42 | 1.45 / 1.70 / 1.75 | f 1065.7 (true 1066.7), k1 +0.020 (+0.060), k2 -0.015 (-0.120), middle 360.4, 640.4 | 5 s |
| mug__textured__phone__v144 | refined, f, k1, k2 free | 68 / 0 / 0 / 0 | 4.80 / 5.12 / 5.24 | 0.25 / 0.32 / 0.44 | 1.49 / 1.75 / 1.79 | f 1066.6 (true 1066.7), k1 +0.057 (+0.060), k2 -0.137 (-0.120), middle 360.4, 640.4 | 6 s |
| mug__textured__phone__v144 | refined, f, k1, k2, cx, cy free | 68 / 0 / 0 / 0 | 5.61 / 5.98 / 6.17 | 0.24 / 0.29 / 0.33 | 1.50 / 1.72 / 1.76 | f 1068.6 (true 1066.7), k1 +0.051 (+0.060), k2 -0.129 (-0.120), middle 359.5, 638.1 | 7 s |
| pocket_box__textured__phone__v144 | real cameras, found lens | 68 | 8.74 / 14.22 / 15.95 | 1.03 / 1.65 / 1.82 | 2.83 / 4.29 / 4.36 |  | 0 s |
| pocket_box__textured__phone__v144 | refined, found lens kept | 68 / 0 / 0 / 0 | 4.50 / 6.12 / 6.43 | 0.56 / 0.63 / 0.65 | 3.09 / 3.54 / 3.78 | f 1055.8 (true 1066.7), k1 -0.000 (+0.060), k2 +0.081 (-0.120), middle 360.4, 640.4 | 82 s |
| pocket_box__textured__phone__v144 | refined, focal free | 68 / 0 / 0 / 0 | 8.23 / 9.40 / 9.89 | 0.55 / 0.62 / 0.65 | 3.14 / 3.55 / 3.70 | f 1065.2 (true 1066.7), k1 -0.000 (+0.060), k2 +0.081 (-0.120), middle 360.4, 640.4 | 6 s |
| pocket_box__textured__phone__v144 | refined, f, k1, k2 free | 68 / 0 / 0 / 0 | 9.53 / 10.75 / 11.12 | 0.54 / 0.62 / 0.66 | 3.16 / 3.61 / 3.70 | f 1065.4 (true 1066.7), k1 +0.056 (+0.060), k2 -0.108 (-0.120), middle 360.4, 640.4 | 6 s |
| pocket_box__textured__phone__v144 | refined, f, k1, k2, cx, cy free | 68 / 0 / 0 / 0 | 10.14 / 11.42 / 11.75 | 0.50 / 0.55 / 0.56 | 3.16 / 3.61 / 3.62 | f 1066.6 (true 1066.7), k1 +0.056 (+0.060), k2 -0.114 (-0.120), middle 358.5, 639.1 | 7 s |
| bracket__plain__phone__v144 | real cameras, found lens | 72 | 13.14 / 14.87 / 15.03 | 0.66 / 1.01 / 1.11 | 1.09 / 1.42 / 1.71 |  | 0 s |
| bracket__plain__phone__v144 | refined, found lens kept | 72 / 0 / 0 / 0 | 12.20 / 13.70 / 13.93 | 0.43 / 0.59 / 0.68 | 0.84 / 1.15 / 1.47 | f 1030.8 (true 1066.7), k1 +0.034 (+0.060), k2 -0.191 (-0.120), middle 360.4, 640.4 | 149 s |
| bracket__plain__phone__v144 | refined, focal free | 72 / 0 / 0 / 0 | 2.64 / 3.64 / 4.95 | 0.40 / 0.48 / 0.56 | 0.84 / 1.02 / 1.25 | f 1060.6 (true 1066.7), k1 +0.034 (+0.060), k2 -0.191 (-0.120), middle 360.4, 640.4 | 6 s |
| bracket__plain__phone__v144 | refined, f, k1, k2 free | 72 / 0 / 0 / 0 | 3.81 / 4.77 / 5.79 | 0.40 / 0.47 / 0.55 | 0.94 / 1.08 / 1.26 | f 1062.5 (true 1066.7), k1 +0.060 (+0.060), k2 -0.136 (-0.120), middle 360.4, 640.4 | 10 s |
| bracket__plain__phone__v144 | refined, f, k1, k2, cx, cy free | 72 / 0 / 0 / 0 | 4.09 / 5.02 / 5.97 | 0.38 / 0.43 / 0.49 | 0.94 / 1.10 / 1.26 | f 1063.2 (true 1066.7), k1 +0.060 (+0.060), k2 -0.134 (-0.120), middle 359.4, 639.7 | 11 s |
| bracket__textured__phone__v144 | real cameras, found lens | 70 | 5.82 / 13.46 / 14.03 | 0.66 / 1.43 / 1.49 | 3.21 / 4.20 / 4.37 |  | 0 s |
| bracket__textured__phone__v144 | refined, found lens kept | 70 / 0 / 0 / 0 | 3.83 / 5.27 / 5.50 | 0.42 / 0.56 / 0.60 | 3.06 / 3.39 / 3.50 | f 1050.2 (true 1066.7), k1 +0.077 (+0.060), k2 -0.399 (-0.120), middle 360.4, 640.4 | 148 s |
| bracket__textured__phone__v144 | refined, focal free | 70 / 0 / 0 / 0 | 3.98 / 5.69 / 6.00 | 0.42 / 0.51 / 0.54 | 3.05 / 3.42 / 3.58 | f 1061.9 (true 1066.7), k1 +0.077 (+0.060), k2 -0.399 (-0.120), middle 360.4, 640.4 | 8 s |
| bracket__textured__phone__v144 | refined, f, k1, k2 free | 70 / 0 / 0 / 0 | 4.99 / 6.31 / 6.45 | 0.43 / 0.51 / 0.52 | 3.07 / 3.45 / 3.61 | f 1063.7 (true 1066.7), k1 +0.072 (+0.060), k2 -0.203 (-0.120), middle 360.4, 640.4 | 8 s |
| bracket__textured__phone__v144 | refined, f, k1, k2, cx, cy free | 70 / 0 / 0 / 0 | 5.38 / 6.60 / 6.73 | 0.40 / 0.47 / 0.48 | 3.07 / 3.44 / 3.60 | f 1064.6 (true 1066.7), k1 +0.071 (+0.060), k2 -0.206 (-0.120), middle 359.7, 639.4 | 10 s |
| pocket_box__plain__phone__v144 | real cameras, found lens | 62 | 2.93 / 6.51 / 6.79 | 0.45 / 0.69 / 0.72 | 1.63 / 2.47 / 2.72 |  | 0 s |
| pocket_box__plain__phone__v144 | refined, found lens kept | 62 / 0 / 0 / 0 | 2.41 / 3.54 / 3.65 | 0.37 / 0.41 / 0.46 | 1.66 / 1.93 / 1.97 | f 1063.6 (true 1066.7), k1 +0.007 (+0.060), k2 +0.104 (-0.120), middle 360.4, 640.4 | 145 s |
| pocket_box__plain__phone__v144 | refined, focal free | 62 / 0 / 0 / 0 | 3.09 / 3.91 / 3.97 | 0.37 / 0.40 / 0.46 | 1.67 / 1.93 / 1.97 | f 1065.8 (true 1066.7), k1 +0.007 (+0.060), k2 +0.104 (-0.120), middle 360.4, 640.4 | 8 s |
| pocket_box__plain__phone__v144 | refined, f, k1, k2 free | 62 / 0 / 0 / 0 | 3.77 / 4.44 / 4.51 | 0.37 / 0.41 / 0.44 | 1.71 / 1.96 / 1.99 | f 1065.6 (true 1066.7), k1 +0.056 (+0.060), k2 -0.112 (-0.120), middle 360.4, 640.4 | 8 s |
| pocket_box__plain__phone__v144 | refined, f, k1, k2, cx, cy free | 62 / 0 / 0 / 0 | 3.92 / 4.57 / 4.61 | 0.34 / 0.37 / 0.38 | 1.71 / 1.92 / 1.98 | f 1065.9 (true 1066.7), k1 +0.056 (+0.060), k2 -0.116 (-0.120), middle 359.3, 640.1 | 8 s |

Object px does not fall. Why (`gauge.py`): the found cameras are wrong in two ways at once. "World scale, shift,
turn": the one move of the whole world that best explains the cameras (all cameras wrong together: the model comes
out moved and a little too big, its shape is not bent). "Object px left": what is left after that move (cameras wrong
against each other: this bends the model).

| case | cameras | object px (median / 95% / worst) | world scale | world shift mm (x, y, z) | world turn degrees | object px left |
|---|---|---|---|---|---|---|
| block__plain__phone__v144 | real | 1.97 / 2.37 / 2.56 | +0.89% | 0.94 (-0.75, -0.54, -0.19) | 0.28 | 0.26 / 0.45 / 0.53 |
| block__plain__phone__v144 | refined_real | 2.04 / 2.33 / 2.41 | +0.89% | 0.97 (-0.75, -0.59, -0.18) | 0.24 | 0.06 / 0.17 / 0.42 |
| block__plain__phone__v144 | refined_real_fk | 2.09 / 2.33 / 2.43 | +1.05% | 0.97 (-0.75, -0.58, -0.19) | 0.24 | 0.06 / 0.16 / 0.38 |
| cup__plain__phone__v144 | real | 1.94 / 2.34 / 2.60 | +0.93% | 0.89 (-0.62, -0.46, -0.45) | 0.20 | 0.50 / 0.84 / 0.89 |
| cup__plain__phone__v144 | refined_real | 1.73 / 1.95 / 2.05 | +0.92% | 0.79 (-0.60, -0.32, -0.42) | 0.16 | 0.10 / 0.23 / 0.29 |
| cup__plain__phone__v144 | refined_real_fk | 1.80 / 2.05 / 2.16 | +1.07% | 0.82 (-0.60, -0.32, -0.46) | 0.16 | 0.08 / 0.19 / 0.29 |
| mug__plain__phone__v144 | real | 2.07 / 3.04 / 3.08 | +1.02% | 1.04 (-0.03, -0.94, -0.45) | 0.36 | 0.50 / 0.94 / 1.11 |
| mug__plain__phone__v144 | refined_real | 1.92 / 2.12 / 2.19 | +1.00% | 0.90 (-0.04, -0.80, -0.43) | 0.31 | 0.08 / 0.19 / 0.30 |
| mug__plain__phone__v144 | refined_real_fk | 1.96 / 2.19 / 2.20 | +1.12% | 0.92 (-0.04, -0.79, -0.46) | 0.31 | 0.08 / 0.16 / 0.23 |
| mug__textured__phone__v144 | real | 1.73 / 3.23 / 3.35 | +0.79% | 0.82 (-0.15, -0.73, -0.36) | 0.26 | 0.86 / 1.63 / 1.74 |
| mug__textured__phone__v144 | refined_real | 1.46 / 1.77 / 1.84 | +0.75% | 0.71 (-0.19, -0.58, -0.35) | 0.21 | 0.16 / 0.25 / 0.49 |
| mug__textured__phone__v144 | refined_real_fk | 1.49 / 1.75 / 1.79 | +0.92% | 0.69 (-0.18, -0.58, -0.33) | 0.21 | 0.11 / 0.21 / 0.45 |
| pocket_box__textured__phone__v144 | real | 2.83 / 4.29 / 4.36 | +1.80% | 1.26 (+0.83, -0.80, -0.49) | 0.64 | 1.11 / 1.90 / 1.95 |
| pocket_box__textured__phone__v144 | refined_real | 3.09 / 3.54 / 3.78 | +1.77% | 1.43 (+0.81, -1.07, -0.48) | 0.53 | 0.15 / 0.33 / 0.52 |
| pocket_box__textured__phone__v144 | refined_real_fk | 3.16 / 3.61 / 3.70 | +1.97% | 1.44 (+0.80, -1.07, -0.54) | 0.53 | 0.13 / 0.28 / 0.56 |
| bracket__plain__phone__v144 | real | 1.09 / 1.42 / 1.71 | +1.02% | 0.23 (-0.14, -0.03, -0.18) | 0.45 | 0.53 / 0.74 / 1.05 |
| bracket__plain__phone__v144 | refined_real | 0.84 / 1.15 / 1.47 | +0.95% | 0.22 (-0.15, +0.04, -0.16) | 0.37 | 0.24 / 0.45 / 0.95 |
| bracket__plain__phone__v144 | refined_real_fk | 0.94 / 1.08 / 1.26 | +1.03% | 0.35 (-0.19, +0.02, -0.29) | 0.38 | 0.09 / 0.17 / 0.59 |
| bracket__textured__phone__v144 | real | 3.21 / 4.20 / 4.37 | +1.22% | 1.54 (-0.99, -1.16, -0.23) | 0.48 | 0.60 / 0.88 / 0.94 |
| bracket__textured__phone__v144 | refined_real | 3.06 / 3.39 / 3.50 | +1.08% | 1.39 (-0.97, -0.98, -0.20) | 0.40 | 0.12 / 0.25 / 0.52 |
| bracket__textured__phone__v144 | refined_real_fk | 3.07 / 3.45 / 3.61 | +1.12% | 1.41 (-0.99, -0.97, -0.26) | 0.40 | 0.07 / 0.17 / 0.45 |
| pocket_box__plain__phone__v144 | real | 1.63 / 2.47 / 2.72 | +0.60% | 0.82 (-0.44, -0.65, -0.21) | 0.35 | 0.41 / 0.68 / 0.73 |
| pocket_box__plain__phone__v144 | refined_real | 1.66 / 1.93 / 1.97 | +0.55% | 0.78 (-0.45, -0.61, -0.19) | 0.34 | 0.09 / 0.16 / 0.22 |
| pocket_box__plain__phone__v144 | refined_real_fk | 1.71 / 1.96 / 1.99 | +0.72% | 0.79 (-0.45, -0.61, -0.22) | 0.34 | 0.08 / 0.14 / 0.18 |
| cup__textured__phone__v144 | real | 1.45 / 2.10 / 2.34 | +0.87% | 0.65 (-0.48, +0.11, -0.43) | 0.25 | 0.55 / 0.96 / 1.22 |
| cup__textured__phone__v144 | refined_real | 1.41 / 1.66 / 1.71 | +0.82% | 0.64 (-0.49, +0.11, -0.40) | 0.25 | 0.12 / 0.28 / 0.51 |
| cup__textured__phone__v144 | refined_real_fk | 1.50 / 1.77 / 1.83 | +0.98% | 0.68 (-0.50, +0.11, -0.45) | 0.25 | 0.09 / 0.19 / 0.53 |
| block__textured__phone__v144 | real | 1.76 / 3.72 / 3.99 | +1.07% | 0.79 (-0.78, +0.03, -0.09) | 0.43 | 0.76 / 1.41 / 1.67 |
| block__textured__phone__v144 | refined_real | 1.73 / 2.08 / 2.26 | +1.14% | 0.76 (-0.75, +0.14, -0.09) | 0.35 | 0.25 / 0.57 / 0.71 |
| block__textured__phone__v144 | refined_real_fk | 1.85 / 2.18 / 2.31 | +1.07% | 0.82 (-0.78, +0.14, -0.21) | 0.35 | 0.08 / 0.26 / 0.35 |
| block__textured__clean | page cameras | 0.59 / 1.39 / 1.83 | +0.01% | 0.04 (-0.03, +0.01, +0.00) | 0.03 | 0.46 / 1.12 / 1.46 |
| block__textured__clean | refined | 0.06 / 0.10 / 0.20 | +0.01% | 0.03 (-0.01, +0.02, -0.01) | 0.01 | 0.03 / 0.07 / 0.14 |
| block__plain__phone | page cameras | 0.53 / 1.41 / 1.99 | +0.00% | 0.05 (+0.03, +0.02, -0.03) | 0.03 | 0.47 / 1.05 / 1.46 |
| block__plain__phone | refined | 0.10 / 0.19 / 0.32 | -0.01% | 0.04 (+0.03, +0.03, +0.00) | 0.02 | 0.05 / 0.14 / 0.44 |
| pocket_box__plain__phone | page cameras | 0.53 / 1.34 / 2.03 | -0.02% | 0.04 (+0.01, +0.03, +0.02) | 0.06 | 0.51 / 1.22 / 1.70 |
| pocket_box__plain__phone | refined | 0.10 / 0.22 / 0.25 | -0.01% | 0.03 (-0.02, +0.03, +0.01) | 0.05 | 0.06 / 0.16 / 0.23 |
| cup__textured__clean | page cameras | 0.63 / 1.70 / 2.67 | +0.03% | 0.03 (+0.00, -0.02, +0.03) | 0.03 | 0.62 / 1.68 / 2.53 |
| cup__textured__clean | refined | 0.07 / 0.14 / 0.20 | +0.02% | 0.03 (-0.01, -0.02, +0.03) | 0.02 | 0.03 / 0.09 / 0.12 |
| cup__plain__phone | page cameras | 0.67 / 1.57 / 2.45 | -0.00% | 0.06 (-0.05, +0.03, -0.00) | 0.06 | 0.62 / 1.53 / 2.23 |
| cup__plain__phone | refined | 0.09 / 0.20 / 0.24 | -0.01% | 0.03 (-0.02, -0.00, +0.02) | 0.03 | 0.07 / 0.19 / 0.24 |

Downstream from real cameras (`table.py scores real_ref real_page`; "page cameras" here = real found cameras and
found lens, "refined" = refined with f, k1, k2 free). The "true cameras" column of this table is NOT a ceiling (true
cameras through the found lens): ignore it.

Cells: volume overlap / cavity recall / false carve / result-to-truth 95% mm. Outlines are the TRUE ones.
| case | method | page cameras | refined cameras | change in overlap | true cameras (ceiling) |
|---|---|---|---|---|---|
| block__plain__phone__v144 | outline, strict | 0.904 / 0.12 / 0.000 / 4.61 | 0.900 / 0.12 / 0.000 / 4.71 | -0.004 | 0.913 / 0.12 / 0.015 / 4.63 |
| block__plain__phone__v144 | outline, 8% | 0.828 / 0.00 / 0.000 / 6.53 | 0.824 / 0.00 / 0.000 / 6.61 | -0.004 |  |
| block__textured__phone__v144 | outline, strict | 0.898 / 0.08 / 0.003 / 5.01 | 0.894 / 0.07 / 0.001 / 5.01 | -0.004 | 0.912 / 0.11 / 0.007 / 4.99 |
| block__textured__phone__v144 | outline, 8% | 0.829 / 0.00 / 0.000 / 6.40 | 0.828 / 0.00 / 0.000 / 6.34 | -0.001 |  |
| cup__plain__phone__v144 | outline, strict | 0.231 / 0.00 / 0.040 / 12.94 | 0.235 / 0.00 / 0.017 / 12.85 | +0.004 | 0.223 / 0.00 / 0.091 / 12.99 |
| cup__plain__phone__v144 | outline, 8% | 0.233 / 0.00 / 0.001 / 13.53 | 0.232 / 0.00 / 0.000 / 13.49 | -0.001 |  |
| cup__plain__phone__v144 | mono (from strict) | 0.655 / 0.88 / 0.070 / 4.04 | 0.649 / 0.87 / 0.039 / 4.92 | -0.006 |  |
| cup__textured__phone__v144 | outline, strict | 0.235 / 0.00 / 0.029 / 12.73 | 0.238 / 0.00 / 0.009 / 12.83 | +0.003 | 0.224 / 0.00 / 0.087 / 12.87 |
| cup__textured__phone__v144 | outline, 8% | 0.234 / 0.00 / 0.000 / 13.32 | 0.233 / 0.00 / 0.000 / 13.02 | -0.000 |  |
| cup__textured__phone__v144 | stereo (from 8%) | 0.828 / 0.98 / 0.068 / 1.21 | 0.831 / 0.99 / 0.069 / 1.07 | +0.003 |  |
| mug__plain__phone__v144 | outline, strict | 0.250 / 0.00 / 0.057 / 11.10 | 0.256 / 0.00 / 0.028 / 11.16 | +0.007 | 0.248 / 0.00 / 0.088 / 11.22 |
| mug__plain__phone__v144 | outline, 8% | 0.253 / 0.00 / 0.008 / 11.44 | 0.254 / 0.00 / 0.004 / 11.35 | +0.001 |  |
| mug__textured__phone__v144 | outline, strict | 0.249 / 0.00 / 0.072 / 11.24 | 0.260 / 0.00 / 0.023 / 11.11 | +0.011 | 0.247 / 0.00 / 0.092 / 11.56 |
| mug__textured__phone__v144 | outline, 8% | 0.255 / 0.00 / 0.010 / 11.12 | 0.257 / 0.00 / 0.002 / 11.47 | +0.002 |  |
| pocket_box__textured__phone__v144 | outline, strict | 0.728 / 0.05 / 0.014 / 6.27 | 0.720 / 0.03 / 0.002 / 6.35 | -0.008 | 0.761 / 0.05 / 0.010 / 5.78 |
| pocket_box__textured__phone__v144 | outline, 8% | 0.675 / 0.00 / 0.001 / 7.97 | 0.671 / 0.00 / 0.001 / 8.37 | -0.004 |  |

The same results scored again after the world move of the table above is undone (`gauge_score.py`; this uses truth
and is a diagnosis, not a method). Cells: as they are | world move undone.

| cup__textured__phone__v144 | real_page | outline, strict | 0.235 / 0.00 / 0.029 / 12.73 | 0.232 / 0.00 / 0.058 / 12.62 | scale +0.87%, shift 0.65 mm, turn 0.25 deg |
| cup__textured__phone__v144 | real_page | stereo | 0.828 / 0.98 / 0.068 / 1.21 | 0.880 / 0.98 / 0.050 / 0.86 | scale +0.87%, shift 0.65 mm, turn 0.25 deg |
| cup__textured__phone__v144 | real_ref | outline, strict | 0.238 / 0.00 / 0.009 / 12.83 | 0.240 / 0.00 / 0.025 / 12.75 | scale +0.98%, shift 0.68 mm, turn 0.25 deg |
| cup__textured__phone__v144 | real_ref | stereo | 0.831 / 0.99 / 0.069 / 1.07 | 0.912 / 0.98 / 0.036 / 0.75 | scale +0.98%, shift 0.68 mm, turn 0.25 deg |
| pocket_box__textured__phone__v144 | real_page | outline, strict | 0.728 / 0.05 / 0.014 / 6.27 | 0.765 / 0.07 / 0.016 / 5.51 | scale +1.80%, shift 1.26 mm, turn 0.64 deg |
| pocket_box__textured__phone__v144 | real_ref | outline, strict | 0.720 / 0.03 / 0.002 / 6.36 | 0.766 / 0.02 / 0.002 / 5.53 | scale +1.97%, shift 1.44 mm, turn 0.53 deg |
| cup__plain__phone__v144 | real_page | outline, strict | 0.231 / 0.00 / 0.040 / 12.94 | 0.233 / 0.00 / 0.056 / 12.89 | scale +0.93%, shift 0.89 mm, turn 0.20 deg |
| cup__plain__phone__v144 | real_page | mono | 0.655 / 0.88 / 0.070 / 4.04 | 0.646 / 0.87 / 0.093 / 4.29 | scale +0.93%, shift 0.89 mm, turn 0.20 deg |
| cup__plain__phone__v144 | real_ref | outline, strict | 0.235 / 0.00 / 0.017 / 12.85 | 0.241 / 0.00 / 0.023 / 12.73 | scale +1.07%, shift 0.82 mm, turn 0.16 deg |
| cup__plain__phone__v144 | real_ref | mono | 0.649 / 0.87 / 0.039 / 4.93 | 0.646 / 0.85 / 0.059 / 5.11 | scale +1.07%, shift 0.82 mm, turn 0.16 deg |

## Learned
1. **From the bench's page cameras the step works on every case tried (17: textured, plain, glossy, clean, phone).**
   Median position error 1.99 to 2.87 mm becomes 0.19 to 0.53 mm, turn 0.25 to 0.36 degrees becomes 0.02 to 0.06,
   object px 0.47 to 0.73 becomes 0.06 to 0.16 (worst frame 2.67 px becomes at most 0.76). 96 to 311 s for 72 frames,
   nearly all of it flattening, SIFT and matching; the adjustment is 6 to 16 s. Plain objects are no problem because
   the features are the print on the sheet, not the object.
2. **Stereo gets back what camera error cost it; plain surfaces are not helped.** Textured: cup 0.896 to 0.937, cup
   phone 0.873 to 0.909, pocket box 0.967 to 0.982, bracket 0.975 to 0.987, block 0.993 to 0.994, all at the
   true-camera level, with less false carve (cup 0.055 to 0.032). Plain phone: block 0.784 to 0.783, pocket box
   0.756 to 0.754, cup 0.537 to 0.560. Stereo's damage to plain surfaces is not a camera problem.
3. **Mono and the strict outline carve lose their false carve.** Mono: cup textured 0.660 to 0.733, cup plain phone
   0.564 to 0.596 (false carve 0.113 to 0.056), bracket 0.865 to 0.886, block textured 0.967 to 0.977; no change on
   block, plate and pocket box plain phone (within 0.002). Strict carve false carve: 0.078 to 0.089 becomes 0.023 to
   0.028 on the cups. The tolerant 8% carve does not change (within 0.002).
4. **Half the frames is enough for the cameras.** 36 frames: 0.13 to 0.47 mm, 0.04 to 0.15 px, in 36 to 77 s.
   Stereo on the cup with 36 frames: 0.869 with page cameras, 0.921 refined (more gain than at 72 frames, +0.052
   against +0.041). Wider pairing (70 degrees) changes nothing.
5. **From the cameras scan-fresh really finds, the step fixes the cameras against each other and the lens, and
   cannot fix the page's own frame.** Ten cases: object px left after taking out one world move falls from 0.26 to
   1.11 to 0.06 to 0.13 (f, k1, k2 free); the focal length found is 0.0 to 0.4% off where the pipeline's was up to
   3.4% off; k1 lands within 0.012 of 0.060. But every case keeps a world that is 0.6 to 2.0% too big, 0.2 to 1.5 mm
   shifted and 0.2 to 0.6 degrees turned, exactly as the found cameras had it, so scored against truth nothing
   moves: strict carve -0.008 to +0.011, stereo on the cup 0.828 to 0.831. With that world move undone by hand the
   same stereo results score 0.880 (found cameras) and 0.912 (refined), the +0.03 the bench cameras showed. The
   bench's page cameras have no such shared error (scale within 0.03%, shift 0.03 to 0.06 mm), which is why round 1
   never saw it.
6. **Wild frames.** Page cameras spoiled by 8 mm, 30 mm and a sheet read the wrong way round were all noticed by the
   refinement itself (sheet gap 16, 65 and 403 px against at most 1.4 px for good frames) and given cameras 0.14 to
   0.44 mm off from features alone; no other frame was touched. The outline check catches a camera moved 6 mm or
   more (always), 4 mm (3 of 6), 391 mm (always, overlap 0.000), and misses 3 mm and less.

## What failed or is weak
- Real found cameras: no gain against truth (fact 5). The step keeps the page's frame by design, and that frame is
  what is wrong there.
- With the found lens kept, position error stays large (block textured 10.2 mm, bracket plain 12.2 mm): the focal
  length error is swallowed by camera distance. Free the focal length when the lens is a found one.
- Freeing f, k1, k2 makes the position error in mm look worse on some cases (cup textured v144 1.74 to 4.50 mm)
  while object px left gets better (0.12 to 0.09): position along the view ray trades against scale. Position in mm
  is a poor yardstick for real cameras; use object px left.
- Alignment by similarity in place of the prior: 0.5 to 1.5 px of shared shift (table 2).
- Features from raw frames: worse and leaves frames unrefined (table 2 notes).
- The first outline check (intersection over union) gave 6 false alarms on the bracket; replaced.
- Mono on 36 frames (18 depth pictures) is poor with any cameras: cup plain phone 0.423 and 0.418.
- No honest run dropped a frame, so "dropped" is only tested by the spoiled cameras of table 5, and those were
  repaired, not dropped. The drop path (wild page camera and too few features) never fired.

## Not run
- No real video. "Real" means scan-fresh's finder on the bench's renders.
- Outlines are the true ones everywhere, also in the outline check. A found cutout is worse; the check's 4 to 6 mm
  threshold is for true outlines.
- Stereo and mono on refined cameras: 8 cases (4 textured clean, 4 plain phone) plus stereo on cup textured phone.
  Not on the other 11 of the default set. From real cameras: stereo on one case, mono on one case.
- 8 cases of the default set were not refined at all: plate_hole, relief_block textured clean; cylinder, bracket,
  relief_block plain phone; and cup plain clean, lump glossy clean, pocket_box textured phone of the extras.
- Fewer than 36 frames. A sheet mostly hidden by a big object. A bare table with no sheet (that is pagefree's job).
- A wild frame that comes from the real finder (none occurred in ten cases). Rolling shutter, zoom or focus that
  changes during the video (one lens for all frames is assumed).
- Settings (sigma 3.5, 35 degrees, 3000 features, limits 12 / 6 / 3 px, wild at 8 px) were set on cup and block
  cases while looking at truth. The other 13 bench cases and the 10 real ones were run once with those settings.
- The refinement was not fed back into scan-fresh's own carve or cutouts.

## Commands (from this folder; `export OMP_NUM_THREADS=2 PYTHONPATH=../../bench`)
    python3 refine.py CASE... [every=2 tag=half] [lens=f,k1,k2] [mode=align] [feat=frame] [sigma=3.5]
    python3 measure.py CASE [TAG]                   # camera error against truth
    python3 gauge.py CASE [cams_real.npz cams_refined_real_fk.npz ...]   # error with the world move taken out
    python3 table.py cams [TAG]                     # table 1 / 4
    python3 variants.py CASE...                     # table 2
    python3 shadow.py WORLD CASE... [cams=refined|noisy|refined_TAG] [every=2]   # a case copy with other cameras
    ./downstream.sh WORLD "carve stereo mono" CASE...                   # round 1 methods, unchanged, on that copy
    python3 table.py scores WORLD [PAGE_WORLD]      # tables 3, 4, 6
    python3 checks.py DATA/cams/worlds/WORLD/cases/CASE                 # outline check
    python3 wild.py page CASE ; python3 wild.py outline DATA/cams/worlds/ref/cases/CASE      # table 5
    python3 real_run.py CASE__v144...               # table 6 (needs cams_real.npz from track "real")
    python3 gauge_score.py WORLD CASE CAMERA_FILE   # results scored with the world move undone
The order everything was run in: `cams_track_runs.sh` (to its half-frame loop), then `resume.sh`, `resume2.sh`
(stopped by hand in its last loop), `resume3.sh`, then the two `feat=frame` runs.
Files written into the bench's case folders: `cams_refined.npz` (17 cases), `cams_refined_half.npz` and
`cams_refined_half70.npz` (8), `cams_refined_framefeat.npz` (2), `cams_refined_real[_f|_fk|_fkc].npz` (10 v144 cases).
Everything else is under `DATA/cams/` (work, worlds, logs).

## For the next agent (one combined method)
- Run this step first and give every cue the refined cameras. It costs 1.5 to 5 minutes at 72 frames, about one at
  36, and needs only frames, lens and page cameras. `np.load(case.dir / "cams_refined.npz")`: use `R`, `t`, `K`,
  `dist`, and leave out frames with `keep` false. Or make a shadow world with `shadow.py` and run any round 1 script
  unchanged with `SCAN_DEPTH_DATA=DATA/cams/worlds/ref` and its "noisy" option.
- With refined cameras the strict outline carve is as good as with true cameras, so the 8% tolerance stereo starts
  from is no longer needed for camera error. It may still be wanted for bad cutouts. Not tried here.
- Camera error is not why stereo hurts plain surfaces or why mono cuts thin walls. Those need the texture gate and
  the cue combination, not better cameras.
- The sparse points of the adjustment (`points` in the file, 3600 to 5700 of them, mostly on the sheet, some on a
  textured object) are free and exact to a fraction of a mm. Nobody used them as a depth cue or a check.
- When the cameras come from scan-fresh's real finder, free the lens (`lens=f,k1,k2`), and do not expect a gain
  against truth until the finder's frame is fixed: its world is about 1% too big and 0.2 to 1.5 mm off, the same in
  ten cases. That is a page finder matter (sheet size or sheet corners as it believes them), worth more than any
  camera refinement: undoing it took the cup's stereo from 0.83 to 0.88 before refinement and 0.91 after. A scale of
  1% is also a 1% wrong part for a CAD user. Feature tracks cannot see scale; only the sheet can.
- Judge real cameras by `gauge.py`'s "object px left", not by position in mm.
