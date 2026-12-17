# Steps that still find their face, edge or body by position (2026-12-17)

Asked for by the owner (`in_2977`): "the full list". **Nothing in the code is changed by this list**, apart from the tilted round wall, mended in the same session and marked below. Nothing here is decided; the order at the end is the AI's suggestion.

How it was made: five readers went through `app/src` by area (pulls of flat faces, round walls, edges, sketches on faces, bodies). Everything is from reading the code, **nothing was run**; where a case is only plausible it says "read, not run". Duplicates across areas are merged. Afterwards I read the cited code myself for seven of the most severe items (1, 5, 7, 9, 10, 11, and the scale part of 6): all seven hold as written, none was dropped.

Line numbers are as the readers saw them (between commits `72f0eb7b` and `ccdfc315`); `graph.ts` and `interpreter.mjs` have moved by some tens of lines since, so the function name is given to find the place.

The short answer to "why does its place in space matter": a lasting name is a permanent id, but the kernel does not say which face became which after a step, so after every step the names are put back on the faces by plane, axis or box (item 4). Most of what follows is either a step that never kept the name, or a name that is itself a position or a rank.

## Summary, most severe first

Counts: 31 can do the wrong thing with no word, 7 fail with a message, 10 are only cosmetic or slower, 5 touch old files only, 23 are already right.

| # | Step | How it finds its thing now | When it goes wrong | Fix |
|---|---|---|---|---|
| 1 | Pull of a named flat face: the last hop | name, then plane + point, then the smallest box holding the point | two faces in one plane round the same middle (ring and island): the island moves | medium |
| 2 | Which name a clicked flat face gets | nearest named point on the plane | ring and island; a small face beside a long L-shaped one | medium |
| 3 | Faces named by rank (hollow walls, repeat copies, combine, reshape, import, rim and corner faces of rounds), and edges beside them | `<step>:<rank>` by sorted place | the step makes one more or one fewer face: the name means a neighbour | large (parts medium) |
| 4 | Carrying every name from step to step **[small part (b) and the two-level-blocks case mended, `in_2997`]** | by plane, axis or box after each step | a face cut in two; a pin inside a moved block; curved faces after a turn | small parts now, large cure |
| 5 | Fastener hole on a face (flat or round) | world numbers only | plate made thicker, moved or turned by an earlier step: hole in the wrong spot, can cut another body | medium |
| 6 | Sketch on a face | numbers; the name corrects the height only | body moved sideways or turned upstream; later scale drops the name; a second face in the same plane reuses the first face's plane | small parts, large whole |
| 7 | Hollow, faces left open | plane and point, nearest face as fallback | stepped top; body moved upstream | small to medium |
| 8 | Which solid a body's name means | a marker point in a box after each step | a cut splits the body and an edit moves the slot past the middle | large |
| 9 | Copies of a repeat, pieces of a cut | birth rank `.1 .2` | count changed: a later move, material or view goes to another copy | medium |
| 10 | Move, turn, scale, mirror, repeat made with one body **[looked at, `in_2997`; left, see the item]** | no body written: "everything" | a second body appears before it: both are moved or copied | small |
| 11 | Pull that edits an earlier pull's depth | plane only, body not checked | two bodies with tops level: the other body's pull changes | small |
| 12 | Fillet face pushed or pulled: which round step | the step whose size equals the face's narrow side | two rounds of equal size: a ring is made about the fillet's axis instead | small to medium |
| 13 | Pull of one piece of a round wall | axis, radius, ends; first in the kernel's list; full ring | a post cut by a slot: both halves change | medium to large |
| 14 | Pull or move of a round wall, what is left after the mend | see "Round walls" below | name lost on a plain pull; several bodies on one axis | small |
| 15 | A piece of an edge (`#k`) | rank by world x, y, z | one more notch; a turn past 90 degrees | medium |
| 16 | Chamfer with two distances: the first face | recorded direction | an earlier turn edited: the two distances swap | small |
| 17 | Fillet that changes along the edge: which end | the kernel's own edge direction | the edge is built the other way round | small to medium |
| 18 | Which body a face pull or a round runs on (step made with one body) | the old point in a box | a second body covers the old spot | small |
| 19 | Revolve: the axis | point and direction | the centre line or the face moves, the axis does not | medium |
| 20 | Turn, scale, circular repeat: the pivot; mirror: the plane | world numbers or box middle | body lengthened or moved upstream | medium |
| 21 | Offset plane from a face; plane across a curve or touching a round face | numbers only | body made taller, shaft diameter changed | medium |
| 22 | Project (Reference): face, edge, and which line is which | name, then falls back to the old point; lines paired by likeness | another face or edge stands in the old place; two equal holes swap | small, medium |
| 23 | Sketch held to a body edge or face (constraints) | the positional ref first, the name second | an equal hole comes to stand where the first was | small |
| 24 | Mates: which face | carried place, then likeness | two faces facing the same way 4 mm apart | medium |
| 25 | Drawing dimensions | nearest line in the view | a slot moves by its own width: another pair is measured | large |

