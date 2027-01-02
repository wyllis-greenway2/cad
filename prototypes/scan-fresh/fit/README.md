# Cup scan by CAD fitting (throwaway prototype)

**To learn:** can phone video of a coffee cup on a printed marker mat be turned into a short list of
CAD operations (revolve the body, cut the hollow, add the handle) that matches the outlines in the video
and calipers measurements?

**Learned (first cup, filmed off a screen):**
- Take corner positions from where four squares meet, not from marker corners: screen glare shifts the latter.
  Each video needs its own lens fit. Together: cup frames with a camera position went from about 48 to 143.
- A revolve plus a swept handle: 95% median outline overlap over 143 views.
- Cutouts: BiRefNet beats U-2-Net and IS-Net here (keeps the handle, ignores the tablet; ~8 s a frame on CPU).
  CAD fit with it: 95.8% median overlap, no clean-up pass.
- Comparing against the empty screen made cutouts worse: the cup's pattern looks like the checkerboard.
- Mesh by silhouette carving: body now smooth and the right width (92% on held-out views, `QUANTILE` 0.08),
  but the thin handle is only a stub, the inside is filled, and `HEIGHT=` is needed to trim a false cap.
- Outlines say nothing about the inside: wall and floor in `export.py` are guesses.
- Not yet known: real accuracy. It needs the measured 100 mm line and caliper measurements.

**Any sheet of paper instead of the mat (`pages.py`):** an ordinary printed page works for camera positions
(332 frames over six videos, about 1 px). It needs the true paper size, the whole page in view in the bare-page
video, and frame-to-frame tracking for near-level views. Result on the cup, no hints: mesh 91 x 98 mm with
most of the handle and no false cap (the level views removed it); CAD 90 mm across, 94 mm high. Scale comes
from the paper size. Weak spot: some top-down cutouts take the sheet or a hand instead of the cup. Run `python3 pages.py D $V`, then the steps below
from `cutouts.py` on with `V="D/v0.mp4 D/v1.mp4 ..."`. Use a page with nothing personal on it.

## Running
`V="empty.mp4 cup1.mp4 cup2.mp4"`, with the BiRefNet-general swin-v1-tiny ONNX from the rembg releases (as `birefnet.onnx`) and a work folder `D`:

    python3 poses.py D/poses.npz $V
    python3 cutouts.py birefnet.onnx D/poses.npz D/masks.npz $V
    python3 fit.py D/poses.npz D/masks.npz D
    HEIGHT=mm python3 carve.py D/poses.npz D/masks.npz D
    python3 export.py D MEASURED_LINE_MM

`overlay.py` draws the fit over the frames. `cup_operations.json` is the first cup's result (not yet to scale).

## Filming
1. `python3 make_mat.py`, print `marker_mat.pdf` at 100%, check the 100 mm line with a ruler. Tape it flat.
2. Stand the empty cup upright in the middle, handle pointing anywhere. Do not move cup or mat while filming.
3. Even, soft light; no flash. Lock focus and exposure if the phone allows it. Use 1x zoom.
4. Film slowly, keeping the whole cup and much of the mat in view:
   one full circle at about table-rim height plus 20 degrees, one at about 45 degrees,
   one high enough to see the bottom inside the cup.
5. Measure with calipers or a ruler, for comparison later: height, outer diameter at rim and base,
   inside depth.

## Tried on other people's real videos (Objectron, 2026-12-27)
`run_objectron.sh` runs them (dataset files are fetched, never committed); `score.py` compares with the true box.

- Trimming the false top cap took a metal cup from 13% to 5% worst size error (height exact).
- Videos that do not go all the way round are unusable (30 and 134 degrees gave 181% and 77% error).
- Views only from above extrude the object down to the table ("curtains" under a camera strap).
- Clear glass: the cutout model loses the outline. Not a fit for this method.
- A shoe pair on a clothes shelf: background clothes leak into some cutouts.

