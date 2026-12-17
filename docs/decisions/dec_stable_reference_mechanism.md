---
id: dec_stable_reference_mechanism
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_612, in_624, in_625, in_626, in_627, in_630, in_631, in_635
date: 2026-11-16
depends_on:
  - dec_stable_references: that entry decided the idea (names by how things were made, geometry as the fallback); this asks how it is built
alternative_to:
---
# Faces and edges get names that survive earlier edits: matching first, the kernel's history later (the mechanism for `dec_stable_references`)

**Decided (`in_625`): option C.** The text below is the question as it was put; the build follows C.

**Why now (`in_624`):** it is item 5 of the order of `in_612`, and inserting a step in the middle of the history, and a sketch that follows its face (`dec_sketch_recipe_synced`), both need it.

**What is true today (looked at, `in_624`):** the faces and edges of a body are named by **where they are in the body as it is now** (`b/body/f@nx,ny,nz,d`, `b/body/e@a~b~m`, `b/body/c@...`; `compiler/body.ts`). A step keeps its face as numbers (`faceParams`) and a relation keeps a description of its circular edge (`anchors`, `in_309`). Checked on a block: a fillet of the top edge, then the depth of the extrusion changed from 10 to 14, kept the fillet (volume 1397.85 = the block with one 1 mm fillet along a 10 mm edge): the geometric fallback follows a simple change. What it cannot be trusted with is a step that is **put between** two others, or a change that moves two faces onto each other, because the name is the place and the place is what changed. The kernel gives no label for a face (`KernelFace` has a normal, an offset and a surface type, no origin).

