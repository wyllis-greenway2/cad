---
id: dec_solids
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3688, in_3689
date: 2026-12-26
depends_on:
alternative_to:
---
# Solids under Shape: box, cylinder, polygon prism, sphere

Shape has a Solids group. A box, cylinder or prism is drawn with the rectangle, circle or polygon tool (click or type, the prism's side count typed) and is extruded at once: its height follows the pointer until a click, or is typed and entered; the view turns to a slant if it looks straight at the outline. A sphere is half a disc turned all the way round, centred where the first click was (so half of it is below the plane it was put on).

No new kind of step: History has the sketch and the extrude (or revolve), edited as any other. A step of its own per solid was offered and not chosen (in_3689 answers the recommendation of sketch plus extrude).

## Rationale

Sketch, constraints, dimensions, face editing and links work on a solid as on anything else, with little new code.
