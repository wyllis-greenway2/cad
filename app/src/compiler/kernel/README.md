# The kernel interface

The app never touches a geometry library. It builds an **operation graph** (JSON) and gets a **result** (plain data) back. Today the kernel is OCCT (`occt/`);
a custom kernel replaces it by providing the same two things and passing `test/kernel-conformance.test.mjs` unchanged (`dec_kernel_hybrid`, `inv_kernel_boundary`).

## What lives where
- `index.ts`: the one place the app gets a kernel from: `{ name, init(options), evaluate(graph, tess) }` (types in `adapter.ts`); `web.ts` adds the browser start (`initKernelWeb`).
- `occt/`: the only code that may import OCCT or replicad. `interpreter.mjs` (graph to solids), `evaluate.mjs` (solids to the result), `oc.mjs` (loader), `web.mjs` (where the browser finds the .wasm). The kernel runs on the main thread today; a worker entry will be added when it matters (large models, phones).
- Outside `compiler/kernel/occt/`, nothing may import `replicad`, `opencascade` or the OCCT files (checked by `tools/check_layers.py`).
  The graph builder (`../graph.ts`), selection and the UI are kernel-agnostic and move to a new kernel unchanged.

## Input: `{ params: {}, ops: [...] }`
Ops run in order; each has `{ id, type, ... }` and may name an earlier op as `target` (a solid) or `profile` (a sketch). A failing op is reported and the ops that depend on it
are skipped (`upstream <id> failed`); independent ops still build. The final body is the last op that produced a solid, or none after a `clear`.

