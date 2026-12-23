---
id: q_kernel_history_names
kind: question
status: open
origin: ai-unreviewed
human_input: in_3074
date: 2026-12-18
depends_on:
  - dec_stable_reference_mechanism: that entry chose matching first and the kernel's own history (option A) later "where matching is wrong"; this asks to build that later step
alternative_to:
---
# Should names be carried by the kernel's own record of what each face became, with today's matching as the fallback?

**Proposal (the AI's; not approved; nothing built).** Today `nameFaces` (`facenames.mjs`) carries each name from one step to the next by matching the new faces to the old by plane, box and place. That guess is the root of the lost-name cases of `docs/reviews/position_lookups_2026-12-17.md` item 4 and item 8: a face cut in two, a pin inside a moved block, curved faces after a turn, a body split by a cut.
The kernel knows the answer. OCCT's boolean and shape-modifying builders keep a record: `Modified(face)` (the faces that face became), `Generated(...)`, `IsDeleted(face)`. `dec_stable_reference_mechanism` named this as option A, to be added where matching is wrong.

**What would be built, in order, each piece checked by the targeted tests before the next:**
1. *One place that asks.* The interpreter's booleans (cut, fuse, intersect: `keptBoolean`) call replicad's `shape.cut`, which hides the builder. They would call the OCCT builder themselves and keep its record next to the result: for each old face, the new faces it became (none: deleted).
2. *Names from the record.* `nameFaces` takes the record when the step has one: a face the record says came from a named face gets that name; a face cut in two gets the name and a piece number (`<name>#1`, `#2`, ordered by the record's order, not by place); a face the record says is new gets a role name as today, else `<op>:<rank>`.
3. *Bodies.* `trackBodies` takes the solids the record says came from each body, so a cut that splits a body gives each piece its heir from the record, not from a marker point's box.
4. *Fallback.* A step with no record (a round, a hollow offset, a loft, an import, anything not done yet) is matched as today. Nothing existing is removed in the first version.
5. *Then* the other builders, one at a time (fillet and chamfer: `BRepFilletAPI_*`, offset: `BRepOffsetAPI_*`), each adding its record the same way.

**Checks.** The saved models of `test/fixtures` (about 150) opened before and after: every name a face had must still be there on the same face (same plane and box), and the cases above are the new tests. A step whose record and whose matching disagree is said in a scratch report, not silently taken.

**What it does not do.** A face with no ancestor (a hollow's inner wall, a repeat's copy, a round's rim) still needs a naming rule (item 3 of the lookups). Steps that never saved a name (fastener holes, revolve axis, loft start, pivots) still need their own fix. The last hop of a pull (item 1, ring and island) is a separate fix.

**Risks.** (a) It touches every step, so it is slower to land and larger to review. (b) The record of a merge or of the region round (`rimTool`, which makes its own booleans) may be incomplete: those keep the matching until they report. (c) It ties names to OCCT, which `dec_kernel_hybrid` wanted to avoid: the record is kept in our own table (`faceNames`) so the names stay ours, and a different kernel would have to fill the same table. (d) Files keep their saved names, so nothing in a saved file changes.

**For the owner.** Approve building steps 1 and 2 for cut and fuse first (with the fallback and the fixture check), or say not to.

**Approved and built, first part (`in_3076`: "yes please proceed"; the AI's how, not reviewed; scratch replays and unit files, not seen in a page).** Steps 1 and 2 for cut and fuse (and intersect): `booleans.mjs` `made` keeps the builder's record (`Modified`, after the faces in one surface were merged) by the result face's identity number (`lineageOf`); `nameFaces` keeps the identity number of each name's face beside the names (`byHash`, not in them) and, for a name no face took by place whose face the record says went on, gives it to the face that came only from it (the piece nearest the name's point where one face became several). It only fills what matching lost; it changes no name matching gave. Where the names are rebuilt (bodies put together) or the step is not a boolean, there is no record and matching is as before.
*Read on the 150 saved models (a scratch report, `LINEAGE_REPORT=1`):* of 16 944 faces the record says went on from one named face, 206 had lost the name (matching gave a rank name); after, 7 differ, all in two files (`hollow-thin-in_2297`: the record names one face of a thin hollow's pair and matching its neighbour; `wheel-notch-in_922`: three tooth faces of a gear, each named for the next). Those are reported, not changed: which is right is the owner's or a later piece's to say.
**Steps 3 and 5 built (`in_3077`: "okay yes please proceed with 4 step 3 and then 5 then bring 3 proposal"; the AI's how, not reviewed; unit files only, not seen in a page).** Step 3: `bodies.mjs` `heirsByRecord` reads, for each solid of a result, which solid of the shape the step was made on its faces came from (the record, or a face left as it was); a solid whose faces all came from one body is that body's heir, which `trackBodies` already used for two bodies in the same place (`sameNear`) and now also for a body whose marker fell outside its solid. It adds to what an operation said (`cameFrom`), never replaces it, and says nothing for a join or a solid of two bodies. Step 5: `watchRounds` puts a stand-in round the library's fillet and chamfer builders that forwards every call and, when the shape is asked for, keeps the record of which face each trimmed face was; the offset of a hollow keeps its record the same way (`thickSolid`). The new faces of a round came from edges and have no entry; names for them stay the role names. New tests in `lineagenames`: now 5.

**Item 3 naming rules built (`in_3079`: "yes please proceed"; the AI's how, not reviewed; unit files only, not seen in a page).** Faces that no earlier face names, each by a rule that never changes a name matching gave: a repeat's copy faces `<repeat>:<name copied>@<k>` (`nameCopies`; linear, circular, mirror, path); an import's faces `<import>:f<place in the file>`, answering to the rank name they had (`inOrder`); the corner and cone faces of a round `<round>:corner:<a>+<b>+<c>` by the faces they lie between, answering to the rank name (`nameCorners`); a reshape's pieces of a face the name of the face, `#1`, `#2` for the next pieces (`nameCarried`, `reshape.mjs` says what each piece was cut from). Combine already follows the kernel's record (steps 1 to 3). New tests: `copynames` (5).

**2026-12-23 (`in_3172`: "cant we just have things not lose their names in the first place?"; the AI's, not approved, nothing built in the app).** A wider proposal: ids given at birth and carried only by the kernel's record, with no matching by place. Design, prototype results and the faults found in it: `docs/reviews/stable_face_ids_2026-12-23.md`, `prototypes/face-ids/`.

## Rationale

The lookups review found that most silent wrong-face cases come from one guess, and that the guess was always meant to be replaced by the kernel's own record where it is not enough. This entry asks before doing it because it changes where every name comes from.
