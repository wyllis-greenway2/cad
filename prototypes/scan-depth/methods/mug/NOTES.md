# Track "mug": round 1's methods on the one real scan (throwaway prototype)

**Meant to learn:** do stereo, one-picture depth and own-shadow carving, which were built and scored on renders,
do anything useful on the owner's real mug video? What do real frames need that renders did not, and what should
the bench imitate better?

**Learned (2027-01-01, one video, no truth):** the order of the methods turns round on real video. Stereo, the
best on renders, leaves the glazed inside filled, or with the steep views added drills pits through the floor. One-picture depth, the rough one on renders, is the only method
that hollows the mug. Own-shadow carving removes nothing, because the inside of a pale mug is the brightest part of
the picture, not the darkest. Details, every number and every failure below.

PRIVACY. The page under the mug is a personal document. No frame, crop or texture with the page is in this folder.
All data is under `/tmp/claude-0/s/895284824290/scratchpad/mug-upload/r2/` (`R2` below). Pictures here show
sections, shaded geometry, or the mug's own outside wall unrolled (`emboss.jpg`), never the page.

There is no truth for this mug. Nothing below is a score against truth; `bench/score.py` cannot be used.
What stands in for it is said with each table. Known from elsewhere: the pipeline's trimmed model is 94.8 mm high,
so the rim is at about 95 mm; the pipeline's own guess for the floor's middle is 16 to 17 mm above the page
(run.log), round 1's big networks said 20 to 27 mm (`../ceiling/NOTES.md`). A ceramic mug's wall is 3 to 5 mm.

## The scan, as the adapter found it
- 1162 frames of 1080 x 1920, 321 with a page camera (`poses_tracked.npz`). Lens found by the pipeline: focal 698 px
  at 810 px width, bend (0.023, -0.071). Camera 222 to 283 mm from the mug (median 267): 0.38 mm a pixel at 810 px,
  close to the bench's 0.42.
- Three turns of the page with the phone looking down about 50, 40 and 20 degrees, then one second from above.
  **Only 12 of 321 located frames look down more than 60 degrees (10 more than 65).** The bench has a whole ring
  of 24 frames at 65 degrees.
- Sharpness (variance of the Laplacian) 16 to 57, median 33.
- The mug: pale mauve, matte-looking outside with an embossed band (diamonds, dots, stars) on the lower half;
  white glazed inside with no mark on it; rim and handle plain.

## The adapter (`adapt.py`, `add_top.py`)
Two bench cases without truth, `R2/cases/mug_A` and `mug_B`, from disjoint halves of the video. A located frame
goes to the half of the pipeline outline nearest to it in time (outline 0, 2, 4 ... to A, the others to B), so a half
owns its frames and its outlines. Per half:
- 72 frames at 810 x 1440 straight from `object.webm`: the blurriest 30% dropped, then a farthest-point choice by
  viewing direction. Nearest other view: 6.4 (A) and 5.5 (B) degrees at the median, 24 and 30 at worst (bench: 15).
- `cams.npz`: the page pipeline's cameras in mm and its lens. `R_noisy = R`: there is one set of cameras.
- `outlines.npz`: that half's 90 pipeline outlines (`edges/masks.npz`) with their cameras.
- `hull_noisy.npz` (8% of views may disagree) and `hull_noisy_strict.npz` (none may), carved from those outlines
  by `bench/baseline.py`'s own code on a 1 mm grid. The 8% hull is the pipeline's `model.stl` to 0.16 mm at the
  median (0.12 median, 1.72 at 95% below 85 mm height), but it keeps a false cap: top at 102 mm, where the pipeline
  trims its model to 94.8 mm.
- No `masks_true`, `depth_true`, `truth`, `scoregrid`. `meta.json` says `truth: false`.

`R2/held/`: 16 frames in neither half and without an outline, for checks.
`mug_At`, `mug_Bt` (`add_top.py`): the same plus every located frame of that half that looks down more than 55
degrees (95 and 100 frames; 5 each look down more than 65).

Loading: `SCAN_DEPTH_DATA=R2` and then `load_case("mug_A")`, or give the folder. `mugc.py` sets that variable, so
every round 1 module then reads and writes its caches under R2 and nothing of the mug lands in the bench's data.

## How the methods were run
"Unchanged" means: round 1's modules imported as they are, same constants, called in the same order as their
own run scripts, less the scoring (`run_stereo.py`, `run_mono.py`, `run_shadow.py`). Starting hulls as in round 1:
stereo from the 8% hull, one-picture depth and own-shadow from the strict hull.

