---
id: dec_smooth_cage
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3713, in_3715, in_3719
date: 2026-12-26
depends_on:
alternative_to:
---
# The smooth cage goes into the app

The control-net surface tried in `prototypes/smooth-cage` is in `app/`. In the ring, under Shape then Sculpt: **Detail mesh** (the brushes on triangles, `dec_sculpt`, renamed; icon a spiked sheet) and **Smooth cage** (icon a saddle-bent square sheet) (`in_3715`).

As built, the AI's choice and not reviewed: a cage starts from a flat four-cornered face with no hole, whose edges are held. It is brushed like Detail mesh (Grab under tension, Add, Remove, Smooth, Flatten, Crease, Add line, Mirror, the net shown in place of triangles). Done keeps a History step `cage`; the kernel sews an exact B-spline face in the flat face's place. Opened again right after, it goes on with the same step. A mesh body cannot have one.

The net is not shown until asked for; Mirror is chosen by axis, any of X, Y and Z together, as in Detail mesh (`in_3719`). Whether one cage should cover several faces is asked and not decided.

## Rationale

The owner tried the prototype and asked for it in the app.
