# Track "wrap": unwrap the carved model, read relief off the flat picture, press it back (throwaway prototype)

**Meant to learn:** the outline carve gets an object's outside right but knows nothing of surface relief (the
mug's diamonds and dots). The app's Scan to Impression tool reads relief well from a flat straight-on picture.
So: unwrap the carved model's skin into flat charts, fill the charts from the frames that see each spot most
squarely, run an Impression-style relief on the chart, press the relief onto the model along its normals. Does
that work, by which route (depth model on the chart, light-and-shade detail, photometric stereo from the turning
light), and what does paint read as carving cost?

**Learned (2027-01-01):** half of the idea works and the other half does not yet.

1. **The unwrapping works and is the best thing here.** The real mug's wall unrolls into one flat, sharp picture
   in which the whole embossed pattern is plain to see (`pictures/mug_A_wall.jpg`, top row). 0.2 mm a cell, 13 to
   14 frames a spot.
2. **The unwrapping also finds where the true skin lies, and that is the big gain in the scores.** Frames laid on
   a skin at the wrong depth disagree; sliding the skin along its normals until they agree finds the flat top
   under the carve's 10 mm cap and the walls under its 2.5 to 3.5 mm swelling. relief_block: volume overlap
   0.84 to 0.97 or 0.98 on seven of eight fair runs (0.925 on the unpainted block). Cup wall: 0.40 to 0.57 mm
   inside the carve, radius 38.4 to 37.84..38.05 (true 38.0), median distance to truth 0.40..0.43 to
   0.10..0.15 mm. This is not relief; it is the base shape made right, and relief is useless without it.
3. **Relief from the flat picture: the places are right, the heights are not.** On the block's relief faces the
   maps correlate +0.4 to +0.9 with truth and grooves are found within 0.0 to 0.6 mm (shading route). Pressed in
   with the best possible slider (set from truth) the height error on those faces falls from 0.64 mm rms only to
   0.46..0.61, and the model's score hardly moves (overlap -0.005 to +0.006 against the flat-cut model; the true
   relief pressed in would give +0.001 to +0.011). Steps come out as ridges along their edges.
4. **On the real mug the depth model reads the emboss only in small windows.** On the whole unrolled wall it sees
   nothing but the band's top edge. On 32 to 50 mm windows with the fine contrast raised six times it draws
   the dotted diamonds, the eight-petal stars and the bead rows as relief (`pictures/mug_A_close.jpg`), and the
   two halves of the video, which share no frame, give the same map (+0.86; +0.12 or less when one is slid
   sideways). There is no truth for the mug, so this is by eye and by repeatability only.
5. **No route can tell paint from relief, and none knows the size.** The windowed depth route that reads the mug
   invents 0.23 to 0.29 mm rms of relief on a smooth painted or glazed cup wall at the slider that fits the
   block. The gated shading route invents least (0.00 to 0.06 mm) but also reads least. The slider that fits
   truth best changes by a factor of two from look to look, so a person has to set it.
6. **Photometric stereo from the turning light is right in principle and fails on fair inputs.** With clean frames
   it recovers a 0.04 mm rms belt at the right size (+0.54, size 0.97) from the fair carve and fair cameras;
   with the phone's blur and noise it recovers nothing (-0.01 to -0.27), and on the block's steps nothing at all.
   On the real mug it gives a noisy trace of the diamonds (halves agree +0.37 to +0.53).

Every number and every failure is below. Nothing here touches `app/`, `bench/` or another track's folder.

PRIVACY. The page under the real mug is a personal document. No frame, crop or texture with the page is in this
folder. Working data is under `/tmp/claude-0/s/895284824290/scratchpad/wrap/` (`WORK` below). Pictures here
show the mug's own outside wall unrolled (cut off before the handle, where the background shows through) and
relief drawn as a lit surface.

## What was built (`wrap.py`, plain numpy and OpenCV, 0.2 mm a chart cell)

- **Charts.** A chart is a grid of points on the model's skin with normals and the two tangent directions.
  `plane_chart` (a near-flat face: the box's five faces from the footprint's smallest rectangle and the top),
  `cyl_chart` (a body of revolution unrolled: row = height, column = compass angle, wraps round).
- **Where the skin lies** (`run_block.sweep`, `wrap.sweep_offset`). For trial offsets along the normals the frames
  are laid on the moved skin and the spread of their fine brightness over the frames is measured; least where
  they agree. Needs some paint, dirt or grain on the surface to agree about.
- **Filling** (`gather`, `blend`, `align`). Each frame undistorted and laid on the chart with its facing cosine,
  hidden spots left out by a ray cast against the model. Blend: weights (facing - 0.5)^6, so a spot is filled by
  the few frames that see it most squarely. A per-frame 2D shift (template match on fine brightness) takes out
  0.2 to 0.7 mm of camera error. Median blending was also tried, for the depth route only (`depth_median`).
