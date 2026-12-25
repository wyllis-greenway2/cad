---
id: q_organic_shapes
kind: question
status: open
origin: ai-unreviewed
human_input: in_3508
date: 2026-12-25
depends_on:
  - q_mesh_body: every proposal here starts from a body that stays a mesh
  - dec_scope_real_cad: it holds that a body is exact and a mesh only a derived picture; a mesh body or mesh detail needs that said differently
alternative_to:
---
# Organic shapes: statues, scans, carved and painted surfaces

Asked (`in_3508`): what foundation serves an imported or scanned statue, a poor STL to improve, and a block with a carved, fluted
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

**Open for the human:** whether to go this way, which use comes first, and whether sculpting is now wanted (the blueprint lists
mesh sculpting as not the product and deferred).

## Rationale

Exact surfaces cannot hold scanned or painted detail at a workable size, and a mesh cannot give exact faces to edit. The detail
step keeps the block editable and the operation graph the source of truth (`prin_graph_is_truth`).
