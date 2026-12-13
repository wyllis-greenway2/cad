---
id: dec_feature_project_edges
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_body_edge_pieces: that entry chose independent copies of body edges for regions; projected real lines are such copies and reference lines are the tied kind it did not choose
  - dec_no_sketch_isolation: body corners and lines are already outside anchors of a sketch's solve by that entry; a projected reference line is such an anchor made visible
  - dec_feature_construction_geometry: one of the three kinds a projection can be made as is that entry's construction line
alternative_to:
---
# A projection tool: a body's outline projected into the sketch plane

**Where it came from.** The AI proposed a Project entry for picked body edges (section 9 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner made it a general tool. `in_2703`: "F9 Maybe we should have body profiles ortho projected into sketch planes anyway as a generic tool, weather those lines are construction or reference lines or real lines would be a choice." `in_2704`: "F9 okay lets build a projectiontool."

**Decided.**
- **A projection tool.** A body's outline (its profile) is projected orthographically, straight along the sketch plane's normal, into the sketch plane.
- **The user chooses what the projected lines are:** construction lines, reference lines, or real lines. The tool offers the three; it does not choose for the user.

**Built (third pass, `in_2705`; nothing of it has been run in a page or by a test yet, see "Not checked").**
- **Where it is.** Project is in the ring's Sketch category with the other sketch tools (after Offset) and is a keyboard action with no key of its own (Settings, Keys, Sketch: "Project"). It works in an open sketch and says so otherwise.
- **How it is used.** It waits as Subtract does: each click adds what is under the pointer, or takes it out again; the bar holds the choices; Enter, the check or a right click applies; Esc leaves with nothing made. While it waits, what would be drawn is shown on the sketch's plane.
- **What is projected (two choices on the bar).** "Body outline": every click stands for the body it is on, and the body's outline as seen square-on to the sketch's plane is projected (the edge of its shadow; a hole that goes right through is part of it; edges inside the shadow are not). "Faces and edges": the edges clicked and the edges of the faces clicked.
- **What the lines are (three choices on the bar, none chosen at the start).** Applied with none chosen, the tool draws nothing and says to choose. Construction: ordinary movable lines that are construction geometry (`dec_feature_construction_geometry`), a copy that does not follow. Reference: lines that follow the body and cannot be moved (below). Real: ordinary movable lines, a copy that does not follow, that close profiles; ends that meet share a corner.
- **The projection is the kernel's.** `app/src/compiler/kernel/occt/projection.mjs`: edges and faces are read edge by edge and laid on the plane; a body's outline comes from OpenCASCADE's hidden-line projection (`HLRBRep_Algo`, through replicad's `makeProjectedEdges`), of which the pieces kept are those with the body's shadow on exactly one side (the shadow is the body's faces meshed finely and laid on the plane).
- **What curve comes back as what.** A straight edge: a line. A circle seen square-on: a circle, or an arc with its centre. A circle or an ellipse seen aslant: an exact ellipse (`dec_sketch_exact_curve`; a whole one as two halves). A B-spline or Bezier edge: the same curve with its poles brought onto the plane, which is exactly its projection. Any curve seen edge-on: the straight piece it covers. Anything else (a hyperbola, a parabola, an offset curve, and whatever the hidden-line projection hands back in a form that cannot be read): a spline through 17 points of it, which is an approximation; the tool counts these and says so when it applies. Straight pieces along one line that touch or overlap are one line.
- **How the reference kind is stored and kept up to date.** The scene holds a record for each (`Scene.projections`, `app/src/operation/projection.ts`): the sketch's plane, the sketch, what was projected (a body by the name it keeps through the history; a face or an edge by its lasting name where it has one, `dec_stable_reference_mechanism`, and by where it was when picked) and the curves of the kernel's last answer. It is made by a command (`addProjection`), so it is in the history, undo and the file. Each time the model is compiled the records are asked of the kernel with the model itself (`KernelGraph.projections`), the answer is written into the records and the lines are made again from them, as a repeat's copies are; a drawing constrained to them is solved again against the new lines. The lines are named after the record and the curve's own number (see "After review"), are `reference` and `construction`, and are saved. When what was projected is gone the lines stay where they last were and the record holds the reason in plain words.
- **Delete** on any line of a reference projection takes the whole projection away ("Delete projection"); it is refused, with the reason, while a constraint, a dimension or a drawn line is made from it. A sketch deleted whole takes its reference projections with it.

