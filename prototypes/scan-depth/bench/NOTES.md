# bench, round 2 notes (track "bench2", 2027-01-01)

What was asked: held-out shapes, looks real objects have, a turntable capture, 36 and 24 frame captures, a second
default set with the baseline. The full description and all tables are in `../BENCH.md` under "Round 2".

## How the work went
- A first session wrote the shapes, looks, turntable and `set=round2`, and rendered 22 of the 28 cases before it
  was cut off (log `DATA/make_all_round2.log`). `pocket_box__ceramic__phone` was left half written (52 frames,
  no `meta.json`).
- This session read that code, looked at its frames, and ran `make_all.py set=round2` again. It skips cases that
  have a `meta.json`, so it rendered the half written case over and the five that were missing (log
  `DATA/make_all_round2_resume.log`). Then verify, the checks, the fewer-frame cases, the hollow measure, the
  regression test against the committed code, and the write-up.
- Nothing that existed in the data folder was deleted or rendered over, except that one half written case.

## Commands (from `bench/`, `OMP_NUM_THREADS=2`, one at a time)
    python3 make_all.py set=round2
    python3 verify.py <the 28 names>                      # DATA/verify_round2.log
    cd checks
    python3 check_round2.py <names>                       # DATA/check_logs/round2.log
    python3 check_truth.py                                # DATA/check_logs/truth_round2.log
    python3 check_load.py                                 # DATA/check_logs/load_round2.log
    python3 check_texture.py heldout_vase__textured__clean heldout_part__textured__clean heldout_tray__textured__clean heldout_figure__textured__clean
    python3 check_hollow_light.py <names>                 # DATA/check_logs/hollow_light.log
    cd ..
    python3 make_all.py shapes=heldout_part looks=ceramic captures=turntable frames=36 table=0
    python3 make_all.py shapes=heldout_part looks=wood captures=phone frames=24 table=0
    python3 make_all.py shapes=cup looks=logo captures=turntable_clean frames=24 table=0
    python3 make_all.py shapes=heldout_vase looks=faint captures=clean frames=24 baseline=0
The 28 names: `python3 -c "import make_all; print(' '.join(f'{s}__{l}__{c}' for s, l, c in make_all.ROUND2))"`.

Time with three other agents on the machine: 44 to 250 s a case to render (turntable up to 540 s: it casts the
lamp's shadow rays again for every frame), 1 to 3 minutes for the three baseline carves.
Disk: the round 2 cases take 1.1 GB, the four fewer-frame cases about 0.1 GB more. The data folder as a whole
stood at 16 GB at the end, over the 15 GB asked for: it was 14 GB when this session started and other tracks
wrote to it during the same hours. Nothing was cleared.

## New files
- `shapes.py`: `heldout_vase`, `heldout_part`, `heldout_tray`, `heldout_figure`, helpers `ellipsoid`, `capsule`.
- `render.py`: looks `wood`, `faint`, `logo`, `ceramic` (`paint`, `wood`, `logos`, `band`, `glaze`); captures
  `turntable`, `turntable_clean` (`Turntable`, `Model.lamp_share`).
- `make_all.py`: `set=round2`, `frames=N`.
- `checks/check_round2.py` (pattern strength, turntable tests, brightness from frame to frame),
  `checks/check_hollow_light.py` (how dark hollows are).
- `pics/`: three contact sheets.

## What was learned
1. The outline baseline on the held-out shapes: vase 0.248, tray 0.184, part 0.876, figure 0.894 volume overlap
   with true cameras, cavity recall 0.00 to 0.03. Vase and tray hold 187 and 158 cm3 that outlines cannot remove,
   part and figure only 11.8 and 11.1 cm3, so on those two overlap hides the miss: from truth 99% is 15.2 mm
   (hole, slot) and 13.8 mm (hollow back).
2. "Dark means hollow" holds for deep narrow hollows and fails for wide ones: cup inside is 0.58 to 0.68 of the
   outside's grey, vase 0.63 to 0.69, figure's back 0.66, but the tray 0.93 to 0.97.
3. Turntable: a surface point's brightness changes about three times as much from one frame to the next on round
   shapes (cup ceramic: median 0.041 against 0.014, 90% 0.115 against 0.082), hardly at all at the median on
   flat-topped ones (block 0.007 both). The room is still (5.5 grey levels against 44 on the turning disc).
4. `faint` carries a tenth of the pattern (paint spread 0.0071 against 0.071), and in a frame that is the size of
   noise plus shading: fine contrast 0.015 to 0.016 on the vase against 0.013 with no pattern and 0.049 textured.
   `wood` is not weak (0.050 paint spread, 0.032 to 0.051 in frames) but it runs one way.
5. Fewer frames cost the outline carve little: part 0.876, 0.864, 0.856 at 72, 36, 24 frames (true cameras).

## What failed or is weak
- `check_hollow_light.py` counts part of a flat top as hollow (block, which has no hollow: 10% of pixels, ratio
  1.37). Its numbers for part and pocket box read too high. A first version (distance inside the hull) missed
  the cup's inner wall entirely and was replaced.
- The shadow side test in `check_round2.py` is rough: 2 of 24 frames off by 50 to 110 degrees.
- The fine contrast measure cannot show the faint pattern's tenth; the paint's own numbers do.
- Stored round 1 cases are not exactly what the code gives today on this machine (3 mask pixels, 0.004 mm, a few
  grey levels in 20 of 72 frames for `cup__plain__phone`). Old and new code agree byte for byte today.

## Not run
- No depth, stereo, shading or page-free method on any round 2 case.
- The real page finder on turntable videos.
- `wood`, `faint`, `logo` with the turntable (except `cup__logo__turntable_clean__8`); `plain`, `glossy` on held-out shapes.
- No real video was compared with the `ceramic` look or the turntable.
