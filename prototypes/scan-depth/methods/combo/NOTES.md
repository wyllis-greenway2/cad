# Track "combo": one method from the cues that held up

Throwaway prototype, 2027-01-01, CPU only. `python3 combo.py CASE [key=value ...]` runs cameras, outline hull,
stereo, one-picture depth and clean-up in one go and scores the result with `bench/score.py`.
Everything here was developed on the round 1 default set only (ten shapes, textured clean and plain phone). No
case named `heldout_*`, no look `wood`, `faint`, `logo` or `ceramic`, and not the real mug were opened, rendered or
scored by this track.

**Read first:** every number is from the bench's TRUE outlines (`masks_true`) and its imitated page cameras, unless
a row says "found". Settings were chosen while looking at truth scores of these same ten shapes.

## The method in fifteen lines
1. **Cameras.** The page cameras are refined with feature tracks (`methods/cams/refine.py`, unchanged). The step
   counts as a success when at least 90% of the frames were refined and their features miss by under 1.5 px (rms,
   median over frames); otherwise the page cameras are used as given. A frame the step marks `keep = false` is dropped.
2. **Start hull.** Outline carve with those cameras on a 1 mm grid. With refined cameras no view may disagree
   (tolerance 0); with page cameras 8% may. A second carve at 8% is only the range stereo searches in.
3. Every later step only removes material from the start hull.
4. **Stereo.** Depth maps by round 1's plane sweep (`methods/stereo`, unchanged, pyramid and careful choice).
5. **Gate per region.** A pixel's depth counts only if it matched at full size with score over 0.7, AND at least 60%
   of the object's pixels in the 21 px window round it did the same (a window mostly off the object counts as 75%
   on it), AND it lies in a connected region of such pixels of which 30% or more reach 80%. Half and quarter size
   matches never carve.
6. The kept depths go through round 1's confirmation (2 of 8 neighbour views within 1.5 mm) and its vote on the
   grid. A grid point is "judged by stereo" when 3 or more views measured it AND at least half of the hull's grid
   points in the 9 mm cube round it were measured so (the gate again, on the grid); there the vote's value stands.
7. Unjudged points deep inside, within 8 mm of judged ones, get round 1's smooth skin (`relax`).
8. **One-picture depth** (Depth Anything V2 Small, `methods/mono`, unchanged network, fit and vote) starts from the
   field stereo left, every frame, frames with a collapsed fit dropped (`steady=drop`).
