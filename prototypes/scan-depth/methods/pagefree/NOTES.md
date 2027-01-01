# pagefree: camera positions without the printed page

Question: can camera positions of page quality be had with no printed page, and is the outline carve then as good?
Tool: pycolmap 4.2.1 (BSD): CPU SIFT, matching, incremental mapping. Everything here is throwaway prototype code.

## Files
- `sfm.py` pycolmap on a folder of frames: cameras, points, reprojection error. `ring_pairs`, `video_pairs`: which frames to match.
- `align.py` similarity fit to the true cameras; table plane from the points; the in-plane fit.
- `run_case.py` one case: cameras, errors, carve with true outlines, score (bench `score.py`).
- `render_nopage.py` the bench's render with the page taken away (grounds: plain, grain, speckle, faint).
- `jobs.py` the list of runs, one at a time. `summarise.py` the tables. `pictures.py` cross-sections.
- `objectron_get.py`, `objectron_run.py` real videos against the phone's AR cameras.
- Data: `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/pagefree/` (`runs/<tag>/<case>/report.json`, `cases_<ground>/`, `objectron/`).

## Method in short
1. Frames only (72 a case, 720 x 1280). pycolmap: SIFT (3000 features a frame), matching, incremental mapping with the lens held at the bench's exact `K`, `dist` (one run lets COLMAP find the lens).
2. Matching uses a pair list (each frame with the next three in its ring and the frames within 20 degrees in the other rings), 426 pairs for 2556. It only saves time.
3. The result has no scale, no up and no place. Three ways to give them:
   - `sim`: lay the found camera positions on the TRUE ones (scale, turn, shift). Measures the cameras. Uses truth.
   - `self`: the table is the plane with most reconstructed points that has everything on one side; up is the cameras' side; scale from ONE typed size (the long side of the object seen from above, read from truth as a ruler would). Truth then gives only turn round up and place on the table, which do not change the shape.
   - `gravity` (only when the points hold no table): up from truth tipped 1 degree, as a phone's motion sensor might give it; table height from the lowest reconstructed points; scale from the typed size.
4. The bench's outline carve (`baseline.outline_field`, no view may disagree, 1 mm) with the TRUE outlines and those cameras, scored by `score.py`. So only the cameras differ from the baseline.

## Result, every default shape
Each cell: volume overlap, to-truth median / 95% mm, cavity recall, false carve [frames placed of 72].

