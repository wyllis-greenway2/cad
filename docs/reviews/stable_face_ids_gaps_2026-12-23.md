# Permanent face ids: the gaps, and a fix for each (2026-12-23, `in_3173`)

**The AI's investigation. Nothing here is approved or built in the app.** It follows `stable_face_ids_2026-12-23.md`. Scripts: `prototypes/face-ids/fixes/`. Each fix was attacked by a second agent; its report follows the proposal. Scratch paths named below were not kept, except those six scripts. All runs are on toy models.

| Gap | Fix | State |
|---|---|---|
| Merge then remove jumps to the wrong face | Do not merge faces in the stored solid; treat touching faces of one surface as one for display and picking | Prototype run, confirmed. Hollow and large rounds then fail unless a merged temporary copy is used and split back; that works for fillet, chamfer, inward hollow, **not yet outward hollow**. The reshape unify step must go. Also stops "all pieces" pulling a stranger after a merge and split (run) |
| Sketch attachments named by coordinates | Edge = its two faces, direction, end faces; corner = its faces and their order; relations hold a permanent key that still starts `body/` | Toy prototype, with the skeptic's two mends (always check direction and order, mirror reverses). Projected whole outlines have no source face: no fix known |
| Whole face later split | Means all its pieces | Prototype. Asks when pieces are at different heights. The app's pull takes one face today; a pull moved ahead of a cut (`graph.ts`) needs care |
| Symmetric halves | Tell apart in the cutting tool's own axes, remembering every piece | Prototype, mend run for two breaks. Asks when the tool moves far or to another plane |
| Trim, split, redraw | Pieces record their parent; a redraw with the same ends takes the old id, said and undoable | **Reasoned only** |
| Replaced import | Match old to new once, at replace time, and show what is not identical | The app cannot replace an import today. Matcher run on 250 pairs of flat and cylindrical parts: 19 of 4556 accepted matches wrong; swapped identical holes cannot be detected. Position names (`x_s1:f6`) would move silently: they must be remapped |
| Truly gone | Step stays, shows where the face was, one click to pick again | **Reasoned only.** Building the steps after it is an open question (the steps are a chain) |

Found on the way, today's app: deleting sketch lines also removes every step on them except extrusions (`app/src/interaction/actions.ts:414`), so revolve, loft and sweep steps go too.

## Merged faces: proposal

#### Result
The silent merge jump has a real fix: **do not glue faces in the stored solid**. Gluing them only for display is not enough on its own, because hollow and large rounds fail on unglued solids. Those need a throwaway glued copy, and the result is then split back. Both halves worked in small scripts. Nothing is integrated, the app and repository are untouched, and no project tests or browser were run.

#### RAN: the wrong pick (prototype, `SimplifyResult` off in booleans)

| Case | Glued (today) | Unglued |
|---|---|---|
| Boss made flush, footprint cut away | reference lands on the plate; push/pull gives volume 9152 | "gone"; step stops, 6976 |
| Same, half the footprint cut | whole merged face | the remaining half of the boss area |
| Side-by-side blocks merged, B removed | lands on A | "gone" |
| Merged, then split by a slot, reference to B | "which one?" | B, no question |
| Overlapping pattern copy, its whole area cut | lands on the original | "gone" |
| Edge of B, B removed | jumps to A's edge | "gone" |

Where two originals really overlap, the kernel record gives the shared piece both ids. That is correct, and it disappears with both when cut.

- **Hand cases:** same verdicts except the merge ones. I let the simulated click take the first of two pieces.
- **Random models (250 documents):** no wrong picks. Faces unresolvable with no edit rose from 11 to 23 (of about 6000), edges from 43 to 44. The prototype's neighbour rules see the seam neighbours and are not tuned for that. The checker cannot see the merge bug itself.

#### RAN: what unglued costs in the kernel
Four two-box models, direct on unglued solids:
- Volumes match the glued ones. Push/pull of all pieces and r=1 rounds work.
- **Hollow failed** on the three models with side-by-side split faces. It worked on the flush-boss model.
- **r=4 fillet and chamfer failed** where a 2 mm strip is a separate face, because the round has to cross the seam.
- STEP writes the seams (6 faces become 7 to 14). Gluing a copy at export gives the same face count and file size as today.

Fix, run for fillet r=4 and hollow on three models:
1. Glue a temporary copy (boolean with nothing plus `SimplifyResult`, which keeps a record).
2. Run the operation on it.
3. Split the result back with `BRepAlgoAPI_Splitter`, using the original faces as tools.

All operations succeeded with unchanged volume. Each surviving top piece was attributed to exactly one original by the kernel's record. A face the round fully consumed correctly had none.

The exception is the new inner face of a hollow, which matches no original. REASONED: give it one new compound id, `in(a&b)`, not both `in(a)` and `in(b)`. Removing `a` upstream then asks instead of jumping. The same rule covers any face that cannot be split back.

Not run: split-back for chamfer, curved merged faces, a second operation on a split-back result, and the whole flow inside the engine.

#### Rejected
Keeping glued faces and remembering each original's boundary or neighbours (REASONED). A cut can leave an island of original A with none of A's old edges. Knowing whose area it is requires keeping the dividing lines, which is the unglued solid.

