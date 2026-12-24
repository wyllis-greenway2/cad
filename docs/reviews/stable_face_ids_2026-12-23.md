# Permanent face ids: can names stop being lost? (2026-12-23, `in_3172`)

**The AI's investigation and proposal. Nothing here is approved, and no app code was changed.** It follows `docs/reviews/face_naming_audit_2026-12-23.md` and the open entry `q_kernel_history_names`.

## Answer
**Mostly yes, not "never".** Give each face an id when the step that makes it runs, carry it with the kernel's own record of what each face became, and stop re-finding names by position. The owner asked for this once before (`in_2977`: "Why cant it have a permenant id that doesnt need to lookup based off space"); what was built after it uses the kernel's record only to fill what position matching lost.

What stays, in any scheme: a face picked whole and later cut in two, symmetric halves, a line deleted and redrawn, a replaced import file.

**The design below is not ready as written.** The skeptic found that a face that merges with another and is then removed is reported as found, on the wrong face, with no message (run again and confirmed). The fix proposed: say so or ask when a found face has picked up ids since it was picked. Also open: the coordinate names `b/body/...` that sketches and relations use are not covered by the design.

## For the owner to decide
1. Make the kernel's record the way ids are carried, with no matching by place (this replaces `dec_stable_reference_mechanism`, option C, `in_625`).
2. A face cut in two: ask every time, or choose when the neighbours agree and say so.
3. Convert old files once, with a new file version.

Independent of all this: audit findings 7 (a body is lost) and 44 (a project does not reopen) are separate faults and can be mended now.

## The design

### Short answer

Yes, mostly. Give each face an id when the step creates it, carry it with the kernel's own record of what each face became, and stop re-finding names by position. In a throwaway prototype on our kernel this held every case I built where the information exists. It cannot mean a reference is never lost: faces get deleted or split, and a few cases are symmetric.

The owner asked for this before (recorded with `in_2977`: "Why cant it have a permenant id that doesnt need to lookup based off space"). It reverses the accepted "matching first" choice (`dec_stable_reference_mechanism`, `in_625`), so it needs their approval.

### What I ran, and what I did not

Scripts are in a scratch folder that was not kept (`ids.mjs` is the prototype; `scen.mjs`, `scen2.mjs`, `scen3.mjs` are the cases). The repository is unchanged, and no project tests or browser were run.

| Case | Result |
|---|---|
| Top split by a slot, one piece picked, slot moved to x = 3, 13.9, 14.1, 25 | Stays on the same side every time |
| Whole top picked, slot added later | Reports "ambiguous" |
| Picked piece cut away later | Reports "gone" and does not jump to the sibling |
| Two level faces, body turned by 8 angles | No swaps |
| Push one of two level pocket floors | The other keeps its own id |
| Flush blocks merged, then cut apart | The old reference finds the right piece |
| Pattern count 2 to 4 | Existing ids unchanged |
| Fillet ids after an upstream merge | Unchanged |
| Hollow, including a rounded body | Every face named |
| Full revolve, ring and disk | Flat faces the kernel misses are recovered through shared circles |
| One record deliberately dropped | Loud error |
| 400 holes in one cut | Boolean 735 ms, id carrying 10 ms (100 holes: 216 ms and 3 ms) |

Not prototyped: loft, sweep and chamfer (the earlier kernel probe covered their records), edge reference resolution, matching through a new fillet between neighbours, multi-id references, inward push, and any real app model or saved file.

### The design

#### 1. Birth
An id is (step, role, what it came from), never a count or a place.

| Made by | Id |
|---|---|
| Extrude, revolve, loft, sweep | `s4/side(e12)`, `s4/start`, `s4/end`; a sweep adds the path element |
| Cut or join | No new ids. A pocket wall keeps the id the tool was born with |
| Fillet, chamfer | `s7/blend(r0)`, where `r0` is a key saved in that step's own reference; corners by the faces meeting there |
| Hollow | `s9/in(outer face id)`, `s9/rim(...)` |
| Push/pull | The moved face keeps its id; new walls are `s6/side(neighbour id)` |
| Pattern, mirror | Source id plus instance key: `(i,j)` for a grid, `k` for circular, never a flattened list index |
| Import | Step plus face index in the stored file |

The inputs must be as stable as the ids:
- Use the drawn line, arc or circle id. Use the spline's id, not `line~piece`. For crossing curves use the curve id, not `d/seg@curve@from@to`.
- Trim and split must record the parent line, so new pieces answer to both.
- Gear, text and cam generators must emit meaningful keys (tooth 3, left flank), not `s17`.
- Gear step ids must be saved in the command (audit item 43).
- Build the profile wire from (element, edge) pairs and ask `MakeWire.Edge()` for the edge actually used (run). No matching by midpoint.
- Keep circles as two halves where they are today, with one id on both. Do not change geometry during this work.

#### 2. Carrying
Every kernel operation returns the shape plus, for each output face, which input faces it came from or which birth rule made it. This means:
- `Modified` on **all** arguments of a boolean (today only the first).
- `Generated` as well for fillet and hollow.
- `ModifiedShape` or face index for transforms.
- Unchanged faces recognised with `IsSame`.
- Calling OCCT builders directly where replicad hides them.

A face carries a **set** of ids. A merge unions them. A split copies them to every piece.

Two rules I would not skip:
- **Derive only from the oldest ids in a set.** Deriving from every alias made the set double on each push (2, 4, 8, 16, 32, 64). From the originals it grows by one per push (2 to 7). Found by running it.
- **Helper faces of tool solids get a throwaway id** that is dropped when they merge into a real face. Otherwise a flush construction face adds a false alias to, say, the top face (reasoned, not run).

#### 3. References: split, merge, delete
A reference stores all the picked face's ids, the ids of its neighbours, and, if it was one piece of several, which neighbours only that piece had. Resolution uses no coordinates:

1. No face carries an id: **gone**. Say which step consumed it.
2. One face, and it was picked whole: that face.
3. A piece was picked: the one candidate still touching its distinctive neighbours. None means gone; several means ambiguous.
4. Picked whole and now split: take a piece only if all the distinguishing neighbours point to it. Otherwise ambiguous.

