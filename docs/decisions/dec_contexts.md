---
id: dec_contexts
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2717
date: 2026-12-13
depends_on:
  - dec_drawings: the drawing is the second context; a change in what a drawing is would change what there is to declare
alternative_to:
---
# Two contexts: the model and a drawing, and every thing says which it is for

`in_2717` asked whether the code needs a clear fault line between the drawing and the 3D model, "like a state", so that what is built later is declared to be in one state, the other or both. The AI's proposal, built in a first slice:

- **One type, `Context = "model" | "drawing"`, and `Where = Context | "both"`** (`interaction/context.ts`). The page's one source of truth for which context is on is `dctx.open` (drawing) in `main.ts`; the helper `inContext(where, context)` answers whether a thing is for it.
- **Every thing that is offered to the person says where it is for**: a row of the ⋯ list (`ROW_WHERE` in `interaction/appmenu.ts`: Import, Fabricate and the tutorial are `"model"`, the rest `"both"`), and, as they are added, a key, a window, a format of the Export, a ring item. A thing for the other context stays in its place and is **dimmed with the reason** (`otherContext`), since the ⋯ list always shows all its rows (`in_661`); it is not left out.
- **Export is context-aware**: in a drawing it offers what a drawing is made into (PDF, SVG, DXF, and the project file that holds the model with its drawings), not the model's formats (STL, STEP …); in the model it offers the model's. Import has nothing for a sheet, so in a drawing it is dimmed (a project is opened from Projects, which is for both).
- **What each context owns**: the model's world is the 3D view, the History of steps, the X Y Z buttons, the origin dot, the ring of the model; a drawing's is the sheet, the panel of drawings, the ring of the sheet, and the History icon's list of sheets. Entering a drawing puts the model's things away (`escape`, the ring, the tutorial held, the origin dot, X Y Z and the 3D reset pill hidden) and leaving brings them back.
- **To be done as things are added**: a new key, window or action names its context where it is declared; a check that finds a thing with no context is wanted (`tools/`), and the keys of the two contexts are still split by hand (`drawingKeys` in `main.ts` swallows the model's while a sheet is on).

Not decided by the owner: this is the AI's reading of `in_2717`; the owner has not approved the shape of it (a type and a field on each declaration, versus a larger move into one module per context).

## Rationale

`dec_drawings` made the drawing a context of its own (`in_2712`); each later complaint (`in_2715`: the 3D origin and X Y Z in a drawing; `in_2717`: 3D export formats offered on a drawing) was one more thing of the model that nobody had said was not for a drawing. Declaring where each thing is for, at the place it is declared, makes that visible in review instead of in use.
