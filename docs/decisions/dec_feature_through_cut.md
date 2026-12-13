---
id: dec_feature_through_cut
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_cut_tools: the cut that stays through is that entry's sketch-driven cut with its depth, its both-ways toggle and its ghost tool; a change to how a cut's tool is made or shown changes this
alternative_to:
---
# A cut that breaks through stays through

**Where it came from.** The walkthrough of `in_2689` found through holes turned into blind pockets when the body was made thicker, with nothing said. The AI proposed a "Through" end as an option on the cut (section 1 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner changed it to a rule and approved it.

**The owner's words.** `in_2703`: "I would expect that once a breakthrough happens then that cut through geometry would be considered infinite at that point, basically as if that negative geometry is snapped to the surface of the part at that spot or goes on forever so long as it doesn't interact with another portion of the body it didn't cut in that forever direction. I would expect this to just always be the default behavior and not be an option." `in_2704`: "F1 Yes I was thinking mainly that a cut through stays persistent, if you want a literal cut through everything in the path then you could always just use another negative extrusion for that and its cut break throughs would also be persistent if we had the cut through persistence already figured out." and "F1 okay we can do cut through."

**Decided.**
- **A cut that breaks through the body stays through.** Once a cut comes out of the far side of the portion of the body it is cutting, it keeps coming out there when the body is later made thicker or otherwise changed. It is as if the cut ended on the surface it broke through.
- **It is always so.** It is not an option, and there is no "Through" button or switch.
- **It does not go on into another portion of the body further along.** A cut that broke through one wall does not, by staying through, start cutting a second wall beyond it that it did not cut before.
- **Cutting everything in the way is a second cut.** The user makes another cut for that, and that cut's break-throughs stay through by the same rule.

**Not settled (the owner's words do not say; to be asked or shown when it is built):** what a cut does that broke through and, after an edit, would no longer reach the body at all; whether a History row says that a cut is being kept through; the same rule for "both ways"; *To next* and *To a chosen face* of the AI's proposal were not asked for and are not part of this.

**Not built (2026-12-13).**

## Rationale

A person who cuts a hole through a plate means a through hole; a stored depth that silently leaves a blind pocket after an ordinary edit goes against what was meant. Making it the rule and not a choice keeps the cut's controls as they are (the owner: no clutter, and the user who wants more makes another cut). Stopping at the wall that was broken keeps the cut from damaging parts of the body the user never aimed at.
