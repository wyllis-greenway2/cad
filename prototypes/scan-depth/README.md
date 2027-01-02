# Depth, shading and shadows for the video scan (throwaway prototype)

**Meant to learn:** the video scan carves a solid from outlines, so it cannot see hollows, inner corners, grooves
or relief (hollow cup: 0.24 volume overlap). Can depth from one picture, matching between pictures, shading or
shadows add what outlines miss, measured against known truth? And can the printed page be dropped?

Everything here is from 2027-01-01, one night, CPU only. Four tracks each wrote a method, and a second session
(the "skeptic") re-ran part of each from scratch. Details: `BENCH.md`, and `NOTES.md` and `REVIEW.md` in each
folder under `methods/`.

## The bench in five lines
1. Ten shapes with exact truth (`bench/shapes.py`): block and cylinder (controls), cup, mug, bowl, bracket, plate
   with a hole, box with pockets, block with 1 to 2 mm relief, smooth lump with a dent.
2. Each is ray traced as 72 frames (three rings, 720 x 1280) standing on the printed page, in three looks
   (textured, plain, glossy) and two captures (clean, and "phone": shake, blur, lens bend, glare, noise).
3. A method may read the frames, the exact lens, and "noisy" cameras that imitate a page finder (about 2.5 mm and
   0.3 degree off). True cameras, outlines and depth are for scoring only.
4. `bench/baseline.py` is the outline carve; `bench/score.py` gives volume overlap, cavity recall (share of what
   outlines cannot remove that was removed), false carve (share of true solid removed) and surface distances.
5. The default set is 20 cases: every shape as textured clean and as plain phone.

## Read this before the table
- **Every number below starts from outlines taken from the truth.** No run used a cutout found from frames, the
  real page finder, a found lens, or real video. The gains are gains over a perfect outline carve.
- Settings were chosen while looking at truth scores of these same shapes. There is no held-out shape.
- Renders are kind to all four cues: ideal speckle texture, one lamp, no bounced light, no real shine.

## Table: noisy cameras, outline carve against each method
Cells are volume overlap / cavity recall / false carve. A `*` means only the track's author ran it; no star means
the skeptic re-ran it from scratch and got the same number. "Strict" is the outline carve where no view may
disagree (start of mono and shadow carve); "8%" lets 8% disagree (start of stereo). Shadow carve "same" means
nothing was removed.

