---
id: dec_feature_assembly_aids
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_body_mates: the mates list shows that entry's mates and the bubbles offer them; a change to what a mate is changes both
  - dec_hidden_bodies: isolate is that entry's hiding applied to every body but the selection
alternative_to:
---
# Assembly aids: two-body bubbles, a mates list, isolate, insert by a click, exploded view

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** The cheap half first, each alone: alignment bubbles when exactly two bodies are selected, a Mates group in the Constraints panel, and Isolate / Show all over the existing hiding. Insert a file as a body placed by a click, patterns that carry mates and an exploded view are each large and listed for the owner to rank. Bolts stay with `dec_parts_insert`; how mates behave stays with `q_body_constraints`.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 13 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

The assembly tester found the foundations (mates, hiding, import) but not the words and lists an assembly user looks for. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