- **Route depth:** Depth Anything V2 Small (the Impression tool's model, ONNX through OpenVINO on the CPU) on the
  flat chart, read as `depth.ts` reads it (whole plus two sharper halves), parts broader than 6 mm taken out.
  **Route depth_tiles:** the same on 32, 40 and 50 mm windows half overlapping, fine contrast raised six times,
  each window brought to one spread, the three sizes averaged.
- **Route shade:** a short port of `detail.ts` (median, smoothing along lines, soft threshold, gain), with its
  shadow gate (`shade`) and without (`shade_all`). **Route impression:** depth plus half of shade, as `relief.ts`.
- **Route ps** (photometric stereo, only for captures where the light turns against the object). The lamp is
  found from the coarse shading of the model itself (`fit_lamp`: it keeps its height and sits a fixed compass
  angle from the camera; its height has to be given, 45 degrees assumed). Then per cell, over its frames:
  log fine brightness = paint + p a + q b, with a and b from the lamp's direction in each frame; p and q are the
  slopes, integrated to height in mm. Frames much less sharp than the middle one are left out.
- **Pressing** (`press`): the carve's field brought to 0.5 mm voxels, each chart's relief added near its skin,
  meshed with the bench's own mesher, scored with `bench/score.py`.

What a general shape would need, not built: an atlas. Cut the skin into patches that are nearly flat or roll
out flat (by grouping normals, or with a library such as xatlas, MIT), flatten each with little stretch, let
neighbours overlap by more than the 6 mm of broad shape that is taken out, and cross-fade the relief over the
seams. A surface curved both ways (a ball, a shoulder) cannot roll out without stretch; small overlapping
windows, which the depth route needs anyway, would each be flattened on their own. The sweep for the true skin
would run per patch.

## relief_block (truth known): where the faces lie

Fair start: `hull_noisy` (carve from the bench's noisy outlines and noisy cameras). The sweep's answer, mm
under the carve's skin (top; four sides):

| case | top | sides |
|---|---|---|
| textured clean | 10 | 3, 2.5, 2.5, 3 |
| ceramic phone | 9.5 | 3, 3, 3, 3 |
| logo phone | 10 | 2.5, 2.5, 3, 2.5 |
| wood phone | 9.5 | 3.5, 2.5, 2.5, 2.5 |
| plain phone | 9.5 | 3.5, none found, 3, 4.5 |
| plain turntable (my render) | 10 | 3.5, 3, 3, 3 |
| textured turntable (my render) | 10 | 3, 2.5, 2.5, 2.5 |
| ceramic turntable | 10 | 3, 2.5, 3, 3 |

Steps of 0.5 mm. On the unpainted block under a fixed lamp one plain side gave no answer (the least spread was
at the end of the range; it then takes the other sides' middle value) and another came out 1.5 mm too deep: a
face with nothing on it cannot be placed this way.

## relief_block: the relief maps against truth

Charts on the flat-cut faces. Truth and every map have parts broader than 6 mm taken out. Correlation with the
true relief; groove position error at the two grooves of the face (-3.0 means no match found).

| case (hull start) | face | depth | depth_tiles | impression | shade_all | shade | ps | grooves off, mm: depth / shade |
|---|---|---|---|---|---|---|---|---|
| textured clean | top | +0.54 | +0.16 | +0.58 | +0.42 | +0.46 |  | -0.2 , +0.2 / -0.6 , -0.8 |
| textured clean | side-b | +0.64 | +0.75 | +0.76 | +0.66 | +0.77 |  | -0.8 , -0.4 / +0.2 , +0.2 |
| ceramic phone | top | +0.41 | +0.45 | +0.50 | +0.60 | +0.66 |  | -3.0 , -0.4 / -0.2 , -0.4 |
| ceramic phone | side-b | +0.81 | +0.83 | +0.89 | +0.81 | +0.83 |  | -0.2 , -0.2 / +0.2 , +0.2 |
| logo phone | top | +0.40 | +0.53 | +0.47 | +0.51 | +0.51 |  | -3.0 , +0.2 / -0.4 , -0.4 |
| logo phone | side-b | +0.71 | +0.82 | +0.80 | +0.59 | +0.72 |  | -0.4 , -0.2 / +0.4 , +0.4 |
| wood phone | top | +0.23 | +0.22 | +0.31 | +0.52 | +0.65 |  | +1.2 , +1.2 / -0.2 , -0.2 |
| wood phone | side-b | +0.53 | +0.75 | +0.67 | +0.78 | +0.78 |  | -1.0 , -0.8 / -0.4 , -0.2 |
| plain phone | top | +0.26 | not run | +0.34 | +0.59 | +0.69 |  | +1.0 , +0.8 / -0.2 , +0.0 |
| plain phone | side-b | +0.60 | not run | +0.72 | +0.80 | +0.81 |  | -0.8 , -0.6 / -0.2 , -0.2 |
| plain turntable | top | -0.05 | not run | -0.04 | +0.59 | +0.42 | +0.47 | -0.4 , -0.2 / -0.2 , +0.8 |
| plain turntable | side-b | +0.65 | not run | +0.78 | +0.81 | +0.83 | -0.17 | -0.8 , -0.6 / +0.0 , +0.0 |
| textured turntable | top | -0.00 | not run | +0.03 | +0.55 | +0.60 | +0.30 | +0.4 , +3.0 / -0.2 , +0.0 |
| textured turntable | side-b | +0.62 | not run | +0.77 | +0.65 | +0.77 | -0.08 | -0.6 , -0.2 / +0.4 , +0.2 |
| ceramic turntable | top | +0.44 | not run | +0.46 | +0.65 | +0.74 | +0.29 | +1.4 , +1.0 / -0.2 , +0.0 |
| ceramic turntable | side-b | +0.70 | not run | +0.83 | +0.75 | +0.79 | +0.12 | -0.4 , -0.4 / +0.4 , +0.2 |

- The side face (level views, 40 mm high) reads better than the top (+0.5 to +0.9 against -0.05 to +0.74).
- The depth model fails on the top under a turning lamp (-0.05, 0.00): the blend of frames lit from all sides
  has no consistent shading left for it. The shading route keeps working there (+0.42 to +0.60).
- Median blend instead of the most-square blend, depth route (`depth_median`): better on the top on seven of
  eight runs (+0.08 to +0.76 against -0.05 to +0.54; worse on logo phone, +0.16 against +0.40), a little worse
  on the side on all eight (+0.50 to +0.79 against +0.53 to +0.81). Not followed up.
- The same routes on the carve's skin as it is, without finding the flat face first (the `_skin` rows of
  `table.py block`): top depth -0.38 to +0.08, top shade +0.11 to +0.41, grooves up to 3 mm off; side depth +0.44
  to +0.63, shade +0.34 to +0.39. So the skin has to be placed before anything is read off it.
- Photometric stereo: top +0.29 to +0.47 at 0.02 to 0.06 of the true size, side -0.17 to +0.12. The block's relief
  is steps with upright walls; their light and shade is cast shadow, which the small-slope model cannot use.
  The lamp's compass was found 6 to 12 degrees off truth.
- By eye (`pictures/block_textured_clean.jpg`, `pictures/block_ceramic_phone.jpg`): depth and impression show
  the ring, the stud, the sunk square and the grooves as such, with the ring's flat top rounded; shade_all is
  the same plus the paint's grain as wrinkles; gated shade keeps only arcs of the strongest edges.

## relief_block: pressed onto the model and scored (`bench/score.py`)

One slider for the model per route, SET FROM TRUTH (the best case for each route). "pressed truth" presses the
true relief through the same code: what a perfect reading could reach. Height error is on the chart, rms over
the two relief faces (with no relief pressed: 0.64); the last column is what the same slider invents on the
three faces that are plain.

| case | what | volume overlap | to truth mm (median / 95% / 99%) | from truth mm | slider | height error, relief faces | invented, plain faces |
|---|---|---|---|---|---|---|---|
| textured clean | start (hull_noisy) | 0.844 | 1.18 / 6.79 / 8.31 | 1.27 / 6.64 / 8.85 |  | 0.641 | |
| textured clean | faces cut flat | 0.977 | 0.00 / 0.50 / 1.29 | 0.00 / 1.42 / 2.00 |  | 0.641 | |
| textured clean | pressed truth | 0.988 | 0.02 / 0.50 / 0.71 | 0.03 / 0.50 / 0.88 | 1 | 0 | 0 |
| textured clean | pressed depth | 0.980 | 0.07 / 0.66 / 0.98 | 0.09 / 1.04 / 1.75 | 2.44 | 0.548 | 0.168 |
| textured clean | pressed impression | 0.972 | 0.16 / 0.80 / 1.12 | 0.19 / 0.94 / 1.44 | 0.386 | 0.484 | 0.387 |
| textured clean | pressed shade | 0.982 | 0.01 / 0.50 / 1.29 | 0.03 / 0.86 / 1.62 | 31.7 | 0.502 | 0.004 |
| textured clean | pressed shade_all | 0.979 | 0.08 / 0.66 / 1.22 | 0.11 / 0.97 / 1.66 | 13.1 | 0.543 | 0.139 |
| ceramic phone | start | 0.844 | 1.14 / 6.87 / 8.38 | 1.25 / 6.72 / 8.96 |  | 0.639 | |
| ceramic phone | faces cut flat | 0.966 | 0.50 / 0.58 / 1.12 | 0.50 / 1.38 / 2.48 |  | 0.639 | |
| ceramic phone | pressed truth | 0.972 | 0.50 / 0.74 / 0.82 | 0.50 / 0.79 / 0.90 | 1 | 0 | 0 |
| ceramic phone | pressed depth | 0.971 | 0.44 / 0.72 / 0.97 | 0.46 / 0.89 / 2.38 | 2.72 | 0.499 | 0.147 |
| ceramic phone | pressed impression | 0.964 | 0.38 / 0.95 / 1.41 | 0.41 / 1.12 / 2.12 | 0.4 | 0.466 | 0.398 |
| ceramic phone | pressed shade | 0.972 | 0.50 / 0.58 / 1.03 | 0.50 / 0.97 / 2.02 | 19.7 | 0.477 | 0.001 |
| ceramic phone | pressed shade_all | 0.969 | 0.47 / 0.75 / 1.12 | 0.48 / 0.90 / 1.83 | 12 | 0.460 | 0.087 |
| logo phone | start | 0.842 | 1.21 / 6.83 / 8.44 | 1.32 / 6.71 / 9.02 |  | 0.641 | |
| logo phone | faces cut flat | 0.977 | 0.00 / 0.50 / 1.50 | 0.00 / 1.50 / 2.00 |  | 0.641 | |
| logo phone | pressed truth | 0.984 | 0.01 / 0.50 / 0.52 | 0.02 / 0.50 / 0.59 | 1 | 0 | 0 |
| logo phone | pressed depth | 0.978 | 0.05 / 0.59 / 1.07 | 0.07 / 1.13 / 1.86 | 4.37 | 0.537 | 0.192 |
| logo phone | pressed shade | 0.980 | 0.03 / 0.50 / 1.40 | 0.05 / 1.02 / 1.52 | 32.1 | 0.509 | 0.119 |
| logo phone | pressed shade_all | 0.977 | 0.04 / 0.59 / 1.28 | 0.06 / 1.09 / 1.49 | 14.9 | 0.538 | 0.140 |
| wood phone | start | 0.844 | 1.18 / 6.79 / 8.45 | 1.29 / 6.65 / 9.00 |  | 0.642 | |
| wood phone | faces cut flat | 0.977 | 0.00 / 1.00 / 1.16 | 0.00 / 1.01 / 2.50 |  | 0.642 | |
| wood phone | pressed truth | 0.978 | 0.00 / 0.89 / 1.16 | 0.00 / 0.99 / 1.22 | 1 | 0 | 0 |
| wood phone | pressed depth | 0.977 | 0.05 / 1.00 / 1.33 | 0.08 / 1.26 / 2.38 | 2.05 | 0.590 | 0.080 |
| wood phone | pressed shade | 0.977 | 0.00 / 0.91 / 1.17 | 0.00 / 1.00 / 2.15 | 27.1 | 0.484 | 0.000 |
| wood phone | pressed shade_all | 0.974 | 0.05 / 0.98 / 1.28 | 0.07 / 1.05 / 1.81 | 13.4 | 0.487 | 0.061 |
| plain phone | start | 0.843 | 1.22 / 6.79 / 8.23 | 1.31 / 6.65 / 9.00 |  | 0.648 | |
| plain phone | faces cut flat | 0.925 | 0.50 / 2.00 / 2.00 | 0.50 / 2.00 / 2.50 |  | 0.648 | |
| plain phone | pressed truth | 0.926 | 0.50 / 2.00 / 2.00 | 0.54 / 2.00 / 2.00 | 1 | 0 | 0 |
| plain phone | pressed depth | 0.925 | 0.51 / 2.00 / 2.15 | 0.57 / 2.02 / 2.44 | 2.17 | 0.585 | 0.081 |
| plain phone | pressed shade | 0.925 | 0.55 / 2.00 / 2.00 | 0.58 / 2.00 / 2.28 | 51.7 | 0.469 | 0.007 |
| plain phone | pressed shade_all | 0.922 | 0.52 / 2.00 / 2.12 | 0.64 / 2.01 / 2.14 | 24.9 | 0.465 | 0.101 |
| plain turntable | start | 0.849 | 1.15 / 6.48 / 8.12 | 1.25 / 6.35 / 8.65 |  | 0.644 | |
| plain turntable | faces cut flat | 0.965 | 0.50 / 1.00 / 1.40 | 0.50 / 1.11 / 2.00 |  | 0.644 | |
| plain turntable | pressed truth | 0.970 | 0.47 / 0.92 / 1.17 | 0.50 / 1.00 / 1.27 | 1 | 0 | 0 |
| plain turntable | pressed depth | 0.966 | 0.37 / 1.00 / 1.39 | 0.46 / 1.30 / 2.04 | 2.69 | 0.581 | 0.127 |
| plain turntable | pressed shade | 0.966 | 0.50 / 0.91 / 1.47 | 0.50 / 1.12 / 2.00 | 39.8 | 0.525 | 0.000 |
| plain turntable | pressed shade_all | 0.966 | 0.45 / 0.95 / 1.32 | 0.48 / 1.07 / 1.62 | 26.6 | 0.462 | 0.044 |
| plain turntable | pressed ps (mm, no slider) | 0.963 | 0.26 / 1.19 / 1.67 | 0.35 / 1.44 / 1.82 | 1 | 0.743 | 0.386 |
| textured turntable | start | 0.844 | 1.18 / 6.85 / 8.30 | 1.27 / 6.71 / 8.97 |  | 0.641 | |
| textured turntable | faces cut flat | 0.977 | 0.00 / 0.50 / 1.36 | 0.00 / 1.42 / 2.00 |  | 0.641 | |
| textured turntable | pressed truth | 0.988 | 0.00 / 0.50 / 0.71 | 0.00 / 0.50 / 0.81 | 1 | 0 | 0 |
| textured turntable | pressed depth | 0.977 | 0.06 / 0.66 / 0.99 | 0.07 / 1.11 / 1.98 | 2.57 | 0.587 | 0.177 |
| textured turntable | pressed shade | 0.983 | 0.00 / 0.50 / 1.30 | 0.00 / 1.02 / 1.87 | 28.1 | 0.523 | 0.005 |
| textured turntable | pressed shade_all | 0.978 | 0.07 / 0.56 / 1.26 | 0.09 / 0.92 / 1.57 | 13.4 | 0.515 | 0.210 |
| textured turntable | pressed ps (mm, no slider) | 0.976 | 0.04 / 0.71 / 1.39 | 0.06 / 1.28 / 1.86 | 1 | 0.683 | 0.178 |
| ceramic turntable | start | 0.846 | 1.17 / 6.72 / 8.15 | 1.27 / 6.61 / 8.85 |  | 0.641 | |
| ceramic turntable | faces cut flat | 0.966 | 0.00 / 0.50 / 1.25 | 0.02 / 1.42 / 2.00 |  | 0.641 | |
| ceramic turntable | pressed truth | 0.976 | 0.12 / 0.50 / 0.71 | 0.15 / 0.51 / 0.88 | 1 | 0 | 0 |
| ceramic turntable | pressed depth | 0.964 | 0.19 / 0.85 / 1.12 | 0.24 / 1.07 / 1.90 | 4.34 | 0.532 | 0.352 |
| ceramic turntable | pressed shade | 0.971 | 0.01 / 0.50 / 1.29 | 0.02 / 1.04 / 1.91 | 20 | 0.532 | 0.000 |
| ceramic turntable | pressed shade_all | 0.972 | 0.11 / 0.59 / 1.27 | 0.15 / 0.91 / 1.50 | 14.5 | 0.474 | 0.069 |
| ceramic turntable | pressed ps (mm, no slider) | 0.966 | 0.06 / 0.70 / 1.34 | 0.10 / 1.22 / 1.89 | 1 | 0.661 | 0.098 |

**UPPER BOUND, not a fair start: the true box without its relief** (`start=box`; it has what a perfect base
shape would give, and uses truth):

| case | what | volume overlap | to truth mm (median / 95% / 99%) | from truth mm | slider | height error, relief faces | invented, plain faces |
|---|---|---|---|---|---|---|---|
| textured clean | true box, no relief | 0.987 | 0.00 / 0.46 / 1.50 | 0.00 / 1.50 / 2.00 |  | 0.641 | |
| textured clean | pressed truth | 0.996 | 0.00 / 0.36 / 0.51 | 0.00 / 0.40 / 0.56 | 1 | 0 | 0 |
| textured clean | pressed depth | 0.988 | 0.04 / 0.43 / 0.94 | 0.05 / 1.21 / 1.78 | 2.06 | 0.548 | 0.160 |
| textured clean | pressed shade | 0.993 | 0.00 / 0.45 / 1.35 | 0.00 / 0.91 / 1.43 | 31.7 | 0.487 | 0.004 |
| textured clean | pressed shade_all | 0.989 | 0.03 / 0.58 / 1.23 | 0.04 / 1.14 / 1.52 | 13.2 | 0.538 | 0.142 |
| plain phone | pressed depth | 0.988 | 0.03 / 0.38 / 0.93 | 0.03 / 1.17 / 1.91 | 3.01 | 0.542 | 0.142 |
| plain phone | pressed shade | 0.993 | 0.00 / 0.40 / 1.37 | 0.00 / 1.02 / 1.54 | 40.2 | 0.509 | 0.000 |
| plain phone | pressed shade_all | 0.990 | 0.01 / 0.54 / 1.22 | 0.02 / 1.06 / 1.49 | 18.9 | 0.528 | 0.069 |
| ceramic turntable | pressed depth | 0.981 | 0.07 / 0.67 / 1.05 | 0.08 / 1.07 / 1.90 | 4.88 | 0.529 | 0.422 |
| ceramic turntable | pressed shade | 0.991 | 0.00 / 0.38 / 1.37 | 0.00 / 1.12 / 1.90 | 14.3 | 0.552 | 0.000 |
| ceramic turntable | pressed shade_all | 0.992 | 0.01 / 0.52 / 1.27 | 0.02 / 0.99 / 1.50 | 11.4 | 0.504 | 0.057 |

What the tables say:
- **Placing the faces is the gain:** 0.84 to 0.97 or 0.98, distance to truth 1.2 mm median to 0.0 or 0.5.
- **Pressing the relief on top moves little, in both directions.** With depth, impression and shade_all the
  surface's 95% distance to truth gets worse on most runs (for example 0.50 to 0.59..0.85: the invented part),
  and the truth's 95% distance to the surface gets better on most (for example 1.42 to 0.86..1.07: the grooves
  and the stud now exist). Overlap against the flat-cut model: shade 0 to +0.006; depth -0.002 to +0.005;
  impression worse on seven of eight (-0.002 to -0.005; it invents 0.2 to 0.4 mm on the plain faces).
- Even from the true box and with the slider set from truth, the best route reaches 0.993 where the true relief
  reaches 0.996, and the height error stays at 0.49 to 0.55 of 0.64 mm.
- The slider that fits truth best: depth 2.05 to 4.88, shade 14 to 52, shade_all 11 to 27 from look to look.
  No fixed number serves.

## Paint read as carving: cups with a smooth wall (`run_cup.py`, `tiles_check.py`)

Cylinder unroll of the cup's outside wall from `hull_noisy`. The wall is smooth, so every relief a route gives
is invented. Sliders are the matching relief_block run's (set from its truth). The ceramic look has a belt
drawn by shading alone, 0.04 mm rms if it were real (under 0.2 mm peak, not in the truth mesh); those rows
count the whole wall.

The wall itself first (this part is a gain, on all seven runs):

| case | wall found inside the carve, mm | radius before / after / true | to truth, median mm: before / after | from truth, median: before / after |
|---|---|---|---|---|
| cup textured clean | 0.46 | 38.45 / 37.99 / 38.0 | 0.43 / 0.12 | 0.60 / 0.31 |
| cup textured turntable (my render) | 0.42 | 38.42 / 38.01 / 38.0 | 0.42 / 0.12 | 0.58 / 0.30 |
| cup logo phone | 0.50 | 38.42 / 37.92 / 38.0 | 0.41 / 0.10 | 0.57 / 0.26 |
| cup ceramic phone | 0.40 | 38.45 / 38.05 / 38.0 | 0.43 / 0.15 | 0.59 / 0.32 |
| cup ceramic turntable | 0.57 | 38.41 / 37.84 / 38.0 | 0.40 / 0.10 | 0.58 / 0.28 |
| cup ceramic turntable, matte (my render) | 0.55 | 38.41 / 37.86 / 38.0 | 0.40 / 0.10 | 0.58 / 0.28 |
| cup ceramic turntable clean, matte (my render) | 0.44 | 38.43 / 37.99 / 38.0 | 0.41 / 0.12 | 0.59 / 0.30 |

(The finer mesh alone does not give this: 0.43 and 0.60 stay 0.43 and 0.60 without the move. The cup's 95% and
99% distances, 13 and 25 mm, are the inside, which an outline carve leaves filled; not this track's subject.)

Invented relief on the smooth wall, rms mm (99% of cells below):

| case | depth | depth_tiles | impression | shade_all | shade (gated) | ps | ps by rows |
|---|---|---|---|---|---|---|---|
| cup textured clean | 0.021 (0.094) | 0.276 (0.756) | 0.387 (1.750) | 0.130 (0.314) | 0.041 (0.206) | | |
| cup textured turntable | 0.019 (0.073) | not run | 0.220 (0.837) | 0.182 (0.437) | 0.056 (0.276) | 0.159 (0.466) | 0.080 (0.220) |
| cup logo phone | 0.021 (0.088) | 0.227 (0.797) | 0.374 (1.573) | 0.024 (0.059) | 0.017 (0.093) | | |
| cup ceramic phone | 0.201 (1.101) | 0.285 (0.992) | 0.398 | 0.038 (0.112) | 0.000 | | |
| cup ceramic turntable | 0.100 | not run | 0.369 | 0.059 | 0.002 | 0.133 | 0.032 |

- **depth on the whole wall** invents 0.02 mm on paint (it is nearly blind at this scale, which is also why it
  misses the mug's emboss) and 0.10 to 0.20 mm on glaze with highlights.
- **depth_tiles**, the route that does read the mug, invents 0.23 to 0.29 mm rms on every smooth wall. It must:
  each window is brought to one spread, so a window with nothing in it is blown up to the same size as one with
  relief. The model's own spread in a window does not tell the two apart either (windows on the block's relief
  faces 0.06 to 0.36 in its units, on plain faces 0.04 to 0.30, on smooth cup walls 0.04 to 0.36).
- **impression** (depth plus half shade, each brought to one spread first) is the worst: 0.22 to 0.40 mm.
- **shade_all** reads paint grain as wrinkles: 0.13 to 0.18 mm on the textured cup, 0.02 to 0.06 on pale looks.
- **gated shade** invents least (0.00 to 0.06 mm) and is the only route that left a plain face plain.
- Pressed in, depth and shade_all leave the cup's score where it was (median to truth 0.10..0.15 before and
  after); impression makes the truth's median distance to the surface worse by up to 0.20 mm.

## Photometric stereo from the turning light (`wrap.relief_ps`)

The bench's "turntable" capture holds the lamp still while the object turns, as the owner's page turned by hand
does. Test object: the ceramic cup's belt. The bench's ceramic look has a glaze and a highlight; to see the
method without them I rendered the same cup matte (`render_matte_belt.py`: it swaps the look's shine off
in-process, writes only to WORK, edits nothing in `bench/`), once with clean frames and once with the phone's
blur and noise. Truth: the belt's formula, read on the true wall. Belt 0.04 mm rms on the chart.

| frames | chart, cameras, lamp | belt: correlation | recovered / true size | rms off the belt, mm (invented) |
|---|---|---|---|---|
| clean, matte | EXACT cylinder, TRUE cameras, TRUE lamp (upper bound) | +0.90 | 1.14 | 0.011 |
| clean, matte | hull as carved, TRUE cameras | -0.2 to -0.36 | | |
| clean, matte | hull, wall moved by the sweep, noisy cameras, lamp fitted (fair) | +0.54 | 0.97 | 0.032 |
| same, slopes along the rows only | | +0.44 | 0.76 | 0.010 |
| phone, matte | same fair set-up | -0.01 | -0.03 | 0.103 |
| same, slopes along the rows only | | +0.13 | 0.26 | 0.027 |
| phone, glazed (bench case) | same fair set-up | -0.27 | -0.79 | 0.133 |
| same, slopes along the rows only | | +0.11 | 0.24 | 0.032 |

- The lamp's compass from the model's own coarse shading: 0.4 degrees off truth on clean frames, 9.5 to 12.8 on
  phone frames, 6 to 12 on the block. Its height is not identifiable from a wall and is assumed.
- It works only when the skin is placed right: on the carve as it is (0.45 mm too fat) the picture slides over
  the skin with the view angle, which is tied to the lamp angle, and the answer turns negative. With the wall
  moved by the sweep it recovers a 0.04 mm rms belt at the right size from clean frames
  (`pictures/cup_belt_clean_ps.jpg`: rows 3 and 4 against the truth in row 2).
- With the phone's blur and noise (0.5 px camera noise, frames of different sharpness) it recovers nothing.
  The depth and shade routes do not see this belt's height either (correlation -0.06 to +0.20): the shade map
  shows the belt's stripes, but as a picture of them, not as their height.
- An earlier version of the frame filter compared each frame's contrast with the best tenth; under a turning
  lamp contrast follows the lamp, so it threw out nearly every frame. It now compares with the middle frame.
  The three turntable blocks, four turntable cups and the mug were run again after that fix; the true-box
  ceramic turntable run was not, and its ps rows are left out.

## The real mug (`run_mug.py`, `mug_table.py`): no truth

Cases `mug_A` and `mug_B` of the mug track: disjoint halves of the video, 72 frames each, the page pipeline's
cameras. One chart for both halves: half A's outline model, axis from the mug track, heights 12 to 92 mm, the
handle's 90 degrees left out, 1391 x 399 cells. The sweep puts the wall 0.19 mm inside the outline model (a
shallow minimum). Per-frame shifts 0.68 mm (A) and 0.44 mm (B) median; 13 and 14 frames a spot. Lamp fitted 76
and 74 degrees round from the camera (the mug track measured 55 to 96), a lot of light from all round.

