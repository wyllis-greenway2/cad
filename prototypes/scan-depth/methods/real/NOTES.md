# Track "real": round 1's methods started from what the real pipeline finds

Throwaway prototype. Meant to learn: round 1 started every run from outlines taken from the truth, the exact lens and
imitated page cameras. What do scan-fresh's real page finder, lens fit and outlines give on the same shapes, and what
is left of stereo and mono when they start from those?

All numbers are from `bench/score.py` against truth, from scripts in this folder, run on 2027-01-01.
Data: `DATA/real/` (work folders, logs, the job queue) and the cases under `DATA/cases/`,
`DATA = /tmp/claude-0/s/895284824290/scratchpad/scan-depth-data`.

## Running log (the results section below is written from it)

1. `run.py` on a default phone case (72 frames, 15 degrees apart), unchanged: FAILS. cup plain phone: 2 of 4 tried
   frames recognised, 10 positions after following, "too few views of the whole object against the page"
   (`DATA/real/work/cup__plain__phone.72frames.log`). The follower needs close frames, as BENCH.md warns.
2. So `make_dense.py` renders the same rings with 144 frames each (432 video frames, 2.5 degrees apart) and keeps
   every 6th as the bench case (72 frames, 24 a ring). Cases `<shape>__<look>__phone__v144`.
3. `run.py` unchanged on cup textured v144: runs through (353 s on two cores), but `pages_fast.sheet_shape` says the
   sheet is 1.354 long (A4 is 1.414): it measures with a guessed focal of 700 where the bench's lens is 600 at that
   size, and misses its own 0.05 snap to A4 by 0.01. The page is then believed 284.2 mm long.
4. `pages_a4.py` gives the page finder that one answer (A4) and changes nothing else. All tables are from that
   pipeline; the unchanged run is kept as `__asis` for one comparison.
5. The session was interrupted once (machine restart, 12:53) in the middle of two stereo runs; they were run again
   from the start. Nothing else was run twice.
6. Ten cases went through: cup, mug, block, bracket, pocket_box, each textured and plain, all as `__phone__v144`.

## What is in each case folder (`DATA/cases/<shape>__<look>__phone__v144/`)
`cams_real.npz` (K, dist for 720 x 1280, R, t in mm, ok), `masks_real.npz` (masks, ok, and the depth network's first
outlines), `hull_real.npz`, `hull_real_strict.npz` (baseline.py's format), `real.json`, `real_measure.json`.
Variant folders `<case>__<CODE>` (cameras, lens, outlines: R found, T true, N imitated) hold the swapped cameras in
the "noisy" slot, so round 1's `stereo/run.py CASE noisy` and `mono/run_all.py noisy=1 steady=drop CASE` ran unchanged.
"Placed" scores move the result by one rigid move (about 1 mm, found with truth; a scoring aid only).

## Results

### Short table: round 1's methods from the imitated start (NTT) and from the found start (RRR)
Cells: volume overlap / cavity recall / false carve. README column: round 1's number for the same shape (stereo was
run there on textured clean, mono on plain phone, 72 sparse frames).

