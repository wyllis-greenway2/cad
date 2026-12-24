# Orb audit (`in_2181`, 2026-12-08; read from `app/src`, nothing run)

"Orb" is used for four unrelated things. Counting only what the person sees as a handle set or a ball:

## 1. Handle sets in the 3D view (`interaction/gizmo.ts`, drawn by `ui/view/gizmo.ts`)
Every set is built from four handle kinds (`HandleKind`: arrow, ring, orb (the ball), pane). **Twelve sets:**

| # | Set | Handles (ids) | Built by | Worked by |
|---|-----|---------------|----------|-----------|
| 1 | Move (a body, a part of one, a drawn figure) | arrows `move:x y z` + ball `pivot` | `moverHandles("move")` | `s.op` (kind move), `op.free`, move step |
| 2 | Turn | rings `rot:x y z` + ball `pivot` | `moverHandles("rotate")` | `s.op` (kind rotate) |
| 3 | Orient mode (ball selected) | `piv:` arrows + `rot:` rings + ball (breathing blue) | `moverHandles(.., sphere)` | `moverSphere`, `moverWas`, `frame` |
| 4 | Cross section plane | arrows `move:x y z` + ball `pivot` (since `in_2179`; before it had panes, rings, a normal arrow) | `sectionGizmo` -> `moverHandles("move")` | **its own path**: `s.drag.section`, `sectionLive`, `placePlane` |
| 5 | Circular repeat | `rot:` rings, short `piv:` arrows, ball `pivot`, panes | `gizmoFor` | `s.repeat` |
| 6 | Linear repeat | ball `lin:orb`, `lin:` and `cnt:` arrows per axis, panes | `gizmoFor` | `s.repeat` |
| 7 | Mirror | ball `mir:orb`, `mir:` arrows that end at the plane | `gizmoFor` | `s.op` mirror |
| 8 | Revolve | ball `rev:orb`, `rev:turn:` rings, `piv:` arrows, `rev:adv:` spiral arrow | `gizmoFor` | `s.op` revolve |
| 9 | Scale | `scale:` arrows + diagonal `scale` arrow + panes (a body); without panes (a drawn shape) | `gizmoFor` | `s.op` scale |
| 10 | Pull | one double arrow `pull` (push / pull, extrude, offset, hollow, offset plane) | `gizmoFor` | `s.op` |
| 11 | Round / chamfer | `edge:i`, `edge:cut:i`, `edge:end`, `edge:d0 d1` arrows | `gizmoFor` | `s.op` edge |
| 12 | Joint | ring `joint:turn` + arrow `joint:slide` | `jointHandles` | `drag.joint` |

Sets 1 to 4 are the "XYZ orb" (the same arrows and ball); 3 adds the rings; 5 to 8 are the same ball with different arrows and ids (`pivot`, `lin:orb`, `mir:orb`, `rev:orb` are four ids for one ball, checked together in `pointer.ts` `orbHit`).

## 2. The surface "orb" (shader, `ui/orb.ts`, `ui/view/highlight.ts`)
The blue ring and disc that follows the pointer on a face, a sketch shape or a pane. **Three uniform sets:** `hoverOrb`, `selectOrb` (the colour spreading from the click), `fullOrb` (a surface lit all over). Plus `faceOrb` in the frame. Nothing to do with the handles above except the name.

## 3. Screen (DOM) orbs
- the world origin dot (`ui/worldorb.ts`: click hides axes and panes);
- the `move4` badge over the mover's ball while it is free (`main.ts` `freeBadge`);
- the move / turn switch that sits on the mover's ball (`ui/modeswitch.ts`);
- the number bubble anchored at the "orb" (the middle of the handles, `ui/chip.ts`).

## 4. Not orbs
`orbit` (the camera), `orbSpots` / `snapOrb` (the snapping the ball drags use: one shared function, `interaction/orbsnap.ts`).

**Count: 12 handle sets (4 of them the one XYZ mover with variations), 3 surface-orb uniform sets, 4 screen orbs: 19 things called an orb; 4 distinct balls in the handle sets (ids `pivot`, `lin:orb`, `mir:orb`, `rev:orb`).**