Changes tried, each one said:
1. **One-picture depth from the 8% hull** (`hull=hull_noisy`, tag `h8`). Reason: the strict hull is not usable on
   real outlines (below).
2. **One-picture depth with every frame** (`step=1`, tag `s1`; round 1 fused every second frame).
3. **Every steep view added** (cases `mug_At`, `mug_Bt`).
4. **Stereo: agreement limit by match size** (`fuse_try.py agree_by_size=1`, tag `bysize`). Round 1 confirms a depth
   when 2 neighbours measured the same point within 1.5 mm. A depth found at quarter size was searched in 4 mm steps,
   so on the inside, where only quarter size matches, almost nothing was confirmed. The limit becomes 1.5 mm times
   the size (1, 2 or 4). Matching is not redone.

## Table 1: sections against the outline model (`measure.py`)
No truth. The mug's axis is the middle of the largest circle in the 8% hull's level cut at half height. "floor": the
lowest empty cell on the axis, mm above the page (the top, 102, means the inside is not dug). "wall": thickness of
the first solid run outwards from the axis, away from the handle, from 8 mm above the floor to 8 mm under the top.
"outer skin": how far the result's outside lies inside the 8% hull of the same half (median / 95%, share over 2 mm).
"handle hole": closed empty area in the cut through the handle, outside the body (the 8% hull has about 900 mm2;
0 means the handle's loop is broken or filled).

| method | half | volume cm3 | floor mm | wall median (10% to 90%) mm | no wall at all | outer skin inside the 8% hull | handle hole mm2 |
|---|---|---|---|---|---|---|---|
| outline model, 8% | A / B | 575 / 575 | 102 / 102 | - | - | 0 | 894 / 906 |
| outline model, strict | A / B | 512 / 516 | 101 / 101 | - | - | 1.75 / 5.25, 0.38 and 1.75 / 4.00, 0.35 | 0 / 0 |
| stereo, unchanged | A | 478 | 75 | 3.50 (0.50 to 18.50) | 0.00 | 0.25 / 2.75, 0.10 | 1021 |
| stereo, unchanged | B | 483 | 69 | 6.25 (0.75 to 31.75) | 0.00 | 0.25 / 2.50, 0.08 | 1039 |
| stereo, limit by size (4) | A | 362 | 68 | 2.00 (0.50 to 6.75) | 0.01 | 1.00 / 8.25, 0.25 | 1072 |
| stereo, limit by size (4) | B | 376 | 63 | 2.50 (0.50 to 8.00) | 0.02 | 0.75 / 5.00, 0.20 | 1082 |
| stereo, unchanged, steep views (3) | A | 386 | 12 | 6.50 (1.00 to 35.75) | 0.00 | 0.25 / 2.75, 0.09 | 1012 |
| stereo, unchanged, steep views (3) | B | 389 | 10 | 18.25 (1.25 to 39.25) | 0.00 | 0.25 / 2.50, 0.07 | 12 |
| stereo, limit by size, steep views (3, 4) | A | 227 | 10 | 4.25 (0.75 to 27.25) | 0.03 | 1.00 / 15.66, 0.25 | 1066 |
| stereo, limit by size, steep views (3, 4) | B | 205 | 9 | 4.25 (0.75 to 28.00) | 0.03 | 0.75 / 8.50, 0.23 | 18 |
| one-picture, unchanged | A | 269 | 40 | 3.75 (1.50 to 7.25) | 0.03 | 2.25 / 6.25, 0.57 | 0 |
| one-picture, unchanged | B | 276 | 43 | 4.75 (1.75 to 8.00) | 0.11 | 2.50 / 43.50, 0.58 | 0 |
| one-picture careful, unchanged | A | 316 | 41 | 7.25 (4.25 to 12.75) | 0.00 | 1.75 / 5.25, 0.39 | 0 |
| one-picture careful, unchanged | B | 319 | 43 | 7.25 (4.50 to 11.50) | 0.00 | 1.75 / 4.00, 0.37 | 0 |
| one-picture, 8% hull (1) | A | 252 | 51 | 2.00 (0.50 to 9.00) | 0.70 | 2.00 / 45.25, 0.49 | 925 |
| one-picture, 8% hull (1) | B | 250 | 51 | 4.00 (0.50 to 9.15) | 0.71 | 6.25 / 45.50, 0.57 | 934 |
| one-picture careful, 8% hull (1) | A | 345 | 55 | 4.50 (0.75 to 11.25) | 0.17 | 0.25 / 43.75, 0.21 | 896 |
| one-picture careful, 8% hull (1) | B | 330 | 53 | 3.12 (0.75 to 9.50) | 0.15 | 0.25 / 43.50, 0.27 | 908 |
| one-picture careful, 8% hull, all frames (1, 2) | A | 332 | 40 | 4.75 (1.00 to 18.00) | 0.14 | 0.25 / 44.00, 0.22 | 895 |
| one-picture careful, 8% hull, all frames (1, 2) | B | 333 | 42 | 3.75 (0.75 to 14.00) | 0.16 | 0.25 / 44.00, 0.24 | 906 |
| one-picture, all frames (2) | A | 258 | 38 | 4.50 (2.00 to 8.25) | 0.04 | 2.25 / 6.25, 0.53 | 0 |
| one-picture, all frames (2) | B | 264 | 36 | 5.50 (2.50 to 10.25) | 0.10 | 2.25 / 44.00, 0.58 | 0 |
| one-picture careful, all frames (2) | A | 308 | 39 | 7.75 (4.50 to 12.75) | 0.00 | 1.75 / 5.25, 0.38 | 0 |
| one-picture careful, all frames (2) | B | 311 | 36 | 8.25 (5.25 to 13.50) | 0.00 | 1.75 / 4.00, 0.37 | 0 |
| one-picture, all frames, steep views (2, 3) | A | 242 | 32 | 4.00 (2.00 to 8.50) | 0.03 | 2.25 / 6.25, 0.53 | 0 |
| one-picture, all frames, steep views (2, 3) | B | 237 | 30 | 4.75 (2.00 to 9.75) | 0.10 | 2.25 / 44.50, 0.58 | 0 |
| **one-picture careful, all frames, steep views (2, 3)** | A | 295 | 35 | 7.00 (4.25 to 12.75) | 0.00 | 1.75 / 5.25, 0.38 | 0 |
| **one-picture careful, all frames, steep views (2, 3)** | B | 296 | 32 | 7.50 (4.75 to 15.00) | 0.00 | 1.75 / 4.00, 0.36 | 0 |
| own shadow, unchanged | A / B | 512 / 516 | 101 / 101 | - | - | as the strict hull | 0 / 0 |

Reading it, with the pictures (`pictures/sections_*.png`, `views_A.jpg`, `views_At.jpg`):
- **Stereo, unchanged: the inside stays filled.** A ragged dent of 25 to 30 mm under a lid that stays on, bubbles
  along the walls, the embossed band turned rough. It does not even remove the 7 mm false cap. Volume 575 to 480 cm3.
- **Stereo with the limit by size:** a hollow of about 35 mm with a flat false floor at 63 to 68 mm, the same in
  both halves, and holes through the upper wall (wall under 1 mm in a quarter of the places). Not a mug.
- **Stereo with the steep views added: shafts, not a hollow** (`pictures/sections_stereot.png`,
  `sections_stereo_bysizet.png`). The 23 and 28 extra views take out twice as much (97 to 189 cm3 in A) but as
  two or three narrow pits that go down to 9 to 12 mm above the page, under every estimate of the floor (16 to 38 mm),
  with pillars of "solid" left standing between them up to 60 to 70 mm. The level cut at 20 mm shows holes of 10 mm
  where there is ceramic floor. The wall number is meaningless here (10% to 90%: 1 to 36 mm). In half B the handle's
  loop closes up (12 mm2). With the limit by size the pits merge and the two halves overlap by only 0.53.
  Full-size match share of the whole object falls to 0.281 (A) and 0.295 (B): more views of the glazed inside.
- **One-picture depth, unchanged: a hollow mug-like shape.** Floor at 40 to 43 mm with a cone in the middle; the
  "careful" setting gives a closed wall of 7 mm (4 to 13); the plain setting cuts holes in it (3% and 11% of places).
  The handle's loop is broken and the outside has flat cuts up to 5 mm deep: that is the strict hull it starts
  from, not the depth (the strict hull alone has them: 35 to 38% of the outside more than 2 mm inside the 8% hull).
- **From the 8% hull the handle stays, and a third of the upper wall goes** (no wall in 14 to 17% of places with
  the careful setting, 70% with the plain one; the same arc is missing in both halves).
- **All frames and the steep views bring the floor down**, 41 to 39 to 35 mm (A) and 43 to 36 to 32 mm (B), and
  round it into a bowl. That floor is not a measurement, it is where the 59 degree views stop seeing (next
  section). The wall is about twice as thick as a ceramic wall. This is the best result of the track:
  `pictures/sections_mono_careful_s1t.png`, `pictures/views_At.jpg`.
- **Own shadow: 0.8 and 0.9 cm3 removed of 512 and 516.** Nothing.

## The floor is seen by ten frames, and in those the depth fit gives way (`floor_seen.py`, `floor_modes.py`)
With the rim at 95 mm and the opening about 39 mm in radius, a view that looks down e degrees sees the axis no lower
than 95 - 39 tan(e): 48 mm at 50 degrees, 30 mm at 59, the floor itself only above about 64 degrees. Per half
there are 5 views over 65 degrees (74 to 77; half A has one more at 70), all from the last second of the video.

Height above the page of the one-picture depth points within 8 mm of the axis, per view, before any fusion
(`mug_At`; `mug_Bt` is the same: 82 to 89 mm in its 5 steep views, median 35 mm in its 28 views at 50 to 65):

| view looks down | round 1's fit ("hull"): floor mm (scale) | "rim" | "page+rim" | "page" |
|---|---|---|---|---|
| 77 | 86 (0.11) | 79 (0.17) | 56 (0.34) | fit gives scale 0 |
| 76 | 84 (0.14) | 80 (0.17) | 60 (0.35) | scale 0 |
| 75 | 86 (0.11) | 78 (0.18) | 56 (0.35) | scale 0 |
| 74 | 86 (0.12) | 77 (0.20) | 57 (0.35) | scale 0 |
| 70 | 38 (0.38) | 35 (0.41) | 30 (0.44) | scale 0 |
| 58 to 59 (the 7 steepest of the rest) | 31 to 42 | not run | not run | not run |

- In the four steepest views round 1's fit puts the "floor" at 84 to 86 mm, 10 mm under the rim, with a scale a
  third of the 70 degree view's. This is the failure `mono/fuse.py` describes (a view that shows little but the
  hull's flat lid agrees with the lid by switching the network off); on the bench it hit the bowl, here it hits
  exactly the frames that matter. The fusion then outvotes them.
- The other fits that `mono.align` already has do not mend it: "rim" 77 to 80 mm, "page+rim" 56 to 60 mm,
  "page" alone collapses (from above the paper is all at one depth).
- The one view at 70 degrees says 30 to 38 mm. The pipeline's own top-view guess is 16 to 17 mm, round 1's big
  networks said 19 to 34 mm. **So the floor's height is not known to better than 16 to 38 mm from this video**, and
  the fused 32 to 35 mm is the 59 degree views' line of sight (30 mm), not the floor.

## Table 2: half A against half B (`measure.py`)
The two halves share no frame and no outline (they do share the camera track and the lens). "removed parts
overlap": of the volume either half took out of the 8% hull, the share both took out. Distances between the two
surfaces in mm, median / 95%; "new skin" is surface more than 2 mm from the half's own 8% hull.

| method | solids overlap | removed A / B cm3 | removed parts overlap | surface A to B, all | skin the hull had | new skin |
|---|---|---|---|---|---|---|
| outline model, 8% | 0.986 | 0 / 0 | - | 0.13 / 0.55 | 0.13 / 0.55 | - |
| outline model, strict | 0.966 | 63 / 59 | 0.65 | 0.22 / 2.09 | 0.16 / 1.14 | 0.48 / 3.44 |
| stereo, unchanged | 0.874 | 97 / 92 | 0.48 | 0.42 / 4.38 | 0.25 / 1.20 | 1.14 / 6.33 |
| stereo, limit by size | 0.779 | 213 / 199 | 0.62 | 0.61 / 3.99 | 0.30 / 1.30 | 1.09 / 4.77 |
| stereo, unchanged, steep views | 0.752 | 189 / 185 | 0.54 | 0.51 / 4.77 | 0.23 / 1.10 | 1.17 / 6.64 |
| stereo, limit by size, steep views | 0.527 | 348 / 370 | 0.68 | 0.69 / 4.90 | 0.30 / 1.41 | 1.12 / 5.61 |
| one-picture, unchanged | 0.823 | 306 / 299 | 0.82 | 0.56 / 4.22 | 0.16 / 1.31 | 0.95 / 4.71 |
| one-picture careful, unchanged | 0.882 | 259 / 255 | 0.83 | 0.38 / 3.15 | 0.17 / 1.26 | 0.77 / 3.86 |
| one-picture, 8% hull | 0.808 | 323 / 325 | 0.83 | 0.73 / 7.32 | 0.21 / 4.31 | 1.60 / 8.45 |
| one-picture careful, 8% hull | 0.792 | 230 / 245 | 0.71 | 0.69 / 4.63 | 0.19 / 2.79 | 1.53 / 5.26 |
| one-picture careful, 8% hull, all frames | 0.811 | 243 / 242 | 0.75 | 0.57 / 4.57 | 0.16 / 1.51 | 1.45 / 5.68 |
| one-picture, all frames | 0.810 | 317 / 310 | 0.82 | 0.54 / 4.95 | 0.16 / 1.47 | 0.97 / 5.79 |
| one-picture careful, all frames | 0.868 | 267 / 264 | 0.82 | 0.39 / 3.45 | 0.17 / 1.27 | 0.83 / 4.12 |
| one-picture, all frames, steep views | 0.790 | 333 / 338 | 0.83 | 0.50 / 4.84 | 0.16 / 1.33 | 0.89 / 5.55 |
| **one-picture careful, all frames, steep views** | 0.873 | 280 / 279 | 0.84 | 0.37 / 3.81 | 0.17 / 1.24 | 0.74 / 4.73 |
| own shadow, unchanged | 0.965 | as strict | 0.65 | 0.22 / 2.08 | 0.17 / 1.16 | 0.48 / 3.38 |

- Real outlines and cameras repeat to 0.13 mm (median) and 0.55 mm (95%) between halves: that is the floor under
  every other row.
- Stereo disagrees with itself most: half of what it removes (0.48) is removed in only one half, and its new skin
  is 1.1 mm (median) and 6.3 mm (95%) apart. It also doubles the 95% distance on skin the hull already had
  (0.55 to 1.20 mm): the rough embossed band is noise, not relief.
- One-picture depth agrees with itself better (0.82 to 0.84 of the removed volume, new skin 0.74 to 0.97 mm apart).
- **The limit of this test:** a method that is wrong the same way in every frame passes it. The false floor of
  "stereo, limit by size" is at the same height in both halves, and one-picture depth removes the same arc of wall
  in both halves when started from the 8% hull. Agreement between halves finds noise, not bias.

## Table 3: where stereo finds matches (`share.py`, both halves, 144 frames)
A pixel's part is read off where its line of sight enters the 8% hull.

| part of the mug | pixels a frame | grey spread in a 7 px window (of 255) | matched at full size, score over 0.7 | any match over 0.5, any size | confirmed by 2 neighbours |
|---|---|---|---|---|---|
| into the opening (glazed inside) | 15739 | 3.1 | 0.115 | 0.801 | 0.184 |
| outside, lower (embossed) | 10108 | 3.7 | 0.541 | 0.965 | 0.736 |
| outside, upper (plain) | 15706 | 2.1 | 0.174 | 0.799 | 0.380 |
| handle | 5304 | 7.6 | 0.561 | 0.967 | 0.666 |

- Whole object, the number behind round 1's 0.33 gate: **0.319 (A) and 0.346 (B)**. The gate says "too plain" for
  one half and "textured enough" for the other. On renders the two groups were 0.09 to 0.26 and 0.43 to 0.92; the
  real mug falls in the gap. A whole-object gate is of no use here; per part the numbers separate well
  (0.12 and 0.17 against 0.54 and 0.56).
- The embossed band matches as well as the bench's textured cup (0.43 to 0.61) although it has no colour pattern:
  the relief's own shading is texture enough for matching. The handle's edges likewise.
- The glazed inside has matches at some size in 80% of pixels, but only 18% are confirmed. In the four frames
  looked at they are nearly all quarter-size matches (on smooth shading and reflections, there is nothing else
  to match), and they do not agree between views.
- Same window spread on bench cases, whole object: textured clean 7.2, textured phone 7.5, plain phone 5.6.
  The real mug's surfaces carry half the fine contrast of the bench's PLAIN phone look (whose contrast is sensor
  noise the phone's video does not have).

## Table 4: against frames and outlines not used (`reproject.py`)
(1) The result of one half drawn into every third view of the OTHER half's 90 pipeline outlines (which its hull
never saw): overlap, and the share of the outline the result does not cover. (2) The result drawn as depth into the
16 held-out frames: where its depth jumps by more than 4 mm away from its own outline it claims an edge inside the
object (the rim in front of the inside, the handle in front of the wall). Share of those pixels that lie on one of
the frame's strongest 20% of brightness edges inside the object (within 2 px). 0.20 is chance.

| method | outline overlap: median (worst 10%) | outline not covered: median (worst 10%) | added outside | claimed inner edges, px a frame | on a real edge |
|---|---|---|---|---|---|
| outline model, 8% | 0.960 (0.935) | 0.021 (0.037) | 0.018 | 828 | 0.47 |
| outline model, strict | 0.925 (0.906) | 0.075 (0.093) | 0.001 | 1060 | 0.29 |
| stereo, unchanged | 0.953 (0.933) | 0.032 (0.048) | 0.012 | 4917 | 0.16 |
| stereo, limit by size | 0.947 (0.928) | 0.040 (0.055) | 0.009 | 8551 | 0.13 |
| one-picture, unchanged | 0.880 (0.833) | 0.120 (0.167) | 0.000 | 2319 | 0.33 |
| one-picture careful, unchanged | 0.918 (0.899) | 0.081 (0.100) | 0.000 | 1932 | 0.32 |
| one-picture careful, all frames | 0.919 (0.899) | 0.081 (0.100) | 0.000 | 1798 | 0.33 |
| one-picture careful, all frames, steep views | 0.920 (0.900) | 0.080 (0.098) | 0.000 | 1881 | 0.30 |
| one-picture careful, 8% hull, all frames | 0.922 (0.829) | 0.066 (0.152) | 0.011 | 3898 | 0.23 |

- Outlines: stereo costs 1 to 2% of the outline on top of the 8% hull's 2.1%. The careful one-picture result
  loses 8.1%, of which 7.5% is the strict hull it started from; the plain setting loses 12%. From the 8% hull the
  median is no better (6.6%) and the worst views lose 15%: the missing arc of wall.
- Inner edges: the 8% hull's own inner edges (the handle in front of the body) are real in 47% of pixels. **Stereo's
  are below chance (0.16, 0.13) and there are 6 to 10 times as many: they are the bubbles and holes, not the mug.**
  One-picture depth's rim edge is on a real edge in 30 to 33% of pixels, a little over chance. This test is weak
  for a white inside: the rim in front of a white wall is a faint edge in the frame.
- The outline test cannot see the inside at all, and it rewards doing nothing.

## Cameras and light (`camcheck.py`, `light_moves.py`, `shadow_why.py`)
- **The page cameras line neighbouring frames up about as well as the bench's imitation.** `camcheck.py` lays
  each frame's 2 nearest neighbours over it through the 8% hull's side skin and searches the shift that lines the
  fine brightness up (pixels within 10 px of the outline left out):

  | case | cameras | shift, median px | 90% | worst | correlation at that shift / with none |
  |---|---|---|---|---|---|
  | bench cup textured clean | true (control) | 0.06 | 0.07 | 0.08 | 0.94 / 0.94 |
  | bench cup textured clean | noisy | 1.34 | 2.80 | 4.28 | 0.87 / 0.60 |
  | bench cup textured phone | noisy | 1.30 | 2.59 | 3.61 | 0.72 / 0.55 |
  | real mug, half A | page pipeline | 1.22 | 2.85 | 7.60 | 0.67 / 0.58 |
  | real mug, half B | page pipeline | 1.11 | 2.57 | 6.69 | 0.65 / 0.58 |

  48 pairs a row. In mm on the object that is 0.46 and 0.42 mm (real) against 0.56 mm (bench). So the bench's noisy
  cameras are a fair stand-in at the median; the real ones have a longer tail (worst pair 7 px against 4). This
  compares near views only: a drift shared by a stretch of video would not show. A first version of this check
  read 6 px for the bench's TRUE cameras, because the brightness jump at the outline was in it; the control row
  is there for that reason. Stereo's failure inside the mug is not a camera problem.
- **The light turns relative to the mug.** The same spot on the side of the mug, seen face on in different views,
  changes its brightness (90% minus 10% of its views, over the median) by 0.72 at the median (0.48 to 1.11 over
  spots). Bench: 0.03 on cup textured clean, 0.27 on cup plain phone (glare and uneven light of the phone imitation).
- The page's shadow follows the camera: with the lamp found from the page shadow (round 1's `shadow.py`) in 8 groups
  of frames by where the camera stands, the lamp sits 55 to 96 degrees to one side of the camera's compass direction
  in 6 groups (the other two: -98 and +134, both with the lamp found almost overhead, where compass means little).
  Shadow overlap is 0.23 to 0.38 in every group: the light is soft and the shadow faint. Over all frames at once
  round 1's finder answers "overhead" ((-0.02, -0.26, -0.97), overlap 0.36), the average of a turning shadow.