Each consumer declares what it needs:

| Need | Behaviour |
|---|---|
| Just a plane (sketch on face) | Any piece, **only if all are coplanar**; pushing one piece leaves one id at two heights (run) |
| Can act on many (hollow openings, rounding an edge picked whole) | All pieces |
| Exactly one (push/pull, mate, a picked piece) | One, or the step stops and highlights the candidates |

Rule 4 still chooses in some cases. After a ring groove, "the top" resolves to the outer ring, because only it borders the four sides. The owner may prefer that any split asks.

#### 4. Edges and vertices
- An edge is its two face ids. No separate edge history is needed.
- All kernel edge pieces between one face pair that connect where no third face touches are **one** logical edge. This removes seam splits (run).
- Several separate edges between the same pair are told apart by the faces at their ends. In a notch case those end sets differed (run). There is no `#k` rank.
- A vertex is the set of faces meeting at it.
- The same stored-neighbour method resolves both.

#### 5. Bodies, patterns, rotations
- A body is founded by a step and recognised by the faces it holds, not by a marker point.
- A cut into two solids gives both the body id, told apart by their faces. A join keeps both ids and displays the oldest.
- Copies differ by instance key.
- A move, turn or scale changes no id.

#### 6. Determinism and caches
- Ids are a function of the document only: no hash codes, counters or cache state.
- Cache the history map (by face index) next to the shape, not final names. A prism shared by two steps then gets each step's own ids.
- A boolean cache hit returns its record. Today it skips recording.
- The global `lineage` map goes away.
- Transforms and copies preserve face order, so index-parallel ids survive them (kernel probe).

#### 7. Clicking
Each face record sent to the app carries its ids, next to its triangle range; edge records likewise. `evaluate.mjs` already builds one record per face or joined round wall, so a click gives the id directly. `stableOf` in `body.ts` and its nearest-point match are deleted. This removes audit 41, 42 and 47.

#### 8. Loud invariant check
After every step:
- Every face has an id. There is no fallback rank name.
- Ids can only enter through the record or a birth rule.
- Ids that disappear are listed against the step.

In testing sessions also check that each carried face lies on its parent's surface, and that incremental and fresh builds give identical ids. Position verifies there; it never decides.

In the released app, a gap should not destroy work: the step builds, the face is marked unnameable, and the history row says so. The first check cannot catch a swapped or half-reported merge record, which is why the other checks exist.

#### 9. Operations without usable history

| Operation | Rule |
|---|---|
| Full revolve flat faces | Topology: the circles from the profile edge's end vertices |
| Hand-built rounds, `cylRadius`, `faceTilt`, `faceExtend` and the like | Label tool faces at construction; the replacement face takes the replaced face's id |
| `reshape` | Its `went` list already says which face each polygon came from |
| `UnifySameDomain` (history not callable) | Rebuild the wasm to bind it (untested), or merge through a boolean (one simple case verified) |
| STEP, IGES, mesh import | Face index in the stored data |

### Where position would still be used
- Converting old files, once.
- A symmetric tie, only if the owner wants a stored point as a flagged "matched by place" fallback instead of asking.
- A replaced import file: a suggested match that the user confirms.

### Ambiguous in any scheme
- **Symmetric split.** One horizontal drill across a washer gives two top halves with identical neighbours (run).
- **Symmetric edges.** The two rims of a cross-drilled round bar have the same name and no end faces (run).
- **Split after the pick.** If the whole face was chosen, nothing records which half was meant.
- **Delete and redraw.** A new line in the same place is a new thing.
- **A replaced STEP or mesh file** has no ancestry.
- **Changed generated content** (text edited, tooth count, fewer copies): what "letter 3" means is a convention.

### Migration
Saved files replay commands, and face names are recomputed; only references are stored. On first open, run a frozen copy of the old matcher beside the new ids. At each step, resolve the old name to a face and write the new reference (`fname`, `dface`, `enames`, sketch `face`, projection and axis names, constraint anchors). Then bump the file version. Show references the old code resolved by a fallback.

A reference the old code already gets wrong stays wrong, because conversion preserves what the file does today.

### Dependency on OCCT
Ids and birth rules are ours. Carrying them needs a per-face "came from" record from the kernel. That should be part of the kernel interface, with a conformance test, so a later kernel (`dec_kernel_hybrid`) must supply it. `dec_stable_references` says labels do not come from the kernel; this needs the owner's sign-off.

The records were complete on simple shapes, and the earlier probe had no orphans in 429 random booleans. Completeness on real models is unverified.

### Order and cost
One gap breaks the chain for every later step. So build the new namer beside the old one and switch once, not operation by operation in live files.

| Stage | Work | Size |
|---|---|---|
| 0 | Owner decisions below | Small |
| 1 | History interface, id module, invariant check; booleans, transforms, patterns, extrude, push/pull | Medium |
| 2 | Fillet, chamfer, hollow, revolve, loft, sweep through direct builders | Large |
| 3 | References, edges, bodies, click path, "which one?" prompt | Medium to large |
| 4 | Hand-built operations, `reshape`, sketch trim and split, gear and text keys | Large, the riskiest |
| 5 | Converter, comparison on the saved models in a testing session, switch over | Medium |

Running cost looks small for id carrying. I did not measure neighbour or edge-name work.

This does not fix the lost body (audit 7), the file that will not reopen (44), or steps that store only positions, such as fastener holes, revolve axis and mates (section F). Fix 7 and 44 now, independently.

### Decisions for the owner
1. Make the kernel's record the only way ids are carried, with no place matching in the live path.
2. When a face has split: ask every time, or choose automatically when the neighbours agree (my suggestion, and say that it did).
3. Convert old files once, and accept a new file version.

## The skeptic's attack on it

### Skeptic's verdict
Carrying ids from birth is a real improvement, and the prototype's numbers reproduce. But as written it can still move a reference to the wrong face with no message, and it leaves one of the app's position-based naming systems untouched. The honest answer to the owner is "much better, not never". The first break below needs a fix before this is proposed.

