---
id: dec_sketch_whole_after_extrude
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1954, in_1953, in_1952, in_1951
date: 2026-12-05
depends_on:
  - dec_sketch_recipe_synced: a sketch is still the one recipe of its step; this changes how a used sketch is shown and that it can be used again
  - dec_sketch_follows_body: rule 4' asks for the carrying to stop; it has not been taken out (see "Built"), and the two entries disagree on that until it is settled
alternative_to:
---
# A sketch a body was made from is hidden whole, shown when asked for, and can be extruded again

**Approved (`in_1954`: "Yes, lets make sketches work like normal cad please build with those consequences").** The rules are 1, 2, 3, 5 below and 4' in place of 4, with the two consequences written under 4'.

**Built (`in_1954`, typecheck only):**
- Rule 1: `sketchOf` and `consumedFresh` (`operation/ownership.ts`). The sketch of a step is the figures it names and everything drawn in the same plane *before the step* that is joined to them: by a shared corner, by a constraint made before the step, or by crossing, touching or ending on one of them. All of it is hidden together. One exception kept: a region that something drawn *later* bounds together with a hidden curve shows the pieces of the hidden curve that bound it, so that its outline is whole.
- Rule 2 / 4' "shown only when asked for": as before from the sketch's row in the Model panel, and now from a pencil among the body's own buttons (`body:sketch:<step>`); also still while a tool begun on an edge of the body sketches in its plane (`in_211`).
- Rule 3: nothing stops a shown, used figure from taking an extrude (read in the code, not tried).
- Rule 5 as built: what is drawn after the step is not part of the hidden sketch and stays shown (it would otherwise vanish the moment it was tied to an edge of the body, which is the hidden sketch's own part, `dec_body_edges_show_sketch`). It does not change what the body is made from.
- **Not built: "a move of the body does not carry it" (4').** The carrying is used by the mates, the play of a mechanism, the scale, and by `dec_body_edges_show_sketch`, which finds the sketch part behind an edge of the body *by position*: a sketch left where it was drawn would no longer lie under its body, and a radius typed on an edge, a constraint to an edge and a pull of a wall would stop finding it. With the sketch hidden the only thing seen of the difference is where it appears when shown: under the body (now), not where it was drawn. Told to the human; theirs to decide.

## How it was asked and answered

The human saw (`in_1951`, a circle with a line touching it, the circle extruded) that part of the circle stayed drawn as an arc and the disc could be extruded again, and asked whether sketches should be divorced from the body.
After the answer they said (`in_1952`) that a sketch that stays its own thing, always whole and always available, makes the rules about pieces unnecessary, and that a sketch could always be extruded while the surfaces of a body are only moved: "If you think we should have seperate sketches then we can try".

What is so today: the parts a step used are hidden one by one (`consumed`, `operation/ownership.ts`), and a shape that other lines cut into pieces is hidden piece by piece; that is where the half-shown circle comes from.

**The rules proposed (AI's, not yet approved; nothing is built):**

1. **A sketch is never shown in pieces.** Whether a figure is shown is decided for the whole figure, with everything drawn that touches it, not part by part.
2. **A sketch a body was made from is hidden while its body is shown, and shown whole** when sketching in its plane, when its body is hidden, and from its row in the Model panel. (As now, but whole.)
3. **A sketch can always be extruded again.** Each region of a shown sketch takes an extrude, used or not; a second extrude is a second step from the same sketch. A face of the body is only pushed and pulled.
4. **The sketch is still the recipe and still goes with its body** (`dec_sketch_follows_body`, `dec_sketch_recipe_synced` rule 1 and 2 are kept): a move of the body carries it, a pull of a wall still changes its radius. "Separate" here means whole and free to use again, not left behind where the body was (what `in_201` complained of).
5. **What is drawn later on a used sketch belongs to the sketch, not to the body:** a line that touches the circle does not change what the body is made from.

**The human's answer (`in_1953`):** agrees with the rules except 4; asked what people expect of a normal CAD modeler, said the complaint was the clutter of sketches orphaned where their bodies were ("Maybe we should just hide the original sketch on extrude"), and "think we should probably just do what most cad modelers would want".

**Rule 4 as the usual modelers have it (AI's reading, to be confirmed before it is built):** in Fusion, Onshape, SolidWorks and FreeCAD a sketch is a step of its own, in the plane it was drawn in. An extrude hides it; it is shown again only when asked for (its row, or a show-sketches switch), never by itself. A later move of the body is another step and does not move the sketch: shown again, it is where it was drawn, and an edit of it makes the body again through the move. A sketch drawn on a face of the body is tied to that face and does go with it. So: 4'. **A used sketch is hidden and stays where it was drawn; it is shown only when asked for; a move of the body does not carry it** (a sketch on a face still follows its face, `dec_sketch_on_face_follows_body`). Rule 2 then loses "when its body is hidden" and "when sketching in its plane" as times it shows by itself, or the clutter comes back.
Two things that follow, for the human to weigh: everything drawn in one go in a plane is one sketch, so the line that touches the circle in `in_1951` is hidden with the circle when the circle is extruded (the usual modelers do this); and a sketch shown again after its body was moved appears at the old place, not under the body.

What it would change in accepted entries (rule 4' adds `dec_sketch_follows_body` point 1 and 2, the carrying itself, which is built and would be taken out for new moves): the piece-by-piece hiding of `in_191` / `in_201` (cited in `dec_sketch_follows_body` point 3), and "one step per sketch" where `dec_sketch_recipe_synced` rule 5 lists a sketch under the one step that owns it.

## Rationale

The human's point holds: every odd case seen in `in_1951` comes from deciding part by part what a body has used. A sketch that is whole and can be used again needs no such rule. Keeping it attached to the body's motions keeps what `in_201` to `in_205` settled.