- **There is no dark hollow.** Pixels that look into the mug: median 0.425 in linear light, 0.01% of them below
  the level selfshadow.py takes for "unlit" (0.184). The outside wall: median 0.172, 56% below that level. The
  white inside is lit by the room and by itself; the mauve outside is the dark part.

## The embossed pattern (`emboss.py`, `pictures/emboss.jpg`)
The outside wall unrolled (0.5 degree by 0.5 mm) on the 8% hull's outer skin, per half from its own frames.
| band | map | agreement A to B (correlation) | rms of A | part both halves share (rms) |
|---|---|---|---|---|
| lower, embossed | shade (fine brightness, mean over views) | 0.93 | 0.020 | 0.019 |
| lower, embossed | relief from stereo's confirmed depths | 0.22 | 0.34 mm | 0.16 mm |
| lower, embossed | fine detail of one-picture depth | 0.06 | 0.05 mm | 0.01 mm |
| upper, plain | shade | 0.90 | 0.009 | 0.008 |
| upper, plain | relief from stereo | 0.11 | 0.52 mm | 0.17 mm |
| upper, plain | fine detail of one-picture depth | 0.69 | 0.05 mm | 0.06 mm |

Both depth maps are the measured value minus its own 3 mm average. Correlation of a depth map with the shade map at
the best shift within 4 mm: stereo +0.13 and +0.15 in the embossed band (+0.05 in the plain band), one-picture
-0.11 and -0.08 (+0.07, +0.04).