### Claims rerun: these hold
- `cases.mjs`: 106 pass, 13 ambiguous, 2 fail (the deliberate switch-offs), 3 notes.
- `fuzz.mjs`: 249 documents, 5863 faces, 14133 edges. Unresolvable with no edit: 11 faces, 43 edges. The remove/insert figures (9110 of 9113 faces; 23275 of 23307 edges) and the nudge figures (70 gone, 21 ambiguous, 1 flagged) match.
- `gaps.mjs`: no face without an id.
- Timing is close to the report (400 holes: kernel 1819 ms, ids 47 ms).
- Twelve successive pushes: ids on one face grow by one per push (13 at the end), as claimed.
- A grep of `engine.mjs` for the usual geometry queries found none.
- History gaps: I found none with a filled equal-radius hole, tangent holes, coincident boxes and cylinders, corner or edge contact, fillets nearly swallowing faces or rolling into a hole or boss, fuzzy 1e-4, or glue on pushes. The radius-10 cases were refused by the kernel. This is small models only.

### Breaks, worst first (run unless marked)
1. **Merge then remove is a silent wrong pick.** A merge unions ids, so a deleted face's id lives on in its merge partner (`a1.mjs`, `a2.mjs`).
   - A boss is picked, its height is edited to flush, then a pocket removes its whole footprint. The ref returns `one` on the plate top around the pocket.
   - A push/pull step on that ref then ran with no error and raised the plate (volume 9152; 6976 if nothing is pushed).
   - The same happens with two bosses made level and one cut away, and with a patterned copy merged with its original and the original half removed. Mirror is the same pattern (reasoned).
   - So "cut away reports gone" is true for a split, not after a merge, and "no silent wrong pick" does not hold.
   - Partial fix I tried: flag a hit that carries an original id the ref did not store. It flagged these cases, and also legitimate merges. It fired once in `cases.mjs` and not in 100 random documents. It does not help refs stored after the merge, or edges.
2. **Edges can jump.** `overlap.mjs` (399 random documents, one tool removed or added) found 6 of 108121 resolved edges with no overlap with the picked edge, all returned as `one`. 4 involve merged ids. One is the other arc of a circle: the face pair had one edge at pick time, so the single remaining candidate was taken without checking its stored end faces.
3. **A tangent chain becomes one face.** Chamfering a rounded-rectangle rim gives 4 planes and 4 cones with one id, and the "logical face" rule makes them one face. Clicking one segment selects all 8, and a sketch on a flat segment would be refused as not coplanar. Grouping needs the same surface or the source edge in the id.
4. **Ids are not unique across bodies.** Subtract with "keep tool" leaves the same ids on the pocket and on the kept tool. A pick on the kept tool's underside resolves `ambiguous` between the two bodies. The app clones kept tools this way (`interpreter.mjs` `combine`). The ref or id needs the body.

### Not covered (read in the code, not run)
- **Body edges, corners and faces that sketches and relations attach to are named by coordinates** (`app/src/compiler/body.ts`: `b/body/e@ax,ay,az~...`). 95 of 144 saved fixtures contain such names (895 `body/e@` occurrences). The design's click path and migration do not replace them. This is the largest gap against "things do not lose names".
- **The app's push/pull is not the prototype's.** `faceExtrude` has through-cuts and prism trimming. `faceExtend` builds the result from slab and half-space intersections, so tool faces need hand labelling.
- Other paths rebuild geometry outside a simple history: `reshape`, `sewBodies` (rebuilds a solid from faces), `chamferBody`, the approximate and region rounds, hollow by shells, imported or mesh bodies with `UnifySameDomain`, revolve, twisted or leaned extrude, and gear and text. The prototype covers a minority of the operations.
- **Import ids are face indices**, which is kernel list order. A kernel upgrade or different healing on read could reassign them with no sign. Store the converted shape, or a check for each index.

### Migration risk (read, not run)
- A saved file is base, command list and cursor (`app/src/operation/file.ts`), replayed on open. References sit inside commands, including undone ones past the cursor.
- Conversion therefore has to resolve at many command states, not once per current step.
- References in failed, suppressed or unreplayable commands cannot be converted. Either the old matcher stays or those are lost. The design says neither.

### Cost
Run-time cost is small for id carrying. The development cost is the risk: the stages rated "Large" hold most of the app's operations. "One gap breaks the chain" also means no partial release until all of them are done.

### Suggested changes to the design
1. State that merges lose identity, and flag or ask when a hit has picked up ids since the pick.
2. Check an edge's stored end faces even when only one candidate exists.
3. Add the body to references.
4. Do not group different surfaces.
5. Add the `b/body/...` coordinate names to scope and staging.
6. Tell the owner plainly that some references will still say "which one?" or "gone", and that without fix 1 some will be wrong without saying so.

Scripts are in `prototypes/face-ids/`. `git status` showed no repository changes, and I ran no project tests or browser. The face overlap check skipped cylinder-wall hits it could not judge (9, not examined).

## The prototype's results

### Proof of concept: ids at birth, carried by the kernel's record

Folder: `prototypes/face-ids/` (`README.md`, `engine.mjs`, `cases.mjs`, `fuzz.mjs`; per-case ids are in `out_cases.txt`). It is scratch only and not wired into the app. No repository file changed, and no project tests or browser were run.

#### Answer to the owner's question
Mostly yes, but the design as written was not enough. With four added rules, the cases (a) to (j) either keep the right face or edge, or say they cannot. No silent wrong pick was seen. It cannot remove "which one did you mean?". All of this is on small models built in the prototype, not real app models.

#### Cases (run)
Each case was built, "clicked" (the harness picks by geometry), stored as JSON, edited upstream, rebuilt from nothing and resolved. `cases.mjs` gives 106 pass, 13 ambiguous, 3 notes and 2 fails. Both fails deliberately switch off an added rule.