| case | method | README round 1 overlap | outline 8%: imitated start (NTT) | found start (RRR) | pipeline's own model | method from NTT | method from RRR | RRR placed | 95% mm NTT / RRR |
|---|---|---|---|---|---|---|---|---|---|
| block plain | mono | 0.968 | 0.847 / 0.00 / 0.001 | 0.813 / 0.00 / 0.007 | 0.835 / 0.75 / 0.032 | 0.958 / 0.57 / 0.009 | 0.934 / 0.64 / 0.015 | 0.925 / 0.39 / 0.016 | 1.31 / 1.81 |
| block textured | stereo | 0.993 (clean) | 0.855 / 0.00 / 0.001 | 0.814 / 0.00 / 0.007 | 0.837 / 0.74 / 0.032 | 0.990 / 0.98 / 0.004 | 0.952 / 0.87 / 0.017 | 0.961 / 0.76 / 0.009 | 0.39 / 1.22 |
| bracket plain | mono | 0.861 | 0.658 / 0.00 / 0.003 | 0.519 / 0.00 / 0.007 | 0.445 / 0.02 / 0.025 | 0.868 / 0.43 / 0.025 | 0.698 / 0.14 / 0.092 | 0.699 / 0.15 / 0.091 | 3.37 / 6.88 |
| bracket textured | stereo | 0.975 (clean) | 0.651 / 0.00 / 0.002 | 0.490 / 0.02 / 0.053 | 0.421 / 0.02 / 0.056 | 0.977 / 0.99 / 0.009 | 0.848 / 0.98 / 0.088 | 0.917 / 0.97 / 0.048 | 0.43 / 2.22 |
| cup plain | mono | 0.564 | 0.239 / 0.00 / 0.002 | 0.231 / 0.00 / 0.012 | 0.237 / 0.05 / 0.021 | 0.628 / 0.86 / 0.107 | 0.631 / 0.87 / 0.105 | 0.656 / 0.87 / 0.085 | 4.50 / 4.46 |
| cup textured | stereo | 0.896 (clean) | 0.239 / 0.00 / 0.002 | 0.232 / 0.00 / 0.015 | 0.238 / 0.05 / 0.015 | 0.869 / 0.97 / 0.045 | 0.822 / 0.98 / 0.084 | 0.856 / 0.99 / 0.062 | 1.21 / 1.24 |
| mug plain | mono | 0.605 | 0.263 / 0.00 / 0.002 | 0.252 / 0.00 / 0.011 | 0.258 / 0.05 / 0.018 | 0.611 / 0.86 / 0.162 | 0.595 / 0.87 / 0.167 | 0.644 / 0.87 / 0.124 | 5.19 / 4.35 |
| mug textured | stereo | 0.898 (clean) | 0.263 / 0.00 / 0.003 | 0.252 / 0.00 / 0.026 | 0.257 / 0.06 / 0.024 | 0.876 / 0.98 / 0.053 | 0.755 / 0.97 / 0.135 | 0.808 / 0.98 / 0.097 | 1.03 / 1.56 |
| pocket_box plain | mono | 0.890 | 0.695 / 0.00 / 0.001 | 0.675 / 0.00 / 0.005 | 0.710 / 0.26 / 0.024 | 0.859 / 0.86 / 0.103 | 0.855 / 0.85 / 0.088 | 0.849 / 0.80 / 0.088 | 6.64 / 5.26 |
| pocket_box textured | stereo | 0.967 (clean) | 0.711 / 0.00 / 0.001 | 0.696 / 0.12 / 0.032 | 0.694 / 0.26 / 0.024 | 0.971 / 0.93 / 0.006 | 0.887 / 0.89 / 0.051 | 0.910 / 0.87 / 0.039 | 0.89 / 2.00 |

### Swaps (one part true at a time). Code = cameras, lens, outlines