#### READ: what the app would need
- `kernel/occt/booleans.mjs:50,76` merge by default. Turn that off. `interpreter.mjs:2724` already falls back to `simplify: false`, and spirals use it.
- `reshape.mjs:114` uses `UnifySameDomain`, whose record is not callable. Use the boolean-with-nothing route. `interpreter.mjs:91` (mesh import) can stay, since ids are born after it.
- `interpreter.mjs:420` `findFace` returns one face. Push/pull, hollow openings (`:2532`) and sketch-on-face must take the whole flat region.
- `evaluate.mjs` (around `:134-190`) makes one record per flat face. It needs grouping (touching and same surface) as round pieces have, with seam edges hidden.
- `stepout.mjs`: glue a copy before writing.

#### Policy for the owner (REASONED)
- A pick stores the originals in the region clicked, plus the one under the cursor.
- A pick made on a boss while raised means the boss's area. If later flush, a pull moves only that part, unlike today's "the whole merged face moves".
- A pick made after merging means all members. If one is later removed, proceed on the rest and say so, or ask. It never lands on a face that was not picked. Intent within a merged face ("I meant the boss") cannot be known.

#### The other two breaks
- **Circle arc jumps to the other arc (RAN):** reproduced with a notch moved to the other side. Fix: check the stored end faces even when only one candidate exists. It now asks. Hand cases were unchanged. On nudged random models, edge questions rose from 13 to 32 of about 6400, so the rule needs refining. It does not cover two arcs with the same end faces.
- **Tangent chain becomes one face (REASONED, not run):** group only pieces that have the same id **and** the same surface and touch. A chamfer's planes and cones then stay separate. Better still, put each rounded edge's two face ids into the blend id, so the segments are distinct at birth.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids2/merge`:
- `m.mjs`: merge cases; run with `NOGLUE=1`.
- `k.mjs`: kernel costs.
- `r.mjs`: split-back.
- `a.mjs`: arc jump; `ENDCHECK=1` turns the fix on.

## Merged faces: skeptic

**Verdict:** not gluing faces in the stored solid does stop the silent merge jump. The proposal breaks in the reshape remedy, in split-back for hollow, and in the arc fix.

#### Holds (RAN, reproduced)
- **Merge table:** same results, including push/pull stopping at volume 6976.
- **Kernel costs:** unglued hollow and large rounds fail as described. A 2 mm strip also fails an r=2 fillet on its vertical edge, not only r=4.
- **STEP:** face counts match, and gluing at export restores them.
- **Split-back:** works for flat fillet and inward hollow. I also ran chamfer and curved fillet, which pass. A following fillet, cut, or re-glue plus fillet works. A second hollow fails, but it also fails on a plain box.
- **Mapping picked edges to the glued copy:** `Modified(edge)` returns the merged edge for each collinear piece, and the seam reports deleted.
- **Random models:** face questions 11 to 23 and edge questions 43 to 44, with no wrong picks. The checker is blind to the merge bug.

#### Broken
1. **"Use boolean-with-nothing for `reshape.mjs:114`" brings the bug back** (RAN, `v.mjs`, using the engine's `unify` step as a stand-in). With unglued booleans, the flush boss reference is "gone" after the cut. With one unify step before the cut, it lands on the plate (area 544), silently.
   - Smallest mend: drop that unify, or glue only pieces made from the same original face (`went` already records this, `reshape.mjs:100`).

2. **Outward hollow loses the exterior** (RAN, `s.mjs`). On two merged blocks, 6 of 14 faces match no original, including the whole outer top. The originals now lie inside, so splitting against them does nothing.
   - Inner walls have the same limit. On stacked same-radius cylinders, the direct hollow has 7 faces (separate inner walls) and split-back has 6, with one wall belonging to neither original (`u.mjs`).
   - Mend (REASONED, untested): also split with the dividing lines carried along the face normals.

3. **The `in(a&b)` compound id can lose references** (REASONED). If an upstream edit later separates `a` and `b` (say one radius changes), that id is never born, so the reference is "gone".
   - Mend: resolve a compound id to faces holding any member, and ask if there are several.
   - Always use the glued route for hollow and round, never as a fallback after failure. Otherwise ids change with parameter values.

4. **The arc fix still jumps silently** (RAN, `a2.mjs`, `ENDCHECK=1`). Flip the notch but keep the same sketch line as its cutting side (x from 15 to -1). The stored end face matches, and the other arc is returned as "one".
   - No mend from ids alone: both arcs have the same faces on both sides and at both ends.
   - Possible mend (REASONED): store where the arc sat on the source circle's own parameter, and ask if the intervals do not overlap.

5. **"A pick after merging means all members ... never lands on a face not picked"** (RAN state in `t1.mjs`, policy REASONED). Click the 100 mm² flush boss area, which stores {plate, boss}, then raise the boss again. There are now two faces: the 700 mm² plate top and the boss top at another height. The prototype asks. The proposed policy would pull both, although the person clicked only the boss area.
   - Mend: act on all members only while they still form one touching region, otherwise ask. The "one under the cursor" cannot break the tie here, because that spot carries both ids.

6. **Lost edge references are not reported** (RAN). On nudged random models (same topology), edges reported "gone" rise from 4 to 19 when unglued. Without the oriented option it is 2 to 17.
   - Mend: unverified. I did not diagnose these; they need that before adoption.

#### App list is incomplete
- **`findFace`** (READ, `interpreter.mjs:420-438`) picks the smallest box holding the point. On unglued solids, push/pull, hollow openings and sketch-on-face would silently take one piece. The proposal's region rule is required in the same change.
- **Projecting a face into a sketch** (READ, `projection.mjs:319`) reads one kernel face's edges. It would project only a piece, including seam lines. It needs the same region rule, with seams skipped.
- **Drawings** (READ, `drawingview.mjs:125-150`): smooth seams should be hidden by `EncodeRegularity`. Unverified on unglued solids.

#### Unverified
- The tangent-chain grouping rule.
- The arc check's "13 to 32" figure.
- The whole glue, operate and split flow inside the engine, with ids composed through it.
- Splines and tori.
- Speed with many overlapping copies.

No project tests, typecheck or browser were run, and the repository was not modified. Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids2/merge-attack/` (`t1.mjs`, `a2.mjs`, `s.mjs`, `u.mjs`, `v.mjs`).

