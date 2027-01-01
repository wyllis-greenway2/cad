# Review of track "pagefree" (skeptic's pass, 2027-01-01)

Verdict: the main claims hold. I ran the track's own commands again under new tags (fresh COLMAP runs, nothing
cached), scored with `bench/score.py`, and checked the saved meshes and camera errors with separate code.
Two statements in the report are too strong, one failure is described with a wrong cause. None of the track's
code was changed.

## What I ran
All with `run_case.py`, lens known, pair list unless said. Tags `review_*`, reports under
`DATA/pagefree/runs/review_*/`, logs in `DATA/pagefree/review/`.

| case | ground | placed | camera position mm (median / 95% / max) | overlap, mine | overlap, report | baseline, true cameras |
|---|---|---|---|---|---|---|
| block textured clean (control) | page | 72 | 0.38 / 1.56 / 2.59 | 0.943 | 0.942 | 0.938 |
| cylinder textured clean (control) | page | 72 | 0.27 / 1.06 / 2.10 | 0.951 | 0.952 | 0.958 |
| cup textured clean, pair list (report used exhaustive) | page | 72 | 0.41 / 1.02 / 1.36 | 0.236 | 0.238 | 0.240 |
| plate_hole plain phone (not highlighted) | page | 66 | 0.71 / 2.34 / 3.33 | 0.812 | 0.800 | 0.820 |
| block plain phone, exhaustive matching (report used pair list) | page | 72 | 0.53 / 1.70 / 2.48 | 0.933 | 0.939 (71 placed) | 0.940 |
| pocket_box plain clean | mottled table | 72 | 0.03 / 0.10 / 0.12 | 0.778 | 0.778 | 0.781 |
| block plain phone | mottled table | 65 | 0.16 / 0.49 / 0.74 | 0.932 | 0.933 | 0.940 |
| cylinder plain phone (new, not in the report) | mottled table | 69 | 0.14 / 0.55 / 0.84 | 0.956 | not run | 0.957 |
| bracket plain phone (new, not in the report) | mottled table | 69 | 0.17 / 0.45 / 0.67 | 0.790 | not run | 0.823 |
| block textured clean | bare table, gauge from truth | 62 | 1.74 / 3.71 / 7.27 | 0.867 | 0.866 | 0.938 |
| same, up from motion sensor stand-in | bare table | 62 | | 0.897 | 0.885 | 0.938 |
| cylinder textured clean | bare table, gauge from truth | 61 | 7.77 / 10.34 / 390.7 | 0.601 | 0.601 | 0.958 |
| same, up from motion sensor stand-in | bare table | 61 | | 0.625 | 0.628 | 0.958 |
| cylinder, the one wild frame left out (found by truth) | bare table, gauge from truth | 60 | 1.46 / 3.90 / 5.73 | 0.873 | not run | 0.958 |

Also (`review_check.py`): five saved result meshes scored again (mug page, bracket mottled, lump page phone, bowl
bare sim, cylinder bare gravity) gave the report's numbers to the last digit, all closed. Camera errors from my own
similarity fit matched the reports (mug 0.33 mm, bracket mottled 0.03 mm, lump phone 0.53 mm, bowl 18.8 mm / 179.7 degrees).
The table finder refused on both bare-table reruns, as reported.

## Confirmed
- Cameras from the frames alone on a textured ground (page print or mottled table): 0.03 to 0.7 mm at the median
  in my reruns, against 1.8 to 2.9 mm for the bench's page finder imitation. Phone capture included.
- The carve with those cameras and TRUE outlines is within 0.00 to 0.03 of the true-camera baseline.
- Bare table with a textured object is clearly worse (block 0.867 for 0.938), and no table is found.
- Cavity recall stays near zero. Page-free cameras do nothing for hollows.
- The pair list is not hiding anything: exhaustive matching on the same kind of case gave the same quality
  (block phone 72 placed, 0.53 mm, 0.933; cup with the pair list 0.41 mm, 0.236 where exhaustive gave 0.38 mm, 0.238).
- No truth leak found. `self` reads from truth: the outlines (said), the lens (said), one typed size, and the
  turn and place on the table. The scale taken from the true cameras in `align.in_plane` is replaced by the typed
  size before scoring (`finish`), so it only lays the carve grid. `sim` and `gravity` use truth as the report says.
- No per-shape thresholds: one plane threshold rule and one "100 points and 5%" rule for all cases.
- The three pictures agree with the tables (looked at all three; also looked at four page-free frames: the
  mottle is visible, about 6% of brightness, the bare table is one flat colour).

## Too strong, or wrong cause
1. **"Within 0.03 on all ten shapes" is at the edge, not a margin.** The bracket page case is 0.030 under
   (0.793 for 0.823), and the new bracket on the mottled table with phone capture is 0.033 under (0.790), with
   cameras only 0.17 mm off. The loss is the typed scale (-0.83%), as the report itself says for the clean bracket.
   Repeat runs differ by up to about 0.01 (plate_hole phone 0.800, then 0.812 with the same 66 frames), so
   differences of 0.01 between columns mean nothing.
2. **The cylinder on the bare table: "cameras 7.8 mm off" is the gauge, not the cameras.** COLMAP put ONE frame
   391 mm from where it belongs; the least-squares similarity fit in `align.similarity` is dragged by it, and the
   strict carve (no view may disagree) then cuts a third of the solid away. With that frame left out (found by
   truth) the other 60 cameras are 1.46 mm off, like the other shapes, and the carve scores 0.873, not 0.601.
   That is still 0.085 under the baseline, so "the object's texture alone is not enough" stands, but "round
   shapes break" rests on one misplaced frame on the cylinder plus the bowl. A truth-free rule I tried (camera
   distance to the middle of the points more than 20% off the median) did not catch the frame, so a real scan would
   still need the outline check the report proposes as next step 3. The `sim` numbers of the other bare-table
   shapes did not change when trimmed (block 1.69, cup 0.97 mm).
3. **"As good as or better than the page gives"** compares with the bench's imitation of the page finder, never with
   the real one, and every carve used true outlines and the exact lens. The report says this under "not shown";
   the verdict line should carry it too.
4. The mottled-table result at 0.03 mm is a clean render of a perfect random texture. With phone capture it is
   0.14 to 0.17 mm and 65 to 69 of 72 frames placed (three shapes now). Still good, but frames do drop.

## Not run by me
- The Objectron real-video numbers (not reproduced; the download and COLMAP runs were left alone).
- Lens found by COLMAP, faint mottle, wood streaks, 48 views, bowl / bracket / plate_hole on the bare table.
- Seven of ten shapes on the page, six of ten on the mottled table (only the saved meshes of some were scored again).
- No app tests, no npm, nothing committed.

Note: for a few minutes two of my runs overlapped (a wait loop in my queue script did not match), so I used four
threads instead of two for that time.

## Files added
- `review_check.py`: scores a saved result again and measures camera errors with its own fit.
- `review_robust.py`: the `sim` carve with wildly misplaced frames left out.