The embossed band reaches up to about 67 mm. Zones: embossed 16 to 62 mm, plain 72 to 88 mm. A map's agreement
between the halves is only worth something if it is tied to the place, so the same correlation is given with
half B slid 15 mm sideways.

| route | embossed: A to B | same, B slid 15 mm | plain: A to B | same, B slid | rms plain / embossed |
|---|---|---|---|---|---|
| depth (whole wall) | +0.76 | +0.50 | +0.92 | +0.87 | 1.88 |
| depth in 40 mm windows, contrast not raised | +0.75 | +0.32 | +0.71 | +0.40 | 0.67 |
| depth_tiles, 32 mm | +0.77 | +0.13 | +0.76 | +0.62 | 0.28 |
| depth_tiles, 40 mm | +0.84 | +0.12 | +0.85 | +0.76 | 0.30 |
| depth_tiles, 50 mm | +0.87 | +0.11 | +0.75 | +0.56 | 0.28 |
| depth_tiles (the three averaged) | +0.86 | +0.12 | +0.85 | +0.75 | 0.25 |
| impression | +0.76 | +0.50 | +0.92 | +0.87 | 1.88 |
| shade (gated) | +0.71 | +0.02 | -0.03 | +0.03 | 0.02 |
| shade_all | +0.92 | +0.14 | +0.83 | +0.24 | 0.61 |
| ps | +0.37 | +0.04 | +0.26 | +0.04 | 0.71 |
| ps by rows | +0.53 | +0.04 | +0.13 | -0.00 | 0.72 |

