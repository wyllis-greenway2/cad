# Track "shading": what light and shade add to the outline carve

Throwaway prototype (Python). Everything here runs on the bench in `../../BENCH.md`; numbers come from scripts in
this folder, scored by `bench/score.py`. Big files are in `DATA/shading/` and in the case folders.

The render has ONE soft lamp that never moves, and a fixed share of light from all round. Most of what works below
leans on that. See "What depends on the render's simple light" before believing any of it for a real room.

## Files
| file | what it does |
|---|---|
| `common.py` | brightness of surface points as each frame saw them (`gather`), mesh helpers |
| `shadow.py` | map of the paper's light round the object, the lamp's direction from the page shadow, page-shadow carving (idea c) |
| `shadow_ideal.py` | ceiling for idea c: the true shadow of the true shape |
| `light.py` | lamp direction from shading alone (worse than from the page shadow; kept as a record) |
| `relief.py` | fine relief on a coarse mesh: "darker is deeper" and "shade is slope" (idea a) |
| `tune.py`, `peek.py` | try settings of relief.py on a cached observation; pictures of the relief faces |
| `wavy.py` | an extra test shape with smooth bumps, rendered into `DATA/shading/extra` (the bench is not touched) |
| `detect.py` | is "darker than predicted" a sign that the outline model is wrong there (idea b) |
| `selfshadow.py` | **the result of this track**: carving hollows with the object's own shadows |
| `lamps.py`, `multilamp.py` | the same object filmed again with the lamp elsewhere; carving with several lamps |
| `flatten.py` | shape from shading to pull the caps over flat tops down (roof only); the whole-model version failed |
| `combine.py` | solid in both the shadow carve and the flattened roof |
| `run_all.py`, `table.py` | everything on every default case; tables from `DATA/shading/results.jsonl` |
| `pictures.py` | cross-sections: truth, outline model, result |

## What a run reads (fairness)
- "noisy" rows: frames, `K`, `dist`, the noisy cameras, and `hull_noisy_strict.npz`. That hull was carved by the
  bench from the TRUE outlines with the noisy cameras, so outlines are still truth. Nothing else from truth.
- "true" rows: the true cameras and `hull.npz`. A ceiling.
- The lamp's direction is always found from the frames (page shadow), never read from `meta.json`.
- "upper bound" rows say so: they start from a coarse shape made from the truth's formula.


## Short version
1. **Carving with the object's own shadows works and is the result of this track** (`selfshadow.py`). With one lamp
   it digs 38 to 40% of a cup's or mug's hollow and 56% of the pocket box's pocket, from noisy cameras, on plain
   phone frames and on textured clean frames alike, and leaves the seven shapes without a dark hollow untouched.
   Three captures with the lamp in three places dig 58% of the cup. It cannot reach the floor of a deep hollow
   and does nothing in a hollow the lamp lights fully (the bowl).
2. **The lamp's direction comes out of the page shadow to 0.3 to 2.8 degrees off the true direction over the 40 runs (median 0.8).** Everything else here stands on that.
3. **The page shadow as one more outline (idea c) is useless here**: even the true shadow of the true shape removes
   0.00 to 0.01% of what the outlines leave (0.9% on the lump). Stopped.
4. **"Darker than predicted" (idea b) finds dark hollows well and nothing else**: cup, mug, pocket box yes; caps on
   flat tops, the bracket's inner corner, the plate's hole and the lit bowl no.
5. **Fine relief (idea a) is two different problems.** Crisp relief (grooves, steps) shows as small shadows, and
   "darker is deeper" recovers grooves only. Smooth relief shows as shade, and "shade is slope" recovers a third of
   it from an outline model (0.68 to 0.44 mm with noisy cameras) and over half from a perfect coarse shape. Each
   rule harms the other kind. Pressed onto every default shape the relief step makes the bench's numbers slightly
   WORSE (volume overlap down by up to 0.027 in all 40 runs), because the hull's own errors are much bigger than the relief.
6. **Shape from shading on the cap of a flat top helps** (`flatten.py`, only the roof may move): on block,
   cylinder and relief block it removes 35 to 56% of the cap (block 0.938 to 0.958 volume overlap, surface 95% 4.3
   to 2.8 mm). Let loose on the whole model it eats the sides. It is slow, stalls half way, shaves the cup's
   rim, and was run on seven cases only.

## The lamp's direction (`shadow.py`)
- Every second view is laid flat on the page in 0.5 mm cells, cells hidden by the outline model are left out, the
  median over views is taken. The paper's level is the brightest value within 3 mm (print is thin), divided by
  the level far away. Full shadow reads about 0.35 in this render.
- The lamp's direction is the one whose shadow of the outline model best covers the dark paper (search over
  compass angle and height, overlap / union).
- Result: 0.3 to 2.8 degrees off the true direction over the 40 runs (median 0.8). Worst: the plate with a hole (1.9 to 2.8 degrees), which is only 12 mm high and throws a short shadow.
- From shading alone (`light.py`: brightness as a plane in the normal) the answer was 10 to 34 degrees off on block
  and cylinder: the light from all round is stronger on faces that look up, and that reads as a higher lamp.

