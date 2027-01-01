# Video to CAD, the program (`dec_video_to_cad`, stage 1)

Reads a video scan's cutouts and camera places and writes up to two CAD recipes for the part, one turned and one
pulled. Plan and later stages: `docs/video_to_cad_plan.md`. **Nothing starts it yet** (the server and Make CAD are
stages 2 and 3). Its check, `prototypes/video-cad/check-cad.py` (rendered parts only, testing sessions), passed on
2027-01-01.

    python3 app/scancad/cad.py WORK      # WORK: a scan's work/ folder after run.py ended well

Needs the scanner's Python with numpy and OpenCV (`docs/licenses.md`); nothing else. At most 180 s (the time limit
ends a running step on Linux and macOS; Windows has no such alarm, so only the pulled family's own limit holds there).

| File | What |
|---|---|
| `cad.py` | the command, the limits, which readings are kept and in what order, `cad.json` |
| `views.py` | the posed cutouts, the hull, drawing a body's outline |
| `fit.py` | least squares of a model's outlines on the seen ones, and how far they stand |
| `turned.py` | turned parts: the profile read ring by ring |
| `pulled.py` | pulled parts: stacked slabs from the hull's level cuts |
| `sheet.py` | the scale, read from the sheet's real edges |

**Reads** (never writes): `poses_tracked.npz`, `edges/masks.npz`, `model/mesh_world.npz`, `v0.mp4`, `log.txt` (the
sheet's shape; A4 without it). A scan that ended in one of the scanner's rougher fallbacks lacks some of these: the
answer is then no plan.

**Writes** `cad.json` (through `cad.json.tmp`):
`{version: 1, scale, shrink, seconds, plans: [{family, recipe, misfit, fits, guessed, notes}], why}`. A `recipe` is a
`Recipe` of `app/src/meshcad/compiler/types.ts`, kind `revolve` or `prism`, in the frame of `model.stl`, in the
scanner's mm times `scale` (real mm). `why` is empty, or with no plan `nothing`, `time` or `failed`.

**Where it differs from the plan:** turning a recipe into a mesh (`views.py` in the plan) is only needed for scoring,
so it stays in the prototype's `lib.py` and the check uses that. Where both readings are built, the turned one leads
unless the pulled one is more than 0.05 mm nearer, as the prototype measured (the plan says nearest first).

**To remove:** delete this folder and the `app/scancad/` line in `docs/licenses.md`.
