# Stereo track: skeptic's review (2027-01-01)

Verdict: the report holds. Every number I re-ran came out the same to three decimals, the failures are reported as
failures, and I found no truth leaking into the method. No bug found, no code of the track changed.

## What I ran myself
All from scratch: own depth map folder (`DATA/stereo_review/`), own result tag (`result_stereo_noisy_review.*`),
nothing reused from the track's saved depth maps. Noisy cameras, `hull_noisy`. One thread a run.

    STEREO_THREADS=1 python3 review_rerun.py noisy CASE...

Columns as score.py's row: overlap | cavity recall | false carve | extra | to truth median / 95% / 99% | from truth.

| case | my re-run | report (overlap / to truth / cavity / false carve / share) |
|---|---|---|
| block textured clean (control) | 0.993, 1.00, 0.006, 0.001, 0.06 / 0.33 / 0.44, 0.07 / 0.35 / 0.47, share 0.846 | 0.993, 0.06 / 0.33, 1.00, 0.006, 0.85 |
| cylinder textured clean (control) | 0.991, 1.00, 0.005, 0.004, 0.07 / 0.30 / 0.42, 0.07 / 0.32 / 0.44, share 0.828 | 0.991, 0.07 / 0.30, 1.00, 0.005, 0.83 |
| cup textured clean | 0.896, 0.98, 0.055, 0.055, 0.16 / 0.87 / 1.45, 0.16 / 0.75 / 1.20, share 0.608 | 0.896, 0.16 / 0.87, 0.98, 0.055, 0.61 |
| bracket textured clean (not used for tuning) | 0.975, 1.00, 0.014, 0.011, 0.07 / 0.37 / 0.51, 0.07 / 0.40 / 0.56, share 0.859 | 0.975, 0.07 / 0.37, 1.00, 0.014, 0.86 |
| relief_block textured clean (not used for tuning) | 0.987, 0.95, 0.006, 0.007, 0.09 / 0.43 / 0.77, 0.10 / 0.75 / 1.38, share 0.847 | 0.987, 0.09 / 0.43, 0.95, 0.006, 0.85 |
| cup textured phone | 0.873, 0.97, 0.046, 0.093, 0.22 / 1.10 / 2.13, 0.20 / 0.89 / 1.43, share 0.43 | 0.873, 0.22 / 1.10, 0.97, 0.046, 0.43 |
| cup plain phone (failure) | 0.537, 0.90, 0.264, 0.370, 0.70 / 15.86 / 27.19, 0.56 / 5.49 / 7.21, share 0.135 | 0.537, 0.70 / 15.86, 0.90, 0.264, 0.14 |
| block plain phone (failure, control) | 0.784, 0.20, 0.127, 0.113, 1.24 / 6.96 / 8.29, 0.87 / 5.74 / 7.59, share 0.113 | 0.784, 1.24 / 6.96, 0.20, 0.127, 0.11 |

I also scored the bracket result with `bench/score.py` from the command line: same numbers.
The other rows of the report's table I only compared with the json files in the case folders (all match); I did not
run them again. The x2 camera error rows match their json files; not run again. True-camera rows not run again.

## New test: hull from sloppy cutouts (`review_masks.py`)
The report's biggest open point is that the hull, which gives stereo its search range and its "object pixels",
comes from the TRUE outlines. I made bad cutouts from the true ones (grown 3 px or shrunk 2 px, plus a smooth ragged
edge of about 1.5 px, different in each frame), carved the hull from them with the noisy cameras (8% may disagree),
and ran stereo on that. This is still not a real cutout (no shadow stuck to the object, no missing part).