| Case | Verdict | Ids printed |
|---|---|---|
| (a) two prongs, one cut away | **Pass.** Face and edge report gone, later steps stop, the other prong is untouched | `{s1/side(u2)}`; split-top version `{s1/end}` plus neighbours `side(s1l1)`, `side(s2l1)` |
| (b) two level bosses or floors, pull one | **Pass**, no swap. A slot added later that splits the pulled boss top is **ambiguous** | `{s2/end}` / `{s3/end}`; floors `{s2/start}` / `{s3/start}` |
| (c) pin in a plate's hole; groove island | **Pass** | plate `{s1/end}`, pin `{s3/end}`; island and ring both `{s1/end}`, told apart by the groove walls |
| (d) L face and square, rotated | **Pass** at 9 angles | both `{s1/end}`, told apart by walls `g1,g2` and `g4,g5` |
| (e) face cut in two, cut moved | A picked piece **passes** at 6 positions. A whole face picked before the cut existed is **ambiguous** | left piece `{s1/end}`, own neighbours `side(s1l3)`, `s2/side(s2l3)` |
| (f) profile gains a corner (sweep) | Corner dragged, or added on another line: **pass**. Added on the picked line: follows the old id silently, or **ambiguous** if the new line records its parent | `{s1/side(p2)}` |
| (g) edge pieces, second notch | **Pass**. **Ambiguous** if the new notch splits the picked piece. A lost piece reports gone | `{s1/side(s1l0)}` with `{s1/end}`, ends `side(s1l1)`, `s2/side(s2l1)` |
| (h) hollow inner rounds | **Pass**, inward and outward | `{s3/in(s2/blend(r0))}`, `{s5/in(s3/side(s3c))}` |
| (i) rotated cone faces | **Pass** | `{s4/blend(c1)}`, then fillet `{s6/blend(f0)}` |
| (j) cut on a lofted face | **Pass**, including two tools on a twisted loft. A slot right round makes the face **ambiguous**; the rim still resolves | `{s1/side(a) + s1/side(b)}` |

Other ambiguous cases seen:
- A washer drilled across leaves two identical halves.
- A line deleted and redrawn is a new thing.
- A merged face that later separates again cannot be assigned.

#### Rules the design was missing (found by running)
1. **Logical faces.** Touching kernel faces with identical ids must count as one face. The app keeps circles as two halves, and without this, clicking half of a round wall is ambiguous.
2. **Look through fillets and chamfers** when reading neighbours. Without it, rounding a piece's own two edges made the piece report "gone" (case e).
3. **Walk direction for edges.** "Same two faces, told apart by end faces" fails on any half-round groove, where both lips match, even with no edit. The boundary direction stored in the B-rep separates them without coordinates. An in-place mirror flips it, so the step must record the mirror. Tested under move, rotate and mirror.
4. **Cyclic neighbour order, or the exact neighbour set,** for face pieces that have no neighbour of their own.

#### Random models (run; 249 documents of boxes and cylinders, 5863 faces, 14133 edges)
Unresolvable with no edit at all:

| | Faces | Edges |
|---|---|---|
| Design as written (plus rules 1 and 2) | 62 (1.1%) | 836 (5.9%) |
| With rules 3 and 4 | 11 (0.2%) | 43 (0.3%) |

With rules 3 and 4, after edits:

| Edit | Faces | Edges |
|---|---|---|
| Unrelated far feature inserted early | all 5852 right | all 14090 right |
| One tool removed or added | 9110 of 9113 right, 3 ambiguous | 23275 of 23307 right, 21 ambiguous, 11 falsely "gone" |
| Tools nudged up to 1 mm, same face ids | all 2090 right | of 4751: 70 gone, 21 ambiguous (neither examined), 1 flagged wrong, which was the checker's mistake |

- The checker can judge remove/add edits only where the identical face or edge still exists, so it cannot see a wrong pick on a face whose shape changed.
- On random bodies, 712 fillet, chamfer, push/pull, hollow, rotate and unify steps left **no face without an id**. The kernel itself refused 87 more, mostly hollows.

#### Timing overhead (run)

| Model | Faces | Kernel | Carrying ids | Adjacency + edge grouping | One reference |
|---|---|---|---|---|---|
| 100 holes | 106 | 379 ms | 11 ms | 12 ms | under 0.1 ms |
| 400 holes | 406 | 1688 ms | 48 ms | 47 ms | under 0.2 ms |
| 100 cut steps | 506 | 3905 ms | 345 ms (9%) | 65 ms | under 0.3 ms |

- Carrying ids is 3 to 10% of kernel time on the larger models. It reaches 40 to 70% on operations that take under 1 ms.
- Adjacency and edge grouping are needed for each body state that a step holds a reference on. A long history with a reference on every step would pay about 65 ms per step at 500 faces (worked out from the table, not run).
- Nothing is optimised, and I did not compare with today's `nameFaces`.

#### Where geometry was used
- **To identify a face or edge: nowhere.** A grep of `engine.mjs` finds no surface, point, box, normal, mass or distance query.
- It is used to build input shapes from the document's coordinates, and in the test harness (simulated click and checker).
- Push/pull takes its direction from the step. The app would read the face normal to perform the pull, not to name anything.
- Two choices still rest on policy. A whole face split by a ring groove resolves to the outer ring by neighbour vote. A fillet or hollow opening picked whole applies to all pieces.
- Unify is done as a boolean with nothing, because the kernel's history object is not callable in this build.

#### Not covered
- Full revolve.
- STEP, IGES and mesh import.
- `reshape` and the hand-built operations.
- Real sketch trim/split records (the parent link was only simulated).
- Gear and text keys.
- Body identity after a body splits in two.
- Push/pull of a two-half wall.
- The app's fuzzy-retry booleans, caches and incremental rebuild.
- Saved-file conversion, and any real app model.
- The app-side click path: case (c) passes only because the prototype returns ids by face.

The reference tests on random models had no fillets, hollows or pushes. I wrote both the engine and the hand cases, so those cases are not an independent check.

## Every operation and where ids would hook in

### Short answer to the owner's question

Yes, for most faces: give each face an id when the builder creates it, and carry the id using the kernel's own record instead of re-finding it by position. It would not remove every problem. Split pieces, operations that rebuild a body by hand, unstable input ids and old saved files each still need their own rule.