- **In the shading: yes, plainly.** The unrolled shade map shows the whole pattern (diamonds, rows of dots, stars),
  the same from both halves (0.93), at twice the contrast of the plain band (2.0% against 0.9%).
- **In stereo depth: a trace, not a measurement.** The two halves' relief maps agree a little more in the embossed
  band than in the plain one (0.22 against 0.11) and faint diagonals can be seen in the picture, but the part the
  halves share is 0.16 mm against 0.34 mm in all: noise is twice the signal, and the plain band shows the same
  0.17 mm of shared "relief" where there is none. With 1 mm plane steps and a 7 px (2.7 mm) window this is what
  can be expected.
- **In one-picture depth: nothing** (0.06, 0.05 mm). The 0.69 in the plain band is a few broad streaks, not detail.
- Stereo puts the outside wall 0.2 to 0.3 mm (embossed band) and 0.7 to 0.8 mm (plain band) inside the 8% hull.
- Not tried: turning the shading into relief. The light turns with every frame here, which rules out round 1's
  one-lamp relief code but is exactly what photometric stereo wants: each spot is seen by about 14 views of a
  half under different light. Nobody built that.

## What works on real video, what only worked on renders
| cue | on renders (round 1) | on the real mug |
|---|---|---|
| stereo between frames | hollows 0.24 to 0.90 overlap on textured shapes | matches the embossed band and the handle; the glazed inside stays filled, or gets a false floor at 65 mm with one change, or pits through the real floor with the steep views; roughens the outside by noise; its gate number sits on the threshold |
| one-picture depth | finds hollows, depth off by 5 to 20 mm, cuts thin walls | the only one that hollows the mug; floor set by how steep the views are, not measured; wall twice too thick or holed; the result hangs on the starting hull |
| own-shadow carving | digs 38 to 40% of a dark cup | nothing: no dark hollow, no fixed lamp |
| shading as relief | no gain | not run as a method; the pattern is plain to see in the shading (see above) |
| strict outline hull as a start | costs 1 to 9% of the solid | breaks the handle's loop and cuts the sides (1.75 mm at the median, 4 to 5 mm at 95%) |

