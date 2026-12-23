# Names that last: the problems left unsolved, third round (2026-12-23, `in_3197`)

**The AI's investigation. Nothing is approved or built in the app.** It follows `stable_face_ids_gaps_2026-12-23.md`. Each idea was tried in throwaway scripts (not kept) and, but for the last, attacked by a second agent. Scratch paths below no longer need exist.

| Problem | What came of it |
|---|---|
| Merged faces without unmerging (hidden copy of each original face) | Right on 600 random box runs; geometry unchanged. Hollow must take its faces from the kernel record (by overlap it jumped to another wall); tilt, radius, move-face, draft and reshape must report old to new; copies need the instance in the id; edges need the same clipping, not built |
| Projected outlines | Every curve can carry its face or edge. The key "face and side" still swaps when turned over and needs a stored axis |
| Replaced import | No matcher is safe without asking: show every referenced face once unless the solid is identical |
| Redraw with the same ends | Works with the old id. Trim rewrite can silently build the wrong solid: rewrite only when every side has exactly one heir |
| Re-pick | Works in simple cases; must offer only what exists before the step; a new outline needs its own screen |
| Split, pieces at different heights | Follow the piece not pushed since the pick: a convention, to be said on screen |
| Hollow rim faces, sliver extra ids | Named; 24 false ids to 0 on flat random cases |

**Faults confirmed in today's app:** deleting a profile line removes the revolve (run), and by reading loft and sweep (`app/src/interaction/actions.ts:414`).

## Hidden copy of each face: proposal

**Verdict:** shadow faces work for faces in every merge case I ran, and they leave the solid exactly as today. They could replace the unmerged-solid proposal for faces. They do not yet cover edges.

**The rule that worked**
- The kernel record says which input faces became each result face.
- If a result face has several sources, take `common(each source sheet, result face)` and drop any id with no area.
- Sheets are recomputed at each rebuild, not saved.

