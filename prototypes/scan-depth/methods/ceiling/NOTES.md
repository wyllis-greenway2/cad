# ceiling: what feed-forward multi-view models give from frames alone (throwaway, research only)

**To learn:** with non-commercial research models allowed in throwaway trials, how good can camera positions and
dense geometry get from a handful of video frames, with no page? Is it worth it as (i) a page-free camera source,
(ii) a depth source to join with the outline hull?

**Learned (2027-01-01, one real mug video and two rendered bench cases, CPU only):**
- **The owner's mug video is filmed with the page being turned by hand while the room stands still.** On the whole
  frame every model follows the room, not the page: cameras come out almost unmoved (about 65% position error). This
  is not a model fault. Page-free on this style of filming needs everything that does not turn with the object
  blanked out or cropped away first.
- **9:16 phone frames are out of these models' range** (fx and fy come out 15 to 80% apart, VGGT fails outright on
  masked portrait frames). A square crop fixes it (fx = fy within 1%).
- With the page and mug kept and the rest greyed (mask drawn from the page cameras, so this is a ceiling, not a
  pipeline) and a square crop: **VGGT 2.5% position, 1.0 degree; DA3-Large 2.5%, 1.9 degrees** against the page
  pipeline, median over 16 frames. The page pipeline itself is only good to about 2% here (its log: "median 5.0 mm
  apart" between two of its own estimates at 267 mm), so the true error may be smaller; it cannot be told from this video.
- Mug alone (page greyed too): fails (40%). A near-round pale mug does not carry the cameras; the printed page does.
- VGGT on a tight crop round the mug, **no mask**: 3.8%, 2.0 degrees (the page fills the crop, so it wins over the
  room). DA3-Large on the same crops: fails (61%).
- On rendered bench frames (static scene, square crop, 18 frames) DA3-Large cameras are 0.35 to 0.45% and 0.3 degree
  off the truth, focal 1% off. Renders are drawings; believe the mug numbers more.
- **Hollow: yes.** Every fusion shows the mug open and empty down to about 20 to 27 mm above the page in the middle
  (true floor unknown; the pipeline's own guess is 16 mm). The very middle of the floor is a cone no two frames saw.
  The current model.stl is solid to the top (95 mm).
- **Wall and rim:** only VGGT with its *own* cameras keeps the wall up to the rim (about 90 of 95 mm, 3 to 5 mm thick
  in the cut, which is the limit of 1 mm cells, so "thin wall present", not "wall measured"). With the *page's*
  cameras and one scale per frame, the smooth upper quarter of the wall vanishes in every model: depth and page
  cameras disagree there by more than the wall is thick. On the bench cup the same recipe keeps the wall.
  So on real video the model's depth goes with the model's cameras; lay the whole result over the page frame as
  one rigid piece, do not re-project depth map by depth map.
- **Handle hole:** open in VGGT and DA3-Large with own cameras; mostly lost with page cameras.
- **Embossed pattern: no.** DA3 depth is smooth there; VGGT shows a 14 px grid that is its own patch pattern, not the
  mug's. A depth map is 504 px across; the mug wall gets about 0.4 to 0.6 mm a pixel at best.
- Bench, hull carved by DA3-Large depth with the bench's noisy page cameras (18 frames):
  cup volume overlap 0.24 -> 0.75 (0.79 with 1 mm kept back), cavity recall 0.99, but 13 to 23% of the true wall
  carved away; relief block 0.84 -> 0.98, surface p95 6.8 -> 0.5 mm. The block's 2 mm grooves and 1.5 mm raised ring
  are **not** there (flat top), only the cap the outlines leave is gone.

**Verdict.** (i) Page-free cameras: promising but not free. Needs a square crop, the moving background removed
(a cutout of "object + what it stands on", not built here), and 2.5% / 1 to 2 degrees on the one real video is about
10 times worse than the page's 1 px; fine for a rough hull, not for fine carving, unless refined afterwards.
Licence blocks the good ones (see below). (ii) Depth for hollows: yes for cavities a few centimetres wide (cup
inside, cap on flat tops); no for relief of 1 to 2 mm. Best used as the model's own rigid reconstruction laid over
the hull, used only to remove what outlines cannot.

## Files
- `run_case.py CASE_DIR [--model da3-base|da3-large|vggt]`: frames in, one npz out (cameras, depth maps, points).
  Follows no bench format itself; `bench_case.py` wraps it for bench cases.
- `bench_case.py CASE`: bench case -> camera error, hull carved by depth, `bench/score.py` numbers.
- `bench_section.py`: cut of a bench result against truth and hull.
- `pick_frames.py`, `mask_frames.py`, `crop_frames.py`, `eval_mug.py`: the real mug (frames stay in the scratchpad:
  the page is a personal document).
- `pictures/`: no page texture in any of them (colour = surface direction; cuts are grey on white).
  - `mug_views_*`: rows 1-2 the fused result from 25 and 60 degrees up, row 3 the current outline model.
  - `mug_section_*`: vertical cuts through the mug's middle. Red = current model.stl (solid inside). Dark grey =
    behind a surface some frame saw. Light grey = seen by fewer than two frames (unknown). White = seen empty.
  - `bench_*`: grey = result, red = truth, blue = outline hull.
- Weights, code of the models, frames, results: `/tmp/claude-0/s/895284824290/scratchpad/ceiling/` (`CEILING_HOME`).

## Models and licences
| model | weights | licence of weights | code | ran |
|---|---|---|---|---|
| VGGT-1B | huggingface `facebook/VGGT-1B` (5.0 GB) | **CC BY-NC 4.0** (research only) | github facebookresearch/vggt (its own VGGT licence file) | yes |
| Depth Anything 3 Large | `depth-anything/DA3-LARGE` (1.6 GB) | **CC BY-NC 4.0** | github ByteDance-Seed/Depth-Anything-3, Apache-2.0 | yes |
| Depth Anything 3 Base | `depth-anything/DA3-BASE` (0.5 GB) | **Apache-2.0** | same | yes |
| MASt3R / DUSt3R | `naver/...` | CC BY-NC-SA 4.0 | | not run |
| MoGe, Depth Anything V2 metric | | | | not run (single view: the `mono` method's ground) |

None of these is a dependency of anything; nothing outside this folder uses them. DA3-Base is the only one whose
licence would allow product use, and it is the weakest (below). `facebook/VGGT-1B-Commercial` exists but is gated; not tried.

Getting them here: `download.pytorch.org` is refused by the proxy, so torch came from PyPI (the CUDA build, 5.5 GB
venv, runs on CPU). Hugging Face's xet host (`cas-server.xethub.hf.co`) is refused and `huggingface_hub` gets 429 on
its HEAD calls; plain `curl -L https://huggingface.co/<repo>/resolve/main/model.safetensors` works.
torch 2.16 has no `torch.jit.script`; `run_case.py` puts a stand-in there for DA3. DA3's own `api.py` wants
a dozen extra packages; `run_case.py` builds the network from the repo's yaml instead.

## CPU time and memory (2 threads, machine shared with other jobs, so +-30%)
| model | frames x size | forward | peak memory |
|---|---|---|---|
| DA3-Base | 16 x 280x504 | 31 s | 3.4 GB |
| DA3-Base | 16 x 504x504 | 71-81 s | 4.5 GB |
| DA3-Large | 16 x 280x504 | 87 s | 6.5 GB |
| DA3-Large | 16 x 504x504 | 197-258 s | 8.3 GB |
| DA3-Large | 24 x 504x504 | 540-553 s | 9.0 GB |
| VGGT-1B | 16 x 294x518 | 220 s | 9.7 GB |
| VGGT-1B | 16 x 518x518 | 603 s | 10.3 GB |

Time grows faster than the frame count (every frame looks at every other). VGGT with 24 square frames was not
tried: it would not fit in this machine's 15 GB beside the other jobs.

## Real mug: cameras against the page pipeline
16 frames (the sharpest of 16 equal stretches of the 321 located frames; consecutive ones are 4 to 147 degrees apart),
one similarity laid over the camera centres, position error as a share of the camera-to-mug distance (median 267 mm).
Rotation is compared with the page camera turned to the crop's middle, so an off-centre crop does not count.

| frames | model | position median / max | rotation median / max | focal (page: 698) |
|---|---|---|---|---|
| whole 9:16 frame | DA3-Base | 67% / 110% | 115 / 169 deg | 670 x 795 |
| whole 9:16 frame | DA3-Large | 66% / 113% | 114 / 174 deg | 748 x 883 |
| whole 9:16 frame | VGGT | not run (stopped: memory, see below) | | |
| 9:16, page+mug kept, rest grey | DA3-Base | 29% / 148% | 11 / 166 deg | 1325 x 1653 |
| 9:16, page+mug kept | DA3-Large | 9.2% / 24% | 4.4 / 59 deg | 858 x 1034 |
| 9:16, page+mug kept | VGGT | 65% / 107% | 77 / 107 deg | 866 x 1538 |
| square, page+mug kept | DA3-Base | 5.1% / 7.8% | 4.6 / 8.6 deg | |
| square, page+mug kept | **DA3-Large** | **2.5% / 6.6%** | **1.9 / 3.4 deg** | 734 x 732 |
| square, page+mug kept | **VGGT** | **2.5% / 4.8%** | **1.0 / 2.3 deg** | 725 x 723 |
| square, page+mug kept, 24 frames | DA3-Large | 2.9% / 6.5% | 1.5 / 3.4 deg | |
| square, mug alone kept | DA3-Large | 40% / 86% | 36 / 166 deg | 1120 x 1122 |
| tight square round the mug, no mask | VGGT | 3.8% / 10.5% | 2.0 / 3.6 deg | 698 x 693 |
| tight square round the mug, no mask | DA3-Large | 61% / 100% | 30 / 162 deg | 672 x 681 |

24 frames were no better than 16.

## Real mug: depth
- Flat page round the mug, model depth against the page plane seen from the page cameras, after one scale per frame:
  VGGT (square, masked) 0.6 mm median, 1.4 mm worst frame; DA3-Large (tight crop) 2.3 mm (1.8 with an offset too);
  DA3-Base 2.9 mm (2.0). This is on flat printed paper, the easy part.
- Middle of the mug, first solid cell under the opening: 19 to 34 mm above the page depending on model and cameras
  (hull: 95 mm). Those cells are "fewer than two frames saw this", not a measured floor.
- See `pictures/mug_section_vggt_own_cameras.png` (best), `..._vggt_page_cameras.png` and
  `..._da3-large_zoom_page_cameras.png` (upper wall lost), `..._da3-large_own_cameras.png` (wall to about 75 mm).
- Doubt: the similarity is fitted on 16 camera centres, so the fused mug sits 2 to 5 mm inside the hull in places;
  that is the alignment, it says nothing about which of the two is the right size.

## Bench (rendered, truth known)
`bench_case.py`, 18 frames over the three rings, middle 540 px square. "page cameras" = the bench's noisy cameras
(2.5 mm, 0.3 degree). Result = baseline `hull_noisy` with everything the fused depth sees through removed.

| case | what | volume overlap | cavity recall | false carve | extra | to truth p95 mm | from truth p95 mm |
|---|---|---|---|---|---|---|---|
| cup textured clean | outline hull (baseline hull_noisy) | 0.24 | 0.00 | 0.00 | 3.17 | 13.4 | 6.0 |
| | + DA3-Large depth, page cameras | 0.75 | 0.99 | 0.23 | 0.03 | 1.75 | 2.61 |
| | same, 1 mm kept back | 0.79 | 0.98 | 0.13 | 0.10 | 1.69 | 2.02 |
| | + DA3-Large depth, its own cameras | 0.53 | 0.99 | 0.45 | 0.04 | 1.94 | 3.71 |
| cup plain phone | outline hull | 0.24 | 0.00 | 0.00 | 3.18 | 13.1 | 6.0 |
| | + DA3-Large depth, page cameras | 0.64 | 0.94 | 0.24 | 0.18 | 2.09 | 2.20 |
| relief block textured clean | outline hull | 0.84 | 0.00 | 0.00 | 0.18 | 6.79 | 6.64 |
| | + DA3-Large depth, page cameras | 0.98 | 0.92 | 0.01 | 0.01 | 0.53 | 1.19 |
| | + DA3-Large depth, its own cameras | 0.92 | 0.99 | 0.06 | 0.02 | 1.47 | 1.59 |

DA3-Large cameras against the true ones (page-free, static rendered scene): cup textured clean 0.35% / 0.27 deg
(focal 988.5 for 995.6), cup plain phone 0.73% / 0.48 deg, relief block 0.45% / 0.33 deg (medians; worst frame
1.45% and 1.0 deg). Forward pass 18 x 504x504: 358 to 572 s, 8.4 GB.

- `pictures/bench_cup_da3-large_page_cameras.png`: wall and floor are there, 1 to 2 mm ragged; the floor is carved
  about 3 mm too deep in places with one hole through it, and a small unseen bump stays in the middle.
- `pictures/bench_relief_da3-large_page_cameras.png`: the cap is gone and the top is flat to about 0.5 mm, but the
  grooves, the raised ring and the sunk disc are missing, and a few 1 mm nicks appear on the sides that are not real.
- The phone case's lens bend (0.06, -0.12) was ignored in the fusion (frames were not straightened), which is part
  of its 4 mm page misfit.

- Tuning on the cup only: keeping 1 mm back (`--bias 1`) gives 0.79 overlap, false carve 0.13; 2 mm: 0.77, 0.08.
- On the bench the page cameras beat the model's own for the carve (cup 0.75 against 0.53). On the real mug it was
  the other way round. The bench's noisy cameras are better than the real page pipeline's (0.3 degree, independent
  errors), and a render has no shine. Not resolved further.

## Not run
- MASt3R, DUSt3R, MoGe, Depth Anything V2, VGGT-Commercial, DA3 Giant / Nested (6.8 GB).
- VGGT on the bench (cup, 16 x 518x518): killed by the machine for memory at about 8.3 GB while other jobs were
  running; another job's process died in the same moment. VGGT was not started again after that, so VGGT on the
  whole 9:16 mug frames without a mask, and VGGT on the relief block, were not run either.
- VGGT with more than 16 frames; any model with more than 24.
- A real cutout model for "object + page" (the masks here come from the page cameras).
- bare.webm was not used. No second real video exists.
- Bench: only the cases in the table (DA3-Large only; DA3-Base and VGGT not scored); the mug, bowl, lump, pocket box,
  plate and bracket cases were not run.
- No refinement of the model's cameras (bundle adjustment on its own matches), which is the obvious next step
  if page-free is pursued.
- No tests of `app/`; nothing outside this folder was written.
