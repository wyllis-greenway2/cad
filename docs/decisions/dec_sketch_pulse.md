---
id: dec_sketch_pulse
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2984, in_2983
date: 2026-12-17
depends_on:
  - dec_ui_unification: the cue is the app's one "selected, on" teal
alternative_to:
---
# A faint teal wave on the plane being sketched on

While a sketch is open, a small teal circle (the app's selected teal, `HEX.teal`) stands at the middle of its plane and very wide, very faint, smooth gradient waves run outward from it over the plane, one nine seconds long after another and overlapping, so that the plane is never quite bare (`ui/view.ts`, `sketchPulseTick`; a shader on a plane-sized quad, `main.ts` draws it each frame while `sketchOn`). It is there so that it is plain, at a glance, that the app is in sketch mode and on which plane. It is not drawn in a drawing sheet. It keeps the page drawing every frame while a sketch is open.

## Rationale

The owner asked for something creative that makes sketch mode obvious (`in_2983`). The pulse is faint so that it does not hide the figures; if it proves too strong or too costly in battery on a phone it can be made fainter, slower or stopped when nothing moves.