This changes what `dec_stable_reference_mechanism` accepted: matching first, kernel history only where matching is not enough. Making history primary is therefore the owner's decision. `q_kernel_history_names` already records approved first steps in this direction.

### How I checked
- **Read:** the operation code in `/home/user/cad/app/src/compiler/kernel/occt/` (`interpreter.mjs`, `booleans.mjs`, `bodies.mjs`, `reshape.mjs`, `facenames.mjs`) and the relevant parts of `app/src/compiler` and `app/src/operation`.
- **Run:** throwaway probes on the app's own kernel build, on boxes and other tiny shapes only. They are in a scratch folder that was not kept (`p.mjs`, `q.mjs`, `o.mjs`, `s.mjs`).
- **Not done:** no tests, no browser, no saved models, no repository changes.

### What the kernel can tell us (run)

| Operation | Result |
|---|---|
| Fuse, cut | `Modified` works for both inputs' faces. The app records only the first input's (`recordLineage(builder,a)`), so tool faces are thrown away. |
| Merge during fuse | Two input faces map to one result face. |
| Split during cut | One face maps to two pieces. The record does not say which piece is "the same" one. |
| Untouched faces | Can keep the same object identity with no `Modified` entry. |
| Prism, loft | `Generated(profile edge)` gives the side face; `FirstShape`/`LastShape` give the caps. Prism and loft were probed this way for loft (builder) and prism (builder). |
| Fillet | `Generated(edge)` gives the round face; `Generated(vertex)` gave a corner patch. The app records only `Modified`. |
| Hollow (thick solid) | `Generated(face)` gives each inner wall; `Modified` covered only the opened face. The app records only `Modified`, so inner walls get no ancestry today. |
| Translate, rotate, mirror, scale | Every face gets a new identity, but face order was preserved, so ids can be carried by index. `clone()` keeps identity. |
| Compound, sewing `makeSolid` of existing faces | Face identity kept. New polygons (as `reshape` makes) keep none. |
| `History()` on booleans and on `UnifySameDomain` | Not callable: the handle type is not bound in this wasm. Booleans do not need it (`Modified` already reflects the simplify step). A standalone unify would need a kernel rebuild or a different approach. |

Replicad's `extrude`, `loft`, `revolve` and `sweep` wrappers hide the builder. Reusing shared edges is not enough as a substitute: it worked for straight extrude, leaning extrude, loft and push/pull, found only 2 of 4 sides on a full revolve, and none on sweep or twisted extrude. Those need direct OCCT builder calls.

### Inventory of operations (read)

| Operations | How the shape is made | Ancestry available for a new id | Difficulty |
|---|---|---|---|
| `extrude` | replicad prism (hidden `MakePrism`), hole cuts, fuses, cuts; `prisms` cache | step id + sketch line id (`side:<id>`), start, end | Low to medium |
| `revolve` | replicad revolve; twist extrude; `twistedSolid` (rebuilds from faces); helix sweep with copies and `fuseMany` (no record) | same, but today only for lines parallel or across the axis | Medium; spirals high |
| `loft`, `sweep` | `ThruSections` (wrapper and direct), `genericSweep` | side of the first section or path profile, caps | Medium |
| `faceExtrude` (push/pull) | prism of a body face, then fuse or cut | (step, source face id, source edge id) | Low to medium |
| `join`, `clear`, `combine`, `cropBox`, `hole` | compound or boolean | input face ids; hole needs step id + tool role | Low |
| `transform`, `pattern` | replicad transforms, then compound or fuse | same id; copies are (source id, copy index) | Low |
| `fillet`, `chamfer`, `edgeMod` (kernel path) | OCCT fillet/chamfer via proxy (`watchRounds`); `lawFillet` | (step, rounded edge id) | Low to medium; `edgeMod` deep-copies first (`ownCopy`), which breaks identity |
| `edgeMod` hand-built paths (`regionRound`, `mixedRound`, `approximateRound`/`curvedRegion`, `together`) | tool solids built from drawings or 24 lofted sections, cut or fused one by one | tool faces must be labelled by hand | High; `together` also restarts from an earlier body |
| `shell` | thick solid, or offset plus cut, or `hollowByShells`, plus half-space cuts | (step, source face id) | Medium; several fallback routes, each needs it |
| `cylRadius`, `cylMove`, `cylDraft`, `faceExtend`, `faceTilt` | remove and rebuild with revolved tools, half-spaces, slabs, fuse/cut | the code knows which face is being changed, so it can hand the id to the replacement | High; `faceExtend` with tangent walls slices and reassembles the body |
| `reshape` | new polygons, sew, `UnifySameDomain` | its `went` list matches by plane | Medium to high (custom mapping, no kernel history) |
| `sewBodies`, `chamferBody`, `toothChamfer`, `chamferEnds` | sewing, lofts and wedges from numbers | gear numbers and step id; no sketch ids | Medium |
| `import`, `importMesh` | STEP/BREP/IGES readers; triangles sewn and unified | none; file face order only | Cannot be ancestry-based |

### Where an "ids travel with the shape" rule must hook in

Call sites are many: a text count gives about 31 `.fuse(`, 40 `.cut(`, 27 `.intersect(`, 23 `.translate(`, 17 `.rotate(` and 69 `.clone()` across `interpreter.mjs`, `reshape.mjs` and `booleans.mjs`. They mostly funnel, so the hook points are about a dozen:

1. The boolean wrapper `made` (plus `fuseMany` and `commonOfFaces`).
2. Fillet and chamfer.
3. Thick solid and `hollowByShells`.
4. The transforms (patch once, like the booleans).
5. Prism.
6. Revolve.
7. Loft.
8. Sweep, including twist and spiral.
9. Sewing.
10. `UnifySameDomain`.
11. The importers.
12. Primitives and tool solids (box, cylinder, sphere, half-space, slab, revolved rings).

On top of those are the hand-built operations above, which need per-operation mapping.