| case | method | TTT | NTT | TTR | TRR | RRT | RTR | RRR | RRR placed | RRT placed |
|---|---|---|---|---|---|---|---|---|---|---|
| block textured | stereo |  | 0.990 / 0.98 / 0.004 | 0.986 / 0.99 / 0.010 |  | 0.956 / 0.87 / 0.012 |  | 0.952 / 0.87 / 0.017 | 0.961 / 0.76 / 0.009 | 0.969 / 0.76 / 0.001 |
| block textured | outline strict |  | 0.917 / 0.05 / 0.006 | 0.882 / 0.25 / 0.057 |  | 0.898 / 0.08 / 0.003 |  | 0.881 / 0.23 / 0.048 | 0.861 / 0.15 / 0.056 | 0.892 / 0.01 / 0.001 |
| bracket plain | mono |  | 0.868 / 0.43 / 0.025 | 0.700 / 0.14 / 0.104 |  | 0.851 / 0.36 / 0.013 |  | 0.698 / 0.14 / 0.092 | 0.699 / 0.15 / 0.091 | 0.858 / 0.41 / 0.011 |
| bracket plain | outline strict |  | 0.817 / 0.05 / 0.013 | 0.579 / 0.01 / 0.095 |  | 0.793 / 0.04 / 0.007 |  | 0.570 / 0.01 / 0.086 | 0.569 / 0.02 / 0.088 | 0.794 / 0.07 / 0.006 |
| bracket textured | stereo |  | 0.977 / 0.99 / 0.009 | 0.939 / 1.00 / 0.059 |  | 0.882 / 0.97 / 0.041 |  | 0.848 / 0.98 / 0.088 | 0.917 / 0.97 / 0.048 | 0.940 / 0.96 / 0.005 |
| bracket textured | outline strict |  | 0.809 / 0.06 / 0.017 | 0.524 / 0.04 / 0.170 |  | 0.753 / 0.13 / 0.032 |  | 0.503 / 0.05 / 0.173 | 0.515 / 0.03 / 0.157 | 0.787 / 0.05 / 0.003 |
| cup plain | mono |  | 0.628 / 0.86 / 0.107 | 0.616 / 0.87 / 0.136 |  | 0.655 / 0.88 / 0.070 |  | 0.631 / 0.87 / 0.105 | 0.656 / 0.87 / 0.085 | 0.703 / 0.88 / 0.030 |
| cup plain | outline strict |  | 0.229 / 0.00 / 0.073 | 0.225 / 0.01 / 0.096 |  | 0.231 / 0.00 / 0.040 |  | 0.226 / 0.00 / 0.073 | 0.235 / 0.00 / 0.044 | 0.241 / 0.00 / 0.004 |
| cup textured | stereo | 0.915 / 0.99 / 0.037 | 0.869 / 0.97 / 0.045 | 0.896 / 0.99 / 0.060 | 0.881 / 0.98 / 0.070 | 0.828 / 0.98 / 0.068 | 0.815 / 0.99 / 0.086 | 0.822 / 0.98 / 0.084 | 0.856 / 0.99 / 0.062 | 0.862 / 0.99 / 0.047 |
| cup textured | outline strict | 0.241 / 0.00 / 0.022 | 0.225 / 0.00 / 0.086 | 0.216 / 0.01 / 0.134 | 0.212 / 0.02 / 0.148 | 0.235 / 0.00 / 0.029 | 0.221 / 0.00 / 0.096 | 0.219 / 0.00 / 0.106 | 0.225 / 0.00 / 0.088 | 0.240 / 0.00 / 0.010 |
| mug textured | stereo |  | 0.876 / 0.98 / 0.053 | 0.884 / 0.98 / 0.068 |  | 0.767 / 0.98 / 0.115 |  | 0.755 / 0.97 / 0.135 | 0.808 / 0.98 / 0.097 | 0.819 / 0.98 / 0.079 |
| mug textured | outline strict |  | 0.254 / 0.00 / 0.071 | 0.242 / 0.02 / 0.121 |  | 0.249 / 0.00 / 0.072 |  | 0.237 / 0.01 / 0.131 | 0.243 / 0.01 / 0.112 | 0.259 / 0.00 / 0.041 |
| pocket_box textured | stereo |  | 0.971 / 0.93 / 0.006 | 0.934 / 0.95 / 0.049 | 0.930 / 0.95 / 0.055 | 0.903 / 0.86 / 0.022 | 0.888 / 0.88 / 0.048 | 0.887 / 0.89 / 0.051 | 0.910 / 0.87 / 0.039 | 0.925 / 0.85 / 0.009 |
| pocket_box textured | outline strict |  | 0.765 / 0.03 / 0.005 | 0.687 / 0.28 / 0.161 | 0.685 / 0.28 / 0.166 | 0.728 / 0.05 / 0.014 | 0.676 / 0.24 / 0.147 | 0.675 / 0.24 / 0.151 | 0.703 / 0.25 / 0.130 | 0.743 / 0.02 / 0.003 |

