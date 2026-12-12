---
id: dec_untouched_items_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2684
date: 2026-12-12
depends_on:
  - dec_touch_hints_labels_2026_12_12: the same walkthrough, the items the audit found untouched
---
# The items the audit found untouched

The human answered (`in_2684`). Built, compiled only:
- **constraints-03:** the bottom line says what an open sketch is: "Free: n ways left to move", "Fully defined: nothing in this sketch can move" or "Over-constrained" (`frame.ts` `sketchStateWords`, from the solver's degrees of freedom). The outline is not recoloured.
- **solids-revolve-world-axis-not-pickable:** while a revolve waits for its line, a world axis can be clicked; the orb goes on it, level with the figure, and the turn is about it (`part.ts` axis ops, `picking.ts` `axes`, `pointer.ts`). The axes can be pointed at only then.
- **touch-second-tap-ignored:** with a finger holding the next point the bottom line says "Drag the icon to move the point, or tap to set it where the icon is"; the held-point behaviour stays.
- **gaps-09:** a repeat of a hole wall is refused with a message that a row of holes is made with the Fastener tool (`operations.ts`).

No change: gaps-07 (zooming in already reaches the disc; the human asked), gaps-08 (the amber arrow to the face it is measured from shows when the box of a face pull is clicked), camera-10 (the human: navigate round the part to select other things). gaps-12 was not answered.

The question the human raised about copies is `q_copies_linked_or_independent`.

## Rationale

The human's answers; nothing built that they declined.
