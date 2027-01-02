# scan-depth test bench

Shapes with known truth, rendered as phone-like video on the printed page, and one scoring tool. Methods that use
depth, shading or shadows are built on it and measured against the truth. Code: `bench/`. Data: not in the repo, under
`/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/` (`SCAN_DEPTH_DATA` overrides it; `case.DATA`).

Run everything from `bench/` with `OMP_NUM_THREADS=2`. All code caps itself at 2 threads.

    python3 make_all.py                       # the default set (20 cases, 72 frames each), with baseline
    python3 make_all.py set=round2            # the second default set (28 cases), see "Round 2" at the end
    python3 make_all.py shapes=cup,mug looks=glossy captures=phone views=48    # any other combination
    python3 make_all.py shapes=cup looks=wood captures=turntable frames=36    # frames=N is views=N/3
    python3 render.py SHAPE LOOK CAPTURE [VIEWS_PER_RING]                      # one case, no baseline
    # looks: textured plain glossy wood faint logo ceramic; captures: clean phone turntable turntable_clean
    python3 baseline.py CASE...               # outline carve, writes hull*.npz and baseline.json
    python3 score.py CASE MESH [OUT.json]     # score a result
    python3 verify.py CASE...                 # check a case's files against each other

A case with a view count other than 24 gets it in its name: `cup__glossy__phone__48`.

## Coordinates and cameras
- World: millimetres on the A4 page, as in scan-fresh. x 0..210, y 0..297, the page is the plane z = 0.
  **Up is -z**: height above the page = -z. Objects stand on the page with their middle at (105, 148).
  Seen from above with x to the right, y runs down the picture, like the page's pixels.
- Camera: OpenCV. x right, y down, z forward. `p_cam = R @ p_world + t`. Camera position = `-R.T @ t`.
- Pixels: OpenCV. Whole numbers are pixel middles. `K` is 3x3 (focal 1066.67, middle 359.5, 639.5), frames are
  720 wide, 1280 high. `dist` is OpenCV's (k1, k2, p1, p2, k3): zeros in "clean", (0.06, -0.12, 0, 0, 0) in "phone".
- Depth: millimetres along the camera's z axis (not along the ray).

World point to pixel:

    import cv2, numpy as np
    cams = np.load(case_dir + "/cams.npz"); i = 0
    p = np.float64([[105, 148, -40]])                                   # 40 mm above the page's middle
    xy = cv2.projectPoints(p, cv2.Rodrigues(cams["R"][i])[0], cams["t"][i], cams["K"], cams["dist"])[0].reshape(-1, 2)
    depth = p @ cams["R"][i][2] + cams["t"][i][2]

## Case folder: `DATA/cases/<shape>__<look>__<capture>/`
| file | holds |
|---|---|
| `frames/000.jpg` ... | the frames, BGR when read by OpenCV, 720 x 1280. Order: low ring, middle ring, high ring |
| `cams.npz` | `K` [3,3], `dist` [5], `R` [n,3,3], `t` [n,3] true; `R_noisy`, `t_noisy`: what a page finder would report |
| `masks_true.npz` | `masks` bool [n,1280,720]: the pixel's middle ray hits the object |
| `depth_true.npz` | `depth` float32 [n,1280,720], mm along camera z, of the object only; nan elsewhere |
| `truth.npz` | `verts` float32 [v,3], `tris` int32 [m,3] (closed, facing out), `normals` [v,3], `sdf` float32 [nx,ny,nz], `x`, `y`, `z` |
| `scoregrid.npz` | for score.py: `x`, `y`, `z` (1 mm steps), `truth` bool, `hull` bool (the ideal outline hull) |
| `meta.json` | shape, look, capture, frame count, rings, light direction, size, how far off the noisy cameras are |
| `empty.mp4`, `object.mp4` | "phone" only: the bare page (60 frames) and the object frames as video, for the real page finder |
| `hull.npz`, `hull_noisy.npz`, `hull_noisy_strict.npz`, `baseline.json` | after baseline.py, see below |

- `sdf` is **positive inside**, zero on the surface, like carve.py's fields. `sdf[i,j,k]` is at `(x[i], y[j], z[k])`,
  0.5 mm steps. The sign is exact. The size is millimetres near flat faces, elsewhere only a lower bound on the true
  distance, and it is clipped to +-20. For true distances use open3d on the mesh.
- The page's depth is not stored because it is exact from the camera: `case.page_depth(i)`.
- The truth mesh is marching cubes of `sdf` at 0.5 mm, so sharp edges carry a bevel of up to 0.25 mm.
- Noisy cameras: page marks on a 20 mm grid, those in view and not hidden by the object, each seen 3.5 px off
  (seeded), then OpenCV's solvePnP. Result: about 2.5 mm of position and 0.3 degree at the median (per case in
  `meta.json`). `K` and `dist` are never disturbed.

## What a fair method may read
A method under test gets what a phone scan would give it, nothing that was made from the truth:

| may read | truth only: for scoring and for finding out why, never as input |
|---|---|
| `frames/*.jpg`, `empty.mp4`, `object.mp4` | `masks_true.npz`, `depth_true.npz`, `truth.npz`, `scoregrid.npz` |
| `cams.npz`: `R_noisy`, `t_noisy` (`c.cam(i, noisy=True)`) | `cams.npz`: `R`, `t` (`c.R`, `c.t`, and every `Case` call with `noisy=False`, which is the default) |
| `cams.npz`: `K`, `dist` (exact; a real scan has to find them) | `hull.npz`, `hull_noisy.npz`, `hull_noisy_strict.npz`, `baseline.json`: all carved from the TRUE outlines |
| `meta.json`: `frames`, `width`, `height` | `meta.json`: `shape`, `aim`, `size_mm`, `light_towards`, the noisy camera errors, ring angles and distances |

- The true and the noisy cameras sit in the same file, and `Case.project`, `rays`, `page_depth`, `centre` and `cam`
  use the TRUE ones unless `noisy=True` is passed. A method that forgets the flag is reading the truth.
- In "clean" cases the true cameras sit exactly on the rings and the object's middle is in the middle of every
  frame. "clean" with true cameras is a ceiling, not a result.
- A run that uses true cameras, true outlines or a `hull*.npz` as input must say so beside its numbers.
- The noisy cameras in pixels (`checks/check_noisy.py`, all 20 cases): truth mesh corners land 0.44 to 0.68 px from
  where the true camera puts them at the median, 0.94 to 2.03 px at 95%, 5.95 px at worst. Nearly all of it is
  a shift of the whole object in that frame (median 0.4 to 0.7 px), with no lasting offset (mean over a case under
  0.15 px) and no memory from one frame to the next (correlation -0.09 to +0.15). On the page marks themselves the
  error is 0.62 to 0.75 px. scan-fresh's real page finder explains the page "to about 1 px" on frames twice this
  size, so this is in the right range, a little kind.

## Loading a case

    from case import load_case            # bench/ on sys.path
    c = load_case("cup__textured__clean") # a name or a folder
    c.n, c.K, c.dist, c.R, c.t, c.R_noisy, c.t_noisy, c.width, c.height, c.meta
    im = c.frame(i)                       # BGR uint8
    c.masks[i], c.depth[i]                # true outline and depth (loaded on first use, all frames at once)
    c.truth["verts"], c.truth["sdf"]      # ...
    xy, depth = c.project(points, i, noisy=False)
    centre, dirs = c.rays(i)              # world rays of every pixel, row by row; point = centre + depth * dir
    c.page_depth(i)                       # depth of the plane z = 0 at every pixel
    c.centre(i), c.cam(i, noisy=True)

`fresh.py` gives scan-fresh's modules without copying them: `fresh.carve`, `fresh.fit`, `fresh.render`.
`baseline.views(case, noisy, masks)` makes the view list `carve.carve` wants (it pads masks to a square and sets
`fit.SIZE`; carve.py cannot take a 720 x 1280 mask as it is). `baseline.outline_field(case, axes, noisy, quantile,
masks)` is the outline vote on any grid, and `baseline.mesh_of(field, axes)` turns a field on an even grid into a mesh.