9. **Never through what stereo measured:** in a pixel whose line of sight first meets skin that stereo moved
   (put more than 0.5 mm under the hull's), mono's depth is set to that skin. And mono may not change a grid point
   stereo judged.
10. **Two votes.** Careful (65% of the views see the point more than 1 mm in front of their surface) counts
    everywhere. Bold (50% of the views, up to 1 mm behind) counts only within 6 mm of the start hull's skin: caps
    over flat tops, shallow dents, inner corners.
11. **Wall limit.** Skin that mono did not call air (or only in patches under 40 grid points) is confirmed skin.
    Mono never digs within 3 mm of confirmed skin (unless an opening is nearer than that skin).
12. **Floor limit.** Mono never digs lower than 3 mm above the page.
13. What was dug must touch the outside and be over 300 mm3; smaller pockets are dropped.
14. **Clean-up.** Only the dug region's edge is smoothed (signed distance, 0.8 mm blur); stereo's surface and the
    hull's skin are left as they are. The largest connected piece is kept (`baseline.mesh_of`).
15. **Own shadow** (`methods/shading/selfshadow.py`) is an option (`shadow=1`), off by default: its proven-empty
    wedge lies inside what mono dug anyway (see "Own-shadow check").

## Frozen settings (2027-01-01), the defaults in `combo.py`
| key | value | what |
|---|---|---|
| cameras | refined | page cameras refined by feature tracks; `page` = as given |
| lens | (empty) | lens numbers the refinement may change; `f,k1,k2` for a found lens |
| tolerance / tolerance_page | 0.0 / 0.08 | share of views that may disagree in the start hull, refined / page cameras |
| thick, grow, outlines | 0, 0, true | see "Tried and dropped"; `outlines=real` = scan-fresh's found outlines |
| full_score, window, share | 0.7, 21 px, 0.6 | the per-region gate |
| on_least | 0.75 | the window counts as at least this much on the object |
| share_core, core_part | 0.8, 0.3 | a region counts only if this part of it reaches share_core |
| sizes, sizes_page | "1", "1" | match sizes that count: full size only, with refined and with page cameras |
| min_views | 3 | measured views for stereo to judge a grid point |
| region, region_share | 9 grid points, 0.5 | the gate on the grid: share of judged points in the cube round a point |
| moved | 0.5 mm | stereo "moved" the skin where its field is this far under the start hull's |
| fill | 1 | smooth skin near judged points |
| mono_step | 1 | every frame |
| trunc, margin, kmin, frac | 6, 1, 4, 0.65 | careful vote (round 1's "careful") |
| bold_margin, bold_frac, bold_depth | -1, 0.5, 6 mm | bold vote and how deep under the hull's skin it counts |
| wall, floor | 3 mm, 3 mm | limits on mono |
| min_opening, min_dug | 40 grid points, 300 mm3 | |
| shadow, dark_margin | 0, 0.05 | own-shadow wedge off |
| open, smooth | 0, 0.8 mm | clean-up |

## Result on the default 20 cases (2027-01-01, frozen settings, page ("noisy") cameras given, true outlines)
Cells: volume overlap / cavity recall / false carve / result-to-truth 95% in mm. Round 1 columns are read from
the files those tracks saved (outline: `baseline.json`; stereo: `result_stereo_noisy.json`; mono: its
`score_mono_noisy_drop.json`), all with the page cameras as given; combo refines the cameras itself.
"Combo's start hull" is step 2 alone (strict carve, refined cameras).

| case | outline strict (round 1) | outline 8% (round 1) | combo's start hull | stereo alone | mono alone | combo | bar |
|---|---|---|---|---|---|---|---|
| block textured clean | 0.934 / 0.07 / 0.011 / 4.38 | 0.856 / 0.00 / 0.001 / 5.70 | 0.937 / 0.01 / 0.003 / 4.34 | 0.993 / 1.00 / 0.006 / 0.33 | 0.967 / 0.73 / 0.017 / 1.01 | 0.996 / 1.00 / 0.004 / 0.26 | ok |
| cylinder textured clean | 0.945 / 0.04 / 0.020 / 3.52 | 0.933 / 0.00 / 0.001 / 4.45 | 0.957 / 0.02 / 0.007 / 3.55 | 0.991 / 1.00 / 0.005 / 0.30 | 0.973 / 1.00 / 0.027 / 0.64 | 0.989 / 1.00 / 0.011 / 0.28 | ok |
| cup textured clean | 0.225 / 0.00 / 0.089 / 13.03 | 0.239 / 0.00 / 0.002 / 13.44 | 0.241 / 0.00 / 0.023 / 12.86 | 0.896 / 0.98 / 0.055 / 0.87 | 0.660 / 0.93 / 0.203 / 2.67 | 0.910 / 0.99 / 0.064 / 0.52 | ok |
| mug textured clean | 0.251 / 0.00 / 0.081 / 11.35 | 0.263 / 0.00 / 0.003 / 11.37 | 0.267 / 0.00 / 0.024 / 11.11 | 0.898 / 0.98 / 0.050 / 0.86 | 0.651 / 0.95 / 0.258 / 2.55 | 0.913 / 0.99 / 0.060 / 0.51 | ok |
| bowl textured clean | 0.204 / 0.01 / 0.060 / 32.20 | 0.203 / 0.00 / 0.004 / 32.68 | 0.211 / 0.00 / 0.023 / 32.09 | 0.903 / 0.99 / 0.020 / 0.77 | 0.662 / 0.97 / 0.255 / 2.39 | 0.949 / 1.00 / 0.035 / 0.29 | ok |
| bracket textured clean | 0.811 / 0.05 / 0.026 / 6.31 | 0.658 / 0.00 / 0.003 / 10.59 | 0.823 / 0.02 / 0.006 / 6.34 | 0.975 / 1.00 / 0.014 / 0.37 | 0.867 / 0.51 / 0.045 / 2.94 | 0.990 / 1.00 / 0.009 / 0.32 | ok |
| plate_hole textured clean | 0.818 / 0.09 / 0.018 / 5.20 | 0.746 / 0.00 / 0.003 / 6.97 | 0.817 / 0.02 / 0.006 / 5.31 | 0.986 / 0.99 / 0.006 / 0.36 | 0.906 / 0.68 / 0.031 / 1.67 | 0.988 / 0.99 / 0.010 / 0.31 | ok |
| pocket_box textured clean | 0.777 / 0.01 / 0.010 / 5.37 | 0.710 / 0.00 / 0.001 / 6.78 | 0.782 / 0.01 / 0.003 / 5.32 | 0.967 / 0.95 / 0.013 / 0.62 | 0.802 / 0.94 / 0.185 / 8.11 | 0.982 / 0.95 / 0.006 / 0.52 | ok |
| relief_block textured clean | 0.917 / 0.05 / 0.010 / 4.90 | 0.844 / 0.00 / 0.001 / 6.79 | 0.922 / 0.02 / 0.002 / 4.95 | 0.987 / 0.95 / 0.006 / 0.43 | 0.963 / 0.72 / 0.015 / 1.18 | 0.989 / 0.95 / 0.007 / 0.44 | ok |
| lump textured clean | 0.962 / 0.05 / 0.020 / 0.73 | 0.957 / 0.00 / 0.000 / 1.62 | 0.975 / 0.03 / 0.007 / 0.33 | 0.984 / 0.98 / 0.013 / 0.44 | 0.961 / 0.71 / 0.034 / 1.07 | 0.990 / 0.98 / 0.009 / 0.23 | ok |
| block plain phone | 0.938 / 0.07 / 0.007 / 4.31 | 0.854 / 0.00 / 0.001 / 5.78 | 0.940 / 0.03 / 0.003 / 4.43 | 0.784 / 0.20 / 0.127 / 6.96 | 0.968 / 0.69 / 0.014 / 1.53 | 0.981 / 0.75 / 0.003 / 1.50 | ok |
| cylinder plain phone | 0.946 / 0.08 / 0.021 / 3.42 | 0.935 / 0.00 / 0.001 / 4.35 | 0.957 / 0.04 / 0.008 / 3.53 | 0.823 / 0.20 / 0.141 / 8.42 | 0.965 / 0.82 / 0.028 / 0.99 | 0.988 / 0.96 / 0.010 / 0.52 | ok |
| cup plain phone | 0.227 / 0.00 / 0.078 / 13.37 | 0.239 / 0.00 / 0.002 / 13.07 | 0.240 / 0.00 / 0.027 / 12.71 | 0.537 / 0.90 / 0.264 / 15.86 | 0.564 / 0.81 / 0.113 / 6.16 | 0.599 / 0.80 / 0.030 / 6.25 | ok |
| mug plain phone | 0.255 / 0.00 / 0.071 / 10.80 | 0.263 / 0.00 / 0.003 / 10.93 | 0.268 / 0.00 / 0.021 / 10.90 | 0.542 / 0.87 / 0.236 / 15.27 | 0.605 / 0.83 / 0.124 / 5.25 | 0.631 / 0.80 / 0.034 / 5.98 | ok |
| bowl plain phone | 0.205 / 0.01 / 0.059 / 31.90 | 0.203 / 0.00 / 0.004 / 32.58 | 0.212 / 0.00 / 0.023 / 32.02 | 0.551 / 0.87 / 0.135 / 26.83 | 0.687 / 0.95 / 0.187 / 2.43 | 0.828 / 0.97 / 0.075 / 2.79 | ok |
| bracket plain phone | 0.820 / 0.04 / 0.015 / 6.39 | 0.658 / 0.00 / 0.003 / 10.51 | 0.823 / 0.02 / 0.006 / 6.39 | 0.641 / 0.66 / 0.236 / 8.29 | 0.861 / 0.41 / 0.035 / 3.59 | 0.899 / 0.50 / 0.008 / 3.08 | ok |
| plate_hole plain phone | 0.820 / 0.05 / 0.013 / 5.23 | 0.744 / 0.00 / 0.004 / 7.08 | 0.820 / 0.02 / 0.007 / 5.18 | 0.868 / 0.67 / 0.043 / 5.57 | 0.912 / 0.65 / 0.020 / 1.69 | 0.956 / 0.82 / 0.007 / 1.20 | ok |
| pocket_box plain phone | 0.776 / 0.03 / 0.008 / 5.21 | 0.711 / 0.00 / 0.001 / 6.77 | 0.779 / 0.01 / 0.003 / 5.34 | 0.756 / 0.90 / 0.181 / 5.96 | 0.890 / 0.91 / 0.088 / 6.17 | 0.944 / 0.89 / 0.025 / 2.15 | ok |
| relief_block plain phone | 0.921 / 0.07 / 0.007 / 4.80 | 0.843 / 0.00 / 0.001 / 6.79 | 0.923 / 0.03 / 0.003 / 4.83 | 0.879 / 0.91 / 0.086 / 5.36 | 0.965 / 0.72 / 0.013 / 1.35 | 0.959 / 0.51 / 0.003 / 3.53 | ok |
| lump plain phone | 0.962 / 0.07 / 0.021 / 0.69 | 0.955 / 0.00 / 0.000 / 1.57 | 0.974 / 0.03 / 0.008 / 0.39 | 0.907 / 0.51 / 0.076 / 6.90 | 0.945 / 0.92 / 0.054 / 3.40 | 0.976 / 0.86 / 0.021 / 1.52 | ok |

**The bar** (never below the outline carve by more than 0.01; at least the better of stereo and mono within 0.02):
met on all 20 cases, by overlap. Where combo is not the best column:
- relief_block plain phone: 0.959 against mono's 0.965 (inside the 0.02), and worse on the other measures: cavity
  recall 0.51 against 0.72, surface 95% 3.53 mm against 1.35. The wall limit and the 1 mm bold margin keep combo
  off the 2 mm relief that mono alone digs.
- cylinder textured clean: 0.989 against stereo's 0.991; false carve 0.011 against 0.005 (the strict hull).
- cup, mug, bowl textured clean: overlap is up on stereo alone but false carve is up too (0.064 / 0.060 / 0.035
  against 0.055 / 0.050 / 0.020).
- cup and mug plain phone stay poor (0.599, 0.631): mono's hollow is 10 to 15 mm too shallow. Recall (0.80) is
  a little under stereo alone (0.90, 0.87), which digs more and wrongly (false carve 0.26, 0.24).
- lump, pocket_box, cup, mug plain phone: cavity recall is 0.01 to 0.06 under the better single method.

Earlier full runs, kept for the record (`DATA/combo/results_first/`, `results_second/`): the first had rule 9
stop mono at all judged skin (plain cup 0.554, plain pocket box 0.913); the second had the window-share gate
without the floor and dense core (plain bowl 0.584 against 0.828 now; plain mug 0.640 against 0.631 now, the one
case the final gate made worse; plain pocket box 0.940 against 0.944; plain cup 0.596 against 0.599; plain relief
block 0.957 against 0.959; the other cases that run finished moved by 0.001 or less. It was stopped before the
plain lump).


## How the settings were reached (development runs, `dev/sweep.py`; all scored with `bench/score.py`)
Cells: volume overlap / cavity recall / false carve. These were runs during development; the final method differs
from some of them in later choices, so compare only within a row.

**Start hull.** Strict (tolerance 0) against 8% with refined cameras:
| case | strict start | 8% start | 8% start, strict carve taken only where it removes a thick layer (`thick=1`) |
|---|---|---|---|
| cup textured clean | 0.922 / 0.99 / 0.052 | 0.939 / 0.99 / 0.025 | 0.933 / 0.99 / 0.032 |
| block plain phone | 0.981 / 0.74 / 0.003 | not run | 0.937 / 0.85 / 0.022 (`thick=2`: 0.930) |
| cup plain phone | 0.606 / 0.80 / 0.030 | not run | 0.473 / 0.66 / 0.003 |
The 8% hull is about 0.6 mm fat on a block (result to truth, median 0.56 mm) and mono digs a plain cup worse from
it, so strict won. It costs a thin-walled textured shape about 0.02 (false carve 0.05 against 0.03).

**Stereo gate, first version** (window share 0.6 only; no floor on the window, no dense core, no grid gate).
Share of the object's pixels: matched at full size, kept by the gate, confirmed; share of the hull's grid points judged:
| case | full size | gated | confirmed | judged |
|---|---|---|---|---|
| cup textured clean | 0.846 | 0.802 | 0.789 | 0.923 |
| block textured clean | 0.909 | 0.887 | 0.878 | 0.271 |
| pocket_box textured clean | 0.879 | 0.853 | 0.840 | 0.436 |
| cup plain phone | 0.151 | 0.064 | 0.055 | 0.012 |
| block plain phone | 0.134 | 0.007 | 0.001 | 0.001 |
| pocket_box plain phone | 0.216 | 0.019 | 0.005 | 0.014 |
- How right a depth is (within 1.5 mm of truth, `dev/gate_stats.py`, round 1 depth maps on refined cameras): cup
  textured, full size, score over 0.85: 0.93; half size 0.33 to 0.55; quarter size 0.21 to 0.27. Where the local
  share is over 0.6: 0.90 right; under 0.45: 0.25 to 0.40. On plain phone cases a depth is right in 0.16 to 0.67
  of pixels whatever the local share, so the gate has to keep nearly all of it out, and it does.
- With the gate, stereo does nothing on the plain block (same score with `stereo=0`: 0.946 and 0.946).
- The little that passes on plain hollow shapes is not free: pocket box plain 0.927 with stereo, 0.944 with
  `stereo=0`; cup plain 0.606 with, 0.599 without. `min_views=5`: pocket box plain 0.938, cup plain 0.607, but
  textured worse (cup 0.918 to 0.913, pocket box 0.983 to 0.981), so 3 stayed. `share=0.7`: 0.941 and 0.591.
- `sizes=1,2` (half size may carve too): cup textured 0.921 against 0.922. No gain, so off.

**Stereo gate, what the plain bowl showed.** The first full run gave the plain bowl 0.584 (with `stereo=0`: 0.828;
mono alone in round 1: 0.687): 6.7% of its pixels passed the gate, 1.3% of the grid was judged, and those patches
stood in mono's way. Volume overlap, same mono settings in every row:
| gate | bowl plain | cup plain | pocket_box plain | cup textured | pocket_box textured | bowl textured |
|---|---|---|---|---|---|---|
| window share 0.6, grid gate 0.5 | 0.584 | 0.596 | 0.940 | 0.910 | 0.982 | 0.948 |
| window share 0.8 | 0.828 | 0.599 | 0.944 | 0.800 | 0.978 | 0.952 |
| grid gate 0.7 | 0.765 | 0.594 | 0.944 | 0.873 | 0.976 | 0.949 |
| window share 0.8 and grid gate 0.7 | 0.828 | 0.599 | 0.944 | 0.763 | 0.960 | 0.953 |
| min_views 5 | 0.601 | not run | not run | not run | not run | not run |
| dense core 0.3 | 0.693 | 0.590 | 0.944 | 0.910 | 0.982 | 0.948 |
| dense core 0.3, no grid gate | 0.659 | 0.581 | 0.943 | 0.918 | 0.983 | 0.948 |
| dense core 0.3, window floor 0.75 (chosen) | 0.828 | 0.599 | 0.944 | 0.910 | 0.982 | 0.949 |
| the same, dense core 0.5 | 0.828 | 0.599 | 0.944 | 0.910 | 0.982 | 0.949 |
| stereo off | 0.828 | 0.599 | 0.944 | | | |
- A stricter share or grid gate frees the plain shapes but loses the textured cup's inside, where the window share
  is 0.6 to 0.8 (0.910 to 0.800 and 0.873).
- What passed on the plain bowl sat at the outline (`dev/edge_stats.py`): 64% of its gated pixels are within 8 px of
  the hull's outline and 43% have a window less than 75% on the object (plain cup 35% and 24%, plain pocket box 30%
  and 25%, textured cup 9% and 5%). A thin matched edge along the outline filled "60% of the object's pixels" of a
  window that was half off the object. Counting such a window as at least 75% on the object closes that.
- With the chosen gate nothing of stereo is left on the three plain cases (gated share 0.000 to 0.002, judged
  0.000): the scores are those of `stereo=0` to the last digit.
- Two other measures were looked at and do NOT tell right from wrong among the gated depths on plain objects:
  the match's lead over other depths (`dev/lead_stats.py`: right in 0.60 to 0.68 of pixels in every lead bin on the
  bowl, 0.68 to 0.75 on the cup) and two-way texture in the window (`dev/corner_stats.py`: gated pixels on plain
  objects have the same values as on the textured cup).