## Idea c: the page shadow as an outline seen from the lamp. Fails.
- `shadow_ideal.py` (ceiling, all truth): a cell of the outline model is proven empty when the lamp's ray through
  it reaches the page and the lamp without touching the TRUE shape. That removes 0.00 to 0.01% of the wrong volume
  on nine shapes and 0.87% on the lump (of 4.3 cm3), with either hull.
- With the real shadow map and the found light: 0.00% on all 40 runs, and no true solid cut (`table.py shadow`).
- Why: the lamp stands 57 degrees up, between the camera rings at 45 and 65. Its outline adds nothing to 72 camera
  outlines, and an outline from outside never sees into a hollow anyway.
- A lamp far lower than the lowest camera ring (20 degrees) would be one extra low view. Not tested.

## Idea b: darker than the outline model's own shading predicts (`detect.py`)
Per corner of the outline model (1 mm apart): `dark` = 1 - seen / predicted, `misfit` = its size without sign,
`spread` = how much the views disagree (quartile range / median; this is the stereo track's cue, here for
comparison). A corner is WRONG when it is more than 2 mm from the true surface. AUC is the chance that a wrong
corner scores higher than a right one (0.5 = useless). Cuts are fixed, not tuned per case.
Noisy cameras, hull_noisy_strict (true cameras give the same picture; `table.py detect`):

| case | cameras | corners wrong | AUC dark | AUC misfit | AUC spread | dark > 0.3: precision / recall | spread > 0.35 | either |
|---|---|---|---|---|---|---|---|---|
| block__textured__clean | noisy | 16% | 0.54 | 0.36 | 0.91 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| cylinder__textured__clean | noisy | 11% | 0.58 | 0.45 | 0.92 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| cup__textured__clean | noisy | 13% | 0.83 | 0.90 | 0.99 | 0.86 / 0.72 | 0.74 / 1.00 | 0.70 / 1.00 |
| mug__textured__clean | noisy | 11% | 0.94 | 0.88 | 0.99 | 0.57 / 0.85 | 0.68 / 1.00 | 0.50 / 1.00 |
| bowl__textured__clean | noisy | 42% | 0.65 | 0.37 | 0.91 | 0.63 / 0.21 | 0.79 / 0.58 | 0.69 / 0.58 |
| bracket__textured__clean | noisy | 21% | 0.47 | 0.47 | 0.87 | 0.24 / 0.01 | 0.42 / 0.03 | 0.32 / 0.03 |
| plate_hole__textured__clean | noisy | 34% | 0.53 | 0.33 | 0.85 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| pocket_box__textured__clean | noisy | 18% | 0.71 | 0.72 | 0.96 | 0.94 / 0.43 | 0.87 / 0.63 | 0.87 / 0.63 |
| relief_block__textured__clean | noisy | 18% | 0.55 | 0.38 | 0.87 | 0.00 / 0.00 | 0.25 / 0.06 | 0.23 / 0.06 |
| lump__textured__clean | noisy | 4% | 0.74 | 0.66 | 1.00 | 0.70 / 0.12 | 0.00 / 0.00 | 0.70 / 0.12 |
| block__plain__phone | noisy | 14% | 0.33 | 0.55 | 0.15 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| cylinder__plain__phone | noisy | 11% | 0.53 | 0.74 | 0.07 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| cup__plain__phone | noisy | 13% | 0.85 | 0.93 | 0.99 | 0.91 / 0.75 | 0.46 / 1.00 | 0.45 / 1.00 |
| mug__plain__phone | noisy | 11% | 0.94 | 0.90 | 0.99 | 0.65 / 0.83 | 0.39 / 1.00 | 0.36 / 1.00 |
| bowl__plain__phone | noisy | 41% | 0.65 | 0.42 | 0.76 | 0.75 / 0.20 | 0.77 / 0.54 | 0.72 / 0.55 |
| bracket__plain__phone | noisy | 21% | 0.44 | 0.44 | 0.28 | 0.20 / 0.01 | 0.01 / 0.00 | 0.02 / 0.01 |
| plate_hole__plain__phone | noisy | 33% | 0.47 | 0.26 | 0.28 | 0.00 / 0.00 | 0.00 / 0.00 | 0.00 / 0.00 |
| pocket_box__plain__phone | noisy | 17% | 0.71 | 0.74 | 0.72 | 0.97 / 0.45 | 0.44 / 0.63 | 0.44 / 0.63 |
| relief_block__plain__phone | noisy | 18% | 0.43 | 0.51 | 0.30 | 0.00 / 0.00 | 0.10 / 0.07 | 0.10 / 0.07 |
| lump__plain__phone | noisy | 4% | 0.90 | 0.82 | 0.82 | 0.85 / 0.08 | 0.09 / 0.07 | 0.17 / 0.16 |

- Dark hollows: precision 0.57 to 0.97 at recall 0.43 to 0.85 (cup, mug, pocket box). Good enough to tell a depth or
  stereo method where to dig, and it is what the shadow carving below starts from.
- Caps on flat tops (block, cylinder, relief block), the bracket's inner corner, the plate's hole: AUC 0.33 to 0.58.
  Darkness says nothing there. Through the plate's hole the views see white paper, brighter than predicted.
