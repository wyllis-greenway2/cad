---
id: dec_feature_hole_command
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_parts_tool: the Hole command is that entry's helper bar and panel opened another way; a change to how the hardware tools take the selection and preview changes this
  - dec_parts_fastener_pilot: the hole kinds and the sizes M3 to M8 are that entry's; a custom diameter is an addition to its size list
alternative_to:
---
# A Hole command with a free diameter, and holes on a round face

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** The fastener hole panel is widened in three independent pieces: a closed circular edge accepted as a face's outline (so the tool works on a boss top and gives a bolt circle on a flange), a Custom size with a typed diameter, and a Hole entry and key that opens the panel with one hole at the picked point.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 4 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

A hole is on the owner's Must list; what exists refuses round faces and any diameter that is not a screw's. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
