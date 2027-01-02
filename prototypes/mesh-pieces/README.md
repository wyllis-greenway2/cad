# mesh-pieces: taking a mesh apart for Mesh to CAD

**Meant to learn:** can a mesh that no one builder explains be split into pieces each builder reads, without knowing what the object is?

**Learned (first step, one real scan, a mug):** the consensus outline round the turning axis is a clean body even with a handle on it; the triangles standing off it are the handle alone; its path and
section come out of the level lines of the distance between its two joins. Greedy arcs along noisy points swing from side to side: pairs of arcs with directions taken from the points do not.
The code now lives in `app/src/meshcad/compiler/pieces.ts`.

`node build.ts MESH.json` (`{v, t}`) reads a mesh and builds the result in the real kernel (no scan is kept here: they are the person's).