| case | cutouts | hull: overlap / false carve / to truth 95% | stereo: overlap, cavity, false carve, extra, to truth, from truth |
|---|---|---|---|
| cup textured clean | true (report) | 0.239 / 0.002 / 13.44 | 0.896, 0.98, 0.055, 0.055, 0.16 / 0.87 / 1.45, 0.16 / 0.75 / 1.20 |
| cup textured clean | +3 px ragged | 0.224 / 0.000 / 13.47 | 0.875, 0.98, 0.073, 0.059, 0.21 / 0.98 / 1.53, 0.20 / 0.88 / 1.33 |
| cup textured clean | -2 px ragged | 0.227 / 0.077 / 13.16 | 0.838, 0.98, 0.120, 0.049, 0.30 / 0.99 / 1.51, 0.29 / 0.98 / 1.45 |
| block textured clean | true (report) | 0.856 / 0.001 / 5.70 | 0.993, 1.00, 0.006, 0.001, 0.06 / 0.33 / 0.44, 0.07 / 0.35 / 0.47 |
| block textured clean | +3 px ragged | 0.784 / 0.000 / 7.01 | 0.984, 1.00, 0.012, 0.004, 0.07 / 0.65 / 1.05, 0.07 / 0.67 / 1.11 |
| block textured clean | -2 px ragged | 0.886 / 0.017 / 5.32 | 0.981, 1.00, 0.019, 0.000, 0.07 / 0.82 / 1.15, 0.08 / 1.19 / 1.58 |

- Cutouts that are too big cost little: stereo carves the swollen hull back (block hull 0.784 to 0.984).
- Cutouts that are too small cost more, because stereo can only remove: what the hull lost stays lost (cup false
  carve 0.055 to 0.120, of which 0.077 is the hull's). On the cup the false carve with +3 px also rose (0.073), and
  I did not find out why.
- 95% distances roughly double on the block (0.33 to 0.65 and 0.82 mm) but stay under 1 mm.

## Looked for and not found
- Truth as input: `sweep.py` and `fuse.py` read only the `Scan` (frames, the chosen cameras, K, the hull). The
  true masks, `depth_true`, `truth.npz` and the true cameras are read only in `cams.camera_error` (measuring),
  `cams.carve_hull` / `outline_shifts` (the failed camera fixes, and the hull for scaled cameras, as stated),
  `run_scaled.py` (to build the worse cameras) and the pictures. The lens (`dist`) and K are exact, as the bench allows.
- Per-shape settings: none. One set of constants in `sweep.py` and `fuse.py`, no shape names in the code. The
  report says itself that the constants were chosen looking at truth scores of five shapes; the two unseen shapes
  I ran (bracket, relief_block) score as well as the seen ones.
- Gains that vanish with noisy cameras or phone capture: they do not, for textured objects. For plain and glossy
  ones they were never there, and the report says so.
- Selective metrics: the short table leaves out `extra` and from-truth. I read them in the json files: they improve
  with stereo on every textured row (for example cup extra 3.17 to 0.055, from-truth 95% 6.00 to 0.75). On plain
  phone rows from-truth 95% gets worse on block (5.38 to 5.74) and cylinder (4.20 to 6.68), in line with the bold rows.
- Pictures: `textured_noisy_hollows.png` and `plain_phone_noisy_fails.png` show what the table says (clean hollows
  with slightly thin, rough inner walls; plain cup with half its wall gone and a lid left, plain block with bites).

## What still limits the claim (all stated in the report, repeated because they decide whether it transfers)
1. The texture is the bench's ideal 3D speckle. No weaker or printed-on texture was tried, by the track or by me.
2. K and the lens are exact. No real video, no real page finder, no real cutouts.
3. The gate (match share 0.33) separates 0.43 to 0.92 from 0.09 to 0.26 in the files I read, but the low end of
   the textured side is one case (cup textured phone, noisy cameras, 0.43; I reproduced it). It is a whole-object
   gate and is not applied in the table.
4. 72 frames are needed; the stride test was imitated, not rendered. Not re-run by me.

## Not run by me
mug, bowl, plate_hole, pocket_box, lump (any look); glossy; plain clean; true cameras; camera error x2; the try_*
scripts (camera correction, refine, stride, confidence); sloppy cutouts on anything but cup and block textured clean.