## Shapes with known truth (`experiments.py`, the real camera positions, before trimming)
Volume overlap with perfect cutouts: block 0.88, L bracket 0.73, plate with a hole 0.64, hollow cup 0.26.
Outlines overfill inner corners, holes and hollows even when nothing else goes wrong.
On the cup video, 40 frames scored the same as 144 (0.91), so more frames mostly cost time.


## Overnight results (2026-12-27), size error = worst side of the bounding box against the truth
| Video | Filmed round / looking down | Size error | Proportion error |
|---|---|---|---|
| metal cup (real) | 329 / 34..73 | 5% | 5% |
| shoe pair (real) | 221 / 30..87 | 27% | 14% |
| camera with strap (real) | 261 / 15..89 | 31% | 36% |
| camera (real) | 253 / 41..88 | 52% | 24% |
| camera (real) | 349 / 67..81 | 86% | 34% |
| wine glass (real) | 233 / 21..87 | 38% | 25% |
| shoe pair on clothes (real) | 130 / 40..77 | 77% | 26% |
| camera (real) | 120 / 36..50 | 101% | 63% |
| bottle (real) | 34 / 34..41 | 181% | 68% |
| hollow cup (rendered) | 336 / 15..61 | 4% | 2% |
| L bracket (rendered) | 336 / 17..62 | 7% | 4% |

A bounding box says nothing about hollows or inner corners: the rendered cup came out solid and the bracket's corner
is partly filled. The cutout model often took the whole page as part of the small bracket, which is the next thing to fix
(idea: compare with the bare-page video, which we have).

Not done: the scanned household objects (Gazebo Fuel answered 502 on 2026-12-27).

## Camera tilt from the page's outline (`tilt.py`, 2026-12-27, one real video, 235 frames scored)
Four longest page edges, two vanishing points, focal length learned from the right angles. Above 45 degrees: read in
123 of 194 frames, median error 3.7 degrees. Below 45: median error 23 degrees, and none of 28 views under 35 was
recognised as low (the page runs out of frame and the mug hides its far edge). Not good enough to replace the tilt
sensor for spotting low views.

## Camera tilt by following the page's marks (`marks.py`, 2026-12-27, the same video)
The owner's idea: judge the tilt from how the bare page's print is squeezed towards the horizon. Small frames, optical
flow against the bare-page shot, ORB to find the page again when lost. Followed in 81% of frames, 14 ms a frame on the
development machine (not measured on a phone). Median error: 2 degrees under 35 (11 of 28 such frames read), 6 from 35
to 45 (11 of 13), 3 above 45 (167 of 194). Without the ORB step it lost the page going low and read no low view.
The reference angles come from the full processing of the same video, not from a sensor.

## Correcting camera positions from the cutouts (`refine.py`, 2026-12-27, the first capture-page mug)
Each view is moved until the model's outline lands on its cutout, then the model is carved again (8 rounds, nearly all
the gain in the first two). Cameras moved 9 mm at the median, 44 at most. Overlap on the views carve.py holds back went
0.83 -> 0.925, but refine.py had adjusted those views too, so this is not an independent score. By eye: rounder rim,
smoother body; the handle is still broken at the top.

## Why the mug's handle broke (2026-12-27)
Counting agreeing views in the handle's plane shows the whole loop; its top bar had 72-93% agreement, under the 92%
carve.py asks for. One cause seen: in steep views from across the mug, the cutout misses the handle tip peeking behind
the rim. Leaving those 14 of 90 views out (picked by hand, knowing where the handle was) with QUANTILE=0.14 gives a
closed handle. Not automatic yet. A few millimetres of disagreement on a thin bar likely adds to it.

Made automatic in carve.py (2026-12-27): a first model says what is behind what; then a view has no say on a point
behind the object's middle, along the table, and just outside its outline (BEHIND, REACH; REACH=0 switches it off).
All 90 views, normal cut-off: the handle is whole; overlap on held-back views 0.939 (they were adjusted by refine.py,
so not independent). Measuring "behind" along the camera ray instead left a ragged skirt round the base. Tried on this
one mug only.