- The grid gate is kept as a second guard although the three plain cases no longer need it; it costs the textured
  cup 0.008. Without it and with the window floor: not run.

**Mono inside the bounds.** Plain phone cases:
| case | mono alone (round 1) | careful vote only | bold vote everywhere | two votes, bold margin 0 | two votes, bold margin -1 (chosen) |
|---|---|---|---|---|---|
| cup | 0.564 / 0.81 / 0.113 | 0.569 / 0.77 / 0.028 | 0.645 / 0.84 / 0.030 | 0.593 / 0.79 / 0.029 | 0.606 / 0.80 / 0.030 |
| pocket_box | 0.890 / 0.91 / 0.088 | 0.907 / 0.74 / 0.025 | 0.828 / 0.82 / 0.129 | 0.916 / 0.78 / 0.025 | 0.927 / 0.82 / 0.025 |
| block | 0.968 / 0.69 / 0.014 | 0.951 / 0.22 / 0.003 | 0.969 / 0.55 / 0.003 | 0.969 / 0.55 / 0.003 | 0.981 / 0.74 / 0.003 |
| lump (stereo off) | 0.945 / 0.92 / 0.054 | 0.974 / 0.06 / 0.008 | not run | 0.984 / 0.78 / 0.012 | 0.976 / 0.86 / 0.021 |
| bracket (stereo off) | 0.861 / 0.41 / 0.035 | 0.825 / 0.03 / 0.006 | not run | 0.867 / 0.31 / 0.007 | 0.899 / 0.50 / 0.008 |
| bowl (stereo off) | 0.687 / 0.95 / 0.187 | 0.709 / 0.90 / 0.046 | not run | 0.795 / 0.95 / 0.069 | 0.828 / 0.97 / 0.075 |
| plate_hole (stereo off) | 0.912 / 0.65 / 0.020 | 0.855 / 0.26 / 0.007 | not run | 0.906 / 0.56 / 0.007 | 0.956 / 0.82 / 0.007 |
| mug (stereo off) | 0.605 / 0.83 / 0.124 | 0.589 / 0.75 / 0.021 | not run | 0.620 / 0.78 / 0.023 | 0.631 / 0.80 / 0.034 |
- The bold vote everywhere digs the plain cup better (0.645) and the pocket box worse (0.828: its pocket comes out
  12 to 14 mm too deep). The network's depth in a hollow is wrong by about 10 mm either way, and no vote setting
  fixes both. The bounds make the damage small (false carve 0.03 where mono alone had 0.11), not the depth right.