**RAN (toy shapes, my own small scripts, not the app's engine)**
| Case | Result |
|---|---|
| Merge, then B removed | B "gone", no jump to A |
| Half of B removed | B found, but it resolves to the whole merged face |
| Split on the seam, inside B, or across both | Correct pieces; B in two pieces gives two hits (ask) |
| Level bosses, one removed | Removed one "gone" |
| Pull merged face, then remove B; pull only B's sheet | Both correct; "pull only the boss" becomes possible |
| Second merge, remove B, refill | B stays gone |
| Fillet and chamfer on an end edge and along both | Correct; a 1 mm B eaten by r=2 is "gone" |
| Stacked cylinders (curved merged wall) | Lower removed gives "gone"; lengthwise split correct |
| Closed hollow, inward and outward: blocks, L, stacked cylinders | Every wall face got an id; after cutting B away no B id survived |
| Half-round or side cylinder overlapping the box | B ids survive on the overlap, which really is B's face too |
| Side cylinder, inward hollow | Failed in my harness (`UnCompatibleShapes`); I did not try the app's retry routes |

Hollow sheets were the originals plus copies offset by plus and minus the wall (`PerformBySimple`).

**Where it fails or needs care**
1. **Edges.** After cutting a notch from B's front top corner, both faces still list B, but the remaining 10 mm edge between them lies wholly in A's sheets. Face ids alone would jump silently. Edges need the same clipping against sheets. I checked that one edge only; nothing is built.
2. **Outward hollow leaves bands no sheet covers** (corners and mitres): 304 of 1704 mm² on the blocks. Inward L: 6 mm². A piece left only in a band has no id, so it reports "gone", not wrong.
3. **A partly covered face must stay clipped, even with one id.** My first version skipped this and B survived on an A strip after a hollow.
4. **Overlapping level blocks:** cutting B's own part still finds B on the shared area. Arguably correct.
5. REASONED: matching hollow sheets by overlap, without the kernel record, could pick an unrelated coplanar wall (a slot as wide as the wall). A real version should restrict candidates by `Generated` and use the correct offset sign.
6. REASONED: a `common` that fails and returns nothing would look like "gone". Outside hollow, check that the sheets cover the face, and stop loudly if not.

**Which operations carry sheets**
- **Exact, run:** union, cut, fillet and chamfer trim, push/pull.
- **Exact, reasoned:** move, rotate, mirror, pattern, uniform scale.
- **Hollow:** exact surfaces for planes and cylinders (run). Cones and spheres should be the same (not run). Bands stay unattributed.
- **Cannot, or untested:** draft/taper, non-uniform stretch, healing or refitting that changes a surface, coincident freeform surfaces. A replaced import has nothing to carry.

**Speed (RAN, milliseconds)**
| Case | Boolean | Sheets |
|---|---|---|
| 100 holes, no merge | 700 | 1 |
| 100 holes, top merged from 2 | 790 | 189 |
| 400 holes, no merge | 835 | 2 |
| 400 holes, top merged from 2 | 817 | 233 |
| One more hole on that body | 149 | 176 |
| 400 tiles merged into one face | 1354 | 678 |
| Then 400 holes in that face, one combined common | 798 | 2172 |

For the last row, one common per sheet would be about 14 s (extrapolated from 20 sheets), so batch them. The first six rows use one common per id.

**Not covered:** edge and vertex references in general, sketches' coordinate names, a face cut in two, symmetric halves, redrawn lines. Also not run: hollow with openings, a second hollow, hollow after push/pull, lofted or sweep faces, and integration with the app or `engine.mjs`.

**READ:** the app already uses other outward-hollow routes (`app/src/compiler/kernel/occt/interpreter.mjs:2576-2589`, `:2618`). Overlap matching does not depend on the route, but I did not run those. `UnifySameDomain` at `interpreter.mjs:91` and `reshape.mjs:114` gives no usable history, so those would need overlap matching too (REASONED).

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/shadow/` (`lib.mjs`, `cases.mjs`, `across.mjs`, `edge.mjs`, `hollow.mjs`, `speed.mjs`). The repository is unchanged; no project tests, typecheck, browser or server were run.

## Hidden copy of each face: skeptic

**Verdict:** the core idea survived planar union and cut. It broke on hollow attribution without the kernel record, and it loses faces on tilt and radius change. It needs mending before it replaces anything.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/shadow-attack/` (`fuzz.mjs`, `a1.mjs` to `a4.mjs`). I once wrote `fuzz.mjs` into `/home/user/cad` by mistake; I moved it out, and `git status` is clean. No project tests, typecheck, browser or server were run.

| Claim | Result |
|---|---|
| Record plus clip is right for merge, split, remove, refill | **Holds (RAN).** 600 random runs of up to 5 box unions/cuts, about 122,000 unit-square checks against an exact grid answer: no missing id, no extra id. Planes and boxes only. |
| Curved merges | **Holds (RAN)** for stacked cylinders with turned seams and reversed axis, and two sphere halves. Cones unverified. |
| Hollow leaves no wrong id | **Broken (RAN), silent jump.** See 1. |
| Outward bands stay unattributed | **Mendable (RAN).** See 2. |
| Push/pull, move, pattern carry sheets exactly | **Partly broken.** See 3 and 4. |
| Fillet/chamfer exact | Holds for trimming (their runs, not rerun). The new round face itself has no sheet and needs its own name (REASONED). |
| Speed | Acceptable for ordinary cases (RAN). One bad case, see 5. |

**1. Hollow picks an unrelated wall (RAN).**
- U-shaped body, slot width 1, wall 1, inward. The offset of slot wall `S:x=8` resolves to two places: its true inner wall (x=7) and the opposite slot wall (x=9).
- Cut off the left arm, removing the true wall. The reference now resolves only to x=9, with no error.
- Outward with slot 2: both offset ids landed on the same faces. Slot 1 outward threw `UnCompatibleShapes` in my harness (app retry routes not tried).
- Mend: take offset faces from `Generated`, not from overlap. Also reject opposite normals.

**2. `Generated` works here (RAN).** On an L body with one merged side, `MakeThickSolidByJoin` reported all 8 offset faces through `Generated`, for both signs; `Modified` reported none. A merged source gives one offset face, so splitting it between A and B still needs extended sheets, with "ask" for the remainder. Chaining `Generated` through `outwardInSteps` (`interpreter.mjs`, near `closedWall`) and through the closing boolean is unverified.

**3. Steps that move one face lose it.**
- RAN: a 2 degree tilt made the way `faceTilt` does it (`interpreter.mjs:1891-1936`, fuse and cut) reports A, B and the added top all "gone".
- RAN: enlarging a bore with a later cut reports the hole face "gone". The real radius, move and draft steps (`:2077-2208`) were not run.
- READ: `reshape.mjs:83-126` rebuilds every face from corner points, splits warped faces into triangles, then unifies without history. There is no transform to apply to a sheet.
- Mend: each such step must say "old face becomes new face" itself (`reshape` already returns `went`, the existing `carries`). The sheet is then replaced by the new face. Where two ids share a moved face, the sheets need a per-step projection, or the app asks.

**4. Copies share ids (RAN, simulated with move and union, not the app's pattern step).** Body plus shifted copy: `A:z=5` hits both. Remove the original and it silently resolves to the copy. Mend: put the instance number in the id.

**5. Speed (RAN).**

| Case | Boolean | Sheets |
|---|---|---|
| 25 separate merged faces, build | 437 ms | 247 ms |
| 100 separate merged faces, build | 1263 ms | 642 ms |
| 100 faces, one cut through all | 382 ms | 493 ms |
| 400 tiles in one face, one small hole | 6 ms | 771 ms |

- A coverage check for "common failed silently" cost 110 to 257 ms on the 25 and 100 face cases.
- So one tiny edit on a face with many sources costs over 100 times the boolean, on every rebuild of that step.
- Mend: skip the clip for sheets whose box misses what changed, and batch the rest.
- The 14 s figure for 400 holes was not rerun.
- Sheet pieces grew linearly (11 to 39 over 8 overlapping unions), with no blow-up.
- My fuzz aborted the wasm after many runs in one process until I split it into chunks. I infer my harness never freeing kernel objects; a real version must delete them.

**Still not covered**
- Edges and corners: their own notch result already shows face ids alone jump.
- Not run: hollow with openings, a second hollow, lofts and sweeps, freeform merges, the `UnifySameDomain` sites (`interpreter.mjs:91`, `reshape.mjs:114`), and any app integration.
- "Resolves to the whole merged face" still means a face tool acts on A and B together. That is today's behaviour, not a fix.

**Which steps can carry sheets**
- Exact: union, cut, trim, rigid transforms.
- Exact with `Generated`: plane and cylinder hollow.
- Only if the step reports its own face mapping: tilt, radius, move-face, draft, reshape.
- Nothing to carry: replaced import, redrawn line.

## Projected outlines: proposal

**Verdict:** the problem is largely solvable. The overload you suggested does not do it, but projecting one face at a time does: every outline curve in my tests could carry a source edge or face. References then stop jumping. Some cases still have to report "gone" or ask.

**RAN** (throwaway node scripts on the app's OCCT wasm)

- **The overload is bound but useless for faces.** `HLRBRep_HLRToShape.VCompound(S)` and `OutLineVCompound(S)` work when S is a whole shape given to `Add`. For each face of a loaded cylinder they returned 0 edges.
- **What worked:**
  1. Project the model's own edges directly with the app's `reader`.
  2. For each curved face, run hidden-line removal on that face alone to get its silhouettes.
  3. A seam edge that lands on the outline counts as that face's silhouette, not as an edge. Without this, cones and revolved faces lose one side.
  4. Apply the app's shadow filter.
  5. Key each silhouette by face plus side of the face's axis (torus: also front or back).
- **Compared with today's outline** (cylinder, cone, sphere, two fillet cases, revolved spline, box fused with boss, crossing cylinders):
  - Unrotated, moved and resized cases matched both ways within 0.1 mm.
  - Tilted 25 degrees, the cone missed one tiny ellipse sliver that the app draws.
  - The spline body differed when spun (1 curve each way) and tilted (1 missed, 7 extra). My comparison of spline curves samples only 3 points, so this is unresolved.
- **Stability:**
  - After a move or an in-plane 90 degree turn, every key landed on the correctly transformed curve.
  - After a resize, all keys survived.
  - After a spin or tilt, I checked only which keys exist. Silhouette keys mostly survived. Box edges dropped out of the outline and others appeared, which is a real change of outline.
- **Today's jump, reproduced with `carried()`:** move a radius 5 cylinder sideways by 10. The old right silhouette "stays" on the new left one, and the old left one goes to the far right, with no warning. With face plus side, both move correctly.
- **Speed:** similar to today on these small bodies (about 15 to 500 ms). Large bodies are untested.

**READ**

- Body outlines come from whole-shape hidden-line removal with no source (`app/src/compiler/kernel/occt/projection.mjs:206-245`).
- Matching is nearest-likeness with no limit (`app/src/operation/projection.ts:208-226`).
- Keeping a used but vanished line in place and saying so already exists (`projection.ts:259-273`). The new scheme can reuse it.

**Where it fails**

- **One line, two sources.** On a box or filleted box seen square-on, every drawn line came from 2 edges (front and back). The reference must store both. If a tilt separates them, ask, or apply a fixed rule such as nearest the plane, and say so.
- **One key, several pieces.** A crossing boss cut one silhouette into 2 pieces. A piece number is fragile when pieces merge or appear, so ask when the count changes. References to the trimmed endpoints are the weakest part.
- **Side labels** need an axis.
  - `Cone()` is unbound in this wasm, so I took the axis from the face's circle edges.
  - Faces without circle edges, such as extruded spline walls or general B-spline faces, get no side. Several silhouettes on one such face cannot be told apart (not tested).
- **Axis along the view:** the side silhouettes vanish, so the reference is gone, correctly.

**REASONED, not run**

- A mirror, or a rebuild that reverses a face's axis, could swap the two sides. This needs a test and probably a handedness check.
- The design depends on the lasting face and edge names. I used surface type plus face order as stand-ins, so nothing here tests naming through topology changes.
- **Rule to adopt:** a reference is (source names, edge or silhouette, side, piece). Match only within the same key, never by likeness. No match means gone, with the line left where it was.
- **Old files** have no keys. Adopt keys only where the stored curve matches exactly one new curve exactly, and ask otherwise.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/outline/` (`t1.mjs` overload, `t2.mjs` method, `t3.mjs` comparison, `t4.mjs` jump and shared sources, `t5.mjs` mismatches). Nothing in the repository was changed.

## Projected outlines: skeptic

**Verdict:** tagging outline curves with source faces works, and it stops the reported jump. The proposed key (face plus side of axis) still swaps silently or collides in several cases, so "references stop jumping" does not hold yet.

**RAN** (my copies of the scripts; app's OCCT wasm)

| Claim | Result | Smallest mend |
|---|---|---|
| The overload is useless for faces | **Broken.** It returns nothing only because the whole solid was loaded. Load each face into one hidden-line run, and `VCompound(face)` and `OutLineVCompound(face)` return that face's curves (cylinder 4,2; caps 1 each). On a 100-hole plate it took 208 ms, against 168 ms for the whole solid. I only counted curves, not compared outlines. | Use this instead of one run per face plus a separate edge pass. |
| Today's matching jumps | **Holds** (reproduced with `carried()`). | - |
| Face plus side never jumps | **Broken: flips.** Same boss built along -Y instead of +Y, with identical geometry: `+` and `-` swap sides. The side comes from the circle edge's axis, which depends on how the body was built. | Store the axis direction with the reference and carry it through move and turn operations. Ask if it cannot be matched. |
| Same, turning the body over | **Broken or ambiguous.** Cylinder rotated 180 degrees about X: its outline lines stay at x = -5 and 5, but the references swap, 10 mm apart. Between an 80 and a 100 degree tilt they swap too. | Decide the rule. If "the line stays where it looks the same", keep the previous position's side, and say so when it is ambiguous. |
| Faces without circle edges get no side | **Holds, and it bites ordinary geometry.** A cylinder hole or stub cut obliquely has ellipse edges only. Both opposite silhouettes get the one key `sil CYL3 ?`. | Take the axis from `BRepAdaptor_Surface.Cylinder().Axis()`, which is bound. Cone and spline faces still need another rule. |
| Axis along the view: reference is correctly gone | **Broken for revolved curved faces.** A vase seen along its axis has a silhouette keyed `sil REV2 r8`. Widen it from 5 to 6 and the key becomes `r10`, so the reference is lost. | Drop the rounded radius. Order by radius and ask if the count changes. |
| One key, several pieces | **Holds, worse than said.** An obliquely cut end seen edge-on gives 3 overlapping pieces under `edge CYL0^PLA2`, where the app draws one line. A piece number is meaningless there. | Merge collinear pieces within a key (the app's `tidy`) before numbering. |
| Comparison with today's outline | **Holds** on rerun: same numbers, including the tilted cone sliver and the spline mismatches. | The spline mismatch is still unexplained. It blocks any "same outline" claim. |
| Speed similar to today | **Holds only for small bodies.** Plate with 9, 36 and 100 holes: today 571, 812 and 1718 ms; tagging 338, 837 and 2678 ms. | The single per-face run above. The prototype's edge-to-face lookup also grows with edges times faces, so build the map once. |

A hemisphere, a full torus from above, a filleted top from above and a shelled box matched today's curves by eye. All drawn lines there came from edges, several from two.

**READ**

- Matching takes the least unlike curve of the same kind with no distance limit (`app/src/operation/projection.ts:173-190`).
- A used line that vanishes is kept in place and reported (`projection.ts:218-226`).

**REASONED, not run**

- Mirroring gave plausible results in the two cases I ran (cylinder, mirrored two ways). That does not clear it, because the side depends on which circle edge is picked first among equal radii.
- "One line, two sources": every line of a box seen square-on has two. So storing source sets and choosing on separation is the normal case, not an edge case. It needs a defined rule before building.
- "Match only within the same key" means a tilt drops box-edge references (seen in the run: keys lost and new on spin and tilt). That is honest, but users will see "gone" often where today's line follows.
- All names here are stand-ins (surface type plus face order). Splits, merges and renames are untested.

**Still unverified:** lofts, sweeps, real imported spline faces (my converter call was not bound), old-file adoption, and large curved bodies.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/outline-attack/` (`a0.mjs` overload, `a1.mjs` flips, `a2.mjs` oblique cuts and other shapes, `a3.mjs` speed, `a4.mjs` vase and boss, `a5.mjs` per-face run). Nothing in the repository was changed.

## Replaced imports: proposal

**Short answer:** replaced imports can be made safe for silent moves on these toy parts, but only by asking more often. STEP names are a bonus, not a solution.

#### 1. Names inside the STEP file

**RAN**
- Our own kernel writes every `ADVANCED_FACE` name as `''`.
- On one 8-face solid, reordering the `CLOSED_SHELL` list reordered the kernel's faces the same way. So names can probably be read from the text and paired by order, with no new binding. I did not test several solids, assemblies or other exporters' files.

**READ (search summaries only, pages not opened)**
- Creo drops face names by default; an export option turns them on ([Silent Dynamics](https://silentdynamics.de/en/2018/03/29/exporting-a-step-file-with-named-surfaces-from-ptc-creo/)). A [PTC forum thread](https://community.ptc.com/3d-part-assembly-design-327/persistent-names-of-persistent-entities-in-step-export-91864) says its internal persistent ids are not exported.
- SolidWorks exports face names that a user set ([2017 forum thread](https://forum.solidworks.com/thread/207093)).
- I found nothing showing that NX, CATIA or Fusion write stable names.

**REASONED:** most files will have no usable names. When both files have the same unique name on a face and the geometry agrees, use it. Never use a name alone, or the `#123` line numbers.

#### 2. Do swapped identical holes matter?

**REASONED**
- If the new solid is the same as the old one, keeping by place is right. A later step only sees the solid and the chosen face, so its result is identical whichever hole is "really" there.
- It is harmful only when the designer meant the referenced hole to move and an identical one now sits in its old spot.
- If the set of places holding identical copies is unchanged, nothing visible differs now. If it changed (a place emptied or filled), ask for every copy. This is the "family rule".

**Where this fails**
- A pure swap stays invisible. It can matter at a later replace, if one twin then moves and the reference follows the place rather than the original hole.
- Differences outside the geometry (names, colours, thread notes) are not considered.
- "First hole removed" and "every hole renumbered and shifted" give the same file, so only the person can say which happened.

#### 3. Matching whole features

**RAN:** features are the pieces left after cutting the face graph at inner loops (holes, bosses, pockets), with counterbores rejoined. I used 250 random plate pairs, then 250 more with counterbores. "Asks" counts faces.

| Matcher | Plain: wrong / asks (of 4838) | Counterbores: wrong / asks (of 5132) |
|---|---|---|
| Old face matcher | 19 / 366 | 13 / 377 |
| Features | 6 / 242 | 16 / 277 |
| Features, strict, family rule, guess by neighbours | 6 / 316 | 5 / 330 |
| Features, strict, family rule, no guessing | **0 / 654** | **0 / 761** |

- "Strict" means a resized flat face is accepted only if its neighbours are the same kinds. Without it, the plate top was sometimes taken for a pocket floor in the same plane.
- All remaining wrong matches in the third row come from guessing by neighbours. Drop the guessing.

**Trap cases, strict, family rule, no guessing**

| Case | Wrong / asks |
|---|---|
| Identical re-export | 0 / 0 |
| Row of holes shifted one pitch or half a pitch | 0 / 5 |
| First hole removed | 0 / 7 |
| Hole A moves away and identical B takes its place | 0 / 2 |
| Whole part moved 20 mm | 0 / 2 |
| Two identical holes swap | 2 "wrong" by construction labels, 0 asks |

The swap row is the invisible case from section 2: the two solids are identical.

**Limits**
- I added the strict and family rules after looking at failures on these same test sets, so 0 wrong is optimistic. It needs fresh parts.
- Only flat and cylindrical, axis-aligned faces, written by our own kernel. No fillets, freeform surfaces, rotated parts, assemblies, edges or bodies.
- Mesh imports: not run.
- The app still cannot replace an import, and position names such as `x_s1:f6` must be remapped by the stored match.

#### Recommendation
At replace time, match in this order: identical solid (keep all), agreeing STEP names, then features with the strict and family rules. Show everything else as "pick again", with the old match suggested, and store the answers once. Only faces that something actually references need a question, so the real number of questions should be far below the counts above (reasoned, not measured).

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/import` (`feature-match.mjs`, `traps.mjs`, `order.mjs`). Nothing in the repository was changed.

## Replaced imports: skeptic

**Verdict:** "replaced imports can be made safe for silent moves" is broken. The table reproduces, but new parts and new shapes give silent wrong picks.

#### Claims
| Claim | Result |
|---|---|
| Table and trap cases | **Holds** on the same test sets (RAN) |
| Strict, family rule, no guessing: 0 wrong | **Broken** on fresh parts and on hand-made parts |
| All remaining wrong matches come from guessing | **Broken** |
| Kernel writes empty face names | **Holds** (RAN) |
| Text order pairs with kernel order | **Holds** also for 4 shells and 25 faces (RAN). Assemblies and other exporters are unverified |
| Exporter behaviour (Creo, SolidWorks) | Unverified, I did not search again |
| Swapped identical holes are harmless if the solid is identical | Holds for geometry (REASONED). The swap trap reproduces |

#### Breaks (RAN)
Seeds 999, 31337 and 777, with 1 to 3 changes per pair, 250 pairs each, plain and counterbored:

1. **The "moved feature" step:** 4 to 6 silent wrong faces per 250 pairs. One hole is resized to the size another had, then moved or removed, and the reference jumps to it (`lib.mjs:151`, same line as `feature-match.mjs:150`).
2. **The family rule only covers exactly matched features.** The face-by-face "same surface" step ignores it. A row of 5 holes shifted one pitch, with the plate 1 mm thicker: 4 silent wrong. First hole removed plus thicker: 4 wrong.
3. **Features are only split at inner loops.** Slots across the full width, or half-holes on an edge, belong to the base feature, so the family rule never sees them. Shifted by one pitch: slots 12 wrong, half-holes 4 wrong, mostly reported "exact".
4. A through hole replaced by a blind hole on the same axis is matched silently (1 face). This is arguably right, but nobody is told.

#### Mends tried
"Asks" counts faces on the fresh parts. The attack set is 5 pairs of rows, slots and half-holes, 90 faces.

| Rule (all strict, family, no guessing) | Fresh: wrong / asks | Attack: wrong / asks |
|---|---|---|
| As claimed | 4 to 6 per 250 pairs / about 16% | 32 / 28 |
| No moved-feature step | 0 / about 23% | 32 / 28 |
| Also no "same surface" step | 0 / about 48% | 16 / 61 |
| Plus family rule on single faces | 0 / about 50% | 0 / 83 |
| Ask if the set of places of that surface type changed | 0 / about 42% | 4 / 60 |
| Both last two ideas together | 0 / about 64% | 0 / 85 |

So the rules that reach 0 wrong on everything I tried ask about half or more of all faces. I wrote these rules after seeing the failures, so they are optimistic too.

**Smallest mend (REASONED):** do not rely on the matcher for safety.
- If the new solid is identical, keep all references silently.
- Otherwise, show every referenced face once, with the matcher's suggestion highlighted, and have the person confirm.

Only referenced faces appear, so this is usually a short list (not measured). Nothing moves unseen, apart from pure swaps of identical features.

#### Other findings
- **Speed (RAN):** matching takes 18 ms at 56 faces, 70 ms at 156 and 182 ms at 306. That is acceptable for a one-off replace. Thousands of faces are untested.
- **Fillets and spheres (RAN):** an identical re-export asks nothing (26 of 26 and 1 of 1). Cones and freeform surfaces were not run.
- **Freeform risk (READ, REASONED):** the feature key (`lib.mjs`, `features()`) holds only type, area and centre for other surface types. Two different curved faces that agree on those would pass as "exact".
- **App (READ):** imported faces are still named by position, `<op>:f<index>` (`app/src/compiler/kernel/occt/facenames.mjs:398`). The stored match must remap these names, or references move whatever the matcher says.
- **Not covered:** edges, bodies, mesh imports, rotated parts and real files from other CAD programs.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/import-attack` (`fresh.mjs`, `atk.mjs`, `mend.mjs`, `names2.mjs`, `lib.mjs`). I changed nothing in the repository and ran no project tests or browser.

## Redraw, trim, re-pick: proposal

**Verdict:** redraw and re-pick work on the app's real command, history and OCCT layers in a scratch copy. Trim can be rewritten, but not by simple parent-to-child renaming, and a split side can still silently change the model. The repository is unchanged.

**Who is affected (READ `interaction/operations.ts:1078`; RAN):** new extrusions from ordinary drawn lines are unlinked by default, so deleting a side leaves the body alone. Problem A hits linked extrusions, revolve, loft, sweep and anything naming the line.

**Reported fault: confirmed for revolve (RAN).** Deleting one profile line produced `batch[removeStep s_009, deleteParts e_006]`, and the revolve vanished. Loft and sweep (READ `actions.ts:414`): the filter spares only `extrude`, so they go the same way. When I kept the revolve step, delete then redraw restored it.

**A1. Redraw (RAN, linked rectangle with a pull and a fillet)**
- Today, a redraw with a new id leaves all steps broken.
- Reusing the old id restores extrude, pull and fillet exactly, including after deleting two sides.
- A relation on the line is lost even then. A lookup of deleted lines with the same two ends (either direction) returned the id and its relation, and re-adding both restored everything.
- A moved end matches nothing.
- Two lines deleted earlier with the same ends give two matches. Take the newest, or ask.
- I walked history snapshots. The app should store a small record of deleted lines instead (REASONED). Arcs and circles are not covered.

**A2. Trim (RAN)**
- Method: apply the trim to a copy without steps or body parts, find the new face outline, match old sides to new ones by position, then rewrite every string in the same batch.
- Rectangle with overhanging lines, all 8 overhangs trimmed: today everything breaks; with the rewrite, volume stays 13970 with pull and fillet intact.
- Three notch lines added and the middle of a side trimmed: the outline updates and the body rebuilds.
- **Failure:** the pull had been on that whole side. The rewrite moved it to the first half only, with no message: volume 13500 became 11500, not 12000. A pull step holds one face name, so this needs "all pieces" support, or it must ask.
- Parent records alone are not enough. Trimming one line also renames pieces of other lines, and the added notch lines have no parent. The outline must be recomputed.
- My matcher takes the largest new outline and updates extrusions only. Holes, sibling figures, several regions, arcs, circles, revolve, loft, sweep, patterns and projections are untested.

**B. Re-pick (RAN)**
- A new command, `repointStep {id, parts, params}`, is needed because `setStepParams` cannot change `parts`.
- A lost fillet was re-pointed to another edge and rebuilt, with all steps kept.
- A lost pull was re-pointed after the notch trim and rebuilt.
- A pull with a missing name reports "face not found"; it did not fall back to its old plane numbers in my two tries.
- A lost fillet let the later pull still build. A lost pull made the fillet after it fail ("upstream failed").
- Not run: re-pick for extrude, revolve, loft or sweep profiles, sweep path, sketch-on-face plane, and relations.
- REASONED: relations can use the existing remove and add commands, which recompute anchors. A sketch plane needs its position updated as well as its face name.

**What I would build, in order (REASONED)**
1. Stop delete removing revolve, loft and sweep steps. Only move, turn and scale orphans should go.
2. Redraw inherits the id and its relations, says so, and can be undone.
3. One re-pick command, with its parameters built by the same code that creates each step.
4. Trim rewrite only when every old side maps one to one. Otherwise mark the step lost and offer re-pick.

No project tests, typecheck, browser or dev server were run.

Scratch scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/redraw/`:
- `base.ts` (shared setup)
- `b.ts` (redraw)
- `c.ts` (revolve delete and re-pick)
- `d.ts` (trim rewrite; its last edit left only the 8-trim case, so the notch result is from an earlier version of the file)
- `e.ts`, `f.ts`, `g.ts` (trimmed profile, unlinked and revolve cases, deleted-line lookup)
- `app/src/operation/repoint.ts` (the rewrite)

## Redraw, trim, re-pick: skeptic

**Verdict:** redraw with the same ids works, and re-pick works in simple cases. The trim rewrite can silently build the wrong solid, and re-pick can offer a choice that cannot work. I changed nothing in the repository (git status is clean).

**RAN** (scratch copy, real command layer and OCCT)

| Claim | Result |
|---|---|
| Redraw with the old id restores extrude, pull and fillet | **Holds** (13474.2 before and after). A new id leaves all three broken. |
| Delete then redraw restores the step | **Holds** for the reused id, including revolve. |
| "Redraw inherits the id" as a feature | **Unverified**. Only `repoint.ts` and `repointStep` are in the copied app. The matching is a test script that passes the id by hand; nothing is hooked into drawing. |
| Deleted-line lookup | **Broken** with two candidates. Taking the newest picked an unused line, and the body stayed gone. |
| Relations come back | **Partly broken**. Deleting two adjacent sides also deletes their shared corner. The redrawn corner has a new id, the body rebuilds, and a distance relation on the old corner is silently lost. |
| Delete removes revolve, loft, sweep | **Confirmed**: revolve on a real step, loft and sweep from the delete command on a stand-in step. |
| Trim: today breaks, rewrite keeps it (8 overhangs) | **Holds** (13970 today goes to nothing). |
| Trim: pull moves to half a side | **Confirmed**: 11500 instead of 12000, no error. |
| Trim of a revolve profile with one overhang | **Holds** in this case (4712.4). |
| Re-pick a pull by face name alone | **Holds** (14000, as expected). Stale plane numbers did no harm. |
| Re-pick survives save and load | **Holds** for loading. I did not compare volumes, and undo is unverified. |

**Breaks found**

1. **Trim silently switches region.** I extruded the larger of two regions (9000) and trimmed one overhang of the dividing line. The result was 3000 with no error. The script reported "no heir" for three sides and carried on with another region.
2. **Trim rewrite destroys a second extrusion.** The `d.ts` matcher gives every extrude the same outline. I applied that rule by hand to two separate extrusions: 12000 and 500 became one body of 6000, with no error.
3. **Re-pick offers edges from the future.** I re-pointed an earlier fillet to an edge made by a later fillet. The command was accepted and the fillet was left out. A message appeared, but the step errors were empty. The lost reference stays lost.

**Smallest mends** (REASONED)

- **Trim:** compute heirs per step, from that step's own region. Rewrite only if every side and stored name has exactly one heir and the new loop is made of those heirs. Otherwise leave the step untouched and marked lost. "One to one" alone is not enough if the loop is still picked by size.
- **Re-pick:** show and pick the body as it was just before the step, and reject names that do not exist there.
- **Deleted-line record:** prefer the candidate that steps or relations still name; if several do, ask. Record the deleted corners too, so they get their old ids back.
- **Construction lines:** match that flag. A construction line given the old id was built as a solid side (RAN, 12000).

**Where the idea itself fails** (REASONED, apart from the earlier moved-end run)

- Redraw only helps if both ends land exactly where they were. Deleting a line to draw it longer, shorter or as an arc matches nothing. That is probably the common reason to redraw, so re-pick has to carry those cases.
- For profiles, a re-pick command alone is not enough. It needs a screen for choosing a new outline, which has not been built.

**READ:** new extrusions from ordinary lines are unlinked by default (`app/src/interaction/operations.ts:1078`). The delete filter spares only `extrude` (`app/src/interaction/actions.ts`, about line 418).

**Unverified:** holes, patterns, projections, sketch-on-face, arcs and circles, sweep path, and speed on a large history. The one notch trim with rewrite took 878 ms including the rebuild, which says little about the rewrite's own cost.

Scripts are in `/tmp/claude-0/s/645534369543/scratchpad/ids4/redraw-attack/` (`h.ts`, `i.ts`, `j.ts`, `k.ts`). No project tests, typecheck, browser or dev server were run.

## Heights, rims, slivers: proposal

All three have working toy fixes, each with limits. Folder: /tmp/claude-0/s/645534369543/scratchpad/ids4/split. Repository unchanged; no project tests, typecheck or browser.

#### A. Split face, pieces at different heights
**Idea (RAN, engine.mjs, a.mjs, unmerged faces).** Each face records the steps that pushed it, and a pick stores that list. A whole-face pick then follows the pieces carrying no push that it didn't know about. Moves shared by all pieces are ignored.

| Case | Result |
|---|---|
| One half pushed up, or down | follows the other half |
| Both pushed differently | asks |
| Push deleted | both halves |
| Whole face pushed, then split inserted before the push | both |
| Same, then one half pushed again | the other half |
| Pick made on the raised half | stays on it |
| Cut right through, one half pushed | the other half |

- **Second fix needed (RAN):** a push changed a piece's neighbours, so piece picks reported "gone". Making the new push walls see-through, as blends already are, fixed it.
- **Existing cases (RAN, cases.mjs):** 104 pass before and after. Six checks that expected "ambiguous" now return "all pieces", which is why fails went from 3 to 9. That is the policy change.

**Where it fails**
- It is a convention about intent. Someone who inserts a push and wants a later sketch on the raised half gets the other one, with no question. The app should say so.
- Push up then back down: the pieces are level, but only the never-pushed one is followed (RAN). REASONED: use history only when heights differ (not built).
- A half lowered by a cut, or covered by a pad, loses that id, so the other half is followed silently (RAN).
- REASONED: every app operation that moves a face must record it. Not checked in the app.

"All of them" per consumer (REASONED): openings and rounds take all pieces; push/pull and sketch use the rule above.

#### B. Rim of an outward hollow with an opening
**Fix (RAN, kernel/b.mjs).** The face of the cutting box on the opening plane is named `rim(opened face)`, and its other faces `cutside(...)`. All boxes are cut in one operation.
- No face was left without an id at walls 0.5 and 2: box, two blocks, split top, cylinder, top and bottom open, step.
- A split rim gives two pieces with one name. Removing block B upstream leaves `rim(A)` and no `rim(B)`.
- Where two openings overlap, small corner pieces get both names.

**Bug found in the earlier "route B" script (RAN).** It picks the cut direction from the bounding box. For a step (B taller than A), it cut away everything below the lower opening. My copy uses the face normal and a box limited to the opening grown by the wall.

**Still open**
- The limited box only suits rectangular openings.
- With unequal heights or only one of two coplanar tops open, the solid is valid but I did not check its shape or volume. The opening geometry is not proven, only the naming.

#### C. Sliver with an extra id
**Fix (RAN, e.mjs).** When the hollow step creates a face with several ids, drop an id whose original (in place or offset by the wall) does not overlap it, provided another id's original does.

Over all 288 flat random cases from the earlier attack:

| | before | after |
|---|---|---|
| faces with a false id | 24 | 0 |
| faces with a wrong id | 0 | 0 |
| faces with no id (rims, fixed by B; not combined here) | 75 | 75 |

**Limits**
- It uses geometry once, when the id is born, not when a reference is looked up.
- 285 multi-id faces overlap no original (I believe mitre corners, not inspected), so they are left alone. The checker cannot judge all of them.
- Curved bodies were not tested.

**Backstop (REASONED, not built).** When looking up a reference, prefer a face whose id set equals the picked one over a face that only contains it. If only mixed faces remain, ask.

#### Overall
None of this is integrated. A still asks when every piece has been moved since the pick. It can silently differ from what the person meant, so it should show a notice.