## 180 views, and a median of three builds (`fuse.py`, 2026-12-27, same mug)
180 cutouts give a visibly smoother surface than 90 (held-back overlap 0.946 against 0.939; adjusted views, as above).
Three builds from every third view, median of their distance fields: 0.947, not smoother by eye than one build from all.
The three differ by over 2 mm on 17% of the surface. Within one video, pool the views; voting is for separate scans.

## Outlines compared at 720 pixels, not 360 (2026-12-27, same mug, 180 views)
The cutouts were stored at 720 and halved before carving. Using them whole: smoother surface, and the dent in the wall
under the handle went from about 2.7 mm to 1.6 mm (views wrongly calling it empty: 6-20 of 180, now 3-5). The crease
is fainter, not gone. refine.py's pixel limits now scale with the size; rounds cut from 8 to 4.

## Second capture-page scan: three passes, tilt sensor on (2026-12-28)
- Sensor against the angle from the page (`sensor.py`, 253 frames): median difference 3.0 degrees, 90th 7.1
  (high pass 1, middle 5). One phone, one session.
- Low pass (sensor about 17 degrees): the page was lost for long stretches, so those views are mostly unused.
- First model is worse than the first scan's: the handle is nearly gone; the high pass alone has none.
- Ruled out: the mug moving on the page (`where.py`, fitting the first scan's model per frame: same place and heading
  from start to end where the fit is good). Seen: second-round cutouts drop the handle in some high views. Positions
  still scatter by a few mm. Which of these matters most is not established.

## Lens focal length was 25% wrong (`calibrate.py`, `track.py`, 2026-12-28, second mug scan)
The page finder's coarse search said 875 px (of 1440); calibrating on close matches between frames and the bare page
says 695, and the page is then explained to about 1 px. This skewed every camera position, in the first scan too.
Run after `pages.py`: `calibrate.py`, then `track.py`, which follows the page through every frame (brightness evened
out first): 645 of 647 frames located, against 253, the near side-on pass included.

Result on the second scan (180 views, 2026-12-28): with the calibrated lens and tracked positions the mug comes out
whole and smooth, handle included; overlap on held-back views 0.958 without refine.py, 0.961 with it (not independent).
refine.py now adds little and its moves grow each round (4 to 9 mm) while overlap slips: leave it out when the lens is
calibrated, until shown otherwise. Size against the real mug is not yet checked.

## Speed (2026-12-28, second mug scan, 4 CPU cores, no graphics card)
- Cutouts, 180 frames, two rounds: about 55 min with BiRefNet, 130 s with u2net (320 px in, output stretched to 0..1;
  `bench.py`). u2net's model has small flaws beside the handle and its first round sometimes takes the page.
- carve.py now works on a fine grid only around what a coarse carve finds: model building 108 s (was over 7 min).
- Not yet timed or sped up: pages.py, calibrate.py, track.py.

Cleaning up the fast result (`in_3871`), same scan:
- Dropping outlines that disagree with the model removed none: u2net took the whole page in about half the frames.
- Cutting out again zoomed to the rough model (`again.py`): u2net and isnet both lose the handle.
- Middle route: u2net finds the object, BiRefNet cuts out 60 zoomed frames once: 400 s, handle whole and clean, body a
  little rougher than 180 frames; about 10 minutes for cutouts and building together.