| type | fields | meaning |
|---|---|---|
| `sketch` | `shape` (`rect` w d, `circle` radius, `polygon` points), `at [u, v]`, and `plane` (`XY` `XZ` `YZ`) with `origin`, or `frame { origin, xDir, normal }` | a closed 2D shape on a plane (local u, v in mm) |
| `extrude` | `profile`, `distance`, `target?`, `mode` (`add` or `cut`), `through? { fwd?, back? }` | pull a sketch along the plane's normal; cut removes it from `target`. `through` (a cut only, `dec_feature_through_cut`): for the way the distance points and for the other way of a cut that goes both ways (its figures in `also` carry `back`), 1 = kept through the body as it is now, 2 = judge whether it comes out of the far side; the answer comes back as the op's `through` (bit 1, bit 2) and `reach` |
| `faceExtrude` | `target`, `ref`, `distance`, `through?` | move a flat face along its normal (out adds, in cuts); `through` 1 = a push kept through the body, 2 = say whether it goes through (`dec_feature_through_cut`). `ref.name`: the face's lasting name; the face is then the one of that name as the body has it (`namedRef`), a name the body has lost is an error, and the plane and point are used only when the body keeps no names. `ref.moved` (`in_2992`; the same for `faceExtend`, the pull that carries the next faces on): the op is made before the moves and turns its plane and point were recorded after (the graph's `floatRounds`), so only the name finds the face; a lost name, or a body that keeps no names, is the error "flat face not found" (`compile` then asks again with that step left out, `ahead` of `buildGraph`), and among several bodies the op's body is looked for at the named face's own point |
| `faceTilt` | `target`, `ref`, `axis` (0..2), `angle` (deg) | turn a flat face about a world axis lying in it, through the face's middle |
| `edgeMod` | `target`, `ref { a, b, mid }`, `mode` (`fillet` or `chamfer`), `value` (mm) | round or bevel one line; with `inner` ({ from, ref, t }) the twin of an outer round on the inside of a hollow, its edge and size worked out from the outer edge (`dec_hollow_remakes_rounds`) |
| `cylRadius` | `target`, `ref { kind: "cyl", axis, center, radius, lo, hi }`, `radius` | change the radius of a full round face. Between flat ends square to the axis: a plain ring. Otherwise the faces the wall touches (flat, straight round, cone) are carried on as endless surfaces to the new wall and only the pieces of the ring that lie against the wall are used (`in_2942`, `dec_wall_pull_carries_ends`, provisional); bounded by those faces, not by the body. A face that cannot be carried on: the plain ring and a `note`. Rough (dragged): the body's validity check is left out; whole: checked in the op (`checked`). `ref.name`: the wall's lasting name; the axis (any direction), centre, radius and ends are then read from the face of that name as the body has it (`namedCyl`, `in_2977`), and the numbers are used only when the body has no such name. `ref.moved`: the op is made before the moves and turns its numbers were recorded after (the graph's `floatRounds`), so a name the body has lost is an error and the numbers are never used (`compile` then asks again with that step left out, `ahead` of `buildGraph`; `in_2992`), and among several bodies the op's body is the one that has the named face (`wallOfStep`), not the one at the centre it carries |
| `cylMove` | `target`, `ref` (as above; `ref.dir` for a wall about a tilted axis, as for `cylRadius`), `delta [x, y, z]` | move a whole round wall sideways (the part along its axis is dropped): a post is taken away and made again there, a hole filled and cut again there |
| `cylDraft` | `target`, `ref` (as above), `angle` (deg) | taper a full round face, keeping its low end |
| `transform` | `target`, `mode` (`move` mm, `rotate` deg, `scale` factor), `axis`, `value` | whole body, about the box centre for rotate and scale |
| `cropBox` | `target`, `min`, `max` | keep the part inside a box (for measuring) |
| `clear` | none | delete the body; later ops start a new one |
| `hole` `fillet` `chamfer` `shell` | older query-based forms (`kernel-slice`) | kept for the corpus |

A flat-face `ref` is `{ n, d, point }`: the face's unit normal, its offset (`n . p = d`) and any point on it. A face is found by geometry, never by an id the kernel made up,
so references survive a change of kernel (and they can go stale if earlier steps move the face: `dec_stable_references`: named references are planned).

## Output: `evaluate(graph, tess)`
`{ ops: [{ id, type, error, ms }], finalId, volume, bbox: { min, max }, mesh: { vertices, normals, triangles } | null, faces, edges, vertices, totalMs }`
- `mesh`: Float32Array vertices and normals (xyz), Uint32Array triangle indices.
- `faces`: flat faces `{ start, count, n, d, ... }` and full round faces `{ type: "cyl", axis, center, radius, lo, hi, start, count }`; `start` and `count` are ranges into `mesh.triangles`.
- `edges`: `{ type, pts (flat xyz polyline), a, b, mid }`; `vertices`: `[x, y, z]` corners.
- `projections` (only with `graph.projections`, `dec_feature_project_edges`; `occt/projection.mjs`): for each request `{ id, at, u, v, body? | whole? | faces?, edges? }` (a plane's frame and what to project onto it along its normal: a body's outline by the body's lasting name, or faces and edges by lasting name and by where they were), `{ id, curves, approx, lost?, error? }`. A curve is in the world's numbers, on the plane: `line { a, b }`, `arc { a, m, b }`, `circle { centre, radius }`, `exact { a, m, b, curve }` (an ellipse or a B-spline as `ExactCurve`) or `points { pts }` (an approximation, counted in `approx`). `error` is plain words. A graph with projections is evaluated whole, not in pieces.
- Plain numbers and arrays only: no kernel objects, handles or ids; it survives `structuredClone` (a worker boundary).

## Several bodies, and what an op says back (`in_2997`; seen in scratch replays, no test run)
- **A name says its body.** Each face name the kernel keeps carries the body it is on (`body`, from the body markers; `facenames.mjs` `nameFaces`). In an op made on one body alone (`bodies.worked`) a name whose body is still there is never given to a face of another body that was there before the op. Combined bodies, pieces of a cut and copies are matched by place as before.
- **A local op that says its body (`ofBody`) or names a face written under the old naming** is read on its own body's face at the plane and point it wrote (`namedOnBody`), and with no body said, when the name's body has no face there and another body has one exactly there (`swappedName`).
- **`transform`, a repeat and a reshape with `body`:** the named body is looked up also when one body is left; if that one has another name the op fails with "that body is not there any more" (`bodyGone`). The one body left keeps the first body's name; where it is plainly another body its marker says which (`is`, `bodies.mjs` `oneLeft`) and either name is taken.
- **`apart` on a pull** (`faceExtend`, `faceExtrude`, `cylRadius`): `[{ body, scale }]`, the scales of other bodies by name that the graph stepped the pull over. `run` divides the pull's distance by each one that acts on the pulled body after all (`apartScale`: a scale that names a body scales the whole model when that is the one body left).
- **`past` on an `edgeMod`** (ids of the steps the graph put in front of the round): the op's answer may carry `ranInto`, the ids among them that made a face the round's edge does not touch and that a face the round made is at no distance from (`roundRanInto`). It comes back on the result's op (`ops[].ranInto`); `compile` asks again with the round kept in front of those steps (`held` of `buildGraph`). A face that touches the rounded edge never counts.
- **A `region` op among several bodies** returns the region alone and says whose it is (`alone`); the bodies after it are that body only, so a `transform` that names the body is made on the region.
- **`exportMesh` with `last`** (`ExportQuality`): only what the graph's last op made is an answer; if that op failed, the export fails with its reason, not the last body that could be made.

## Moving to our own kernel
Write `compiler/kernel/<ours>/` with the same `init` and `evaluate`, point `index.ts` at it, and run the conformance suite (`app/test/kernel-conformance.test.mjs`). A hybrid (some ops ours, the rest OCCT)
is one adapter that dispatches per op type. Each op we replace is judged on the same suite plus any new cases we add for it.
