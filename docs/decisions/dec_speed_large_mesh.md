---
id: dec_speed_large_mesh
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3966, in_3967, in_4041
date: 2026-12-30
depends_on:
alternative_to:
---
# Large meshes: nothing copied to light them, drawn lighter while the view moves

**Decided.**
- **Highlight.** A body or large face that is pointed at or selected is lit with the triangles already loaded, not a copy (`ui/view/shared.ts`).
- **While the view moves**, a mesh of more than 200,000 triangles is drawn with fewer of them, about 170,000 of a 400,000 mesh (finer since `in_4041`, smoothness over speed), and in full 180 ms after it stops (`ui/view/lighten.ts`). Only the picture: picking, measuring and export use the full mesh. Not under a cross section or a pending pull or push.

**The AI's choices, not said by the owner.** The numbers above, no setting to turn it off, and how corners are joined (grid cells).

**Mended (`in_4025`).** The lighter copy turned triangles over on a bumpy or thin-walled mesh, seen as splinters. A corner now stands only for corners facing the same way, and a triangle the joining turns over keeps its own corners. The copy is larger for it (the mug reported: 401,254 triangles drawn as 123,994, before 87,850).

## Rationale
Pointing at a mesh of 467,000 triangles copied all of them (about 80 ms), and every frame of an orbit drew them and tested three axis labels against each.
