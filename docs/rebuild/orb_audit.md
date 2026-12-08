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
