# Make CAD (`dec_mesh_to_cad`)

A tool of the Shape ring, beside Repair mesh: it takes the mesh of an import (an STL, a scan) and offers the ways it can be built again as CAD, the best first, each with how far it stands from the mesh. The one picked is put into the
history as ordinary steps (a sketch and a revolve, sketches and extrudes, a loft), the import switched off in the same command: one Undo brings the mesh back.

## How it is laid out
- `compiler/`: the engine, plain TypeScript, no browser. `types.ts` is the contract (`Mesh`, `Recipe`, `Plan`, `Fit`, `Snap`, `Knobs`, `Answer`); `convert.ts` is the entry (`convert(mesh, knobs): Answer`);
  `tessellate.ts` makes a recipe triangles again, to look at and to measure. Its test bed, with parts whose true shape is known, is `prototypes/mesh-cad/`.
- `interaction/engine.ts`: the one door from `interaction/` into `compiler/`. `interaction/history.ts`: a recipe made into ONE command of the app's history (`commandsOf`).
- `ui/cadpanel.ts`: the window (left slot, `ui/panelkit.ts`): the plans to pick from, the sliders, what was made perfect, the notes, Show mesh, Cancel and Make CAD. It shows what it is told and says what the person did.
- `job.ts`: one ask as the thread and the page both run it: a mesh over 200,000 triangles brought down (`decimate`), `convert`, and a preview of each plan (`tessellate`, the sag from the part's size, at most 150,000 triangles).
- `worker.ts` and `thread.ts`: the ask on a thread of its own. One at a time, the latest knobs win; when the thread cannot start or stops, the page runs it.
- `start.ts`: the wiring. `createMeshCad(host)` gives `{ open(stepId), close(), escape(), frame(), active }`. It reads the mesh of the `importMesh` step (a mesh body's packed shells, or a faceted solid's plain ones, joined into one),
  asks, shows the window, draws the picked plan with the view's `setTrial` (beside the model) while `frame()` names the import whose own bodies are out of view (unless Show mesh is ticked), and on Make CAD runs `commandsOf(...)`
  through the host as one command. It closes when the steps change under it, and on Esc.

## Repair mesh
Make CAD does not change Repair mesh (the file doctor: `doctor-page.ts`, `doctor-worker.ts`, `interaction/doctormesh.ts`, `compiler/meshrestore/`): no file of it is edited, and `main.ts` only closes one preview when the other opens.
Where a plan's recipe is of the kind `surfaces` (exact faces), `commandsOf` hands a copy of the mesh with its corners moved onto the exact surfaces to the same builder Repair mesh uses: the import step gets `restore: 1` (and
`strict: 1`, `mesh: 0`) by `setStepParams`, as the doctor's Apply sets it. Which bodies the ring offers it for is `interaction/meshcadtarget.ts` (its own file, beside `doctormesh.ts`).

## Taking it out
1. Delete this folder, and `prototypes/mesh-cad/` (the test bed and `page-check.mjs`).
2. `interaction/meshcadtarget.ts`: delete it.
3. `main.ts`: the two imports (`MESHCAD_ID, meshCadTarget` and `createMeshCad`); `const meshCad = createMeshCad({...})`; in `menuPick` the line `if (meshCad.active && ...) meshCad.close()`; in `ringPick` the branch
   `if (id === MESHCAD_ID) {...}` and `meshCad.close();` in the `REPAIR_ID` branch; in `dispatch` the block `if (meshCad.active) {...}`; in the frame loop the line `if (doctor.open && meshCad.active) meshCad.close();` and
   `?? meshCad.frame().hide` (the line goes back to `const looked = doctor.frame();`).
4. `interaction/control/pointer.ts`: the import of `meshcadtarget.ts`, the `LEAVES` row `{ id: MESHCAD_ID, label: "Make CAD", icon: "meshcad" }`, `MESHCAD_ID` in the `shape` group's items and in `BODY_WAITS`, and the line
   `if (r.id === MESHCAD_ID) {...}`. `interaction/control/modal.ts`: `|| id === "mesh:cad"` in the `pageRun` line.
5. `ui/icons.ts`: `meshcad`. `tools/check_layers.py`: `"meshcad"` in `FEATURES`.
6. `locales/`: the texts only this tool has (the check names them: `python3 tools/check_i18n.py` lists every text of `en.ts` that is no longer in the code). `docs/decisions/dec_mesh_to_cad.md`.

A project saved after Make CAD was used opens without it: what it made are ordinary sketches, extrudes, revolves and lofts, and a suppressed import.
