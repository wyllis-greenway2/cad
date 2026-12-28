---
id: dec_deform_cage
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3803, in_3804, in_3812
date: 2026-12-27
---

# A body with its detail is bent by a cage round it

Deform cage (Shape, Sculpt) puts a lattice round one body. Its points are dragged and everything inside follows smoothly, as rubber would. A Flatten slider takes out the overall bow and twist found in the part and leaves the finer relief. Done keeps one History step, `deform`, on top of the body as it was. An exact body becomes a mesh body by it.

On a thin part the points are moved in columns through the thickness, so the part bends and keeps its thickness. Long triangles are halved first, so that flat areas can bend.

Flatten measures the warp from the face that lies smoothest (the back of a carved panel), so a raised border or relief on the other face is not taken for warp. The lattice lines up with the smallest rectangle round the part.

Several points can be picked (Shift, or a tap on a finger) and move together; X, Y and Z arrows and number boxes move the picked ones along one way (`in_3870`).

## Rationale

The owner wants to change the overall form of a detailed mesh without redoing its surface.