- Bold vote to 10 mm under the skin instead of 6: pocket box 0.897 (false carve 0.050), block the same. 6 stayed.
- Bold margin -0.5: between the two columns on every shape (plate_hole 0.909, lump 0.981). -1 wins on seven
  shapes and loses 0.008 on the lump, where it digs 1 mm into true surface (false carve 0.012 to 0.021).
- `wall=2`: cup 0.572 against 0.569, pocket box 0.911 against 0.907. Kept at 3 (the real mug's guess; not tuned).
- `floor=2`, `min_opening=10`: no change on cup and pocket box. `smooth=0`: within 0.003.
- `open=1` (dug region loses parts under 3 grid points thick) cost the block 0.005 and was turned off.
- Every second frame (`mono_step=2`): cup 0.609 against 0.642 in the same setting. Every frame stayed.

**Mono next to stereo.** Before rule 9, mono dug 9.6 cm3 under the textured pocket box's measured floor (0.939
against 0.983 with mono off, false carve 0.053). With rule 9 it digs nothing there (0.983).
Rule 9 first stopped mono at ALL skin stereo judged. On plain objects the few patches stereo judges (1% of the
grid) then blocked mono: plain cup 0.606 to 0.554, plain pocket box 0.927 to 0.913. Two changes followed, each
run on four cases (cup and pocket box, plain phone and textured clean; overlap):
| setting | cup plain | pocket_box plain | cup textured | pocket_box textured |
|---|---|---|---|---|
| stop at all judged skin, no gate on the grid | 0.554 | 0.913 | 0.918 | 0.983 |
| stop at all judged skin, grid gate 0.3 | 0.575 | 0.927 | 0.916 | 0.983 |
| stop at all judged skin, grid gate 0.5 | 0.589 | 0.940 | 0.910 | 0.982 |
| stop only at skin stereo moved, no grid gate | 0.585 | 0.926 | 0.918 | 0.983 |
| stop only at skin stereo moved, grid gate 0.5 (chosen) | 0.596 | 0.940 | 0.910 | 0.982 |
The grid gate takes stereo off the plain pocket box almost fully (0.944 with `stereo=0`) and costs the textured
cup 0.008: there it drops some right points at the edge of what stereo saw, and mono then digs 2.1 cm3 (false
carve 0.056 to 0.064). Grid gate 0.3 with the chosen stop rule was not run.

