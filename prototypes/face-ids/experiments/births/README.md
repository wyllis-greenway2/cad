# Experiment 2: missing ids at birth (loft, fillet, pushed face)

Throwaway. **Meant to learn:** can every face these three make get a lasting id from kernel history, on the app's own build paths, and keep it through edits?
**Pass criterion (fixed before):** every face has a lasting id (none numbered by list order) and keeps it after edits to sizes and sections.

**Run:** `timeout 500 node run.mjs` (output `out.txt`); one group: `node run.mjs F`; negative control `SABOTAGE=1 node run.mjs` (output `out_control.txt`);
`timeout 60 node probe_loft.mjs` (what the loft builder reports).
Files: `namer.mjs` (birth rules, no geometry), `cases.mjs` (app-format graphs), `run.mjs` (runs them through the app's `compile`, plus the geometric oracle).
No app file edited; the builders are watched by replacing their constructors on the `oc` object at run time.

**Oracle:** place of each face from its normal (compass, top, bottom, plus a zone). Ids must label the same place in every variant; where ids carry sketch side names, the name must match the place.
Negative control (side names shifted by one): 679 claim errors, 15 of 46 pass.

## Why the trial had faces with no id
- Loft: nothing records `BRepOffsetAPI_ThruSections` (library `loftWith`, `matchedLoft`, `limitedLoft`).
- Fillet/chamfer: the app's `watchRounds` records `Modified` only; a blend face is `Generated` from an edge or vertex. Region rounds build their tools by prism or revolve, unrecorded.
- Pushed face: `basicFaceExtrusion` drops its `BRepPrimAPI_MakePrism` builder; the end cap never takes over the old face's id. `faceExtend` builds a slab, likewise.

## Birth rules
| Face | Id | History used |
|---|---|---|
| loft side (2 sections, or smooth) | `L:side(<side of first section>)` | `Generated(section edge)` |
| loft side, ruled, 3+ sections | `L:side(<side j>><side j+1>)` | `GeneratedFace(edge of section j)` (`Generated` lists the whole column) |
| loft caps, hole loft | `L:start`, `L:end`, `L:hole0:side(..)` | `FirstShape`, `LastShape` |
| round, bevel | `F:round(<ids of the edge's two faces>)`; if two faces share several edges, `@<ids of the end faces>` | `Generated(edge)` |
| corner patch | `F:corner(<ids at the vertex>)` | `Generated(vertex)` |
| push/pull wall / end | `P:side(<ids across the edge>)` / the pushed face's own ids | `Generated(edge)`, `LastShape` |
| region round (prism or revolve tool) | `F:round(..)` | `Generated` of the arc in the fixed tool profile. **Needs the app to say which edge each tool is for (emulated)** |
| faceExtend new face | the replaced face's ids | slab cap. **Needs the app to say which face (emulated)** |

An id derived from another id on the same face is dropped. A circle held as two halves has one id on both.

## Results: 46 cases, 43 pass, 1310 faces counted over all variants, 0 without id
| Fails | What |
|---|---|
| N2 rod with a flat, both upright edges filleted | two different rounds get the same id (same two faces, same end faces): ambiguous, 4 faces over 2 variants |
| L12 ruled loft, a middle section added | 4 ids gone, 8 new (ids name the section pair). Not silent. Smooth loft keeps them (L13) |
| L10 loft 4 sides to 5 without matching | kernel splits edges, 16 faces share ids, 1 id changes place. The app refuses or pre-splits such sketches (`graph.ts`), so this was forced |

No id moved to another face in any other case.

## Not covered
- `mixedRound`, `approximateRound`, `withNeighbours`, `together`, rim sizes varying round a circle, the concave-tip rim profile, regions whose tools are clipped by faces (beyond boxes).
- `faceExtend` only on boxes and a chamfered top; no round neighbours. Sweep, revolve, hollow, cylRadius, sewn gear bodies: not in scope.
- Sketch sides with an empty name (`graph.ts` writes `""` for a side with no line) and `rect`-shape sketches with no `sides`.
- Edge order of a section wire is taken from `TopExp` (no `BRepTools_WireExplorer` in this build); checked only by the oracle's names.
- The `@ends` rule depends on whether a twin edge exists: an upstream edit that creates one would rename a round's id. Not run.
- Oracle is coarse: 447 faces are in cases without the name-vs-place check (consistency only); 22 share a place label with another face (L10, N1). Shapes are box-like.
- Resolving references, merges after booleans, save/load: not tested. No project test, check, browser or dev server run.

## Attack (second agent)
Run: `timeout 550 node attack-run.mjs` (output `attack-out.txt`). `namer.mjs` unchanged. 30 reported builds, all build, 0 faces without an id.

**Reproduced:** `run.mjs` output identical (46 cases, 43 pass, 1310 faces); sabotage run 15 pass, 679 claim errors. The namer asks no geometry and the oracle reads only normals and centres. The two emulated app reports in `run.mjs` do match by position (endpoints, normal + offset), in the harness, as said above.

**New failures**
| Case | What |
|---|---|
| A10 pull the notched top of a loft | two separate walls both `P:side(L:side(a.S))`. The push-wall rule has no twin handling: a pushed face with two edges against one neighbour gives two faces one id. (On an upright box, A1/A2, the walls merge into the old faces, which hid this.) |
| A6 extrude with a sibling figure (`op.also`, an app path) | 12 faces in 6 pairs with the same id (both boxes are `B:side(k.*)`, `B:start`, `B:end`): the sibling's faces get the first figure's names. Silent in the namer. Cause: figures are told apart by counting prisms (`prisms++ % all.length`, build-order numbering, with `all` not including `also`). Anything filleted or pushed from these inherits the clash. |
| A3 a pocket grows until it notches a filleted edge (size edit only) | the round is renamed `F:round(B:end\|B:side(k.S))` -> `...@B:side(k.W)\|S:side(s.W)`: a stored reference is lost. This is the case the README said was not run. It breaks "keeps it after edits to sizes". |

**Held up:** clockwise sketches and mixed winding in lofts (A4, A5, names match places); `faceExtend` and `faceExtrude` next to filleted uprights (A7, A8); region rounds on four edges with names checked against places (A12); radius sweeps through the kernel-to-region change (A13, A14; at r = half depth two rounds become one face carrying both ids, which is a real merge); rebuild with warm caches and reused prism/loft solids (W1-W4).

**Corrections:** "none numbered by list order" is not fully true: extrude figures are told apart by build order (A6), and sketch side names are assigned by the wire's edge index. The pull-wall rule does not always give one face one id (A10).

**Verdict that survives: PARTIAL** (criterion not met). Not covered by the attack: save/load, reference resolution, `mixedRound`/`approximateRound`, sweep/revolve; the 447 faces without a name-vs-place check were only partly probed (A12).