### Tracking and lens apart, px on the object (camcost.py)
| case | what | object px med / 95% | after placing px med / 95% | scene offset mm |
|---|---|---|---|---|
| cup textured | RR found cameras and lens | 1.40 / 2.90 | 0.85 / 1.83 | 0.67 |
| cup textured | RT tracking alone | 1.53 / 3.08 | 0.94 / 1.96 | 0.73 |
| cup textured | TR lens alone | 0.17 / 0.45 | 0.16 / 0.33 | 0.08 |
| cup textured | NT imitation | 0.70 / 2.01 | 0.70 / 1.97 | 0.08 |
| cup plain | RR found cameras and lens | 1.84 / 3.17 | 0.83 / 1.72 | 0.92 |
| cup plain | RT tracking alone | 1.91 / 3.41 | 0.97 / 1.91 | 0.96 |
| cup plain | TR lens alone | 0.17 / 0.39 | 0.16 / 0.30 | 0.06 |
| cup plain | NT imitation | 0.62 / 1.90 | 0.61 / 1.86 | 0.04 |
| pocket_box textured | RR found cameras and lens | 2.97 / 5.05 | 1.53 / 3.20 | 1.28 |
| pocket_box textured | RT tracking alone | 3.07 / 5.23 | 1.61 / 3.40 | 1.32 |
| pocket_box textured | TR lens alone | 0.23 / 0.40 | 0.17 / 0.31 | 0.08 |
| pocket_box textured | NT imitation | 0.59 / 1.35 | 0.55 / 1.27 | 0.08 |
| mug textured | RR found cameras and lens | 1.66 / 4.12 | 0.99 / 2.68 | 0.87 |
| mug textured | RT tracking alone | 1.74 / 4.21 | 1.11 / 2.78 | 0.88 |
| mug textured | TR lens alone | 0.22 / 0.39 | 0.22 / 0.39 | 0.01 |
| mug textured | NT imitation | 0.66 / 1.81 | 0.66 / 1.77 | 0.06 |
| mug plain | RR found cameras and lens | 2.04 / 3.85 | 0.89 / 1.90 | 1.08 |
| mug plain | RT tracking alone | 2.11 / 4.03 | 1.02 / 2.06 | 1.11 |
| mug plain | TR lens alone | 0.17 / 0.40 | 0.16 / 0.31 | 0.07 |
| mug plain | NT imitation | 0.58 / 1.68 | 0.59 / 1.66 | 0.03 |
| block textured | RR found cameras and lens | 1.84 / 3.71 | 0.98 / 2.18 | 0.81 |
| block textured | RT tracking alone | 1.87 / 3.73 | 0.89 / 2.12 | 0.85 |
| block textured | TR lens alone | 0.35 / 0.62 | 0.21 / 0.45 | 0.18 |
| block textured | NT imitation | 0.58 / 1.39 | 0.55 / 1.26 | 0.03 |
| block plain | RR found cameras and lens | 1.89 / 2.97 | 0.61 / 1.05 | 0.95 |
| block plain | RT tracking alone | 1.93 / 3.14 | 0.76 / 1.23 | 0.95 |
| block plain | TR lens alone | 0.19 / 0.28 | 0.17 / 0.27 | 0.03 |
| block plain | NT imitation | 0.58 / 1.27 | 0.55 / 1.15 | 0.05 |
| pocket_box plain | RR found cameras and lens | 1.68 / 2.90 | 0.52 / 1.14 | 0.83 |
| pocket_box plain | RT tracking alone | 1.72 / 2.98 | 0.60 / 1.24 | 0.84 |
| pocket_box plain | TR lens alone | 0.15 / 0.25 | 0.14 / 0.22 | 0.03 |
| pocket_box plain | NT imitation | 0.51 / 1.47 | 0.47 / 1.35 | 0.01 |
| bracket textured | RR found cameras and lens | 3.04 / 5.71 | 0.94 / 2.33 | 1.54 |
| bracket textured | RT tracking alone | 3.06 / 5.84 | 0.96 / 2.38 | 1.56 |
| bracket textured | TR lens alone | 0.16 / 0.35 | 0.08 / 0.22 | 0.10 |
| bracket textured | NT imitation | 0.51 / 1.23 | 0.52 / 1.20 | 0.02 |
| bracket plain | RR found cameras and lens | 0.92 / 2.47 | 0.80 / 2.07 | 0.30 |
| bracket plain | RT tracking alone | 1.07 / 2.77 | 0.83 / 2.14 | 0.48 |
| bracket plain | TR lens alone | 0.38 / 0.75 | 0.21 / 0.54 | 0.20 |
| bracket plain | NT imitation | 0.47 / 1.32 | 0.47 / 1.31 | 0.02 |

