---
id: dec_sketch_body_link
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2862, in_2861, in_2856, in_2857, in_2858, in_2859, in_2860, in_2910, in_2911
date: 2026-12-15
depends_on:
  - dec_face_edit_by_step: a pull of a face changes the step or adds one; this entry says when a pull of a body's own number goes back to the sketch
  - dec_sketch_belongs_to_step: the sketch is the step's recipe; this entry lets the recipe be a frozen copy
  - dec_scope_real_cad: history-based CAD is the base; the unlinked body is the direct-modelling side of it
alternative_to:
---
# A body is linked to its sketch or not, per extrusion; new extrusions start not linked

**Approved by the human (`in_2862`):** fix the fully married behaviour so it has no known bugs, build the fully divorced one, make it switchable, **default not linked**, a link icon on the sketches in the history list, and a message in the full-width bar after an extrude and after each switch: *"Sketch and body fully independent, edits do not inform each other"* [Link]; after linking *"Linked. Edits to body or sketch inform each other"* [Unlink]; after unlinking *"Un-linked. Sketch and body fully independent, edits do not inform each other"* [Link].

**The rules (AI's proposal for the cases the human asked about; the human has not yet answered these, they are marked provisional and are tracked in `q_sketch_body_after_edit`):**
1. **The flag is on the extrude step** (one step is one body): `linked`. A step in an older file without it counts as linked, so files keep their meaning. A sketch that feeds several steps has one state per step; the icon belongs with the body's step, and the sketch row shows the summary.
2. **Unlinked:** the step keeps a frozen copy of the profile figures made at the extrude and builds from that. A sketch edit never changes the body. Pulls and moves of the body are steps as now.
3. **Linked:** the body is the recipe of the live sketch with the later steps on top. A sketch edit rebuilds it, and the later steps are kept (a move or turn is replayed relative to the rebuilt body). A pull of a body's own number (the wall of an unmodified extruded circle, the end of an extrusion) is written to the sketch's dimension or the step's depth; a locked number refuses the pull, as a locked sketch length does (`in_208`). A body is never moved by an edit of its sketch beyond what the sketch's own change says; a constraint on the body wins and a conflict is refused and shown.
4. **Unlink** takes a copy of the sketch as it is now; the body does not change. **Link** rebuilds the body from the live sketch as it is now; the later steps are kept; one undoable step, and the bar says what will change. The copy taken at an earlier unlink is not kept: Undo is the way back to it.
5. The placement of a body (move, turn) is never written to the sketch in either state.

## Built (`in_2862`, typecheck only, not seen in a page)

- Flag and figures: `isLinked`, `frozenOf` (`operation/scene.ts`); `params.linked` (0 = unlinked, absent = linked) and `params.frozen` (JSON of the kernel's sketch operations and figures); `compiler/graph.ts` builds an unlinked extrusion from `frozen` and never reads its sketch; `compiler/compile.ts` `frozenFigures` takes them.
- New extrusions are unlinked: `operations.ts` writes `linked: 0` and `session.run` (`interaction/linkstate.ts` `freezeNew`) adds the figures in the same command, one history step. Link and Unlink are `setStepParams` (`linkCommand`), one step each; Unlink keeps the figures as they are now and the body does not change, Link makes the body from the sketch as it is now.
- Linked write-back: the wall of an extruded circle writes its diameter to the sketch circle (`linkedWall`); the lock on a wall's number is that circle's diameter relation (`wallLockCommand`); an unlinked body's wall, side and figure-behind-a-face finders are skipped (`faceedit.ts`). The lock icon on a pull's number bubble no longer closes the bubble (`controller.ts`, the `op:lock` action no longer drops the arrow selection).
- UI: a link icon on each extrusion's sketch row in the History list (`panels.ts`, `ui/panel.ts`), and the bar's note with the three texts and the Link / Unlink button (`linkNote`, `frame.ts`, `controller.ts`, `doLinkStep`).
- **Relative pivots (built, Handoff 2352):** a turn or a scale of a body keeps its pivot as the offset from the middle of the body's box before the step (`rx`, `ry`, `rz`; `rr` names the first of turns made together), and the kernel (`transform`, `pivotFrom`) works the pivot out from the body as it stands, so a body moved by its sketch is still turned or scaled about the same place of itself. The recorded absolute `px, py, pz` stay for the motion model (carried sketches, mates), which still reads them as recorded; mates' own turns keep absolute points.
- **Not built:** a sketch edit still loses the pull stacked on a round wall of a linked body when the circle is moved (the wall is found by numbers, not by a lasting name; read as the cause, not reproduced); constraints and mates win over a sketch edit only as they did; a sketch shared by two linked steps writes a wall pull to both; a face-attached sketch keeps its live link to the face when unlinked.

## Numbers and constraints shared between body and sketch (`in_2910`, `in_2911`; the AI's write-up of the owner's direction, **provisional, nothing built, not seen**)

The owner asked for no preview or confirm before Link and no "drifted" mark on an unlinked sketch (undo is the way back, and what an edit does can be seen once it is made). Instead (`in_2910`): when linked, the body's dimensions that the sketch describes match the sketch exactly, and a constraint on such a dimension, on either side, is shared and kept in step. Then (`in_2911`): the cylinder keeps its own diameter bubble, and an unlinked body needs both diameters, so neither is deleted; they are synced while linked.

6. **Linked: one dimension, two bubbles.** A diameter, a side length or a depth that the sketch (or the step) describes is one relation or one number. The body's bubble and the sketch's bubble are two views of it; typing in either changes it, and the sketch and body both follow, as the lock on a wall's number already is the circle's diameter relation (`wallLockCommand`). A lock holds against anything that moves the geometry away from the number (dragging a locked circle's edge, pulling the wall by its arrow); typing the number is an edit of that number, not a violation. Today a locked circle's diameter can still be changed from the sketch while linked; the way it gets through is not yet found. The test to hold it to: for a linked extrusion every dimension the sketch describes equals the body's measured value after every edit from either side.
7. **Unlink splits it.** The sketch keeps its relation; the body gets a constraint of its own at the same value, so the cylinder keeps its bubble and holds that diameter. Nothing changes at the moment of unlinking. How an unlinked body's own diameter lock is stored is not looked at; it needs a home on the body, and today the wall's lock icon writes only to the sketch circle.
8. **Link merges it, the sketch wins.** A body constraint with the sketch's value merges without a word. One with another value (or a mate, a reference or any other constraint the rebuilt body would break) is a violation: the app's standard violated-constraint flow runs, the constraints that would be broken flash red and a button offers to delete them and go on. No special conflict screen. Unlink then Link with nothing changed is lossless.

## Rationale

The half-linked behaviour the human found (a body pull stacked on the sketch, lost when the sketch moved, a body lock broken by a sketch edit, `in_2856`) has no single rule; two clear states with a one-step switch do, and "new bodies start unlinked" follows the human's reading that a body bound to its sketch is a pain point for many users (`in_2862`).
