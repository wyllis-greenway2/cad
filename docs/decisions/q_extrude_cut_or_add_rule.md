---
id: q_extrude_cut_or_add_rule
kind: question
status: open
origin: ai-unreviewed
human_input: in_2291, in_193, in_2090
date: 2026-12-09
depends_on:
  - dec_boolean_cut: the way bodies are combined (add) is the Combine step; a change to when an extrude adds or cuts changes what Combine has to do for pieces that touch
alternative_to:
---
# When a sketch extrude cuts, when it adds, and what a pushed face removes

The human's rule (`in_2291`, first stated in `in_193`): a figure of a sketch that is extruded (its first operation) **cuts** as soon as it interacts with a solid body. A body face that is pulled **adds** material and pushed **removes** it. Bodies that are pulled into each other **add** (merge). A pushed body face only ever removes the body's own material: it does not carry a cut on into free space or into other bodies the way a negative extrusion does.

What the code does now: the mode is read from the volume once, when the step is made (`runop.ts`), and `cannotCut` (`operation/extrudemode.ts`, built after `in_2090`) then forces **add** for a figure that stands on the plane of a body face and goes out along a positive depth. The model_64 case shows where that breaks the rule: a D-shaped figure over the end of a hole, pulled into the fillet's material behind it, took material (the volume went down) and was made an add because its plane came from a wall face that faces the other way.

Readings to confirm before anything is built (the human has not answered these):
1. "Interacts" is overlap of volume: a figure that only touches a body or stands apart is a piece of its own (or joined), not a cut. (The volume reading in `runop.ts` already says this.)
2. `cannotCut` goes: a figure on a body face going out of it is a cut only if the volume says so, as for any other figure, so the model_64 pull is a cut.
3. A push of a body face (`pushPull`, negative) cuts only the face's own body: the swept volume stops where the body's material stops (the model_64 face pushed 12 mm into a 2 mm fillet removes only the fillet, nothing in the air behind it).

## Rationale

Written as a question, not a decision, because the human stated the rule in one paragraph and the readings above are mine; the code stays as it is until they are confirmed (`CLAUDE.md` rule 3).