| shape, look, capture | outline, strict | outline, 8% | mono depth (from strict) | stereo (from 8%) | shadow carve (from strict) |
|---|---|---|---|---|---|
| block, textured clean | 0.934 / 0.07 / 0.011 | 0.856 / 0.00 / 0.001 | 0.967 / 0.73 / 0.017 | 0.993 / 1.00 / 0.006 | same* |
| cylinder, textured clean | 0.945 / 0.04 / 0.020 | 0.933 / 0.00 / 0.001 | 0.973 / 1.00 / 0.027 | 0.991 / 1.00 / 0.005 | same* |
| cup, textured clean | 0.225 / 0.00 / 0.089 | 0.239 / 0.00 / 0.002 | 0.660 / 0.93 / 0.203* | 0.896 / 0.98 / 0.055 | 0.316 / 0.39 / 0.090* |
| mug, textured clean | 0.251 / 0.00 / 0.081 | 0.263 / 0.00 / 0.003 | 0.651 / 0.95 / 0.258* | 0.898 / 0.98 / 0.050* | 0.348 / 0.39 / 0.081 |
| bowl, textured clean | 0.204 / 0.01 / 0.060 | 0.203 / 0.00 / 0.004 | 0.662 / 0.97 / 0.255* | 0.903 / 0.99 / 0.020* | same* |
| bracket, textured clean | 0.811 / 0.05 / 0.026 | 0.658 / 0.00 / 0.003 | 0.867 / 0.51 / 0.045* | 0.975 / 1.00 / 0.014 | same* |
| plate_hole, textured clean | 0.818 / 0.09 / 0.018 | 0.746 / 0.00 / 0.003 | 0.906 / 0.68 / 0.031* | 0.986 / 0.99 / 0.006* | 0.823 / 0.12 / 0.018* |
| pocket_box, textured clean | 0.777 / 0.01 / 0.010 | 0.710 / 0.00 / 0.001 | 0.802 / 0.94 / 0.185 | 0.967 / 0.95 / 0.013* | 0.876 / 0.56 / 0.017* |
| relief_block, textured clean | 0.917 / 0.05 / 0.010 | 0.844 / 0.00 / 0.001 | 0.963 / 0.72 / 0.015* | 0.987 / 0.95 / 0.006 | same* |
| lump, textured clean | 0.962 / 0.05 / 0.020 | 0.957 / 0.00 / 0.000 | 0.961 / 0.71 / 0.034* | 0.984 / 0.98 / 0.013* | same* |
| block, plain phone | 0.938 / 0.07 / 0.007 | 0.854 / 0.00 / 0.001 | 0.968 / 0.69 / 0.014 | **0.784** / 0.20 / 0.127 | same |
| cylinder, plain phone | 0.946 / 0.08 / 0.021 | 0.935 / 0.00 / 0.001 | 0.965 / 0.82 / 0.028 | **0.823** / 0.20 / 0.141* | same |
| cup, plain phone | 0.227 / 0.00 / 0.078 | 0.239 / 0.00 / 0.002 | 0.564 / 0.81 / 0.113 | 0.537 / 0.90 / 0.264 | 0.319 / 0.38 / 0.079 |
| mug, plain phone | 0.255 / 0.00 / 0.071 | 0.263 / 0.00 / 0.003 | 0.605 / 0.83 / 0.124* | 0.542 / 0.87 / 0.236* | 0.356 / 0.40 / 0.073* |
| bowl, plain phone | 0.205 / 0.01 / 0.059 | 0.203 / 0.00 / 0.004 | 0.687 / 0.95 / 0.187* | 0.551 / 0.87 / 0.135* | same* |
| bracket, plain phone | 0.820 / 0.04 / 0.015 | 0.658 / 0.00 / 0.003 | 0.861 / 0.41 / 0.035 | **0.641** / 0.66 / 0.236* | same |
| plate_hole, plain phone | 0.820 / 0.05 / 0.013 | 0.744 / 0.00 / 0.004 | 0.912 / 0.65 / 0.020 | 0.868 / 0.67 / 0.043* | 0.824 / 0.09 / 0.013* |
| pocket_box, plain phone | 0.776 / 0.03 / 0.008 | 0.711 / 0.00 / 0.001 | 0.890 / 0.91 / 0.088* | 0.756 / 0.90 / 0.181* | 0.867 / 0.56 / 0.022 |
| relief_block, plain phone | 0.921 / 0.07 / 0.007 | 0.843 / 0.00 / 0.001 | 0.965 / 0.72 / 0.013* | 0.879 / 0.91 / 0.086* | same* |
| lump, plain phone | 0.962 / 0.07 / 0.021 | 0.955 / 0.00 / 0.000 | **0.945** / 0.92 / 0.054 | **0.907** / 0.51 / 0.076* | same |

Bold: below the outline carve it started from. The stereo column is raw; its texture gate (below) is not applied.
Starred stereo rows were compared by the skeptic with the saved score files, not run again.

Surface distance, result to truth, 95% in mm, on rows the skeptic re-ran: cup textured clean 13.4 to 0.87 (stereo);
cup plain phone 13.4 to 6.2 (mono), 15.9 (stereo), 15.7 (shadow carve); block textured clean 5.7 to 0.33 (stereo),
4.4 to 1.0 (mono); pocket box textured clean 5.4 to 8.1 (mono, worse).

**Page-free cameras** (track "pagefree") do not add shape; they replace the page finder. Outline carve with true
outlines, exact lens, cameras from COLMAP on the frames alone, volume overlap against the same carve with true cameras:

