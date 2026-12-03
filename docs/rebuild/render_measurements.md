# Render ladder: first measurements (`dec_render_ladder`, Phase A step 1; 2026-12-03)

Four scripts in `next/dev/measure/` (measurements, not tests or checks; run by hand: `node --experimental-strip-types dev/measure/<name>.ts`). Run once, here, in a container with no GPU (the page is drawn by software, SwiftShader), so **read the ratios, not the milliseconds**; kernel numbers are for this machine's CPU.

## 1. What a body costs to mesh (`geometry-cost.ts`)
| body | faces | triangles at 0.02 mm | at 0.2 mm | at 5 mm | edge segments | mesh ms |
|---|---|---|---|---|---|---|
| box | 6 | 12 | 12 | 12 | 12 | 1 to 10 |
| cylinder r 20 | 3 | 396 | 124 | 100 | 399 to 103 | 4 |
| gear 20 teeth (prism) | 82 | 316 | 316 | 316 | 240 | 10 to 17 |
| gear 100 teeth | 402 | 1596 | 1596 | 1596 | 1200 | 63 to 76 |
| gear 400 teeth | 1602 | 6396 | 6396 | 6396 | 4800 | 250 to 360 |
| model_10 (largest body) | 10 | 3278 | 586 | 332 | 566 to 188 | 2 to 19 |

- **A flat-faced body has no coarser mesh by tolerance**: every tolerance gives the same triangles (a face is a face). Only curved faces get lighter (a cylinder 4 times, model_10 about 10 times from 0.02 to 5 mm).
- **Triangles per edge segment is 1.0 to 1.3 for flat or simple bodies, 2 to 6 for curved.** So the body's own edge lines are *not* many times fewer primitives than its surface unless it is curved; for a gear they are about the same count.
- **Meshing time follows the number of faces, not the tolerance** (0.16 ms a face: the 400-tooth gear takes 250 ms to mesh at 5 mm as at 0.02, and 2.6 s to build). A coarse rung by tolerance does not make a many-faced body cheaper to make.

## 2. What it costs to draw (`render-cost.ts`; software GL, 1100 x 720, one body filling about half the screen)
| form | primitives | frame ms | per 1000 primitives |
|---|---|---|---|
| solid lit | 19 880 | 13 | 0.65 |
| solid lit | 199 808 | 30 | 0.15 |
| see-through | 19 880 | 6.8 | 0.34 |
| see-through | 199 808 | 18.7 | 0.09 |
| plain lines (1 px) | 29 891 | 15.3 | 0.51 |
| plain lines | 299 936 | 60.5 | 0.20 |
| fat lines (`Line2`, 2 px) | 29 891 | 63.1 | 2.1 |
| fat lines | 299 936 | 496 | 1.65 |
| 20 bodies stacked, solid lit | 100 000 | 38 | |
| 20 bodies stacked, see-through | 100 000 | 72 | |

- **Plain lines cost about what the same number of triangles cost. Fat lines cost 4 to 8 times plain lines** (about 8 to 11 times a triangle each) and their first upload is the slowest (560 ms at 300 000 segments).
- **See-through is cheaper than solid for one body and about twice solid when 20 bodies overlap** (blending, no depth rejection): the Wireframe look is not a cheap form for a crowded view.
- Upload (first frame) is about 50 to 90 ms for 20 000 to 200 000 triangles; the first frame of 300 000 plain-line segments is 110 ms.

## 3. A second kernel (`kernel-memory.ts`, one Node process)
Node alone 56 MB; one kernel worker idle 206 MB; two 297 MB (about **90 to 150 MB per idle kernel**); a third that built and meshed a 400-tooth gear brought the process to 661 MB (**about 360 MB more for one big body**). A preview worker costs its idle size plus what it holds.

## 4. Reading STEP (`step-read.ts`)
- One body in one file: box 43 ms (15 KB), gear 20 teeth 102 ms (308 KB), gear 100 teeth 286 ms (1.6 MB), gear 400 teeth **3180 ms** (6.5 MB): **about 11 times the time for 4 times the size**; the kernel's meshing after it is 16, 63, 97, 484 ms.
- 2000 small bodies read one at a time and kept: **about 3 ms each, and 30 to 60 MB per 1000 bodies kept** as kernel solids. A million would be 30 GB or more, and 50 minutes to read this way. (A real file read in one call may be cheaper per body; this was not measured, none is available here.)

## What this changes in `dec_render_ladder`
1. **The lines rung is not the cheap rung** by primitive count. Its value is real detail without a filled surface and without the see-through crowding cost. With plain lines it costs about what the surface costs per primitive; with fat lines far more. So: the lines rung uses plain lines (or fat lines only below a budget, a few thousand segments), and it is chosen for *detail*, not for speed. The cheapest rungs are the proxy and a decimated surface.
2. **A coarse surface by tolerance only helps curved faces.** For a body with many flat faces (a gear) a lower rung has to be a *simplified* mesh (decimation, or a proxy), not a looser tolerance. The coarse surface rung is therefore likely needed (it was held back "until measurements show a gap": they show it), made by simplification in a worker with no kernel.
3. **Mesh time follows face count**, so the governor's cost model needs faces as well as triangles, and a coarser rung must not ask the kernel to mesh the body again.
4. **A second kernel worker is affordable on a computer** (about 100 MB idle) and to be reconsidered for a phone.
5. **Phase B is not optional for large assemblies**: bodies cannot all be held as kernel solids (30 to 60 MB per 1000, a million is out of reach), so a large file's bodies must be reduced to proxies and a coarse mesh on reading and the solid dropped, built again on need. That is the question `q_render_ladder_gaps` 1 and 2, now measured as necessary.

## Not measured
Real GPU numbers; draw calls (a body is one mesh and one outline now: with many bodies the call count, not the triangles, may be the limit); a real large STEP assembly; the page's frame time under the real app; mobile memory.

## Addendum (`in_1851`): draw calls, many meshes, a second worker, a large STEP in one call (`prototypes/render-measure/`, same container, software GL)
Measured by a second pass that did not know the first existed; what it adds to the "Not measured" list above:
- **Draw calls (JS, real, hardware-independent):** about 4 microseconds a call with a material per mesh, 1.3 with one shared material: 1000 calls 4 ms, 5000 calls 20 ms, 14 000 calls 54 ms. So to about 2000 bodies the page's cost is small; past that, merge far bodies and share materials.
- **Many small meshes (software):** the same 968k triangles cost 223 ms as 1000 meshes and 24 to 80 ms as one mesh.
- **Fat against plain lines:** 3.5 to 3.9 times at every size (agrees with the 4 to 8 above).
- **Second kernel worker:** +34 MB over the first in one process (the compiled code is shared; the first measure here says 90 to 150 MB idle each: the two differ by how the process was counted); what grows is the model each worker holds.
- **A large STEP in one call (bracket parts of 11 faces):** 1000 parts 7.5 s, 37 MB file, kernel 242 to 631 MB; 5000 parts 39 s, 191 MB, 529 to 1850 MB (about 7 ms and 0.35 MB a part). **Meshing 1000 parts in one call: 5 to 7 s and another 1 GB; 5000 parts in one call fails with "memory access out of bounds" (the wasm heap).** So mesh body by body, never the scene in one call.