| shape | baseline, TRUE cameras | baseline, page finder imitation (8%) | baseline, page finder imitation (strict) | page in view, clean | page in view, phone | mottled table, plain object, clean | bare table, textured object: table from truth | same: table from points | same: up from motion sensor |
|---|---|---|---|---|---|---|---|---|---|
| block | 0.938, 0.11 / 4.32, 0.02, 0.003 | 0.856, 1.15 / 5.70, 0.00, 0.001 | 0.934, 0.20 / 4.38, 0.07, 0.011 | 0.942, 0.23 / 4.32, 0.07, 0.003 [72] | 0.939, 0.18 / 4.18, 0.10, 0.009 [71] | 0.940, 0.14 / 4.10, 0.11, 0.008 [72] | 0.866, 0.60 / 6.76, 0.03, 0.022 [62] | - | 0.885, 0.79 / 4.89, 0.10, 0.032 [62] |
| cylinder | 0.958, 0.10 / 3.54, 0.02, 0.007 | 0.933, 0.32 / 4.45, 0.00, 0.001 | 0.945, 0.26 / 3.52, 0.04, 0.020 | 0.952, 0.14 / 3.52, 0.04, 0.013 [72] | 0.950, 0.12 / 3.68, 0.02, 0.012 [72] | 0.957, 0.12 / 3.52, 0.03, 0.008 [72] | 0.601, 2.03 / 13.16, 0.01, 0.337 [61] | - | 0.628, 2.44 / 12.67, 0.00, 0.304 [61] |
| cup | 0.240, 0.09 / 12.84, 0.00, 0.025 | 0.239, 0.43 / 13.44, 0.00, 0.002 | 0.225, 0.28 / 13.03, 0.00, 0.089 | 0.238, 0.12 / 12.81, 0.00, 0.034 [72] | 0.235, 0.19 / 13.13, 0.00, 0.045 [72] | 0.239, 0.12 / 12.94, 0.00, 0.031 [72] | 0.230, 0.41 / 12.72, 0.00, 0.057 [60] | - | 0.187, 1.02 / 12.90, 0.02, 0.240 [60] |
| mug | 0.267, 0.09 / 10.79, 0.00, 0.022 | 0.263, 0.45 / 11.37, 0.00, 0.003 | 0.251, 0.29 / 11.35, 0.00, 0.081 | 0.269, 0.05 / 10.96, 0.00, 0.010 [72] | 0.266, 0.13 / 10.72, 0.00, 0.020 [72] | 0.269, 0.05 / 10.96, 0.00, 0.009 [72] | 0.260, 0.20 / 11.07, 0.00, 0.047 [60] | - | 0.258, 0.32 / 11.55, 0.00, 0.024 [60] |
| bowl | 0.213, 0.10 / 32.00, 0.00, 0.016 | 0.203, 0.57 / 32.68, 0.00, 0.004 | 0.204, 0.35 / 32.20, 0.01, 0.060 | 0.210, 0.24 / 32.33, 0.00, 0.004 [72] | 0.206, 0.36 / 32.00, 0.00, 0.025 [70] | 0.210, 0.28 / 32.17, 0.00, 0.001 [72] | 0.009, 17.68 / 44.76, 0.58, 0.952 [72] | 0.117, 11.46 / 30.00, 0.49, 0.430 [72] | - |
| bracket | 0.823, 0.18 / 6.45, 0.01, 0.006 | 0.658, 0.72 / 10.59, 0.00, 0.003 | 0.811, 0.23 / 6.31, 0.05, 0.026 | 0.793, 0.31 / 6.29, 0.05, 0.035 [72] | 0.819, 0.19 / 6.28, 0.05, 0.016 [72] | 0.801, 0.26 / 6.27, 0.05, 0.029 [72] | 0.808, 0.33 / 6.47, 0.02, 0.010 [72] | 0.575, 0.98 / 4.33, 0.90, 0.389 [72] | - |
| plate_hole | 0.817, 0.14 / 5.34, 0.02, 0.006 | 0.746, 0.51 / 6.97, 0.00, 0.003 | 0.818, 0.21 / 5.20, 0.09, 0.018 | 0.813, 0.27 / 5.21, 0.07, 0.020 [72] | 0.800, 0.28 / 5.29, 0.04, 0.031 [66] | 0.810, 0.27 / 5.23, 0.04, 0.018 [72] | 0.779, 0.39 / 6.07, 0.01, 0.008 [62] | 0.101, 5.35 / 31.57, 1.00, 0.857 [62] | - |
| pocket_box | 0.781, 0.09 / 5.14, 0.00, 0.003 | 0.710, 1.31 / 6.78, 0.00, 0.001 | 0.777, 0.25 / 5.37, 0.01, 0.010 | 0.775, 0.16 / 5.16, 0.02, 0.015 [72] | 0.773, 0.22 / 5.17, 0.04, 0.018 [72] | 0.778, 0.18 / 4.96, 0.03, 0.012 [72] | 0.751, 0.44 / 6.14, 0.01, 0.018 [62] | - | 0.747, 0.72 / 5.43, 0.05, 0.032 [62] |
| relief_block | 0.922, 0.15 / 4.89, 0.02, 0.002 | 0.844, 1.18 / 6.79, 0.00, 0.001 | 0.917, 0.20 / 4.90, 0.05, 0.010 | 0.924, 0.29 / 4.54, 0.16, 0.012 [72] | 0.925, 0.23 / 4.69, 0.13, 0.011 [71] | 0.922, 0.27 / 4.47, 0.19, 0.017 [72] | 0.908, 0.41 / 5.95, 0.04, 0.002 [67] | - | 0.906, 0.69 / 4.21, 0.32, 0.039 [67] |
| lump | 0.975, 0.09 / 0.35, 0.03, 0.007 | 0.957, 0.18 / 1.62, 0.00, 0.000 | 0.962, 0.24 / 0.73, 0.05, 0.020 | 0.974, 0.10 / 0.39, 0.02, 0.005 [72] | 0.972, 0.10 / 0.63, 0.01, 0.007 [72] | 0.976, 0.05 / 0.52, 0.01, 0.001 [72] | 0.931, 0.55 / 1.80, 0.01, 0.034 [72] | - | 0.862, 1.59 / 3.16, 0.01, 0.063 [72] |