## How the cross section plane's orb differs from a body's (the finding)
Since `in_2179` the *handles drawn* are the same list (`moverHandles("move")`). Everything that works them is a second, parallel path:
1. **State:** a body's move is an `Op` (`autoOp`, `s.op`); the plane has no op: `sectionNow` + `s.drag.section` + `s.sectionLive`.
2. **Click on an arrow:** a body's arrow chooses that axis alone for a free drag (a second click lets it go: `lockAxes`); the plane's arrow lays the plane across the axis and the second click flips the cut (`doSectionArrow`).
3. **Ball:** a body's ball opens orient mode (`moverSphere`, `moverOp`, a turned frame kept in `moverPose`); the plane's ball toggles `moverSphere` with no `moverOp`, so it only "puts the plane on a clicked corner, edge or face" (`sheetPlaceAt`), and the plane cannot be oriented, turned (no rings since `in_2179`) or given a pivot.
4. **Snapping:** a body's drag takes `moveSnap` (flat faces against faces); the plane's takes only `orbPlace` (the ball's own spots and alignment).
5. **Numbers:** `moveEntries` (a body: position, typed to move by) against `sectionEntries` (the plane: where it is along each axis, `typedSection`).
6. **Result:** a body's drag is one move step; the plane's is one `placePlane` step.
7. **Live view:** a body is drawn moved by `op.free` on the graphics card; the plane by `sectionLive` through `frame.ts`.
These seven are the places `sectionNow(` is tested in `handles.ts`, `pointer.ts`, `modal.ts`, `frame.ts` and `viewing.ts` (about 20 sites).

## Options (nothing built; for the human to choose)
- **A. Make the plane a thing the ordinary mover can move:** give the plane a part kind the move op accepts (`target: "plane"`-like), so points 1, 3, 4, 5, 6, 7 are the body's; only point 2 (arrow click = lay across, again = flip) stays the plane's. Removes most of the `sectionNow` branches; the cost is a move step per drag (as now) and care that a moved plane is not "a figure on a plane".
- **B. Merge the four balls into one id** (`pivot`) and one click rule, keeping what each tool does with it: small, and fewer places to read.
- **C. Leave as is** and only list it here.
Recommendation: A, then B. Not started: `dec_unified_orb` (`in_1181` to `in_1190`) had this direction and was left at its stage 1c; this audit is its next stage.

## Would one orb with optional extras work for everything? (`in_2182`, the AI's reading, for the human to confirm)
**Yes for sets 1 to 9; no for 10 to 12, which are not orbs.**
- *One orb = the body's move orb:* ball + arrows along x, y, z, in the mover's own frame (the turned frame of orient mode already exists, `op.frame`). The tool decides what a drag of an arrow means (a distance, a scale factor `ratio`, a spacing, where a mirror plane stands); the hit test, the look, the click and the number bubble are the orb's. That is what makes sets 1 to 9 one thing.
- *Optional extra arrows, along an axis, past the main one:* the repeats' spacing and count stubs (`lin:`, `cnt:`), the revolve's spiral advance (`rev:adv:`), the scale's all-together diagonal. These are "extra arrows" with their own ids and meanings and they fit as a list the tool adds.
- *The view state that shows turn and move together:* the builder has it already (`moverHandles("both")`: arrows, rings and ball), and orient mode (set 3) already shows both at once, so it is a switch on the one orb, not new drawing. The turn rings (`rot:`) and the revolve's rings (`rev:turn:`) become the same rings.
- *Needs a decision:* (a) the in-plane panes (repeats, scale): keep as an optional extra or drop (they are the only handle that is not an arrow, ring or ball); (b) the four ball ids become one, and what a click on the ball does (orient mode for a body; put-it-there for the plane and the revolve) stays per tool.
- *Not orbs, stay as they are:* the pull arrow (one double arrow along a face's normal), the round / chamfer arrows (placed along an edge, one per station) and the joint's ring and arrow. They have no ball and no x, y, z; they could take the ball-less form of the same builder, but there is nothing to gain by it.
- *Risk:* the tools' drag code reads handle ids (`move:`, `rot:`, `piv:`, `lin:`, `mir:`, `rev:`, `scale:`); one orb means either one id scheme or a thin map, and about 60 sites test those ids (`handles.ts`, `pointer.ts`, `entry.ts`, `frame.ts`), plus the tests that name them (a testing session would bring them up to date). It is a change of what everything shares: it should be done in stages, the plane first (option A above), then the repeats, mirror and revolve.
Not built; waiting for the human's word.

## `in_2183`: the human's answers, and what was done
- **Panes gone** from the repeats' and the scale's handle sets (`gizmo.ts`). `axisPanes` stays only for the Shift-on-two-arrows drag in a plane, which uses an unseen pane to hold the drag (`handles.ts`); the drawing of a pane (`ui/view/gizmo.ts`) and the pane branches of the click and drag code are now dead and can be taken out with the one-orb work.
- **Ball ids:** the AI's view is yes, one id (`pivot`), done as part of the one-orb stage and not before: today the id says what a click does (`pointer.ts` `orbHit`, and `handles.ts` treats `mir:orb` and `lin:orb` as "not dragged"), so merging means those rules are read from the operation's kind instead. Not built.
- **The three that are not orbs:** (10) the *pull* arrow, (11) the *round / chamfer* arrows, (12) the *joint's* ring and arrow. Pull and joint can still be "the orb with its frame along one axis and only that arrow or ring": the pull's frame is the face's normal, the joint's the joint's axis, no ball. Only the *round / chamfer* arrows do not fit (they are placed along an edge, one for each station of a size that changes, and two lying on the faces for two distances); they stay a set of their own. So one set is left to decide, not three.

## `in_2186`: four handle sets in all, and stage 1 built (the cross section plane)
The human's decision: **four kinds of handle set: the mover orb (move, turn, orient, plane, repeats, mirror, revolve, scale, with optional extra arrows and a "both" view), and the three arrow sets (pull, round / chamfer, joint)**.
**Stage 1 (built, not run):** a cross section plane is moved by the ordinary move operation: `Op.target: "sheet"` (`operations.ts`: `startOp`, `autoOp`, `opCommand` makes a `placePlane`), the handles are `gizmoFor`'s (the body's `moverHandles("move")` at the plane's middle), the drag, the typed number, the number bubbles, the arrow that follows the pointer and the step are the body's (`handles.ts`, `modal.ts`, `frame.ts`). The plane's own drag, `sectionLive`, `draggedSection`, `typedSection`, `sectionEntries` and `sectionGizmo` are gone. What stays the plane's: an arrow *click* lays it across the axis and the next click flips the cut (`doSectionArrow`), and its ball click is "put the plane on the next corner, edge or face clicked" (`sheetPlaceAt`): the ball's orient mode is not used for it. The live cut and frame while an arrow is pulled come from the operation's value (`section.ts` `shiftOf`).
**Next stages:** the repeats, mirror and revolve onto the one builder and one ball id (`pivot`), then the pane code that is dead, then the "both" view state.
