---
id: q_organic_shapes
kind: question
status: open
origin: ai-unreviewed
human_input: in_3546, in_3547, in_3548, in_3549, in_3550, in_3551, in_3552, in_3553, in_3701, in_3704, in_3713
date: 2026-12-25
depends_on:
  - q_mesh_body: every proposal here starts from a body that stays a mesh
  - dec_scope_real_cad: it holds that a body is exact and a mesh only a derived picture; a mesh body or mesh detail needs that said differently
alternative_to:
---
# Organic shapes: statues, scans, carved and painted surfaces

Asked (`in_3546`): what foundation serves an imported or scanned statue, a poor STL to improve, and a block with a carved, fluted
or airbrushed face.

**The AI's proposal, not decided:** a hybrid, one history, in which nothing turns from exact into mesh, or back, unasked.

1. **Exact body** (today).
2. **Mesh body** (statues, scans, downloads): the triangles as they are. An exact tool may cut or join it; the result is a mesh
   (`manifold-3d` is in `docs/licenses.md`, tried only in `prototypes/mesh-fillet`).
3. **Detail on a face** of an exact body: a step that keeps the face and stores what is done to it (pattern, height picture, brush
   strokes); the triangles are made from that. A STEP export would carry the face without the detail, and say so.
4. **Flutes and engravings** that are a profile along a path stay exact cuts.
5. **A control cage** (subdivision) that becomes an exact surface: for designing smooth new forms, later; not for statues.

Improving an organic STL needs its own path (fill holes, rebuild the triangles, smooth keeping edges): today's restore looks for
planes and round surfaces. It cannot bring back lost detail.

**Order proposed:** mesh body; cuts and joins; organic repair; face detail from patterns and pictures; brush; cage.

**Asked next (`in_3547`): merge the two smoothly, or all cage?** The AI's answer, not decided: all cage does not work (a scan is
not a cage; exact sizes, holes and fillets are not held by one). Merge them by body instead: the history stays exact, a body becomes
a mesh only when a step needs it (mesh input or face detail), and its triangles remember the exact face they came from
(`prototypes/mesh-fillet` saw face ids survive mesh booleans), so sizes, picking, cuts, splitting and keys still work. Lost on such
a body: exact STEP, and fillets and offsets on the organic parts.

**How the two sides would meet (`in_3548`; the AI's answer, not decided):** no syncing of two models. The history is the one truth; the
kernel computes the exact body, and any mesh is made from it and thrown away when a step changes. Exact tools go into mesh cuts, never
the other way. Pulling a plain neighbour face trims the carving (or, per step, refits or stretches it); pulling the carved face carries the
carving with it; a cut removes it. A step that no longer fits says so. An imported statue has no exact body under it: its mesh is the truth.

**Tried (`prototypes/carved-box`, asked by the human):** a fluted, rippled face on an exact box. Pulls and a hole behaved as above, the
result closed each time. It needs a per-step choice of what the pattern is held to. Not tried: the app's face names, curved faces, the
splitter.

**Face naming tried (asked by the human):** the app's lasting names kept the carved face through the changes tried, if the step also
names a neighbour face to count the pattern from. The carving must stop at raised walls, and a splitter cut of a carved
body must be made on the carved mesh, dowels included: both done in the prototype.

**A statue tried (asked by the human):** a real 150,000-triangle scan (Smithsonian, CC0) was drilled, based and split in under half a
second a step, every triangle kept; it is hollow, which dowels and printing have to handle. At 7.7 million the first cut ran out of
memory.

**The build plan:** `docs/mesh_body_plan.md`, approved with its four recommendations (`dec_mesh_bodies`).

**Open still:** the control cage (not in the plan). Brush sculpting was approved later (`dec_sculpt`).

**Asked again (`in_3701`): a smooth surface sculpted under tension** (car panel, arm rest, hull). The AI's answer, not decided: the control cage, shaped with brushes that move its points, so the surface stays smooth by construction.

**Prototype (`in_3704`):** `prototypes/smooth-cage`, the control net with brushes on one sheet.

**Into the app (`in_3713`, `dec_smooth_cage`).** Proposed, not decided: keep exact modelling, the cage and brush Sculpt side by side, each its own tool; the cage surface an exact B-spline (the kernel has `Geom_BSplineSurface`); first version makes one flat four-sided face of a part soft, its edges held.

## Rationale

Exact surfaces cannot hold scanned or painted detail at a workable size, and a mesh cannot give exact faces to edit. The detail
step keeps the block editable and the operation graph the source of truth (`prin_graph_is_truth`).