- **depth on the whole wall is blind to the pattern.** Its agreement survives sliding (+0.50, +0.87): it is the
  same broad rows in both halves, nothing tied to the place. By eye it shows the band's top edge and nothing else
  (`pictures/mug_A_wall.jpg`, second row). This is why "run the Impression tool on the unrolled wall" does not
  work as it stands: the tool is fed a picture of one small thing; the wall is 280 by 80 mm of faint relief.
- **depth_tiles reads it.** Dotted diamond borders, eight-petal stars and bead rows come out as raised shapes,
  the same in both halves (+0.86, gone when slid), and the plain wall above is left at a quarter of the band's
  size, with a step along the band's top (`pictures/mug_A_wall.jpg` third row, `mug_A_close.jpg`,
  `mug_B_wall.jpg`). It is patchy: some windows stay soft, bead rows come and go, the stars differ in strength.
  What is left on the plain wall is level rows of the route's own making (they survive sliding: +0.75).
  Whether the shapes have the right heights nobody can say without truth; on the block the same route gets
  places right and heights only roughly (above).
- **shade_all** repeats best (+0.92) and is the pattern's light and shade turned into wrinkles: readable as the
  pattern, busier than the depth reading, and it wrinkles the plain wall at 0.6 of the band's size (glaze runs).
