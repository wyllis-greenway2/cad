# Stereo track: running notes

Multi-view stereo with the page's cameras, no neural network. Code in this folder, big files under
`DATA/stereo/`. All numbers are from `bench/score.py`. Columns as in BENCH.md:
overlap | cavity recall | false carve | extra | to truth median / 95% / 99% | from truth median / 95% / 99%.

**Inputs every run here uses:** the frames, K and the lens, one set of cameras (true or noisy, said per row) and the
bench's outline hull for those cameras (`hull.npz` for true cameras, `hull_noisy.npz` for noisy ones). The hull is
carved from the TRUE outlines, exactly like the baseline it is compared with. So the tables say what stereo adds
to a perfect cutout, not what a whole scan would give.

## Log

### 1. First version (06:10 to 06:20 UTC)
- `sweep.py`: per frame, plane sweep against its 6 nearest frames. Two plane families, facing the camera and level
  with the page, 1 mm apart. NCC over a 7 x 7 window, counted only over pixels on the hull's picture. Score of a
  plane = mean of the best 3 neighbours. Search between the hull's near and far side on each ray.
- `fuse.py`: keep a depth when 2 of 8 neighbours measured the same point within 1.5 mm; average cut-off signed
  distances (3 mm) on the hull's 1 mm grid; result = min(hull, that average) where 3 or more views have a say.
- Depth maps alone, cup textured clean, true cameras, NCC over 0.5: frame 0 covers 97% of the object with median
  error 0.17 mm (3% over 2 mm); frame 60 (high ring, looks into the cup) 90%, 0.57 mm, 13% over 2 mm.
- cup textured clean, true cameras: **0.867 | 0.98 | 0.074 | 0.068 | 0.21 / 2.28 / 6.25 | 0.20 / 0.66 / 1.52**
  (outline hull: 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00).
- pocket_box textured clean, true cameras: 0.972 | 0.96 | 0.017 | 0.011 | 0.14 / 0.54 / 1.16 | 0.15 / 0.68 / 2.84
  (hull 0.781).
- Picture `pictures/cup_first.png`: the hollow is there. Two faults: lumps up to 20 mm high left standing on the
  cup's floor, and the inside wall cut about 0.3 mm too thin.
- Cause of the lumps (`pictures/cup_view60.png`): the inside of the cup is dark, its speckle falls under 1.5 grey
  levels in a 7 pixel window, so those pixels get no depth and nothing carves the rays through them.
- Time: 4.5 s a frame, about 6 minutes a case with the machine shared.

### 2. Refine pass along the first model's surface (`refine.py`)
- Idea: warp neighbours through the model's own depth map moved by -3..+3 mm, so the window follows the slant.
- cup textured clean true: first 0.867, one pass 0.864 | 0.97 | 0.069 | 0.078 | 0.21 / 3.44 / 7.65, two passes 0.852.
- The wall gets a little better (false carve 0.074 to 0.066) but the floor lumps grow, because a pixel whose best
  offset sits at the end of the range is dropped. Net loss. Not used for now.

### 3. Coarser sizes for dark and plain patches (`sweep.depth_map_pyramid`)
- Where the full-size match is under 0.5 or the window is flat, take the match from frames 2 times smaller
  (2 mm plane steps), then 4 times smaller (4 mm steps). Same 7 pixel window, so 14 and 28 pixels of the frame.
- cup textured clean true: **0.900 | 0.99 | 0.079 | 0.024 | 0.20 / 0.47 / 0.87 | 0.20 / 0.47 / 0.74**.
  The floor lumps are gone (extra 0.068 to 0.024, to-truth 95% 2.28 to 0.47 mm). Kept as the default.
- pocket_box: no change (0.971), as expected: it had no dark holes in its depth maps.
- Time: 8 to 10 s a frame with the machine loaded (load average 14 to 16 on 4 cores), about 10 minutes a case.

### 4. Fewer reference frames (`try_stride.py`, cup textured clean true, saved depth maps blanked)
- every frame 0.900; every second 0.819 (extra 0.130, to-truth 95% 5.19); every third 0.528.
- So the 72 frames are not spare: the hollow is seen well by few frames, and a depth needs 2 neighbours to confirm it
  and a grid point 3 views to carve it. Not tuned further.

### 5. Camera correction from the outlines (`cams.outline_shifts`, `try_cams.py`): FAILED as a camera fix
- Per view, the shift that puts the hull's picture on the view's own cutout; camera turned by it; hull carved
  again (2 mm grid in between, 1 mm at the end); 3 rounds. cup textured clean, noisy cameras.
- Error of truth corners against the true cameras, pixels, median / 95%: start 0.63 / 2.07, round 0 0.69 / 1.34,
  round 1 0.75 / 2.07, round 2 0.79 / 2.72. It fixes outliers in the first round, then drifts.
- Yet the hull carved with the drifted cameras (2% of views may disagree) is as good as the true-camera hull:
  false carve 0.020, extra 3.111 (true cameras 0.025 / 3.061; noisy 8%: 0.002 / 3.172; noisy strict 0.089 / 3.050).
  So it makes the outlines agree with each other without bringing the cameras nearer to the truth. Good enough for
  the outline carve, no use for stereo. Took 5 minutes on one thread. Not used further.

### 6. Fusion settings (`try_fuse.py`, saved depth maps, textured clean, true cameras)
| case | setting | overlap | cavity recall | false carve | extra | to truth | from truth |
|---|---|---|---|---|---|---|---|
| cup | mean, smoothing 0.6 (sections 1 to 3) | 0.900 | 0.99 | 0.079 | 0.024 | 0.20 / 0.47 / 0.87 | 0.20 / 0.47 / 0.74 |
| cup | median | 0.908 | 0.99 | 0.070 | 0.024 | 0.18 / 0.43 / 0.84 | 0.18 / 0.44 / 0.72 |
| cup | **median, no smoothing** | 0.919 | 0.99 | 0.055 | 0.028 | 0.14 / 0.46 / 1.01 | 0.14 / 0.45 / 0.75 |
| cup | median, cut-off 2 mm | 0.910 | 0.99 | 0.069 | 0.024 | 0.17 / 0.43 / 0.76 | 0.17 / 0.43 / 0.70 |
| cup | median, 5 views to carve | 0.905 | 0.99 | 0.069 | 0.028 | 0.18 / 0.45 / 1.03 | 0.18 / 0.45 / 0.81 |
| cup | median, depths not confirmed by neighbours | 0.900 | 0.99 | 0.083 | 0.019 | 0.20 / 0.48 / 0.96 | 0.20 / 0.48 / 0.78 |
| block | mean, smoothing 0.6 | 0.988 | 1.00 | 0.012 | 0.000 | 0.09 / 0.40 / 0.56 | 0.10 / 0.50 / 0.70 |
| block | median | 0.991 | 1.00 | 0.009 | 0.000 | 0.08 / 0.37 / 0.56 | 0.09 / 0.50 / 0.70 |
| block | **median, no smoothing** | 0.995 | 1.00 | 0.005 | 0.000 | 0.04 / 0.32 / 0.48 | 0.05 / 0.40 / 0.60 |
- Why median: a depth that is wrongly too deep votes "free" at full strength, one that is wrongly too near hides
  the point and says nothing, so a mean leans towards cutting. The gain is small on clean frames.
