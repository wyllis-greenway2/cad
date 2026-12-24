---
id: dec_untouched_items_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2684, in_2691, in_2692, in_2701
date: 2026-12-12
depends_on:
  - dec_touch_hints_labels_2026_12_12: the same walkthrough, the items the audit found untouched
---
# The items the audit found untouched

The human answered (`in_2684`). Built, compiled only:
- **constraints-03:** the bottom line says what an open sketch is: "Free: n ways left to move", "Fully defined: nothing in this sketch can move" or "Over-constrained" (`frame.ts` `sketchStateWords`, from the solver's degrees of freedom). The outline is not recoloured. **Words changed by `in_2701` (`dec_standard_terms`; not built yet):** "Free: n ways left to move" becomes the standard "Under-defined" with its degrees of freedom. Lines coloured apart by their state are an item of the detailed display only (`dec_detailed_display`).
- **solids-revolve-world-axis-not-pickable:** while a revolve waits for its line, a world axis can be clicked; the orb goes on it, level with the figure, and the turn is about it (`part.ts` axis ops, `picking.ts` `axes`, `pointer.ts`). The axes can be pointed at only then.
- **touch-second-tap-ignored:** with a finger holding the next point the bottom line says "Drag the icon to move the point, or tap to set it where the icon is"; the held-point behaviour stays.
- **gaps-09:** a repeat of a hole wall is refused with a message that a row of holes is made with the Fastener tool (`operations.ts`).

No change: camera-10 (the human: navigate round the part to select other things).

**Changed or settled by the answers to the walkthrough's questions (`in_2691`, `in_2692`; `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`):**
- **gaps-07 (question 7, "7 b and c"):** it had been left as it was (zooming in already reaches the disc; the human asked). Now a click inside a small circle takes the disc, and a number typed with only the centre selected goes to the disc (`sw-small-circle-centre-swallows-typed-depth`: a typed depth did nothing and said nothing). Not built yet.
- **gaps-08 (question 8):** a number typed on a face stays the total size, and no words are added to say so. The owner: "as soon as they click on the input box to type, it shows the amber arrow that exactly shows what the value represents which is the total distance so isn't that a pretty heavy clue? why clutter with more language and text?" The arrow stays shown only on the number's focus, not on selecting the face ("otherwise it is constantly cluttered just when you click a face even if you don't want to pull the face"). One thing is left to check, by reading the code: that the arrow also shows when a number is typed straight after selecting a face, with no click into the box. What a typed 0 or negative does is `dec_nothing_taken_away_unasked`, point 1.
- **gaps-12 (question 24):** it had not been answered. "24 b leave as is, the user always knows best, they can re orient the camera if they want": a typed size or a new body that is partly off the screen stays so; the view does not zoom out by itself. Nothing to build.

The question the human raised about copies is `q_copies_linked_or_independent`.

## Rationale

The human's answers; nothing built that they declined.