## What the bench should imitate (concrete render changes)
1. **A pale glazed look**: albedo about 0.85, no pattern at all, fine contrast of 2 to 3 grey levels in a 7 px
   window (today's plain phone look has 5.6 from noise). Less sensor noise, more of the smoothing a phone's video
   codec does.
2. **Light that bounces.** Inside a hollow add the light the hollow's own walls throw back (even one bounce with
   albedo 0.85), so that the inside of a white cup is as bright as or brighter than its outside. Today a hollow gets
   a fixed 12% and is dark, which is what own-shadow carving and the "dark means hollow" finding rest on.
3. **Light fixed to the room, not to the page.** Keep the camera still and turn page and object under the lamp
   (or the same thing: rotate the lamp with the camera's compass direction). One soft window-like light (an area
   of 30 to 60 degrees) plus fill, so that the page shadow is faint (overlap 0.3 with the best lamp direction).
   Target: brightness swing of a spot over views about 0.7.
4. **Relief without paint**: an embossed band on a one-colour surface (a guess at this mug's: 0.3 to 0.5 mm high,
   lines and dots 2 mm wide; nobody measured it), so that "texture" exists only as shading that changes with the light.
5. **The real camera path**: rings at 20, 40 and 50 degrees, 267 mm away, and only about ten frames from above at
   the very end, not a ring of 24 at 65 degrees. Frames unevenly spaced (nearest view 5 to 6 degrees at the median).