- Smoothing the field (sigma 0.6 mm) was costing thin walls and edges. Off from here on.
- Default from here on: median, no smoothing, cut-off 3 mm, 3 views, confirmed depths.

### 7. Camera correction from texture
What the noisy cameras' error looks like on the cup (truth corners, pixels, median / 95%; measured with the truth):
as given 0.63 / 2.07; after the best single shift per view 0.29 / 1.04; after the best shift plus a term that
grows with height 0.19 / 0.48. The shift is 0.42 px at the page and 1.04 px at 90 mm height. So the error is not
a plain picture shift: the page finder pins the page, and a camera placed a few mm off then sees points above the
page shifted in proportion to their height.

a) `cams.photo_shifts`: one shift per view from pairwise picture alignment through the first model, least squares
   over all pairs. cup: 0.63 / 2.07, then 0.64 / 1.45, 0.83 / 1.74, 1.03 / 2.05 over three rounds. FAILED: it fixes
   the worst frames and then the whole ring wanders, because pairs only tie neighbours to each other.
b) `cams.photo_adjust`: per view a turn and a sideways move (4 numbers), all views solved together from the grey
   differences through the first model, with the page as a hold (five page marks may shift about 0.5 px).
   cup, 3 rounds: 0.63 / 2.07, then 0.51 / 1.84, 0.55 / 1.78, 0.63 / 1.83. The grey difference between
   neighbours falls steadily (2.49, 2.10, 1.87), so the cameras agree better with each other, but they do not come
   nearer to the truth after the first round. Earlier variants (hold at the page's middle only): best 0.39 / 1.62.
   Not understood; candidates: the first model is not updated between rounds, and a view's own shift is taken as
   equal in the neighbour's picture.
c) End to end on cup textured clean (`run_fixed.py`: correct cameras with b, carve the hull again with 2% of views
   allowed to disagree, sweep and fuse again; all with median fusion, no smoothing, no fill):
   | cameras | overlap | cavity recall | false carve | extra | to truth | from truth |
   |---|---|---|---|---|---|---|
   | true | 0.919 | 0.99 | 0.055 | 0.028 | 0.14 / 0.46 / 1.01 | 0.14 / 0.45 / 0.75 |
   | noisy | 0.870 | 0.99 | 0.092 | 0.044 | 0.22 / 0.95 / 2.77 | 0.21 / 0.72 / 1.13 |
   | noisy, corrected from texture | 0.872 | 0.99 | 0.108 | 0.023 | 0.19 / 0.87 / 1.28 | 0.18 / 0.80 / 1.13 |
   The hull carved with the corrected cameras is as good as the true-camera hull (false carve 0.027, extra 3.072).
   But the stereo result hardly moves (0.870 to 0.872; less extra, more false carve). **Not worth 15 more minutes
   a case. Not run on other shapes.**
   Likely reason: stereo between close neighbours cannot tell a camera's sideways error from depth. The first
   model has already swallowed part of the error as a depth change, so "agree through the model" has little left
   to correct. A real fix needs points followed over many frames (wide angles) solved together with the cameras.

### 8. Fill for unjudged parts of a hollow (`fuse.relax`)
- The middle of a deep cup's floor is seen by no camera (65 degrees down, 84 mm deep, 34 mm inner radius), so a
  lump stays there whatever the matching does (`pictures/textured_true_hollows.png`, mug).
- Fill: grid points deep inside the hull (3 mm or more) that fewer than 3 views could judge are set to the mean of
  their neighbours, repeated 300 times, all other points held. The lump is closed by a smooth skin.
- mug textured clean true: 0.918 | 0.99 | 0.054 | 0.030 | 0.14 / 0.49 / 1.15 without, 0.923 | 0.99 | 0.054 | 0.024 |
  0.14 / 0.46 / 0.91 with. cup noisy: 0.870 (extra 0.044, to-truth 99% 2.77) to 0.879 (0.029, 1.15).
- Fill on the others (true cameras): cup 0.919 to 0.922, pocket_box 0.981 to 0.983 (from-truth 99% 2.39 to 1.53),
  block 0.995 and lump 0.988 unchanged. Kept as default.

### 9. Plain object, phone capture: the first try destroys the cup
- cup plain phone, noisy cameras, everything as above: **0.270 | 0.98 | 0.712 | 0.065 | 0.83 / 2.24 / 3.71 |
  1.42 / 27.38 / 32.13**. 71% of the true solid is carved away. Worse than useless (hull: 0.239 with nothing lost).
- Why (`try_lead.py`, single frames, true cameras): on the plain cup only 31 to 36% of the object gets a full-size
  match over 0.5, and of those 35 to 70% are more than 2 mm wrong. Smooth shading plus phone noise matches about
  equally well at every depth, so the best plane is a matter of chance, often deep inside, and two of eight
  neighbours agree with it by chance often enough.
- How far the best plane leads over planes more than 3 mm away helps only a little: with a lead over 0.2 still a
  third of the depths are over 2 mm off.
- Fix tried next: the careful choice in `sweep.pick` (MARGIN): walking away from the camera, take the first peak
  within 0.15 of the best score, and count the first plane inside the hull as a peak. Where no deeper plane is
  clearly better, the depth stays at the hull and nothing is carved.
- With the careful choice (median, no smoothing, fill):
  cup plain phone noisy **0.477 | 0.92 | 0.398 | 0.263 | 0.69 / 4.29 / 6.54 | 0.88 / 6.91 / 8.76**;
  cup textured clean true 0.920 | 0.99 | 0.054 | 0.028 | 0.14 / 0.47 / 0.97 | 0.14 / 0.46 / 0.76 (was 0.922: no loss).
- Picture `pictures/cup_plain_m.png`: the hollow of the plain cup IS found and its floor sits at the right height
  (cavity recall 0.92), so shading and the shadow edge do carry depth. But the walls are ragged, with holes through
  them (40% of the solid lost). Still not usable; next: find out which depths to trust (`try_conf.py`).