## Split and symmetric: proposal

**Findings on (A) and (B).** Script and output: `/tmp/claude-0/s/645534369543/scratchpad/ids2/split/tie.mjs` and `out.txt` (copied `engine.mjs` beside them). Repository unchanged. No project tests, typecheck or browser.

#### When can a face be split under a reference? (READ)
The premise is mostly right. Each step works on the body left by the step before it: `compiler/graph.ts` ~625-819 passes `target: prev`, and `interpreter.mjs:326-340` looks the name up there. So a split needs a change earlier in history: insert, edit, sketch or parameter change, reorder, or unsuppress.

Two exceptions:
- **A sketch on a face is looked up when a later step uses it** (`graph.ts:287`, `interpreter.mjs:1236-1262`). A cut added between drawing and extruding splits the face with nothing inserted.
- **A pull can be computed on an earlier body than the one clicked.** It is moved in front of rounds and some cuts (`graph.ts:477-600`). I suspect, but have not checked, that a piece picked after such a cut may not exist there.

**No click point is stored.** `operations.ts:1178-1183` saves `op.origin`, which as far as I traced is a point of the plane, not the click. A name resolves to the face's centre (`facenames.mjs:618`).

#### (A) Face picked whole, later cut in two
No click point is needed. "I picked the whole face" means **all its pieces**.

| Consumer | Rule |
|---|---|
| Sketch on face, mate, measure | Only needs the plane: any piece, if all are coplanar |
| Push/pull | All pieces, if coplanar |
| Hollow opening, round on an edge picked whole | All pieces or edge pieces |

- **RAN:** with a slot inserted before the pull, pulling both pieces by 3 added exactly 36 x 20 x 3 = 2160.
- **RAN:** the prototype's neighbour vote silently picks 1 of 2 pieces after a ring groove. Replace that vote with "all".
- **Cost (READ):** the app's push/pull takes one face (`interpreter.mjs:1627` and nearby). It needs to take several. I did not try this with `faceExtend`, its rounds or through-cuts.
- **Unexpected result:** after a ring groove, the centre island rises too, though the user may now see it as a separate boss.
- **No fix:** if the pieces are at different heights (RAN: z=10 and z=8), nothing records which height was meant. Ask.

#### (B) Symmetric pieces and rims: a tool-frame tie-break works
Store with the reference:
- the cutting step (the drill) and its sketch plane;
- the pick's offset **across the tool axis**, in the tool sketch's own axes, measured from the tool centre;
- its offset **along the axis**, measured from the centre of the face that was split or pierced.

Carry the tool's axes through every later move, turn and mirror as ordinary vectors. No world direction or mirror flag is needed. Accept a candidate only if its direction agrees (cosine above 0.7, an arbitrary threshold). **Check this even when only one candidate is left.** Otherwise ask.

This uses area and length centres, so it breaks the prototype's "no geometry" rule, for ties only.

**RAN, washer top half and cross-drilled bar rim.** The same side was kept under:
- move, turns of 37/90/180/270, turning upside down, and both mirrors;
- resizing the body, changing drill diameter, moving the drill sideways or in height, and reversing its extrude direction.

The prototype's ids alone said "ambiguous" for almost all of these.

**RAN: the prototype as it stands moves silently to the wrong thing.** The skeptic's report does not list these.

| Edit | Ids alone | With tool side |
|---|---|---|
| Picked washer half cut away | Returns the other half | Asks |
| Drill made blind, picked rim gone | Returns the other rim | Asks |
| Drill moved to y=+12 | Returns the piece on the other side of the drill | Asks |

The last one comes from the prototype's cyclic-order rule. Since the veto caught all three, it belongs on every tied pick, not only on "ambiguous" results.

**Where my rule asks or surprises**
- **RAN:** drill re-sketched on another plane (now along Y): asks.
- **RAN:** drill moved far toward one rim: asks, though a person might say "obviously the big piece".
- **RAN:** drill moved past the centre to y=-12: keeps the large piece on the +y side of the drill. I think that is what was meant.
- **REASONED:** "side" belongs to the drill, not the body. Turn only the drill by 180 degrees and the pick goes with it, so someone thinking "the front half" gets the back one.
- **REASONED, a real hole:** re-sketching the drill on the opposite, parallel face could flip its axes and swap sides silently. Store the whole frame and ask whenever the sketch is re-attached.
- **REASONED:** deleting and redrawing the drill gives a new step, so ask.
- **Not tested:** patterned or mirrored copies of the tool, tools that are not circles, and tilted drill axes.
- **REASONED, app risk:** the app must store and carry the sketch frame. If it re-derives the axes from world directions after a turn (as `body.ts` does for face axes), the rule fails.

