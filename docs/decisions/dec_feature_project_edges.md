---
id: dec_feature_project_edges
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_body_edge_pieces: that entry chose independent copies of body edges for regions; projected real lines are such copies and reference lines are the tied kind it did not choose
  - dec_no_sketch_isolation: body corners and lines are already outside anchors of a sketch's solve by that entry; a projected reference line is such an anchor made visible
  - dec_feature_construction_geometry: one of the three kinds a projection can be made as is that entry's construction line
alternative_to:
---
# A projection tool: a body's outline projected into the sketch plane

**Where it came from.** The AI proposed a Project entry for picked body edges (section 9 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner made it a general tool. `in_2703`: "F9 Maybe we should have body profiles ortho projected into sketch planes anyway as a generic tool, weather those lines are construction or reference lines or real lines would be a choice." `in_2704`: "F9 okay lets build a projectiontool."

**Decided.**
- **A projection tool.** A body's outline (its profile) is projected orthographically, straight along the sketch plane's normal, into the sketch plane.
- **The user chooses what the projected lines are:** construction lines, reference lines, or real lines. The tool offers the three; it does not choose for the user.

**Not settled.**
- What exactly is projected: the body's whole silhouette, picked faces or picked edges, or each as asked. The owner's words are "body profiles"; picked edges were the AI's first proposal and were not turned down.
- What a reference line is here: the AI reads it as a line that follows the body when the body changes and cannot be dragged, and a real line as an independent copy that does not follow. To be confirmed with the owner before it is built.
- Whether the outline of the part of the body cut by the sketch plane is offered as well.
- The tool's name on the screen (`dec_standard_terms`: "Project" is the usual word).

**Not built (2026-12-13).**

## Rationale

Drawing against what is already there is how a sketch is tied to a body. A general tool with the kind left to the user covers the toolmaker tester's request (edges that follow) and the plain copy the app already makes of a face's edges, in one place.