- **gated shade** gives nearly nothing on this mug, but what it gives is tied to the place (+0.71, +0.02 slid)
  and it leaves the plain wall exactly flat (0.02).
- **ps**: a noisy trace of the diamonds' lines and beads (`pictures/mug_A_ps.jpg`); the halves agree +0.37
  (+0.53 by rows), tied to the place. The part that repeats is 0.16 mm rms (by rows) to 0.30 mm; the lowest 15
  mm have too few lit frames. Depth_tiles and ps do not agree with each other (+0.07 and +0.11), so ps cannot
  size the depth reading here.
- The agreement of two halves shows a route reads the same thing twice from different frames. Both halves see
  the same light and shade on the same pattern, so it does not show the thing read is height.

## How the size could be set

- **A slider**, as the Impression tool has. Needed in any case: the best slider moved by a factor of two from
  look to look on the block.
- **Photometric stereo** answers in mm when it works (0.97 of the true size on clean frames). On phone frames it
  does not work, so not yet.
- **The band's outline at the silhouette.** Where the wall is seen edge-on, relief of a few tenths of a mm is
  half a pixel to a pixel at 0.4 mm a pixel. Not run here.
- **The step between zones:** the sweep for the true skin, run for the embossed zone and the plain zone apart,
  would give how far the band stands proud on average. Not run; the mug's sweep curve is shallow (spread 1.30
  at the best offset against 1.33 a quarter mm either side), so it may not resolve it.