**Own-shadow check** (`shadow=1`, `dev/wedge_check.py`): the wedge is 124.3 cm3 on the plain cup and 12.5 cm3 on
the plain pocket box; 0.965 and 0.879 of it lies inside what mono dug. Adding the rest moves overlap from 0.606
to 0.609 and from 0.927 to 0.928. So mono passes the check where there is a wedge, and the wedge adds nothing
worth its assumptions (one lamp fixed to the page; track mug found it carves nothing on real video). Off.

## Other runs (2027-01-01, frozen settings unless a row says otherwise)
Cells: volume overlap / cavity recall / false carve / result-to-truth 95% in mm.

**Forced fallback: page cameras as given** (`cameras=page`; start hull at 8%; the success test itself never failed):
| case | combo, page cameras | combo, page cameras, half and quarter size matches count (`sizes_page=1,2,4`) | round 1, same cameras | combo, refined |
|---|---|---|---|---|
| cup textured clean | 0.501 / 0.70 / 0.007 / 15.59 | 0.882 / 0.98 / 0.032 / 0.99 | stereo 0.896 | 0.910 |
| cup plain phone | 0.432 / 0.60 / 0.013 / 10.40 | 0.380 / 0.62 / 0.158 / 17.99 | mono 0.564 | 0.599 |
| block plain phone | 0.930 / 0.88 / 0.002 / 2.06 | 0.862 / 0.36 / 0.043 / 5.79 | mono 0.968, outline strict 0.938 | 0.981 |
**The fallback misses the bar on all three.** With page cameras only 59% of the textured cup's pixels match at
full size (85% with refined cameras), the gate keeps 36%, and stereo is left with holes that mono fills badly.
Letting coarser matches count mends the textured cup and breaks the plain ones (they pass the gate: plain cup
gated share 0.48). No gate was found that is right for both with unrefined cameras. Frozen: full size only.
The other 17 cases were not run with page cameras.