### A. Cameras and lens found by the real pipeline (sheet known to be A4), against truth

Located: frames the page finder recognised by SIFT, of the 24 it tries (every 18th of 432). Followed: positions track.py ended with, of 144 (every 3rd frame). Object px: truth mesh corners through the found camera and found lens against the true ones, median / 95%. 'After placing': the same once one rigid move of the whole scene is taken out. Imitation: the bench's noisy cameras on the same 72 frames.

| case | located | followed | focal off | bend k1, k2 (true 0.06, -0.12) | position mm med / 95% | turn deg med / 95% | object px med / 95% | scene offset mm | after placing px med / 95% | imitation: mm med | px med / 95% | after placing |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| block plain | 12 | 142 | +0.1% | 0.024, -0.081 | 5.28 / 6.14 | 0.33 / 0.49 | 1.89 / 2.97 | 0.95 | 0.61 / 1.05 | 2.06 | 0.57 / 1.26 | 0.54 / 1.15 |
| block textured | 5 | 144 | -3.2% | 0.053, -0.192 | 11.14 / 14.12 | 0.65 / 1.11 | 1.84 / 3.71 | 0.81 | 0.98 / 2.18 | 2.31 | 0.58 / 1.39 | 0.55 / 1.26 |
| bracket plain | 6 | 144 | -3.4% | 0.034, -0.191 | 13.14 / 14.87 | 0.66 / 1.01 | 0.92 / 2.47 | 0.30 | 0.80 / 2.07 | 2.28 | 0.47 / 1.32 | 0.47 / 1.31 |
| bracket textured | 8 | 140 | -1.5% | 0.077, -0.399 | 5.82 / 13.46 | 0.66 / 1.43 | 3.04 / 5.71 | 1.54 | 0.94 / 2.33 | 2.53 | 0.51 / 1.22 | 0.52 / 1.20 |
| cup plain | 10 | 144 | -0.6% | 0.017, 0.033 | 3.17 / 5.75 | 0.31 / 0.58 | 1.84 / 3.17 | 0.92 | 0.83 / 1.72 | 2.78 | 0.62 / 1.90 | 0.61 / 1.86 |
| cup textured | 7 | 144 | -0.9% | 0.023, -0.023 | 3.03 / 4.83 | 0.40 / 0.54 | 1.40 / 2.90 | 0.67 | 0.85 / 1.83 | 2.79 | 0.70 / 2.01 | 0.70 / 1.97 |
| mug plain | 9 | 144 | -0.4% | 0.046, -0.204 | 4.16 / 7.80 | 0.43 / 0.75 | 2.04 / 3.85 | 1.08 | 0.89 / 1.90 | 2.26 | 0.58 / 1.68 | 0.59 / 1.66 |
| mug textured | 9 | 137 | +0.8% | 0.020, -0.015 | 8.43 / 12.64 | 0.52 / 1.02 | 1.66 / 4.12 | 0.87 | 0.99 / 2.68 | 2.92 | 0.64 / 1.79 | 0.64 / 1.75 |
| pocket_box plain | 7 | 125 | -0.3% | 0.007, 0.104 | 2.93 / 6.51 | 0.45 / 0.69 | 1.68 / 2.90 | 0.83 | 0.52 / 1.14 | 2.44 | 0.51 / 1.43 | 0.48 / 1.31 |
| pocket_box textured | 8 | 137 | -1.0% | -0.000, 0.081 | 8.74 / 14.22 | 1.03 / 1.65 | 2.97 / 5.05 | 1.28 | 1.53 / 3.20 | 2.17 | 0.60 / 1.34 | 0.56 / 1.26 |

### B. Outlines found by the real pipeline against masks_true (72 frames a case, 720 x 1280)

Too big / too small: found-only and true-only pixels as a share of the true outline's area, mean over frames. Edge: mean distance of the found edge from the true edge in px, minus = inside. 'Far out' is found-only area more than 2.5 px outside the true edge, and how much of that lies on the page in the object's own shadow. 'Deep in' is true area missed more than 2.5 px inside the edge.