## What the app would need from the user

- **For the unrolled picture and the placing of the skin: nothing new.** The same video. Some paint, print or
  grain on the object helps; a bare plain face cannot be placed.
- **For relief: a switch and a depth slider per region** ("this band is embossed, this deep"), because no route
  can tell paint or glaze from relief, none knows the size, and the one that reads the mug invents a quarter
  of a mm on a smooth wall. A lit preview of the unrolled wall (as in the pictures here) is what to show.
- **For photometric stereo: a lamp that stands still while the page turns, a matte object, sharp frames.** Not
  worth asking for yet; it failed on phone-like frames.
- Nothing here needs a GPU: the depth model on 32 to 50 mm windows is about 150 runs of the small network for
  the mug's wall, a few minutes on two cores.

## Which route

- For the base shape: the sweep for the true skin (flat faces, cylinder wall). Worth taking further on its own.
- For relief a person switches on: depth in small windows for faint all-over relief like the mug's; depth on the
  whole face, or the gated shading, for a few bold features on a flat face like the block's. The mix the
  Impression tool uses (depth plus half shade) was the worst at inventing relief here and is not the one to
  copy onto a wrapped chart as it stands.
- Photometric stereo: not on phone video yet.
- A mix worth trying next, not run: depth in windows for the shapes, kept only where the gated shading finds
  edges tied to the place (it was exactly flat on every plain wall here).

