# Video to CAD: build plan

Written 2027-01-01 (`in_4177`) for a session that builds it without the session that made the prototype.
**Status: the six defaults of section 2 were approved by the owner (`in_4180`); the rest of the plan is the AI's own,
not reviewed. Stage 1 is built (`in_4195`, `app/scancad/`), and check A
passed on 2027-01-01 (table in `docs/handoff.md`). Stages 2 and 3 are built (`in_4199`) and not run; one change from section 5: the step keeps `params.videoScan`, not `params.scan`, which the scan tools use.** The decision entry: `dec_video_to_cad` (provisional until what is built is approved).

Read first, in this order:
1. `prototypes/video-cad/README.md`, section "The direct path" (what the prototype does and its measured numbers).
2. `app/src/meshcad/README.md` and `docs/decisions/dec_mesh_to_cad.md` (Make CAD, which this joins).
3. `app/src/meshcad/compiler/types.ts` (the `Recipe` the prototype already writes).

**Measured again 2027-01-01 (`in_4181`) on the scanner as it is after its stress run** (new renders and scans of the
twelve parts; table in `prototypes/video-cad/README.md`, "Measured again"). Sections 1, 2, 4, 8 and 10 are brought up
to date with it. The build as approved (scale corrected, no shrink) gives 0.39 to 0.77 mm on the turned and pulled
parts where the scanner's mesh now gives 0.60 to 3.27 mm.

**The scanner is still changing.** Commit `f82de4c82` (`dec_scan_feedback`, after the measurement) changed
`app/scanserver.ts`, `app/src/scanvideo/` and the processing; none of it is in the numbers here. Find the places of
section 5 by name, not by line number or file length, and run check A on the scanner as it is when you build.

## 1. What is built, in one paragraph

After a video scan's mesh is made, a second program reads the same cutouts and camera places and writes up to two
CAD recipes for the part: one turned, one pulled. When the person opens **Make CAD** on that scan, these come as
extra rows ("From the video") beside the rows read from the mesh. The person picks the row; Make CAD builds it
with the code it already has. No new tool, no new ring item, no new panel.

Why it is worth building: on rendered videos with a known true part, the recipe read from the cutouts is 0.4 to
0.8 mm from the true part where the scanner's mesh is 0.6 to 3.3 mm. The gain is large where there are inner corners
(bracket 0.66 against 2.26, tee 0.65 against 3.27, plate 0.57 against 1.84) and small on turned parts (shaft 0.42
against 0.60, bottle 0.48 against 0.60).

## 2. For the owner to answer before building

**Answered 2027-01-01 (`in_4180`): every default below is taken.**