## Shapes (`shapes.py`)
| name | what | size mm (x, y, height) |
|---|---|---|
| `block` | control | 70 x 50 x 40 |
| `cylinder` | control | 60 across, 60 high |
| `cup` | hollow, 4 mm wall, 6 mm floor | 76 across, 90 high |
| `mug` | hollow with a ring handle towards +x | 106.5 x 72 x 86 |
| `bowl` | shallow, round inside and out | 107 across, 32 high |
| `bracket` | L: 10 mm base, 12 mm upright at -x | 80 x 50 x 60 |
| `plate_hole` | 12 mm plate, through hole 32 across | 90 x 70 x 12 |
| `pocket_box` | pocket 40 x 30 x 25 deep in the top; round pocket 16 across, 10 deep in the +x face | 70 x 60 x 45 |
| `relief_block` | top: two 2 x 2 mm grooves, a ring raised 1.5, a disc sunk 1. Face y = -30: two 2 x 2 grooves, a disc raised 1.5, a square sunk 1.5 | 80 x 61.5 x 41.5 |
| `lump` | smooth, four lobes, saddles between, a round dent about 15 mm deep | 104 x 65 x 75 |

`shapes.SHAPES[name](points)` is the formula (positive inside); `shapes.truth(name)` the mesh and grid.

## Renders (`render.py`)
- Ray traced with open3d's RaycastingScene, 4 rays a pixel. One soft lamp towards (0.45, -0.30, -0.84), so shadows
  fall towards -x, +y and have soft edges (48 shadow rays to a disc about 5 degrees across). Light from all round
  is blocked inside hollows (160 rays), so hollows are darker. Surfaces: diffuse plus a highlight that follows the camera.
- Looks: `textured` (matte, 1.3 mm speckle over 6 mm blotches, a 3D pattern, the same from every view), `plain`
  (matte blue, one colour), `glossy` (plain with a strong sharp highlight).
- Captures: `clean` (no lens distortion, blur, noise or uneven light; cameras exactly on the rings) and `phone`
  (scan-fresh's imitation: hand shake, motion blur, lens distortion, darker corners, a moving glare, noise, plus a
  small roll; jpeg). Masks, depth and cameras of a phone case are exact for the sharp frame before blur.
