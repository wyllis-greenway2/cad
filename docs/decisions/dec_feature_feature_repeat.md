---
id: dec_feature_feature_repeat
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_repeat_parameters: a feature repeat is that entry's Repeat used on a feature; it keeps its numbers and reopens as those repeats do
alternative_to:
---
# Repeat or mirror one feature (a hole, a boss) through the Repeat tools that exist

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 5 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). `in_2703`: "F8 this sounds good but it also doesn't sound like a new tool, couldn't we reuse our already existing repeat patterns for when a feature is selected?" `in_2704`: "F8 Okay".

**Decided.**
- **A feature can be repeated or mirrored.** With a feature selected (a hole, a slot, a pocket, a boss), the Repeat tools that exist (linear, circular, along a path, mirror) work on that feature and not on the whole body.
- **It is not a new tool.** No new menu item, bar or key: the same Repeat, with the same numbers, reopened the same way.

**How far the first build goes (the AI's plan from the section, not approved piece by piece):** a feature that is one extrude, added or cut, from a sketch; its tool body is placed at each place and added or cut. Where Repeat still cannot take what is selected it says so and names the way that works (repeating the circle in the sketch).

**Outside this entry:** a feature repeated together with its rounds and other later steps replayed at each place. That meets the limit of the compiler recorded in `q_copies_linked_or_independent` (open) and waits for that question; nothing here depends on its answer.

**Not settled:** how a feature is selected for Repeat (a face of it, its History row, or both); what pulling a face of a copy does.

**Not built (2026-12-13).** It changes the compiler and adds a mode to the repeat step; a testing session is to be asked for when it is built.

## Rationale

The owner: it is the Repeat that exists, aimed at a feature, so the user learns nothing new and the screen gains nothing. Starting with one extrude covers holes, slots, pockets and bosses without replaying arbitrary steps.