| # | Question | Default |
|---|---|---|
| Q1 | May `app/scanserver.ts` and `app/src/scanvideo/start.ts` be changed for this (about 25 lines and 1 line, section 5)? They belong to the scanner's session. | Yes, by the builder, after telling that session. |
| Q2 | Where does the Python live? The prototype is throwaway code (rule 9: rewritten or reviewed before it is product code). | `app/scancad/`, a folder of its own beside `scanserver.ts`, run as a program the way `run.py` is. |
| Q3 | Who picks turned or pulled? On the scanner's cutouts the prototype's own choice is wrong on 3 of 12 parts. | The person. Both rows are shown with how well each lies on the cutouts; the better one is picked to start with. |
| Q4 | The scanner's world is too large (1.25 % when asked, 0.54 % measured again; `pages_fast.page_corners`). Correct it here, or wait for a fix there? | Correct it here from the sheet's edges (`pagescale.py`, needs no truth). It reads about 1.000 by itself once the scanner is fixed. |
| Q5 | Take the cutouts in by 0.4 pixel? It helped on the rig (block 0.63 to 0.45 mm) but the number comes from rendered videos only. | Off. One constant, turned on only after real scans are measured. |
| Q6 | Hollows and holes the cutouts do not show (mug, bowl, bottle mouth, the nut's hole). | Not invented. The row carries the note "inside-guessed". |

## 3. Not in this build

- Telling free-form parts from turned or pulled ones by itself (Q3).
- Tilted axes; pulling along anything but the page's up.
- Hollows, blind holes, through holes from the scanner's cutouts.
- Any change to how the scanner makes its mesh, its cutouts or its cameras.
- A real phone video as a test (none is in the repository). Say so in the handoff.

## 4. Stage 1: the program (`app/scancad/`)

**Files to make**, from the prototype's, reviewed line by line and with the truth-only paths taken out:

| New file | From | Keep | Drop |
|---|---|---|---|
| `cad.py` | `direct.py` | `fit_turned`, `fit_pulled`, `pulled_from`, the body of `fit_part` | `RUNS`, `true`, `poses`, `masks`, scoring, the table, `JOBS` |
| `views.py` | `lib.py` | views, signed distance pictures, hull, recipe to mesh | everything that reads `truth*` |
| `fit.py` | `gn.py` | all | |
| `turned.py` | `revolve.py` | all | |
| `pulled.py` | `prism.py` | all | |
| `sheet.py` | `pagescale.py` | `estimate`, with the sheet's long side taken from the shape in `WORK/log.txt` (below) | the printing |
| `README.md` | | what it reads and writes, how to remove it | |

Needs numpy, scipy, cv2 only (already what the scanner needs; no new dependency; if one turns out to be needed,
`docs/licenses.md` first).

**Command:** `python3 app/scancad/cad.py WORK` where `WORK` is a scan's `work/` folder after `run.py` ended well.

**Reads** (never writes them): `WORK/poses_tracked.npz`, `WORK/depth/masks.npz`, `WORK/edges/masks.npz`,
`WORK/model/mesh_world.npz`, `WORK/v0.mp4` (for the sheet's edges). The shapes of these are in the table
"What a part's folder holds" of `prototypes/video-cad/README.md`.

**Writes** `WORK/cad.json`, whole or not at all (write to `cad.json.tmp`, then rename):

```json
{
  "version": 1,
  "scale": 0.9875,
  "shrink": 0,
  "seconds": 41.2,
  "plans": [
    { "family": "prism",
      "recipe": { "kind": "prism", "frame": {}, "slabs": [] },
      "misfit": { "model_to_seen": 0.78, "seen_to_model": 0.79, "middle": 0.49, "model_far": 0.03, "seen_far": 0.02 },
      "fits": true,
      "guessed": [],
      "notes": ["inside-guessed"] }
  ],
  "why": ""
}
```

- `recipe` is a `Recipe` of `app/src/meshcad/compiler/types.ts`, kind `revolve` or `prism` only, **in the frame of
  `model.stl`, in mm of the scanner's world times `scale`** (so already corrected, Q4).
- `plans` holds every family that could be built, at most two, the smaller `max(model_to_seen, seen_to_model)`
  first. `fits` is the prototype's rule for the scanner's cutouts (`middle <= 0.8`, both far shares `<= 0.14`).
  A family that throws or runs out of time is left out. No plan at all: `plans` is `[]` and `why` says it in one
  code word (`nothing`, `time`, `failed`).
- Differences from the prototype's `fit_part`, on purpose: both families are always tried (the "prism: not tried"
  shortcut stays, it only saves time on round parts); nothing is thrown away as "free"; `nearest` is gone.
- `BUDGET`: 120 s for each family, 180 s for the whole program. At the limit it writes what it has. (Alone on 2
  cores the pulled family took 95 s on the bracket, 82 s on the pebble, 53 s on the mug; 60 s was too short. The
  person is not kept waiting: the model is ready before this starts.)
- `shrink` is the constant of Q5, 0 unless the owner says otherwise.
- **`fits` takes `middle <= 0.85`**, not the prototype's 0.8: the bracket's good reading has 0.80 and was called free.
  The change lets in nothing else among the twelve parts. Like the other limits it is tuned on these parts.
- **The sheet's long side** (`pagescale.py` takes A4, `H = W * 297 / 210`): read `sheet shape R` from `WORK/log.txt`
  (the rig writes `scan.log` instead) and use `H = W * R`, A4 when there is none. As it is, a Letter sheet finds no
  far edge and gets no correction (by reading; no Letter sheet was rendered).
- **Keep filling every hole in a cutout** (`lib.load_views`), and keep `floor` 5.0. Both were tried otherwise on the
  new cutouts. Holes kept: nut 0.77 to 0.40 and plate 0.57 to 0.40, but block 0.39 to 0.97 (a false hole) and knob
  0.63 to 1.14 (wrong family), and the fit score does not tell the good from the bad. Floor 1.5 mm: knob 0.63 to
  0.60, but bracket 0.66 to 0.85 and tee 0.65 to 1.10.
- Every limit the prototype has as a bare number (`floor` 5.0, `tol` 0.6, 0.8, 0.14, 0.996, 0.05) goes to one
  block of named constants at the top of `cad.py` with a line each saying what it is and that it was set on
  twelve rendered parts.

**Done when:** `prototypes/video-cad/check-cad.py OUT` (section 8) passes.

## 5. Stage 2: the server and the link (needs Q1)

`app/scanserver.ts` (now 203 lines):
- When `run.py` closes with code 0 and `model.stl` exists, start `cad.py` on the same `work/` as a program of its
  own. The scan's state turns "done" as it does today; the model is not held back by this.
- Only one `cad.py` at a time, and never while a `run.py` is going (they would share the two cores). A scan
  started while `cad.py` runs ends it; it is started again when the queue is empty.
- New `GET /cad?id=ID`: `200` with `cad.json` and one field added, `sheet` (what `scaleOf(id)` gives), when it exists; `202` with `{"state":"working"}` while the program
  runs or waits; `404` when there is none and none is coming (an old scan: the request starts one and answers 202).
- Its output goes to `work/cad.log`, not to `log.txt`.

`app/src/scanvideo/start.ts`, in `add()` (line 436 today): the import step must say which scan it is. Set the
step's `params.scan` to the scan's id (one more field on the options given to `importAny`, or set on the step it
returns; read `importAny` to see which). `isScan` in `app/src/interaction/meshcadtarget.ts` already reads
`params.scan` as a string. Nothing else in `scanvideo/` changes.

`app/src/scanvideo/platform/capture.ts`: one function `scanCad(id): Promise<CadFile | "working" | null>` beside
`scanModel`, with the same address rules.

## 6. Stage 3: Make CAD shows the rows (`app/src/meshcad/`)

Layer rules stay as they are: `meshcad/` does not import `scanvideo/`. `main.ts` hands the link in.

1. **`start.ts`, `MeshCadHost`:** one more thing the host gives, `videoPlans(scanId: string): Promise<VideoFile | "working" | null>`. `main.ts` fills it with `scanCad`.
2. **`compiler/types.ts`:** `Plan` gets `from?: "video"` and `misfit?: number` (mm, the larger of the two ways). Add `"from-video"` to nothing in `NOTES`; the row's title says it.
3. **New `compiler/video.ts`:** `videoPlan(file plan, mesh: Prepared, place: Placing, knobs): Plan | null`:
   - **Validate** the recipe with `faultOf` (`tessellate.ts`). A fault: no row.
   - **Place** it (below).
   - **Perfect** it with `perfect(recipe, m, k)` where `m` is `prepared(tessellate(recipe))`, the recipe's own skin, so a snap may move the part at most `within` from what the video gave. `within` here is `max(0.3, 0.004 * size)` unless the person set it.
   - **Level** 1 when every side is a line or an arc, else 2 (as `convert.ts` does it; use its function, do not copy it).
   - **`fit`** is `fitOf` of the result against the mesh as for any plan, so the number is honest about how far it stands from the mesh. It will be large (1 to 5 mm) and that is expected: the row is not judged by it.
4. **Placing.** The recipe is in the frame of `model.stl`. The step's mesh is `model.stl` times the scan's sheet scale (`scaleOf` in `scanserver.ts`: the page is taken as 210 mm wide and a Letter sheet or a measured long side changes it), then set on the floor by the importer, and it may have been cleaned first. So:
   - The server's `/cad` answer carries that sheet scale as `sheet` (section 5). The recipe is scaled by it about the frame's origin first: every length, every point, `z0`, `z1`, the frame's `o`.
   - Then find the move that lays the middle of the recipe's box (x, y) on the middle of the mesh's box and its lowest z on the mesh's lowest z. The mesh is `meshOfStep`'s, as the file had it. No turn, no further scale.
   - Refuse the row (no row, a line in the fault log) when, after that, the two boxes differ by more than 8 % of the size in any direction. This catches a scan imported with another scale or turned on the way in.
   - Later Move, Rotate, Scale steps are already carried by `meshCadStanding` and `commandsOf(..., { stands })`. Nothing new there.
5. **`start.ts`, order of rows:** video rows with `fits: true` first (smaller misfit first), then the mesh's rows as today, then video rows with `fits: false`, then "Stays a mesh". The row picked to start with is the first one. When the video answer is "working", the mesh's rows show at once and a line says "Reading the video…"; the rows are added when they come, and the row the person picked stays picked (the code at `start.ts` lines 125 to 128 does this for re-asks; extend its test with `from`).
6. **`ui/cadpanel.ts`:** a video row's title is "From the video · Turned" or "From the video · Pulled"; its second line is "Off the video's outlines by {0} mm" in place of the mesh fit sentence; under it, when `notes` has `inside-guessed`: the sentence already there for that note. Snaps list as for any plan.
7. **Make CAD itself:** unchanged. `commandsOf(scene, recipe, ...)` takes the recipe like any other.
8. **Knobs:** a video row answers to angle, round size, mirror, repeat and the snap switches. "Stay within" and "detail" do not re-run the video program; they only change the perfecting. Level: a video row is hidden when the person asks for level 3 or 4.

Texts: every new sentence goes in `app/src/locales/en.ts` and the 21 tables (`python3 tools/check_i18n.py --merge file.json`), within `check_words.py` limits (a message 15 words).

## 7. What must not change

- A scan with no `cad.json`, a server that does not know `/cad`, or a mesh that is not a scan: Make CAD behaves exactly as today. `videoPlans` failing in any way means no video rows, no message.
- Repair mesh, and every file of `compiler/meshrestore/`.
- The scanner's `run.py`, its `work/` files and its timing to "done".
- `convert()`'s answer for the mesh. The video rows are added beside it, in `start.ts`, not inside `convert`.

## 8. Checks to write, and the numbers to reach

None of these is run by the builder unless the owner asks for it (CLAUDE.md, testing). They are written to be run.

**A. `prototypes/video-cad/check-cad.py OUT [NAME...]`** runs `app/scancad/cad.py` on each `OUT/NAME/work` and scores the plans against `OUT/NAME/truth.stl` with `score.py`'s measure. `OUT` is made by `python3 prototypes/video-cad/rig.py all OUT` (about 6 minutes a part, 70 MB a part, outside the repository). Pass, for the family named, mean distance of the model to the true part in mm, with Q5 off:

| part | family | at most | measured again, as built | with the shrink (Q5, off) |
|---|---|---|---|---|
| block | pulled | 0.50 | 0.39 | 0.34 |
| bracket | pulled | 0.80 | 0.66 | 0.46 |
| tee | pulled | 0.80 | 0.65 | 0.59 |
| shaft | turned | 0.55 | 0.42 | 0.33 |
| bottle | turned | 0.60 | 0.48 | 0.38 |
| knob | turned | 0.80 | 0.63 | 0.61 |
| nut | pulled | 0.90 | 0.77 | 0.78 |

The limits are the measured value and about 0.13 mm. One run per part.
Also: each of these seven has its family as the first plan with `fits` true; `plate` has a pulled plan at most 0.70 mm (its `fits` may be false); no part throws; every part ends in 180 s on 2 cores; `scale` reads 0.993 to 0.996 on all twelve.

**B. `prototypes/mesh-cad/check-video.ts`** (Node, as `check-history.ts`): for block, bracket, shaft and nut, the `cad.json` recipes (copied into the check as small JSON fixtures) go through `videoPlan` and `commandsOf` and the kernel. Pass: one body; volume within 1 % of the tessellated recipe; the STEP has planes and cylinders, no facets; one Undo brings the mesh back; a recipe with a crossing outline gives no row; a mesh 10 % larger than the recipe gives no row.

**C. Page check, one case** (`prototypes/mesh-cad/page-check.mjs`, a third case): a scan import with `params.scan` set and a stub `/cad` answer: the video row is first, Make CAD adds an extrude, Undo restores, and with `/cad` answering 404 the panel is as today.

Always, by reading: `cd app && npx tsc --noEmit`, `check_docs.py`, `check_i18n.py`, `check_words.py`, `check_layers.py` (one problem in `shared/memory.ts` is pinned and not ours).

## 9. Order of work, and what each stage hands over

1. Q1 to Q6 answered; `in_` entries recorded; `dec_video_to_cad` written as provisional, depending on `dec_mesh_to_cad` and `dec_scan_fresh_link`.
2. Stage 1 and check A written. Hand over: the table of check A as run by the owner's word, beside the prototype's.
3. Stage 3 and check B against fixtures (no server needed).
4. Stage 2 and check C.
5. README of `app/scancad/`, a section in `app/src/meshcad/README.md`, roadmap, handoff.

Stages 1 and 3 touch no file of the scanner and can be built before Q1 is answered.

## 10. Known weak spots the builder should not try to solve, only report

- Every number comes from rendered videos, one per part, and the limits were set on the same twelve parts.
- About 0.7 mm of the part's place on the page cannot be read from the sheet; the placing of section 6 hides it by laying the recipe on the mesh's box.
- The scanner's cutouts lose the lowest 5 mm of a part (the depth step more); the base is taken from the page.
- The knob's recipe is about 4 mm too wide in x and y at its widest, though its mean distance is good.
- The pebble (free-form) still reads as a pulled part that fits.
- A part that is neither turned nor pulled still gets rows (mug: pulled, solid). `fits: false` puts them last; it does not always catch them (mug reads `fits: true`). This is the piece that needs design, not building: say what was seen and leave it.