| case | ground in view | frames placed of 72 | camera position off, mm median | overlap | true cameras |
|---|---|---|---|---|---|
| block, textured clean | page | 72 | 0.38 | 0.943 | 0.938 |
| cylinder, textured clean | page | 72 | 0.27 | 0.951 | 0.958 |
| cup, textured clean | page | 72 | 0.41 | 0.236 | 0.240 |
| block, plain phone | page | 72 | 0.53 | 0.933 | 0.940 |
| plate_hole, plain phone | page | 66 | 0.71 | 0.812 (0.800 in the first run) | 0.820 |
| pocket_box, plain clean | mottled table, no page | 72 | 0.03 | 0.778 | 0.781 |
| block, plain phone | mottled table | 65 | 0.16 | 0.932 | 0.940 |
| cylinder, plain phone | mottled table | 69 | 0.14 | 0.956 | 0.957 |
| bracket, plain phone | mottled table | 69 | 0.17 | 0.790 | 0.823 |
| block, textured clean | bare table, table and scale from truth | 62 | 1.74 | 0.867 | 0.938 |
| cylinder, textured clean | bare table, same | 61 | 7.77 (1.46 without one wild frame) | 0.601 (0.873 without it) | 0.958 |
| other shapes and grounds | | | | author only*, see `methods/pagefree/NOTES.md` | |

All rows above are the skeptic's own runs. Repeat runs differ by about 0.01, so smaller differences mean nothing.

## Learned: what each cue is good for
- **Stereo between frames (`methods/stereo/`): measures depth, when the surface has texture.** Hollows go from
  0.24 to about 0.90 overlap, surface error at 95% from 4 to 13 mm to under 1 mm, controls are not damaged, with
  noisy cameras and with phone blur (cup 0.873). Shapes never used for tuning (bracket, relief block) score the
  same. It survives sloppy outlines: cup 0.875 with outlines 3 px too big, 0.838 with 2 px too small.
  On plain or glossy surfaces it fails and damages solids (block 0.854 to 0.784), even with true cameras.
  The share of the object matched at full size tells the two apart: 0.43 to 0.92 textured, 0.09 to 0.26 plain.
- **One-picture depth, Depth Anything V2 Small (`methods/mono/`): says where a hollow is, not how deep.** It works
  on plain objects (cup plain phone 0.227 to 0.564, cavity recall 0.81) and removes the cap outlines leave on a
  flat top (block 95% distance 4.4 to 1.0 mm). Its depth inside hollows is off by 4.8 mm (cup) and 5.7 mm (pocket
  box) at the median and 21.5 mm in the bowl, and the error is shared by all views, so more frames do not help.
  It cuts true solid: false carve 0.11 to 0.26 on thin-walled shapes. Relief of 1 to 2 mm is not found.
  Giving each frame the wrong depth picture drops the block from 0.967 to 0.573, so the gain is the network's.
