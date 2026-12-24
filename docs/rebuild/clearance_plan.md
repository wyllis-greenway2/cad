# Clearances: the build plan (`dec_clearance_tool`)

Status: **the AI's plan, `ai-unreviewed`**. The design is accepted (`in_1855`); this order and the choices below are not. **Built in `next/` (`in_1859`): stages 1, 3 and 4; not run, not tried in a page.** Stage 2 was done on the triangles instead of the exact body (`interaction/offsetmesh.ts`): a point shared by faces goes where their moved surfaces meet, so corners of flat and square-ended round faces come out right without the kernel. That may also serve an STL export; STEP still needs the exact body. Before a stage is built its requirement rows are written (`clearance_requirements.md`) and its tests with them, to be run in a testing session.

## Stages

**0. Spike: can the engine make the adjusted body?** (`prototypes/`, throwaway.) A body plus a list of (face, amount) gives a copy with those faces moved. `moveFace` and `offsetFace` (`next/src/engine/steps/pull.ts`) already move one flat face or one round wall, with the sign wanted (positive is outward, adds material). Try them one face after another on: a hole, a rod, a bearing seat (wall and floor), a rectangular pocket (four walls and floor). Read, not tried: `offsetFace` expects flat faces beside the wall, so a chamfered or rounded hole is likely to refuse. The kernel build lists `BRepOffsetAPI_MakeOffsetShape`, which may or may not give a per-face offset; that is part of the spike.
*Done when:* we know which shapes work, whether the order of faces matters, and what is refused.

**Done (`in_1856`): no, not as the engine stands** (`prototypes/clearance-offset/README.md`). Stage 2 cannot be built on these two steps. Next, proposed: a second trial of the kernel's own per-face offset (`BRepOffset_MakeOffset`), which needs the kernel built with that one class added.

**1. Data.** `clearances: { groups: [{ name, modifier, faces: Id[] }], sets: { name: { modifier: mm } }, set }` saved with the model (`interaction/files.ts`, beside `drawings`), part of the undo state (`interaction/undo.ts`). Faces are found as steps find them, split pieces included; a face that is lost stays listed and is said to be lost. No set or number is shipped with the app.

**2. The adjusted body.** One function in the engine: the true body plus the clearances gives a copy, or says which face it could not move and why. The true body is never changed. The ghost, the measuring and the export all use it, so they cannot disagree.

**3. See and assign.** A selected face with a clearance shows its group's ghost. A button on selected faces opens the clearance tool: see-through body (the existing `seeThrough` look), groups, show one or all, add and remove faces, click again for the face behind, modifiers and sets. Ghosts are never picked and never show through a solid body.

**4. Measure.** True, clearance, result for a face; between two bodies the gap as modeled and after clearances. `next/` has no measure report yet (`gap_audit.md`, M4), so this stage is a small readout on the selection until it does.

**5. Export.** STL and STEP ask: true shape, or with a set's clearances. The result is named in the message ("12 faces adjusted, Prusa · PETG"). A face that could not be moved is listed and the person chooses; nothing is left out silently.

**Later:** the hardware tool putting its sockets in a group (`next/` has no hardware tool yet); threads; curved and freeform faces; advice for temperature and humidity.

## Choices to confirm (`q_clearance_families`)
- One group per face.
- A click selects; a button adds or removes.
- A click on a face in a group shows the whole group.
- Export makes a temporary adjusted copy. **This differs from `dec_manufacturing_version`** (accepted: geometry for a process lives in a visible, linked part). Either that entry gets an exception for clearances, or export makes such a part.
- A new copy or pattern of a face does not join its group by itself.
