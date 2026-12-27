---
id: dec_smooth_cage
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3713, in_3715, in_3719, in_3722, in_3726, in_3729, in_3730, in_3734, in_3735
date: 2026-12-26
depends_on:
alternative_to:
---
# The smooth cage goes into the app

The control-net surface tried in `prototypes/smooth-cage` is in `app/`. In the ring, under Shape then Sculpt: **Detail mesh** (the brushes on triangles, `dec_sculpt`, renamed; icon a spiked sheet) and **Smooth cage** (icon a saddle-bent square sheet) (`in_3715`).

As built, the AI's choice and not reviewed: a cage starts from a flat four-cornered face with no hole, whose edges are held. It is brushed like Detail mesh (Grab under tension, Add, Remove, Smooth, Flatten, Crease, Add line, Mirror, the net shown in place of triangles). Done keeps a History step `cage`; the kernel sews an exact B-spline face in the flat face's place. Opened again right after, it goes on with the same step. A mesh body cannot have one.

The net is not shown until asked for; Mirror is chosen by axis, any of X, Y and Z together, as in Detail mesh (`in_3719`). One cage may cover several faces of a body, corners included (`in_3722`).

As built, the AI's choice and not reviewed (`math/multicage.ts`): each face has its own net, joined to its neighbours along shared edges. Edges start sharp, so nothing changes until brushed; Smooth on a shared edge makes it soft, a Crease stroke along it sharp again. The rim of the whole stays. No Add line over several faces. A soft edge has one tangent along its length, except close to a corner where three soft edges meet, where the faces' tangents agree at the corner itself and only nearly just beside it.

Round faces can be caged too, alone or joined with flat ones (`in_3726`). As built, not reviewed: a face of a cylinder, cone, ring-shaped round or ball whose outline is the rectangle of its own two directions, turned into quarter pieces whose nets are exactly the face (`compiler/kernel/occt/patches.mjs`, `roundNet`). Edges the faces run across smoothly start soft. Faces with holes or other outlines, and pieces that come to a point, are not taken. No Add line on a round face.

The cage takes every face of the body that can take one, so that the brush goes on round its corners; only two or more selected faces limit it (`in_3729`, `in_3730`, `in_3735`). Straight after a cage, the tool opens that cage again, grown to the rest of the body (not one with added lines).

A flat round end (a full circle, no hole) can be caged, as a square patch with its sides on the circle, and the cage has Inflate (`in_3734`).

## Rationale

The owner tried the prototype and asked for it in the app.
