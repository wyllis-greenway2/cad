---
id: dec_skin_tool
kind: decision
status: accepted
origin: human
human_input: in_3911, in_3916, in_3917, in_3918, in_3919
date: 2026-12-28
depends_on:
  - dec_mesh_bodies: skins and the carving from them are triangles on a body that stays exact underneath
alternative_to:
---
# A skin tool: pictures on models, carving from them later

The human's: a skin tool that wraps textures on models, complex meshes included, easier than Blender's, with all three
kinds proposed (sticker, repeating material, full wrap), planned before it is built (`in_3916`, `in_3917`); carving a
picture into a part is made from it afterwards, using Scan to Impression (`in_3911`). Asked about, not yet settled:
reusing tools such as the Part cutter, and pressing a picture fixed in the view onto the turning model (`in_3917`).

The plan is `docs/skin_plan.md`; it is the AI's own and not reviewed. Pressing from the view proved too hard to line up; the
human asked for `dec_spray_paint` instead.

## Rationale

The person wants to see a picture on the part before anything is cut into it, and a better carve tool than the present
one.
