---
id: dec_extrude_cut_or_add_rule
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2292, in_2291, in_193, in_2691, in_2692
date: 2026-12-09
depends_on:
  - dec_boolean_cut: the way bodies are combined (add) is the Combine step; a change to when an extrude adds or cuts changes what Combine has to do for pieces that touch
alternative_to:
---
# When a sketch extrude cuts, when it adds, and what a pushed face removes

The human's rule (`in_2291`, first said in `in_193`; the three readings below approved in `in_2292`):

- A figure of a sketch that is extruded cuts as soon as it **interacts with a solid body**, whichever way the plane it stands on faces. Interacting is overlap of volume: a figure that only touches a body or stands apart is a piece of its own, or joins what it touches.
- A body face that is pulled adds material and pushed removes it. Bodies pulled into each other add (merge).
- A pushed body face removes only its own body's material: the cut does not go on into free space or into other bodies, as a negative extrusion's does.
- **The mode is read when the operation is applied**, by a click out in space or the check mark, from the total value (several drags, typed numbers), not when the first drag ends. In the code each drag end and the commit take the step made before back and make it again (`doDragEnd`, `commitOp`), and `runOp` reads the mode from the volume each time.

Built: the mode is `cut` when the volume fell, else `new` (a body of its own) or `add` (joined); nothing overrides it. `cannotCut` (`operation/extrudemode.ts`, built after the first reading of `in_2090`) is gone: it made a figure on the plane of a body face, pulled out along the plane's normal, an add even where material stood behind the figure (model_64: a D-shaped figure over the end of a hole, pulled into the notch fillet's skin, grew a boss in the air). `test/extrudecut.test.ts` (fixture `hole-end-d-in_2292.cad.json`) holds it. A pushed face (`pushPull`, `faceExtrude`) is made on its one body and already removes only that body's material (model_64: a push of 12 mm into a 2 mm skin removed 26 mm3).

**Confirmed as it stands (`in_2691`, `in_2692`; question 14 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`).** Asked whether an extrude should get a "New body" toggle and a notice when it joins (`f360-no-new-body-in-extrude`, `onshape-extrude-fuses-no-new-body-choice`), the owner declined both: "its supposed to only join when intersecting into its own body, we don't really need a join notice because its annoying and and the boolean add can already do that"; and said the rule again in full (`in_2692`): "if you extrude positive directly off the face of a body it should be part of that body, if you extrude negative it cuts into that body. Face push and pulls interact with its own body only, face pushes can push all the way through, and body planes can merge into its own body. If a other extrusion on first extrude is positive but then hits another body it switches to negative and starts cutting that body. That is how it is supposed to work." No toggle and no join notice; the two findings are by design; nothing to build. A figure that is not drawn on a body's face and only touches a body was not spoken of in these words; what this entry says of it stands.

## Rationale

The volume tells what the figure did to the bodies it met, which is what the human's rule says; a rule from the plane a figure was drawn on says what the plane faces, which is not where the material is when the plane was copied from another face.
