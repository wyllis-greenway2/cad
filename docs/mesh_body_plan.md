# Build plan: mesh bodies and carved faces

**The AI's plan (`q_organic_shapes`), written 2026-12-25. **Approved with all four recommendations (`in_3553`, `dec_mesh_bodies`).**** What it rests on was tried in
`prototypes/carved-box` (its README has the numbers), in Node, not in the page.

## What a person gets
A statue, scan or downloaded model comes in with every triangle kept. It can be moved, measured, drilled, cut, joined to a drawn
base, split, keyed and printed. Later, a face of an exact part can carry a carving that stays put when the part is edited.

## The rules it is built on
1. **The history is the only truth.** Exact bodies are built by the kernel; a mesh is made from the stored file or from the kernel's
   body plus recorded steps. Nothing goes from a mesh back into the kernel unless the person asks (the file doctor).
2. **Exact + exact stays exact. Anything with a mesh gives a mesh**, and the app says so where it matters (STEP).
3. **Nothing happens to triangles unasked**, and what a clean-up removes is said.
4. **Saved files open as before.** An `importMesh` step already in a file builds the triangle-faced exact solid it does today.
5. **An operation that cannot work on a mesh body says so**; it never quietly does something else.

## Built (2026-12-25), none of it run
Stages 1 to 5 are written in `app/`: typecheck, translation, word, layer and record checks pass; no test or page check has run and nobody has tried it.
- Stage 0: no throwaway page; `prototypes/mesh-sizes` makes the two files to time in the app itself.
- Stage 4: crumbs and smoothing are two numbers on the import's History step (0 until typed); large holes are filled at import; sealed air is said.
- Stage 5: Carve face (flutes, bands, dimples, diamond grooves, a picture). Brush strokes are not made. Every part of the body lying in the carved face's plane is carved.

## For the owner to decide before stage 1
| # | Question | Recommended |
|---|---|---|
| 1 | The blueprint says "not a mesh modeler or sculpting tool" and defers sculpting. `dec_scope_real_cad` says a body is exact and a mesh only a picture. Change this? | A body is exact **or** a mesh. Brush sculpting stays deferred |
| 2 | When does an imported STL become a mesh body? | The app proposes: flat and simple files become solids as today; organic or large ones become mesh bodies; the person can switch |
| 3 | How large a mesh do we accept at first? | 500,000 triangles; above that, offer to reduce (keeping the original) |
| 4 | Which comes first: statues, or carved faces? | Statues: more useful sooner, and carving stands on the same mesh side |

## Stages
Each stage is usable on its own and ends with you trying it. Sizes are relative (S, M, L), not times.

### 0. Measure in the page (S)
A throwaway page draws and picks bodies of 150,000 and 500,000 triangles, on the computer and on your phone, and saves and reopens one.
**Gate:** if drawing or picking is too slow, the plan changes here (a lower limit, a picking index such as `three-mesh-bvh`, MIT).
Also settle how `manifold-3d` is taken in: only its program and `.wasm` files in `app/vendor/` (as the kernel is), because the npm
package brings libraries we do not want, one of them LGPL.

### 1. A mesh body (L)
Import, see, select as a whole, move, turn, scale, measure size and volume, hide, delete, undo, save, export STL, 3MF and OBJ.
- `compiler/kernel/mesh/`: a second, small interpreter beside `occt/`, behind the same graph-in, plain-data-out interface. It is the
  only place that imports the mesh library (`inv_kernel_boundary`; add it to `tools/check_layers.py`).
- The result already carries a mesh, faces and bodies; mesh bodies are added to it. A mesh body's history is its own, as bodies are
  independent today.
- The step keeps the mesh packed (`compiler/meshkeep.ts`): measured 1.8 MB for 300,000 triangles, so a large project goes to the
  browser's project store, not the small autosave.
- STEP, IGES and BREP leave mesh bodies out and say so. Manufacturing routes get the triangles (the contract already takes a mesh).

### 2. Cut and join with exact shapes (L)
Draw on a plane or a flat exact face and extrude a cut or a boss into a mesh body; revolve a base; join and subtract bodies.
- The kernel makes the exact tool; it is meshed once, finely, and applied to the mesh. A cut that crosses both kinds of body does both.
- Faces made by a tool remember its name, so a hole's depth and a base's size are still edited in History. The sculpted surface
  cannot be pushed, pulled or filleted.
- Flush faces are the known trouble spot: tools stand off by 0.001 mm, as in the prototype.

### 3. Splitter and keys (M)
The part splitter on mesh bodies, with pins and dowel holes.
- **One splitter, not two:** its joint areas are already worked out from triangles (`jointArea`). Only three things differ (cut to a
  cell, "is there material here", cut the holes); those become calls that each kind of body answers. This corrects what was said
  earlier, that the rules would have to exist twice.
- Try more dowel places on thin walls without the wait (every place took 16 s on the scan), and see whether the 98 % material test
  lets a hole nick the surface.

### 4. Clean-up and repair for organic files (M)
Report and remove crumbs; fill holes; say that a body is hollow or has sealed air, and offer a drain hole; smooth a coarse organic
mesh as a preview with before and after. It cannot bring back detail that was never there.

### 5. A carving on an exact face (L)
A History step: the face, a neighbour face the pattern is counted from, and the pattern.
- Flutes and repeating patterns first; a height picture next; brush strokes later.
- From the prototype: find every piece of a divided face by the app's split record; stop the carving at raised walls; say when the
  face is too small; per step, the pattern holds to the edge, to space, or respaces.
- The splitter must cut carved bodies on the mesh side (stage 3).

**Not planned:** a control cage (subdivision) for designing smooth new shapes, and brush sculpting. Each wants its own plan.

## What a mesh body will not do at first
Each says so when asked, and can be taken up later: fillet, chamfer, hollow, push and pull of the sculpted surface, mates to its
faces, clearance, drawings views with exact edges, laser outlines, exact STEP.

## Risks
| Risk | What holds it |
|---|---|
| Much of the app assumes every body is exact (a 6,600-line interpreter, the face and edge parts, mates, sections) | Mesh bodies are kept beside, not inside; stage 1 begins with a list of every reader of the result and what each does with a mesh body |
| Memory: 7.7 million triangles failed on the first cut with 3 GB used | A limit at import (question 3), measured on a phone in stage 0 |
| A broken real scan (holes, self-crossings) has not been tried | Try several before stage 1 is called done; what cannot be closed is shown, not cut |
| The history takes longer to replay with large meshes | Each step's result is kept, as for exact steps; time it in stage 1 |

## How each stage is checked
Typecheck and the record checks as always; tests written with the code and run only in a testing session you ask for; you try each
stage in the app before the next starts.