| case | overlap (IoU) median / worst | frames under 0.90 | too big | too small | edge px mean | edge px by ring: low / middle / high | far out | of it in shadow | deep in |
|---|---|---|---|---|---|---|---|---|---|
| block plain | 0.965 / 0.906 | 0 | 1.4% | 2.3% | -0.34 | -1.5 / -0.4 / +0.8 | 0.4% | 0.2% | 1.0% |
| block textured | 0.967 / 0.909 | 0 | 1.4% | 2.4% | -0.37 | -1.6 / -0.3 / +0.8 | 0.4% | 0.2% | 1.0% |
| bracket plain | 0.951 / 0.791 | 10 | 4.9% | 1.8% | +0.91 | +0.8 / +0.8 / +1.2 | 3.2% | 0.3% | 0.8% |
| bracket textured | 0.936 / 0.693 | 14 | 5.6% | 3.3% | +0.69 | +0.1 / +1.0 / +0.9 | 3.5% | 0.4% | 2.1% |
| cup plain | 0.981 / 0.953 | 0 | 0.7% | 1.5% | -0.52 | -1.7 / -0.3 / +0.4 | 0.1% | 0.1% | 0.5% |
| cup textured | 0.975 / 0.947 | 0 | 0.8% | 1.8% | -0.56 | -1.4 / -0.8 / +0.6 | 0.2% | 0.1% | 0.8% |
| mug plain | 0.980 / 0.948 | 0 | 0.9% | 1.3% | -0.25 | -1.2 / -0.1 / +0.5 | 0.2% | 0.1% | 0.3% |
| mug textured | 0.971 / 0.935 | 0 | 1.2% | 1.8% | -0.39 | -1.3 / -0.7 / +0.7 | 0.4% | 0.1% | 0.7% |
| pocket_box plain | 0.974 / 0.933 | 0 | 1.1% | 1.8% | -0.27 | -1.6 / -0.4 / +0.6 | 0.3% | 0.1% | 0.7% |
| pocket_box textured | 0.970 / 0.804 | 7 | 1.2% | 3.8% | -1.07 | -4.0 / -0.2 / +0.5 | 0.4% | 0.1% | 2.3% |

mug plain, handle: in the 63 frames that show over 150 px of it, 1.5% of the handle's pixels are missed (body: 1.2%); more than half of it is missed in 0 frames.

mug textured, handle: in the 59 frames that show over 150 px of it, 4.5% of the handle's pixels are missed (body: 1.4%); more than half of it is missed in 1 frames.

The first outlines (depth network on 60 frames, before GrabCut), same measures:

| case | frames measured | overlap median / worst | too big | too small | edge px mean |
|---|---|---|---|---|---|
| block plain | 31 | 0.925 / 0.813 | 0.4% | 7.9% | -3.02 |
| block textured | 31 | 0.950 / 0.779 | 1.6% | 5.7% | -1.23 |
| bracket plain | 31 | 0.953 / 0.837 | 0.8% | 5.8% | -1.62 |
| bracket textured | 31 | 0.948 / 0.748 | 2.0% | 5.7% | -0.97 |
| cup plain | 31 | 0.949 / 0.814 | 0.9% | 4.5% | -3.28 |
| cup textured | 31 | 0.953 / 0.916 | 1.1% | 3.5% | -2.75 |
| mug plain | 31 | 0.959 / 0.810 | 2.0% | 3.3% | -1.19 |
| mug textured | 32 | 0.957 / 0.895 | 1.7% | 3.1% | -1.28 |
| pocket_box plain | 29 | 0.942 / 0.739 | 1.7% | 6.0% | -1.71 |
| pocket_box textured | 29 | 0.950 / 0.820 | 0.7% | 5.6% | -2.79 |


The full tables C and D (every variant, with extra volume and distances) are printed by `table.py`.

### The unchanged pipeline (no A4 hint), cup textured only
Sheet believed 284.2 mm long, focal +4.9%, bend 0.164, 0.742, cameras 32.9 mm and 2.8 degrees off at the median,
13.7 px on the object (5.1 px after placing). Its own model: overlap 0.156, false carve 0.359. Not usable.

## Learned
- The default 72-frame phone videos (15 degrees a step) do not go through: the page follower loses the page
  (cup plain: 10 positions, stops). One case tried. With 2.5 degree steps all ten cases run (118 to 301 s of pipeline each after the page finder).