Notes to the table:
- Baseline columns are the bench's (`baseline.json`, textured clean). "Page finder imitation" is the bench's noisy cameras (2.5 mm, 0.3 degree).
- Columns 5 to 7 are `self`: nothing from truth but the outlines, the lens and one typed size.
- `block`, `cup`, `lump`, `pocket_box` page clean also have `sim` scores: 0.946, 0.241, 0.968 (pocket box not run). See the full table.
- Not run: page in view phone is complete; mottled table phone only cup (0.240, 72 placed) and block (0.933, 65 placed).
- Full tables (every run, camera errors): `python3 summarise.py`.

### Cameras, by ground (similarity fit to the true cameras; median over frames, range over shapes)
| ground, object, capture | shapes | frames placed of 72 | position mm | turn degrees | reprojection px | table from points: tilt deg, height mm | scale error from the typed long side |
|---|---|---|---|---|---|---|---|
| bench noisy cameras (page finder imitation) | 20 | 72 | 1.8 to 2.9 | 0.25 to 0.36 | | | |
| page, textured, clean | 10 | 72 | 0.27 to 0.44 | 0.035 to 0.085 | 0.48 to 0.67 | 0.00 to 0.06, +0.24 to +0.42 | -1.13% to +0.85% |
| page, plain, phone | 10 | 66 to 72 (six shapes 72) | 0.53 to 0.80 | 0.077 to 0.141 | 0.44 to 0.49 | 0.01 to 0.11, +0.19 to +0.44 | -0.94% to +1.16% |
| mottled table (speckle, +-5%), plain, clean | 10 | 72 | 0.03 to 0.04 | 0.005 to 0.007 | 0.17 | 0.00 to 0.01, -0.02 to -0.04 | -1.10% to +0.98% |
| mottled table, plain, phone | 2 | 72, 65 | 0.16, 0.17 | 0.026, 0.025 | 0.28 | 0.01 to 0.02, -0.09 to -0.14 | +0.01%, -0.79% |
| faint mottle (a third of it), plain, clean | 2 | 0, 0 | | | | | |
| faint mottle, SIFT threshold 0.002 for 0.0067 | 1 | 72 | 0.06 | 0.008 | 0.29 | 0.00, +0.02 | -0.07% |
| wood streaks (scan-fresh's table, no page), plain, clean | 2 | 61, 63 | 1.67, 1.33 | 0.24, 0.18 | 1.02 | 0.10, -0.2 to -0.3 | -0.52%, 0.00% |
| bare table, textured object, clean | 10 | 60 to 72 (three shapes 72) | 0.91 to 1.69; cylinder 7.8; bowl 18.8 | 0.12 to 0.25; cylinder 0.9; bowl 180 | 0.30 to 0.40; bowl 1.09 | none in 7; a wrong one accepted in 3 | |
| bare table, textured cup, 48 views a ring | 1 | 127 of 144 | 1.19 | 0.19 | 0.38 | none | |
| bare table, plain cup | 1 | 0 (also with threshold 0.002) | | | | | |
| page, phone, lens found by COLMAP (cup) | 1 | 72 | 0.61 | 0.075 | 0.41 | 0.03, +0.16 | focal 1066.2 for 1066.7 |
| mottled table, phone, lens found by COLMAP (cup) | 1 | 72 | 0.21 | 0.042 | 0.28 | 0.03, -0.19 | focal 1066.7 for 1066.7 |

### Real video: Objectron, against the phone's own AR cameras
60 frames evenly through each video, half size (720 x 960), matched in video order (each frame with the next 8).
The AR cameras are the phone's tracking, not truth.

| video | what | lens | placed of 60 | points | reprojection px | position mm (median / 95% / max) | turn deg (median / 95%) | camera path mm, distance mm | table plane against AR gravity |
|---|---|---|---|---|---|---|---|---|---|
| cup/batch-5/39 | mug on a bare glossy table | AR mean | 60 | 1478 | 0.61 | 2.62 / 6.90 / 8.20 | 3.22 / 4.58 | 601, 288 | not found (28 points) |
| cup/batch-5/39 | | AR per frame | 60 | 1463 | 0.61 | 2.27 / 5.57 / 10.03 | 2.97 / 3.45 | | not found |
| cup/batch-5/39 | | found by COLMAP | 34 | 874 | 0.38 | 1.45 / 2.97 / 3.35 | 6.83 / 7.81 | | focal 650 where AR says 799 |
| shoe/batch-1/0 | shoes on carpet | AR mean | 60 | 26361 | 0.54 | 8.03 / 19.72 / 21.29 | 0.71 / 1.46 | 3573, 561 | 1.13 degrees |
| shoe/batch-1/0 | | AR per frame | 60 | 26384 | 0.50 | 7.59 / 17.28 / 22.40 | 0.79 / 1.65 | | 1.04 degrees |
| book/batch-1/1 | book on a white side table, carpet round it | AR mean | 60 | 20316 | 0.46 | 4.55 / 10.83 / 16.42 | 2.15 / 2.46 | 2372, 472 | 1.21 degrees |
| book/batch-1/1 | | AR per frame | 60 | 20340 | 0.45 | 3.71 / 6.13 / 7.44 | 1.80 / 2.22 | | 1.17 degrees |

- The turn difference is not one fixed offset (`objectron_turn.py`): after taking out the rotation all frames share, 2.9 (cup), 0.56 (shoe), 0.94 (book) degrees are left at the median.
- The phone changed its focal length by 15 to 28 px of 800 during each video (it refocuses). Giving COLMAP the per-frame value changed little.
- There is no truth here. All this says: real frames all get placed, the two trackings agree to 0.2 to 0.4% of the camera path in position and to 1 to 3 degrees in direction, and it cannot say which is right. COLMAP's own reprojection error (0.45 to 0.61 px) is as low as on the renders.
- `lens=free` was run on the cup only (the other two were not run).

## What was learned
1. **It is the ground's texture that finds the cameras, not the page as such.** Any ground with fine visible texture (the page's print, a mottled table, carpet) gave every or nearly every frame a camera: 0.03 to 0.8 mm and 0.005 to 0.14 degrees on renders, against 2.5 mm and 0.3 degrees for the bench's imitation of the page finder. The object may be plain. The carve then equals the true-camera baseline to within 0.00 to 0.03 volume overlap on all ten shapes, phone capture included.
2. **The object's own texture is not enough.** Bare table, textured object: 60 to 72 frames placed, cameras 1 to 2 mm off, and the carve loses 0.01 to 0.07 overlap on eight shapes even when truth gives table and scale. Round shapes break: the cylinder lost 0.36 overlap (one camera 390 mm off), the bowl came out turned by 180 degrees with all 72 frames placed and 1.09 px reprojection error, so nothing in COLMAP's own numbers warns of it. 48 views a ring did not help the cup (0.222 for 0.230). A plain object on a bare table gives nothing (0 of 72).
3. **Without the page three things are gone, and two come back cheaply when the ground has texture:**
   - Up and the table: the plane through the ground points. Tilt 0.00 to 0.11 degrees, height within 0.45 mm (page, phone included). On a bare table there are no ground points: my finder refused in 7 of 10 shapes and accepted a wrong plane in 3 (the bracket's base top, 10 mm up; the plate; the bowl), with overlap 0.58, 0.10, 0.12. Up from a motion sensor (imitated, 1 degree off) and the lowest points as table height gave 0.19 to 0.91, worse than the truth gauge on 5 of 7 shapes.
   - Scale: one typed size. With the long side seen from above the error is -1.1% to +1.2%, which is the carve's own size error (its hull is 0.2 to 0.9 mm too long on boxy shapes). That is now the largest error when the cameras are good: bracket on the mottled table scores 0.820 with truth's scale and 0.801 with the typed one. Height must not be the typed size: the carve leaves a cap, so height reads up to 15 mm too much (block 47 for 40, bowl 47 for 32; only shapes that end in a thin or round top, bracket and lump, are within 1.5 mm).
   - Where the page's corner is: gone, and not needed.
4. **The lens**: found by COLMAP to 0.05% on renders with a textured ground. On the real cup video it found 650 where the phone says 799 and placed only 34 of 60 frames.
5. **Cameras do nothing for hollows.** Cavity recall stays 0.00 to 0.19 in every run. Page-free capture is about what the user must set up, not about depth.

## What failed, and why
- Faint ground texture (a third of the mottle's contrast): 0 frames with COLMAP's usual SIFT threshold. Lowering it (0.0067 to 0.002) gave 72 of 72 and 0.06 mm on the one case tried. On a truly flat colour it changes nothing.
- Wood streaks (texture in one direction only): 61 to 63 frames, 1.3 to 1.7 mm, reprojection 1.02 px; block 0.914 for 0.938.
- My table finder on a bare table (above). The one-side rule with 8% slack lets a flat face near the bottom pass.
- First `gravity` try put the model 4 mm aside and scored block 0.736: I fitted the place to the true camera positions after tipping, which moves the object to make up for the cameras. Fixed by tipping about the object and not fitting again. Also 98% was too low a cut for "lowest points" (few points sit at the foot); 99.5% now.
- First `self` try on the bare table accepted a plane with 33 of 1044 points, 4.7 degrees off: cup 0.092. A table now needs 100 points and 5% of all points.
- `sim` fits camera positions only, so a small scale slip shows at the object: 0.4 to 1.0 px there while the cameras are 0.3 to 0.4 mm right. It is a measure of the cameras, not the best gauge for carving.
- Exhaustive matching with 8192 features took 6 to 8 minutes a case on the shared machine; cut to the pair list and 3000 features (1 to 5 minutes, SIFT being 60% of it).
- `queue.py` as a file name hid Python's own `queue` module and every job failed at once; renamed `jobs.py`.

## Conclusion
- **Page-free capture is realistic when the object stands on something with fine, lasting texture in every direction** (newspaper, a patterned cloth, a cutting mat, carpet, a stone or speckled worktop), the camera goes round the object (not the object turned in front of a still background), and the user types one size across the object. Then cameras are as good as or better than the page gives, on renders. A faint texture needs a lower detection threshold.
- **It is not realistic on a bare or glossy table**, which is where many people will put the object. The object's texture alone gives worse cameras, no table, and on round objects wrong answers that look right. Both the render (0 of 72 on plain on plain) and the real cup video (no table found, lens 19% off) say so.
- **What breaks it**: bare, glossy or one-directional ground; round objects with nothing else in view; a turntable with a still background (two motions; not tested here); an unknown lens together with a weak scene; and the scale, which is never better than the typed size and the carve's own size error (about 1%).
- So the printed page is best seen as "a textured ground that is also a ruler and a level". A sensible product order: keep the page as the sure path; accept any textured ground plus one typed size as a second path, refusing when too few ground points are found.
- Not shown here: that this survives real cutouts (all carves used the TRUE outlines), real blur beyond the bench's imitation, or a browser (pycolmap is native code; the app would need its own SIFT, matching and bundle adjustment or a WebAssembly build).

## Not run
- Any `glossy` case. The real page finder. Real cutouts (every carve read `masks_true`). A carve on the Objectron videos (no outlines, no truth).
- Mottled table with phone capture on eight of ten shapes; faint mottle and wood streaks on more than two shapes; 48 views on more than the cup; `lens=free` on more than two rendered cups and one real video.
- Exhaustive matching on more than one case, and never against the pair list on the same case.
- Up from a real motion sensor. The `gravity` column imitates it with a fixed 1 degree.
- Noisy bench cameras as a start for the mapping (page for scale and up, features for accuracy): not tried.

## What I would try next
1. Page plus features: keep the page for scale, up and the lens, and refine its cameras with feature tracks on page and object (bundle adjustment from the page finder's start). Expect the 2.5 mm to drop towards 0.3 mm with nothing new asked of the user.
2. A table finder for bare tables from the outlines: the foot of each outline touches the table, so the un-cut hull has a crease there. With up from the phone's motion sensor only a height is left to find.
3. A check that catches the turned bowl: carve, then compare each outline with the model's; a wrong camera set leaves little or nothing standing.
4. Typed size against a better measure than the hull's long side (a second, finer carve near the two end faces), to get scale under 0.3%.
5. Real phone videos on newspaper and on a bare table with a measured object, to replace the Objectron comparison, which has no truth.

## Reproduce
From `/home/user/cad/prototypes/scan-depth/methods/pagefree`, `pip install pycolmap` (4.2.1, BSD), `export OMP_NUM_THREADS=2`:

    python3 run_case.py cup__textured__clean page                 # one bench case, page in view
    python3 render_nopage.py speckle cup plain clean              # a page-free case (plain | grain | speckle | faint)
    python3 run_case.py $DATA/pagefree/cases_speckle/cup__plain__clean speckle
    python3 jobs.py page_clean page_clean_rest page_phone page_phone_rest speckle_plain speckle_plain_rest \
        plain_textured plain_textured_rest plain_plain speckle_phone faint_plain faint_low grain_plain free_lens plain_textured_48
    python3 run_case.py $DATA/pagefree/cases_plain/bracket__textured__clean plain both=1   # also plate_hole, bowl
    python3 run_case.py $DATA/pagefree/cases_speckle/bracket__plain__clean speckle_both both=1
    python3 summarise.py; python3 short.py                        # the tables
    # real video: schema from github.com/google-research-datasets/Objectron objectron/schema/*.proto, compiled with
    # python3 -m grpc_tools.protoc into $DATA/pagefree/objectron/schema (pip install grpcio-tools)
    python3 -I objectron_get.py cup/batch-5/39; python3 -I objectron_get.py shoe/batch-1/0; python3 -I objectron_get.py book/batch-1/1
    python3 -I objectron_run.py cup/batch-5/39 shoe/batch-1/0 book/batch-1/1 lens=known    # also lens=each, lens=free
    python3 -I objectron_turn.py cup/batch-5/39 shoe/batch-1/0 book/batch-1/1
    python3 pictures.py pictures/sections_page.png "title" CASE_FOLDER:result_pagefree__page.npz=label ...
    python3 pictures_cams.py pictures/cameras.png page:CASE_FOLDER speckle:CASE_FOLDER ...

`$DATA` is `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data`. `jobs.py` skips what has a `report.json`. The first
cup page case was run with exhaustive matching (`pairs=exhaustive`); all others with the pair list.
Result meshes: `<case>/result_pagefree.npz` (the `self` result; in page-free cases the `gravity` one where no table was found),
with `result_pagefree__<tag>.npz`, `result_pagefree_sim__<tag>.npz`, `result_pagefree_gravity__<tag>.npz` beside it.
Pictures: `pictures/sections_page.png`, `pictures/sections_nopage.png`, `pictures/cameras.png`.