**Caches that must carry ids** or be keyed by them:
- `memo` (step results).
- `prisms` (shared by sketch key, not by step, so it should keep roles rather than final names).
- `booleans` (keyed by shape identity and box; a hit skips `recordLineage`).

`lineage` (a global map capped at 20000 entries) would be replaced. `trackBodies` can use the ids. Downstream (`evaluate.mjs`, piece merging, `projection.mjs`) takes name arrays, so it can stay if the output format stays. Kernel `shell` roles and `clone`-per-lump in `run` also need checking.

### Are the input ids permanent? Not all of them
- **Drawn lines and points:** counter ids stored in commands, so stable across replay and ordinary edits.
- **Trim** (`operation/trim.ts`): deletes the original line or circle and makes new ids for the remaining pieces (read).
- **Crossing pieces** (`operation/regions.ts`): refs are `d/seg@curve@from@to`, so they change when crossings change. That these reach `sides` is my inference.
- **Spline and split arcs:** `sides` uses `line~piece`, a positional index.
- **Generated sketches:** gear outlines (`s17`), text (`s<k>` per contour) and cams are positional.
- **Step ids:** normally fixed in the command. Gear and planetary allocate them with `nextId` while the command is applied, so inserting an earlier step renumbers them (audit item 43, reproduced there, not by me). `setGearCore` also reuses owned step ids by position. The fix is to store the allocated ids in the command.

### Limits of ancestry ids
- **Splits:** pieces of one face still need a tie-break, which is geometric or based on the other ancestor face. The piece can still swap.
- **Merges:** one face has two parents, so references need aliases.
- **Edges:** names made from two face ids improve with them, but several edges between the same pair still need a rank (`#k`).
- **Symmetric faces** from one operation (for example the two halves of a cylinder) need a fixed rule.
- **Unverified:** that the record is complete for fuzzy or glued booleans, failed-and-retried routes, complex rounds or real models. I only probed simple shapes.

### Migrating saved files
- A project file is `{format:"cad-project", version:1, base, commands[], cursor, order}`. Opening replays the commands, and body face names are recomputed rather than saved (`operation/file.ts`, `kernel-replay.ts`).
- References are stored as name strings: `fname`, `fothers`, `dface`, `fbody`, `enames` (";" joined), `eothers`, the sketch-on-face `face` name, projection face and edge names, axis names (`cax`), and possibly ops frozen inside unlinked extrusions. Sketch constraint anchors also keep edge names (from the audit; `anchors.ts` not read). Most have geometric numbers stored beside them.
- Step `parts` are geometric refs (`b/body/f@n,d` and similar), with names as a side channel.
- A new id scheme therefore needs one of two things. Either the old namer stays as an alias resolver (the `also` mechanism), or files are converted on open by running old and new naming side by side and rewriting the strings. Either way the old matcher stays for a transition, and a reference the old matcher already resolved wrongly is carried over wrong.

### Suggested order
1. Make boolean records complete (both inputs) and record `Generated` for fillet and hollow.
2. Carry ids by index through transforms.
3. Tag prism, revolve, loft and sweep faces at the builder.
4. Store the gear step ids in the command, and decide what Trim should pass on.
5. Convert the hand-built operations one at a time, keeping matching as a fallback that is reported when it is used.

## How others do it

### Short answer
**Yes, there is a much more stable way, but no way where a reference is never lost.** Stop putting names back by position. Have each operation say which old face became which new face, and copy the name across. A face can still be deleted, split or merged, and then the program needs a rule or has to ask. I found no source that claims to never lose a reference. That is from a limited search, not a proof that none does.

### What I ran
Throwaway script against our own kernel wasm (`app/vendor/occt/`): a script that was not kept. No project tests, no repository files changed. The script was edited between runs, so the file now holds only the last probe.

Each face carried a set of names, created by what made it (sketch edge, start cap, end cap), then moved along with the kernel's `Modified` / `Generated` record. No plane, box or distance matching. Positions were only printed to check the result.

| Case | Result |
|---|---|
| Extrude of a rectangle | 6 of 6 faces named from sketch edges and caps |
| Slot across the top, at x=13.9 and 14.1 | Both pieces keep the name `end`. No flip to one half |
| Two flush blocks joined | Merged faces carry both old names |
| U block with one prong cut away | The removed piece is reported deleted. No name jumps to another face |
| Fillet, then slot, then 45 degree turn | Every face named; pieces stay under their parent's name |
| 8 pockets and 16 turns | 46 faces, none unnamed, none lost |
| Cylinder with a slot, hollow, chamfer, loft, one cut with two tools | Every face named |
| Full 360 degree revolve | **One gap:** `Generated` returned nothing for the flat ring face. At 180 degrees it returned it |

Not tried: sweep, mirror, repeat/pattern, STEP import, move/delete face, the spiral and gear builders, speed, or any of the app's saved models.

