# Video to CAD test rig (throwaway prototype)

**To learn:** when a part whose true shape is known is filmed the way the Video to 3D model tool films it, how
far is the mesh the scan pipeline gives (`prototypes/scan-fresh/fit/run.py`) from the truth, and in what way is it
wrong? The Mesh to CAD tool has to turn such meshes into real parts, so it needs test scans with a known answer.

Nothing here is product code. The renderer and the pipeline are used as they are (imported, never edited).

## What is here
- `shapes.py`: 15 parts as signed distance functions (positive inside, mm), each with a family:
  turned (`shaft`, `knob`, `bottle`, `frustum`, `bowl`), pulled (`block`, `bracket`, `nut`, `plate`, `plateup`,
  `tee`), mixed and free (`mug`, `peg`, `pebble`, `figure`). 30 to 110 mm, standing on the middle of an A4 page.
- `rig.py`: renders the two videos of a part with `render.py`, writes the truth beside them, runs the pipeline.
- `score.py`: compares the pipeline's `model.stl` with the truth.

## How to run
    python3 rig.py list
    python3 rig.py make OUT block shaft      # videos and truth, about 80 s a part
    python3 rig.py scan OUT block shaft      # the real pipeline, about 4 minutes a part on 2 cores
    python3 rig.py all OUT                   # every part, one after another
    python3 score.py OUT                     # table, and OUT/scores.json

`OUT` should be outside the repository (a part takes about 70 MB). Settings: `THREADS` (cores the pipeline may
use, default 2), `VOXEL` (step of the truth mesh, default 0.5 mm), `FOCAL` (lens, see below). Needs numpy, scipy,
cv2, onnxruntime and the depth model `app/src/scan3d/model/depth-anything-v2-small.onnx`.

