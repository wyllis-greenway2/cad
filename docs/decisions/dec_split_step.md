---
id: dec_split_step
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3377
date: 2026-12-24
depends_on:
  - dec_splitter_auto_and_manual: the step only builds the cuts it is given, so that automatic splitting can write them
  - dec_manufacturing_version: the pieces are copies and the body they are cut from is left as it is
  - dec_independent_bodies: each piece is a body of its own in the one scene
alternative_to:
---
# Step 1 of the splitter: one flat cut by hand, pieces beside the part

The human approved building it (`in_3377`). In `next/`: a `split` step (`engine/steps/split.ts`) takes a body and a list of flat cuts and makes a copy of it cut into pieces, set beside the body, which is unchanged. The tool **Split body** (ring, Model) cuts parallel to a picked flat face, the depth dragged or typed. **Not built:** a cut at another angle from the screen, moving a cut after it is made, joints, printer limits, automatic cuts, export of the pieces alone.

**Limit of "linked":** the pieces follow an edit of a step before the split; a step added after it does not reach them.

## Rationale

The smallest slice of the order proposed in `q_part_splitter`: automatic splitting and joints write into the same list of cuts later.