**Found outlines, found cameras and lens** (track real's `__phone__v144__RRR` cases: 72 frames, its own outlines
`masks_real`, its cameras refined here with f, k1, k2 free; `outlines=real lens=f,k1,k2`):
| case | combo, strict start | combo, 8% start (`tolerance=0.08`) | track real's table, same case, round 1 method, 8% hull, cameras not refined |
|---|---|---|---|
| cup textured phone | 0.421 / 0.64 / 0.107 / 19.54 | 0.401 / 0.59 / 0.034 / 20.22 | stereo 0.822 / 0.98 / 0.084 |
| cup plain phone | 0.646 / 0.88 / 0.087 / 4.19 | 0.430 / 0.65 / 0.035 / 9.40 | mono 0.631 / 0.87 / 0.105 |
| bracket plain phone | 0.686 / 0.16 / 0.089 / 7.27 | 0.565 / 0.06 / 0.116 / 8.95 | mono 0.698 / 0.14 / 0.092 |
- **Textured phone cup: combo fails (0.421 against 0.822 for round 1 stereo).** Textured with the phone look is
  not in the default set, so the gate never saw it. Only 55% of its pixels match at full size over 0.7 and the
  gate keeps 18%; stereo judges 22% of the grid and the hollow stays half full. Diagnosis runs on this case only
  (no setting was changed from them): first-version gate 0.480; `sizes=1,2 full_score=0.5` 0.572 (gated 0.79);
  `mono=0` 0.278. So loosening the gate helps but does not reach round 1's stereo, whose coarse matches and 8% hull
  carry this case. Not looked into further: it would be tuning on a case outside the default set.