6. **Outlines with real faults**, so that the strict hull fails as it does here: take the pipeline's own outlines
   on rendered phone video (another track does this), or faults sized to match: here the strict hull lies
   1.75 mm (median) inside the 8% hull, more than 2 mm on 35 to 38% of the sides, and has lost the handle's loop.
7. **A false cap**: the untrimmed 8% hull is 7 mm higher than the rim.
8. Cameras: the bench's noisy ones match the real ones between near views (1.3 against 1.2 px). Add a few bad
   pairs (the real worst is 7 px). Drift along the video was not measured here.

## Not run
- No score against truth: there is none. Wall thickness is judged against "3 to 5 mm for a ceramic mug", which
  nobody measured on this mug; the floor's true height is unknown (16 to 38 mm by the estimates there are).
- Frames at full size (1080 x 1920): `adapt.py 72 1080` builds them, no method was run on them.
- Own-shadow carving with a lamp that turns with the camera: not built. With 0.01% dark pixels inside there is
  nothing for it to carve.
- Shading as relief (`shading/relief.py`, `flatten.py`): not run. They need one fixed lamp.
- Stereo with other windows, other neighbours, or matching redone in any way: not run. Only its fusion was changed.
- Own-shadow on `mug_At`, `mug_Bt`; tables 3 and 4 for stereo on `mug_At`, `mug_Bt` (only tables 1 and 2 were made for it).
- One-picture depth on `mug_At`, `mug_Bt` from the 8% hull; any mix of two methods; the big networks of `ceiling`.
- The pipeline's lens and cameras were taken as they are; no refinement.
- One mug, one room, one video. Everything here may be different for a dark or a matte object.