### The design
1. **Name at birth** from what made the face: operation id plus sketch edge id, cap, filleted edge, or pattern instance. No ranks or counts.
2. **Carry by record** through every operation, composed along the chain during each rebuild. A rigid move uses `ModifiedShape`.
3. **A name is a set, not one face.**
   - Split: all pieces answer to the parent. A reference that needs exactly one stores which neighbouring faces it touches. In the slot test the two `end` pieces had different neighbours (`side1` and the slot's right wall, against `side3` and the left wall), the same at x=3, 13.9, 14.1 and 25.
   - Merge: the face answers to all its parents.
   - Delete: the step says so. No fallback to a lookalike.
4. **Edges and corners** are named by the faces that meet there, plus the end faces when two faces meet more than once. This would replace the positional `#k` (audit finding 21). Not tried.
5. **A check after every operation:** every face must be named or explicitly new. An unnamed face is a visible error, so a gap like the revolve one cannot pass silently.

### What it takes
- **Call the OCCT builders ourselves.** replicad hides them for extrude, revolve, loft, sweep, fillet, chamfer, transforms and others. We already do this for booleans (`app/src/compiler/kernel/occt/booleans.mjs`), but record only the first argument, one step back.
- **The bindings are mostly there** (read in `replicad_single.d.ts`): history methods exist on the boolean, prism, revolve, loft, pipe shell, fillet, chamfer, thick solid and transform builders.
- **Two are missing** (run): `ShapeUpgrade_UnifySameDomain.History()` fails as an unbound type (`interpreter.mjs` line 91 uses that class), and `BRepBuilderAPI_Copy` is not bound. Booleans with `SimplifyResult` do report merges. The first needs a kernel rebuild (`tools/kernel-build/`) or another route.
- **Old files** need the current matcher once, to translate saved names. Matches it is unsure of should be shown, not accepted.

### What it does not solve
- Which half the user meant after a split, if the neighbours change or tie. Symmetric cases can tie; I did not build one.
- A sketch edit that deletes an edge and draws a new one gives a new id. Trim and split in the sketcher must preserve ids (not checked).
- Text letters, pattern counts and imported STEP faces need their own ids. A re-imported, changed STEP file has no history at all.
- Steps that never store a name (fastener holes, revolve axis, mates and so on; audit section F) are untouched by this.
- The audit's lost body (7) and file that does not reopen (44) are separate bugs.
- The record can have gaps, as the revolve case shows.

### Against our decisions
- `q_kernel_history_names` (open, not approved) already proposes this direction, but keeps matching as a fallback and numbers split pieces by the record's order. I suggest instead: matching only for migrating old files, and no numbering.
- `dec_stable_references` (accepted) says labels come from the operation's structure, not the kernel. Birth names still do. Carrying them would depend on a record that any replacement kernel (`dec_kernel_hybrid`) must also supply. This needs the owner's approval.

### How others do it
| Source | Technique for us | Split, merge, delete | Rights |
|---|---|---|---|
| [realthunder's algorithm](https://github.com/realthunder/FreeCAD_assembly3/wiki/Topological-Naming-Algorithm), basis of FreeCAD 1.0's mitigation (page read) | Names built from the kernel record; unnamed edges and faces named from their neighbours | Split: index in OCCT's reporting order, still ambiguous. Merge: all sources listed. Delete: link reported invalid; recovery unreliable | Wiki states no license; FreeCAD is LGPL-2.1+ (from memory) |
| [Onshape Standard Library](https://cad.onshape.com/FsDoc/library.html) (search summary) | A reference is a query over creation history; `startTracking` follows descendants | Split results count as created by both the original and the splitting operation. A [forum answer](https://forum.onshape.com/discussion/29565/querying-parts-created-by-boolean-subtraction) unions the original query with the tracking one | Proprietary documentation |
| [SolidWorks tracking IDs](https://help.solidworks.com/2021/English/api/sldworksapiprogguide/OVERVIEW/Tracking_IDs.htm) and [persistent references](https://help.solidworks.com/2020/English/api/sldworksapi/SolidWorks.Interop.sldworks~SolidWorks.Interop.sldworks.IModelDocExtension~GetPersistReference3.html) (search summary) | Both halves inherit the id; a lookup returns ok, invalid, suppressed or deleted | Loss is an explicit, reported state | Proprietary documentation |
| [OCCT OCAF `TNaming_Selector`](https://dev.opencascade.org/doc/refman/html/class_t_naming___selector.html) (search summary) | Stores old and new shape pairs, then solves the selection again | Solving can fail. Not found in the d.ts for the one class I looked for (`TNaming_Builder`) | OCCT: LGPL-2.1 with exception (from memory) |
| [OCCT 8.0 BRepGraph ids](https://dev.opencascade.org/doc/refman/html/struct_b_rep_graph___u_i_d.html) (search summary) | Ids that are not array positions | How they behave through booleans was not established; not in our wasm | Same |
| [Bidarra, Nyirenda, Bronsvoort 2005](https://publications.graphics.tudelft.nl/papers/626) (search summary) | Refer to feature faces, not boundary faces | Argue naming schemes solve only part of the problem | Publisher copyright assumed |
| [Capoyleas, Chen, Hoffmann 1996](https://www.cs.purdue.edu/cgvlab/www/resources/papers/Capoyleas-Computer_aided_design-1996-Generic_naming_in_generative.pdf); Kripac 1997 (not read) | Feature structure, neighbourhood and a face id graph, going by search snippets and my background knowledge | Not established | Publisher copyright assumed |
| [build123d](https://build123d.readthedocs.io/en/latest/topology_selection.html); [CadQuery selectors](https://cadquery.readthedocs.io/en/latest/selectors.html) (search summary) | Keep no names: select by geometry each run | Avoids the problem in code, but a click in our app has to be remembered | Both Apache-2.0 (from memory) |

The session's network blocked `wiki.freecad.org`, `forum.onshape.com`, `help.solidworks.com`, `www.cs.purdue.edu` and `dev.opencascade.org` for direct reading; they would need to be allowed in its network settings. I also did not add these to `docs/sources/README.md`, since I was told not to change repository files.

## What our kernel build reports

## What this OCCT WASM build can tell us about ancestry (subfolder "kernel")

### Bottom line
For faces, the kernel in `app/vendor/occt/` can say where each output face came from in every builder probed, with no rebuild of the wasm. Some builders need a method that is easy to miss, and full revolve needs a small workaround. So names could be built forward from the kernel's record instead of re-found by position.

This does not remove every naming problem:
- When one face splits, both pieces report the same ancestor. A rule of our own has to tell them apart.
- When faces merge, one face has two or more ancestors. A rule has to pick the name or keep both.
- Names must start from something stable (the sketch entity ids), or the history only carries an unstable name faithfully.
- Code of ours that builds bodies without a kernel builder (the polygon rebuild in `reshape.mjs`) needs its own record.

"Verified" below means run by me with throwaway node scripts on small or random shapes, not on the app's models. No project tests or browser were run, and no repository file was changed.

### Results (all verified by run unless marked)
"0 orphans" means every output face had an ancestor.

| Operation | What to ask | Result for faces |
|---|---|---|
| Extrude (`BRepPrimAPI_MakePrism`) | `Generated(profile edge)`, `FirstShape()`, `LastShape()`; `FirstShape(edge)` and `LastShape(edge)` give the cap edges | 0 orphans, one to one for sides and caps |
| Revolve, partial angle | same | 0 orphans |
| Revolve, full 360 | same | **Incomplete**: `Generated(edge)` is empty for edges square to the axis (flat rings and disks). Ring profile: 3 of 6 faces orphaned. Disk case: 1 of 3 |
| Loft (`ThruSections`) | `Generated(edge)` of every section wire, plus caps | 0 orphans. Use this, not `GeneratedFace`, which orphaned 2 of 7 faces on 4-to-5 edge and square-to-circle lofts |
| Sweep (`PipeShell`) | `Generated(profile edge)`, `Generated(spine edge)`, `FirstShape`/`LastShape` after `MakeSolid` | 0 orphans. At corners one profile edge gives 2 or 3 faces; the spine edge tells most apart (round corner patches have only the profile edge) |
| Cut, fuse, common | `Modified(face)` on arguments **and tools**; unchanged faces stay `IsSame` | 429 random booleans, 3202 output faces, **0 orphans**, 0 of 3251 ancestor pairs off the ancestor's surface (vertex check). Same counts with fuzzy value 1e-4 |
| Merge of coplanar faces (`SimplifyResult` inside a boolean) | same calls, already folded into the history | 0 orphans; merged faces list all their ancestors |
| `ShapeUpgrade_UnifySameDomain` on its own | `History()` | **Not callable**: "unbound type handle<BRepTools_History>". `BuilderAlgo.History()` and `Builder()` fail the same way |
| Workaround for that | `BRepAlgoAPI_Fuse` with the shape as argument, an empty compound as tool, then `SimplifyResult`, then `Modified` | Merged 10 faces to 6 with 0 orphans (one simple case). It does not do the BSpline concatenation that `reshape.mjs` asks of unify |
| Fillet, chamfer | `Modified(face)`, `Generated(edge)`, `Generated(vertex)` for corner patches | 0 orphans and exactly one ancestor each. Hand cases, then random: 122 fillets and 116 chamfers on valid results, 3001 faces. A tangent chain reports each face from its own edge, including edges not picked |
| Thick solid | unchanged faces, `Modified`, **and `Generated`** | 0 orphans (76 random valid results, 986 faces). With `Modified` alone, 10 of 11 faces have no `Modified` entry |
| Offset shape | `Generated(face, edge, vertex)` | 0 orphans (box only) |
| Draft | `ModifiedShape(face)` | 6 of 6, order preserved. `Modified()` alone missed 4 of 6 |
| Translate, rotate, mirror, uniform scale | `ModifiedShape(x)`, or just the index | Face, edge and vertex exploration order preserved in every case, both copy flags, and through replicad's clone, translate, mirror and scale |
| Sewing | `ModifiedSubShape` / `Modified` | 6 of 6 mapped; order **not** preserved |
| STEP import | face index | Two reads of the same text give the same order (one small part). `ADVANCED_FACE` names are empty in our writer's output, and foreign names are not readable through bound classes |
| IGES import | not probed | |
| Deep copy | `Transform` with copy = true | Order preserved. `BRepBuilderAPI_Copy` is not bound and not needed |

### Edges and vertices
- Booleans: `Generated(face or edge)` and `SectionEdges()` report new intersection edges. All 8 section edges of a slot cut were in the result.
- In the random run, 5 of 7001 output edges and 25 of 4572 vertices had no ancestor. I did not investigate them.
- A section edge has several ancestors by nature. Deriving an edge's name from its two faces' names is the simpler route (design suggestion, not tested).

### Caveats found
- `IsDeleted` is not reliable. In 7 cases an input face was absent from the result with `IsDeleted` false and `Modified` empty. No output face lay on its surface (one of those results was invalid). Test membership in the result instead.
- Split pieces: rerunning identical inputs gave the same order. I did not test whether the order survives a parameter change, so do not name pieces by order.
- Loft with mismatched sections: the kernel splits edges, so one input edge can give 2 faces.
- Revolve workaround: in the ring case, the orphan face for profile edge i is the one carrying both circles from `Generated(end vertices of i)`. For a disk touching the axis there is only one circle; excluding faces already claimed should settle it (argued, not run).

### Hashes and TShape identity
- `hashCode` is TShape plus location, orientation ignored (read in `tools/kernel-build/wrappers/shape-hasher.cpp`).
- An identical rebuild gives **different** hashes. A translate with location only keeps `IsPartner` but changes `IsSame` and the hash. Replicad's translate, mirror and scale change the hash.
- I saw no reuse of a freed shape's hash in 12000 tries, but it derives from a pointer, so that is not guaranteed.
- So it is usable as a lookup key within one operation while the shapes are alive. It is not a persistent name.

### How the app uses this today (read)
- `booleans.mjs` `recordLineage(builder, a)` records only the first argument's faces. Tool faces (the walls of a cut) get no record.
- It asks only `Modified`. For thick solid (`interpreter.mjs` near line 3153) the `Generated` faces are never asked for.
- `fuseMany` records nothing.
- The record is keyed by `hashCode`.
- Replicad builds prism, revolve, loft and sweep internally and returns only the shape. Using their history means calling OCCT directly or wrapping the builder, as `watchRounds` already does for fillets.

### Adding missing bindings
- Nothing above requires it. To get `History()`, add `- symbol: BRepTools_History` to `tools/kernel-build/custom_build_single.yml` and run `tools/kernel-build/build.sh`. That needs Docker, access to `ghcr.io`, and about 8 GB of free memory (or `LOW_MEM=1`).
- Whether that alone binds the handle type is untested.
- Foreign STEP face names would likely need `Transfer_TransientProcess`, `XSControl_TransferReader` and `StepRepr_RepresentationItem`, or `STEPCAFControl_Reader`. All are absent now, and this is also untested.

Scripts are in a scratch folder that was not kept (`lib.mjs`, `sweeps.mjs`, `rev.mjs`, `loft2.mjs`, `bool.mjs`, `fuzz.mjs`, `fuzz2.mjs`, `mod.mjs`, `fz3.mjs`, `xf.mjs`).
