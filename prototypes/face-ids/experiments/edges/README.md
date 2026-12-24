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

## Fix (engine-fixed.mjs): still FAIL, with several silent wrong and partial picks (see "Attack on the fix")
The criterion is unchanged and **still not met**: many edges that still exist answer "ambiguous" or "gone", and reversing a tool's direction moves a rim pick silently (below).

    timeout 590 node run-fixed.mjs oriented 25 1 > out_fixed.txt          # original sweeps (also seed 7)
    timeout 300 node attack-lone-fixed.mjs
    timeout 590 node sweep.mjs base  100 1 > out_sweep_base_seed1.txt     # new sweeps, old rule (also seed 7)
    timeout 590 node sweep.mjs fixed 100 1 > out_sweep_fixed_seed1.txt    # new sweeps, new rule (also seed 7)
    LOOSE=1 timeout 590 node sweep.mjs fixed 100 1 > out_sweep_loose_seed1.txt
    python3 totals.py; timeout 100 node same-result.mjs; timeout 100 node rail-reverse.mjs

### The rule
Every reference stores: the two faces; the faces at the edge's start and at its end, walking face a; the face pieces; which end of which tool seam ("rail") the edge touches; and the steps that existed at the pick.
1. A candidate has the same two faces. One lying on the opposite end of a stored seam is dropped.
2. Accept the one candidate whose start AND end both match. An end also passes if every step that made its faces has been removed from the document.
3. Otherwise, if one piece keeps the start and one keeps the end, walk a shared face from one to the other, across gaps made by other steps than the two faces', and return every piece. No walk, no answer.
4. A single matching end is accepted only if the other end is now made by a step added after the pick.
5. Otherwise "ambiguous", or "gone" when no end matches. Closed loops (no ends) have their own short case: all loops of the pair if there was only one at pick time.

Face pieces only break ties. Seams ("rails") are the lateral edges a prism grows from its profile corners, carried by the kernel's Modified record (extrude only). No positions of result shapes are read.

"Loose" is the first version tried: in 4, any step other than the two faces'. It kept more shortened edges and was silently wrong.

### Original sweeps (seeds 1 and 7 the same)
| | old, sizes | new, sizes | old, structural | new, structural |
|---|---|---|---|---|
| right | 2626 | 2678 | 728 | 710 |
| right: gone | 0 | 0 | 84 | 75 |
| all pieces of a split edge | 0 | 0 | 69 | 48 |
| **silently wrong** | 0 | 0 | 1 | 0 |
| **partial, silent** | 0 | 0 | 2 | 0 |
| false gone | 0 | 0 | 1 | 0 |
| ambiguous, edge unchanged | 52 | 0 | 2 | 4 |
| ambiguous, edge removed | 0 | 0 | 0 | 2 |
| ambiguous, edge cut/extended | 0 | 0 | 11 | 30 |

The new structural column has 29 fewer resolutions: in "slot moved to the x=0 end" the fillet step now stops (its edge was shortened and is "ambiguous"), so that variant is not judged. The old rule got all 29 right there. Without it the old column reads right 711, gone 76, pieces 65.

attack-lone: silently wrong 5 -> 0; 4 right, 1 "ambiguous" that should be gone, 1 unjudged.

### New sweeps with no restriction on topology (sweep.mjs)
Six models (two notches with separate depths, three grooves, slot + hole, cross-drilled bar), 100 "one size changed" and 100 "all sizes random" variants each, 11400 resolutions per cell; the same variants for every rule. Seed 1 / seed 7.

| one size changed | old | new | loose |
|---|---|---|---|
| answered right (incl. gone, all pieces) | 11038 / 11046 | 11017 / 11052 | 11097 / 11125 |
| **silently wrong** | 165 / 149 | 0 / 0 | 0 / 0 |
| **partial, silent** | 1 / 1 | 0 / 0 | 0 / 0 |
| ambiguous (all three kinds) | 196 / 204 | 369 / 340 | 289 / 267 |
| false gone | 0 / 0 | 14 / 8 | 14 / 8 |

| all sizes random | old | new | loose |
|---|---|---|---|
| answered right (incl. gone, all pieces) | 10611 / 10614 | 9748 / 9765 | 10280 / 10267 |
| **silently wrong** | 545 / 549 | 0 / 0 | 1 / 0 |
| **partial, silent** | 6 / 6 | 0 / 0 | 1 / 0 |
| ambiguous (all three kinds) | 237 / 230 | 1609 / 1588 | 1075 / 1086 |
| false gone or cut-edge "gone" | 1 / 1 | 43 / 47 | 43 / 47 |

The new rule answers right less often than the old one in random variants. It trades about 550 silent errors for about 1400 more loud ones.

### Why the criterion cannot be met with this input
`same-result.mjs`: (X) a second notch swallowed by the first, and (Y) the second notch moved off the box, give identical face ids, edge face pairs, edge ends and consumed list (same solid). The picked edge "from notch A to notch B" is gone in X and has run on to the end face in Y. A rule reading only the result and this record must answer the same in both, so it is either silently wrong in one or "ambiguous" in one. This rests on the judge's meaning of "same edge" (same two surfaces between the same two bounding features). Telling them apart would need more history (how the tools relate to each other) or geometry of the inputs.

### The two rims of the cross-drilled bar
Kernel history can tell them apart: the drill has a seam running from one rim to the other, directed along the extrusion (52 ambiguous -> 0). **But it names "the rim at the far end of the drill", not a place.** `rail-reverse.mjs`: the same hole extruded from the other side moves the pick to the other rim, silently. Not fixed. It also gives nothing for a tool face without a seam, or once another cut removes the seam's end.

