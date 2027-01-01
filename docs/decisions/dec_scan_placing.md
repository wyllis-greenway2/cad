---
id: dec_scan_placing
kind: decision
status: accepted
origin: human
human_input: in_4134
date: 2027-01-01
depends_on:
  - dec_scan_world: the picture stands where the sketch will be made; another way of showing the picture would change what has to agree
---
# A scan starts lower left on the origin, in a free spot, as a sketch of its own

With no plane or face selected, a scan's sketch (and the picture it is traced over) has its lower left corner on the origin; if something is
already drawn there on that plane it goes beside it. Every scan is a sketch of its own, never joined to another.

Choices of the AI, **not asked**: with a plane or face selected the sketch is still centred on that plane's origin; "beside" is to the
right, a seventh of its size apart.

Not done yet: file imports, Views to 3D model and video models are still placed by their middle.

## Rationale

The owner's words (`in_4134`).