## Commands (from this folder; threads are capped at 2 by the modules)
    python3 look_cams.py                      # sharpness and camera position of the 321 located frames
    python3 adapt.py                          # cases mug_A, mug_B, held frames, both hulls (about 3 minutes)
    python3 add_top.py                        # cases mug_At, mug_Bt
    python3 run_stereo.py mug_A               # unchanged stereo (7 minutes alone); same for mug_B, mug_At, mug_Bt
    python3 fuse_try.py mug_A tag=bysize agree_by_size=1
    python3 run_mono.py mug_A                 # unchanged (tags "", "_careful"); hull=hull_noisy tag=_h8; step=1 tag=_s1
    python3 run_shadow.py mug_A
    python3 measure.py hull hull_strict stereo stereo_bysize mono mono_careful shadow     # tables 1 and 2, section pictures
    MUG_SUFFIX=t python3 measure.py mono_s1 mono_careful_s1 stereo stereo_bysize          # the same on mug_At, mug_Bt
    python3 share.py                          # table 3
    python3 reproject.py hull stereo mono_careful ...                                     # table 4
    python3 camcheck.py R2/cases/mug_A        # also takes a bench case folder
    python3 light_moves.py R2/cases/mug_A     # also takes a bench case folder
    python3 shadow_why.py A
    python3 floor_seen.py mug_At; python3 floor_modes.py mug_At
    python3 emboss.py
    python3 views.py pictures/views_A.jpg A hull hull_strict stereo stereo_bysize mono_careful mono_careful_h8s1
    python3 peek.py R2/cases/mug_A R2/look/peek_A.jpg     # the mug alone, page blanked; keep it outside the repo

Files: `mugc.py` (paths; points every round 1 module's data folder at R2), the scripts above, `pictures/`.
Results: `R2/results/<case>/<method>.npz` (`verts`, `tris`, `field`, `x`, `y`, `z`), logs in `R2/logs/`.