Items 26 to 31 (also silent, narrower) and the rest are in the list below.

## Mended this session (`in_2977`): the tilted round wall

Commits `5a01c25a`, `29a2cd02`. A round wall about a tilted axis (a body that was turned) now carries its lasting name on the part (`body.ts`), in the step (`fname`, `operations.ts`), through the graph (`graph.ts`) and in the kernel (`namedCyl`, `axisEnds`, `interpreter.mjs`), for the radius pull and for the Mover's sideways move. A named wall pull that follows whole-body moves, turns or scales after the rounds is made before the rounds, which are made again on it. Seen in scratch replays only; no test or page was run. The roadmap ("## Now") has the numbers and four questions for the owner.

**Round walls: what is still by position after the mend**

- A step saved without a name (the owner's file as saved) is made as before. The pull must be made again.
- A named pull that is *not* stepped over a turn: if the body has lost the name, `namedCyl` falls back to the stored numbers with no error, and `findCylinder` then takes the nearest wall in size on that axis line (`interpreter.mjs` `namedCyl` `lost()`, `findCylinder`). Sequence: a pull names a hole; an earlier edit removes that hole but another stands on the same line: the other is pulled.
- With several bodies, the body of a plain (not stepped-over) named pull is still chosen by the stored centre (`LOCAL.cylRadius`, `run`). A wall move records no body at all (`wallMoveCommand`). Sequence: a pin in a sleeve on one axis: the step can run on the sleeve. Read, not run.
- The Mover's move of a wall is a vector in space as the body stood. After an earlier turn is edited the hole is found by name but moved along the old direction.
- Pulling a wall again after a move or turn adds a step each time: `roundPullOf` (`operations.ts`) compares centre and radius, not the name. Cosmetic.
- A wall stacked of two faces with different names, and a piece of a wall cut by a slot, get no name (`body.ts`); item 13.
- Finding the sketch circle behind a wall is by geometry (`wallOfCircle`, `faceedit.ts:141-176`), item 29.
- A move, turn or scale of *another* body, a mirror or a repeat between the rounds and the pull: the pull stays after the rounds (roadmap question 2).
- A flat face pulled by name after a turn still stands after the rounds (roadmap question 3).

## The list

Severity marks: **S** wrong thing with no word; **M** fails with a message; **C** cosmetic or slower.

### S: can go wrong with no word

1. **Named flat face, last hop.** `facenames.mjs:415-418` `refOfName` gives plane and the middle of the face's box; `interpreter.mjs` `findFace` takes, of the faces on the plane whose box holds the point, the smallest box. The name table keeps no handle of the face. *Breaks:* block, ring groove cut in the top, pull the outer ring: the island rises. *Fix:* keep with each name what tells the face itself (its box, or its hash for the current shape). Medium.
2. **Name given to a clicked face.** `body.ts` `stableOf` (107-124): nearest named point on the plane; ties go to the first. *Breaks:* ring and island get the same name; a long L-shaped face with a fine round at one end can take a small neighbour's name. *Fix:* the kernel sends each face's name with the face record. Medium. This also gives fillet faces their names (item 12).
3. **Rank names.** `facenames.mjs:286-293`. Hollow, repeat, combine, reshape, import, and the rim, cone and corner faces a round makes have no role name. *Breaks:* hollow a box, pull an inner wall, cut a corner off the sketch: the pull moves a neighbouring wall. Repeat of a boss, fillet on copy 2, count changed to 4: the fillet is on another edge or lost. *Fix:* hollow `<op>:in:<outer name>`, repeat `<op>:<copy>:<source name>`, rim `<op>:round:<edge>`: medium each; all of them large. Import has only rank, fine while the file is not replaced.
4. **Carrying names.** `facenames.mjs` `nameFaces` (162-323), `carried` (131-152). By decision (`dec_stable_reference_mechanism`, matching outside the kernel). *Breaks:* (a) an earlier slot cuts a named face in two: one piece keeps the name, a later pull or fillet works on half; (b) one body of several moved: every name whose point lies in the moved body's box goes with it (`:134`), so a pin in a hole loses its names and a later step on the pin says "not a face of the body any more"; (c) after a turn, cone, torus and ball faces have a NaN box (`:143`) and are matched by type and list order: with two bodies a name can land on the other body's torus (read, not run); (d) a tilted flat face (`faceTilt`) is renamed by rank. *Fix:* small: move names by owner body, not box; make a NaN box match nothing or match by the surface's own numbers. Large: take what each face became from the kernel's own record of each operation. **Since (`in_2997`; by replay only, no test run, `docs/roadmap.md` "Mended (`in_2997`)"):** each name now says its body (`body`, from the body markers); a name moved with one body of several goes by its body, not by the box (b); in a step made on one body alone a name is never given to a face of another body that was there before (rows 4 and 15 of the modelling session: two level blocks, the round lost on one of two equal blocks). Bodies combined with both names kept are matched as before. (a), (c), (d) and the large cure are as they were.
5. **Fastener holes.** `fasteners.ts` `receiverSteps` (333-347): a bare drawn plane at `spot.centre`, the profile in world coordinates, a revolve with `ax..dz`; no body, no face name. Round face: `addpart.ts:585` `spotOnRound`. *Breaks:* hole 10 mm from a plate's edge; plate made thicker: no longer through; earlier move edited: hole stays in space, can cut another body. *Fix:* draw on a plane tied to the face as a sketch on a face is, shift the axis with it; on a round wall record the wall's name, angle and distance. Medium.
6. **Sketch on a face.** `tools.ts` `planeForDrawing` (1194-1203), `graph.ts` (`on`, by `back.k === 1`), kernel `sketch` op. The name moves the plane along its normal only. *Breaks:* (a) block moved 20 mm sideways by an earlier edit: the hole stays (silent); earlier turn: left behind, with a message. Large. (b) A later whole-body scale: the name is not sent at all (`back.k === 1`). Small. (c) Second sketch on another face in the same plane reuses the first plane (`tools.ts:1199`): boss B's sketch follows boss A. Small: compare the face's name. (d) One figure moved by itself drops `face` (`commands.ts:394-404`). Small. (e) Repeat and mirror of a feature go wrong together with their source.
7. **Hollow, open faces.** `operations.ts` `openFaces` (numbers only), `graph.ts` `refs` for `shell`, kernel `findFace(t, r)` with no `namedRef`. *Breaks:* stepped top, the lower step raised to where the upper was: the other face is opened; "keep" mode flips walls. Usually a message. *Fix:* write the names beside the numbers and resolve as a pull does. Small to medium.
8. **Body identity.** `bodies.mjs` `trackBodies` (92-152): a name stays with the solid whose box holds the name's marker point. *Breaks:* a cut splits A; the slot's sketch is edited past the middle: the name goes to the other half and every later step on A acts on it. *Fix:* heirs from the boolean's own record (done for subtract only, `cameFrom`). Large; medium for splitting cuts only.
9. **Bodies made together.** `bodies.mjs:149-150`: `x_s`, `x_s.1`, `x_s.2` by the kernel's order. *Breaks:* repeat 3 by 2, move copy `.1`, change the count to 3: the move goes to another copy. *Fix:* name copies by their indices. Medium.
10. **Steps made with one body.** `operations.ts:1219` (`forBody(..., null)`), `pattern.ts:89`, `mirror.ts:66`: no body written, the kernel takes the whole shape. *Breaks:* move the body; later a new-body step is dragged above the move: both move. *Fix:* always write the id, as `hollowBody` does. Small. **Since (`in_2997`): not small, and left.** No body written means "the whole model" to about a dozen readers (`placing`, `wholeMove` in `graph.ts`; `stretch.ts`, `frames.ts`, `anchors.ts`, `commands.ts`, `mate.ts`, `gearshape.ts`); with the body written on a turn, a later top pull went back behind the rounds (row 1 of the modelling session again). Mended beside it: a step that does name a body which is gone is now an error, not done to the one body left (`bodyGone`, row 5).
11. **Pull that edits an earlier pull.** `faceedit.ts` `endOfPrism` (228-240): stored normal and `fd + depth` equal the face's plane; body and `fname` not compared. *Breaks:* block A pulled up to z = 15; body B (a revolve) with a top at 15; pull B's top: A's pull changes. After a turn the earlier pull is not found (cosmetic). *Fix:* compare `fname` and body first. Small.
12. **Fillet or chamfer face to its step.** `faceedit.ts` `edgeStep` (266-298): by name only for flat chamfer faces; else the step whose value equals the face's narrow extent, exactly one. *Breaks:* two fillet steps of 2 mm: none found, `facecaps.ts:26` reads the fillet as a round wall and a pull makes a ring about its axis. *Fix:* names on curved parts (item 2), then the step from the `x_<step>:round` prefix; never offer a radius pull on a face named as a round. Small to medium.
13. **A piece of a round wall.** `operations.ts:536-551`, kernel `findCylinder` (first exact face), ring as a full turn. *Breaks:* slotted post, pull one half: both halves change (read, not run). *Fix:* record the piece's name and bound the ring by its angle. Medium to large. `dec_surfaces_by_geometry` lists moving a piece as not built; the pull is offered all the same.
14. **Round wall after the mend.** See the section above. Small each: a lost name is an error whenever the body keeps names; choose the body by the named wall; write `fbody` on wall moves.
15. **Piece of an edge.** `facenames.mjs:383-392`: `a|b#k`, pieces sorted by world x, y, z. *Breaks:* top edge in three pieces, chamfer the middle; one more notch, or a turn past 90 degrees: another piece. *Fix:* name a piece by its end faces. Medium.
16. **Two-distance chamfer.** `roundcaps.ts:134-142`, kernel takes the beside-face nearest the recorded direction. *Breaks:* earlier turn edited from 30 to 120 degrees: 2 and 6 swap sides. *Fix:* record the face's name. Small.
17. **Variable fillet.** Nothing says which end is the start (`operations.ts` `variableStops`, kernel uses the edge's own start). *Breaks:* 1 mm to 5 mm; the sketch side is redrawn the other way: the ends swap; on a rim the thick part moves round. *Fix:* record the named face at the start end. Small to medium.
18. **Body of a step that says none.** Kernel `run` (`placesNow` only when the step says its body), `bodies.mjs` `lumpAt`. *Breaks:* fillet or pull made with one body; later a second body's box covers the old point: face pull fails with a message; a round can take the nearest edge of the other body (`resolveEdges`, within 35 % of the diagonal). *Fix:* use the named thing's place whenever there is a name; refuse the nearest-edge guess after a name. Small.
19. **Revolve axis.** `revolve.ts:74,95`, `graph.ts` passes numbers. *Breaks:* revolve about a centre line of the sketch, move the line: profile moves, axis stays. *Fix:* store the line's ref or the wall's name. Medium.
20. **Pivots and mirror planes.** Rotate and scale: `operations.ts:1186-1188` (offset from the box middle); circular repeat `pattern.ts:84-91`; mirror `mirror.ts:42-68`. *Breaks:* turn a plate about a hole's axis, lengthen the plate: it turns about a point 5 mm off. Mirror across an end face, change the length: the halves overlap or part. *Fix:* keep the name of what the orb or plane was put on. Medium.
21. **Planes from a face.** Offset plane `operations.ts:1267-1274` (keeps nothing of a body face); `curveplane.ts:56-93`; section plane `section.ts:173-196` (a design question first: should it follow). *Breaks:* keyway on a plane touching a shaft, diameter changed: too deep or floating. Medium.
22. **Project, Reference.** `projection.mjs` `faceOf` (248-267), `edgeOf` (269-284): a lost name falls back to the old point. `operation/projection.ts:150-232`: lines paired by likeness. *Breaks:* boss removed, another face through the old point: its outline is shown; two equal holes swap. *Fix:* lost name is "lost" (small); send each curve's source edge name (medium).
23. **Sketch constraints to the body.** `anchors.ts` `rebindAnchors` (265-327): a part with the same positional ref wins before the name is tried. *Breaks:* hole A moves, equal hole B stands where A was: held to B. *Fix:* name first. Small. Also covers locked diameters on tilted walls now that they have names.
24. **Mates.** `mates.ts:105-190`: numbers and likeness, no names. *Breaks:* lid flush on the lower of two steps; the upper pulled down past it: the other face. Medium. Mate-made moves are fixed numbers (`mate.ts`); only a standing mate re-solves.
25. **Drawing dimensions.** `drawingdim.ts:83-100`: nearest like line within 0.5 or 10 % of the view. *Breaks:* a slot moves 3 mm: a different pair is measured, with a plausible number. *Fix:* carry edge names into views. Large.
26. **Loft start corner.** `loft.ts:21-23`: an index. *Breaks:* a corner added before it: twisted loft. *Fix:* store the corner's ref. Small.
27. **Region bounded by body edges.** `materialize.ts:51-110`: a one-time copy, by decision (`dec_body_edge_pieces`). *Breaks:* cut half a 40 mm face, widen to 60: a strip is left. Large.
28. **A piece deleted from a regions combine.** `actions.ts:326-355`: an index; the two counts may not even agree (read, not run). *Fix:* record the region mask. Small to medium.
29. **Round wall that edits its sketch circle.** `faceedit.ts` `wallOfCircle`, `arcWall`: by radius and axis line. *Breaks:* two equal circles on one axis line: the other step's circle can change. *Fix:* read step and circle from the wall's name. Small to medium.
30. **Cut that stays through.** `throughcut.ts`, kernel `throughWay`: a count of walls; a note is raised when it no longer fits. A recorded choice (`in_2801`). Medium to large to cut up to a named exit face.
31. **Joint pivot.** `pivot.ts`, `motion.ts:137`: a world axis not carried by later moves. *Breaks:* wheel moved 30 mm: Play swings it. Geometry untouched. Small.

### M: fails with a message

32. **Reshape (Mover on an edge, corner or several faces).** `reshape.ts:70-77`, `reshape.mjs:82-92`: corners by coordinates, destination absolute. Any earlier size change fails it. *Fix:* name a corner by its three faces, store the offset. Medium.
33. **Sweep along a body edge.** `sweep.ts:18`, `graph.ts` path lookup: positional ref, read at the end of history. *Fix:* copy the path into the sketch (small) or keep the edge's name (medium). A drawn path is right.
34. **Nut pocket's hexagon and hole points.** `fasteners.ts:350-355`, `addpart.ts:841`: drawn directly on the face's positional ref. Should fail "the shape is not on a plane" after the body moves; worth one replay. *Fix:* `planeForDrawing`. Small.
35. **Unused sketch on a face shared by two bodies.** `compile.ts:192-210`: `stableOthers` not looked at. Small.
36. **Project, body outline recorded as `whole`.** `project.ts:89-91`. Small: always record the body's id.
37. **Cone, torus, ball and spline face names** (`facenames.mjs:103-107`, by box): a cone with a rim fillet, top pulled: the cone is renamed and the fillet is left out and said. Medium: match by the surface's own numbers.
38. **Figure of body edges that could not be copied.** `materialize.ts:63,75`, `graph.ts` `namedEdge`: coordinates in the ref. Rare. Medium.

### C: cosmetic or slower

39. Re-pull of a wall adds a step (`roundPullOf`). 40. Pull that edits the extrusion's depth finds the step by plane (`endOfExtrusion`, `faceedit.ts:106-138`); guarded, rarely wrong. 41. "Which step made this edge" (`facestep.ts:54-73`). 42. Reopening a round from the list looks in an old snapshot (`roundedit.ts:23-50`); no reopen after reload. 43. Sharp-edge guide and refused-round flash drawn at old coordinates (`hard.ts:481-505`). 44. Corners put on a rim skip tilted walls (`graph.ts` `bodyRims`, `!q.curved.dir`): a possible sliver. 45. Keyway record not carried by moves (`modelkeyway.ts:91`). 46. A body hidden while alone (`b/body/o`). 47. Whole-wall test by area, bare 0.03 and 0.02 (`operations.ts` `wholeWall`, kernel `cylMoveOn`): should be named constants. 48. Several-face pull never writes `early` (History reads differently).

### Old files only (the owner: no longer supported, `in_2976`)

49. Edges with no name: rank, slid, signature, nearest edge (`interpreter.mjs` `resolveEdges`, `rims.ts`); wrong edge silently. Suggested: make an unnamed edge on a named body an error and delete these paths. 50. Flat pull with no `fname`: `findFace`'s third try. 51. Pull with no `nx` (`graph.ts` `decodeFace` branch). 52. `faceExtrude` with a wall count. 53. `cylDraft`: no tool makes it.

### Already right

Named flat-face pull, main path, through depth changes, steps put before, moves, turns and scales. Several faces pulled at once. Fillet and chamfer of named edges (a lost name is an error, the round is left out and said). Rounds made together; rounds floated behind a pull, by name. Inner twin of a round on a hollow (worked out fresh). Mover on one flat face (names the body). Closed hollow (`fbody`). Add, subtract, intersect (bodies by name, pinned to solids). Repeat or mirror of one feature (step id). Repeat along a drawn path; sweep along a drawn path. Loft, sweep, extrude and revolve faces named by their sketch lines. Sketch on a section plane (`from`). Project Real and Construction, offset of an outline (copies, as the tool says). Screw in a hole, nut with a hole (the step). Gear chamfers (written from the gear's record). Builder parts' rounds. Links, glue, hard, fixed, material, body names, drawing views' bodies (ids). Measure and tape (nothing stored). Ball pull, cones and free-form faces (refused or exact). Rounds and neighbours read while a wall is pulled (same instant). Flush pulls store a depth only: no lookup, but nothing keeps them flush either.

## Suggested order of work (the AI's suggestion; nothing decided)

1. **Small guards, each a few lines, that turn a silent wrong into right or into a message:** always write the body id (10); choose the body by the named thing (18, 14); a recorded name the body has lost is an error, never a fallback (14, 22, and the nearest-edge guess in 18); compare the name first (11, 23, 39, 6c); send the face name through a scale (6b); move names by owner body and guard the NaN box (4b, 4c).
2. **The kernel sends each face's name with the face, and a name keeps the face itself** (1, 2, 12). This removes two position matches that every named step passes through.
3. **Steps that never kept a name they had:** hollow's open faces (7), two-distance chamfer (16), variable fillet end (17), loft start (26), revolve axis (19).
4. **Fastener holes and planes tied to their face** (5, 34, 21), then pivots and mirror planes (20).
5. **Role names in place of ranks:** hollow walls, repeat copies as faces and as bodies, rim faces, edge pieces, corners (3, 9, 15, 32).
6. **The large ones, each a decision of its own:** the kernel's own record of what each face and solid became (4a, 8); a sketch that follows its face sideways and through a turn (6a); edge names in drawing views (25); mates by name (24).
7. Delete the old-file paths (49 to 53) once the owner confirms old files need not open.