- Plain cup and bracket: about the same as round 1's mono from the same start (0.646 and 0.686 against 0.631 and
  0.698). The strict start is better than 8% on all three here, with false carve of 0.09 to 0.11 from the found
  outlines.
- `dev/lead_stats.py` on the textured phone cup gave "right 0.018", which cannot be so; its truth depth maps do not
  line up with these cameras or this lens. That number is not used.

**Round 1 columns rescored** (`table.py check=1`, log in `DATA/combo/logs/table_check.log`): the saved meshes of
the strict outline, 8% outline, stereo and mono rows were scored again with `bench/score.py`: all 80 (20 cases, four
columns) came out the same as the saved numbers.


## Fragile, and what nobody checked
- **The gate was never tried on a partly textured object.** The default set is all texture or none. The window
  (21 px), share (0.6), window floor (0.75) and dense core were set on those two extremes, the last two after one
  case (plain bowl) failed. A logo on a plain cup is the untested middle.
- **On the plain phone cases stereo now does nothing at all** (judged share 0.000 on cup, bowl, pocket box), so
  the plain half of the table is mono inside the bounds on a strict hull. "Stereo where it matches" is only shown
  on fully textured objects.
- **The grid gate costs the textured cup and mug** about 0.008 overlap (mono then digs 2 cm3 where stereo was
  right but sparse).