**The AI's own choices, not the owner's (to confirm or change).**
1. A reference line is construction geometry: it takes snaps, constraints and dimensions and closes no profile. To extrude an outline, Real is chosen. (The entry left "what a reference line is" open; this is the AI's reading of it.)
2. Both of the open readings of "what is projected" are offered, as a choice on the bar, with Body outline first.
3. The outline is the edge of the body's shadow, holes through it included; the outline of the part cut by the sketch plane is not offered.
4. One projection for each body: two bodies clicked are two projections, each following its own body.
5. The look of reference lines: dashed like construction lines, in a purple of their own (`reference` in `shared/style.ts`) and a shorter dash (`settings.theme.sketch.reference`, `referenceDash`).
6. The name on the screen is "Project"; the choices read "Body outline", "Faces and edges", "Construction", "Reference", "Real".
7. The picture shown while the tool waits is drawn as reference lines whichever kind is chosen.
8. A file with a reference projection is opened by replaying it against the kernel, as a file that names the body is.

**Not built.**
- Lines of another sketch are not projected (the tool says so); nor a whole sketch, a point, or a plane's cut through the body.
- A reference projection cannot be turned into real or construction lines afterwards ("break"), and what it projects cannot be changed after it is made: it is deleted and made again.
- A reference projection whose source is gone is not marked on the screen: the reason is in the record and in the compiler's outcome (`CompileOutcome.projections`), and nothing reads it yet.
- A reference line's name is kept by likeness, not by the edge of the body it came from (see "After review"): the kernel's hidden-line projection does not say which edge a piece of the outline is. When a line goes and an unlike one of the same kind appears in the same change, what was made from the first is then on the second.
- A reference line the body no longer shows, kept because something is made from it, is not marked on the screen: it looks like the other reference lines. The reason is in the record (`lost`, `gone`) and in the compiler's outcome, and nothing reads it yet.
- A projection of the only body there is does not name that body (a model of one body gives it no name): when a second body is made, the projection no longer knows which is its own and its lines stay where they last were. Found while fixing the review; not fixed.
- A sketch dimensioned to the outline of the very body it shapes follows that outline once each time the model is made; nothing stops such a circle of cause (for a projected face or edge with a lasting name it is told and the sketch is held instead).
- A curved face or an edge with no lasting name is found again only where it was; a flat scene face that the kernel holds as several faces projects the one under the click; half of a round edge projects the whole edge.
- Arcs of the outline that the hidden-line projection hands back as B-splines stay B-splines (exact sides), not arcs; pieces of curves that overlap only in part are not joined (straight ones are).
- A body of more than 2000 faces is refused for the outline, with the reason.
- No row of the History list, and no own entry in the bar of a selected reference line beyond Delete.

**After review (third pass, `in_2705`; a reviewer read the first build and named four defects).**
- **A line keeps its name.** Each curve of a reference projection has a number that it keeps for as long as the body shows it (`ProjectionRecord.names`, `carried` in `app/src/operation/projection.ts`); its line and its ends are named after that number, not after its place in the kernel's answer. A new answer is paired with the curves there were: a curve exactly as it was is itself; of the rest, the two of one kind that are least unlike are paired first, then the next (a line is never an arc), and a line the kernel reads from the other end is turned back so each end keeps its name too. A hole made through the body, which puts a circle at the head of the answer, no longer moves a dimension to another line. A record written before has no names and reads as before.
- **A line that goes is not taken from under what is made from it.** When the body no longer shows a curve and a constraint, a dimension or a drawn line is made from it, the curve stays where it last was, the record lists it (`gone`) and says so in plain words (`lost`); when the body shows it again it is that curve again. With nothing made from it, it goes. Nothing of the person's is deleted.
- **A built sketch follows a reference line.** A constraint or a dimension between a sketch that a step is made from and a reference line is a reference, as one to an edge of the body made before the sketch is (`projectionReferences` in `app/src/compiler/solve.ts`, beside `bodyReferences`): the sketch is not held where it is, it goes with the line, and the model is made again once with the sketch there. The reviewer's conflict was real where the projection is not of the built sketch's own sketch; a projection made in the same sketch was already free of the hold, because its lines are parts of that sketch. A circle of a reference projection keeps its size in the solve (an "equal radius" to it sets the drawn circle, never the reference).
- **No projection is worked out on the rough frames of a drag.** The kernel answers projections only with the whole answer, not with the draft and lite answers made at each size while a size is dragged (`evaluate.mjs`, as for the cut faces of section planes): the reference lines stay as they were during the drag and are brought up to date when the pointer is let go. An outline kept from before is found by its own body alone, so a change to another body does not have it worked out again.
- **Project ends with its sketch.** However the sketch is left (Finish sketch, the sketch's pencil, Esc, its plane gone, an operation that ends it), Project stops waiting with nothing made: its bar goes and a click is an ordinary click (`controller.ts`).
- The AI's own choices here, for the owner: (9) names are kept by likeness with no limit on how unlike two paired curves may be, as a relation to an edge of the body that is gone goes to the edge most like it (`in_309`); (10) a line that goes while something is made from it is kept in place, not deleted with what is made from it and not refused; (11) reference lines do not move during a drag of a size, only on release.

**Not checked.** The house rule allows no test, page or kernel run in a building session. The code compiles and has been read; `app/test/projection.test.ts` is written to be run later (the tests of "After review" too: names kept, a line kept while used, a built sketch following a reference line in the solve and across a change of the body, no projections in rough answers, Project ending with its sketch). What most needs a real run: the kernel's outline (what the hidden-line projection returns, and the shadow filter), and the tool in a page (picking faces while a sketch is open, the bar, the picture while it waits).

## Rationale

Drawing against what is already there is how a sketch is tied to a body. A general tool with the kind left to the user covers the toolmaker tester's request (edges that follow) and the plain copy the app already makes of a face's edges, in one place.
