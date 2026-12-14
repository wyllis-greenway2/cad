---
id: dec_independent_bodies
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_269, in_270, in_353, in_2691, in_2692
date: 2026-11-10
depends_on:
  - dec_stable_references: a body needs a name that stays when the model is edited, and its faces and edges are named under it; a change to how references are named changes how bodies are named
  - dec_export_stl: the export takes the final body today; with several bodies it needs to say which (that entry's question 5 was left open for this)
---
# Independent bodies, and Add and Subtract

**Status: accepted** (`in_270`: "take your recommendations on all five", with the refinement below). Steps (1) to (3) of the order below are built; see the end.

## What is true today

The model has **one body**: the final solid of the history. All of it is one object (`BODY_OBJECT`, `b/body/o`); two pieces that do not touch are one compound to the app, so the third click selects both, Move and Rotate move both, and a fillet or chamfer or push / pull can only be told apart by the faces and edges themselves. Repeating the body joins the copies into it (or leaves them as one compound when they stand apart).

## What I think the rule should be

**A body is something you can pick up: a solid that stays one thing until you combine or cut it.** Two answers to "what makes a body independent", and I recommend the second:
1. *By shape (a connected solid):* two solids are independent exactly when they do not touch. Simple, and nothing to manage; but moving one onto the other would fuse them at once, there is no way to have two overlapping bodies, and there is nothing for Add to do.
2. **By identity (recommended):** a body is a thing the model remembers by a name. A new body is made when a sketch is extruded where it does **not** touch an existing body, or when a body is copied or repeated; an extrusion that touches a body **joins it** (as now), and a cut cuts the body it goes into. Separated bodies are therefore always independent (your first point), and bodies that were made apart **stay apart** if moved to touch or overlap, until you ask to combine them. This is how most CAD programs work, it is what makes Add and Subtract mean something, and a group (`dec_selection_tools`) stays what it is: a selection that holds together, not a body.

## How it would work (recommendation)

- **Names:** a body is named after the step that made it (`b/s_137/…` for its faces and edges), so it keeps its name through edits. When bodies are added together the result keeps the older name; when a cut splits one, the larger piece keeps the name and the other gets a new one (`s_137.2`).
- **Selecting:** the third click, and the Bodies list, take **one body**. A group can hold bodies, so several can be selected together and still be separate.
- **Operations:** Move, Turn, Scale, Copy and the repeats act on the **selected body** (today: the only one). A step that changes a body says which one by its name.
- **Add (boolean union):** with two or more bodies selected, joins them into the first one (the others are consumed). If they do not touch or overlap it says so and does nothing: they could not be one solid.
- **Subtract:** the first selected body minus the others; the others are consumed (undo brings them back). "Keep the tool" as an option later.
- **Intersect** is the same shape of operation and could follow.
- **Overlapping bodies** are allowed to exist (shown as they are); the STL export of such a model has the overlap in it, and the result line would say so.
- **Export:** one file with all bodies by default, or one file for the selected body; `dec_export_stl`'s question 5.
- **Kernel:** the graph keeps a list of solids with their names instead of one final solid; each answer gives a mesh, faces and edges per body. This is the largest part: the kernel interface, the compiler's body parts, selection and the history panel, the file (steps name their body), the fuzzer and the tests.

## Order I would build it in

(1) bodies as named solids that are selected one at a time (separated ones only: no overlap yet); (2) Move, Turn, Scale, Copy on the selected body; (3) Add and Subtract; (4) export of all or one body; (5) Intersect and "keep the tool".

## Questions that were asked (answered by taking the recommendation, `in_270`)

1. Identity (recommended) or shape (connected solid) as the rule?
2. An extrusion that touches a body joins it, one that does not makes a new one: right?
3. Subtract consumes the tools (recommended), or keeps them?
4. Export: all bodies in one file by default?
5. Start with step (1)?

## Rationale

The human found that two separated bodies cannot be selected apart (`in_269`). That follows from the model having one body, so the fix is a different model, not a selection tweak; it touches the kernel interface, the file and every operation on the body, so it is drafted for an answer before it is built.


## Refinement by the human (`in_270`)
Joining or cutting another body happens **only on the first drag of a sketch into an extrusion** (the initial extrusion: it joins a body it touches and cuts a body it goes into, as before). **Later drags and face pulls change that body alone**, even if what is pulled goes into another body: they never join or cut it. Adding and subtracting bodies is done only by the boolean **Add** and **Subtract**.

## Built (`in_270`)
- **Kernel** (`compiler/kernel/occt/bodies.mjs`, `interpreter.mjs`, `evaluate.mjs`): a body is a solid of the final compound; each keeps a name through the history by a **marker** (a point inside it, the middle of its box, kept up to date; moved with it by a move, turn or scale): the solid that holds a body's marker is that body, a solid with none is a new body named by the operation that made it, a marker with no solid of its own is gone. `KernelResult.bodies` (name, box, volume), and each face and edge says which body it is in (`body`). Move, Turn and Scale take a `body` name and move only that solid (the others stay; overlapping bodies are allowed). Face and edge operations (`faceExtrude`, `faceTilt`, `cylRadius`, `cylDraft`, `edgeMod`) run on the body that holds what they name and leave the others alone. `combine` (Add: joins into the first, refused if they do not touch or overlap; Subtract: the first minus the others, which are used up).
- **App:** a body part for each body (a single body is still `b/body/o`; several are `b/<name>/o`, with `id`, `volume`, `bbox`), faces and edges say which body they are in (`of`); the third click and the Bodies list take one body; Move, Turn and Scale of a selected body make steps that name it (`params.body`; the drawn sketches are **not** carried along); **Add bodies** and **Subtract bodies** in the Shape group of the ring and the ⋯ list (two or more bodies selected; the first selected stays), the step `combine`. `test/bodies.test.ts`, `test/independent.test.ts`.
- **Then built (`in_271`):** Copy and the repeats take the selected body (the step names it; the copies are bodies of their own, or one body where they overlap, and the others are left alone); the sketches of the step that made a body go with it when it is moved, turned or scaled alone (the other bodies' stay); **Intersect** and "keep the tools" (Subtract and Intersect, tools kept) as `combine` modes; the **export** takes all bodies by default and one or some when asked: the choice is one place (`exportScope` in `interaction/exportstl.ts`, and the kernel's `ExportQuality.bodies`), with an "Export the selected body as STL…" item when several bodies exist and one is selected. (Its first version showed a drag of one body of several by the kernel; `in_273` replaced that, below.) `test/independent.test.ts`, `test/bodies.test.ts`.
- **Smooth drag of one body (`in_273`):** the frame says which triangles (the faces the kernel gave to that body) and which box are the dragged body's (`Frame.bodySplit`); the view splits the mesh and the outline into a group of its own for the drag and moves only it by the matrix (`ui/view/content.ts` `split`, `ui/view.ts`); put back whole when it is let go. `test/independent.test.ts`.
- **Sketches drawn on a face of a body (`in_277`):** the plane made for drawing on a face names the body it is a face of (`Plane.body`; a plane is reused only for the same body, as bodies' faces can lie in one plane), and a move, turn or scale of that body alone carries them (and `laterMotion` counts it for an extrusion made from such a sketch). `test/independent.test.ts`.
- **Found with two cylinders (`in_291`), the places that still assumed one body:** **Delete** of one body took every body's steps; it now takes the step that made that body (`x_<step>` in its id) and the steps made on it alone, and with one body it still takes all. **Shift** on a selected whole body adds or takes out the whole body that is clicked (it added a face before). **The arrows and rings of Move and Turn** stand in the middle of the selected body (they stood in the middle of all). **The view turns about the body in view** (the body whose middle is nearest the line of sight, kept for the whole drag; with one body it is the middle of the model as before): turning about the point between two bodies far apart threw the one in view off the screen. **A body that is selected whole is dragged free by pressing on it**: it goes where the pointer goes on the plane through its middle that faces the camera, as one move step by a vector (`vx vy vz` in the step; the kernel, the markers and the picture all read it), the sketches of the body carried; the arrows still make exact moves. The **⋯ menu** now lists only what the ring does not (the app's own things).
- **Boolean menu (`in_294`):** Add and Cut replace Add / Subtract / Intersect / keep the tools: see `dec_boolean_cut`.

## Figures extruded together are separate bodies (`in_353`)

Selecting two separate closed figures and extruding is one gesture, not one body: each figure becomes an extrude step of its own (a hole drawn inside a figure stays with it), so each is a body with its own name (`x_<step>`), its own height (pulling the end of one changes only it, whatever its outline is made of) and its own sketches to carry when it is moved. The steps are made together (one undo takes them all) and decided together: all `cut` if the whole took material away, all `new` if every figure made a piece of its own, else `add` (`runop.ts`; asking the kernel for each step on its own would ask for lists it has not worked out, and in the browser its answer comes late). A figure that touches a body joins it, as an extrusion always did.

**A body that gets much thinner keeps its name (`in_982`):** a body's marker is the middle of its box, kept up to date; a push or pull that made a body so much thinner that the old middle fell outside it left the marker with no solid, and the body was named anew by the step (a lid pushed in from 24 mm to 5.5 mm became `x_s_043` and a mate on `x_s_040` was *lost*, so it could be pulled off). A marker now also keeps the box it had, and a marker whose point is outside every solid takes the free solid that shares most of that box (`kernel/occt/bodies.mjs: trackBodies`); a move or a reshape drops the kept box.

## Confirmed by the owner after the walkthrough of 2026-12-12

**Confirmed as it stands (`in_2691`, `in_2692`; question 14 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`).** Asked whether an extrude should get a "New body" toggle and a notice when it joins (`f360-no-new-body-in-extrude`, `onshape-extrude-fuses-no-new-body-choice`), the owner declined both: "its supposed to only join when intersecting into its own body, we don't really need a join notice because its annoying and and the boolean add can already do that"; and said the rule again in full (`in_2692`): "if you extrude positive directly off the face of a body it should be part of that body, if you extrude negative it cuts into that body. Face push and pulls interact with its own body only, face pushes can push all the way through, and body planes can merge into its own body. If a other extrusion on first extrude is positive but then hits another body it switches to negative and starts cutting that body. That is how it is supposed to work." No toggle and no join notice; the two findings are by design; nothing to build. A figure that is not drawn on a body's face and only touches a body was not spoken of in these words; what this entry says of it stands. The rule itself is written out in `dec_extrude_cut_or_add_rule`.

## Bodies in the same place keep their names (`in_2741`; the way it is done is the AI's own, not reviewed by the owner)

The owner asked for the pinned fault to be fixed (`in_2741`: "fix the three pinned items in risky code"); how is the AI's choice (`ai-unreviewed`), and nothing in the rule above changes. The fault: the marker's point alone said which solid a name belonged to, so two bodies whose boxes held each other's points equally near (one slid exactly into another, one inside another with the same middle) gave both names to the first solid in the list; the next step that named one acted on the other, and the names changed hands. Now (`bodies.mjs`):
- A marker also carries the solid it was given: its place in the list (`lump`) and what that very solid is known by (`key`, `solidKey`). A step that names a body (`lumpOf`, `lumpsByName`: move, turn, scale, reshape, repeat, Add, Subtract, Intersect, export of one body, a drawing of one body) takes that solid; the point is used only for a marker that does not say.
- After an operation (`trackBodies`) the names are given by the points as before, in the same order; only where several solids are equally near a body's point (to within the box slack the file already has, `BOX_SLACK`) is the body told by its solid (after review, `in_2741`): the very solid that had the name, if the operation left it as it was; else a solid the operation says it made of that body (`cameFrom`: a cut of several bodies, `cutFrom`, and a subtraction from several, `combine`, say so, since the one puts the bodies it did not meet first and the other lays the results out in the order they were chosen in); never a solid that is, or was made of, another body still to be found; and for bodies moved all together, which have no solid to be known by any more, the place in the list, which such a move keeps. The place in the list is not asked for anything else.
- Where one solid is nearer a body's point than the rest, the name goes to it as it always did, also when that solid is another body's own left as it was (a block cut short by a cutter kept with `keep: 1` still gives its name to the cutter, as files saved before have it; `kept` by name, `in_2705`, is how steps made now avoid that). A file needs nothing new: the marker is worked out, not saved. **Open for the owner:** giving every body the operation left as it was its own name first, whatever the points say, would be the truer naming, but it renames bodies in files saved before (a later step that names a body by what it was called then would act on another body, or find none), so it was not done.
- **A file made while the fault stood** builds differently where two bodies have the same box middle, not only where they fill the same place: a shaft in a ring, a pin through the middle of a block, a part centred in a housing. If the names had already changed hands in it (one of the two moved or turned in place) and a later step named one, that step then acted on the solid shown under that name; it now acts on the body the name was given to. That is the fault mended, and it cannot be kept both ways.
- Not covered: a figure pulled into several bodies at once with no word of cut or join (`cutOrAdd`) still cuts them as one compound, which does not say which solid came of which body (and is not a sound argument for bodies that overlap, as pinned with `in_2740` for `partMet`): of two bodies in the same place cut that way the first of equals has the name, as before.
- Not covered: a step that names a **face** (a pull, a tilt, a round) says no body, so of two bodies with the same face in the same place it still takes the one the face fits best, the first of equals. `app/test/bodies.test.ts`.