### 10. Which depths to trust on a plain object? None of the cues work (`try_conf.py`)
cup plain phone, noisy cameras, depths with score over 0.5, against the true depth (24 frames):
| size the match came from | within 1.5 mm | too deep by over 2 mm | too near by over 2 mm |
|---|---|---|---|
| full | 0.39 | 0.24 | 0.28 |
| 1/2 | 0.25 | 0.36 | 0.33 |
| 1/4 | 0.17 | 0.50 | 0.29 |
- "Too near" is mostly harmless here (the depth stayed at the hull's cap). "Too deep" carves true material.
- Score, lead over far planes and the width of the peak do not separate good from bad. The narrowest peaks at size
  1/4 (width 2 to 4 mm) are the worst: 91% too deep. A sharp, repeatable match at the wrong depth is what a
  highlight gives (the bench's "plain" surface has a highlight that follows the camera; on a bulging wall its
  image lies behind the surface), and neighbours confirm it because for them it is a steady point in space.
  Not proven to be the highlight; it fits.

### 11. Letting the hull speak where nothing was measured (`fuse.vote`, REACH and HULL_WEIGHT)
- A pixel on the hull without a trusted depth votes "the surface is where the outline put it" for grid points up to
  REACH behind the hull's surface, with weight HULL_WEIGHT against 1 for a measured depth (weighted median).
- Noisy cameras, depth maps with the careful choice:
  | case | setting | overlap | cavity recall | false carve | extra | to truth | from truth |
  |---|---|---|---|---|---|---|---|
  | cup plain phone | hull silent | 0.477 | 0.92 | 0.398 | 0.263 | 0.69 / 4.29 / 6.54 | 0.88 / 6.91 / 8.76 |
  | cup plain phone | 3 mm, weight 1 | 0.521 | 0.90 | 0.284 | 0.373 | 0.69 / 14.09 / 25.40 | 0.49 / 4.08 / 6.54 |
  | cup plain phone | 6 mm, weight 1 | 0.529 | 0.82 | 0.146 | 0.615 | 0.57 / 14.35 / 25.46 | 0.47 / 4.35 / 5.75 |
  | cup plain phone | 6 mm, weight 0.15 | 0.513 | 0.92 | 0.335 | 0.296 | 0.59 / 4.72 / 7.44 | 0.66 / 6.53 / 8.09 |
  | cup plain phone | **6 mm, weight 0.3** | 0.537 | 0.90 | 0.264 | 0.370 | 0.70 / 15.86 / 27.19 | 0.56 / 5.49 / 7.21 |
  | cup plain phone | 6 mm, weight 0.5 | 0.539 | 0.87 | 0.210 | 0.464 | 0.59 / 15.54 / 25.86 | 0.51 / 4.39 / 6.85 |
  | cup textured clean | hull silent | 0.889 | 0.99 | 0.067 | 0.049 | 0.18 / 0.84 / 1.35 | 0.17 / 0.74 / 1.17 |
  | cup textured clean | 3 mm, weight 1 | 0.897 | 0.98 | 0.045 | 0.065 | 0.18 / 0.90 / 1.66 | 0.17 / 0.75 / 1.20 |
  | cup textured clean | 6 mm, weight 1 | 0.891 | 0.98 | 0.038 | 0.079 | 0.18 / 1.01 / 2.53 | 0.17 / 0.78 / 1.34 |
  | cup textured clean | **6 mm, weight 0.3** | 0.896 | 0.98 | 0.055 | 0.055 | 0.16 / 0.87 / 1.45 | 0.16 / 0.75 / 1.20 |
- On the plain cup it only trades lost wall for a lid left over the opening (to-truth 95% 15 mm). No setting makes
  the plain cup usable. On the textured cup it helps a little. Default: 6 mm, weight 0.3.
- (The careful choice alone moved the textured cup with noisy cameras from 0.879 to 0.889, false carve 0.096 to 0.067.)

### 12. A gate: is there enough texture?
- `run.py` writes `full_size_match_share`: the share of the hull's picture that got a match over 0.7 at full size.
  cup textured clean 0.608, cup plain phone 0.135. Below TEXTURE_ENOUGH the honest answer is "keep the outline
  hull". Threshold set after seeing all cases (section 13).

- After all cases: textured 0.43 to 0.92 (lowest: cup textured phone with noisy cameras), plain and glossy 0.09 to
  0.26. TEXTURE_ENOUGH = 0.33. The gap is thin at the phone end, and the share drops with worse cameras (the same
  cup: 0.60 with true cameras, 0.43 with noisy ones). Two textured phone cases are not enough to trust this gate.

### 13. Final runs (2027-01-01, finished 10:10 UTC)
Settings: sweep with 6 neighbours, best 3, window 7, planes 1 mm, sizes 1, 1/2, 1/4, careful choice 0.15; fusion
with confirmed depths (2 of 8 neighbours within 1.5 mm), weighted median, cut-off 3 mm, 3 views, hull speaks 6 mm
at weight 0.3, fill, no smoothing. "noisy" rows: noisy cameras and the bench's hull_noisy. "true" rows: true cameras
and hull. Both hulls are carved from the TRUE outlines, like the baseline beside them.
The "true" rows of textured clean reuse the depth maps made before the careful choice (MARGIN = 0); on the cup the
two gave 0.922 and 0.920 with the fusion of that time. All other rows use the careful choice.

Each cell group: overlap | to truth median / 95% mm | cavity recall | false carve. Outline = hull (true) or
hull_noisy (noisy). Match share: section 12 (under 0.33 = too plain, stereo should not be used).

| case | cameras | outline: overlap | to truth | cavity recall | false carve | stereo: overlap | to truth | cavity recall | false carve | match share |
|---|---|---|---|---|---|---|---|---|---|---|
| block__textured__clean | true | 0.938 | 0.11 / 4.32 | 0.02 | 0.003 | 0.995 | 0.04 / 0.31 | 1.00 | 0.005 |  |
| block__textured__clean | noisy | 0.856 | 1.15 / 5.70 | 0.00 | 0.001 | 0.993 | 0.06 / 0.33 | 1.00 | 0.006 | 0.846 |
| cylinder__textured__clean | true | 0.958 | 0.10 / 3.54 | 0.02 | 0.007 | 0.988 | 0.12 / 0.31 | 1.00 | 0.012 |  |
| cylinder__textured__clean | noisy | 0.933 | 0.32 / 4.45 | 0.00 | 0.001 | 0.991 | 0.07 / 0.30 | 1.00 | 0.005 | 0.828 |
| cup__textured__clean | true | 0.240 | 0.09 / 12.84 | 0.00 | 0.025 | 0.922 | 0.14 / 0.45 | 0.99 | 0.055 |  |
| cup__textured__clean | noisy | 0.239 | 0.43 / 13.44 | 0.00 | 0.002 | 0.896 | 0.16 / 0.87 | 0.98 | 0.055 | 0.608 |
| mug__textured__clean | true | 0.267 | 0.09 / 10.79 | 0.00 | 0.022 | 0.924 | 0.14 / 0.45 | 0.99 | 0.053 |  |
| mug__textured__clean | noisy | 0.263 | 0.45 / 11.37 | 0.00 | 0.003 | 0.898 | 0.16 / 0.86 | 0.98 | 0.050 | 0.604 |
| bowl__textured__clean | true | 0.213 | 0.10 / 32.00 | 0.00 | 0.016 | 0.948 | 0.07 / 0.36 | 1.00 | 0.041 |  |
| bowl__textured__clean | noisy | 0.203 | 0.57 / 32.68 | 0.00 | 0.004 | 0.903 | 0.12 / 0.77 | 0.99 | 0.020 | 0.836 |
| bracket__textured__clean | true | 0.823 | 0.18 / 6.45 | 0.01 | 0.006 | 0.988 | 0.04 / 0.36 | 1.00 | 0.011 |  |
| bracket__textured__clean | noisy | 0.658 | 0.72 / 10.59 | 0.00 | 0.003 | 0.975 | 0.07 / 0.37 | 1.00 | 0.014 | 0.859 |
| plate_hole__textured__clean | true | 0.817 | 0.14 / 5.34 | 0.02 | 0.006 | 0.988 | 0.02 / 0.31 | 0.99 | 0.010 |  |
| plate_hole__textured__clean | noisy | 0.746 | 0.51 / 6.97 | 0.00 | 0.003 | 0.986 | 0.03 / 0.36 | 0.99 | 0.006 | 0.916 |
| pocket_box__textured__clean | true | 0.781 | 0.09 / 5.14 | 0.00 | 0.003 | 0.983 | 0.07 / 0.51 | 0.97 | 0.008 |  |
| pocket_box__textured__clean | noisy | 0.710 | 1.31 / 6.78 | 0.00 | 0.001 | 0.967 | 0.11 / 0.62 | 0.95 | 0.013 | 0.809 |
| relief_block__textured__clean | true | 0.922 | 0.15 / 4.89 | 0.02 | 0.002 | 0.988 | 0.06 / 0.46 | 0.95 | 0.009 |  |
| relief_block__textured__clean | noisy | 0.844 | 1.18 / 6.79 | 0.00 | 0.001 | 0.987 | 0.09 / 0.43 | 0.95 | 0.006 | 0.847 |
| lump__textured__clean | true | 0.975 | 0.09 / 0.35 | 0.03 | 0.007 | 0.989 | 0.12 / 0.29 | 0.98 | 0.011 |  |
| lump__textured__clean | noisy | 0.957 | 0.18 / 1.62 | 0.00 | 0.000 | 0.984 | 0.16 / 0.44 | 0.98 | 0.013 | 0.817 |
| block__plain__phone | noisy | 0.854 | 1.16 / 5.78 | 0.00 | 0.001 | 0.784 | 1.24 / 6.96 | 0.20 | 0.127 | 0.113 |
| cylinder__plain__phone | noisy | 0.935 | 0.31 / 4.35 | 0.00 | 0.001 | 0.823 | 0.33 / 8.42 | 0.20 | 0.141 | 0.092 |
| cup__plain__phone | true | 0.240 | 0.09 / 12.99 | 0.00 | 0.024 | 0.557 | 0.54 / 11.20 | 0.90 | 0.265 | 0.138 |
| cup__plain__phone | noisy | 0.239 | 0.42 / 13.07 | 0.00 | 0.002 | 0.537 | 0.70 / 15.86 | 0.90 | 0.264 | 0.135 |
| mug__plain__phone | noisy | 0.263 | 0.45 / 10.93 | 0.00 | 0.003 | 0.542 | 0.76 / 15.27 | 0.87 | 0.236 | 0.188 |
| bowl__plain__phone | noisy | 0.203 | 0.61 / 32.58 | 0.00 | 0.004 | 0.551 | 0.94 / 26.83 | 0.87 | 0.135 | 0.176 |
| bracket__plain__phone | noisy | 0.658 | 0.68 / 10.51 | 0.00 | 0.003 | 0.641 | 1.07 / 8.29 | 0.66 | 0.236 | 0.14 |
| plate_hole__plain__phone | noisy | 0.744 | 0.49 / 7.08 | 0.00 | 0.004 | 0.868 | 0.25 / 5.57 | 0.67 | 0.043 | 0.15 |
| pocket_box__plain__phone | noisy | 0.711 | 1.28 / 6.77 | 0.00 | 0.001 | 0.756 | 1.06 / 5.96 | 0.90 | 0.181 | 0.169 |
| relief_block__plain__phone | noisy | 0.843 | 1.22 / 6.79 | 0.00 | 0.001 | 0.879 | 0.47 / 5.36 | 0.91 | 0.086 | 0.256 |
| lump__plain__phone | noisy | 0.955 | 0.19 / 1.57 | 0.00 | 0.000 | 0.907 | 0.70 / 6.90 | 0.51 | 0.076 | 0.206 |
| cup__textured__phone | true | 0.240 | 0.09 / 13.14 | 0.00 | 0.025 | 0.895 | 0.16 / 0.79 | 0.98 | 0.063 | 0.595 |
| cup__textured__phone | noisy | 0.239 | 0.41 / 12.69 | 0.00 | 0.002 | 0.873 | 0.22 / 1.10 | 0.97 | 0.046 | 0.43 |
| pocket_box__textured__phone | noisy | 0.712 | 1.26 / 6.79 | 0.00 | 0.001 | 0.970 | 0.12 / 0.85 | 0.95 | 0.011 | 0.581 |
| cup__plain__clean | true | 0.240 | 0.09 / 12.84 | 0.00 | 0.025 | 0.655 | 0.30 / 2.95 | 0.95 | 0.241 | 0.131 |
| cup__plain__clean | noisy | 0.239 | 0.42 / 13.07 | 0.00 | 0.003 | 0.606 | 0.51 / 4.05 | 0.94 | 0.260 | 0.12 |
| cup__glossy__clean | noisy | 0.239 | 0.41 / 13.46 | 0.00 | 0.002 | 0.604 | 0.47 / 4.09 | 0.94 | 0.259 | 0.117 |
| lump__glossy__clean | noisy | 0.956 | 0.18 / 1.55 | 0.00 | 0.000 | 0.884 | 0.55 / 8.87 | 0.68 | 0.104 | 0.249 |

Every row with all columns and the strict outline hull: the "Full table" at the end of this file.

Camera error doubled (`run_scaled.py 2`; turn and position error of the noisy cameras times 2, hull carved the
same way; truth corners then land 1.1 to 1.25 px off at the median, 2.9 to 4.2 px at 95%):
| case | error x0 (true) | x1 (bench's noisy) | x2 | outline hull at x2 |
|---|---|---|---|---|
| cup textured clean, overlap / false carve / to-truth 95% | 0.922 / 0.055 / 0.45 | 0.896 / 0.055 / 0.87 | 0.815 / 0.071 / 2.02 | 0.238 / 0.006 / 12.99 |
| pocket_box textured clean | 0.983 / 0.008 / 0.51 | 0.967 / 0.013 / 0.62 | 0.940 / 0.021 / 1.14 | 0.710 / 0.002 / 7.02 |
| block textured clean | 0.995 / 0.005 / 0.31 | 0.993 / 0.006 / 0.33 | 0.983 / 0.010 / 0.49 | 0.855 / 0.002 / 5.73 |

What the numbers say:
- **Textured, every one of the 10 shapes, true and noisy cameras: stereo beats the outline carve clearly.** Hollows
  go from 0.20 to 0.27 overlap to 0.90 (noisy) and 0.92 to 0.95 (true); pocket box 0.71 to 0.97; bracket 0.66 to
  0.975; plate hole 0.75 to 0.99. Cavity recall 0.95 to 1.00. Surface error at 95%: 4 to 33 mm down to 0.3 to 0.9 mm.
- Controls did not get worse in overlap or 95% distance (block 0.856 to 0.993, cylinder 0.933 to 0.991, noisy).
  With noisy cameras stereo also trims the swelling of the outline carve (median distance 1.15 to 0.06 on the block).
- Where it is worse than the outline carve: false carve. Noisy cameras: 0.000 to 0.004 for the swollen hull, 0.005
  to 0.055 for stereo (cup and mug worst: 4 mm walls on a 1 mm grid). With true cameras the smooth shapes lose a
  little at the median: lump 0.09 to 0.12 mm, cylinder 0.10 to 0.12 mm, cup and mug 0.09 to 0.14 mm.
- Phone capture with texture costs little: cup 0.896 to 0.873, pocket box 0.967 to 0.970 (noisy cameras).
- Camera error: graceful. Doubling the bench's error costs the cup 0.08 overlap, the pocket box 0.03, the block 0.01.
- **Plain and glossy: stereo fails, and on solid shapes it does harm.** Noisy cameras, plain phone: block 0.854 to
  0.784, cylinder 0.935 to 0.823, lump 0.955 to 0.907, bracket 0.658 to 0.641, with 8 to 24% of the solid carved
  away. Hollow shapes gain overlap (cup 0.24 to 0.54, bowl 0.20 to 0.55) only because the hull is so wrong there;
  they lose 14 to 26% of their solid and keep a lid. Not a usable model in any of the 10.
- It is the plain surface, not the phone noise or the cameras: the plain cup with clean frames and TRUE cameras
  still gives 0.655 with 24% false carve. Glossy is the same (cup 0.604, lump 0.884 from 0.956).
- Yet shading and the shadow edge do carry depth: on plain hollows cavity recall is 0.87 to 0.95 and the floor
  lands at the right height (`pictures/plain_phone_noisy_fails.png`). The signal is there; plain window matching
  cannot tell it from the wrong matches (section 10).

### 14. Not run, and known gaps
- No real video. No run with real cutouts: every hull here comes from the TRUE outlines. No run with the real
  page finder's cameras. K and the lens were exact.
- Plain phone with true cameras: cup only. Textured phone: cup and pocket box only. Plain clean: cup only.
  Glossy: cup and lump, clean, noisy cameras only. Camera error x2: cup, pocket box, block only.
- The texture-corrected cameras (section 7) were run end to end on the cup only, with an older fusion.
- `refine.py` was not tried again after the coarser sizes and the median came in.
- Fewer frames than 72 were only imitated by blanking depth maps (section 4), not rendered.
- The bench's renders have no light bouncing inside hollows (insides are darker and flatter than real ones) and the
  texture is an ideal 3D speckle. Real textured objects will match worse than this; real plain ones maybe better
  (dirt, scratches, print lines give texture) or worse.
- Nothing here was tuned on anything but cup, mug, block, pocket box and lump; the other five shapes were only run
  with the final settings. The settings were chosen while looking at the truth scores of those five.

### Reproduce
    cd prototypes/scan-depth/methods/stereo
    export STEREO_THREADS=1          # one thread a run; two runs side by side stay within 2 threads
    python3 batch.py noisy cup__textured__clean pocket_box__textured__clean block__textured__clean ...   # any cases
    DEPTH_TAG= python3 batch.py true cup__textured__clean ...     # the "true" textured rows (depth maps with MARGIN=0
                                                                  # exist only on this machine; without them use
                                                                  # MARGIN=0 DEPTH_TAG=_old python3 batch.py true ...)
    python3 batch.py true cup__plain__clean cup__plain__phone cup__textured__phone
    python3 more_cases.py cup__glossy__clean lump__glossy__clean cup__textured__phone pocket_box__textured__phone cup__plain__clean
    python3 run_scaled.py 2 cup__textured__clean pocket_box__textured__clean block__textured__clean
    python3 table_short.py textured__clean plain__phone textured__phone plain__clean glossy__clean
    python3 table.py textured__clean plain__phone textured__phone plain__clean glossy__clean
    python3 pictures.py pictures/textured_noisy_hollows.png noisy cup__textured__clean mug__textured__clean bowl__textured__clean
    python3 pictures.py pictures/textured_noisy_pockets.png noisy pocket_box__textured__clean bracket__textured__clean relief_block__textured__clean
    python3 pictures.py pictures/plain_phone_noisy_fails.png noisy cup__plain__phone block__plain__phone pocket_box__plain__phone
    python3 try_stride.py cup__textured__clean true ; python3 try_cams.py cup__textured__clean ; python3 try_photo.py cup__textured__clean 3
    DEPTH_TAG=_m python3 try_conf.py cup__plain__phone noisy ; python3 try_fuse.py noisy cup__plain__phone
`try_fuse.py` was edited between experiments and now holds only the last set of settings (section 11); the
earlier sets (sections 6 and 8) are in the notes only. `run_fixed.py` needs `result_stereo_noisy.npz` first.
A run takes 3 to 13 minutes a case depending on what else the machine does. Depth maps are kept in
`DATA/stereo/<case>/`, results in the case folder as `result_stereo_<cameras>.npz` and `.json`;
`result_stereo.npz` is the noisy-camera result.

### Full table
| case | run | overlap | cavity recall | false carve | extra | to truth mm | from truth mm | share |
|---|---|---|---|---|---|---|---|---|
| block__textured__clean | outline hull | 0.938 | 0.02 | 0.003 | 0.063 | 0.11 / 4.32 / 6.34 | 0.11 / 4.02 / 6.01 | |
| block__textured__clean | outline hull_noisy | 0.856 | 0.00 | 0.001 | 0.167 | 1.15 / 5.70 / 8.08 | 1.08 / 5.30 / 7.62 | |
| block__textured__clean | outline hull_noisy_strict | 0.934 | 0.07 | 0.011 | 0.060 | 0.20 / 4.38 / 6.35 | 0.20 / 4.02 / 6.00 | |
| block__textured__clean | **stereo noisy** | 0.993 | 1.00 | 0.006 | 0.001 | 0.06 / 0.33 / 0.44 | 0.07 / 0.35 / 0.47 | 0.85 |
| block__textured__clean | **stereo noisy_x2** | 0.983 | 1.00 | 0.010 | 0.007 | 0.12 / 0.49 / 0.86 | 0.13 / 0.52 / 0.78 |  |
| block__textured__clean | **stereo true** | 0.995 | 1.00 | 0.005 | 0.000 | 0.04 / 0.31 / 0.48 | 0.05 / 0.40 / 0.60 |  |
| cylinder__textured__clean | outline hull | 0.958 | 0.02 | 0.007 | 0.037 | 0.10 / 3.54 / 6.05 | 0.10 / 3.41 / 5.70 | |
| cylinder__textured__clean | outline hull_noisy | 0.933 | 0.00 | 0.001 | 0.071 | 0.32 / 4.45 / 6.61 | 0.32 / 4.30 / 6.54 | |
| cylinder__textured__clean | outline hull_noisy_strict | 0.945 | 0.04 | 0.020 | 0.036 | 0.26 / 3.52 / 5.92 | 0.26 / 3.39 / 5.66 | |
| cylinder__textured__clean | **stereo noisy** | 0.991 | 1.00 | 0.005 | 0.004 | 0.07 / 0.30 / 0.42 | 0.07 / 0.32 / 0.44 | 0.83 |
| cylinder__textured__clean | **stereo true** | 0.988 | 1.00 | 0.012 | 0.000 | 0.12 / 0.31 / 0.44 | 0.12 / 0.33 / 0.51 |  |
| cup__textured__clean | outline hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00 | |
| cup__textured__clean | outline hull_noisy | 0.239 | 0.00 | 0.002 | 3.172 | 0.43 / 13.44 / 25.29 | 0.60 / 6.00 / 6.00 | |
| cup__textured__clean | outline hull_noisy_strict | 0.225 | 0.00 | 0.089 | 3.050 | 0.28 / 13.03 / 25.25 | 0.74 / 6.00 / 6.00 | |
| cup__textured__clean | **stereo noisy** | 0.896 | 0.98 | 0.055 | 0.055 | 0.16 / 0.87 / 1.45 | 0.16 / 0.75 / 1.20 | 0.61 |
| cup__textured__clean | **stereo noisy_x2** | 0.815 | 0.96 | 0.071 | 0.141 | 0.28 / 2.02 / 3.38 | 0.24 / 1.27 / 2.15 |  |
| cup__textured__clean | **stereo true** | 0.922 | 0.99 | 0.055 | 0.025 | 0.14 / 0.45 / 0.86 | 0.14 / 0.44 / 0.71 |  |
| mug__textured__clean | outline hull | 0.267 | 0.00 | 0.022 | 2.666 | 0.09 / 10.79 / 23.38 | 0.16 / 6.00 / 6.00 | |
| mug__textured__clean | outline hull_noisy | 0.263 | 0.00 | 0.003 | 2.795 | 0.45 / 11.37 / 23.33 | 0.68 / 6.00 / 6.00 | |
| mug__textured__clean | outline hull_noisy_strict | 0.251 | 0.00 | 0.081 | 2.659 | 0.29 / 11.35 / 23.24 | 0.56 / 6.00 / 6.00 | |
| mug__textured__clean | **stereo noisy** | 0.898 | 0.98 | 0.050 | 0.058 | 0.16 / 0.86 / 1.42 | 0.16 / 0.76 / 1.19 | 0.60 |
| mug__textured__clean | **stereo true** | 0.924 | 0.99 | 0.053 | 0.024 | 0.14 / 0.45 / 0.85 | 0.14 / 0.44 / 0.73 |  |
| bowl__textured__clean | outline hull | 0.213 | 0.00 | 0.016 | 3.623 | 0.10 / 32.00 / 40.18 | 0.15 / 5.00 / 5.00 | |
| bowl__textured__clean | outline hull_noisy | 0.203 | 0.00 | 0.004 | 3.911 | 0.57 / 32.68 / 40.69 | 0.79 / 5.00 / 5.00 | |
| bowl__textured__clean | outline hull_noisy_strict | 0.204 | 0.01 | 0.060 | 3.606 | 0.35 / 32.20 / 40.13 | 0.45 / 4.91 / 5.00 | |
| bowl__textured__clean | **stereo noisy** | 0.903 | 0.99 | 0.020 | 0.085 | 0.12 / 0.77 / 1.01 | 0.12 / 0.73 / 0.96 | 0.84 |
| bowl__textured__clean | **stereo true** | 0.948 | 1.00 | 0.041 | 0.012 | 0.07 / 0.36 / 0.57 | 0.07 / 0.38 / 0.64 |  |
| bracket__textured__clean | outline hull | 0.823 | 0.01 | 0.006 | 0.208 | 0.18 / 6.45 / 8.79 | 0.19 / 6.08 / 8.28 | |
| bracket__textured__clean | outline hull_noisy | 0.658 | 0.00 | 0.003 | 0.516 | 0.72 / 10.59 / 12.58 | 0.69 / 10.00 / 10.85 | |
| bracket__textured__clean | outline hull_noisy_strict | 0.811 | 0.05 | 0.026 | 0.201 | 0.23 / 6.31 / 8.70 | 0.25 / 5.97 / 8.18 | |
| bracket__textured__clean | **stereo noisy** | 0.975 | 1.00 | 0.014 | 0.011 | 0.07 / 0.37 / 0.51 | 0.07 / 0.40 / 0.56 | 0.86 |
| bracket__textured__clean | **stereo true** | 0.988 | 1.00 | 0.011 | 0.000 | 0.04 / 0.36 / 0.51 | 0.04 / 0.46 / 0.61 |  |
| plate_hole__textured__clean | outline hull | 0.817 | 0.02 | 0.006 | 0.217 | 0.14 / 5.34 / 6.66 | 0.13 / 4.63 / 5.93 | |
| plate_hole__textured__clean | outline hull_noisy | 0.746 | 0.00 | 0.003 | 0.336 | 0.51 / 6.97 / 8.11 | 0.44 / 5.86 / 7.33 | |
| plate_hole__textured__clean | outline hull_noisy_strict | 0.818 | 0.09 | 0.018 | 0.201 | 0.21 / 5.20 / 6.49 | 0.21 / 4.45 / 5.75 | |
| plate_hole__textured__clean | **stereo noisy** | 0.986 | 0.99 | 0.006 | 0.009 | 0.03 / 0.36 / 0.52 | 0.03 / 0.39 / 0.53 | 0.92 |
| plate_hole__textured__clean | **stereo true** | 0.988 | 0.99 | 0.010 | 0.002 | 0.02 / 0.31 / 0.48 | 0.02 / 0.42 / 0.59 |  |
| pocket_box__textured__clean | outline hull | 0.781 | 0.00 | 0.003 | 0.276 | 0.09 / 5.14 / 12.56 | 0.12 / 15.15 / 20.00 | |
| pocket_box__textured__clean | outline hull_noisy | 0.710 | 0.00 | 0.001 | 0.407 | 1.31 / 6.78 / 13.57 | 1.59 / 17.66 / 20.00 | |
| pocket_box__textured__clean | outline hull_noisy_strict | 0.777 | 0.01 | 0.010 | 0.274 | 0.25 / 5.37 / 12.43 | 0.34 / 15.40 / 20.00 | |
| pocket_box__textured__clean | **stereo noisy** | 0.967 | 0.95 | 0.013 | 0.021 | 0.11 / 0.62 / 1.39 | 0.11 / 0.65 / 2.13 | 0.81 |
| pocket_box__textured__clean | **stereo noisy_x2** | 0.940 | 0.93 | 0.021 | 0.041 | 0.22 / 1.14 / 2.12 | 0.21 / 1.09 / 2.81 |  |
| pocket_box__textured__clean | **stereo true** | 0.983 | 0.97 | 0.008 | 0.009 | 0.07 / 0.51 / 1.22 | 0.07 / 0.58 / 1.53 |  |
| relief_block__textured__clean | outline hull | 0.922 | 0.02 | 0.002 | 0.083 | 0.15 / 4.89 / 6.64 | 0.17 / 4.91 / 7.08 | |
| relief_block__textured__clean | outline hull_noisy | 0.844 | 0.00 | 0.001 | 0.183 | 1.18 / 6.79 / 8.31 | 1.27 / 6.64 / 8.85 | |
| relief_block__textured__clean | outline hull_noisy_strict | 0.917 | 0.05 | 0.010 | 0.080 | 0.20 / 4.90 / 6.71 | 0.24 / 4.88 / 7.08 | |
| relief_block__textured__clean | **stereo noisy** | 0.987 | 0.95 | 0.006 | 0.007 | 0.09 / 0.43 / 0.77 | 0.10 / 0.75 / 1.38 | 0.85 |
| relief_block__textured__clean | **stereo true** | 0.988 | 0.95 | 0.009 | 0.004 | 0.06 / 0.46 / 0.73 | 0.07 / 0.72 / 1.27 |  |
| lump__textured__clean | outline hull | 0.975 | 0.03 | 0.007 | 0.019 | 0.09 / 0.35 / 6.05 | 0.09 / 1.13 / 6.95 | |
| lump__textured__clean | outline hull_noisy | 0.957 | 0.00 | 0.000 | 0.044 | 0.18 / 1.62 / 7.06 | 0.18 / 1.97 / 8.08 | |
| lump__textured__clean | outline hull_noisy_strict | 0.962 | 0.05 | 0.020 | 0.019 | 0.24 / 0.73 / 6.09 | 0.25 / 1.00 / 6.87 | |
| lump__textured__clean | **stereo noisy** | 0.984 | 0.98 | 0.013 | 0.003 | 0.16 / 0.44 / 0.62 | 0.16 / 0.44 / 0.58 | 0.82 |
| lump__textured__clean | **stereo true** | 0.989 | 0.98 | 0.011 | 0.000 | 0.12 / 0.29 / 0.45 | 0.12 / 0.28 / 0.43 |  |
| block__plain__phone | outline hull | 0.940 | 0.02 | 0.003 | 0.061 | 0.11 / 4.38 / 6.50 | 0.12 / 4.11 / 6.16 | |
| block__plain__phone | outline hull_noisy | 0.854 | 0.00 | 0.001 | 0.169 | 1.16 / 5.78 / 8.06 | 1.09 / 5.38 / 7.67 | |
| block__plain__phone | outline hull_noisy_strict | 0.938 | 0.07 | 0.007 | 0.059 | 0.12 / 4.31 / 6.37 | 0.13 / 3.95 / 5.96 | |
| block__plain__phone | **stereo noisy** | 0.784 | 0.20 | 0.127 | 0.113 | 1.24 / 6.96 / 8.29 | 0.87 / 5.74 / 7.59 | 0.11 too plain |
| cylinder__plain__phone | outline hull | 0.957 | 0.02 | 0.007 | 0.038 | 0.10 / 3.56 / 5.97 | 0.11 / 3.47 / 5.73 | |
| cylinder__plain__phone | outline hull_noisy | 0.935 | 0.00 | 0.001 | 0.068 | 0.31 / 4.35 / 6.59 | 0.31 / 4.20 / 6.44 | |
| cylinder__plain__phone | outline hull_noisy_strict | 0.946 | 0.08 | 0.021 | 0.035 | 0.27 / 3.42 / 5.74 | 0.27 / 3.29 / 5.61 | |
| cylinder__plain__phone | **stereo noisy** | 0.823 | 0.20 | 0.141 | 0.043 | 0.33 / 8.42 / 10.39 | 0.26 / 6.68 / 7.76 | 0.09 too plain |
| cup__plain__phone | outline hull | 0.240 | 0.00 | 0.024 | 3.062 | 0.09 / 12.99 / 25.41 | 0.17 / 6.00 / 6.00 | |
| cup__plain__phone | outline hull_noisy | 0.239 | 0.00 | 0.002 | 3.177 | 0.42 / 13.07 / 25.42 | 0.57 / 6.00 / 6.00 | |
| cup__plain__phone | outline hull_noisy_strict | 0.227 | 0.00 | 0.078 | 3.057 | 0.27 / 13.37 / 25.35 | 0.65 / 6.00 / 6.00 | |
| cup__plain__phone | **stereo noisy** | 0.537 | 0.90 | 0.264 | 0.370 | 0.70 / 15.86 / 27.19 | 0.56 / 5.49 / 7.21 | 0.14 too plain |
| cup__plain__phone | **stereo true** | 0.557 | 0.90 | 0.265 | 0.321 | 0.54 / 11.20 / 26.43 | 0.45 / 4.63 / 6.79 | 0.14 too plain |
| mug__plain__phone | outline hull | 0.268 | 0.00 | 0.021 | 2.658 | 0.10 / 10.73 / 22.81 | 0.16 / 6.00 / 6.00 | |
| mug__plain__phone | outline hull_noisy | 0.263 | 0.00 | 0.003 | 2.792 | 0.45 / 10.93 / 23.07 | 0.67 / 6.00 / 6.00 | |
| mug__plain__phone | outline hull_noisy_strict | 0.255 | 0.00 | 0.071 | 2.650 | 0.25 / 10.80 / 23.01 | 0.54 / 6.00 / 6.00 | |
| mug__plain__phone | **stereo noisy** | 0.542 | 0.87 | 0.236 | 0.409 | 0.76 / 15.27 / 25.16 | 0.56 / 4.60 / 7.22 | 0.19 too plain |
| bowl__plain__phone | outline hull | 0.213 | 0.00 | 0.018 | 3.612 | 0.10 / 32.27 / 39.85 | 0.15 / 5.00 / 5.00 | |
| bowl__plain__phone | outline hull_noisy | 0.203 | 0.00 | 0.004 | 3.915 | 0.61 / 32.58 / 40.69 | 0.81 / 5.00 / 5.00 | |
| bowl__plain__phone | outline hull_noisy_strict | 0.205 | 0.01 | 0.059 | 3.590 | 0.34 / 31.90 / 39.77 | 0.47 / 4.89 / 5.00 | |
| bowl__plain__phone | **stereo noisy** | 0.551 | 0.87 | 0.135 | 0.571 | 0.94 / 26.83 / 38.83 | 0.43 / 3.59 / 4.33 | 0.18 too plain |
| bracket__plain__phone | outline hull | 0.823 | 0.01 | 0.006 | 0.208 | 0.17 / 6.49 / 8.90 | 0.19 / 6.08 / 8.31 | |
| bracket__plain__phone | outline hull_noisy | 0.658 | 0.00 | 0.003 | 0.516 | 0.68 / 10.51 / 12.63 | 0.65 / 10.00 / 10.80 | |
| bracket__plain__phone | outline hull_noisy_strict | 0.820 | 0.04 | 0.015 | 0.201 | 0.25 / 6.39 / 8.77 | 0.27 / 5.99 / 8.24 | |
| bracket__plain__phone | **stereo noisy** | 0.641 | 0.66 | 0.236 | 0.191 | 1.07 / 8.29 / 11.30 | 0.33 / 3.84 / 6.82 | 0.14 too plain |
| plate_hole__plain__phone | outline hull | 0.820 | 0.02 | 0.006 | 0.212 | 0.13 / 5.20 / 6.57 | 0.13 / 4.54 / 5.79 | |
| plate_hole__plain__phone | outline hull_noisy | 0.744 | 0.00 | 0.004 | 0.339 | 0.49 / 7.08 / 8.15 | 0.43 / 5.92 / 7.39 | |
| plate_hole__plain__phone | outline hull_noisy_strict | 0.820 | 0.05 | 0.013 | 0.204 | 0.17 / 5.23 / 6.52 | 0.17 / 4.48 / 5.75 | |
| plate_hole__plain__phone | **stereo noisy** | 0.868 | 0.67 | 0.043 | 0.103 | 0.25 / 5.57 / 7.11 | 0.14 / 0.96 / 2.00 | 0.15 too plain |
| pocket_box__plain__phone | outline hull | 0.778 | 0.01 | 0.003 | 0.282 | 0.13 / 5.30 / 12.66 | 0.18 / 15.29 / 20.00 | |
| pocket_box__plain__phone | outline hull_noisy | 0.711 | 0.00 | 0.001 | 0.406 | 1.28 / 6.77 / 13.71 | 1.56 / 17.68 / 20.00 | |
| pocket_box__plain__phone | outline hull_noisy_strict | 0.776 | 0.03 | 0.008 | 0.280 | 0.22 / 5.21 / 12.60 | 0.31 / 15.47 / 20.00 | |
| pocket_box__plain__phone | **stereo noisy** | 0.756 | 0.90 | 0.181 | 0.083 | 1.06 / 5.96 / 8.09 | 0.76 / 4.52 / 6.47 | 0.17 too plain |
| relief_block__plain__phone | outline hull | 0.923 | 0.02 | 0.002 | 0.081 | 0.15 / 4.85 / 6.65 | 0.17 / 4.85 / 7.04 | |
| relief_block__plain__phone | outline hull_noisy | 0.843 | 0.00 | 0.001 | 0.185 | 1.22 / 6.79 / 8.23 | 1.31 / 6.65 / 9.00 | |
| relief_block__plain__phone | outline hull_noisy_strict | 0.921 | 0.07 | 0.007 | 0.077 | 0.16 / 4.80 / 6.59 | 0.19 / 4.69 / 6.87 | |
| relief_block__plain__phone | **stereo noisy** | 0.879 | 0.91 | 0.086 | 0.039 | 0.47 / 5.36 / 6.97 | 0.40 / 2.98 / 4.78 | 0.26 too plain |
| lump__plain__phone | outline hull | 0.975 | 0.03 | 0.007 | 0.019 | 0.09 / 0.30 / 6.27 | 0.09 / 1.14 / 6.99 | |
| lump__plain__phone | outline hull_noisy | 0.955 | 0.00 | 0.000 | 0.046 | 0.19 / 1.57 / 7.12 | 0.19 / 2.06 / 8.24 | |
| lump__plain__phone | outline hull_noisy_strict | 0.962 | 0.07 | 0.021 | 0.018 | 0.27 / 0.69 / 6.07 | 0.27 / 1.00 / 6.74 | |
| lump__plain__phone | **stereo noisy** | 0.907 | 0.51 | 0.076 | 0.019 | 0.70 / 6.90 / 9.38 | 0.32 / 1.89 / 3.69 | 0.21 too plain |
| cup__textured__phone | outline hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 13.14 / 25.18 | 0.17 / 6.00 / 6.00 | |
| cup__textured__phone | outline hull_noisy | 0.239 | 0.00 | 0.002 | 3.173 | 0.41 / 12.69 / 25.32 | 0.58 / 6.00 / 6.00 | |
| cup__textured__phone | outline hull_noisy_strict | 0.226 | 0.00 | 0.084 | 3.056 | 0.32 / 13.24 / 25.32 | 0.69 / 6.00 / 6.00 | |
| cup__textured__phone | **stereo noisy** | 0.873 | 0.97 | 0.046 | 0.093 | 0.22 / 1.10 / 2.13 | 0.20 / 0.89 / 1.43 | 0.43 |
| cup__textured__phone | **stereo true** | 0.895 | 0.98 | 0.063 | 0.046 | 0.16 / 0.79 / 1.50 | 0.16 / 0.65 / 1.12 | 0.59 |
| pocket_box__textured__phone | outline hull | 0.780 | 0.01 | 0.003 | 0.279 | 0.09 / 5.48 / 12.66 | 0.12 / 15.09 / 20.00 | |
| pocket_box__textured__phone | outline hull_noisy | 0.712 | 0.00 | 0.001 | 0.404 | 1.26 / 6.79 / 13.84 | 1.54 / 17.58 / 20.00 | |
| pocket_box__textured__phone | outline hull_noisy_strict | 0.770 | 0.01 | 0.013 | 0.282 | 0.25 / 5.39 / 12.63 | 0.32 / 15.32 / 20.00 | |
| pocket_box__textured__phone | **stereo noisy** | 0.970 | 0.95 | 0.011 | 0.020 | 0.12 / 0.85 / 1.93 | 0.12 / 0.86 / 2.33 | 0.58 |
| cup__plain__clean | outline hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00 | |
| cup__plain__clean | outline hull_noisy | 0.239 | 0.00 | 0.003 | 3.168 | 0.42 / 13.07 / 25.18 | 0.60 / 6.00 / 6.00 | |
| cup__plain__clean | outline hull_noisy_strict | 0.226 | 0.00 | 0.086 | 3.050 | 0.32 / 13.09 / 25.27 | 0.70 / 6.00 / 6.00 | |
| cup__plain__clean | **stereo noisy** | 0.606 | 0.94 | 0.260 | 0.220 | 0.51 / 4.05 / 7.00 | 0.50 / 4.69 / 7.26 | 0.12 too plain |
| cup__plain__clean | **stereo true** | 0.655 | 0.95 | 0.241 | 0.159 | 0.30 / 2.95 / 5.46 | 0.30 / 3.87 / 6.69 | 0.13 too plain |
| cup__glossy__clean | outline hull | 0.240 | 0.00 | 0.025 | 3.061 | 0.09 / 12.84 / 25.40 | 0.17 / 6.00 / 6.00 | |
| cup__glossy__clean | outline hull_noisy | 0.239 | 0.00 | 0.002 | 3.173 | 0.41 / 13.46 / 25.27 | 0.57 / 6.00 / 6.00 | |
| cup__glossy__clean | outline hull_noisy_strict | 0.229 | 0.00 | 0.072 | 3.052 | 0.27 / 13.11 / 25.11 | 0.59 / 6.00 / 6.00 | |
| cup__glossy__clean | **stereo noisy** | 0.604 | 0.94 | 0.259 | 0.227 | 0.47 / 4.09 / 7.33 | 0.47 / 4.81 / 7.27 | 0.12 too plain |
| lump__glossy__clean | outline hull | 0.975 | 0.03 | 0.007 | 0.019 | 0.09 / 0.35 / 6.05 | 0.09 / 1.13 / 6.95 | |
| lump__glossy__clean | outline hull_noisy | 0.956 | 0.00 | 0.000 | 0.045 | 0.18 / 1.55 / 7.00 | 0.18 / 1.97 / 8.14 | |
| lump__glossy__clean | outline hull_noisy_strict | 0.960 | 0.05 | 0.022 | 0.019 | 0.27 / 0.87 / 6.04 | 0.27 / 1.19 / 6.86 | |
| lump__glossy__clean | **stereo noisy** | 0.884 | 0.68 | 0.104 | 0.013 | 0.55 / 8.87 / 11.78 | 0.27 / 1.64 / 5.25 | 0.25 too plain |
