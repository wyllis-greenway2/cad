---
id: dec_mesh_bodies
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3553, in_3554, in_3742
date: 2026-12-25
depends_on:
  - dec_scope_real_cad: it says a body is exact and a mesh only a derived picture; this adds a second kind of body, so a change there changes this
  - prin_graph_is_truth: a mesh body is made again from the steps and the kept file, never edited outside them
  - inv_kernel_boundary: the mesh library is behind the same graph-in, plain-data-out boundary
alternative_to:
---
# Mesh bodies, and carving on exact faces

The human approved the AI's plan (`docs/mesh_body_plan.md`, `q_organic_shapes`) with all four recommended answers and asked for all its
stages:

1. **A body is exact or a mesh.** Brush sculpting, first deferred, is now built (`dec_sculpt`). This widens `dec_scope_real_cad` point 1 and the blueprint's "not a
   mesh modeler".
2. **An imported STL, 3MF or OBJ:** flat and simple files become solids as before; organic or large ones are proposed as mesh bodies,
   and the person can switch.
3. **At most 500,000 triangles** at first; above that, reduce and keep the original.
4. **Statues before carving.**

Rules the build keeps: the history is the only truth; exact with exact stays exact, anything with a mesh gives a mesh; no mesh goes back
into the kernel unasked; saved files open as before; an operation that cannot work on a mesh body says so.

A face with no flat side face (a cylinder's end) is carved too, its pattern counted from the middle (`in_3742`). Carving along a traced path and more patterns are asked for and not yet built.

## Rationale

Exact solids made of triangle faces (`dec_import_mesh`) stop at 12,000 triangles. The prototype (`prototypes/carved-box`) cut, joined
and split a 150,000-triangle scan in under half a second a step.
