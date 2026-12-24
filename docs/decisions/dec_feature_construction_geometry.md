---
id: dec_feature_construction_geometry
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_normal_cad_sketches: it is one more piece of sketches as usual CAD programs have them; that entry's staged plan and its rules for what a sketch shows decide where the toggle and the look go
  - dec_sketch_whole_after_extrude: what an extrude takes from a sketch is decided there; construction parts are the first drawn parts an extrude never takes
alternative_to:
---
# Construction geometry in a sketch

**Proposed by the AI from the walkthrough of `in_2689` (section 6 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner asked what it is (`in_2703`: "F4 what are construction lines? dashed lines for reference but don't contribute to an enclosed sketch? Do cad users expect this?") and then approved it (`in_2704`: "F4 okay approved.").**

**Decided.** A drawn line, arc or circle can be switched to construction: it is saved, drawn dashed, and used by the solver, the snaps and the constraints as before, and it is left out of regions, so out of every profile and export.

**Built (2026-12-13, `in_2704`; compiled and read, not run or seen in a page).**

- **The flag.** A drawn line, arc, spline or circle carries `construction: true` (`Line.construction`, `Circle.construction`, `operation/part.ts`); the command `setConstruction` (`refs`, `on`) sets it and takes it away. An ordinary part has no such field. **The scene version does not change (still 1)**: a file made before has no flag and reads exactly as it did. A file that holds construction lines opens in this build and later; an older build would refuse the one new command in its history.
- **Profiles, both places.** `curvesOn` / `regionsOf` (`operation/regions.ts`: the faces where curves cross) and `derivedFaces` (`operation/loops.ts`: closed chains and disks) leave construction parts out. So a construction line across a rectangle does not cut it in two, a chain closed by a construction line is not closed, a construction circle is no disk, and nothing can be extruded, revolved, lofted or swept as a profile from one. A construction line can still be the axis of a revolve and the path of a sweep, since those take a line and not a profile.
- **Everything else is as for any line:** the solver, the snaps, the offers of constraints, dimensions, dragging, Move, Delete, selection. With the detailed display on, its dimensions and marks are shown with the rest and it takes the colour of the sketch's state.
- **The look.** Dashed, in the ink of a drawn line, with a dash 2.2 times that of the measured arrows (`theme.sketch.construction`, `constructionDash`, `shared/settings.ts`). The other dashed lines of the picture (a sketch that is not the open one, a measured arrow) are paler and shorter. In a sketch that is not the open one the construction lines are faded with the rest of it. The figure a tool is drawing is dashed while the switch is on.
- **Where the switch is (on the screen first, as decided).** (1) Lines, arcs or circles of a sketch selected: one bubble in the row beside the selection (a dashed line across a figure), lit when all of them are construction; pressing it makes them construction, or ordinary again when all of them already are. A selected closed figure stands for its sides. (2) A drawing tool that is on (Rectangle, Circle, Polygon, Line, Curve, Spline): a switch "Construction" on the tool's bar; while it is on what is drawn is construction. (3) The Keyboard list has "Construction" under Sketch, **with no key**: a key the person sets does (2) while a drawing tool is on and (1) otherwise.
- **Copies and the like.** The copies of a repeat or a mirror, a paste, the offset and what Trim leaves of a construction line are construction. Trim cuts an ordinary line where a construction line crosses it.
- **Export.** SVG and DXF leave construction lines out, and no manufacturing layer is marked on one; a selection of only construction lines says so instead of exporting nothing without a word. The project file keeps them.
- **Tests:** `app/test/construction.test.ts` (written to be run later; never run).

**The AI's own choices, for the owner to confirm or change** (none of them was asked):

1. The look: the ink of a line with a longer dash (not a dash-dot centre line, not another colour).
2. The tool's switch stays on from figure to figure and from one drawing tool to the next, and goes off when the tool is put away, so that dashed lines are never drawn by surprise in a later sketch.
3. A line that a step in History is made from cannot be made construction (it is refused, with the reason): the step would be left with no profile. Deleting such a line is still allowed, as before. The same holds for a line that only ends on a side of such a figure: it cuts that side in two and the step is made from the two pieces, so it is refused too (the pieces the steps name are looked for before and after the change, `setConstruction` in `operation/commands.ts`). A line drawn onto the figure after the step was made is free: the step named whole sides and loses nothing.
4. An offset is construction only when everything picked for it is; a selection with one ordinary line gives ordinary lines.
5. The switch is not in the ring menu (the ring keeps its shape; the bubble, the tool's bar and the key are the three places).
6. Gears, cams and models have no construction switch; the copies of a mirror are changed by changing the original.
7. A rectangle or circle drawn as construction leaves its lines selected (there is no closed figure to select).

**After review (two defects, both real, both fixed; nothing was taken back).** (a) The switch was lost when a line was finished on a drawn corner, which is the usual way to go on with a line: the tool that goes on from that corner was made afresh without it, so the first segment was construction and the rest were not, and the switch on the bar read off (`clickWithTool`, `interaction/control/pointer.ts`). It was lost the same way when the tool's plane went from under it after an undo (`interaction/controller.ts`). Both now carry it, so choice 2 above is true on these paths as well. (b) The refusal in choice 3 missed a line whose end lies on a side of an extruded figure (see choice 3). Tests for all three are in `app/test/construction.test.ts`, written to be run later and never run.

**Not built.** A point as construction geometry (a drawn corner is already only a point). An infinite construction line. A way to tell construction lines apart inside a sketch that is not the open one (they are faded with it). Lines imported from DXF or SVG all come in as ordinary lines. The Learn guide has no lesson on it: no lesson's words became false, so none was changed.

## Rationale

Centring by a diagonal or a centre line is the usual habit in every program the testers came from, and today the line splits the profile.