### Remaining failures and limits
- Silent: tool reversal above, and three more causes found by review (next section). A changed sketch start point or corner order was not tried.
- Loud: an edge that a moved or resized feature shortened, or lengthened by running off the part, is "ambiguous" (most of the counts). False gone when both ends changed.
- Rails: extrude only (not loft, sweep, revolve, push/pull tools, hollow). Not tried: saved files.
- Not tested: removal of steps in random combination with size changes; a second loop appearing on a face pair that had one loop at pick; vertices with more than three faces (ends match on any shared id).
- The new judge was written by the same agent as the rule. It was corrected twice after first runs (arcs too short to sample; slivers and crossing edges counted as overlap). Both corrections apply to every column. It takes its unit "edge" from the engine's `logicalEdges`, like the first judge. No independent review of this fix.
- The rule was shaped while looking at failures of these same models; the models are small box-and-cylinder parts.

## Attack on the fix (independent review)
**FAIL, and "the failures are now loud" does not hold.** The sweeps (base, fixed, loose; seeds 1 and 7) rerun to byte-identical files, `run-fixed.mjs` matches `out_fixed*.txt`, and both lone-lip scripts, `same-result.mjs` and `rail-reverse.mjs` give what is reported. Reading `resolveEdge`, `railMarks`, `walk` and `direction` found no coordinates and nothing tied to the listed cases. The zero silent wrongs in `sweep.mjs` is true only of what it does: size changes, with no step added, removed or reordered.

    timeout 200 node attack2-hand.mjs fixed      # and base; hand-written coordinates, no ids or logicalEdges in the judge
    timeout 500 node attack2-fuzz.mjs fixed 600 1  # then base; also seed 7. Run fixed first (it writes the skip list)
    timeout 590 node attack2-blend.mjs fixed     # and base

### Silent failures of the fixed rule
| case | picked | got | should be | old rule |
|---|---|---|---|---|
| notch A widened over notch B (edge gone) AND a chamfer added on the far corner | top edge 12..24 | "one": 32..38 | gone | same wrong |
| same, with an added end notch instead of the chamfer | top edge 12..24 | "one": 32..34 | gone | same wrong |
| notch B removed and the part sawn in two at x=30..32 | top edge 12..24 | "one": 12..30 only | 12..30 and 32..40 | same partial |
| pattern count 3 -> 2 and the part sawn in two | edge 20..28 | "one": 20..30 only | 20..30 and 32..40 | same partial |
| a mirror step inserted before the groove (box symmetric, identical solid) | either groove lip | "one": the other lip | the same lip | same wrong |

1. **"Shortened: one end" accepts a swallowed edge.** Widening A alone is "ambiguous"; adding any later cut or chamfer that becomes the other end of the leftover turns it into a silent "one". This is the original failing case 1 plus one added step.
2. **A released end returns a partial.** `walk` cannot cross a cut that severs both faces, and the released-end path then returns the single piece.
3. **Walk direction is wrong after a mirror inserted earlier in the history.** `flip` reverses every walk of the body, including faces made after the mirror. Inherited from `engine.mjs`. The same edit makes the middle top edge between the notches a false "gone".

So the unfixed silent causes are these three plus tool reversal, not one.

### Random combined edits (attack2-fuzz.mjs)
Top front edge of the two-notch box, three picked segments, judged by 1D intervals written in the script. Seeds 1 and 7 added. "Move" = both notches moved and resized; "add" = a third notch or a chamfer on the x=W corner. 3600 resolutions per column before leaving out.

| old / fixed | add step only | move only | move + add |
|---|---|---|---|
| right, incl. gone | 3359 / 3106 | 2761 / 2206 | 2039 / 1503 |
| **silently wrong** | 0 / 0 | 408 / 0 | 340 / **44** |
| of which both bounding walls still within the part | 0 / 0 | 169 / 0 | 152 / **36** |
| silent partial | 0 / 0 | 0 / 0 | 104 / 0 |
| ambiguous | 241 / 494 | 430 / 1393 | 514 / 1480 |
| false gone | 0 / 0 | 1 / 1 | 36 / 6 |

- Example of the 44: A 2.08..31.75 swallows B (24.91..26.74) and a chamfer takes the end; the pick between A and B (gone) resolves to 31.75..36.32.
- 189 variants are left out of both columns: **the fixed engine stops the added chamfer step** (its corner reference does not resolve), where the fillet/chamfer would otherwise be built. So the move + add column covers fewer and probably easier variants.
- In 8 of the 44 a bounding notch had been moved past an end of the part; calling those "gone" follows the judge's definition and is more debatable than the 36.

### One added step, nothing moved (attack2-blend.mjs)
Every edge of four models, then one chamfer or fillet (one edge, or a fixed 1-in-11 sample of pairs; 201 variants each) or a hollow (39). Hollow: 1006 / 1006 right for both rules. Chamfer and fillet: no silent wrong for either. The old rule returned every shortened edge; the fixed rule answers "ambiguous" 129 times for each op (118 shortened, 11 removed). The 2 "only some pieces" rows of each rule are judge errors (a slanted chamfer edge at the old edge's end counted as part of it).

Hand cases show the same regression: chamfering or filleting both front corners, or notching both ends, after picking the top front edge is right under the old rule and "ambiguous" under the fix. Ordinary "add a chamfer" edits therefore stop a later fillet that used to build.

### Also checked
- A drill without a seam rail (loft) changed from blind to through: the old rule silently returns both rims; the fix says "ambiguous".
- Not tried: saved files, loft/sweep/revolve edges beyond the case above, sketch element reorder, vertices with more than three faces.
