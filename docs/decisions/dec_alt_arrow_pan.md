---
id: dec_alt_arrow_pan
kind: decision
status: accepted
origin: human
human_input: in_2894
date: 2026-12-16
depends_on:
alternative_to:
---
# Alt (Option) held with the arrow keys pans the view

Asked for in `in_2894`: "lets just make option or alt held and arrow keys pan". Outside game mode, Alt (Option on a Mac) held with an arrow key pans the view for as long as the key is held, eased up and down as the turning arrows are (`interaction/recognizer.ts`, `panArrows`; the key is let through by `platform/dom-input.ts`; the speed is `settings.input.arrowPanPxPerSec`). The arrow keys alone still turn the view; in game mode Alt keeps its meaning (the pointer is let go).

**The AI's choices, open to the owner:** the model moves the way the arrow points, as a drag in that direction would (a map moves the other way); 600 px a second at full speed; letting go of Alt stops it even if an arrow is still down. Built by reading and the compile only; not tried in a page.

## Rationale

The tutorial's Pan step names it (`in_2894`), so it has to be true; the owner's habit is the keyboard beside the mouse.