#### What I would change in the design
1. Picked whole means all pieces. Ask only when they are not coplanar.
2. A picked piece or edge with a tie gets the tool-side record, used as a veto even on a lone survivor.
3. Delete the neighbour vote, and do not let cyclic order decide alone.

What is left to ask about: pieces at different heights, a tool that was replaced or moved to another plane, and a side that no longer has a candidate.

## Split and symmetric: skeptic

**Verdict.** The reported runs reproduce, but the tool-side veto as written silently picks the wrong face and must change. Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids2/split-attack/`: `atk.mjs`, `atk2.mjs`, `mend.mjs`. `tie.mjs` rerun is byte-identical to the reported `out.txt`. Nothing in the repository was modified; no project tests.

#### Claim by claim

| Claim | Verdict |
|---|---|
| A step is resolved on the body just before it | Holds (READ `graph.ts`; `interpreter.mjs:326-340`) |
| A sketch on a face is looked up by the later step that uses it | Holds (READ `graph.ts:287`, `interpreter.mjs:1236-1262`) |
| A pull can run on an earlier body | Holds, and worse than suspected, see 6 |
| No click point is stored | Holds (READ `operations.ts:1180-1182`; `clicked` at :921 only feeds the shown measurement) |
| Washer and rim keep their side through the listed edits | Holds (RAN) |
| Three silent wrong picks by ids alone, each caught by the veto | Holds (RAN) |
| Veto is safe on every tied pick | **Broken**, 1-3 |
| Picked whole means all pieces | **Broken** after a flush merge, 5 |
| Pulling all pieces adds 2160 | Holds (RAN, prototype fuse; app `faceExtend` unverified) |
| Neighbour vote picks 1 of 2 after a ring groove | Holds (RAN) |
| Any piece will do for measure | **Broken** for area (READ `measure.ts:39`); I did not check whether a face measure is ever stored |
| The list of what is left to ask about | **Broken**: it is incomplete |

#### Breaks
1. **Silent wrong face (RAN).** Washer crossed by a large cylindrical cut (r=41, axis 40 above the top). Pick the +y half, then cut it away. The veto **returns the other half**. With no edit at all it asks. Cause: offsets (13.6,-40) and (-13.6,-40) point nearly the same way, so cosine exceeds 0.7.
2. **Silent wrong face (RAN).** A strip cut in three by two holes. Pick the middle, then cut the middle away. It **returns the left piece**: both lie on the same side of the one stored tool.
3. **Zero offset (RAN).** Ring groove, pick the island: offset is (0,0,0), so the cosine is numerical noise. Turn 37/90 and mirror pass; a move by (7.3,-3.1,0.7) or widening the bar asks.
4. **Crash (RAN).** A face split by a fused rib: `toolOf` accepts only `mode:"cut"` and the script throws. REASONED: patterned tools (`s5@(1,0)[...]` ids), push/pull, loft or shell splitters fail the same way. READ: for a line-sketched tool the "tool centre" is really the sketch origin (`sketch[0].c ?? [0,0]`); in my slot tests the ids decided first, so no wrong pick.
5. **"All pieces" pulls a stranger (RAN).** Pick box A's top (x 0..20). Fuse box B flush beside it, then slot inside B. Both pieces carry `s1/end+s2/end`, including x 32..40, which was never A. "All pieces" would raise it with no question. The pieces are coplanar, so the proposed check does not fire.
6. **Pull moved ahead of a cut (REASONED from `graph.ts`, `reach`/`cutsPassed`).** The pull moves before a cut unless the face's name starts with the cut's id. Under permanent ids, a picked half has the same id as the whole face, so on the earlier body it matches the **whole face**: both sides are pulled, with no error. Today's `namedRef` would fail on a missing name and fall back.
7. **False asks (RAN).** An unrelated notch at one end of the picked half, or a second cut splitting it again, both ask.

#### Smallest mends
- **For 1, 2 and 7's notch case:** at pick time store the offset of **every** piece, not just the picked one. Accept a candidate only if its nearest stored record is the picked one, even when that sibling is gone.
  - RAN (`mend.mjs`): breaks 1 and 2 now ask; the large cylinder with no edit resolves correctly; washer with no edit, r=5, y=4 and y=-12 are unchanged.
  - It does **not** fix the notch (still asks).
  - Drill at y=+12 still asks.
  - I did not rerun the move, turn and mirror list; offsets are tool-frame values, so I expect no change.
- **For 3:** if the sibling records are identical, skip the veto and let ids and neighbours decide; if they tie too, ask. Not prototyped. Never take the cosine of a near-zero vector.
- **For 4:** take the splitter from the kernel record (whichever step split the face). If it has no sketch frame, ask. Patterns need a frame per instance.
- **For 5:** a merge must not turn two ids into one plain union. Record on the merged face that it was merged; if a reference reaches pieces of a merged face, ask. **No ids-only fix exists:** after the fuse removes the seam, nothing says which area was A. Separating them would need A's outline as it was, carried along as geometry.
- **For 6:** do not move a pull ahead of a cut when its reference is a piece (the `split` flag); or resolve the face on the listed body first and carry that answer back.

#### Still unsolved after the mends
- Pieces at different heights.
- Identical offsets (concentric pieces) that neighbours cannot separate.
- Flush merges followed by a split.
- Splitters with no frame of their own.
- Turning only the drill moves "side" with the drill (REASONED in the proposal; I agree).
- Not tested: a sketch re-attached to the opposite face, tilted tool axes, non-circular tools in a true tie, and anything in the real app.

## Sketch attachments: proposal

SKETCH ATTACHMENTS: raw findings. Prototype: /tmp/claude-0/s/645534369543/scratchpad/ids2/sketch/proto.mjs (copied engine, app's OCCT wasm). Repo untouched; no tests run. Paths below are under app/src.

**RAN (toy models, not app code)**
An edge is saved as its two faces' ids, plus the engine's walk direction and end faces. A corner is the set of faces meeting there, plus their cyclic order. A circle centre is computed from the found edge.
- Edge, hole rim and corner landed correctly after: move, resize, rotate 37 and 90 degrees, unrelated pocket, and several combined. The coordinate name string was lost in all but the pocket.
- A notch split the front/top edge: two hits on one straight line. A line constraint can use that without asking.
- Two corners with the same three faces: cyclic order picked the right one, also after move, resize and 180-degree turn.
- Corner cut off: "gone". Boss removed, then restored: gone, then found again.
- **Still silent:** pick block B's front/top edge, merge B into A, cut B's footprint away. It reports "one" and lands on A's edge. Both faces had gained ids, so comparing with the ids saved at pick time flags it. That also flags an ordinary merge.

**READ (today)**
- Names are coordinates: `compiler/body.ts:34-37`. `rebindAnchors` (`operation/anchors.ts:297-362`) tries the kernel name, then guesses by likeness. Corners have no kernel name, so they are guessed (reach 3 mm), which can pick a wrong corner silently.
- Projection curves are matched by likeness with **no distance limit** (`operation/projection.ts` `carried`): an old line takes any leftover curve of the same kind. This is a silent jump.
- Revolve axes (`interaction/revolve.ts`, step `ax..dz`) and pivots (`operation/pivot.ts:10`) are plain numbers. They never follow the body and never warn.
- A body edge used as a profile side is rebuilt from the coordinates in its name (`compiler/graph.ts:236-249`), so it can be stale with no message.
- Imported faces are named by index in the file (`facenames.mjs:398`).
- 96 files under `app/test` contain `body/e@` names (822 occurrences).

**DESIGN (reasoned)**
Relations hold a permanent key `b/ref/k7`. A table `scene.refs` says what k7 is:
- face: ids and neighbours
- edge: face ids A and B, end faces, direction
- corner: face ids and order
- centre or midpoint: "of edge k"
- cut-sheet edge or corner: sheet plus face or edge

All records also keep the full id sets seen at pick. The key never changes when ids change, and it has no `@` or comma, which other code parses.

Files:
- `compiler/kernel/occt/facenames.mjs`, `meshdata.mjs`, `pack.mjs`, `evaluate.mjs`, `kernel/adapter.ts`: send face ids per face, edge and vertex by index. Today names are re-matched to edges and flat faces by position (`body.ts` `stableOf`, `edgeKey`).
- New `operation/anchorref.ts`: record type and resolver.
- `compiler/body.ts`: emit a resolved part under its key.
- `operation/anchors.ts`, `commands.ts`: write the record inside the command; no likeness for recorded refs.
- `operation/scene.ts`, `file.ts`: table, new version, conversion.
- `compiler/graph.ts`, `interpreter.mjs`: resolve profile edges against the body before the step.
- `compiler/solve.ts`, `compile.ts`: read ids instead of name strings.
- `operation/projection.ts`, `projection.mjs`: name curves by source edge.
- `operation/pivot.ts`, `interaction/revolve.ts`: optional source record beside the numbers.
- `interaction/tools.ts:1202` (sketch on face), `operation/edgeref.ts`, `modelparts.ts`, `interaction/hard.ts`: stop decoding names.

**Without face ids**
- Sketch points and lines: already have permanent `d/e_…` ids, no change. Pieces whose names embed a body name must be renamed in conversion.
- Kernel seam points (where two half rims join; only two faces): no identity. Stop offering them as corners; offer the centre or "on circle".
- Whole-body outline or silhouette projection: I know no fix, because the hidden-line output as used does not say which face made a curve. Add a distance limit and mark it gone rather than jump. Projecting named faces one by one might work; untested.
- Imported meshes: ids are only file order. If a file can be replaced, a new file could reuse index 7 for another face. Put a content hash in the id so all go "gone", then offer one geometric match for the person to confirm.

**Old files**
Accept both forms. After the kernel answers (replay runs before it, `anchors.ts` `describedCommand` note), find each coordinate name by exact match in the unchanged model and write a record. Step inputs resolve against the body before that step. A name that does not match is already broken: keep it and flag it.

**Anchor gone**
Keep the relation and its record; never delete or rebind by likeness. Set the existing `lapsed` flag (`operation/scene.ts:55`), leave it out of the solve, leave the drawing where it is, show the last position as a ghost, and offer "pick replacement". Because the record stays, undo or restoring the feature reattaches it.

**The "still asks" cases, for sketches (reasoned except where said)**
- Cut in two: no question when the pieces share one line or circle (ran for a line). For midpoint or length, use the outermost ends of the pieces.
- Symmetric corners or edges: orientation settles it (ran for corners). A mirror step must reverse the order; untested for corners.
- Line deleted and redrawn: when the edit is committed, if the new line has the same endpoints, record the old id as an alias. Otherwise it is gone, shown as above.
- Merged face then removed: no full fix while merged faces pool their ids. Flag it. A possible cure is to carry ids on the unmerged shape and merge only for display and picking; untested, and it affects the whole design.
- A corner or edge that truly no longer exists: nothing to attach to. Dormant plus healing is the most that can be done.

## Sketch attachments: skeptic

SKEPTIC RESULT: sketch attachments. The id-based naming works for the listed cases, but it has silent wrong picks and would break app operations. Scripts are in /tmp/claude-0/s/645534369543/scratchpad/ids2/sketch-attack (atk.mjs, atk3.mjs, engine.mend.mjs; atk.mjs runs whichever engine.mjs is there, now the original). Repo untouched; no project tests.

**RAN (toy models)**
- The other agent's proto.mjs reproduces. Holds: move, resize, rotate, pocket, notch split, the two twin corners, corner cut off, boss off and on, merged edge jumping to A. Small slip: coordinate names were not "lost in all but the pocket"; several also survived the notch and corner cases.
- **BROKEN, corner twin.** Pick the notch corner at x=15 and remove that corner with a pocket: it silently lands on x=25. Sliding the notch half off the block does the same. Cause: order is checked only when there are two or more candidates. Mend: always require it. Rerun: "gone".
- **BROKEN, edge with no twin at pick.** Pick a notch's right wall line when it is the only one, then slide the notch to the other end: it silently becomes the left wall. Cause: direction is saved and checked only for split edges. Mend: always. Rerun: it follows the right wall (x=25), then "gone" when that wall leaves the block.
- **BROKEN, mirror.** The corner code ignores the mirror flag. After mirroring, the corner picked at 15 lands on the twin's place, and the reverse. Mend: reverse the order when flipped. Rerun: both correct.
- With the first two mends, proto.mjs output is unchanged.
- Holds: filleting an edge makes that edge and its end corner "gone".
- The "gained ids" flag does nothing when the faces were already merged at pick time: removing either footprint reports "one" with nothing gained. The survivor there was part of the picked edge, so this is arguably right.
- Cut in two, then one piece removed: it follows the remaining piece without a word. Fine for a line constraint; midpoint and length change.

**READ: claims about today**
- Hold: coordinate names (`compiler/body.ts:34-37`); likeness rebind with 3 mm reach for corners (`operation/anchors.ts:297-362`); projection matching with no distance limit (`projection.ts:150-191`); `graph.ts:236` rebuilding from the name.
- 96 test files holds; I count 919 occurrences, not 822.

**BROKEN by reading: the design against the app (under app/src)**
1. **Permanent keys drop the text "body/".** `file.ts:86` `readsBody`, `history.ts:49` and `main.ts:2502` use it to decide whether replay needs the kernel. `materialize.ts:20` tests `@body/`, and `regions.ts:242` tests `body/`. With `b/ref/k7`, a saved file can replay without the body, and derived sides are not recognised. None of these is in the file list. Mend: a prefix such as `b/body/ref/k7`, or a single "is a body ref" helper used everywhere.
2. **Dimension side flips.** `turnedWith` (`anchors.ts:272-286`) flips `side` when an edge now runs the other way, but only runs on a rename; `anchors.ts:328` skips a ref that still exists. With a permanent key it never runs. I ran that a 180-degree turn reverses the edge's direction. So a corner-to-line distance can throw the point to the other side. Mend: compare the direction on every resolve.
3. **A gone part breaks more than relations.** Drawn lines can stand on body corners. `commands.ts:246` refuses a part whose point does not exist, so replay can fail and `file.ts` then refuses the file. A step profile that today is rebuilt from the name (`graph.ts:236`) has no coordinates in a key, so the step errors. Mend: keep the last position in the record and always emit a dormant part under the key.
4. **Reusing `lapsed` changes dimensions.** `commands.ts:488` restores by deleting `locked`, then sets `locked: true` for any relation with a value, so an unlocked measurement comes back driving geometry. Nothing in the app sends `lapseRelations` or restores automatically (only a bubble click, `modal.ts:1442`), so "healing" does not exist yet. Mend: a separate dormant state worked out at each compile and not saved.
5. **Conversion.** Saved commands hold names as they were when written; `rebindAnchors` moves them later at compile (`compile.ts:329`). Matching against the final model would fail for any body edited afterwards. Conversion must happen command by command during replay. A name already rebound by likeness will have that guess frozen.
6. **Also missing from the file list:** `interaction/implied.ts` reads anchor centres, and `solve.ts:359-390` uses anchors, lasting names and the edges ending at a corner.

**Unverified or only reasoned**
- `support()` in proto.mjs fits a circle through three points of any curve, so an ellipse or spline would give a false centre. Refuse non-circles.
- Redrawn-line alias: same endpoints can also be an arc for a line. Require the same kind, plane and sketch.
- Content hash for imports, cyclic order on 4-face corners, dropping seam corners, midpoint from outer ends, carrying ids on the unmerged shape: not tested.

**No fix found**
- Ids alone cannot say which of two pieces a midpoint or length meant after one is removed. Either accept following the survivor and show it, or mark it for checking.
- A merged face that is later removed still needs ids kept unpooled; flagging does not solve it.
- Whole-outline projections have no source face. A distance limit reduces jumps but cannot rule them out.

## Redraw, replaced import, gone: proposal

**Summary.** Trim, split, redraw and file replacement can mostly be solved by deciding once "the new thing is the old thing" and storing that in the history. It cannot be solved for a truly removed thing, or when two candidates look the same. There the step should wait for one pick and destroy nothing.

#### Today (read, not run; paths under app/src)
- Trim makes new ids `e_N.s0/.s1`, deletes the old line and records no parent (operation/trim.ts:60, 100-107).
- A step keeps the old refs, so it fails ("a part of this step is gone", or a loop/corner error; compiler/graph.ts:264, 293-295). I found no command that changes a step's `parts`.
- **Separate fault:** deleting sketch parts also removes every step that uses them unless its type is `extrude` (interaction/actions.ts:411-415). By that code, revolve, loft and sweep go too, although the comment speaks only of move, turn and scale.
- **The app cannot replace an import.** Importing only adds a step (interaction/importfile.ts:98, 187, 200). `setStepParams` could overwrite `data` (operation/commands.ts:495-498), but nothing does it for imports, and a stored `brep` copy would win over new data (compiler/kernel/occt/interpreter.mjs:1365-1368).

#### A. Sketch lines (reasoned, not prototyped)
1. **Trim and split:** each piece records its parent. The same command rewrites the step's figure refs (`parts`, holes, `also`) to the new loop, and the side face answers to the parent id. The face-id prototype already accepts `parent` (prototypes/face-ids/engine.mjs, `elIds`). If the trim leaves no closed loop, the step waits.
2. **Redraw:** remember lines deleted during this sketch edit.
   - Same kind and both ends within snap tolerance: take over the old id, say so, allow undo.
   - Only partly overlapping: ask "Is this the old line?".
   - Otherwise it is new.
   
   This uses position once, when drawing, and stores the answer. It is never re-guessed on rebuild.
3. **Explicit reattach:** a `setStepParts` command, used by the repair click.

#### B. Replaced import (prototype run)
**Set-up:** 250 random pairs of plates (holes, bosses, studs, pockets), 1-2 edits each. Both versions were written to STEP and read back on the app's kernel. Truth came from construction ids. Matching order:
1. identical face;
2. same underlying surface;
3. same type and direction, judged by already matched neighbours;
4. check non-identical matches against neighbours.

| Outcome (4838 old faces) | Faces | Wrong |
|---|---|---|
| Identical | 2972 (61%) | 0 |
| Same surface, trimmed differently | 1076 | 8 |
| Guessed from neighbours | 508 | 11 |
| Asks | 206 | 68 were in fact findable |
| Says gone | 76 | 17 were in fact still there |

- **Silent error rate** if all matches were accepted: 19 of 4556 (0.4%), or 19 of 1584 non-identical ones (1.2%). Thickness changes caused many of them.
- **Trap, a silent error no tolerance fixes:** a row of 5 equal holes shifted by exactly one pitch, or with the first removed, gave 4 "identical" matches that were wrong by construction. The geometry really is identical.
- A whole part moved 20 mm, and an identical re-export, gave no wrong matches.

**How to show doubt** (proposal):
- Match once, at replace time, and store the map in the `replaceImport` command.
- Before committing, preview only the faces that something references.
- Identical faces pass quietly.
- Every other match is listed as "check", old outline beside new face, one click to accept or pick another.
- Also flag a whole family of same-size holes if any member changed. This should catch the row trap (reasoned, not run).
- Fit any move or rotation of the whole file first (reasoned).

**Limits of the test:** only flat and cylindrical faces, axis-aligned; no fillets, freeform, assemblies, edges or bodies; our own kernel wrote both files. Real exports from another CAD program may be much worse. Mesh imports: curved areas are many facets, so I expect only large flat faces to match (reasoned).

#### C. Truly gone (proposal)
- The step stays with all its numbers, marked "needs a pick".
- Save a small outline of each referenced face or edge with the reference, and draw it as a ghost where it was. It is only for showing, never for matching.
- One click on a face replaces the reference. Offer the same fix to other steps that lost the same id.
- Later steps that depend on it show "waits for step N". Independent ones still build.
- Nothing is ever removed automatically, so the delete behaviour above should change.
- A symmetric tie, or a picked whole face later cut in two, also costs one click. No rule can know which one was meant.

The existing decision `dec_broken_and_rolled_back_say_so` says the repair itself and stopping the failure cascade are not done.

#### Other CAD programs (seen only in web search summaries, pages not read)
- Onshape tries to keep references when an import is updated and has a repair view where you pick replacements ([help](https://cad.onshape.com/help/Content/repair.htm), [tech tip](https://www.onshape.com/en/resource-center/tech-tips/tech-tip-how-to-maintain-references-on-updated-imports)). Fetching the tech tip failed; `www.onshape.com` would need to be allowed in the session's network settings.
- SolidWorks re-attaches mates by entity name and can apply one fix to all mates sharing a missing reference ([replace](https://help.solidworks.com/2019/english/SolidWorks/sldworks/HIDD_DVE_REPLACE_COMPS.htm), [global fix](https://help.solidworks.com/2017/English/solidworks/sldworks/t_globally_replace_failed_mate_reference_help.htm)).
- A Fusion forum answer says imported geometry carries no tags, so references cannot be mapped automatically ([thread](https://forums.autodesk.com/t5/fusion-support-forum/strategy-for-fixing-issues-after-replacing-component/m-p/12429080/highlight/true)).

#### Files
No repository files changed; no project tests, typecheck or browser run.
- /tmp/claude-0/s/645534369543/scratchpad/ids2/gone/match.mjs (matcher and traps)
- /tmp/claude-0/s/645534369543/scratchpad/ids2/gone/match2.mjs (with the neighbour check; the table is its 0.6 run)

## Redraw, replaced import, gone: skeptic

**Verdict:** the matcher table reproduces, but the replace design has a serious hole. The app names imported faces by their position number, so swapping the file silently moves references to other faces. The repair and "keep building" parts are also understated.

#### RAN (scripts on the app's kernel; `compile()` in compiler/kernel/occt/interpreter.mjs)
- `match2.mjs`: the table reproduces (2972/0, 1076/8, 508/11, 206/68, 76/17). The row traps also reproduce. **Holds.**
- **Break 1, position names.** Imported faces are named `x_s1:f<index>` (facenames.mjs:397).
  - A plate with one hole was replaced by one with an extra hole. `x_s1:f6` moved from the hole at x=66 to the new hole at x=16.
  - Two bodies exported in the other order: body ids `x_s1` and `x_s1.1` swapped, and `x_s1:f5` moved from one body's top to the other's.
  - A name that exists is taken without complaint (interpreter.mjs:330-334), so nothing asks.
- **Break 2, a second import shifts too.** The index counts across all bodies. Changing only the first file (0 to 2 holes) made the second import's `x_s2:f8` move from its -y face to its -x face.
- **Break 3, "identical faces pass quietly".** New cases, all reported "exact" and wrong by construction:
  - two equal holes swap;
  - a mirrored pair;
  - a hole deleted and another drilled in the same place;
  - a hole moved away with a new one at its old spot.

  The geometry is truly the same, so no matcher can tell. The "flag the family if any member changed" rule never fires for a pure swap or mirror.
- A removed boss with an unrelated boss added elsewhere gave 5 wrong "guess" matches. These are listed as "check", so they are not silent, but the screen would suggest the wrong face.

#### Claims
| Claim | Result |
|---|---|
| Trim makes new ids and records no parent (trim.ts:60, 100-107) | holds (read) |
| A step keeps old refs and fails (graph.ts:264, 293-295) | holds (read) |
| No command changes a step's `parts` | holds (commands.ts has `setStepParams` only; a remove+add batch could do it) |
| Delete removes every non-extrude step using the parts | holds for `st.parts` only (actions.ts:414). Sweep path lines (`params.path`) and later loft sections (`params.also`) are not removed; they are left dangling |
| The app cannot replace an import | holds (only add sites: importfile.ts:98, 200; frozencopy.ts) |
| Stored `brep` wins over new data | holds (interpreter.mjs:1366-1368) |
| Match once and store the map | **broken** as written (breaks 1 and 2) |
| Trim: parent id, rewrite `parts`/holes/`also` | **broken/incomplete** (below) |
| Redraw takes over the old id | **partly broken** (below) |
| `setStepParts` plus one click repairs | **broken** (below) |
| Later dependents wait, independent steps build | **broken** as a description of today (below) |
| Other CAD programs | unverified, I did not search |

#### READ and REASONED breaks
**Trim**
- Extrude faces are named `side:<line id>` (facenames.mjs:680 onwards). The "parent answers" rule exists only in the face-id prototype (engine.mjs:100), not in the app.
- Trimming the middle of a line across a notch leaves both pieces in the loop. That gives two faces both called "parent", and a push/pull would take one of them (reasoned).
- Line ids also live in `params.path` (graph.ts:716), in pattern records, and inside stored face and edge names.
- Mend: rewrite all of these. When two pieces survive, make a ref to the parent face ambiguous, so it asks.

**Redraw**
- "Same kind, same ends" also accepts an arc bulging the other way, and circles have no ends (reasoned).
- Deleting a line has already removed the revolve or sweep, so inheriting the id cannot bring it back.
- Mend: compare a midpoint or centre and radius, and stop cascading removal on delete.

**Repair**
- Edge and face refs are not in `parts` alone. They also sit in `enames`, `ranks`, `sigs`, `eothers`, `fname`, `cax`, the stored normal and point, `faces` and `fbody` (graph.ts:501, 757, 807-819, 834-837).
- Mend: one repair command per step type that rewrites the whole reference.

**"Independent steps still build"**
- The decision record says stopping the cascade is not done, because steps are a chain by design. That is an open question for the owner.
- A failed kernel op makes dependents fail as "upstream failed" (interpreter.mjs `ctx.get`). Failed rounds and chamfers are the exception and are skipped.
- Skipping a failed step and building on is risky: unnamed refs fall back to nearest geometry (interpreter.mjs:451).
- Mend: build past a failure only for steps whose refs all resolve by name, and never by geometry.

#### Smallest mend for replace
1. Give each import its own stored table from face key to name, numbered within that import, not across the whole shape.
2. At replace time, carry matched names to the new faces.
3. Retire unmatched names and never reuse the numbers, so they fail loudly.
4. Map body ids by matched faces, not solid order. Colours, materials and mates keyed by body follow this map.
5. Also remap or invalidate everything that embeds those names: edge names, stored normals and points, and sketches on faces.
6. Coordinate-based body edge refs are not covered by face matching at all.

#### What no fix covers
Swapped or identically placed features cannot be detected from geometry. The only safeguard is to show every referenced face that has a same-size twin, even when it matched "exactly", and let the user confirm. The better route is IDs or names from the source file, if it carries usable ones (not checked).

Scripts are in /tmp/claude-0/s/645534369543/scratchpad/ids2/gone-attack (`names.mjs`, `shift.mjs`, `more.mjs`, `match2.mjs`). No repository files were changed, and no project tests or browser were run.
