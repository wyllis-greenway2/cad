---
id: dec_touch_hints_labels_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2682
date: 2026-12-12
depends_on:
  - dec_small_fixes_2026_12_12: the same walkthrough, its last five items
---
# Touch ring, hint marks, number labels and the view after a sketch

The human approved the five items as recommended (`in_2682`). Built, compiled only:
- **Touch ring and badge:** on a finger the ring keeps 112 px clear of the bottom and closes up in a short view (`ui/ring.ts`); bubbles stand clear of the bottom bar (`main.ts` `bottomBarRect`).
- **Hint marks (sketch-hint-marks-hidden):** the marks that explain a snap take the first place beside the line's end that is clear of the tool badge, the number boxes and the bar (`ui/hint.ts`); a number box grows to hold a long number (`field-sizing`). No units, as decided in `in_2671`.
- **Number meaning:** a push / pull and a hollow show a word beside the number ("Size", "Wall"; "Ø" for a diameter as before) (`entry.ts`).
- **Edge length:** the measured length is shown as "Length 20" (`annotations.ts`).
- **After Exit sketch:** a view that looks all but straight down on the plane also tilts to the 3D angle, as a straight one already did (`controller.ts`).

## Rationale

The human approved each as recommended; none changes what a number means, only what is shown beside it and where marks stand.