- **Own shadows (`methods/shading/selfshadow.py`): prove space empty, safely, but only part of it.** A dark pixel
  plus the lamp direction (found from the page shadow, 0.3 to 2.8 degrees off*) digs 38 to 40% of a cup and about
  half of a pocket, same on plain, textured and glossy, and touches no control under any setting tried.
  One lamp only reaches down to its own rays; a lit hollow (bowl, the lump's dent) gets nothing.
  The one dangerous setting is the dark threshold: at 0.30 it removed 10% of the true pocket box; at 0.05 the
  false carve is back at the outline's level for about 0.05 less recall.
- **Shading as slope and fine relief (`relief.py`, `flatten.py`): no gain.** Overlap went down in all 40 relief
  runs*. Slopes on smooth bumps match truth (correlation 0.97*) but do not add up to a better shape.
- **Features for cameras (`methods/pagefree/`): better cameras than the page finder imitation.** With the page or
  any fine ground texture in view, COLMAP's cameras are 0.03 to 0.7 mm off where the imitation is 1.8 to 2.9 mm.
  They do nothing for hollows (cavity recall 0.00 to 0.17).
- **Big multi-view networks (`methods/ceiling/`, research licences, not reviewed by a skeptic):** on the owner's
  real mug video VGGT and DA3-Large show the mug hollow with a thin wall, cameras 2.5% and 1 to 2 degrees off the
  page's*. Relief is not found. Only DA3-Base has a licence that could ship, and it is the weakest*.

## Refuted or weakened by the skeptics
- Mono "3 to 8 mm off inside hollows": the bowl is 21.5 mm off. Its table row exists only because 15 to 21 of 36
  frames are dropped by a rule of thumb made on that shape.
- Mono "careful" setting is safe because it does little: cavity recall 0.09 on bracket and lump, 0.31 to 0.46 on
  block. No setting is both safe and finds shallow features.
- Mono "clean against phone" also changes the look (textured against plain), so it is not a capture comparison.
- Stereo "only removes material" has a cost: outlines 2 px too small lose material that never comes back (cup
  false carve 0.055 to 0.120). Nothing else in the stereo report was refuted.
- Shadow carve "false carve 0.078 to 0.079 on the cup" hides the cost: on an outline model that really is an outer
  bound it goes 0.002 to 0.010. "56% of the pocket" comes with a tunnel into one wall; the safe figure is about 50%.
  The tunnel is a threshold effect, not a flaw in the idea.
- Page shadow as an extra outline: removes 0.00% in all 40 runs*. The lamp sees no more than the cameras.
- Page-free "cylinder cameras 7.8 mm off, round shapes break": one frame placed 391 mm wrong dragged the fit.
  Without it 1.46 mm and 0.873. Still 0.085 under the baseline, and nothing in COLMAP's own numbers flags the frame.
- Page-free "as good as or better than the page": measured against the bench's imitation, never the real finder.
  "Within 0.03 on all shapes" is at the edge: bracket 0.030 and 0.033 under, from the typed scale (about 1% off).

## Not solved, not run
- Cutouts found from frames, the real page finder's cameras, a found lens: no track, no skeptic.
- Real video with truth: none exists. The owner's mug was used by `ceiling` only, with no truth to score against.
- Relief of 1 to 2 mm on a plain object: nothing finds it. On a textured one stereo's surface is 0.43 mm off at 95%
  on the relief block, but no one measured the grooves themselves.
- Plain and glossy hollows: best is mono at 0.56 to 0.69 overlap with ragged, unprintable insides.
- Thin walls: every method that digs also cuts the 4 mm wall (stereo 0.05, mono 0.11 to 0.26).
- A per-region texture gate, and any combination of two methods beyond shadow carve plus flatten on 4 cases*.
- Fewer than 72 frames as a real render; weak or sparse texture; several lamps at once; bounced light (only a
  brighter hollow was rendered: the shadow carve then does less, and nothing wrong).

## Running
See `BENCH.md` for the bench, and the "Reproduce" or "Commands" part of each `methods/<track>/NOTES.md`.
Data is not in the repo: `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/` (`SCAN_DEPTH_DATA`).
Dependencies used: numpy, OpenCV, open3d, onnxruntime / OpenVINO, pycolmap (BSD), matplotlib. `ceiling` alone
used research-only weights (CC BY-NC), which cannot ship.

## Round 2 and the wrap trial (2027-01-01 to 01-02): where to read

This file above still describes round 1. Round 2 was stopped before its own write-up; the notes of each track stand in for it.

- `methods/real/NOTES.md`: scan-fresh's own outlines and page finder on bench videos.
- `methods/cams/NOTES.md`: page cameras refined by feature tracks.
- `methods/mug/NOTES.md`: the owner's real mug.
- `methods/wrap/NOTES.md`: unrolled surface, placing the skin, relief routes.
- `methods/combo/NOTES.md`: the one combined automatic method and its frozen settings. `python3 combo.py CASE [key=value ...]` runs it on a bench case.
- `methods/combo/review/FROZEN_PARTIAL.md`: the frozen test's saved scores on held-out shapes and looks, and with found outlines. No verdict was written.
- `bench/NOTES.md`: the held-out shapes, the harder looks and the turntable light added in round 2.

The bench cases and all working data lived outside the repository and are gone with the session; `bench/make_all.py` renders them again.
- `methods/edges/NOTES.md`: depth-guided outlines plus depth shaping, through the app's scan steps (2027-01-02).