- `pages_fast.sheet_shape` misjudges the sheet on this lens (1.354 for A4) and the whole scan is then 4% off.
- Lens: focal -3.4% to +0.8%, bend never right (k1 0.00 to 0.08 for 0.06, k2 -0.40 to +0.10 for -0.12), and it
  hardly matters: the cameras soak it up. Lens alone moves the object 0.15 to 0.38 px.
- Cameras: 0.9 to 3.0 px on the object at the median, where the imitation gives 0.5 to 0.7. About half is one
  rigid offset of the whole scene (0.3 to 1.5 mm); after it 0.5 to 1.5 px is left. The error is smooth (next kept
  frame correlation 0.8, imitation 0) and grows with height above the page (high ring, high points: 1 to 1.8 px).
- Outlines: overlap 0.94 to 0.98 at the median. Low ring 1.2 to 4 px too small (the foot at the page and its
  shadow are cut off), high ring 0.4 to 0.8 px too big. Own shadow on the page is almost never taken as object
  (0.1 to 0.4% of the area). The mug's handle is kept (1.5% and 4.5% of it missed). The bracket is the failure:
  in low views the inner corner is bridged (up to 26% too big) and the upright's top is cut (up to 22% missing).
- A strict carve from found outlines cuts true material: false carve 0.01 to 0.17 (block and pocket box plain 0.01, the rest 0.05 to 0.17) where true outlines give 0.005
  to 0.02. Mono starts from the strict carve.
- Stereo from the found start: hollows are still found (cavity recall 0.87 to 0.98), overlap drops 0.04 to 0.13
  (cup 0.869 to 0.822, mug 0.876 to 0.755, pocket box 0.971 to 0.887, block 0.990 to 0.952, bracket 0.977 to 0.848).
  Cameras cost most (cup 0.07, mug 0.11, pocket box 0.07, block 0.03, bracket 0.10 with true outlines), outlines
  0.00 to 0.04, lens 0.00 to 0.015. A third to a half of the camera cost is the rigid offset.
- Mono from the found start: unchanged on cup, mug, pocket box (within 0.02), block 0.958 to 0.934, bracket 0.868
  to 0.698. On the bracket it is the outlines (true outlines with found cameras: 0.851).
- The pipeline's own model is the outline carve: cup 0.24, mug 0.26, pocket box 0.69 to 0.71, block 0.84, bracket
  0.42 to 0.45 (worse than the bench's carve of true outlines, 0.66, because of the bridged corner).

## Not run
- No real video. Dense renders (432 frames) instead of the bench's default 72.
- The unchanged pipeline on more than one case. All tables have the A4 hint.
- Swaps: full set on cup textured and pocket box textured; RRT and TTR only on mug, block, bracket textured and
  cup, bracket plain; none on mug, block, pocket box plain. TTT only on cup textured.
- Mono on textured only on cup (RRR: 0.521). Stereo on plain: not run.
- Shadow carve and shading from the found start. Repeat runs (round 1 says repeats differ by about 0.01).
- The other files `cams_refined_real*.npz` in the cases are another track's, not used here.

## Commands (from this folder, two threads)
    ./queue.sh &                      # runs DATA/real/queue.txt line by line; touch DATA/real/queue.stop to end
    ./job.sh pipe cup__textured       # dense render, baseline, pages_a4.py, run.py from calibrate.py on
    ./job.sh adapt cup__textured__phone__v144            # adapt.py, measure.py
    ./job.sh var cup__textured__phone__v144 RRR NTT RRT TTR RTR TRR TTT
    ./job2.sh stereo2 cup__textured__phone__v144 RRR NTT  # ../stereo/run.py CASE__CODE noisy, two at once
    ./job.sh mono cup__plain__phone__v144 RRR NTT         # ../mono/run_depth.py, run_all.py noisy=1 steady=drop
    python3 results.py <case>...; python3 table.py; python3 summary.py; python3 camcost.py <case>...; python3 camshape.py <case>...
    ./chain.sh "cup__textured" asis   # the unchanged run.py
Pictures: `pictures/` (found outline red on true green; cuts: truth green, start blue, result red).