**The options**
- **A. Labels carried by the kernel's own history (OCCT `Generated` and `Modified`).** Each operation of the interpreter reports what each face of its input became. Exact, also for splits and merges. Large: every operation of `interpreter.mjs` (and the region round, which makes its own booleans) must report; it ties names to OCCT, against `dec_kernel_hybrid`'s aim that names do not depend on the kernel.
- **B. Names carried by matching, outside the kernel.** After each step, the faces of the new body are matched to those of the body before it (same kind of surface, same plane or axis after the motion the step is known to make, the area that overlaps), and each keeps its name. New faces get a name from their step and their role (an extrusion's start, end and one side for each edge of the sketch; the round of a named edge). No kernel change. Wrong in the rare case two faces swap places or a face splits; there the old geometric fallback is used and the step is shown as "matched by place".
- **C. B first, A later where B is not enough.** What `dec_stable_references` already says ("OCCT's own history ... may be added later for the cases naming cannot follow").

**Recommendation (not decided): C.** First: roles from the sketch-based operations (`extrude`, `revolve`, `loft`, `sweep`) and matching carried through the other steps; steps store the name next to the numbers they keep now; a test that puts a step between two others and one that changes an earlier number and checks that a later push and a later fillet stay on the same face and edge; then the insertion itself (a step added at the cursor, the later steps made again). Existing files keep working: a step with no name uses its numbers as it does now.

## Built so far (first slice, `in_625`)

- **Kernel** (`compiler/kernel/occt/facenames.mjs`, called from `compile` in `interpreter.mjs` when the graph says `names`): every flat face of a solid has a name; a name is carried through each operation by matching (the same plane and the same place on it, after the motion of a move, turn or scale, which is known to the operation); a face no name matches is new and is named `<op id>:<rank>`, the rank by the order of its normal and its place, so a change of a size gives the same names. The final names go out as `KernelResult.faceNames`. Nothing of OCCT's own history is used.
- **A step that names a face:** a push or pull keeps the name (`fname`) next to the numbers it kept before; the kernel finds the face by the name (`namedRef`): a name the body has lost is an error ("face not found ... is not a face of the body any more"), never another face; a step with no name, or a body with no names, uses the numbers as before.
- **The app:** a flat face of the body is a `Plane` part with `stable` (the name, found by `body.ts` from the kernel's names); `operations.ts` copies it into a new push or pull. The graph always asks for names (`names: true`), so a face has its name before a step uses it.
- **Cost:** 8 to 20 % more time in the kernel on the models measured (gear 2.2 to 2.4 s, hollow-pushed 0.9 to 1.0 s, face-edits 0.11 to 0.13 s).
- **Tests:** `test/facenames.test.ts`: names the same for any size; a push by name follows the top when the extrusion is made taller; a step put between two others (a move) does not change what a later step names; a lost name is an error; the same through the model.

## Edge names (`in_626`)

- An edge **between two flat faces** is named by the names of the two, sorted: `<a>|<b>`; where several edges lie between the same two faces (a face cut in two), each also gets `#<rank>` by its place. The names come from the face names at each operation, so nothing more is carried. An edge with a curved face beside it has no name yet (it uses its numbers as before). `KernelResult.edgeNames` has each with its ends and middle; a body edge `Line` part has `stable`.
- A fillet or chamfer keeps the names of its edges (`enames`, joined by `;`, in the order of its parts); the kernel finds the edges by name (`namedEdgeRefs`), also for the earlier steps it is made together with; a name the body has lost is an error (`line not found (... is not an edge of the body any more)`), never another edge.
- Face names are looked up by bucket (the main direction of the normal and the plane's offset), since a body of a thousand faces made the first version quadratic (`test/scaling.test.ts` caught it).
- **Tests:** the twelve edges of a block named the same for any size; a fillet by name follows the top edge when the extrusion is made taller and when a move is put before it; a lost name is an error; the same through the model.
- **The weakness above is fixed for extrusions (`in_627`, next section).**

## Roles from the sketch's edges, for extrusions (`in_627`)

- The graph's polygon sketch op carries `sides`: for each corner, the id of the drawn line that runs from it to the next (`loopSteps`, `graph.ts`). While an extrusion makes its prism (`OPS.extrude`), `figureRoles` (`facenames.mjs`) works out, from the sketch's edge ends, the extrusion's direction and the distance (no second prism: the first version built one and doubled the time of a gear), the plane of each straight side and of the two caps: `start`, `end` (the main figure only) and `side:<line id>`. A face that is new after the step and lies on such a plane is named `<op id>:<role>`; a face with no role keeps the rank name. The roles never fail a step.
- So a side is the same face when the sketch gains or loses a side elsewhere, or is resized; holes and sibling figures name their sides the same way. An arc side (a curved face) has no name yet.
- **Tests:** an L-shaped extrusion's sides named by their sketch lines (and their directions); the left side keeps `side:d/e6` when a corner is cut off elsewhere and the new side is `side:d/e7`; a pocket names its walls `x_b:side:d/p1..4` and floor `x_b:end` and the block keeps its six names; through the model, a drawn rectangle's faces are named by its four lines and are the same after a change of the depth.
- **Cost:** about 0.5 s more on a 60-tooth gear's extrusion (0.43 to about 0.8 s), most of it the matching of 250 faces; the gear's timing test (2 s) passes but with little room.
- **Not done:** revolve, loft and sweep faces still get rank names (a revolve's faces are mostly curved; a loft's and a sweep's flat faces need the same idea with their own sketches); arc sides.

## Round faces (`in_630`)

- **Cylinders have names** (`surfacesOf` in `facenames.mjs`): a round face is the same surface when its axis is the same line and its radius the same; a name is carried through the steps by that (and by the place on the cylinder), after a move, turn or scale (the radius scales). A new one is named by its sketch edge when an extrusion made it, else by rank. A cylinder the kernel made of two halves has `side:<id>` and `side:<id>#1`.
- **The extrusion's roles cover arcs and circles:** an arc side of a drawn shape or a drawn circle (one side of the sketch, two halves in the wire) is a round role found from three points of its edge; the graph gives the circle sketch its `sides`.
- **So the edges beside a round face have names:** a rim is `<top>|<wall>` (`#0`, `#1` for its two halves), so a fillet or chamfer of a post's or hole's rim keeps it through a change of the radius or the height and through a step put before it. Tested in the kernel and in the model (a post's rim filleted, the circle made bigger).
- **Speed:** the first version read each flat face's centre of mass, which integrates over the outline (90 ms for each of the two faces of a 60-tooth gear); a point of the face from its box is used instead. The gear's extrusion now takes about 0.2 s more with names (0.4 to 0.63 s). The gear and the 144-post timing tests are timing-sensitive under the load of the whole suite; they passed in the last run and had failed in the one before.
- **Not built:** a push or pull of a round wall (the radius change) still finds the wall by numbers; the faces a fillet or chamfer makes are named by rank (not by the edge they round); other curved faces (a cone, a sphere, a torus, a spline) and the edges beside them have no name.

## The faces of a fillet, a chamfer and a revolve (`in_631`)

- **A fillet or chamfer names its faces for the edges it rounds:** each edge the step names by a lasting name gives the role `<op id>:round:<edge name>` (the `|` of the edge's name written `+`) to the new flat or round face that holds the edge's middle in its box and runs along it (a round face along its axis, a flat one across the edge); an edge with no name gives none. So the edges beside the new face are named by it too, and are the same for any size and after a step put before. A fillet of a rim (a ring: a torus face) or a corner blend (a sphere or torus) is not named, as those surfaces have no names. Tested in the kernel: block fillet and chamfer.
- **A plain revolve names its faces by the profile's own edges:** a profile edge parallel to the axis makes a round face (`side:<id>`), one across the axis a flat ring (`side:<id>`), and a turn of less than a whole one has `start` and `end` caps. A slanted or arc edge (a cone, a sphere, a torus), a spiral and a twist have no names. Holes of a figure are done the same.
- **Not done:** **loft and sweep.** A loft's side faces lie between an edge of one section and the matching edge of the next (flat only when those are in one plane), and a sweep's between the profile's edge and the path; there is no one plane or axis from the sketch to name them by, so they keep rank names. Named, they would need the loft's matching of edges (`loftmatch.ts`) and the path to be read inside the kernel.
- **Edge names are worked out when asked** (`facenames.mjs`: the answer, or the next step that names an edge), not for every step; round faces are looked up by their axis and radius in buckets (144 posts made the first version superlinear).
- **Speed:** the gear's extrusion costs about 0.15 to 0.25 s more with names; the gear (60 teeth) and the 144-post timing tests are near their limits even without names (1.3 to 1.6 s of 2 s; ratio 7 to 10 of 14) and failed in some full runs, passed in others; the last full run passed.

## Loft, sweep and the other surfaces (`in_635`)

- **Surfaces of any other kind have names** (`surfacesOf`: kind `surf`): a cone, a sphere, a torus, a spline, such as the ruled side of a loft or the round of a rim, is named by its kind of surface and the box it lies in; a name is carried through a step by the same kind and the same box (after a move or a scale the box moves or scales with it; after a turn it is not matched, and the face is named again). So the edges beside them have names too.
- **A loft names its faces by the sketches' own edges** (`loftRoles`): the first and the last section's planes are `start` and `end`; a side between an edge of one section and the same edge of the next is `side:<the id of that edge in the earlier section>`, found as the flat face on the plane of its four corners or as the surface in the box of them (a ruled side is a spline even when flat); a loft bent through three or more sections has one spline side for each edge, `side:<the id in the first section>`, in the box of that edge's corners in every section. The matching of the sketches (`loftmatch.ts`: split, start point, direction, a circle turned into arcs) now carries each side's id with the side (`sides`), a half of a split side being the id and a `+`, an arc of a circle the circle's id and its place.
- **A sweep names its caps, and its sides along a straight path:** the profile's plane is `start`; the cap at the end is the flat face across the path's last direction nearest the path's end (`end`); a path of one straight line gives the sides the same names an extrusion's get (`side:<id>`). The sides along a path of several segments or an arc are surfaces named by rank (a path bends the profile's edges into surfaces no plane or axis of the sketch describes).
- **Tests:** a ruled loft's caps and four sides the same for any size and height; a smooth one's caps; a loft through three sections ruled (eight sides) and bent (four); a sweep along a straight path (start, end, four sides, the end cap the one at the end of a longer path).
- **Not done:** the faces of a sweep along a bent path by the profile's edges; a loft's round (circle to circle) sides, which the kernel makes as cylinders or cones and are named by rank when not the same circle twice; the sides of a loft with holes beyond the figure's own (done the same, not tested).

**Not built (next, in this order):** (1) the faces of a sweep along a bent path by the profile's edges; (2) hollow's faces, a repeat's, the sketch's plane when drawn on a face; (3) ~~a push or pull of a round wall by name~~ (built, next section); (4) the kernel's own history (option A) where matching is wrong (a face that splits, two faces that swap).

## Round walls by name (`in_2862`, the stacked pull of a moved or resized linked circle)

- A push or pull of a whole round wall about a world axis, and a sideways move of one (`cylRadius`, `cylMove`), keep the wall's lasting name (`fname`) next to the numbers they kept; a wall about a tilted axis keeps the numbers only. The graph gives the name in the op's `ref`; `namedCyl` (`interpreter.mjs`) replaces the ref's axis line, radius and ends by what the body has now for that name (the names of round faces now carry their box `lo`, `hi`), so the pull stays on its wall after the circle behind it is moved or resized. A name the body does not have leaves the numbers as they were (`findCylinder` still refuses what is not clear), not an error, so no file that worked stops working.
- `body.ts` names a whole round wall also when the kernel made it of two halves (`side:<id>` and `side:<id>#1`: the first is the name).
- Test: `facenames.test.ts`, a pull of a post's wall (7 from 5) keeps to its wall when the circle's centre is moved (without the name: "round face not found").
- Not seen in a page.

## Round walls about a tilted axis by name (`in_2976`, `in_2977`: a bug report and "fix the tilted wall pull"; the how below is the AI's own, not reviewed by the owner)

The owner: "Pulling an edge is supposed to bring the fillets with but it didnt ... then I rotated and pulled and it didnt", "Why on earth would it just lose its name?", "Why cant it have a permenant id that doesnt need to lookup based off space". The wall had not lost its name: the body carried it through the turns. The page did not read it for a tilted wall, and the step kept the wall's place only.

- **The part and the step:** a round wall about a tilted axis is a part with its lasting name (`body.ts`: the round face the kernel named on that axis line with that radius, a point of it in the wall's box; the tolerances are `TILTED_WALL`), and a pull or a sideways move of it keeps the name (`fname`) beside the place, as an upright wall's does. The place stays as the fallback for a wall with no name (an imported body) and for files made before.
- **The kernel:** `namedCyl` reads everything from the named face as the body has it: the axis in any direction (the one the step remembers is not used), a point of it, the radius, and the two ends (along a world axis from the face's box, as before; about a tilted axis from the face's own bounds along its cylinder, `axisEnds`). A name the body does not have leaves the numbers, as before.
- **The order (AI's choice):** a named wall pull or move made after whole-body moves, turns and scales that follow the rounds is made before the rounds, the rounds on it, and the moves and turns after, as they stood (`floatRounds`, `rigidTail` in `graph.ts`). The other order (moves and turns carried in front, rounds last on the turned body) was not taken: a round keeps its edges and regions by place and `dec_rounds_belong_to_edges` found that an edge's name does not survive a turn. What the step says is the same on the body before the moves: a radius changes by a distance (divided by a stepped-over scale, `distanceBack`), a sideways move is turned back (`carriedBack`). The step's numbers are of the place after the moves, so there a name the body has lost is an error, not the numbers (`ref.moved`).
- **The point a turn is about (AI's choice):** a turn or scale with no point of its own is about the middle of the box of the body before it, which the pull changes; the body would stand elsewhere than where it was pulled (0.9 mm on the owner's file). So the rounds and the moves and turns are also made as they stood without the pull, beside the model (ops whose ids end in `~was`; they are no step's, nothing of them is shown, and they do not change while a size is dragged), and each stepped-over turn takes its point from them. A turn about a point the step gives needs none and gets none.
- **Scale and mirror:** the kernel's scale is by one factor in every direction, so a round wall stays one and its name is carried (the radius scaled); it is stepped over as a turn is. There is no scale along one axis of a body (the stretch is of a sketch). A mirror and a repeat are not moves of the whole body and are not stepped over: a pull after one is made where it stands, by name if the wall has one.
- **Not built:** the same for a flat face pulled by name after a turn (it still stands after the rounds); an older file's tilted pull has no name and is made as it was.
- Tests written, not run: `app/test/tiltedwall.test.ts`. Not seen in a page.

## Rationale

Put to the human as a choice because it changes a core part of the model (how every later step finds what it works on), the options differ much in size and risk, and the app works today for simple edits. Nothing is built for this yet.
