---
id: dec_tool_preview
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2435, in_2436, in_2441, in_2445, in_2485, in_2486, in_2510, in_2511
date: 2026-12-10
depends_on:
  - dec_arrow_ghost: this entry replaces its rule 7 (the drawn body stretched, the occlusion test, the ghosts of a flat face and a round wall); the hollow wall's ghost (rules 1 to 6) stays
  - dec_speed_rules: rough and lite kernel answers during a drag still run and still report errors; what is drawn no longer waits on them
---
# A pull or push is drawn as the body as it was plus the tool, on the graphics card

**Asked (`in_2402` to `in_2431`, the videos of `model_76` and `model_80`):** one simple system, not a pile of patches; the body looks directly edited; fast, with no shaking through render states; a blue ghost only for what the body hides. **Approved to build, replacing the old system (`in_2445`), to be tried by the human; provisional until they have.**

## The rule
1. **What is drawn while a flat face (a push, a pull, an extrude) or a round wall is dragged.** The body as it was before the step (the kernel's picture of the session without the step) and the **tool**: the volume the operation adds or takes out, a closed mesh worked out each frame from the face as the scene had it and the dragged value (`toolpreview.ts`). Nothing of the body is moved or found by its shape.
2. **A pull** is the body and the tool side by side in one depth buffer, in the body's own look (no boolean). **A push, a pocket, a cut** is the body minus the tool, on the graphics card, by a stencil parity count (`ui/view/toolpass.ts`, tried in `prototypes/csg-preview/stencil.js`): no triangle is cut, the cost does not grow with the model, and the pocket's walls are the tool's back faces in the body's look.
3. **The blue.** The tool is drawn a second time with the depth test turned round, so it shows in blue only where the body is in front of it. A visible operation has no blue; a hidden one has.
4. **The tool is a hair bigger (`eps`, 0.02 mm or 0.04% of the face) where a cut's faces would lie on the body's**: out of the face's plane, past the far end, and out round the face's outline (a hole's outline grows into the hole). A boolean of faces that lie on each other breaks the count.
5. **The tool's walls are on the surfaces beside the face (`in_2485`, `in_2486`).** *For a pull of a flat face they come from the kernel's own region (`dec_tool_region`); what follows is the sampled tool, kept for a push, a cut and the cases that entry does not cover.* The pull repositions the face's surface and the faces beside it are carried on until they meet it (`dec_one_pull_push`), so each point of the face's outline goes to where the moved plane meets the neighbouring surface, not along a straight slide. The neighbours are read in the body's picture as it was and in the kernel's face list (`neighbours.ts`): a plane or a cylinder is known exactly (a point beside one surface goes out along the outline's normal to meet it; a corner beside two is where the moved plane meets both, by Newton's method); a curved wall is made of 16 strips. A pull is then the material between the old face and the new one, bounded by the persistent cylinder (it fills it up to a full cylinder, then no more, `dec_edits_saturate`); a push is the same volume taken out. A neighbour of any other kind falls back to the straight lean of `lean.ts` (read from the picture's normals), and a face not found gives a straight prism. A curved piece is carried with the face (a round or chamfer on its edge) only where it is tangent to what it joins; a kinked neighbour is a neighbour, not a carried slope.
6. **A round wall** is a ring between the old radius and the new: a post that grows or a hole that shrinks adds, a post that shrinks or a hole that grows takes.
7. **What is not this.** An edit of a step already made (`op.edit`: a depth, a radius) cannot use the body before the last step; the kernel's last answer is the body and only the blue tool is drawn (`mode: "xray"`). A hollow wall keeps its body-look ghost (`dec_arrow_ghost`). While a section cuts the view the tool is not drawn. The kernel's drag answers still run, for errors and for the release.
8. **Known limits.** The meshes must be closed and the eye outside both; a tool with two back faces along one ray where the body's surface sits in the second interval is drawn wrong (rare); a pull's tool leaves the body's old edge lines where it stands; a pull or push of several faces of different directions, a centre that moves with a radius, and a first-time check in a real page are open.

## Rationale
The stretch looked for the face in a mesh by its shape and failed with chamfers, holes and leaning walls; the occlusion test guessed with a threshold (30% on, 15% off) and showed blue on a plain cylinder. A render-side boolean needs neither: what is drawn is always the body as it was and the tool, so it cannot be a wrong guess about the mesh, and the blue is the depth test turned round, not a measure. The prototype matched a CPU boolean within 0.1 to 0.4% of pixels in five cases and cost the same at 1.1k and 121k triangles (4.6 to 10.9 ms in a software renderer).
