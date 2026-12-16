---
id: dec_rounds_belong_to_edges
kind: decision
status: accepted
origin: human
human_input: in_2032, in_2037, in_2038, in_2040, in_2041, in_2049, in_2050, in_2053
date: 2026-12-06
depends_on:
  - dec_face_edit_by_step: it says what a pull of a face does (a step of the body, in order); if a pull changed the sketch again, rounds would follow by the old way and this order would not be needed
alternative_to:
---
# A fillet or a chamfer belongs to its edge, and the body is built in the order of what depends on what

The human's model (`in_2038`, `in_2040`), in their words: "modifications are always just additive. Fillets and chamfers are edge types not modifications, so they always just follow the edge around", and "fillets belong to edges, edges have histories, and then fillets and chamfers have history relative to each other and relative to dependencies".

What that means for how the body is made:

- **Changes to the shape** (an extrusion, a cut, a pull, a hollow) are added at the end, in the order they were made (`in_2032`).
- **A fillet or a chamfer is of an edge.** It is made after every step that shapes that edge, however late that step was made: a wall beside it pulled afterwards, a depth changed, a cut across it. So it follows the edge, at its own size.
- **Among themselves** fillets and chamfers keep the order they were made in (one that runs along another comes after it).
- **A step that needs the rounded shape depends on the round** and is made after it: a hollow of that body, a sketch on the round's face or a pull of it, a later round along it. Nothing else depends on a round.
- **A round that cannot be made** (its edge is gone, or the size does not fit any more) is only missing: the body is right and sharp there, the round stays in the History list marked with why, and is tried again whenever the model changes (`in_2006`). Only what depends on it (a hollow) is touched by that (`in_2039`).

**The known limit (said to the human, `in_2040`'s answer):** a loop. A fillet, then a hollow of the body, then a pull of the wall beside the fillet's edge: the fillet should come after the pull, the hollow must come after the fillet, and the pull was made on the hollowed body, so it cannot go before the hollow without meaning something else (the fault of the human's model_32). There the pull stays last and cuts into the fillet, and that is to be said on the page, not done silently.

**Not built yet.** A testing session comes first (`in_2041`). Stages, as proposed to the human (the stages and what counts as depending are the AI's, not reviewed line by line):
1. A pull of a face, or a changed depth, made when only rounds and chamfers (and moves) came after the step that made the face: it is made before those rounds, which are made again on it. Needs checking first: that a round finds its edge again by its lasting name (`enames`: the two faces that meet there) after the face beside it is pulled.
2. The same for every change to the shape, by what depends on what: the order in which the graph is made is worked out from the steps (`compiler/graph.ts`), not only read off the list.
3. The History list shows a round with its edge, not as a row in the sequence; files made before keep their shapes (a round is free to move only when nothing after it depends on it).
4. The loop is found and said.

**Stage 1 is built (`in_2049`), not tested, not seen in the page.**
- *The check that had to come first failed, by reading:* a pulled face was given a new name (`<pull>:<rank>`), so a round made before would not have found its edge. Now a pull tells the naming what it moved (`pulled`, from `faceExtrude`, `faceExtend`, `cylRadius` in `compiler/kernel/occt/interpreter.mjs`), and `nameFaces` (`facenames.mjs`) gives the face that arrived the name the pulled face had; the name it would have had as a new face is one it answers to (`also`), and the ranks of the other new faces are unchanged, so files made before find their faces and edges as they did.
- *The order:* a pull step made when the list ends in rounds and chamfers (and pulls made this way) carries `early: 1` (`opCommand`); `compiler/graph.ts` puts its op in front of the run of `edgeMod` ops just before it and makes them on it. The step list is not changed (history stays additive); a step without the mark is made where it stands, so files made before keep their shapes.
- *A round that cannot be made fails alone (`in_2050`, `in_2053`; built, not run, not seen in the page):* the rounds a pull was made before are marked `lenient` by the graph; when the kernel cannot make one on the pulled body it hands on the body it was to be made on (`skipped` on the op's answer, `outcome.skipped`), the pull and the steps after stay, the message line says so and the round's row in the History carries the reason. Making it again is done by hand (select the new edge, round it; delete the old row): no button yet. Only rounds a pull was made before are so; any other step that fails is still taken back.
- **Stage 2 is built (`in_2916`, `in_2917`; page-checked on one model, not tested):** the rounds float. After each step that shapes the body (`extrude`, `revolve`, `loft`, `sweep`, `pushPull`, `move`; not `rotate` or `scale`: an edge's lasting name does not survive a turn, `hollow` 1 and `facestep` 3), `floatRounds` in `compiler/graph.ts` puts the step's ops in front of the run of `edgeMod` ops that ends the list and makes the rounds on the result, in the order they were made, each `lenient` (left out and said when its edge is gone). No mark is needed, so files made before are made this way too. A step stays after the rounds when it needs them: it names a face a round made (`x_<round step>:` in its parts or params, or in the plane its sketch is on), it is made of the body's own edges, or it is a pull of a face with no lasting name. Every other kind of step (a hollow with its own `early` mark, a combine, a pattern, a reshape) stays where it stands and ends the run. **The second try (`in_2938`):** when the kernel's answer for the floated graph has a step that failed or was left out, `compile` asks again with the rounds where they stood (`buildGraph(scene, capture, plain)`: only a move and a pull marked `early` still go before them) and uses the answer with fewer such steps, the first if they are equal; the choice is kept for the scene, so a file or mesh made of it is made the same way (`plainRounds`, `graphOf`). It is the whole model that falls back, not one round: a round that a later cut breaks the edge of (`model_65`: a hole whose mouth cuts the round's edge) cannot be made smooth, and the body its region approximation leaves cannot be offset by a hollow. The `early` mark on a pull is still written (the hollow's rule reads it) but the compiler no longer needs it.
- *Limits:* the face must have a lasting name (flat) or be a whole round wall; a pull whose face only a round made is not early; a pull chosen as Extrude or Extend is made where it stands (**changed, `in_2361`, `dec_one_pull_push`:** there are no kinds now; the one pull, when it repositions the surface, is made early like the others).

## Rationale

The human asked for a cleaner way to think of changes to a body after three patches in a row had each met the same fault from another side: a pull that changed an old step went through a floor that was 7.3 mm thick (model_32); a pull as a step of its own cut into a chamfer (`in_171`'s complaint); a pull that changed the sketch was held back by constraints nobody was looking at. All three come from a round being a step in the sequence that later steps then meet as finished shape. As a property of its edge it is made last unless something needs it, which is also how people who use CAD programs work by hand ("fillets last"), and its failure costs a missing round, not a broken model.
