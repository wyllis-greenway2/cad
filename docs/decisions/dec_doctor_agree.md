---
id: dec_doctor_agree
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3586
date: 2026-12-26
depends_on:
  - dec_mesh_restore: it is the second half of the restore into an editable solid
  - dec_push_safety_net: a solid that fails its checks is not taken and the part stays a mesh
alternative_to:
---
# Restore a mesh: where surfaces fitted one by one make no solid, they are solved together

Every surface and the corners between surfaces are solved at once (`app/src/compiler/meshrestore/agree.ts`), so that each corner lies on every surface that meets at it. A curve whose face still cannot be made is kept as flat facets and the rest solved again, and the step's note says so. A restored solid is taken only if it keeps its volume through a save to STEP and back. The first way (each surface on its own) is tried first; parts with more than 80 curved surfaces are not solved together.

**Measured (2026-12-26, dev scripts):** 320 of 331 library parts become solids (305 before), 24 of 45 Prusa MK3S files (17 before), none found wrong. Some conversions now take minutes (up to about 5); Cancel stops them.

## Rationale

On real printer parts the surfaces fitted alone miss each other by about 0.001 mm, and the kernel cannot make an exact edge there (`in_3545`). The owner asked for the rework after being told its gain was not known (`in_3586`).
