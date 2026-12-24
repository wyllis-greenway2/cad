# render-measure: Phase A step 1 of `dec_render_ladder`

Throwaway measurements (nothing imports this). Run: `cd next && npm ci`, then from here
`node --experimental-strip-types --no-warnings kernel.ts step|read ...`, `two.ts`, and
`NODE_PATH=$(npm root -g) node browser.cjs '<json list of cases>'` (see `page.html` for the cases).

Second pass; the first is `docs/rebuild/render_measurements.md` (its addendum says how they differ).

**Meant to learn:** fat against plain lines, triangle and draw-call limits, a second kernel worker's memory, the first read of a large STEP file.

## What it learned (4 cores, 16 GB, Node 22, headless Chromium on SwiftShader, 1280x720)
**Caveat: there is no GPU here.** Frame times marked "software" are a CPU rasterizer: only the ratios mean anything, and real GPUs are far faster. Numbers marked "JS" (the time the page spends submitting a frame) and the kernel numbers are real.

| Question | Result |
|---|---|
| Fat lines against plain (software, ratio) | 3.5x to 3.9x the frame cost at every size (10k segments 9.8 vs 33 ms; 100k 85 vs 262; 500k 330 vs 1225). A fat segment is 6 triangles, so 500k fat segments is 3M triangles. JS cost is the same (0.2 ms). |
| Triangles (one mesh, software) | about 0.1 ms per 1000 triangles (100k 24 ms, 500k 83, 2M 200). Physical (clear coat) material cost the same as standard here. Upload (building the buffers): 25 ms at 100k, 70 at 500k, 220 to 300 at 2M. |
| Draw calls (JS, real) | about 4 microseconds a call with a material each, 1.3 with a shared material: 1000 calls 4 ms, 5000 calls 20 ms, 14000 calls 54 ms. Sharing the material cuts the JS cost to a third. |
| Many small meshes (software) | the same 968k triangles cost 223 ms as 1000 meshes against 24 to 80 ms as one: per-mesh overhead is large even in software. Merge small far bodies. |
| Second kernel worker memory | the first worker's kernel with 50 meshed parts: +153 MB over the page; the second worker: **+34 MB** (the compiled code is shared; the heap is its own). The cost to plan for is the model each worker holds, not the kernel. Ready in 0.4 s. |
| First read of a large STEP (bracket parts of 11 faces) | 100 parts: 1.1 s, 4 MB file. 1000 parts: 7.5 s, 37 MB, 11 000 faces, kernel memory 242 to 631 MB. 5000 parts: 39 s, 191 MB, memory 529 to 1850 MB. **About 7 ms a part and 0.35 MB of kernel memory a part**, linear; it is one blocking call, no progress and no partial answer. |
| Meshing all of it in one call | 1000 parts: 5 to 7 s, 552k triangles, memory grows 630 to 1650 MB (1 GB for the mesh call alone). **5000 parts: the kernel fails with "memory access out of bounds"** (the wasm heap limit). The mesh tolerance (1 mm, 0.1, 0.01) changed the time and size little for these flat parts. |

## What it means for the design
- Mesh body by body (or in groups), never the whole scene in one call: a single call is a hard wall near 1000 to 2000 parts of this size.
- Budget numbers to start with (to tune on real hardware): the triangle ceiling for a real or phone GPU is unknown, so keep it adaptive as designed; draw calls up to about 2000 are cheap for the page (under 10 ms of JS), so merge by distance past that, and share materials.
- Plain lines for the many, fat lines for the few (selected, hovered): fat costs about 3.7x.
- A second worker is affordable (+34 MB); the preview worker should hold only the bodies being previewed.
- A STEP of thousands of parts needs the reader on a worker with "n of N" feedback, and a proxy rung drawn from the file's bounding boxes before the mesh: the read cannot be made incremental from outside (one call), only measured and reported.
- Not measured: a real GPU, a phone, memory in the page for the meshes (the buffers are 4 bytes a number: 552k triangles is about 13 MB of positions and 7 MB of indices), the preview worker holding a model.

> `next/`, which this prototype imports, was removed from the tree (`in_3382`): to run it again, take `next/` from the branch `archive/next-rebuild`.
