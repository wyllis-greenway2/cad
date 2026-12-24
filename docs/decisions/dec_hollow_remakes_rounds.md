---
id: dec_hollow_remakes_rounds
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2436, in_2437, in_2440, in_2444, in_2691
date: 2026-12-10
depends_on:
  - dec_rounds_belong_to_edges: a round or chamfer is made again on the body as changed; this is the same rule for a hollow that comes after it
  - dec_hollow: the wall is the one that decision makes; this changes only what is made first and what is made again
alternative_to:
---
# A hollow goes before the rounds and chamfers just before it, and they come back inside as well

**The human's case (`in_2436`, `in_2437`, `model_81`):** a cylinder with a chamfer, then a hollow, then pulls of its walls: the chamfer's cones stayed where they were and the wall came out uneven. Hollowing the plain cylinder and then chamfering the corners by hand worked, "when you pull the walls the chamfers follow like they are supposed to". The cause was the order of the steps: the hollow was made on the body with its chamfer, so the chamfer was baked into the body, and a wall pull made later could not go in front of it. The human chose option 2 of three (`in_2440`).

**The rule (built):**
1. A hollow made after rounds or chamfers is marked `early` (the app writes it, as it does for a pull). `graph.ts` then makes it in front of the run of `edgeMod` ops that ends the list, on the body before them; the run is made on the hollowed body (each a `lenient` op).
2. Each of those rounds or chamfers gets a twin on the edge it becomes inside, so that the wall stays as thick as a shell's: the inner edge is where the two offset faces meet (found from the normals beside the outer edge), and its size is the outer one moved by the wall. A round: radius less than (a convex edge) or more than (a concave one) the outer by the wall. A chamfer: the leg changes by the wall times tan(a quarter of the angle between the normals) / cos(half of it), the same sign rule; on a right-angle corner that is 0.586 of the wall (`2 - sqrt 2`). A twin whose size comes to nothing is left out and the step says so.
3. A chamfer with two distances has no twin (its inside stays as the hollow made it). A step made before this (no `early` on the hollow) is made where it stands, as before.
4. The twins are made first, then the outside (shell, twins, outer rounds). The first order tried (outside first) cut a wall through when the chamfer was bigger than the wall (`model_83`: chamfer 3.8, wall 1.3, the top came off as a loose ring); with the inside filled first the wall stays whole and even. Each twin finds its outer edge on the body it is made on. A pull marked `early` still goes in front of all of them (after the hollow).

5. **A round or chamfer made after the hollow** (the order the human also uses) gets the same twin, made first, from the wall of the last hollow (`hollowT` in `graph.ts`); only an outside (convex) edge gets one, and not when its inside is picked as well. The twin's inner edge is found by the wall's offset, else, when a pull has made the wall uneven, as the edge the two faces inside have in common (a face inside is not the far side of the body).
6. **Names of merged halves** (`facenames.mjs`, `merged`): a wall or floor the kernel cuts in two halves, made one face by a boolean (a pull of the wall), answers to the names of both halves, so a chamfer that named its edge by the half it was on is still found. Without it `model_85` lost both chamfers on any wall pull: the step was skipped whole because one name was missing.
7. The `early` mark of a pull sees through a hollow marked `early`, so a wall pull after chamfer + hollow is made before the chamfers.

**Not built / said plainly:** a hollow whose open face is one that a round or chamfer made (it is not on the plain body, so the hollow cannot find it); several edges of one step that need different inner sizes (only the first size is made, the rest keep their corner, and the step says so); files made before this keep their old order, so `model_81` itself is not changed by it (hollow and pulls would have to be made again).

**An "Even wall" choice (`in_2691`; question 15 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`; not built yet).** The walkthrough of 2026-12-12 found a round made after Hollow also rounding the inside, with nothing said (`f360-fillet-after-shell-rounds-inside`; point 5 above). Of three options (keep it and say so; an "Even wall" choice; only the picked edges) the owner took the second: "15 b, let the user decide, we are not smarter than the user". So whether a round or chamfer made after a hollow gets its twin inside is a choice the person has, named "Even wall", not something done without asking. **Not said:** which way the choice stands at first, and whether it is given also for a hollow made after the rounds (points 1 to 4). The entry stays provisional.

**Rule 1 narrowed (`in_3017`; the AI's own, not reviewed by the owner; replayed in scratch, no test run).** A hollow goes in front of the rounds only when its wall is inward and every round there keeps its edges by lasting names (`hollowGoesFirst`, `roundKeepsNames` in `operation/scene.ts`). *An outward wall* made in front of a round left the round's name on the inside and the round was left out (a filleted block 60 x 40 x 20 with a 2 mm wall outward gave the square shell, 19 584 mm3 for 19 438.93): it is made where the list has it, on the rounded body. *A round kept by rank only* (a file from before lasting names, the owner's rolled cylinder of `in_425`) was not found again behind the hollow ("line not found"): the hollow is made where the list has it. Cost: a wall pull made later on such a body does not carry a chamfer the way rule 7 says. `app/test/fixtures/rolled-cylinder-hollow-in_425.cad.json` is the owner's saved file unchanged; `hollowrolled.test.ts` (5) is expected to pass now, not run.

## Rationale

`dec_rounds_belong_to_edges` says rounds are decorations of edges and follow them when the body changes. A hollow offsets every face, so the inside of an edge that is rounded has an edge of its own that a shell would round too. Making the hollow on the plain body and the rounds after it is the order that already works for pulls; the twin supplies the part a shell does without being asked: an even wall.
