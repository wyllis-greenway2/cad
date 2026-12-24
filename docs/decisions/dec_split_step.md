---
id: dec_split_step
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3377, in_3382
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the step only builds the cuts it is given, so that automatic splitting can write them
  - dec_manufacturing_version: the pieces are copies and the body they are cut from is left as it is
  - dec_independent_bodies: each piece is a body of its own in the one scene
alternative_to:
---
# Step 1 of the splitter: one flat cut by hand, pieces beside the part

The human approved building it (`in_3377`), and asked for it to be rebuilt in `app/` after it was built by mistake in `next/` (`in_3381`, `in_3382`). A `split` step copies a body and cuts the copy in two by a flat plane, `depth` in from a flat face (kept by its lasting name), and sets the pieces beside the body, `gap` apart; the body is unchanged. The kernel op is `split` in `interpreter.mjs`. The tool **Split body** (ring, Shape, Fabricate) takes one flat face; the depth is dragged or typed, and depth and gap can be changed from the step's row in History. **Not built:** a cut at another angle from the screen, several cuts, joints, printer limits, automatic cuts, export of the pieces alone.

**Limit of "linked":** the pieces follow an edit of a step before the split; a step added after it does not reach them.

## Rationale

The smallest slice of the order proposed in `q_part_splitter`: automatic splitting and joints write into the same list of cuts later.