## What a part's folder holds
| File | What |
|---|---|
| `empty.mp4`, `object.mp4` | the bare page (60 frames) and the part on it (270 frames: three rounds at about 62, 40 and 18 degrees), 1080 x 1920 |
| `truth.stl` | the true surface, 0.5 mm mesh, in the frame of `model.stl` (below) |
| `truth_world.npz` | the same in the page frame: `verts` (V, 3), `tris` (T, 3) |
| `shown_world.npz` | the 1.5 mm mesh `render.py` really draws in the videos (edges a little rounded: 0.15 mm mean from the truth), page frame |
| `truth_poses.npz` | the true cameras: `K` (3, 3) and `dist` (5,) for the 1080 x 1920 video, `size` (2,), `K1440` (3, 3) the same lens for the pipeline's 1440 square frames, `empty_R` (60, 3, 3), `empty_t` (60, 3), `object_R` (270, 3, 3), `object_t` (270, 3); a page point `p` in mm is at `R @ p + t` in the camera, frame `i` of the video is row `i` |
| `truth.json` | name, family, size, volume, `middle` (where the part's bounding box stands on the page), lens |
| `truth.npz` | `render.py`'s own note of the box (`size`, `rotation`, `centre`) |
| `scan.log`, `scan.json` | what the pipeline printed; whether it worked and how long it took |
| `work/` | the pipeline's folder, untouched: `model.stl` (the result), `poses_tracked.npz` (`K` (N, 3, 3) for 1440 square frames, `dist` (5,), `video` (N,) 0 bare page and 1 part, `frame` (N,), `rvec` (N, 3), `tvec` (N, 3) in metres), `depth/masks.npz` and `edges/masks.npz` (`masks` (M, 720, 720) of 0 and 1, the square frame halved; `index` (M,) rows of `poses_tracked.npz`), `rough/` and `model/` (`mesh.stl`, `mesh_world.npz` with `verts`, `tris` in the page frame, `mesh_preview.png`), `where/`, `reference.png`, `v0.mp4`, `v1.mp4` (the videos as 1440 squares) |

## Frames and scale
- **Page frame** (renderer, truth cameras, the pipeline's cameras and `mesh_world.npz`): mm, x along the page's
  short side and y along its long side from the page's corner, the page at z = 0, **height is -z**. The part's
  middle stands at (105, 148). The pipeline takes the page's short side as 210 mm and the rendered page is
  210 x 297, so the scale is 1 and the two page frames are the same one (the pipeline finds its own from the
  page's corners in the bare video; measured off by under 1 mm).
- **Model frame** (`model.stl`, and `truth.stl` made the same way): `(page - [mx, my, 0]) * [1, -1, -1]`, where
  (mx, my) is the middle of **that mesh's own** bounding box. So z is up, the page is z = 0, y is turned over.
  Because each mesh is centred on its own box, the two files are only laid over each other exactly after adding
  the difference of the two middles; `score.py` takes the scan's from `work/model/mesh_world.npz` and the truth's
  from `truth.json` (`middle`). That is the whole frame relation; nothing is fitted.

## The lens had to be changed
`render.py`'s lens is 1600 px (of 1920). The pipeline reads the sheet's shape assuming 700 px of 1440
(`pages_fast.sheet_shape`); with the renderer's lens it read 1.352 for an A4 sheet (1.414), took the page as
210 x 284 mm, and everything after was skewed (block: cameras 29 mm off, surface 3.3 mm mean, 8.8 mm at 95%).
The rig therefore renders with the lens the pipeline expects (`FOCAL`, default 933.3 px of 1920, which is
700 of 1440) and holds the camera nearer by the same factor (about 260 to 300 mm from the part), so the page is as
large in the picture as before. `FOCAL=1600` gives the renderer's own lens back. **For the owner:** a phone whose
video lens is far from 700 px of 1440 would be misread the same way; not checked on a real one.

Seen in the pictures with the near, wide lens: the table picture ends inside the frame (grey beyond it), and in
the lowest round a patch of table shows in the sky. Neither is near the part.

## Learned
Twelve parts were rendered and scanned (2027-01-01, 2 cores, onnxruntime, other jobs running on the machine); all
twelve gave a `model.stl`. `plateup`, `frustum` and `peg` were not run. Rendering about 90 s a part, scan 216 to
324 s (depth on 60 frames is 150 to 190 s of it), scoring about 30 s.

Surface distance in mm between 200,000 samples of each mesh, in the page frame, nothing fitted. `vol` is the
model's volume over the true one, `out` the share of the model's surface that lies outside the true part, `sign`
the mean distance with its sign (plus: too big), `fit` the distance left after a best rigid fit (mean of both
ways, and the worse 95%), `cam mm` the median error of the camera positions the pipeline found, `outl` the median
overlap of its final outlines with the true ones, `s` the scan's seconds.

```
distances in mm: mean median p95 max
part     family            model to truth |           truth to model |    size error x y z |   vol  out  sign | fit: mean  p95 | cam mm  outl     s
block    pulled   1.66  1.66  3.57   4.79 |  1.67  1.68  3.55   5.73 |  +7.46 +8.99 +1.75 |  1.14  71% +1.28 |    1.56   3.63 |   6.95 0.958   223
shaft    turned   1.11  1.01  2.72   4.94 |  1.29  1.06  3.75   6.66 |  +2.46 +1.55 +0.99 |  1.15  81% +0.87 |    1.17   3.85 |   6.26 0.960   229
bracket  pulled   4.70  2.83 15.67  23.40 |  3.99  2.75 11.43  16.47 |  +5.02 +8.92 +0.52 |  1.87  79% +3.98 |    4.24  13.53 |   6.71 0.948   216
bottle   turned   1.15  1.22  2.11   8.65 |  1.53  1.30  4.97  12.50 |  +2.99 +1.94 -5.93 |  1.09  91% +1.03 |    1.32   4.84 |   6.54 0.936   232
nut      pulled   1.85  0.88  8.44  12.90 |  1.92  0.93  7.91  11.61 |  +0.89 +4.01 +0.24 |  1.39  73% +1.51 |    1.80   8.55 |   6.54 0.943   224
mug      mixed    2.54  1.66 10.81  33.39 |  3.44  2.12  8.73   9.66 |  +2.81 +2.81 +1.85 |  3.63  91% +2.41 |    2.92  10.87 |   6.98 0.979   307
knob     turned   1.80  1.26  5.75   7.93 |  2.20  1.35  6.03   8.51 |  -2.81 -2.69 -0.35 |  1.13  70% +0.94 |    1.97   5.81 |   6.93 0.866   262
bowl     turned   4.30  1.40 18.01  30.15 |  2.82  1.69  6.70  17.73 |  +0.91 +0.29 +0.98 |  2.66  86% +4.09 |    3.96  17.23 |   7.12 0.944   258
plate    pulled   2.47  1.40  5.40   9.03 |  2.99  1.49  9.98  14.08 | -10.53 +1.82 +6.89 |  1.41  84% +2.09 |    2.59  10.28 |   6.24 0.834   324
tee      pulled   4.98  2.51 15.26  19.97 |  5.11  3.24 15.31  20.03 |  +0.43 +2.33 -0.01 |  2.32  82% +4.42 |    5.27  15.34 |   6.95 0.932   271
pebble   free     1.40  0.94  4.53   8.17 |  1.45  0.92  5.16   8.17 |  +1.76 +0.99 -7.08 |  1.01  76% +0.22 |    1.31   4.89 |   6.74 0.983   252
figure   free     1.04  0.92  2.31   3.85 |  1.12  0.92  2.79   5.21 |  +0.81 +0.54 -3.99 |  1.14  77% +0.72 |    0.93   2.73 |   7.25 0.958   246
```

What the meshes look like (`work/model/mesh_preview.png` of each):
- **Too big, nearly everywhere.** 70 to 91% of every model's surface is outside the true part, by about 1 mm on
  average on the good ones. A rigid fit hardly helps (block 1.66 to 1.56 mm): it is the shape, not the placing.
- **Flat walls bulge.** Block, true 70 x 50 x 40: model 77.5 x 59.0 x 41.8. Its side walls stand 2.0 to 3.5 mm
  outside the true ones (not the same on each side), with a roughness of 0.4 to 0.5 mm (standard deviation) on
  top of that, and the upright edges are rounded. Cause shown on the block with perfect outlines and the true
  cameras through `carve.py`: 76.0 x 57.6 with its usual vote (a point may be outside in 8% of views; only the
  few views along a flat wall can cut it), 71.5 x 52.1 with no such allowance. So it is the vote, not the
  cutouts or the cameras.
- **The top is cut dead flat** (block: 0.01 mm spread, 0.5 mm low) because `carve.trim` takes the top as flat.
  Domed or uneven tops lose their height: pebble 7.1 mm low, bottle 5.9 (the lip is gone), figure 4.0.
- **Inner corners are filled.** Bracket: a ramp from the top of the upright to the end of the foot, volume 1.87
  times. Tee: a tent over the web, 2.32 times. 95% distances of 11 to 16 mm.
- **Hollows and holes from above are filled.** Mug and bowl come out solid (3.63 and 2.66 times the volume), the
  nut has no hole at all, the bottle no mouth. The mug's handle is whole, with its opening, and leaves a low
  ghost on the wall beside it (as on the owner's real mug).
- **Low and thin parts go wrong.** The 8 mm plate comes out 14.9 mm thick and 10.5 mm short, one end eaten away at
  a hole; the knob's 6 mm foot is ragged and 2.8 mm small (outlines overlap only 0.83 and 0.87 here, 0.93 to 0.98
  elsewhere). The depth step keeps only what stands more than 5 mm above the page.
- **Best:** figure (1.0 mm mean, 2.3 at 95%), shaft (1.1, 2.7), bottle body, pebble's sides: round things
  with no flat walls, no hollows. The shaft's steps are there, with rounded edges.
- **Cameras** are found 6.2 to 7.3 mm from the true ones, nearly all of it along the line of sight (6.4 mm nearer,
  of about 280), the same in every frame; angles 0.4 degrees. Lens read as 705 to 709 px (true 700), bend
  0.03 / -0.07 (true 0.06 / -0.12). 90 of 270 frames get a position (every third, as `track.py` chooses). The
  model stands within about 1 mm of its true place on the page (bracket 2.3 mm, plate 4.1 mm off).
- The mesh in the videos is itself 0.12 to 0.25 mm (mean) from the truth, so nothing can score better than that.
- Models have 11,000 to 40,000 triangles, edges about 1.5 mm long.

For Mesh to CAD: a scan of a simple part is a swollen copy, +1 to +3.5 mm on flat walls and about +1 mm on round
ones, with a flat top that is right to about 0.5 mm when the real top is flat, and 0.4 to 0.5 mm of roughness.
Its inner corners, holes and hollows are not in the mesh at all, so no fitting can bring them back.

Not known: how close these rendered videos are to real ones in what matters (real cutouts are worse; the real
mug agreed on the handle ghost and the filled inside). One run per part, one lens, one lighting.

## The direct path: a recipe straight from the outlines (`direct.py`)

Meant to learn: can a CAD recipe be read from the video's cutouts and cameras without going through the scanner's
mesh, how close it gets, and which part of the remaining error belongs to the cutouts, to the cameras, and to what
outlines cannot show.

Run (after `rig.py`; numpy, scipy, cv2 only):

    python3 prototypes/video-cad/direct.py OUT [NAME...]     # RUNS=pipe,fixed,true (default) JOBS=3 LOUD=1 BUDGET=90
    TABLE=1 RUNS=pipe,fixed,true python3 prototypes/video-cad/direct.py OUT   # only print the kept table
    python3 prototypes/video-cad/bias.py OUT [NAME...]       # cutouts and cameras against the truth
    python3 prototypes/video-cad/pagescale.py OUT [NAME...]  # the scale read from the sheet's edges, no truth

Runs: `pipe` the scanner's cutouts and cameras as they are; `fixed` the same with two corrections (page scale from
`pagescale.py`, cutouts taken in by 0.4 pixels); `true` true outlines and true cameras (the ceiling); `poses` true
outlines with the scanner's cameras; `masks` the scanner's cutouts with true cameras. Written per part:
`direct.json` + `direct.stl` (pipe), `direct_true.*`, `direct_<run>.*`, `direct.log`; all scores in
`OUT/direct_scores.json`. `direct.json` holds `family` (`revolve`, `prism` or `free`), `recipe` in the shape of
`app/src/meshcad/compiler/types.ts` in the frame of `model.stl` (null when free), `guessed` (heights where a flat
face was put because no outline shows the place), `notes`, `fits`, `corrections`, `score`. When the answer is free
the nearest reading is kept apart (`nearest_family`, `nearest_recipe`, `*_nearest.stl`).

Files: `lib.py` (views, signed distance pictures, hull, recipe to mesh, scoring), `gn.py` (least squares of a
model's outline on the seen outlines, and the two-way outline misfit), `revolve.py` (turned family), `prism.py`
(pulled family), `direct.py`, `bias.py`, `pagescale.py`.

How: 90 cutouts (three rounds of 30) become signed distance pictures. A hull with no vote gives the box, the axis
and the level cuts. Turned: at each height the largest ring that stays inside every outline, per round; where the
three rounds disagree the place is not seen (under a shoulder, over a flat top) and a flat face is put there if an
exact forward model of that face gives the readings; then lines and arcs, then least squares on shared radii and
heights. Pulled: level cuts that stay the same become slabs (or a base and a top), outlines become lines, arcs and
rings, then least squares on shared coordinates and one turn angle; plainer readings (arc to line, two slabs to
one) are taken when they fit as well. The family whose outline lies on the seen outlines both ways is taken;
otherwise free.

### Measured (12 parts, one rendered video each)

mm: model to truth mean/p95, truth to model mean/p95, size error x y z, volume ratio. A family in brackets: the
answer was free, the numbers are the nearest reading's.

| part | scanner `model.stl` | direct, scanner's cutouts and cameras | the same, corrected (`fixed`) | true outlines and cameras (ceiling) |
|---|---|---|---|---|
| block | 1.66/3.57 1.67/3.55, +7.5 +9.0 +1.8, 1.14 | prism 0.63/1.44 0.61/1.44, +1.5 +2.4 +0.3, 1.06 | prism 0.45/0.81 0.46/0.82, +0.0 +1.1 -0.4, 1.00 | prism 0.23/0.36 0.23/0.36, -0.3 -0.3 -0.3, 0.98 |
| shaft | 1.11/2.72 1.29/3.75, +2.5 +1.6 +1.0, 1.15 | revolve 0.54/1.32 0.51/1.29, +1.3 +1.3 -0.1, 1.07 | revolve 0.46/0.81 0.47/0.81, +0.1 +0.1 -1.4, 0.99 | revolve 0.14/0.32 0.14/0.33, -0.1 -0.1 -0.1, 0.99 |
| bracket | 4.70/15.67 3.99/11.43, +5.0 +8.9 +0.5, 1.87 | prism 0.59/1.55 0.56/1.53, +1.6 +2.8 -0.0, 1.09 | prism 0.38/1.01 0.39/1.01, -0.2 +1.1 -1.0, 1.00 | prism 0.22/0.38 0.22/0.37, -0.3 -0.4 -0.3, 0.97 |
| bottle | 1.15/2.11 1.53/4.97, +3.0 +1.9 -5.9, 1.09 | revolve 0.83/1.79 1.11/4.05, +1.5 +1.5 -3.0, 1.08 | revolve 0.54/0.90 0.94/4.32, -0.1 -0.1 -3.9, 1.01 | revolve 0.20/0.33 0.37/3.02, 0.0 0.0 0.0, 1.03 |
| nut | 1.85/8.44 1.92/7.91, +0.9 +4.0 +0.2, 1.39 | prism 0.99/4.65 1.74/9.64, +1.2 +2.2 +0.1, 1.41 | prism 0.92/4.79 1.63/9.39, -0.3 +0.8 -0.5, 1.31 | prism 0.19/0.31 0.19/0.31, -0.2 -0.3 -0.3, 0.97 |
| mug | 2.54/10.81 3.44/8.73, +2.8 +2.8 +1.9, 3.63 | prism 2.29/11.34 2.89/7.00, +0.9 +1.5 +0.3, 3.57 | prism 2.06/11.17 2.47/7.00, -1.8 +0.2 -1.0, 3.37 | (revolve) 1.62/11.99 2.97/7.02, -29.2 +0.3 -0.1, 3.29 |
| knob | 1.80/5.75 2.20/6.03, -2.8 -2.7 -0.3, 1.13 | revolve 0.92/2.59 1.13/3.44, -1.4 -1.4 +0.5, 1.06 | revolve 0.67/2.45 1.05/4.33, -2.8 -2.8 -0.4, 0.93 | revolve 0.46/2.47 0.41/2.03, -0.1 -0.1 -0.1, 0.95 |
| bowl | 4.30/18.01 2.82/6.70, +0.9 +0.3 +1.0, 2.66 | revolve 3.71/21.55 2.20/5.07, +1.2 +1.2 +0.2, 4.02 | revolve 3.67/21.52 1.90/5.00, -0.3 -0.3 -0.8, 3.75 | revolve 3.53/21.84 1.82/5.00, -0.1 -0.1 -0.2, 3.85 |
| plate | 2.47/5.40 2.99/9.98, -10.5 +1.8 +6.9, 1.41 | (prism) 0.66/2.76 1.04/6.24, -7.4 +0.6 +0.5, 1.06 | (prism) 0.63/3.22 1.05/6.66, -8.6 -0.6 +0.2, 1.01 | prism 0.21/0.33 0.21/0.33, -0.4 -0.4 -0.3, 0.95 |
| tee | 4.98/15.26 5.11/15.31, +0.4 +2.3 -0.0, 2.32 | prism 0.52/1.56 0.50/1.56, +1.1 +1.7 -0.4, 1.08 | prism 0.53/1.17 0.55/1.18, -0.4 +0.4 -1.1, 0.98 | prism 0.24/0.40 0.24/0.40, -0.3 -0.3 -0.3, 0.95 |
| pebble | 1.40/4.53 1.45/5.16, +1.8 +1.0 -7.1, 1.01 | (prism) 2.12/6.00 1.73/5.18, +0.9 +0.2 -7.9, 1.02 | prism 1.90/5.19 1.64/5.25, -0.2 -0.0 -8.3, 0.93 (wrong: should be free) | (prism) 3.31/10.11 3.35/11.08 |
| figure | 1.04/2.31 1.12/2.79, +0.8 +0.5 -4.0, 1.14 | (prism) 2.57/8.13 3.91/13.59 | (prism) 2.44/8.28 3.99/14.12 | (prism) 2.19/7.30 4.10/14.45 |

The error split (model to truth mean, mm; shape alone = mean both ways after a best rigid move):

| part | true outlines, scanner's cameras | scanner's cutouts, true cameras | shape alone: pipe / fixed / true |
|---|---|---|---|
| block | 0.39 | 0.31 | 0.58 / 0.27 / 0.22 |
| shaft | 0.47 | 0.36 | 0.46 / 0.17 / 0.13 |
| bracket | 0.55 | 0.32 | 0.46 / 0.25 / 0.21 |
| tee | 0.46 | 0.61 | 0.47 / 0.38 / 0.22 |
| nut | 0.39 (hole found) | 0.83 (hole lost) | 1.33 / 1.11 / 0.18 |
| plate | 0.28 (prism, holes found) | free | 0.79 / 0.83 / 0.20 |
| bottle | 0.65 | 0.42 | 0.95 / 0.47 / 0.29 |
| knob | 0.68 | 0.69 | 0.90 / 0.73 / 0.44 |

### Learned

- On the turned and pulled parts the direct recipe is 2 to 9 times closer to the truth than the scanner's mesh
  with the same cutouts and cameras (0.5 to 1.0 mm against 1.1 to 5.0 mm), and it is a recipe, not a mesh. With
  true outlines and cameras it is 0.14 to 0.24 mm, which is the floor of the measure (0.12 to 0.15 mm, and the
  truth mesh's rounded edges make flat faces read 0.15 mm small).
- Systematic error 1, the cutouts (`bias.py`): above 6 mm they are 0.2 to 0.7 pixels bigger than the truth (middle
  0.43 pixels, 0.33 mm; more from the high round than the low); bottle (-1.5) and plate (-1.1) are smaller. Below
  6 mm they lose the foot: -0.3 to -3.4 pixels, -1.7 to -5.5 from the low round. Inner corners are filled with
  blobs, holes through a part are not cut out, and the floor of a bowl seen from above is cut out falsely (so
  `lib.load_views` fills every hole in a scanner cutout). The direct path ignores outlines below 5 mm for the
  scanner's cutouts and takes the base from the page.
- Systematic error 2, the cameras: 6.2 to 7.3 mm from the true place, 5.6 to 6.7 mm of it along the line of sight
  (farther), focal 705 to 709 against 700. The effect is one scale: the scanner's world is 1.25 percent large
  (1.5 in x, 1.1 in y, 1.35 in z), the same for every part, and the part sits (-0.6, +0.4) mm off. The cause
  is the page quad of `prototypes/scan-fresh/fit/pages_fast.py` (`page_corners`), which lies inside the real sheet.
  The scale CAN be read from the page with no truth (`pagescale.py`: the sheet's edges in the bare page video read
  212.66 x 300.45 mm, scale 0.9875, the same to 0.0003 on all twelve). The offset cannot (the edges say
  (-1.2, +0.8), the truth is (-0.6, +0.4)), so about 0.7 mm of placement stays, and it is most of what is left
  after the corrections.
- Systematic error 3, what outlines cannot show, and is not invented: hollows (bowl, mug, bottle mouth: drawn
  solid, volume 3.3 to 4 times), anything flatter than the lowest camera's sight (23 degrees: the underside of
  the knob's head, its stem), blind holes. Through holes are found from true outlines (nut r 13.18 for 13,
  plate) and not from the scanner's cutouts. Where a flat face is put on an unseen place, `guessed` says where.
- Family choice is sure on true outlines (mean misfit 0.21 to 0.26 mm for the right family, 0.4 and more
  otherwise; mug, pebble, figure come out free). On the scanner's cutouts it is not: their local faults are as big
  as real features. The rule there (middle distance 0.8 mm, far shares 0.14) is set on these twelve parts and errs
  both ways: plate is called free though its reading is good (0.66 mm), mug is called a prism (body and handle
  pulled, solid), pebble is called a prism in the `fixed` run.

Weak spots: one rendered video per part; the 0.4 pixel correction is calibrated on this rig's truth; limits tuned
on the same twelve parts they are reported on; no tilted axis (the turned model has the parameters, locked); a
pulled part is only pulled along the page's up; a part that is not pulled costs the pulled family up to 90 s
(`BUDGET`) before it gives up; times are 10 to 60 s per part and run on a loaded machine, up to 190 s for mug
and pebble.

## Measured again (2027-01-01, `in_4181`): on the scanner after its stress run

The twelve parts were rendered and scanned anew with `prototypes/scan-fresh/fit` as it then stood (all twelve gave a
model; scan 147 to 203 s, two at a time on 2 cores each). Mean distance of model to truth, mm; one run per part.
"Old" is the table above. "As built" is what `docs/video_to_cad_plan.md` approves: scale corrected, no shrink.

| part | scanner's mesh, old → new | direct `pipe` | as built | `fixed` (with shrink) | true outlines |
|---|---|---|---|---|---|
| block | 1.66 → 0.79 | 0.44 | 0.39 | 0.34 | 0.23 |
| shaft | 1.11 → 0.60 | 0.46 | 0.42 | 0.33 | 0.14 |
| bracket | 4.70 → 2.26 | 0.53 | 0.66 (called free at 0.8) | 0.46 | 0.22 |
| bottle | 1.15 → 0.60 | 0.61 | 0.48 | 0.38 | 0.20 |
| nut | 1.85 → 0.86 | 0.81 | 0.77 | 0.78 | 0.19 |
| mug | 2.54 → 1.87 | 2.14 | (2.23, free) | 1.69 | (1.63) |
| knob | 1.80 → 0.93 | 0.67 | 0.63 | 0.61 | 0.46 |
| bowl | 4.30 → 3.90 | 3.63 | 3.61 | 3.61 | 3.55 |
| plate | 2.47 → 1.84 | 0.57 | 0.57 | 0.63 | 0.21 |
| tee | 4.98 → 3.27 | 1.08 | 0.65 | 0.59 | 0.24 |
| pebble | 1.40 → 0.70 | 1.80 | 1.74 | 1.85 | (3.31) |
| figure | 1.04 → 0.53 | (2.84) | (2.10, free) | (2.58) | (2.19) |

- The scanner's cameras are 3.6 to 4.1 mm from the true ones (were 6 to 7), nearly all along the line of sight. Its
  world is 0.4 % large by the cameras (was 1.25 %); `pagescale.py` reads 0.9946 to 0.9948 from the sheet's edges.
- Its cutouts above the foot are still about 0.5 pixel large on most parts (0.07 to 0.7; mug and nut 1.75 and 2.0).
- Tried, on the build setup: holes kept in cutouts (nut 0.40, plate 0.40, but block 0.97 and knob 1.14, a wrong
  family); floor 1.5 mm (knob 0.60, but bracket 0.85, tee 1.10, pebble 1.96). Neither is worth taking.
- Still rendered videos only, with the rig's own lighting. The stress run reports sizes 2 to 3 % large under its
  lights and cameras; that was not reproduced or explained here.
- The twelve were scanned once more, from the same videos, after the four scanner mends of commit `2196f6a0e` (sheet on a
  pale board, black frame, close filming, killed step): meshes and recipes the same to 0.01 mm, except the mug
  (recipe 2.23, free, to 2.09, called pulled).