- The motion blur is the bench's own (`render.hand_and_sensor`), centred on the sharp frame. scan-fresh's
  `render.phone` draws its blur line between ends that are both rounded down, which moves the whole picture half a
  pixel right and down in most blurred frames (measured on a single dot: +0.50 px; on the first phone set the
  sheet's edge sat +0.1 to +0.5 px in x and +0.03 to +0.3 px in y off the true cameras, mean over frames). The
  phone cases were rendered again on 2027-01-01 with the centred blur; cameras, masks and depth did not change.
- In phone frames the paper is blown out to 255 where the glare sits (text stays readable); the object is not.
- The object is small in the frame: 150 to 250 px across, 17000 to 46000 px of 921600, about 0.42 mm a pixel.
- Cameras: three rings looking down 20, 45 and 65 degrees from 450, 470 and 480 mm, 24 views each (an option),
  aimed at the middle of the object. Each ring starts a third of a step after the last.
- The page picture and the table are scan-fresh's (seed 7), the same in every case.

## Scoring (`score.py`)

    from score import score
    s = score("cup__textured__clean", verts, tris)    # or a Case; verts in world mm

| number | meaning | perfect |
|---|---|---|
| `volume_overlap` | shared volume / joined volume, 1 mm grid, inside by counting ray crossings | 1 |
| `cavity_recall` | of the volume inside the ideal outline hull but empty in truth, the share the result leaves empty | 1 |
| `false_carve` | share of the truth's solid volume the result removed | 0 |
| `extra` | volume the result adds, as a share of the truth's volume | 0 |
| `to_truth_mm` | distance from 60000 points on the result's surface to the truth's surface: median, p95, p99 | 0 |
| `from_truth_mm` | the same from the truth's surface to the result's (what was missed) | 0 |
| `cavity_volume_cm3` | how much volume `cavity_recall` is a share of | |

- The ideal outline hull is every point that all true outlines with the true cameras keep, above the page. So
  `cavity_recall` is "how much of what outlines cannot remove did you remove". Read it with `cavity_volume_cm3`:
  on `block` and `cylinder` that volume is only the cap outlines leave above a flat top.
- The result mesh should be closed. Triangle order does not matter. Pieces below the page count as extra.
- Surface points include the flat underside, which every result gets right. That pulls medians down; look at p95
  and p99 and at `from_truth_mm` for hollows.
- score.py is deterministic (fixed seed).
- **One closed surface.** `closed` in the output is true when every edge has exactly two triangles. The four volume
  numbers count ray crossings, so they are wrong for a mesh with holes (an 8 mm hole torn in the cup moved overlap
  from 1 to 0.95) and for pieces that overlap or touch face to face (two overlapping cups in one file: the shared
  part reads as empty; a slab whose top lies exactly on the cup's underside: overlap 0.57 where 0.72 is right).
  Join pieces into one surface first (a field and `baseline.mesh_of`, or carve.py's `largest_part`). The two
  distance numbers do not mind.
- **Thin walls make `volume_overlap` harsh.** The cup's wall is 4 mm. The truth cup moved 1 mm sideways scores
  0.78, grown 1 mm along its normals 0.68 (block-like shapes lose far less: pocket box grown 1 mm 0.87, lump 0.92).
  So on cup, mug and bowl a result can have the hollow right and still score low on overlap; read `cavity_recall`,
  `false_carve` and the distances beside it.
- Known scores, from `checks/check_score.py`: solid cup (hollow filled) overlap 0.253 (by formula 0.253), cavity
  recall 0.04, extra 2.95; cup with a 12 mm hole drilled through the wall false carve 0.0044 (formula 0.0044),
  cavity recall 1; floor 3 mm too thin false carve 0.105 (formula 0.106), from-truth p99 3.00; truth moved or grown
  by 1 mm gives distances of 1.00; the cup's formula meshed at 0.3, 0.4, 0.7, 1.0 and 1.5 mm on a grid offset from
  the truth's scores overlap 1.000, 1.000, 0.999, 1.000, 0.991; the truth thinned to 5% of its triangles 1.000.

## Baseline (`baseline.py`): the outline carve with TRUE outlines
Three runs per case, each saved as `<run>.npz` with `verts`, `tris`, `field` [nx,ny,nz] (mm, positive inside, cut off at
the page), `x`, `y`, `z` (1 mm steps), `quantile`, `noisy`:
- `hull`: true cameras, no view may disagree.
- `hull_noisy`: noisy cameras, 8% of views may disagree (carve.py's usual setting).
- `hull_noisy_strict`: noisy cameras, no view may disagree.

This is the best the outline method can do: real cutouts are worse than the true masks.

Default set, 72 frames a case, 1 mm grid, scored by score.py (run 2027-01-01; also in `DATA/baseline_table.md` and each
case's `baseline.json`). "to truth" and "from truth" are median / 95% / 99% in mm.

| case | run | volume overlap | cavity recall | false carve | extra | to truth mm (median / 95% / 99%) | from truth mm (median / 95% / 99%) |
|---|---|---|---|---|---|---|---|
| block__textured__clean | hull | 0.938 | 0.02 | 0.003 | 0.063 | 0.11 / 4.32 / 6.34 | 0.11 / 4.02 / 6.01 |
| block__textured__clean | hull_noisy | 0.856 | 0.00 | 0.001 | 0.167 | 1.15 / 5.70 / 8.08 | 1.08 / 5.30 / 7.62 |
| block__textured__clean | hull_noisy_strict | 0.934 | 0.07 | 0.011 | 0.060 | 0.20 / 4.38 / 6.35 | 0.20 / 4.02 / 6.00 |
| block__plain__phone | hull | 0.940 | 0.02 | 0.003 | 0.061 | 0.11 / 4.38 / 6.50 | 0.12 / 4.11 / 6.16 |
| block__plain__phone | hull_noisy | 0.854 | 0.00 | 0.001 | 0.169 | 1.16 / 5.78 / 8.06 | 1.09 / 5.38 / 7.67 |
| block__plain__phone | hull_noisy_strict | 0.938 | 0.07 | 0.007 | 0.059 | 0.12 / 4.31 / 6.37 | 0.13 / 3.95 / 5.96 |
| cylinder__textured__clean | hull | 0.958 | 0.02 | 0.007 | 0.037 | 0.10 / 3.54 / 6.05 | 0.10 / 3.41 / 5.70 |
| cylinder__textured__clean | hull_noisy | 0.933 | 0.00 | 0.001 | 0.071 | 0.32 / 4.45 / 6.61 | 0.32 / 4.30 / 6.54 |
| cylinder__textured__clean | hull_noisy_strict | 0.945 | 0.04 | 0.020 | 0.036 | 0.26 / 3.52 / 5.92 | 0.26 / 3.39 / 5.66 |
| cylinder__plain__phone | hull | 0.957 | 0.02 | 0.007 | 0.038 | 0.10 / 3.56 / 5.97 | 0.11 / 3.47 / 5.73 |
| cylinder__plain__phone | hull_noisy | 0.935 | 0.00 | 0.001 | 0.068 | 0.31 / 4.35 / 6.59 | 0.31 / 4.20 / 6.44 |
| cylinder__plain__phone | hull_noisy_strict | 0.946 | 0.08 | 0.021 | 0.035 | 0.27 / 3.42 / 5.74 | 0.27 / 3.29 / 5.61 |
| cup__textured__clean | hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00 |
| cup__textured__clean | hull_noisy | 0.239 | 0.00 | 0.002 | 3.172 | 0.43 / 13.44 / 25.29 | 0.60 / 6.00 / 6.00 |
| cup__textured__clean | hull_noisy_strict | 0.225 | 0.00 | 0.089 | 3.050 | 0.28 / 13.03 / 25.25 | 0.74 / 6.00 / 6.00 |
| cup__plain__phone | hull | 0.240 | 0.00 | 0.024 | 3.062 | 0.09 / 12.99 / 25.41 | 0.17 / 6.00 / 6.00 |
| cup__plain__phone | hull_noisy | 0.239 | 0.00 | 0.002 | 3.177 | 0.42 / 13.07 / 25.42 | 0.57 / 6.00 / 6.00 |
| cup__plain__phone | hull_noisy_strict | 0.227 | 0.00 | 0.078 | 3.057 | 0.27 / 13.37 / 25.35 | 0.65 / 6.00 / 6.00 |
| mug__textured__clean | hull | 0.267 | 0.00 | 0.022 | 2.666 | 0.09 / 10.79 / 23.38 | 0.16 / 6.00 / 6.00 |
| mug__textured__clean | hull_noisy | 0.263 | 0.00 | 0.003 | 2.795 | 0.45 / 11.37 / 23.33 | 0.68 / 6.00 / 6.00 |
| mug__textured__clean | hull_noisy_strict | 0.251 | 0.00 | 0.081 | 2.659 | 0.29 / 11.35 / 23.24 | 0.56 / 6.00 / 6.00 |
| mug__plain__phone | hull | 0.268 | 0.00 | 0.021 | 2.658 | 0.10 / 10.73 / 22.81 | 0.16 / 6.00 / 6.00 |
| mug__plain__phone | hull_noisy | 0.263 | 0.00 | 0.003 | 2.792 | 0.45 / 10.93 / 23.07 | 0.67 / 6.00 / 6.00 |
| mug__plain__phone | hull_noisy_strict | 0.255 | 0.00 | 0.071 | 2.650 | 0.25 / 10.80 / 23.01 | 0.54 / 6.00 / 6.00 |
| bowl__textured__clean | hull | 0.213 | 0.00 | 0.016 | 3.623 | 0.10 / 32.00 / 40.18 | 0.15 / 5.00 / 5.00 |
| bowl__textured__clean | hull_noisy | 0.203 | 0.00 | 0.004 | 3.911 | 0.57 / 32.68 / 40.69 | 0.79 / 5.00 / 5.00 |
| bowl__textured__clean | hull_noisy_strict | 0.204 | 0.01 | 0.060 | 3.606 | 0.35 / 32.20 / 40.13 | 0.45 / 4.91 / 5.00 |
| bowl__plain__phone | hull | 0.213 | 0.00 | 0.018 | 3.612 | 0.10 / 32.27 / 39.85 | 0.15 / 5.00 / 5.00 |
| bowl__plain__phone | hull_noisy | 0.203 | 0.00 | 0.004 | 3.915 | 0.61 / 32.58 / 40.69 | 0.81 / 5.00 / 5.00 |
| bowl__plain__phone | hull_noisy_strict | 0.205 | 0.01 | 0.059 | 3.590 | 0.34 / 31.90 / 39.77 | 0.47 / 4.89 / 5.00 |
| bracket__textured__clean | hull | 0.823 | 0.01 | 0.006 | 0.208 | 0.18 / 6.45 / 8.79 | 0.19 / 6.08 / 8.28 |
| bracket__textured__clean | hull_noisy | 0.658 | 0.00 | 0.003 | 0.516 | 0.72 / 10.59 / 12.58 | 0.69 / 10.00 / 10.85 |
| bracket__textured__clean | hull_noisy_strict | 0.811 | 0.05 | 0.026 | 0.201 | 0.23 / 6.31 / 8.70 | 0.25 / 5.97 / 8.18 |
| bracket__plain__phone | hull | 0.823 | 0.01 | 0.006 | 0.208 | 0.17 / 6.49 / 8.90 | 0.19 / 6.08 / 8.31 |
| bracket__plain__phone | hull_noisy | 0.658 | 0.00 | 0.003 | 0.516 | 0.68 / 10.51 / 12.63 | 0.65 / 10.00 / 10.80 |
| bracket__plain__phone | hull_noisy_strict | 0.820 | 0.04 | 0.015 | 0.201 | 0.25 / 6.39 / 8.77 | 0.27 / 5.99 / 8.24 |
| plate_hole__textured__clean | hull | 0.817 | 0.02 | 0.006 | 0.217 | 0.14 / 5.34 / 6.66 | 0.13 / 4.63 / 5.93 |
| plate_hole__textured__clean | hull_noisy | 0.746 | 0.00 | 0.003 | 0.336 | 0.51 / 6.97 / 8.11 | 0.44 / 5.86 / 7.33 |
| plate_hole__textured__clean | hull_noisy_strict | 0.818 | 0.09 | 0.018 | 0.201 | 0.21 / 5.20 / 6.49 | 0.21 / 4.45 / 5.75 |
| plate_hole__plain__phone | hull | 0.820 | 0.02 | 0.006 | 0.212 | 0.13 / 5.20 / 6.57 | 0.13 / 4.54 / 5.79 |
| plate_hole__plain__phone | hull_noisy | 0.744 | 0.00 | 0.004 | 0.339 | 0.49 / 7.08 / 8.15 | 0.43 / 5.92 / 7.39 |
| plate_hole__plain__phone | hull_noisy_strict | 0.820 | 0.05 | 0.013 | 0.204 | 0.17 / 5.23 / 6.52 | 0.17 / 4.48 / 5.75 |
| pocket_box__textured__clean | hull | 0.781 | 0.00 | 0.003 | 0.276 | 0.09 / 5.14 / 12.56 | 0.12 / 15.15 / 20.00 |
| pocket_box__textured__clean | hull_noisy | 0.710 | 0.00 | 0.001 | 0.407 | 1.31 / 6.78 / 13.57 | 1.59 / 17.66 / 20.00 |
| pocket_box__textured__clean | hull_noisy_strict | 0.777 | 0.01 | 0.010 | 0.274 | 0.25 / 5.37 / 12.43 | 0.34 / 15.40 / 20.00 |
| pocket_box__plain__phone | hull | 0.778 | 0.01 | 0.003 | 0.282 | 0.13 / 5.30 / 12.66 | 0.18 / 15.29 / 20.00 |
| pocket_box__plain__phone | hull_noisy | 0.711 | 0.00 | 0.001 | 0.406 | 1.28 / 6.77 / 13.71 | 1.56 / 17.68 / 20.00 |
| pocket_box__plain__phone | hull_noisy_strict | 0.776 | 0.03 | 0.008 | 0.280 | 0.22 / 5.21 / 12.60 | 0.31 / 15.47 / 20.00 |
| relief_block__textured__clean | hull | 0.922 | 0.02 | 0.002 | 0.083 | 0.15 / 4.89 / 6.64 | 0.17 / 4.91 / 7.08 |
| relief_block__textured__clean | hull_noisy | 0.844 | 0.00 | 0.001 | 0.183 | 1.18 / 6.79 / 8.31 | 1.27 / 6.64 / 8.85 |
| relief_block__textured__clean | hull_noisy_strict | 0.917 | 0.05 | 0.010 | 0.080 | 0.20 / 4.90 / 6.71 | 0.24 / 4.88 / 7.08 |
| relief_block__plain__phone | hull | 0.923 | 0.02 | 0.002 | 0.081 | 0.15 / 4.85 / 6.65 | 0.17 / 4.85 / 7.04 |
| relief_block__plain__phone | hull_noisy | 0.843 | 0.00 | 0.001 | 0.185 | 1.22 / 6.79 / 8.23 | 1.31 / 6.65 / 9.00 |
| relief_block__plain__phone | hull_noisy_strict | 0.921 | 0.07 | 0.007 | 0.077 | 0.16 / 4.80 / 6.59 | 0.19 / 4.69 / 6.87 |
| lump__textured__clean | hull | 0.975 | 0.03 | 0.007 | 0.019 | 0.09 / 0.35 / 6.05 | 0.09 / 1.13 / 6.95 |
| lump__textured__clean | hull_noisy | 0.957 | 0.00 | 0.000 | 0.044 | 0.18 / 1.62 / 7.06 | 0.18 / 1.97 / 8.08 |
| lump__textured__clean | hull_noisy_strict | 0.962 | 0.05 | 0.020 | 0.019 | 0.24 / 0.73 / 6.09 | 0.25 / 1.00 / 6.87 |
| lump__plain__phone | hull | 0.975 | 0.03 | 0.007 | 0.019 | 0.09 / 0.30 / 6.27 | 0.09 / 1.14 / 6.99 |
| lump__plain__phone | hull_noisy | 0.955 | 0.00 | 0.000 | 0.046 | 0.19 / 1.57 / 7.12 | 0.19 / 2.06 / 8.24 |
| lump__plain__phone | hull_noisy_strict | 0.962 | 0.07 | 0.021 | 0.018 | 0.27 / 0.69 / 6.07 | 0.27 / 1.00 / 6.74 |

What the table says:
- Hollows are not found at all: cup 0.24, mug 0.27, bowl 0.21 volume overlap, cavity recall 0.00 to 0.03 everywhere.
- The pocket box (0.78), the plate's hole (0.82) and the bracket's inner corner (0.82) are filled in.
- Flat tops keep a cap (block 0.94, relief block 0.92): the highest ring looks down only 65 degrees. The grooves and
  relief hardly move these numbers, so judge them by eye or by surface distance near them.
- Noisy cameras with carve.py's usual 8% swell the model by about 1 mm on flat-sided shapes (block 0.94 to 0.86,
  bracket 0.82 to 0.66). With no view allowed to disagree the swelling goes, but 1 to 9% of the true solid is cut away.
- textured + clean and plain + phone score the same, as they must: the baseline reads only the true masks.


## Checked (`verify.py` and by eye)
All 20 default cases, `verify.py` (9 frames of each; log in `DATA/verify.log`):
- score of the truth mesh: volume overlap 1, cavity recall 1, false carve 0, all distances 0, in 20 of 20.
- The truth mesh drawn through `cams.npz` against `masks_true`: overlap 0.980 to 0.990. The drawing fills every pixel
  a triangle touches, so it is up to a pixel fatter; no pixel was more than 1 px from the other outline, in any case.
- `depth_true` put through `case.rays` lands on the shape's formula: median 0.000 mm, 99% under 0.06 mm, worst
  0.26 mm (the bevel marching cubes leaves on sharp edges). Projecting those points gives back the pixel exactly.
- `depth_true` against a fresh ray cast at 2700 pixels a case: worst 0.002 mm, none missed.
- Noisy cameras: median error per case 1.8 to 2.9 mm and 0.25 to 0.36 degrees.
- The shadow on the table, measured on the cup: its middle lies towards (-0.83, +0.55) from the cup, opposite the lamp.

Looked at by eye (about 30 frames over all ten shapes): the shadow falls away from the lit side and has a soft edge,
the page's print is readable in sharp frames, the inside of cup, mug, bowl and pockets is darker, the page shows
through the plate's hole, grooves and relief are visible, the glossy highlight moves with the camera (lump, 12 frames).

Not run: the real page finder (`pages.py`, `track.py`) on `empty.mp4` / `object.mp4`; any depth network; any
`glossy` case in the default set (only a 12 frame glossy lump was rendered and looked at, then deleted); real video.
Time: the default set took 35 minutes with another job using the other two cores. A case renders in 35 to 75 s,
its three baseline carves take 1 to 3 minutes.


## Checked a second time, independently (`bench/checks/`, 2027-01-01)
Short scripts that use their own projection, lens and rays, written from the conventions above, not the bench's.
Run from `bench/checks/`; logs in `DATA/check_logs/`. `look.py` makes pictures with the axes and outline drawn in.

| script | what it shows (all 20 default cases unless said) |
|---|---|
| `check_load.py` | every case loads through `case.py`; shapes, types, 72 frames, rotations proper, lens zero in clean, no object touches the frame edge: 0 problems |
| `check_cameras.py` (6 frames a case) | own ray cast through every pixel middle: 0 mask pixels differ, depth within 0.031 mm. Truth mesh corners projected by hand against `depth_true`: median 0.0002 to 0.005 mm, fitted picture shift at most 0.05 px in any frame. Frame against the sheet's edge: clean within 0.03 px (mean), phone within 0.10 px in x and 0.20 px in y (mean; worst frame 0.89). Lens: the sheet edge is sharpest with the lens as given (33 to 43), weaker with none (27 to 31) and with the sign turned (17 to 21). `case.project` and `case.rays` agree with the hand-written ones to 0.00001 px |
| `check_texture.py` (10 textured clean cases) | the pattern is fixed to the object: frame against the 3D pattern looked up through `depth_true`, best shift 0.00 to 0.09 px (mean), match 0.44 to 0.94; the same world points in two views 15 degrees apart agree 0.82 to 0.96, 120 degrees apart 0.46 to 0.89, and 0.22 or less when one view is moved 8 px. Cup and mug are the weak ends: their dark insides carry little contrast |
| `check_score.py` | the known scores listed under Scoring |
| `check_noisy.py` | the pixel figures under "What a fair method may read" |
| `check_truth.py` (10 shapes) | mesh closed, normals point out, winding agrees, `sdf` sign equals the formula's, nothing under the page, `hull.npz` field positive on the solid |

What this found and what was done:
- **Phone frames sat half a pixel off their cameras** (scan-fresh's blur, see Renders). Fixed in `render.py`, the ten
  phone cases rendered again; cameras, masks, depth and score grids came out byte for byte the same, so the
  baseline table stands as it is (three rows scored again: identical).
- **score.py trusted any mesh.** It now reports `closed`; what goes wrong otherwise is written under Scoring.
- **Nothing said which files are truth.** The table under "What a fair method may read" does.
- Looked at 18 frames enlarged (all ten shapes, textured clean and plain phone), four with the world axes drawn in:
  x, y and up point where the document says, print is not mirrored, the mug's handle is at +x, the bracket's upright
  at -x, no holes or inside-out faces. The paper is 137 grey in the shadow at (-x, +y) of the object and 227 on the
  other three sides.

Not fixed:
- The outline test in `check_cameras.py` C is rough (the page is darker at the object's foot), so it proves
  nothing under half a pixel; the sheet edge and the texture tests carry that.
- `Case` calls still default to the true cameras (changing the default would break code already written against it).
- score.py still counts crossings; it flags an open mesh but cannot repair one.

## Known limits of the renders
- No light bounces between surfaces. Inside a hollow the light from all round is a fixed 12% where the object is in
  the way, so hollows are darker and flatter than real ones, above all for pale objects. A method tuned on this
  shading needs a real video before it is believed.
- The lamp never moves and there is one of it. No coloured light, no second shadow.
- The highlight is one lobe from the lamp. Nothing is mirrored, the page does not shine, there is no clear or
  see-through material, no hair, nothing soft.
- Light and shadow are worked out at mesh corners 0.5 mm apart and on the table at 0.5 mm, so shadow edges are no
  sharper than that.
- The texture is a pattern in space: it has no print direction, no scratches, no dirt.
- Phone captures: the shake is a made-up random walk, rolling shutter and focus blur are missing, exposure never
  changes, and jpeg is the only compression of `frames/` (the videos are mp4v).
- The lens (`K`, `dist`) is given exactly. A real scan has to find it (scan-fresh once had the focal length 25% off).
- Noisy cameras have independent errors per frame. Real ones drift together along a stretch of video.
- With 24 views a ring the frames are 15 degrees apart. scan-fresh's page follower (`track.py`) needs close frames:
  for the real page finder build with more views (`views=90`).
- Rendered frames are no proof for a depth network: Depth Anything saw real photos, these are drawings.


## Round 2 (2027-01-01): held-out shapes, real looks, a turntable, fewer frames
Round 1 tuned every method on the ten shapes and the speckle. Nothing above changed: the ten shapes, three looks,
two captures, file formats and options work as before. Today's `render.py` and the committed one give the same
bytes for `cup__textured__clean` and `cup__plain__phone` (frames, cameras, masks, depth, score grid; both run today).
Pictures: `bench/pics/round2_heldout_shapes.jpg`, `round2_looks.jpg`, `round2_turntable.jpg`.

### Held-out shapes (`shapes.py`, names start with `heldout_`)
No method has seen these. Do not tune on them: run a finished method on them once and report.

| name | what | size mm (x, y, height) | volume outlines cannot remove, cm3 |
|---|---|---|---|
| `heldout_vase` | turned vase, belly 76 across at height 35, neck 30 across at 80, lip 40. Wall 3.5, floor 5, opening 23 across | 76 x 76 x 100 | 187.3 |
| `heldout_part` | machined part: high half 30, step down to 16 at x > 5. Blind hole 16 across, 18 deep, in the high half. Slot 10 wide, 30 long, round ends, through the low half to the page | 80 x 50 x 30 | 11.8 |
| `heldout_tray` | open tray, walls and floor 2.5 thick, two dividers 2 thick and 19 high (5 below the rim): three compartments | 100 x 70 x 24 | 158.4 |
| `heldout_figure` | body, head, foot; one arm held out at +x with the forearm hanging 20 mm clear of the body; the back (+y) scooped out 20 deep | 90.5 x 48.4 x 90 | 11.1 |

`make_all.py` with no arguments still builds only the ten round 1 shapes.

### Looks (`render.LOOKS`, `render.paint`)
| look | what | pattern, spread / mean of the painted grey |
|---|---|---|
| `wood` | light brown, growth rings 2 to 3 mm apart round an axis along x, fine streaks along the grain. Nearly nothing changes along the grain | 0.050 |
| `faint` | `textured` with the pattern at a tenth of its contrast, same colour | 0.0071 (`textured`: 0.071) |
| `logo` | `plain` (one blue) with five printed marks, each 22 x 11 mm with 1.2 mm strokes, spread over the open outside, at the same places in every case of a shape | none off the marks |
| `ceramic` | pale glaze: colour uneven by 3% over 9 mm, a strong sharp highlight, a mirror picture of the room (a window with a cross bar, the ceiling, the white sheet below), and an embossed belt between 45% and 62% of the height, at most 0.2 mm high, dimples 6 mm apart | none |

- The belt is NOT in the truth mesh, the masks or the depth. It only tilts the shading. 0.2 mm is under the 1 mm
  score grid, so a method that finds it gains nothing in score and one that turns it into a groove is punished.
- The mirror picture slides over the surface as the camera moves (walk-around) or as the object turns (turntable).
  It is one bounce of a painted room, not ray traced: the object does not mirror itself or the page's print.
- Any look goes with any capture.

What a frame shows of the pattern (`checks/check_round2.py` A: fine contrast on the object, robust to edges and
marks; it also picks up shading on curved faces and sensor noise, about 0.013 on the vase with no pattern at all):

| case | fine contrast |
|---|---|
| heldout_vase textured clean | 0.049 |
| heldout_vase faint clean (24 frames) | 0.015 |
| heldout_vase faint phone | 0.016 |
| heldout_vase ceramic phone (no pattern) | 0.013 |
| block wood / logo / ceramic, phone | 0.042 / 0.012 / 0.005 |
| cup wood / logo / ceramic, phone | 0.032 / 0.020 / 0.013 |

So in a single frame the faint pattern is about as strong as noise plus shading. It is there (a tenth of the
paint's spread), but a matcher has to pull it out over a window.

### Turntable capture (`render.Turntable`; captures `turntable` and `turntable_clean`)
The page lies on a disc (radius 200 mm, dark rim) that turns with the object. The phone, the room and the lamp stand
still. Off the disc there is a still room table (1.2 m, mottled cloth, check lines, things lying on it) and a wall.
- **Files and coordinates are the same as in a walk-around.** `cams.npz` is in page coordinates, in which the camera
  goes round, so outlines, depth, scoring and the baseline work unchanged. `turntable` has phone-like frames (shake,
  blur, lens, noise, `empty.mp4`, `object.mp4`), `turntable_clean` has clean ones.
- **In page coordinates the lamp goes round with the camera.** `meta.json` has `turntable: true`,
  `light_towards_by_frame` [n,3] (page coordinates) and `turntable_radius_mm`. In camera coordinates the lamp stays
  within 1.3 to 2.5 degrees inside a ring (hand shake), in `turntable_clean` within 0.0.
- So the light on a surface point changes from frame to frame, the shadow on the page sweeps round the object
  (it stays on the same side of the picture), and the highlight and the mirror picture stay put in the picture
  while the object turns under them.
- What a fair method may read: `meta.turntable` (the person knows how they filmed). `light_towards_by_frame`,
  `light_towards` and `turntable_radius_mm` are truth.
- Everything off the disc is still while the page turns. Feature tracks on the room contradict the page
  cameras; a page-free camera solver has to use the disc only, or solve the room as a second rigid scene.

Measured (`checks/check_round2.py`; log `DATA/check_logs/round2.log`):

| | walk-around (phone) | turntable |
|---|---|---|
| room pixels, two frames a quarter turn apart, mean grey difference | not measured (no room) | 5.5 to 6.3, 3.8 in the 36 frame case (the disc in the same frames: 42 to 45) |
| same surface point, next frame of the ring (15 degrees on), brightness change, median / 90%: cup ceramic | 0.014 / 0.082 | 0.041 / 0.115 |
| pocket_box ceramic | 0.011 / 0.035 | 0.027 / 0.065 |
| relief_block ceramic | 0.010 / 0.036 | 0.011 / 0.048 |
| block ceramic | 0.007 / 0.030 | 0.007 / 0.045 |
| cup logo `turntable_clean`, 24 frames (45 degrees on) | | 0.107 / 0.33 |

Flat-faced shapes change little at the median because a top face keeps its angle to the lamp when the disc turns.
The shadow side test in that script (darkest part of the sheet near the foot, as a direction in the picture) gave
-162 to -101 degrees in 22 of 24 frames and -52 and -50 in two low-ring frames (block, relief block): it is rough
when the object hides its own shadow. By eye (12 frames) the shadow stays to the left of the object in every frame.

### Fewer frames
`frames=N` in `make_all.py` is `views=N/3`. The case name carries the views per ring: 36 frames is `...__12`,
24 frames is `...__8`. Rendered and verified: `heldout_part__ceramic__turntable__12`, `heldout_part__wood__phone__8`,
`cup__logo__turntable_clean__8`, `heldout_vase__faint__clean__8` (no baseline for the last).

| heldout_part, baseline | 72 frames | 36 frames | 24 frames |
|---|---|---|---|
| `hull` volume overlap | 0.876 | 0.864 | 0.856 |
| `hull_noisy` | 0.788 | 0.781 | 0.771 |
| `hull_noisy_strict` | 0.868 | 0.867 | 0.857 |

(The three columns are different looks and captures; the baseline reads only the true masks.)

### The second default set (`make_all.py set=round2`, 28 cases, 72 frames each)
The four held-out shapes as textured + clean, faint + phone, ceramic + phone; cup, block, pocket_box and relief_block
as wood + phone, logo + phone, ceramic + phone, ceramic + turntable. Baseline as above (TRUE outlines), scored by
score.py, run 2027-01-01; also in `DATA/baseline_table_round2.md` and each case's `baseline.json`.

| case | run | volume overlap | cavity recall | false carve | extra | to truth mm (median / 95% / 99%) | from truth mm (median / 95% / 99%) |
|---|---|---|---|---|---|---|---|
| heldout_vase__textured__clean | hull | 0.248 | 0.00 | 0.025 | 2.939 | 0.07 / 0.31 / 8.21 | 0.16 / 3.49 / 5.00 |
| heldout_vase__textured__clean | hull_noisy | 0.247 | 0.00 | 0.002 | 3.045 | 0.23 / 0.98 / 8.47 | 0.77 / 4.21 / 5.00 |
| heldout_vase__textured__clean | hull_noisy_strict | 0.234 | 0.00 | 0.081 | 2.936 | 0.24 / 0.66 / 8.14 | 0.51 / 3.41 / 5.00 |
| heldout_vase__faint__phone | hull | 0.248 | 0.00 | 0.025 | 2.937 | 0.08 / 0.32 / 8.30 | 0.15 / 3.48 / 5.00 |
| heldout_vase__faint__phone | hull_noisy | 0.247 | 0.00 | 0.002 | 3.045 | 0.24 / 0.96 / 8.60 | 0.76 / 4.20 / 5.00 |
| heldout_vase__faint__phone | hull_noisy_strict | 0.234 | 0.00 | 0.079 | 2.936 | 0.23 / 0.66 / 8.34 | 0.50 / 3.42 / 5.00 |
| heldout_vase__ceramic__phone | hull | 0.248 | 0.00 | 0.025 | 2.938 | 0.08 / 0.31 / 8.21 | 0.16 / 3.47 / 5.00 |
| heldout_vase__ceramic__phone | hull_noisy | 0.247 | 0.00 | 0.002 | 3.042 | 0.23 / 0.96 / 8.37 | 0.74 / 4.23 / 5.00 |
| heldout_vase__ceramic__phone | hull_noisy_strict | 0.233 | 0.00 | 0.084 | 2.934 | 0.25 / 0.69 / 8.38 | 0.54 / 3.48 / 5.00 |
| heldout_part__textured__clean | hull | 0.876 | 0.02 | 0.004 | 0.137 | 0.14 / 3.74 / 6.05 | 0.17 / 9.86 / 15.17 |
| heldout_part__textured__clean | hull_noisy | 0.788 | 0.00 | 0.002 | 0.267 | 0.76 / 5.88 / 7.96 | 0.78 / 11.23 / 16.00 |
| heldout_part__textured__clean | hull_noisy_strict | 0.868 | 0.02 | 0.011 | 0.139 | 0.22 / 3.89 / 6.13 | 0.26 / 9.97 / 15.23 |
| heldout_part__faint__phone | hull | 0.875 | 0.01 | 0.004 | 0.138 | 0.14 / 3.81 / 6.09 | 0.16 / 9.93 / 15.18 |
| heldout_part__faint__phone | hull_noisy | 0.788 | 0.00 | 0.002 | 0.266 | 0.77 / 5.83 / 7.84 | 0.80 / 11.18 / 15.97 |
| heldout_part__faint__phone | hull_noisy_strict | 0.868 | 0.06 | 0.016 | 0.133 | 0.20 / 3.67 / 5.99 | 0.24 / 9.67 / 15.13 |
| heldout_part__ceramic__phone | hull | 0.875 | 0.02 | 0.004 | 0.138 | 0.14 / 3.79 / 6.15 | 0.17 / 9.86 / 15.20 |
| heldout_part__ceramic__phone | hull_noisy | 0.789 | 0.00 | 0.002 | 0.266 | 0.79 / 5.58 / 7.68 | 0.84 / 11.17 / 15.91 |
| heldout_part__ceramic__phone | hull_noisy_strict | 0.864 | 0.06 | 0.023 | 0.131 | 0.23 / 3.67 / 5.93 | 0.28 / 9.80 / 15.16 |
| heldout_tray__textured__clean | hull | 0.184 | 0.00 | 0.011 | 4.364 | 0.10 / 15.63 / 18.21 | 1.82 / 10.55 / 15.13 |
| heldout_tray__textured__clean | hull_noisy | 0.171 | 0.00 | 0.005 | 4.803 | 0.79 / 17.14 / 19.29 | 2.16 / 11.01 / 16.15 |
| heldout_tray__textured__clean | hull_noisy_strict | 0.182 | 0.01 | 0.027 | 4.336 | 0.20 / 15.54 / 18.10 | 1.59 / 10.49 / 15.04 |
| heldout_tray__faint__phone | hull | 0.185 | 0.00 | 0.011 | 4.346 | 0.15 / 15.54 / 18.16 | 1.80 / 10.52 / 15.01 |
| heldout_tray__faint__phone | hull_noisy | 0.172 | 0.00 | 0.005 | 4.776 | 0.81 / 17.16 / 19.33 | 2.12 / 10.95 / 16.09 |
| heldout_tray__faint__phone | hull_noisy_strict | 0.183 | 0.00 | 0.021 | 4.357 | 0.20 / 15.55 / 18.24 | 1.69 / 10.54 / 14.98 |
| heldout_tray__ceramic__phone | hull | 0.185 | 0.00 | 0.011 | 4.331 | 0.10 / 15.34 / 18.22 | 1.79 / 10.49 / 14.89 |
| heldout_tray__ceramic__phone | hull_noisy | 0.172 | 0.00 | 0.005 | 4.800 | 0.80 / 16.98 / 19.26 | 2.13 / 11.00 / 16.06 |
| heldout_tray__ceramic__phone | hull_noisy_strict | 0.182 | 0.01 | 0.032 | 4.313 | 0.18 / 15.35 / 18.13 | 1.70 / 10.44 / 14.86 |
| heldout_figure__textured__clean | hull | 0.894 | 0.01 | 0.011 | 0.105 | 0.09 / 3.27 / 10.70 | 0.10 / 8.52 / 13.83 |
| heldout_figure__textured__clean | hull_noisy | 0.842 | 0.00 | 0.003 | 0.185 | 0.28 / 3.65 / 11.60 | 0.29 / 9.99 / 16.17 |
| heldout_figure__textured__clean | hull_noisy_strict | 0.871 | 0.02 | 0.036 | 0.107 | 0.26 / 3.23 / 10.82 | 0.28 / 8.68 / 13.98 |
| heldout_figure__faint__phone | hull | 0.894 | 0.01 | 0.012 | 0.105 | 0.09 / 3.23 / 10.47 | 0.10 / 8.54 / 13.84 |
| heldout_figure__faint__phone | hull_noisy | 0.844 | 0.00 | 0.003 | 0.182 | 0.26 / 3.75 / 11.67 | 0.28 / 9.81 / 15.98 |
| heldout_figure__faint__phone | hull_noisy_strict | 0.869 | 0.03 | 0.041 | 0.103 | 0.27 / 3.32 / 10.66 | 0.29 / 8.42 / 13.69 |
| heldout_figure__ceramic__phone | hull | 0.894 | 0.01 | 0.012 | 0.106 | 0.09 / 3.10 / 10.60 | 0.10 / 8.55 / 13.85 |
| heldout_figure__ceramic__phone | hull_noisy | 0.843 | 0.00 | 0.002 | 0.183 | 0.25 / 3.60 / 11.60 | 0.26 / 9.92 / 16.19 |
| heldout_figure__ceramic__phone | hull_noisy_strict | 0.866 | 0.01 | 0.043 | 0.106 | 0.25 / 3.40 / 10.88 | 0.28 / 8.59 / 13.87 |
| cup__wood__phone | hull | 0.240 | 0.00 | 0.024 | 3.058 | 0.09 / 12.72 / 24.97 | 0.17 / 6.00 / 6.00 |
| cup__wood__phone | hull_noisy | 0.239 | 0.00 | 0.002 | 3.179 | 0.44 / 13.36 / 25.14 | 0.61 / 6.00 / 6.00 |
| cup__wood__phone | hull_noisy_strict | 0.227 | 0.00 | 0.079 | 3.054 | 0.30 / 13.17 / 25.29 | 0.66 / 6.00 / 6.00 |
| cup__logo__phone | hull | 0.240 | 0.00 | 0.024 | 3.057 | 0.09 / 12.49 / 24.86 | 0.17 / 6.00 / 6.00 |
| cup__logo__phone | hull_noisy | 0.239 | 0.00 | 0.002 | 3.167 | 0.41 / 12.78 / 25.38 | 0.57 / 6.00 / 6.00 |
| cup__logo__phone | hull_noisy_strict | 0.226 | 0.00 | 0.083 | 3.049 | 0.29 / 12.94 / 25.22 | 0.72 / 6.00 / 6.00 |
| cup__ceramic__phone | hull | 0.240 | 0.00 | 0.024 | 3.060 | 0.09 / 12.84 / 24.98 | 0.17 / 6.00 / 6.00 |
| cup__ceramic__phone | hull_noisy | 0.239 | 0.00 | 0.002 | 3.175 | 0.43 / 13.11 / 25.45 | 0.59 / 6.00 / 6.00 |
| cup__ceramic__phone | hull_noisy_strict | 0.229 | 0.00 | 0.072 | 3.051 | 0.25 / 13.08 / 24.92 | 0.63 / 6.00 / 6.00 |
| cup__ceramic__turntable | hull | 0.240 | 0.00 | 0.024 | 3.066 | 0.09 / 12.91 / 25.02 | 0.17 / 6.00 / 6.00 |
| cup__ceramic__turntable | hull_noisy | 0.239 | 0.00 | 0.003 | 3.172 | 0.40 / 13.12 / 25.38 | 0.58 / 6.00 / 6.00 |
| cup__ceramic__turntable | hull_noisy_strict | 0.222 | 0.00 | 0.101 | 3.056 | 0.33 / 12.85 / 24.90 | 0.91 / 6.00 / 6.00 |
| block__wood__phone | hull | 0.942 | 0.04 | 0.003 | 0.059 | 0.13 / 4.31 / 6.31 | 0.13 / 3.98 / 5.94 |
| block__wood__phone | hull_noisy | 0.856 | 0.00 | 0.001 | 0.166 | 1.15 / 5.70 / 7.84 | 1.10 / 5.30 / 7.53 |
| block__wood__phone | hull_noisy_strict | 0.933 | 0.06 | 0.011 | 0.061 | 0.16 / 4.26 / 6.30 | 0.17 / 3.93 / 5.94 |
| block__logo__phone | hull | 0.935 | 0.01 | 0.003 | 0.067 | 0.14 / 4.37 / 6.39 | 0.15 / 4.05 / 6.05 |
| block__logo__phone | hull_noisy | 0.858 | 0.00 | 0.001 | 0.165 | 1.13 / 5.78 / 8.04 | 1.08 / 5.35 / 7.62 |
| block__logo__phone | hull_noisy_strict | 0.932 | 0.03 | 0.005 | 0.067 | 0.17 / 4.34 / 6.38 | 0.18 / 4.02 / 6.07 |
| block__ceramic__phone | hull | 0.935 | 0.03 | 0.003 | 0.067 | 0.17 / 4.32 / 6.47 | 0.17 / 4.04 / 6.08 |
| block__ceramic__phone | hull_noisy | 0.853 | 0.00 | 0.001 | 0.171 | 1.17 / 5.93 / 8.07 | 1.11 / 5.56 / 7.77 |
| block__ceramic__phone | hull_noisy_strict | 0.929 | 0.11 | 0.009 | 0.067 | 0.25 / 4.36 / 6.53 | 0.26 / 4.01 / 6.14 |
| block__ceramic__turntable | hull | 0.938 | 0.03 | 0.003 | 0.064 | 0.14 / 4.39 / 6.41 | 0.14 / 4.05 / 6.07 |
| block__ceramic__turntable | hull_noisy | 0.856 | 0.00 | 0.001 | 0.168 | 1.18 / 5.72 / 8.07 | 1.11 / 5.34 / 7.61 |
| block__ceramic__turntable | hull_noisy_strict | 0.939 | 0.06 | 0.004 | 0.061 | 0.26 / 4.37 / 6.42 | 0.27 / 4.04 / 6.07 |
| pocket_box__wood__phone | hull | 0.781 | 0.00 | 0.002 | 0.278 | 0.12 / 5.42 / 12.65 | 0.16 / 15.27 / 20.00 |
| pocket_box__wood__phone | hull_noisy | 0.710 | 0.00 | 0.001 | 0.407 | 1.29 / 6.84 / 13.51 | 1.57 / 17.72 / 20.00 |
| pocket_box__wood__phone | hull_noisy_strict | 0.779 | 0.01 | 0.005 | 0.277 | 0.26 / 5.54 / 12.81 | 0.34 / 15.38 / 20.00 |
| pocket_box__logo__phone | hull | 0.781 | 0.00 | 0.003 | 0.277 | 0.10 / 5.15 / 12.45 | 0.14 / 15.22 / 20.00 |
| pocket_box__logo__phone | hull_noisy | 0.712 | 0.00 | 0.001 | 0.404 | 1.30 / 6.48 / 13.26 | 1.59 / 17.68 / 20.00 |
| pocket_box__logo__phone | hull_noisy_strict | 0.773 | 0.01 | 0.014 | 0.275 | 0.17 / 5.27 / 12.53 | 0.25 / 15.10 / 20.00 |
| pocket_box__ceramic__phone | hull | 0.781 | 0.01 | 0.003 | 0.277 | 0.12 / 5.28 / 12.58 | 0.16 / 15.26 / 20.00 |
| pocket_box__ceramic__phone | hull_noisy | 0.710 | 0.00 | 0.001 | 0.407 | 1.29 / 6.65 / 13.42 | 1.57 / 17.65 / 20.00 |
| pocket_box__ceramic__phone | hull_noisy_strict | 0.762 | 0.02 | 0.031 | 0.273 | 0.26 / 5.31 / 12.72 | 0.34 / 15.17 / 20.00 |
| pocket_box__ceramic__turntable | hull | 0.780 | 0.01 | 0.003 | 0.279 | 0.10 / 5.31 / 12.57 | 0.14 / 15.32 / 20.00 |
| pocket_box__ceramic__turntable | hull_noisy | 0.711 | 0.00 | 0.001 | 0.406 | 1.24 / 6.92 / 13.45 | 1.55 / 17.65 / 20.00 |
| pocket_box__ceramic__turntable | hull_noisy_strict | 0.775 | 0.02 | 0.012 | 0.275 | 0.20 / 5.23 / 12.38 | 0.31 / 15.22 / 20.00 |
| relief_block__wood__phone | hull | 0.923 | 0.02 | 0.002 | 0.081 | 0.13 / 5.08 / 6.93 | 0.15 / 5.02 / 7.25 |
| relief_block__wood__phone | hull_noisy | 0.844 | 0.00 | 0.001 | 0.184 | 1.18 / 6.79 / 8.45 | 1.29 / 6.65 / 9.00 |
| relief_block__wood__phone | hull_noisy_strict | 0.914 | 0.03 | 0.008 | 0.086 | 0.19 / 5.12 / 6.95 | 0.22 / 5.09 / 7.34 |
| relief_block__logo__phone | hull | 0.918 | 0.03 | 0.002 | 0.087 | 0.17 / 5.07 / 6.79 | 0.20 / 5.00 / 7.19 |
| relief_block__logo__phone | hull_noisy | 0.842 | 0.00 | 0.001 | 0.186 | 1.21 / 6.83 / 8.44 | 1.32 / 6.71 / 9.02 |
| relief_block__logo__phone | hull_noisy_strict | 0.918 | 0.11 | 0.011 | 0.077 | 0.20 / 5.01 / 6.72 | 0.24 / 4.95 / 7.12 |
| relief_block__ceramic__phone | hull | 0.917 | 0.02 | 0.002 | 0.088 | 0.18 / 5.08 / 6.92 | 0.21 / 5.00 / 7.26 |
| relief_block__ceramic__phone | hull_noisy | 0.844 | 0.00 | 0.001 | 0.184 | 1.14 / 6.87 / 8.38 | 1.25 / 6.72 / 8.96 |
| relief_block__ceramic__phone | hull_noisy_strict | 0.918 | 0.08 | 0.005 | 0.083 | 0.26 / 4.92 / 6.79 | 0.31 / 4.80 / 7.05 |
| relief_block__ceramic__turntable | hull | 0.922 | 0.02 | 0.002 | 0.082 | 0.17 / 4.82 / 6.55 | 0.21 / 4.81 / 6.92 |
| relief_block__ceramic__turntable | hull_noisy | 0.846 | 0.00 | 0.001 | 0.181 | 1.17 / 6.72 / 8.15 | 1.27 / 6.61 / 8.85 |
| relief_block__ceramic__turntable | hull_noisy_strict | 0.914 | 0.02 | 0.009 | 0.085 | 0.30 / 4.76 / 6.53 | 0.34 / 4.79 / 6.89 |

What the table says:
- `heldout_vase` 0.25 and `heldout_tray` 0.18 volume overlap: the two big hollows are not found at all (cavity
  recall 0.00), as with cup, mug and bowl. The tray is the worst case on the bench: `extra` 4.3 times its volume.
- `heldout_part` 0.88 and `heldout_figure` 0.89 look fine on overlap, but what is missing is the point of them:
  the blind hole and the slot (from truth 95% 9.9 mm, 99% 15.2) and the hollow back (95% 8.5, 99% 13.8). The
  outline does carve the gap between the figure's arm and body. Judge these two by `from_truth_mm` and cavity recall.
- Look and capture do not move the baseline (it reads the true masks): the same shape agrees within 0.01 across
  looks and between walk-around and turntable.
- With the usual 8% (`hull_noisy`) the part swells from 0.88 to 0.79 and the figure from 0.89 to 0.84.

### How dark are hollows (`checks/check_hollow_light.py`, log `DATA/check_logs/hollow_light.log`)
Median grey of surface pixels that lie behind more than 8 mm of outline hull, against pixels on the hull's skin.

| case | hollow share of object pixels | hollow / open grey | hollow pixels darker than the darkest 5% of open ones |
|---|---|---|---|
| cup textured clean / plain phone / wood phone / logo phone | 0.32 | 0.68 / 0.63 / 0.62 / 0.62 | 0.64 to 0.66 |
| cup ceramic phone | 0.32 | 0.58 | 0.68 |
| cup ceramic turntable | 0.32 | 0.77 | 0.48 |
| pocket_box textured clean / plain / wood / ceramic phone | 0.26 | 0.84 / 0.83 / 0.82 / 0.80 | 0.45 to 0.47 |
| pocket_box ceramic turntable | 0.26 | 0.83 | 0.67 |
| heldout_vase textured clean / faint phone / ceramic phone | 0.08 | 0.69 / 0.64 / 0.63 | 0.50 to 0.58 |
| heldout_tray textured clean / faint phone / ceramic phone | 0.67 | 0.97 / 0.96 / 0.93 | 0.35 to 0.36 |
| heldout_figure textured clean / faint phone / ceramic phone | 0.05 | 0.67 / 0.66 / 0.66 | 0.73 to 0.81 |
| heldout_part textured clean / faint phone / ceramic phone | 0.12 | 1.10 / 1.16 / 1.07 | 0.30 to 0.32 |
| block ceramic phone (no hollow at all) | 0.10 | 1.37 | 0.00 |

- The tray's hollows are as bright as its outside (0.93 to 0.97): wide and shallow, so "dark means hollow" fails there.
- The block row shows the flaw of this measure: rays that graze a flat top pass through the cap the outlines
  leave and count as hollow. The part and the pocket box carry some of that too (bright top pixels in the hollow
  group), so their ratios read too high.
- On the turntable the cup's inside is lit by the lamp in more frames (0.77 against 0.58).

### Checked
- `verify.py` on all 28 cases and the three fewer-frame cases with a baseline (log `DATA/verify_round2.log`): score
  of the truth mesh perfect in 31 of 31; truth mesh drawn through `cams.npz` against `masks_true` 0.979 to 0.991,
  no pixel more than 1 px apart; `depth_true` on the formula: 99% under 0.10 mm, worst 0.22 mm; projecting back
  gives the pixel; against a fresh ray cast worst 0.003 mm, none missed.
- `checks/check_truth.py` on all 14 shapes: closed, normals out, winding agrees, sdf sign equals the formula's,
  nothing under the page (log `DATA/check_logs/truth_round2.log`). `checks/check_load.py`: 0 cases with problems.
- `checks/check_texture.py` on the four held-out textured clean cases: pattern fixed to the object, best shift
  within 0.06 px (mean), the same points 15 degrees apart agree 0.88 to 0.93, moved by 8 px 0.30 or less.
- Looked at about 80 frames enlarged: every new look on at least two shapes, every held-out shape in two looks,
  twelve turntable frames (cup and block). Seen: wood has rings on the top and lines along the sides, marks are
  readable and not mirrored, the belt shows on cup, pocket box and part (faintly on the block), the window's
  picture sits on the ceramic figure, the neck of the vase hides most of its inside, the page shows through the
  part's slot, the room stays put while the page turns and the shadow stays on the left of the object.

### Not run, and limits of the new pieces
- No method of round 1 was run on any round 2 case. Only the outline baseline.
- `faint`, `wood` and `logo` were not rendered with `turntable`; `glossy` and `plain` not on the held-out shapes.
  The options exist (`looks=... captures=...`).
- The real page finder was not run on the turntable videos. The disc's rim and the still room may disturb it.
- The stored round 1 cases are not byte for byte what today's code gives: `cup__plain__phone` rendered again
  differs in 3 mask pixels of 72 frames, depth by at most 0.004 mm, 20 frames by at most 6 grey levels in a few
  pixels. The committed `render.py` run today gives the same as today's, so this is the machine (the ray caster),
  not the code. Nothing was rendered over.
- The turntable's room is painted: blobs, rectangles and check lines, blurred. It gives features to match but is
  no proof that a real room works. The lamp's shadow on the room table is not drawn (only on the disc).
- `ceramic` has no light bouncing inside hollows either, so a pale cup's inside is darker here (0.58 of the
  outside) than a real white mug's would be.
- `wood` is a formula, the same grain on every shape; `logo` marks are flat ink, never a relief or a sticker edge.
- The turntable turns exactly about the page's middle, where the object stands, and the hand shake is the same
  imitation as in `phone`.
