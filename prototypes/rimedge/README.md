# Rim edge: each side its own surface, meeting at a corner

Throwaway. `node edge.mjs in.stl out.stl [edge angle = 45] [crisp 1|0]`

**To learn:** can a ragged, rounded edge on a scan be turned into a clean corner by smoothing each side on its own and extending both until they meet, instead of by a new tool?

**How:** the turn of the surface is measured over 2.5 mm; long bands that turn more than the edge angle split the mesh into surfaces; near a band each corner goes onto a sheet fitted to the two nearest surfaces, up to where the two cross; sides of triangles that reach across the line are cut there; the line is evened along itself.

**Learned (on one scanned mug):**
- The rim works, on the brushed mesh and on the raw scan: a clean line, mesh closed. A few small notches remain on the brushed one.
- At 35 and 45 degrees the rim separates the top from the wall; at 60 the band has gaps and nothing happens.
- Run over the whole raw scan it also took the handle joins for edges and damaged them. In the app it has to act only where brushed, and needs a care at joins that this does not have.
- With crisp off it does very little (only tidies beside the band): that half is not worked out.
- Whole mesh at once, seconds per run. A brush would have to work on a patch, on the app's own mesh.