- The bowl is lit inside: recall 0.20.
- `spread` is strong on textured shapes everywhere (AUC 0.85 to 1.00) and on plain shapes only over hollows
  (0.07 to 0.30 on plain caps): on one even colour the views agree whatever the depth.
- `dark` is less exact on the mug (precision 0.57 to 0.65). Not looked into; the handle's shadow on the body
  (a real shadow on a right surface) is the likely cause.

## Self-shadow carving (`selfshadow.py`): the result
The idea (Savarese and others called it shadow carving). The outline model is an outer bound. A pixel is DARK when
no lamp light reaches what it shows. Along its line of sight, a cell of the model that the lamp can reach (judged
on the model) cannot be what the pixel shows, so it is empty. Remove such cells up to the first cell the model
itself shades; removing cells lets the lamp further in; repeat until nothing changes (20 to 40 rounds).
What is left in a hollow is bounded by the lamp's rays past the rim, and by what the cameras' lines can reach.
- Dark means below (level of the model's faces that look away from the lamp) + 0.15 * (lamp strength), both fitted
  on the outline model's own shading. Frames blurred 1.5 px. Every second frame (36 views).
- "The lamp reaches a cell": the model turned so that the lamp's direction is a grid axis, then a running OR.
  The model's own skin within 1.5 mm does not count as shade.
- Guards, each added after a failure that is written down under "What failed":
  - a line may start carving only where the model's skin faces the lamp (n . L > 0.3);
  - a line that would be carved right through is left alone;
  - a cell needs two views;
  - cells within 3 mm of skin that does not face the lamp are never removed;
  - only pixels 2 px inside the model's outline count.
- Output: the hull's own field with the removed cells cut out (single cells dropped, edge smoothed 0.7 mm), meshed
  by the bench's `mesh_of`, one closed surface. Time: 15 to 90 s a case.
- Settings `near` (2.5, 1.5, 1.0 tried) was chosen on cup and pocket box with truth in view. The others were set
  once by reasoning and not tuned.

All default cases (`run_all.py what=selfshadow`, scored by `bench/score.py`). "noisy" = noisy cameras on
hull_noisy_strict; "true" = true cameras on hull. Distances are median / 95% in mm. These meshes are
`<case>/result_shading.npz` (noisy) and `<case>/result_shading_truecams.npz`.

| case | cameras | run | volume overlap | cavity recall | false carve | result to truth median / 95% | truth to result median / 95% |
|---|---|---|---|---|---|---|---|
| block__textured__clean | noisy | outline | 0.934 | 0.07 | 0.011 | 0.20 / 4.38 | 0.20 / 4.02 |
| | | shadow carve | 0.934 | 0.07 | 0.011 | 0.20 / 4.38 | 0.20 / 4.02 |
| cylinder__textured__clean | noisy | outline | 0.945 | 0.04 | 0.020 | 0.26 / 3.52 | 0.26 / 3.39 |
| | | shadow carve | 0.945 | 0.04 | 0.020 | 0.26 / 3.52 | 0.26 / 3.39 |
| cup__textured__clean | noisy | outline | 0.225 | 0.00 | 0.089 | 0.28 / 13.03 | 0.74 / 6.00 |
| | | shadow carve | 0.316 | 0.39 | 0.090 | 0.36 / 15.60 | 0.59 / 6.00 |
| mug__textured__clean | noisy | outline | 0.251 | 0.00 | 0.081 | 0.29 / 11.35 | 0.56 / 6.00 |
| | | shadow carve | 0.348 | 0.39 | 0.081 | 0.35 / 13.73 | 0.50 / 6.00 |
| bowl__textured__clean | noisy | outline | 0.204 | 0.01 | 0.060 | 0.35 / 32.20 | 0.45 / 4.91 |
| | | shadow carve | 0.204 | 0.01 | 0.060 | 0.35 / 32.20 | 0.45 / 4.91 |
| bracket__textured__clean | noisy | outline | 0.811 | 0.05 | 0.026 | 0.23 / 6.31 | 0.25 / 5.97 |
| | | shadow carve | 0.811 | 0.05 | 0.026 | 0.23 / 6.31 | 0.25 / 5.97 |
| plate_hole__textured__clean | noisy | outline | 0.818 | 0.09 | 0.018 | 0.21 / 5.20 | 0.21 / 4.45 |
| | | shadow carve | 0.823 | 0.12 | 0.018 | 0.21 / 4.86 | 0.21 / 4.17 |
| pocket_box__textured__clean | noisy | outline | 0.777 | 0.01 | 0.010 | 0.25 / 5.37 | 0.34 / 15.40 |
| | | shadow carve | 0.876 | 0.56 | 0.017 | 0.28 / 4.16 | 0.32 / 7.97 |
| relief_block__textured__clean | noisy | outline | 0.917 | 0.05 | 0.010 | 0.20 / 4.90 | 0.24 / 4.88 |
| | | shadow carve | 0.917 | 0.05 | 0.010 | 0.21 / 4.96 | 0.24 / 4.88 |
| lump__textured__clean | noisy | outline | 0.962 | 0.05 | 0.020 | 0.24 / 0.73 | 0.25 / 1.00 |
| | | shadow carve | 0.962 | 0.05 | 0.020 | 0.24 / 0.73 | 0.25 / 1.00 |
| block__plain__phone | noisy | outline | 0.938 | 0.07 | 0.007 | 0.12 / 4.31 | 0.13 / 3.95 |
| | | shadow carve | 0.938 | 0.07 | 0.007 | 0.12 / 4.31 | 0.13 / 3.95 |
| cylinder__plain__phone | noisy | outline | 0.946 | 0.08 | 0.021 | 0.27 / 3.42 | 0.27 / 3.29 |
| | | shadow carve | 0.946 | 0.08 | 0.021 | 0.27 / 3.42 | 0.27 / 3.29 |
| cup__plain__phone | noisy | outline | 0.227 | 0.00 | 0.078 | 0.27 / 13.37 | 0.65 / 6.00 |
| | | shadow carve | 0.319 | 0.38 | 0.079 | 0.34 / 15.67 | 0.55 / 6.00 |
| mug__plain__phone | noisy | outline | 0.255 | 0.00 | 0.071 | 0.25 / 10.80 | 0.54 / 6.00 |
| | | shadow carve | 0.356 | 0.40 | 0.073 | 0.32 / 14.08 | 0.47 / 6.00 |
| bowl__plain__phone | noisy | outline | 0.205 | 0.01 | 0.059 | 0.34 / 31.90 | 0.47 / 4.89 |
| | | shadow carve | 0.205 | 0.01 | 0.059 | 0.34 / 31.90 | 0.47 / 4.89 |
| bracket__plain__phone | noisy | outline | 0.820 | 0.04 | 0.015 | 0.25 / 6.39 | 0.27 / 5.99 |
| | | shadow carve | 0.820 | 0.04 | 0.015 | 0.25 / 6.39 | 0.27 / 5.99 |
| plate_hole__plain__phone | noisy | outline | 0.820 | 0.05 | 0.013 | 0.17 / 5.23 | 0.17 / 4.48 |
| | | shadow carve | 0.824 | 0.09 | 0.013 | 0.17 / 4.96 | 0.17 / 4.19 |
| pocket_box__plain__phone | noisy | outline | 0.776 | 0.03 | 0.008 | 0.22 / 5.21 | 0.31 / 15.47 |
| | | shadow carve | 0.867 | 0.56 | 0.022 | 0.27 / 4.91 | 0.29 / 7.94 |
| relief_block__plain__phone | noisy | outline | 0.921 | 0.07 | 0.007 | 0.16 / 4.80 | 0.19 / 4.69 |
| | | shadow carve | 0.921 | 0.07 | 0.007 | 0.16 / 4.75 | 0.19 / 4.69 |
| lump__plain__phone | noisy | outline | 0.962 | 0.07 | 0.021 | 0.27 / 0.69 | 0.27 / 1.00 |
| | | shadow carve | 0.962 | 0.07 | 0.021 | 0.27 / 0.69 | 0.27 / 1.00 |
| block__textured__clean | true | outline | 0.938 | 0.02 | 0.003 | 0.11 / 4.32 | 0.11 / 4.02 |
| | | shadow carve | 0.938 | 0.02 | 0.003 | 0.11 / 4.32 | 0.11 / 4.02 |
| cylinder__textured__clean | true | outline | 0.958 | 0.02 | 0.007 | 0.10 / 3.54 | 0.10 / 3.41 |
| | | shadow carve | 0.958 | 0.02 | 0.007 | 0.10 / 3.54 | 0.10 / 3.41 |
| cup__textured__clean | true | outline | 0.240 | 0.00 | 0.025 | 0.09 / 12.84 | 0.17 / 6.00 |
| | | shadow carve | 0.343 | 0.40 | 0.025 | 0.12 / 15.42 | 0.16 / 6.00 |
| mug__textured__clean | true | outline | 0.267 | 0.00 | 0.022 | 0.09 / 10.79 | 0.16 / 6.00 |
| | | shadow carve | 0.371 | 0.39 | 0.022 | 0.12 / 13.88 | 0.15 / 6.00 |
| bowl__textured__clean | true | outline | 0.213 | 0.00 | 0.016 | 0.10 / 32.00 | 0.15 / 5.00 |
| | | shadow carve | 0.213 | 0.00 | 0.016 | 0.10 / 32.00 | 0.15 / 5.00 |
| bracket__textured__clean | true | outline | 0.823 | 0.01 | 0.006 | 0.18 / 6.45 | 0.19 / 6.08 |
| | | shadow carve | 0.823 | 0.01 | 0.006 | 0.18 / 6.45 | 0.19 / 6.08 |
| plate_hole__textured__clean | true | outline | 0.817 | 0.02 | 0.006 | 0.14 / 5.34 | 0.13 / 4.63 |
| | | shadow carve | 0.823 | 0.06 | 0.006 | 0.13 / 5.05 | 0.13 / 4.30 |
| pocket_box__textured__clean | true | outline | 0.781 | 0.00 | 0.003 | 0.09 / 5.14 | 0.12 / 15.15 |
| | | shadow carve | 0.880 | 0.55 | 0.011 | 0.11 / 4.41 | 0.12 / 7.94 |
| relief_block__textured__clean | true | outline | 0.922 | 0.02 | 0.002 | 0.15 / 4.89 | 0.17 / 4.91 |
| | | shadow carve | 0.922 | 0.02 | 0.002 | 0.15 / 4.90 | 0.17 / 4.91 |
| lump__textured__clean | true | outline | 0.975 | 0.03 | 0.007 | 0.09 / 0.35 | 0.09 / 1.13 |
| | | shadow carve | 0.975 | 0.03 | 0.007 | 0.09 / 0.35 | 0.09 / 1.13 |
| block__plain__phone | true | outline | 0.940 | 0.02 | 0.003 | 0.11 / 4.38 | 0.12 / 4.11 |
| | | shadow carve | 0.940 | 0.02 | 0.003 | 0.11 / 4.38 | 0.12 / 4.11 |
| cylinder__plain__phone | true | outline | 0.957 | 0.02 | 0.007 | 0.10 / 3.56 | 0.11 / 3.47 |
| | | shadow carve | 0.957 | 0.02 | 0.007 | 0.10 / 3.56 | 0.11 / 3.47 |
| cup__plain__phone | true | outline | 0.240 | 0.00 | 0.024 | 0.09 / 12.99 | 0.17 / 6.00 |
| | | shadow carve | 0.341 | 0.39 | 0.025 | 0.11 / 15.65 | 0.16 / 6.00 |
| mug__plain__phone | true | outline | 0.268 | 0.00 | 0.021 | 0.10 / 10.73 | 0.16 / 6.00 |
| | | shadow carve | 0.371 | 0.39 | 0.022 | 0.12 / 13.87 | 0.16 / 6.00 |
| bowl__plain__phone | true | outline | 0.213 | 0.00 | 0.018 | 0.10 / 32.27 | 0.15 / 5.00 |
| | | shadow carve | 0.213 | 0.00 | 0.018 | 0.10 / 32.27 | 0.15 / 5.00 |
| bracket__plain__phone | true | outline | 0.823 | 0.01 | 0.006 | 0.17 / 6.49 | 0.19 / 6.08 |
| | | shadow carve | 0.823 | 0.01 | 0.006 | 0.17 / 6.49 | 0.19 / 6.08 |
| plate_hole__plain__phone | true | outline | 0.820 | 0.02 | 0.006 | 0.13 / 5.20 | 0.13 / 4.54 |
| | | shadow carve | 0.825 | 0.05 | 0.006 | 0.14 / 4.95 | 0.13 / 4.23 |
| pocket_box__plain__phone | true | outline | 0.778 | 0.01 | 0.003 | 0.13 / 5.30 | 0.18 / 15.29 |
| | | shadow carve | 0.872 | 0.54 | 0.014 | 0.15 / 4.59 | 0.17 / 8.04 |
| relief_block__plain__phone | true | outline | 0.923 | 0.02 | 0.002 | 0.15 / 4.85 | 0.17 / 4.85 |
| | | shadow carve | 0.923 | 0.02 | 0.002 | 0.15 / 4.82 | 0.17 / 4.85 |
| lump__plain__phone | true | outline | 0.975 | 0.03 | 0.007 | 0.09 / 0.30 | 0.09 / 1.14 |
| | | shadow carve | 0.975 | 0.03 | 0.007 | 0.09 / 0.30 | 0.09 / 1.14 |

Read with it:
- Surface distance "result to truth" 95% gets WORSE on cup and mug (cup 13.4 to 15.7 mm, mug 10.8 to 14.1) while
  everything else gets better. The carved hollow has a new surface (the wedge's floor) far from any true surface,
  and it is counted now; before, that region had no surface at all. Volume overlap, cavity recall and "truth to
  result" are the fair reading.
- Of the volume removed, the share that was true solid: cup and mug 0.2 to 0.4%, pocket box 4.0 to 7.5%, plate 0%.
  The pocket box's share is a tunnel into one pocket wall, see "What failed".
- On the relief block it removes 0.6 to 1.0 cm3, in the grooves (0.1 to 6.5% of it true solid): too little to
  move the score.
- Seven shapes have no dark hollow: nothing is removed and the score is the baseline's to the last digit.
- The bowl is not helped at all: the lamp lights its whole inside, so no pixel is dark.

### Several lamp directions (`lamps.py`, `multilamp.py`)
The cup (plain, phone) rendered twice more with the lamp turned 120 and 240 degrees round the upright axis, then
carved one capture after the other into one model. Noisy cameras, hull_noisy_strict. The three captures share the
same camera path and camera noise (same seed), so this is "one video, three lamps", kinder than three real videos.

| after lamp | volume overlap | cavity recall | false carve | extra | result to truth median / 95% / 99% | truth to result |
|---|---|---|---|---|---|---|
| outline baseline | 0.227 | 0.00 | 0.078 | 3.057 | 0.27 / 13.37 / 25.35 | 0.65 / 6.00 / 6.00 |
| 1 | 0.319 | 0.38 | 0.079 | 1.888 | 0.34 / 15.67 / 25.73 | 0.55 / 6.00 / 6.00 |
| 2 | 0.359 | 0.49 | 0.079 | 1.564 | 0.38 / 15.29 / 24.26 | 0.51 / 6.00 / 6.00 |
| 3 | 0.405 | 0.58 | 0.079 | 1.272 | 0.40 / 14.30 / 23.38 | 0.48 / 6.00 / 6.00 |

What is left is a cone in the middle of the floor (no lamp ray past the rim reaches it from 57 degrees up) and a
skin along the walls. A real capture gets this for free if object and page turn under a fixed lamp (the app's
turntable way of filming): the lamp's direction then changes in the page's frame from frame to frame, and the
page shadow gives it per frame. Not built, not tested.

## Idea a: fine relief (`relief.py`)
Each corner of the coarse mesh (split to 0.5 mm) gets the median brightness of the views that see it. Two readings:
- **darker is deeper** (`dark=4`): brightness against the level of its 4 mm neighbourhood's tops; a loss under 20%
  counts as nothing; depth = 4 mm * loss. This is the Impression tool's rule (`detail.ts`), with its "faint goes
  to nothing" and "level the tops".
- **shade is slope** (`gain=1`): brightness minus the coarse model's fitted shading is the slope of the height
  along the lamp's direction in the surface; heights by least squares, one equation per triangle; `under=1`
  shifts the result under the coarse surface (an outline model is an outer bound).

Measured on the two relief faces only, mean distance truth to result, mm (`tune.py`; not a bench score):

| shape, capture | coarse shape, cameras | face | coarse | darker is deeper | shade is slope |
|---|---|---|---|---|---|
| relief_block plain phone (crisp) | relief-free block from the formula, true (UPPER BOUND) | top | 0.37 | 0.22 | 0.78 |
| | | side | 0.50 | 0.39 | 0.48 |
| relief_block textured clean (crisp) | the same (UPPER BOUND) | top | 0.37 | 0.19 | not run with the final solver |
| | | side | 0.50 | 0.36 | not run with the final solver |
| relief_block plain phone (crisp) | hull_noisy_strict, noisy | top | 3.59 | 3.55 | 3.29 (under=1) |
| | | side | 0.56 | 0.48 | 0.50 (under=1) |
| wavy_block plain clean (smooth) | bump-free block from the formula, true (UPPER BOUND) | top | 0.58 | 0.58 | 0.25 |
| | | side | 0.61 | 0.80 | 0.27 |
| wavy_block plain clean (smooth) | hull, true | side | 0.64 | 0.69 | 0.42 (under=1) |
| wavy_block plain clean (smooth) | hull_noisy_strict, noisy | side | 0.68 | 0.69 | 0.44 (under=1) |

- On the hull the top face is hopeless either way: the cap over it is 3.6 mm off on average, the relief 1.5 to 2 mm.
- Crisp relief: a groove is dark all over (shadow plus blocked light from all round), and "darker is deeper"
  finds it. A raised ring or disc is not dark; only its shadow is, and that is read as a pit beside it
  (`pictures/relief_faces_upper_bound.png`). The walls of a step have no area in the picture, so slopes cannot be
  added up across them: "shade is slope" makes crisp relief worse.
- Smooth relief: the slope along the lamp's direction is measured very well (correlation 0.97 with truth, size
  0.96 of truth on the wavy block). Adding it up is the weak step: shading gives one of the two slope directions.
- No rule was found that picks the right reading by itself: running both (slope kept off the dark lines) was
  worse than either on its own kind (crisp top 0.41, wavy side 0.71).
- `darker is deeper` pressed onto all default shapes, bench scores (`table.py relief`, meshes in
  `<case>/result_shading_relief.npz`): volume overlap DOWN by 0.000 to 0.027 in all 40 runs, false carve up by
  0.000 to 0.049, median surface distance changed by -0.00 to +0.28 mm. Worst on bowl and plate. It sinks every real
  shadow edge on the object by up to 3 mm. Not part of the result mesh.

## Shape from shading on the whole model (`flatten.py`)
Unknown per corner: a move along the outline model's normal, never outwards. Each round fits the shading, turns the
gap between the n . L the brightness asks for and the n . L the surface has into slopes, and solves.
- All corners free (block, plain phone, noisy): cap lower, but the sides lean in: volume overlap 0.938 to 0.924,
  false carve 0.007 to 0.038. The light from all round is not even over a side face, and that reads as slope. Failed.
- Only the roof free (outline normal within 35 degrees of up), noisy cameras, hull_noisy_strict:

| case | cameras | run | volume overlap | cavity recall | false carve | result to truth median / 95% | truth to result median / 95% |
|---|---|---|---|---|---|---|---|
| block__textured__clean | noisy | outline | 0.934 | 0.07 | 0.011 | 0.20 / 4.38 | 0.20 / 4.02 |
| | | flatten | 0.948 | 0.41 | 0.017 | 0.21 / 3.19 | 0.20 / 2.51 |
| block__plain__phone | noisy | outline | 0.938 | 0.07 | 0.007 | 0.12 / 4.31 | 0.13 / 3.95 |
| | | flatten | 0.958 | 0.45 | 0.009 | 0.12 / 2.83 | 0.12 / 2.62 |
| cylinder__plain__phone | noisy | outline | 0.946 | 0.08 | 0.021 | 0.27 / 3.42 | 0.27 / 3.29 |
| | | flatten | 0.961 | 0.56 | 0.022 | 0.26 / 2.03 | 0.26 / 1.62 |
| cup__plain__phone | noisy | outline | 0.227 | 0.00 | 0.078 | 0.27 / 13.37 | 0.65 / 6.00 |
| | | flatten | 0.238 | 0.07 | 0.086 | 0.43 / 23.09 | 0.63 / 6.00 |
| pocket_box__plain__phone | noisy | outline | 0.776 | 0.03 | 0.008 | 0.22 / 5.21 | 0.31 / 15.47 |
| | | flatten | 0.818 | 0.30 | 0.016 | 0.27 / 10.00 | 0.28 / 12.61 |
| relief_block__plain__phone | noisy | outline | 0.921 | 0.07 | 0.007 | 0.16 / 4.80 | 0.19 / 4.69 |
| | | flatten | 0.937 | 0.35 | 0.012 | 0.17 / 3.52 | 0.18 / 3.43 |
| lump__plain__phone | noisy | outline | 0.962 | 0.07 | 0.021 | 0.27 / 0.69 | 0.27 / 1.00 |
| | | flatten | 0.960 | 0.07 | 0.022 | 0.28 / 0.87 | 0.28 / 1.24 |

  Meshes: `<case>/result_shading_flatten.npz`. Distances are median / 95% in mm.

- On the four shapes with a flat top it removes 35 to 56% of the cap, volume overlap up by 0.014 to 0.020, surface
  95% down by 1.2 to 1.5 mm, for 0.001 to 0.006 more false carve. The textured block gains too (0.934 to 0.948):
  the speckle averages out over the roof.
- It stalls with the cap about half gone: the fit's "faces that look up get more light from all round" term grows
  and explains the rest of the roof away (`pictures/block_flatten.png`).
- On the lump (no flat top) it is a small loss (see the table). On the cup it pushes the lid over the hollow down
  by its 6 mm limit and shaves the rim: cavity recall 0.07, false carve 0.078 to 0.086, and the surface 95% jumps
  from 13.4 to 23.1 mm because the sunken lid is a new wrong surface. On the pocket box the same sinking of the
  lid reads as a gain in volume (0.776 to 0.818) and a loss in surface distance (5.2 to 10.0 mm).
- 10 to 19 minutes a case on the shared machine (10 rounds, 24 views a round).
- Only for one even colour in principle. Not run on glossy, not run with true cameras, not run on the other shapes.

### Both together (`combine.py`): solid in the shadow carve AND in the flattened roof
Noisy cameras, hull_noisy_strict. Columns as the bench's `row`: volume overlap, cavity recall, false carve, extra,
result to truth median / 95% / 99%, truth to result.

| case | run | volume overlap | cavity recall | false carve | extra | result to truth | truth to result |
|---|---|---|---|---|---|---|---|
| pocket_box__plain__phone | outline | 0.776 | 0.03 | 0.008 | 0.280 | 0.22 / 5.21 / 12.60 | 0.31 / 15.47 / 20.00 |
| | shadow carve | 0.867 | 0.56 | 0.022 | 0.128 | 0.27 / 4.91 / 8.07 | 0.29 / 7.94 / 11.91 |
| | both | 0.872 | 0.61 | 0.031 | 0.111 | 0.22 / 5.03 / 8.15 | 0.25 / 7.98 / 11.95 |
| cup__plain__phone | outline | 0.227 | 0.00 | 0.078 | 3.057 | 0.27 / 13.37 / 25.35 | 0.65 / 6.00 / 6.00 |
| | shadow carve | 0.319 | 0.38 | 0.079 | 1.888 | 0.34 / 15.67 / 25.73 | 0.55 / 6.00 / 6.00 |
| | both | 0.313 | 0.38 | 0.097 | 1.886 | 0.40 / 15.68 / 25.75 | 0.63 / 6.00 / 6.00 |
| relief_block__plain__phone | outline | 0.921 | 0.07 | 0.007 | 0.077 | 0.16 / 4.80 / 6.59 | 0.19 / 4.69 / 6.87 |
| | both | 0.938 | 0.36 | 0.013 | 0.052 | 0.15 / 3.49 / 5.45 | 0.17 / 3.45 / 5.46 |
| block__plain__phone | outline | 0.938 | 0.07 | 0.007 | 0.059 | 0.12 / 4.31 / 6.37 | 0.13 / 3.95 / 5.96 |
| | both | 0.956 | 0.46 | 0.011 | 0.034 | 0.12 / 2.83 / 4.48 | 0.12 / 2.64 / 4.38 |

The two fix different things (hollows; caps) and do not fight, but flattening costs the cup's rim, so it is not in
the result mesh. Meshes: `<case>/result_shading_both.npz` for these four cases only.

## What failed, and why
- Page shadow carving (idea c): nothing to gain, see above.
- Lamp direction from shading: 10 to 34 degrees off.
- "Shade is slope" on crisp relief; "darker is deeper" on smooth relief and as a general finishing step.
- First slope solver (one equation per mesh edge, assuming no slope across the lamp's direction): heights came out
  at 0.47 of their true size. One equation per triangle, with nothing assumed across, fixed it.
- Self-shadow carving, three failures on the way:
  1. First guard: the lamp must reach a cell along its middle ray and four rays 12 degrees off. One lamp looked
     fine (cup false carve 0.078 to 0.105) but the wedge was shallow, and a second lamp ate a wall of the cup from
     its rim down (0.105 to 0.225).
  2. Second guard: a line may start only where the model's skin faces the lamp, middle ray only further in. The
     wedge got its full depth, and one lamp alone now ate the cup's far wall (false carve 0.078 to 0.188).
     Cause of both: hull_noisy_strict already cuts 8% of the true cup, so a wall top sits too low; the pixel there
     shows the wall's dark outer side; the model's top is lit; it goes; and so on down. The 3 mm shell along skin
     that does not face the lamp stops it (0.079, and 0.079 after three lamps).
  3. Still open: once one true cell of a lit wall is wrongly removed next to a shadow edge, the lamp gets in (on
     the model) and the dark pixels beside it dig on. On the pocket box this is a tunnel into the pocket's far wall
     (with true cameras and `near=2.5`: 3 mm into the solid at the median, 9 mm at the 99th percentile): 4.0 to
     7.5% of what is removed there is true solid, false carve 0.008 to 0.022. `near=1.5` halved the count of
     wrongly removed cells against 2.5 (2661 to 1515, true cameras) for 6% less removed in all.
     A vote against removing cells that lit pixels see first halved the tunnel but cost more hollow than it saved
     (pocket box volume overlap 0.863 to 0.831), so it is off (`veto=0`).
- Shape from shading with every corner free.

## What depends on the render's simple light
- **One lamp.** Carving needs pixels that are truly unlit and a single direction to test against. With two lamps
  a shadow is only half dark: the dark test finds less and the method does less (it should fail safe, since "dark"
  is set from faces no lamp reaches, but that is reasoning, not a measurement). A big window is many lamps.
- **No light bouncing between surfaces.** The render gives the inside of a hollow a fixed 12% of the light from
  all round. A real white cup lights its own inside, and a shadowed inner wall can be brighter than the cup's
  shaded outside: then no pixel inside is "dark" and nothing is carved. Dark, matte objects are the good case.
- **Lamp direction from the page shadow** needs a shadow with an edge on the page. Soft room light gives none.
- **The lamp does not move relative to the page.** True when the phone walks round a resting object. If the page
  and object turn under a fixed lamp, the direction must be found per frame (and then several directions come free).
- **Dark paint** reads as shadow. On the textured look (albedo 0.45 to 1.25) this did no harm: results match plain.
  A black stripe on a lit face would be carved into until the model shades it.
- **Shade is slope** needs one colour, the lamp term fitted right, and even light from all round. All three hold
  in the render only roughly, and it was already fragile there.
- The bench's shadows are no sharper than 0.5 mm and its lamp is 5 degrees wide; a bare bulb is sharper, a
  lampshade much softer.

## Not run
- No glossy case. No real video. No depth network. The real page finder was not used (noisy cameras stand in).
- `flatten.py`: run on 7 of the 20 cases, noisy cameras only (see its table). Not run: mug, bowl, bracket, plate,
  all textured cases but the block, any true-camera run.
- Several lamps on anything but the cup; several lamps with independent camera noise.
- Outlines were never found from the frames: every outline model here is the bench's, carved from TRUE outlines.
- The relief readings with true cameras on the hull for the textured relief block with the final solver.

## To reproduce (from this folder, `OMP_NUM_THREADS=2`)
    python3 run_all.py what=shadow,detect,relief,selfshadow      # all 20 cases, both settings; DATA/shading/results.jsonl
    python3 table.py selfshadow | relief | detect | shadow | flatten
    python3 selfshadow.py cup__plain__phone [run=hull] [cams=true] [near=1.5]
    python3 shadow_ideal.py
    python3 tune.py relief_block__plain__phone plain true "gain=0 dark=4" "gain=1 dark=0"
    python3 peek.py relief_block__plain__phone plain true pictures/relief_faces_upper_bound.png
    SCAN_DEPTH_DATA=$DATA/shading/extra python3 wavy.py plain clean
    SCAN_DEPTH_DATA=$DATA/shading/extra python3 tune.py wavy_block__plain__clean hull_noisy_strict noisy "gain=1 dark=0 under=1"
    SCAN_DEPTH_DATA=$DATA/shading/extra python3 lamps.py cup plain phone 120 240
    python3 multilamp.py $DATA/cases/cup__plain__phone $DATA/shading/extra/cases/cup__plain__phone__lamp120 $DATA/shading/extra/cases/cup__plain__phone__lamp240
    python3 run_all.py what=flatten settings=fair block__plain__phone relief_block__plain__phone   # about 15 min each
    python3 combine.py pocket_box__plain__phone cup__plain__phone
    python3 pictures.py cup__plain__phone $DATA/cases/cup__plain__phone/result_shading.npz pictures/cup_shadow_carve.png
`$DATA` is `/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data`.

## Pictures (`pictures/`)
- `cup_shadow_carve.png`, `pocket_box_shadow_carve.png`: truth, outline model, shadow carve (noisy cameras). Upper
  row: cut along the lamp's direction, lamp on the right. Lower row: cut across it.
- `cup_three_lamps.png`: the same after three lamp directions.
- `block_flatten.png`: the cap after `flatten.py`, roof only (block, plain phone, noisy cameras).
- `relief_faces_upper_bound.png`: relief block's top and side face. Columns: brightness, leftover after the fit,
  height found by "darker is deeper", true height.
