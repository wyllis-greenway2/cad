---
id: dec_feature_fastener_tool
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_parts_tool: the Fastener tool's helper bar and panel are that entry's; the typed values and the single fastener are added to them
  - dec_parts_fastener_pilot: the fastener types, their sizes and the hole numbers that become the defaults are that entry's tables; a typed value stands in place of a table value
alternative_to:
---
# The Fastener tool extended: defaults by fastener type, typed values, one fastener anywhere

**Where it came from.** The walkthrough of `in_2689` found no Hole command. The AI proposed one (section 4 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`; this entry was `dec_feature_hole_command`). The owner turned the separate command down and extended the tool that exists. `in_2703`: "F5 maybe but we already can make holes manually so why would we need this?" `in_2704`: "F5, yes our fastener hole already covers all of this, although the fastener tool may need some polishing to cover it well. I am not sure if our fastener tool handles positioning one fastener in an arbitrary position in the object well." and "F5 lets yes lets extend the fastener tool, to have defaults set by fastener type, but you could type in your own values for pilot hole, over sized holes, thread holes or whatever perimeters you think we need."

**Decided.**
- **No new Hole command and no key for one.** Holes for fasteners are the Fastener tool's; a plain hole is a circle and a cut, as now.
- **Defaults by fastener type.** Choosing a fastener type and size fills in the hole's numbers from the tables (`dec_parts_fastener_pilot`), as now.
- **Typed values.** The user can type their own value in place of a default: the pilot hole, the oversized (clearance) hole, the threaded hole, and the other numbers of a hole the AI finds are needed (the owner left that list to the AI: "or whatever perimeters you think we need"). A typed value is kept, and the default is offered again but not put back by itself (the AI's reading of the owner's standing rule, offer and never do automatically).
- **One fastener at an arbitrary position.** The tool is to place a single fastener where the user wants it on the body. The owner was not sure it does this well today; it is to be read and mended as part of this.

**The AI's list of values, for the owner to confirm (not approved one by one):** hole diameter (clearance), pilot or tap drill diameter, thread diameter and pitch, depth (empty is through), counterbore diameter and depth, countersink diameter and angle.

**Not settled:** a face whose outline is a whole circle (a boss top, a flange), which the tool refuses today, was in the AI's proposal and was not answered on its own; it is taken as part of "polishing to cover it well" and said to the owner when built. How a typed value is shown as differing from the standard one.

**Not built (2026-12-13).**

## Rationale

The owner: the tool that exists already covers holes, so a second command would be a second way to the same thing (clutter). What the testers lacked was any diameter that is not a screw's and a hole where they wanted one; typed values over the table's defaults and a single freely placed fastener give both without a new tool. The user knows best what hole they need; the table only offers.