- **Mono's depth in hollows is still wrong by about 10 mm.** The plain cup's floor stays 10 to 15 mm too high, a
  pocket can come out too deep under a careful vote too. The bounds only stop it from breaking walls and floors.
- **The wall limit assumes walls of 3 mm or more from confirmed skin.** A thinner true wall next to a hollow that mono
  digs is left 3 mm thick; that is an error of under 3 mm, not a hole. A divider thinner than the grid can resolve was
  not tried.
- **The bold vote digs 1 mm past mono's surface within 6 mm of the skin.** Good for caps on flat tops, slightly
  wrong on smooth shapes (lump). Relief of 1 to 2 mm on a plain object is inside that margin: it is not found and
  may be blurred.
- **Strict start hull needs cameras that agree and outlines that are right.** The fallback to 8% is by camera
  source only; nothing looks at the outlines. See the found-outline rows above.
- **Rule 9 trusts stereo's skin fully.** A wrong stereo surface (a false match that passed the gate and 3 views)
  can no longer be mended by mono.
- **The refinement's success test never failed** on the 20 cases, so the automatic fallback to page cameras ran only
  when forced (`cameras=page`), and there it is poor: 0.501 on the textured cup, 0.432 on the plain cup, 0.930 on
  the plain block, each under the better round 1 method. If refinement fails on a real scan, combo is not the
  method to use; round 1's stereo or mono alone is better.
- **Textured objects in phone quality are the largest known hole** (0.421 on the found-outline textured phone cup).
  The gate's score 0.7 at full size was set on clean pictures. The frozen test's phone looks will likely hit this.
- **Settings were chosen on these 20 cases while looking at truth.** The bold margin, bold depth, gate share and
  the choice of strict hull are the ones most likely to be fitted to these shapes.
- **Time.** Not measured on a quiet machine: the stereo depth maps dominate (see the seconds in each result's
  json), plus the camera refinement (96 to 311 s in track cams' table), which plain objects pay for too.

## Commands (from this folder, 2 threads)
    python3 combo.py CASE [key=value ...] [tag=name]     # one case; result in DATA/combo/results/CASE[_tag].npz/.json
    python3 table.py [TAG] [check=1]                     # the table above from the saved results
    python3 prep_cams.py CASE...                         # camera refinement only (combo.py does it when missing)
    ./queue.sh &                                         # runs DATA/combo/queue_hi.txt line by line, one at a time
    python3 dev/sweep.py CASE[,CASE] "k=v k=v" ...       # development: many settings, slow stages saved
    python3 dev/gate_stats.py CASE...                    # reads truth: how right stereo's depths are by match kind
    python3 dev/section.py CASE RESULT.npz [axis=x]      # reads truth: a section as text
    python3 dev/wedge_check.py CASE...                   # own-shadow wedge against what mono dug
    python3 dev/lead_stats.py | corner_stats.py | edge_stats.py CASE...   # read truth: what marks the gated depths
    python3 pictures.py OUT.png CASE...                  # reads truth: sections (pictures/sections.png)
    python3 dev/link_ref.py                              # development: reuse track cams' saved stereo depth maps

`DATA` is `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data`. This track's files: `DATA/combo/` (`world/`
is a copy of each case with the chosen cameras in the "noisy" slot, its two hulls and the saved stereo and mono
files; `cams/` refinements made here; `results/`; `logs/queue.log` has every run in order).

## Files
- `combo.py`: the method and its frozen settings. `lib.py`: the world, cameras, hulls, other tracks' modules.
- `table.py`, `prep_cams.py`, `prep_stereo.py`, `queue.sh`, `dev/` (development and diagnosis only).
- Imported unchanged: `methods/cams/refine.py`, `methods/stereo/{common,run,fuse,sweep}.py`,
  `methods/mono/{mono,fuse}.py`, `methods/shading/{common,selfshadow,shadow}.py`, `bench/{case,baseline,score}.py`.
