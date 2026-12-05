---
id: q_sketch_whole_after_extrude
kind: question
status: open
origin: ai-unreviewed
human_input: in_1951, in_1952
date: 2026-12-05
depends_on:
  - dec_sketch_recipe_synced: this asks to change how a used sketch is shown and what can be made from it; that entry says a sketch is the one recipe of the step that took it
  - dec_sketch_follows_body: the rules proposed here keep the sketch moving with the body; if that changed, rule 1 here would have to be thought through again
alternative_to:
---
# Should a sketch stay whole, and stay extrudable, after a body is made from it?

The human saw (`in_1951`, a circle with a line touching it, the circle extruded) that part of the circle stayed drawn as an arc and the disc could be extruded again, and asked whether sketches should be divorced from the body.
After the answer they said (`in_1952`) that a sketch that stays its own thing, always whole and always available, makes the rules about pieces unnecessary, and that a sketch could always be extruded while the surfaces of a body are only moved: "If you think we should have seperate sketches then we can try".

What is so today: the parts a step used are hidden one by one (`consumed`, `operation/ownership.ts`), and a shape that other lines cut into pieces is hidden piece by piece; that is where the half-shown circle comes from.

**The rules proposed (AI's, not yet approved; nothing is built):**

1. **A sketch is never shown in pieces.** Whether a figure is shown is decided for the whole figure, with everything drawn that touches it, not part by part.
2. **A sketch a body was made from is hidden while its body is shown, and shown whole** when sketching in its plane, when its body is hidden, and from its row in the Model panel. (As now, but whole.)
3. **A sketch can always be extruded again.** Each region of a shown sketch takes an extrude, used or not; a second extrude is a second step from the same sketch. A face of the body is only pushed and pulled.
4. **The sketch is still the recipe and still goes with its body** (`dec_sketch_follows_body`, `dec_sketch_recipe_synced` rule 1 and 2 are kept): a move of the body carries it, a pull of a wall still changes its radius. "Separate" here means whole and free to use again, not left behind where the body was (what `in_201` complained of).
5. **What is drawn later on a used sketch belongs to the sketch, not to the body:** a line that touches the circle does not change what the body is made from.

What it would change in accepted entries: the piece-by-piece hiding of `in_191` / `in_201` (cited in `dec_sketch_follows_body` point 3), and "one step per sketch" where `dec_sketch_recipe_synced` rule 5 lists a sketch under the one step that owns it.

## Rationale

The human's point holds: every odd case seen in `in_1951` comes from deciding part by part what a body has used. A sketch that is whole and can be used again needs no such rule. Keeping it attached to the body's motions keeps what `in_201` to `in_205` settled.
