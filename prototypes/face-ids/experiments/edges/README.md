# Experiment 1: edge ids from the faces that meet there

**Meant to learn:** with face ids carried by real kernel history, can an edge id made from them (face pair, end faces, walk direction, which piece of a split face) survive size, position and structure edits?

**Pass criterion (fixed before the run):** every edge that still exists keeps its id, including several edges shared by one face pair; removed edges report gone; zero silently wrong picks.

**Learned: FAIL.**

## How to run
    timeout 590 node run.mjs oriented 25 1 > out_oriented.txt        # end faces + walk direction + face pieces
    timeout 590 node run.mjs oriented 25 7 > out_oriented_seed7.txt
    timeout 590 node run.mjs plain 25 1 > out_plain.txt              # design as written (no walk direction)

`run.mjs` reuses `../../engine.mjs` unchanged (face ids from kernel history; `pickEdge` / `resolveEdge`). `oracle.mjs` is the judge: it compares edge curves in space through a map of where each old place went, and reads no id or face. The app's `permid.mjs` was not used.

## What was run
Five models: box with slot, hole and fillet; box with two notches (top and front share 3 edges); half-round groove; ring groove; cross-drilled round bar. 103 base edges. Every base edge is referenced once; the reference is resolved in 25 random size/position rebuilds per model plus the unedited one, and in 34 structural edits (898 resolutions; an earlier version of this file said 37).

## Results (edge resolutions)
| Oriented (seeds 1 and 7 gave the same counts) | sizes/positions | structural |
|---|---|---|
| right | 2626 | 728 |
| removed, said gone | 0 | 84 |
| edge split/merged/shortened, all its pieces returned | 0 | 69 |
| edge split/shortened, "ambiguous" | 0 | 11 |
| **silently wrong** | **0** | **1** |
| **only some pieces of a split edge, no message** | 0 | **2** |
| false "gone" (edge unchanged) | 0 | 1 |
| "ambiguous" (edge unchanged) | 52 | 2 |

Design as written (no walk direction): silently wrong 2, partial 2, unchanged but ambiguous 112 (104 in sizes, 8 structural), false gone 0.

## Failing cases (oriented)
1. **Silent wrong.** Top front edge of the 40 wide box, between notch A (x 8..12) and notch B (24..29): 12..24. Widen A to 8..32 so the edge is gone. It resolves to the edge at x 32..40, status "one". The stored distinctive end faces were A's and B's walls; sharing just one of them (A's) was enough.
2. **Silent partial (2).** Half groove at x 16..24, edge of the top face right of it (x 24..40). Add a second groove at 31..35: only 35..40 is returned, 24..31 is dropped with no message.
3. **False gone (1).** Same edit: the untouched groove lip at x=24 reports gone. Cause not examined.
4. **Ambiguous with no edit at all.** The two rims of the cross-drilled bar: same face pair, no end faces, same walk. 2 of 4 edges, in every rebuild. No reference to either rim works.

Loud but not resolved: a new notch or slot splitting a picked edge of an already split face gives "ambiguous" with nothing offered.

## Limits
- "All pieces" is counted as keeping the id (a choice about what a split edge means); for a merged or lengthened edge the longer edge is accepted.
- The oracle and its space maps were written by the same agent as the run, and were corrected after early runs showed oracle errors (removed points drawing false segments, fillet not held fixed, tangent touch read as overlap, coarse sampling of full circles). The criterion was not changed.
- Sweeps keep the topology (features do not cross). Small models only. Not covered: chamfer, hollow, push/pull, loft, sweep, revolve, sketch edits, repeats, body split, saved files, references held by a later step other than the one fillet, vertices.
- The one fillet uses one picked edge; filleting a slot or hole edge was not tried.

## Attack (independent review)
**The FAIL stands, and is worse than reported.** The three runs above were repeated: same output (the saved files only add an "exit 0" line). `engine.mjs` asks no geometry of a result, so no position matching was found. The oracle reads no ids, but it does take its unit of "edge" from the engine's `logicalEdges` (which groups by id), so it is not wholly independent of the naming code.

    timeout 300 node attack-lone.mjs     # expectations hand-written as coordinates, judged on raw result curves

Six further cases, oriented mode: **5 silently wrong**, 1 not judged (two notches swap order: "ambiguous").

| case | picked | result |
|---|---|---|
| groove at x=2 (one lip, x=6) moved to x=38 | lip x=6, now off the box | "one": the other lip, x=34 |
| groove at x=38 (one lip, x=34) moved to x=2 | lip x=34 | "one": the other lip, x=6 |
| groove at x=2 moved to x=20 | lip x=6, now x=24 | "many": x=24 and the new lip x=16 |
| groove at x=38, box widened 40 to 60 | lip x=34 | "many": x=34 and the new lip x=42 |
| second notch (24..29) widened to 2..29 | top edge 12..24, now gone | "one": the edge 0..2 |

In the four groove cases a fillet step holding the reference builds with no error.

**Cause of the first four:** a reference to a pair of faces that had only one edge when picked stores only the pair (`split=false`): no end faces, no walk direction. Whatever edges the pair has later are returned. The five models above had no such case changing its number of edges this way. Storing direction and ends for every reference might fix some of these; not tried.

**Correction:** "no wrong picks in the size/position rebuilds" holds only because those sweeps were built never to change topology. A plain size change (box width, fourth row) gives a silently wrong pick.
