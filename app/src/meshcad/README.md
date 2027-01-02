# Make CAD (`dec_mesh_to_cad`)

A tool of the Shape ring, under Sculpt (and a "Mesh to CAD" button in the bottom bar while such a mesh is selected and nothing else is going on): it takes the mesh of an import (an STL, a scan) and offers the ways it can be built again as CAD, the best first, each with how far it stands from the mesh. The one picked is put into the
history as ordinary steps (a sketch and a revolve, sketches and extrudes, a loft), the import switched off in the same command: one Undo brings the mesh back.

## How it is laid out
- `compiler/`: the engine, plain TypeScript, no browser. `types.ts` is the contract (`Mesh`, `Recipe`, `Plan`, `Fit`, `Snap`, `Knobs`, `Answer`); `convert.ts` is the entry (`convert(mesh, knobs, hint?): Answer`);
  `tessellate.ts` makes a recipe triangles again, to look at and to measure. Its test bed, with parts whose true shape is known, is `prototypes/mesh-cad/`.
- `interaction/engine.ts`: the one door from `interaction/` into `compiler/`. `interaction/history.ts`: a recipe made into ONE command of the app's history (`commandsOf`).
- `ui/cadpanel.ts`: the window (left slot, `ui/panelkit.ts`): the plans to pick from, the sliders, what was made perfect, the notes, Show mesh, Cancel and Make CAD. It shows what it is told and says what the person did.
- `job.ts`: one ask as the thread and the page both run it: a mesh over 200,000 triangles brought down (`readied`: `decimate` when the mesh is closed; when it is open, when `decimate` stops, or when what it leaves no longer
  fills the mesh's box, `gathered`, which merges the corners of one cell of a grid, since `decimate` eats an open mesh from its open edges: 480,000 triangles of an open tube came to 4), `convert(mesh, knobs, hint)`, and a
  preview of each plan (`tessellate`, the sag from the part's size, at most 150,000 triangles). `hint.scan` is true when the import came from the video scanner (`isScan`: a mesh body named `scan.stl`, or `params.scan`).
- `worker.ts` and `thread.ts`: the ask on a thread of its own. The thread first says `{ ready, kept }` (the mesh brought down, handed to the page once, so a new thread does not do it again), then `{ n, out }`. An ask
  while one runs ends the thread and starts a new one (the latest wins and the old work stops), except while the mesh is being brought down (then the ask waits for `ready`). A thread that cannot start, dies or cannot be
  read: the page runs what was asked last, and no thread is tried again in that window. `close()` ends the thread; an answer that comes after is not heard.
- `start.ts`: the wiring. `createMeshCad(host)` gives `{ open(stepId), close(), escape(), frame(), active }`. It reads the mesh of the `importMesh` step (a mesh body's packed shells, or a faceted solid's plain ones, joined into one),
  asks, shows the window, draws the picked plan with the view's `setTrial` (beside the model) while `frame()` names the import whose own bodies are out of view (unless Show mesh is ticked), and on Make CAD runs `commandsOf(...)`
  through the host as one command. It closes when the steps change under it, and on Esc.
- Where the part stands: the import step holds the mesh as the file had it. `meshCadStanding` (`interaction/meshcadtarget.ts`) follows the later Move, Rotate and Scale steps of the body and gives one motion; `start.ts` measures
  the mesh moved by it, so the CAD part is made where the body IS, and `commandsOf(..., { stands })` suppresses with the import the placing steps that would have nothing left to work on (for exact faces, which change the
  import step in place, the faces are moved back by the motion and the steps stay). Any other step on the body (a cut, a hole, a fillet, a turn whose point was not recorded, pieces moved one by one) dims Make CAD in the
  ring with a reason. `start.ts` also lays the moved mesh's box on the body's own before it opens, and says the same reason when they differ.
- Sizes are in the person's unit: the window's sentences and slider steps (`sizeStops`, round inch steps when the unit is inches), and the "round sizes" step asked of the engine (`sizeStep`) when the person set none.
- `history.ts` and the kernel: a skin is lofted with `maxDegree: 2` (the kernel's default overshoots between uneven sections: a bottle came out 121 % too large, with 2 it is 0.09 % off); an arc whose bulge is under
  1e-4 is drawn as a line (the kernel refused a skin with such a side); a skin's end that is a speck (a ball's pole) is drawn as a small clean circle (`tidyEnds`). `prototypes/mesh-cad/check-history.ts` runs these.

## Piece by piece (`compiler/pieces.ts`)
Asked when no turned or pulled plan is acceptable. The outline most half cuts round the axis agree on is the body (`turnedOf` reads it, spun into a mesh of its own); the connected triangles standing off
it are the pieces. Read now: a piece that joins the body at two places and runs in one plane, as a sweep (`Recipe` `revolve` with `sweeps`): a path of arcs and lines with no corner, run on into the body,
and the section cut half way along. A piece with one join that runs straight out becomes a turn about its own axis when round (tapered or not), else a straight sweep (`endOf`). Anything else (a path that leaves its plane,
a bent piece with one join) gives no plan. The preview lays the pieces into the body without joining them, so it is sharp; `buildRecipe` makes the part, takes it back if a step fails or a piece is left loose, and rounds the joins once the kernel has answered. A patch standing off a turned body that cannot be read, and is a small share of the surface (`SMALL`), is left out, and the measuring decides whether the part is near enough. A pulled body is split another way (`onFlat`): what stands proud of a large flat face and comes down to it all round is cut off, the face closed, and the rest read by the pulled builder. The joins are then filleted (`withFillets`): the radius is read from
how far the mesh stands off the sharp corner (`blendOf`), and the edges are found by running the steps aside first; a smaller radius is tried when the kernel refuses, and the message line says when the joins stay sharp. The preview and the
distances shown in the window are of the sharp part.

## Repair mesh
Make CAD does not change Repair mesh (the file doctor: `doctor-page.ts`, `doctor-worker.ts`, `interaction/doctormesh.ts`, `compiler/meshrestore/`): no file of it is edited, and `main.ts` only closes one preview when the other opens.
Where a plan's recipe is of the kind `surfaces` (exact faces), `commandsOf` hands a copy of the mesh with its corners moved onto the exact surfaces to the same builder Repair mesh uses: the import step gets `restore: 1` (and
`strict: 1`, `mesh: 0`) by `setStepParams`, as the doctor's Apply sets it. Which bodies the ring offers it for is `interaction/meshcadtarget.ts` (its own file, beside `doctormesh.ts`).

## Taking it out
1. Delete this folder, and `prototypes/mesh-cad/` (the test bed and `page-check.mjs`).
2. `interaction/meshcadtarget.ts`: delete it.
3. `ui/isolatebutton.ts`: `createMeshCadButton`, and `meshCadButton` in `main.ts`.
   `main.ts`: the two imports (`MESHCAD_ID, meshCadTarget` and `createMeshCad`); `const meshCad = createMeshCad({...})`; in `menuPick` the line `if (meshCad.active && ...) meshCad.close()`; in `ringPick` the branch
   `if (id === MESHCAD_ID) {...}` and `meshCad.close();` in the `REPAIR_ID` branch; in `dispatch` the block `if (meshCad.active) {...}`; in the frame loop the line `if (doctor.open && meshCad.active) meshCad.close();` and
   `?? meshCad.frame().hide` (the line goes back to `const looked = doctor.frame();`).
4. `interaction/control/pointer.ts`: the import of `meshcadtarget.ts`, the `LEAVES` row `{ id: MESHCAD_ID, label: "Make CAD", icon: "meshcad" }`, `MESHCAD_ID` in the Sculpt group's items and in `BODY_WAITS`, and the line
   `if (r.id === MESHCAD_ID) {...}`. `interaction/control/modal.ts`: `|| id === "mesh:cad"` in the `pageRun` line.
5. `ui/icons.ts`: `meshcad`. `tools/check_layers.py`: `"meshcad"` in `FEATURES`.
6. `locales/`: the texts only this tool has (the check names them: `python3 tools/check_i18n.py` lists every text of `en.ts` that is no longer in the code). `docs/decisions/dec_mesh_to_cad.md`.

A project saved after Make CAD was used opens without it: what it made are ordinary sketches, extrudes, revolves and lofts, and a suppressed import.

## Rows from a scan's video (`dec_video_to_cad`)
A step made from a video scan keeps the scan's id (`params.videoScan`; not `scan`, which the scan tools use). `start.ts` asks the host for what was read from the video (`videoPlans`, asked again every 3 s while
the server says "working", under the app's wait sign; how it came out is said on the message line). `compiler/video.ts` looks each recipe over (`faultOf`), lays it on the imported mesh (scaled by the sheet scale, box middle and bottom put on the mesh's, no turn; none when the boxes
differ by over 8 %), moves it as later steps moved the body, perfects it against its own skin and measures it against the mesh. It is not judged by that distance. Order: video rows that fit the outlines, the
mesh's rows, video rows that do not, "Stays a mesh". Anything failing means no video rows. Checks (testing sessions): `prototypes/mesh-cad/check-video.ts`, and a case in `page-check.mjs`.