## Not run

- The bench has no case with shallow rounded relief in the truth mesh: the block's relief is 1 to 2 mm steps
  with upright walls, and the ceramic belt is drawn by shading alone. So the mug's kind of relief was never
  scored against truth by the depth routes.
- depth_tiles on the block: checked on four runs (textured clean, ceramic, logo and wood phone) from the saved
  flat pictures, on the chart only; not on the plain or turntable blocks, and not pressed and scored with
  `score.py`.
- cup plain phone and cup wood phone controls; cups from the exact cylinder with the final code.
- The real mug's relief was not pressed into a mesh: there is nothing to score it against, and the size is not
  known.
- An atlas for a general shape; the handle and the rim of the mug; the inside.
- Size from the silhouette or from the step between zones; the mix of windows and gated shading.
- Other real objects: there is one real scan.
- Median blending was run only for the depth route, and not pressed or taken further, though it earned a
  second look: see the line under the relief table.
- The carves used are the bench's `hull_noisy` (noisy outlines, noisy cameras), not the app's own carve.

## Commands

```
cd prototypes/scan-depth/methods/wrap
python3 run_block.py relief_block__textured__clean            # fair start; add start=box for the upper bound
python3 run_block.py relief_block__plain__turntable data=WORK/data   # a case rendered into another folder
python3 run_cup.py cup__textured__clean slider_depth=2.44 slider_impression=0.386 slider_shade_all=13.1 slider_shade=31.7
python3 tiles_check.py relief_block__textured__clean__hull cup__textured__clean__hull
python3 run_mug.py ; python3 mug_table.py
python3 table.py block ; python3 table.py cup
python3 sheet.py WORK/block/relief_block__textured__clean__hull out.jpg faces=top,side-b,side+b routes=depth,impression,shade_all,shade
python3 sheet_wall.py WORK/cup/cup__ceramic__turntable_clean_matte__hull out.jpg routes=belt,ps,ps_rows
SCAN_DEPTH_DATA=WORK/data_matte python3 render_matte_belt.py cup turntable_clean    # then carve hull_noisy as bench/baseline.py does
```
Threads from `WRAP_THREADS` (2). One block run takes about 9 minutes, a cup 5, the mug 8, on two cores.
The depth model is the app's own file (`app/public/models/`, Depth Anything V2 Small, Apache 2.0); OpenVINO
(Apache 2.0), OpenCV, numpy and scipy are what the other tracks already use.
