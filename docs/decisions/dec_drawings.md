---
id: dec_drawings
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2708, in_2709, in_2710, in_2711, in_2712, in_2713
date: 2026-12-13
depends_on:
  - dec_scope_real_cad: 2D drawings are one of the things real CAD expects; this is the first of them
  - dec_kernel_hybrid: views are made by the kernel (OpenCASCADE hidden-line removal), so they are only as good as it is
  - dec_export_flat: the 2D output of a drawing reuses the SVG and DXF writers (`compiler/flatfile.ts`)
  - dec_modifications_are_steps: a drawing's making and changing are steps of the history like everything else
alternative_to:
---
# Drawings: sheets of views made live from the model

`in_2708` asked for a drawing system; `in_2709` chose: **engineering drawing sheets**, **first slice = a sheet with base and projected views**, views **live** (they follow the model), and a design entry first. The AI's design was approved by `in_2710`, with the AI's leanings taken for the open questions below (marked *decided*).

## What a drawing is

A **drawing** is a thing of its own in the project, like a sketch (`dec_normal_cad_sketches`): it has a name ("Drawing 1"), a **sheet** (size and orientation: ISO A4 to A0, ANSI A to E, landscape or portrait; a border and a **title block** with the usual boxes: title, drawn by, date, scale, sheet, units, material, revision), and **views** placed on the sheet. A project can hold many drawings. It is opened from a "Drawings" list next to the Sketches list, and drawn in a 2D page of its own (the model's 3D view stays; the drawing is not a mode of it).

A **view** is made of one or more bodies seen from a direction at a scale. Kinds, by stage:

1. **Base view** (stage 1): bodies, a direction (Front, Back, Top, Bottom, Left, Right, Isometric, or the camera's present view), a scale (1:1, 1:2, 2:1 ... or typed), a look (visible edges only; visible and hidden dashed; shaded is not in the first slice).
2. **Projected views** (stage 1): dragged out from a base view to its side or above it; they keep the **first-angle or third-angle** alignment (a sheet setting: third-angle for ANSI, first-angle for ISO) and move with their parent along the alignment.
3. **Section, detail and auxiliary views** (stage 3, later): a section cut along a line drawn on a view (reusing the cut of `dec_cross_section`, with hatching), a magnified detail circle, an auxiliary view perpendicular to a chosen edge.
4. **Dimensions, notes, centre marks, balloons** (stage 2, later): see the open questions on how a dimension is tied.
5. **Output** (stage 4): the 1:1 PDF `dec_exchange_gaps` was waiting for, SVG and DXF of a sheet, print scaling.

## How it is made (the AI's reading)

- **Engine:** the kernel's hidden-line removal. The custom OpenCASCADE build already binds `HLRBRep_Algo`, `HLRBRep_HLRToShape` and `HLRAlgo_Projector` (`tools/kernel-build/custom_build_single.yml`), so no new build is needed. For one body and a direction it returns **visible and hidden, sharp and smooth, outline edges**, as curves (lines, circles, arcs, splines) in the view's own 2D frame, not a mesh. A new kernel function (`compiler/kernel/occt/projection.mjs`) is the only code that touches OpenCASCADE (`inv_kernel_boundary`); it takes a body, a direction and an up vector and gives plain 2D pieces.
- **Layering:** a view's pieces are plain data (`Piece` as in `flatfile.ts`, with a `layer` of *visible*, *hidden*, *centre*); the drawing's data and the sheet's maths are pure (`inv_math_pure`); the page only draws them (`inv_no_logic_in_ui`).
- **Live:** a drawing stores **the view's recipe**, not its lines: which bodies (by their lasting names, `dec_stable_reference_mechanism`), the direction, the scale, the position on the sheet, the look. The lines are made again when the model changes, in the worker the kernel already runs in, and kept by their stamp (as `dec_sharp_edges_once` keeps answers), so an unchanged view is not recomputed. A view whose body is gone is kept and marked broken, not deleted.
- **In the history:** adding a drawing, a view, moving or rescaling one are steps (commands) so undo, the step list and Save and Open work with no new mechanism. Where the drawings are stored in the project file (the scene's base, or a list beside `commands`) is open below.
- **Units and scale:** the sheet is in millimetres (inches for ANSI sheets, as a setting); a view's scale is a ratio and the line widths and dash lengths of the sheet are in sheet millimetres, so they do not scale with the view.
- **Standard:** line types and widths follow ISO 128 (continuous thick for visible, dashed thin for hidden, chain thin for centre lines), and the title block follows ISO 7200 for the boxes it has. Sources to be read and logged in `docs/sources/README.md` before they are built from; the standards are copyrighted, so only the rules, not the text, are used.

## Stages

1. **Sheet and views:** the Drawing object, sheet sizes and title block, base and projected views, hidden-line removal, scale, live update, drawn in a 2D page, saved with the project. Usable on its own as a picture of the part.
2. **Dimensions and marks:** driven (measured) dimensions, centre marks and lines, notes, a bill of materials later with assemblies.
3. **Section, detail, auxiliary views, hatching.**
4. **Output:** PDF 1:1, SVG, DXF, print.

## Open questions, for the owner

- **Where the drawings live in the project file. (decided, `in_2710`: the AI's leaning)** In the scene (so undo, replay and Save already carry them) or beside the commands (so a drawing can be changed without touching the model's history)? The AI leans to the scene, as steps.
- **How a dimension is tied (stage 2). (decided, `in_2710`: the AI's leaning)** To the model's edges and faces by their lasting names (associative, the CAD norm, and it follows `dec_stable_reference_mechanism`), or to the view's lines only? The AI leans to the model's names.
- **Several drawings and one title block template. (decided, `in_2710`: the AI's leaning)** One template for the project, or a template library (company blocks)? The AI leans to one editable template to start.
- **Sheet standard defaults. (decided, `in_2710`: the AI's leaning)** ISO (A sizes, first angle) or ANSI (letter and tabloid, third angle) as the default, by the units the person chose? The AI leans to following the app's unit setting.
- **Assemblies.** The app's bodies are one scene; whether an exploded view or a parts list is wanted waits for the assembly decisions.
- **Dependencies.** None expected: PDF writing (stage 4) may need one (a PDF writer), which gets its licence recorded first (rule 10) and is decided then.

## Built: stage 1 (`in_2710`; typecheck only, nothing else run)

- **Kernel:** `compiler/kernel/occt/projection.mjs` (`viewOf`: OpenCASCADE `HLRBRep_Algo` and `HLRBRep_HLRToShape`, sharp edges and outlines, visible and hidden; smooth tangent edges such as a fillet's are **not** drawn yet; an edge-on circle becomes a line, the two halves of a circle become one circle) and `exportViews` in `evaluate.mjs`; asked through the same worker queue as the exports (`Kernel.exportViews`, `ExportQuality.views`, `kernel-worker.ts`, `kernel-async.ts`). **Probed in node on a block with a blind hole** (x to the right, y up and the hole hidden from the side and below were right; a cylinder from the side gives its two sides, from above one circle); nothing else of this was run.
- **Data** (`operation/drawing.ts`, pure): sheets A4 to A0 and ANSI A to E, the title block, views as recipes (`bodies`, `dir`, `scale`, `at`, `hidden`, `from`), the frame of a view and how a projected view opens out of its parent (above or beside, first or third angle, edges lined up), standard scales, the layout, and `arrange` (the scale that fits and the views in the middle of the room, other base views beside the main group). Kept in the scene (`Scene.drawings`, saved in the project file) and changed by three commands (`addDrawing`, `setDrawing`, `deleteDrawing`; `operation/commands.ts`), so undo, Save and Open work as they do for the model.
- **Picture** (`operation/sheetsvg.ts`): the sheet as an SVG in millimetres: border, title block (title, company, drawn by, date, material, revision, scale, sheet), thick visible lines, thin dashed hidden lines, a caption under each view. The same text is the SVG file ("Save SVG", a small part of stage 4 that came free).
- **Working on a sheet uses the app's own interface (`in_2711`, which replaced a first page with a bar of its own that did not fit the rest of the app).** ⋯ then **Drawings…** puts the app in a drawing's context: **the panel on the left** (`ui/drawingbox.ts`, the gear box's window, `interaction/drawingtools.ts` says what it holds) has the drawing's set-up, every row applied at once as a step: which drawing is open, its name, the list of views (select one), Add view, the Scale of the view selected, Hidden lines, Fit scale, Delete view, the sheet (size, portrait, projection angle) and the title block; **the right click is the app's ring** with the tools for working on the sheet: Add a view (the six directions and the isometric, projected from the view selected), **Measure** (the distance between two points of a view, snapping to the ends of lines and the centres of circles; the diameter and radius of a circle; read in the number system of the settings, marked on the sheet, not kept), Scale (fit, or a standard scale for the view selected), Show or hide the hidden lines, Delete the view selected, Save the sheet as SVG, Show the whole sheet, Back to the model. **The sheet** (`ui/drawingstage.ts`) is only the picture: a press selects a view, a drag moves a base view with the views projected from it, the wheel zooms, a drag on the paper pans. Esc puts away the measure tool, then the selection, then the drawing; Ctrl+Z, Ctrl+Shift+Z and Delete work. **The tutorial is held while a drawing is open** (`learn.suspend`): no bar, no tag, nothing counted, and it goes on where it was when the drawing is left. The lines of the views are kept for the same model and view (`askViews`).
- **A context of its own (`in_2712`).** ⋯ then **Drawings** goes straight into the drawing context (with no drawing yet it shows the panel's New drawing…), and while in it that row reads **3D modeling** and goes back; Esc never leaves it. The panel's cross only puts the panel away (the ring's Show or hide the drawing's panel brings it back); the context stays. **One file, saved at each edit:** a drawing is made and changed only by commands of the project's history, so it is in the same project file as the model and is kept by the same save at every edit (`dec_save_on_every_edit`); undo and redo reach both in the one order. **Following the model:** the views are made again by themselves whenever the model changes while a drawing is open, and when a drawing is opened; the scale and the places of the views are left as they were (Fit scale remakes them). A button, **Update from model** in the panel and in the ring, forgets what was kept and asks the kernel again, for when a view looks out of date.
- **A default drawing is there to be changed (`in_2713`).** Going into the drawing context with no drawing makes one at once, as a step that can be undone: the front, top and right views of every body at the scale that fits, on the sheet the number system gives, with the title block empty but for the date; with no body yet, only the sheet, its border and its title block, and a drawing that has no views gets them on entry once there is a body. The panel's rows then show what they change: the sheet's size and direction, the projection angle and the title block's boxes. New… still asks the questions of a new drawing.
- **The four open questions** are taken as the AI leaned (`in_2710`): drawings are in the scene as steps; one title block, editable on each drawing; the sheet follows the number system (ANSI B and third angle in inches, A3 and first angle in millimetres).

**Not built, and not checked:** the drawing's panel, ring and sheet were **never opened in a browser** (the working agreement allows no page check unless the owner authorizes one), so their look, the drag, the zoom, the ring and the measuring are unverified; no tests were written or run. The sheet sizes, margins, the title block's boxes and the line widths are from the AI's general knowledge of ISO 5457, 7200, 128 and 5455 and ASME Y14.1, **not from reading those standards** (no row in `docs/sources/README.md`). A model with no body says so; a very heavy model blocks the kernel's thread while the views are made (no limit or cancel yet). Stages 2 to 4 are not started.

## Rationale

A drawing is how a part leaves the screen for the shop, the customer and the standards body, and real CAD without it is a toy (`dec_scope_real_cad`). Making the views from the kernel's hidden-line removal gives true curves, so dimensions and exports are exact, and the build already has it. Storing the recipe rather than the lines is what makes a view live, and fits the history: the model stays the one truth (`prin_graph_is_truth`). Stage 1 is deliberately only the picture, so the shape of the sheet, the view and the page is settled by use before dimensions, which are the hard part, are built on it.