Speeding up BiRefNet (`in_3873`). The `birefnet.onnx` used all along is byte-for-byte BiRefNet_lite, so there is no
smaller one to switch to. Input is fixed at 1024. Per frame, 4 cores: onnxruntime 9.8 s / 12.4 GB (11.4 s / 7 GB with the
memory arena off); OpenVINO 6.7 s at f32 and 3.4 s at bf16 (this CPU has it, the owner's Ice Lake laptop does not),
3.4 GB; outlines agree 0.992 with the onnxruntime ones (`ovscore.py`). Not tried: the laptop's integrated graphics.

Camera positions, same scan, 4 cores: pages.py 300 s, calibrate.py 33 s, track.py 123 s. `pages_fast.py` drops what the
later two redo (frame following, lens search) and matches fewer object frames: 94 s, then 158 s for the other two, 252 s
in all instead of 456. Positions agree with the earlier ones: median 0.9 mm, 9 in 10 within 1.1 mm (model not rebuilt).

**Before shipping BiRefNet:** weights and code are MIT, but the training pictures (DIS5K and others) have their own
terms; read them or ask the authors. U-2-Net's training pictures (DUTS) need the same look (`docs/licenses.md`).

Cutouts with no network (`nonet.py`, `in_3886`): difference from the empty page with the lighting difference fitted
out, rough model from high views, then GrabCut at its outline. About 2 to 4 minutes for 180 views, but the shape is
wrong: rim and top warped, handle mostly filled. The mug's pale inside against wall and page, and a bare shot lit
differently, are the likely causes (not proven). Not usable as it is.

Further methods (`in_3898`), same scan:
- `parallax.py`, frames laid over each other along the page instead of the empty shot: worse (handle gone), 22 min.
- BiRefNet on 20 frames alone: rough body and handle.
- `hybrid.py`: that rough model, then GrabCut at its outline in all 180 views. **Good**: handle whole with its hole,
  body close to the 180-frame network result, small patches beside the handle. BiRefNet 180 s, edge fitting and build
  180 s (4 cores, onnxruntime). The zoom box for the 20 frames came from `nonet.py`'s rough model (about 1 min more).
  One mug, one scan.

Weighting and depth (`in_3906`), same scan:
- The 20 network outlines counted three extra times in the vote (`hybrid.py` + the 20 again): visibly cleaner, no cost.
- The app's Depth Anything V2 Small (`dec_scan3d`), 518 px on a crop: sharp outlines, handle gap and mug interior seen;
  embossing not seen. 2.9 s a frame here (BiRefNet 9 s); 1036 px takes 46 s and looks little different.
- `depthcut.py` (inverse depth fitted on the page, keep what stands above it): 60 frames alone give a ragged model; with
  edge fitting after, clean body and handle but a wrong, too tall top (107 mm against 94). Not diagnosed.
- Looking down, it reads rim 75 mm and middle of the top 11 mm above the page: it sees the hollow, the numbers are off.

Depth top fixed (`in_3909`): the tall top was background behind the rim; `depthcut.py` now keeps only pixels whose
depth puts them over the object's footprint. Depth on 60 frames, then `hybrid.py` with `ROUGH` set to that model: clean
mug, handle whole, 112 x 92 x 94 mm (BiRefNet on 180: 113 x 92 x 96), **no cutout network**. Depth 157 s, edge fitting
56 s, builds about 2 min, the footprint from `nonet.py`'s rough model about 1 min. One mug, one scan.

Network only on disputed frames (`dispute.py`, `in_3912`), over depth + edge fitting. Surface distance to the
180-frame BiRefNet model (not ground truth), median / 95% / 99% in mm: depth + edges 0.60 / 1.71 / 1.85; plus BiRefNet
on 20 evenly spaced 0.62 / 1.37 / 1.55; on 20 disputed 0.66 / 1.56 / 1.71. **Disputed frames were no better than even
spacing**, probably because the fitted outlines start from the model and so agree with it (median mismatch 0.2%).

Edge-to-surface step, first version (`edgefit.py`, `in_3918`): moves the mesh itself onto image edges, 180 frames, six
rounds, about 90 s (frame reading included). Outer-surface gap to the 180-frame BiRefNet model (`score.py`), median /
95% / 99% mm: depth 60 start 0.69 / 1.64 / 2.55, after 0.64 / 1.61 / 2.00; depth 20 start 0.86 / 3.75 / 7.64, after
0.79 / 2.41 / 9.03; depth + cutouts + carve 0.61 / 1.71 / 1.85. **Not yet better to look at**: a ridge round the rim,
lumps at the foot, a ragged handle. It cannot change the mesh's topology, so holes in a rough start stay. Depth-only
starts also hold a closed pocket inside the mug, left out of the score.

Edge step, second version (`in_3919`): an edge counts only where the object's colours end, the lowest 6 mm stay,
more smoothing, at most 4 mm from the start. Fewer lumps at the foot; rim ridge and ragged handle remain; gaps
(median / 95% / 99% mm) depth 60: 0.65 / 1.71 / 2.49, depth 20: 0.79 / 2.41 / 7.50. **No real gain**: not used.

## One command (`run.py`, `in_3927`)
`run.py EMPTY_PAGE_VIDEO OBJECT_VIDEO DEPTH_MODEL.onnx WORKDIR` gives `WORKDIR/model.stl`; no cut-out network, nothing
from earlier runs. Second mug scan, 4 cores, 673 s: page positions 101, lens 33, follow the page 135, find the object
58 (`locate.py`), depth on 60 frames 162, rough model 34, fit edges in 180 frames 51, final model 99. Gap to the
180-frame BiRefNet model: median 0.60 mm, 95% 1.72, 99% 1.85. Size 112 x 91 x 94 mm (not measured on the real mug).

## Smaller videos (`in_3931`)
Second mug scan, scored against the 180-frame BiRefNet model (median / 95% / 99% gap). Whole video (76 MB):
0.60 / 1.72 / 1.85 mm. Only the stretches within 2.5 s of a new view (52% of frames, 53 MB): 0.74 / 3.59 / 6.25, the
page lost across the gaps and no view below 46 degrees kept. Every third frame (10 a second, 44 MB): 0.65 / 1.56 / 1.72,
views down to 3 degrees kept, 472 s. So the phone records at 10 a second and drops nothing.

## First scan from the full-screen page (`in_3943`)
The mug's handle was lost in `hybrid.py` (the rough model had it): thin parts are never "surely object" to GrabCut. The
middle of the rough model's thin parts is now held. The earlier scan is unchanged by it (median gap 0.61 against 0.60 mm).
The page saved 4.3 frames a second, not 10, and 4.3 MB; it now records from the camera track, not a canvas. On screen
the turn was badly undercounted below 50 degrees. Replayed on the two videos (share of the true turn, low / middle /
high): before 50 / 62 / 90% and 0 / 32 / 74%; after about 82 / 80 / 94% and 3 / 93 / 90%. Very low views still fail.

## Second scan from the phone, after those fixes
10 frames a second (15 MB, 117 s), 388 of 388 positions, handle whole. Turn counted on screen: low (27 to 30 degrees)
90%, middle 78%, high 91%. Laptop: 1109 s. Height over body width: 1.04 (first video), 1.09, 1.10 (this one); not
measured on the mug, so which is right is not known.

## Speed (`in_3957`)
Latest phone scan on 4 cores: 650 s before, 280 s after. Depth model under OpenVINO (207 to 44 s; onnxruntime is used
when it is not installed), an unread difference picture removed from `hybrid.py`, no camera position computed twice and
about 250 at most, `locate.py` builds a box only, fill half the triangles, carve views on all cores. GrabCut run four at
once was five times slower, so it stays single. Old and new model: median 0.51 mm apart, 95% 0.87. First video against
the 180-frame network model: 0.68 / 1.62 / 1.79 mm (was 0.60 / 1.72 / 1.85), 376 s.

## Sooner and on more cores (`in_3975`)
- `track.py` follows the stretches between recognised frames side by side: 61 to 32 s on the second mug scan's frames (4 cores), positions identical.
- `pages_fast.py` takes the object's video down a pipe (`pipe:0`), so the server runs it while the phone films; positions identical to reading the file (74 s either way, sheet shape read as 1.414). `calibrate.py` onwards follow as before (`START=calibrate.py`).
- Its SIFT views are made on all cores (not timed by itself).
- `depthcut.py` uses the graphics chip when OpenVINO lists one (Intel: `intel-opencl-icd`), else the processor; `SCAN_DEPTH_DEVICE=CPU` forces that. **Not tried: no graphics chip here.**

## A ghost of the handle on the wall (`in_4119`, 2026-12-31)
The owner's mug model carries the handle's loop, about 3 mm high, on the wall both sides of the handle. Cause, shown with a
simulated mug carved by `carve.py`: beside the handle only a few views see past it, and they are outvoted by
`QUANTILE=0.08`. Perfect outlines: no view may disagree, ghost 0.1 mm; 8%, 3.1 mm (and the body about 0.8 mm too big);
the `BEHIND`/`REACH` excuse changes nothing. Outlines wandering 1.5 px with a bite in one view of twenty: beside the handle
+2.2 mm at 8%, +0.6 at 2% (dents -0.5), -0.3 with dents of -8.9 at 0%. Real outlines are worse than these and a strict vote
has broken this handle before ("Why the mug's handle broke"), so a stricter body with the lenient vote kept for thin parts
is the thing to try on a real capture. Not changed in `carve.py`.

The cleanup cannot remove it: the lumps stand further than Make round's 2 mm and than the usual Stay within. A trial on
the saved mesh (outer profile per height from the lower middle over the angles, everything within 4.5 mm of it put on it,
at most 3 mm moved) took the ghost and the noise off; the handle's joins, a few specks and a band at the rim stayed rough.

## What the person is told (`notes.py`, `fallback.py`, 2027-01-01)
`run.py` ends by writing `WORKDIR/notes.json`, also when the scan fails; `notes.py bare` writes `notes_bare.json` from the
empty page alone (about 2 s). The app offers the model only when `run.py` has ended, so the notes get 30 s at most.
Where a late step finds nothing, a coarser shape is handed over and the note is `fallback`
(a more lenient carve, else the first coarse shape). On the stress films every such shape graded bad: it is something to
look at, not to rely on.

Evidence is the made films of `prototypes/scan-stress` only; **no real phone film was used**. The thresholds and what set
them are at the foot of `notes.py`.

- `rough` (the model's shape is likely wrong): a logistic score from three agreements (with the first coarse shape, with
  views not carved from, and how much of the outlines looks like bare page). Of 102 models: fires on 35 of 59 graded bad,
  6 of 22 fair, 0 of 21 good. Fitted on half and checked on the other half (40 splits): 58% of bad, 16% of good and fair,
  0% of good. It misses filled hollows and lost thin parts (made shapes: 2 of 8 bad ones).
- `bent`: marks placed in space from several views, how far they stand off a flat sheet. Flat up to 0.9 mm and 8 mm of
  curl 1.3 mm (both quiet, and they scan well); 13 mm 2.5, 22 mm 4.7, torn corner 3.
- `blurry`, `dark`, `print`, `surface`: each fired on the film made with that fault and on no good one; `blurry` and `dark`
  also hold on blurred and darkened copies of the bare-page films at 540 to 1440 px wide.
- `glare`: only a sheet washed out all over (never seen in the made films; their strong glare scanned well). A washed-out
  patch could not be told from a pale part, so it is not reported.
- `low_views`, `high_views`, `sides`, `lost`, `small`: read from the camera positions and outlines.
- Dropped: a "washed out in some views" measure (good and bad films overlap).

## The processing of 2026-12-30 comes first again (`in_4214`, 2027-01-01)
The person reported that real scans had become much worse after the stress run, which was tuned on rendered videos. `run.py` makes the model
with `classic/` (the scripts as they were then) and uses the later ones only where that cannot finish. Not yet compared on the same videos:
which later change did the harm is not known, and the later ones should earn their way back one at a time on real videos.

**Finding the harmful change (`in_4222`).** The person confirms the Dec 30 processing gives much better models. `compare.py` remakes one captured
scan with each later change alone and writes `compare/compare.png` and `report.txt` beside it. On a rendered scan all variants came out much
alike, so the cause has to be found on real videos.

**Found on a real scan (`in_4225`).** The later page reading did most of the harm, the later outline fitting and the stricter final carving some;
the later carving code and object finding gave the same model as Dec 30's, so the main path uses them again. The fallback no longer uses the later
outline fitting or strictness. Suspected in the page reading, not yet shown: the lens estimate (searched from 700 px up, leaning to 1100, on
renders made with 1300 to 1700; the person's phone is near 700). Variant 9 of `compare.py` tests it.

**A scanner for any phone (`in_4228`, `in_4229`).** `lens.py` measures the focal length from the sheet over many frames, searching 350 to 3200 px
with no value preferred, and says when the views cannot tell. The main path prints it for every scan and uses it only with `SCAN_LENS=measured`,
and then only where it is sure and more than a quarter away from the usual 700, so a phone like the person's is worked as before. Not run yet.
To check: rendered films with lenses of several lengths, and `compare.py` row 10 on real scans.

**The lens measurement on rendered films (`in_4233`, `../../scan-stress/lens_check.py`).** True focal, then measured filming from one place /
moved about, px: 500: 619 / 655; 700: 742 / 732; 1000: 1022 / 1022; 1400: 1388 / 1408; 2000: 2050 / 2022. All reported sure. Within 5% from
700 up; 25 to 30% high at 500, which the band around 700 then leaves at 700. Only the measurement was checked, not the models made with it.
(The stress films' lenses were 975 to 1275 px in these units, not 1300 to 1700.)

**Rows 9 and 10 (`in_4235`).** The later page reading is still bad with the old lens guess, so the lens estimate was **not** what harms it. Next
suspect: its new sheet outline finding (`paper_masks`), to be seen in `compare/1` and `compare/9` `reference.png`. The measured lens gave the same
model as Dec 30's on the person's scan.

**The cause in the page reading (`in_4237`).** On the person's scan the later sheet finder cut off the sheet's left side (sheet shape read as 1.464
for A4's 1.414), so everything built on it was off. `page_corners` now lets Dec 30's rule decide first and uses the others only where its outline
has a side that is no edge. Not run yet (rows 7 and 9 of `compare.py`). The measured lens said "unsure" on their real bare film (one viewpoint);
calibration puts their lens at about 696. Their sheet carries personal details: such pictures stay out of the repository.

**After the outline fix (`in_4241`).** Row 9 (usual lens): roughness 4.2, size 116 x 93 x 99, near the base's 4.0 and 116 x 91 x 98. Row 7
(estimated lens): 5.3, 112 x 101 x 100. So the outline was the larger fault and the estimate a second one (the note above that it was not the
lens was too strong). The later page reading now takes the usual 700 px lens. Row 9 still differs from the base by up to 9 mm somewhere. Row 8
predates both fixes.

**A second real scan, a jar (`in_4249`).** The mended page reading and the measured lens give the same model as Dec 30's (rows 7, 9, 10). Stricter
carving, later outline fitting and later depth cutout are again further off (the depth cutout more than on the mug: 127 mm tall against 118).
Later carving code stays within 1.2 mm. The jar's true size has not been measured yet.

**The aim from here (`in_4252`, `in_4253`).** A good part from the outline (profile) method, routinely, on any device and in any conditions;
proportions and surface matter, absolute scale does not; surface detail from depth is worked on elsewhere. `scorecard.py LABEL` remakes every kept
real scan and is how a change is judged. The jar's pits are false (smooth glass). Not run yet.

**First scorecard (`in_4265`), label `now`.** Eleven real scans, all made a model by the main path. Ten mugs look alike (some have a web inside
the handle). The jar's outlines cut off its metal lid, mostly where wooden floor is behind it; that, not the glass, is the first thing to mend.
Suspect, not confirmed: `locate.py` only counts what differs on the sheet, and a tall part's top falls outside it. `stages.py WORKDIR` shows each
step's outline to settle it.

**The jar's lid (from `stages.py`).** `locate.py` found only the jar's lower two thirds (the lid stands out past the sheet), and `depthcut.py`
looked only inside a box made from that, cutting its outlines off flat. `classic/depthcut.py` now raises the box (40 mm at a time, up to 120)
for a view whose outline runs into it; views that end inside are as before. Not run yet.
