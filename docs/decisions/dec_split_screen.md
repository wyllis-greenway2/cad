---
id: dec_split_screen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3425, in_3427, in_3453, in_3457, in_3477, in_3480, in_3496, in_3509, in_3529, in_3534
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the screen writes its cuts into its record, and a rebuild never plans them again
  - dec_drawings: the screen is a mode of its own made the way the drawing is
  - dec_manufacturing_version: the pieces are copies and the body they are cut from is left as it is
alternative_to:
---
# The Split and key part screen

The human's design: under Fabricate, a view of its own with a copy of the part; give the largest piece size; it cuts, and the cut planes can be moved by hand without letting a piece grow past that size. Built (`interaction/splitscreen.ts`, `ui/splitpanel.ts`, `ui/splitplanes.ts`, the grid mode of the `split` kernel op): ⋯, Fabricate, **Split and key part**. One number, the largest piece (starting 220 mm). The part is shown whole with flat cut planes, each with a grip that is dragged, stopping before a neighbouring piece would be too big; − and + take a plane away or add one across X, Y or Z (spaced evenly again). It starts with one plane in the middle of each side (eight pieces), more where needed, none across a side under 20 mm. **Cut** shows the pieces pulled apart (by a tenth of the part, at least 20 mm) with **loose dowels** (5 mm, 6 mm into each side, 0.2 mm clearance, up to two on a shared face); **Move cuts** goes back; Export pieces writes the pieces and dowels (STL by default). Nothing is worked out while a plane is dragged.

**Pie slices** (`in_3480`): **Cut as** chooses flat planes or pie slices. Slices go round the X, Y or Z axis through the middle of the part, four to start (more where a slice would be too wide), turned all together by dragging a grip; − and + change how many; a **middle core** of a typed width is left as a round piece; the cuts across the axis work as before. Dowels join slice to slice, level to level, and slice to core. A slice is sized from the part's own outline (`interaction/slicefit.ts`, `in_3509`), turned as it likes on a square of the largest size; turning stops short of an oversize slice, and Cut is refused while one is oversize. The AI's own, unreviewed: that a slice may be turned to fit, the axis fixed through the middle of the part's box.

**Keys** (`in_3496`): a dowel's place is found on the area where the two pieces really touch, so a thin wall gets one; where no dowel fits, the panel says how many joints have none. The panel has **Dowel width**, **Dowel depth** (into each side) and **Hole clearance** (the hole is that much wider). The AI's own, unreviewed: two dowels a joint at most, a smaller size (0.6) tried second, the wall kept round a hole (1.5 mm, less for a small dowel, 0.6 at least).

**Drawn cuts** (`in_3529`), built (`in_3534`; `interaction/drawcut.ts`, `splitDrawn` in the interpreter), never run: **Cut as, Draw cuts**. Each click puts a point on the part, snapped (a drawn point, a corner or the middle of an edge, the middle of the part, a straight direction every 15 degrees or along an axis, an edge); the line to it is shown where it meets the surface; a double click, Enter or **Finish line** ends it, a click on its first point closes it. The person designed it: the cut goes **straight through** along the way they were looking. The AI's own, unreviewed: the way is taken when the second point is put down; an open end is run on 1 mm (more where the outline is just past it); dowels on the faces two pieces share; pieces over the largest size are said, not stopped. Drawn with the Part cutter (`dec_part_cutter`): the same snapping, lining up and dot dragging.

**A mode of its own, as a drawing is** (the last input): a **Back to modeling** button in the bottom bar; no ground, origin or model; the corner icon and the panel's cross show and put away the panel; Esc does not leave. **Its work is apart from the model:** a split is kept in `Scene.splits` (`addSplit`, `setSplit`, `updateSplit`), never a step of the model; Undo and Redo on the screen reach only these. A split keeps **the model as it was** when made or last updated, so the pieces stay until asked: when the model has changed, the bottom line says so with **Update split**, which keeps the typed cuts. (A drawing remakes its views by itself on entry and offers only for a change made while it is open; the split offers in both cases, as the input asks.)

The AI's own choices within it, not yet the human's: one size for all three directions (the printer's room as a cube); loose dowels as the first key and their numbers; one split for each body; the kept copy of the model, which makes the project file larger.

**Not built:** choosing where the slice axis stands, slices of uneven width, radial cuts from a centre (not proposed), angled planes, dragging dowels, other joints, printing direction, printer presets.

## Rationale

It follows the flow the human described (`in_3425`) with the smallest geometry that shows pieces and keys.
