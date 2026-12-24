# Audit of face and edge names (2026-12-23)

Asked for by the owner (`in_3170`): are face names stable, do faces keep their id through operations. **No code is changed by this audit.** Nothing here is decided; the order of work and the fixes are the AI's suggestions.

How it was made: eight auditors (the carrying of names, the kernel record and caches, new names, edge names, the steps that refer to faces, the app side, a probe of the saved models in `app/test/fixtures`, a probe of built-up cases), then four skeptics set to disprove their 55 findings, then one reader for gaps. Findings were reproduced by throwaway scripts through the kernel and the app's commands. **No project test was run and nothing was seen in a page.** The scripts were in a session's temporary folder and are not kept: the tests of each fix have to be written again. The code read is that of commit `924937f4`; the two commits that followed touch no naming code. After the audit, four cases were run again by the reporting session: the lost body (7), the pin that grows (47), the file that does not reopen (44) and the swapped boss tops (45).

## Answer

No, names are not stable yet. Simple cases hold. Ordinary work can still move a name to another face with no word, and the app can give a clicked face the wrong name to begin with.

The main reason: after each step the kernel puts names back on faces by plane, axis or box (`nameFaces`, `facenames.mjs`), and accepts a face on the same plane or cylinder however far off it is. The kernel's own record of what each face became (`q_kernel_history_names`) is used only to fill a gap, one boolean back.

## What held up

- On 144 saved models (760 solid steps, 31 877 face checks): every face had a name, no two faces of one body shared one, two fresh loads agreed, and 104 of 105 saved references resolved. Three models were skipped (two too slow, one does not replay). The app-side mislabel (41) and two equal edge names (3, 46) did show in these files.
- Sketch-edge and cap names held through changes of size on a box with a pocket, a hole and a boss, through a move, turns of 37 degrees and a scale.
- Save and reopen, undo and redo, drag reorder and suppress gave the same names, apart from the gear (43) and failed steps (44).
- A named pull, fillet, chamfer, hollow face or projection whose name is gone mostly fails with a message, as `dec_stable_references` asks. The exceptions are below.

## Worst first

### A. Loses work (not naming itself, found on the way)
- **7.** Changing an extrusion's depth can make a whole body disappear, with no error (`ring-through.cad.json`, depth 5 to 6). A fresh open of the same file shows both bodies. The cached solid is given to a boolean without a copy (`interpreter.mjs`, `prisms.set`). Small.
- **44.** A project saved while a step is marked failed cannot be opened again. Small.
- **43.** A step put before a gear renumbers the gear's steps: later steps lose its faces, and a file can stop opening. Medium.

### B. A wrong face on ordinary actions, no message
- **47, 41, 42.** The app matches a clicked face to a kernel name by nearest point, with no body check (`body.ts` `stableOf`). Pulling a plate's top grew a separate pin in its hole; a groove's island pulls the outer ring. Small to medium: the kernel sends each face's name with the face.
- **14, 45, 1.** Pulling one of two level faces can swap their names; a name whose face was removed jumps to another face on that plane. Medium: a far face is taken only when the kernel's record says so; the pulled face is named first.
- **2.** Turning a body by about 45 degrees can swap two level faces' names. Medium.
- **6, 51, 27.** A face cut in two: which half keeps the name flips with where the cut is. The "matched by place" mark the decision describes was never built. Medium, and a choice for the owner.

### C. Names that are a count or a position
- **21, 25, 28.** A piece of an edge (`#k`) is numbered by position: another notch moves a fillet, a constraint or a projection.
- **15, 16, 18, 53, 17, 52, 20, 50.** Revolve cones, sweep sides on a curve, hollow's round inner walls, split faces, grid copies and text walls are named by order, and shift when something earlier is added. 50 is the count of such faces, not a failure in itself. Large.
- **13, 19.** Two faces can take one role name (19: Loft with split to match); a several-figure extrude gives `:end` to the lowest figure (13, old files and built parts only).

### D. Silent fallbacks, against "never silently attached" (`dec_stable_references`)
- **3, 46, 4, 24, 49.** `#n` means both a piece of a face and a piece of an edge, so two edges can share a name, or a lost edge resolves to another. Small.
- **22.** A lost edge piece rounds all the other pieces. Small.
- **26, 29.** A constraint moves to a lookalike edge; a step with no edge name takes the nearest edge within 35 % of the body's diagonal.

### E. A name lost, with a message or a rename
- **5, 10, 48, 54.** Any turn, even of 90 degrees, renames cone, torus, sphere and spline faces.
- **9, 11.** A cut that merges the halves of a curved face drops both names; a step of several booleans loses the kernel's record.
- **55, 8, 38, 23.** A boss end flush when built gets no name; a pocket floor from Subtract has an inward normal and no lasting name; a wall pull picks its body by the old centre; a half wall takes the other half's name.
- **Gap reader, not checked by a skeptic:** Move face renames the round walls it carries; passing 64 freeform faces anywhere in the model renames untouched spline faces.

### F. Steps that do not use names
- **30** (pulling one face edits another's earlier pull), **32** (fastener holes), **33** (mirror planes and pivots), **34** (revolve axis), **35** (mates), **36** (drawing dimensions), **37** (chamfer and fillet ends), **39** (planes made from faces), **40** (project, sweep path). Mostly the open items of `position_lookups_2026-12-17.md`.
- **31.** A sketch on a face does not follow sideways, so a hole can vanish. A known limit of sketches rather than a lost name; it needs Link on.
- **12** (read only, cosmetic): the kernel record is kept by the address of shapes it does not keep alive.

## Suggested order (the AI's)

1. 7, 44, then 43: work is lost.
2. Each face's name sent with the face (47, 41, 42).
3. No far match without the kernel's record; the pulled face first (14, 45, 1).
4. A uniqueness check after `nameFaces`, and a note when a name disappears although its face survived. It stops nothing but makes silent cases visible.
5. The small guards: separate `#` signs, no fallback to all pieces, unique split suffix, compare `fname` on a pull (3, 4, 22, 19, 30).
6. Turns carry names by face correspondence, not place (2, 5).
7. The kernel record through every operation and several booleans (`q_kernel_history_names`), then role names for the ranked faces.

For the owner: when a face is cut in two, should one piece keep the name (which?), should both answer to it, or should the step say it cannot tell?

## Every finding

"Checked" is the skeptic's verdict and note; where it narrows or corrects the finding, the note holds. Line numbers in the auditors' text are sometimes stale; go by the function.

### 1. A removed face's name jumps to another face on the same plane; later pulls and fillets act on the wrong part

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:368-381 (plane match: `score = inBox ? gap : gap + 1e6`, any coplanar face qualifies) and :354-364 (same for round faces); order loop :389-394

- **Case:** A U-shaped block has two prongs with tops at the same height. A cut upstream removes the right prong's top. A later step that pulls or fillets that top now runs on the left prong, with no error.
- **Fix suggested:** Match in two passes: faces that hold the name's point first, then the rest. In the second pass require the face's box to overlap the name's own box (m.lo/m.hi) in the plane; otherwise leave the name to the lineage and `pulled` paths, or lose it loudly. Within one step a surviving face overlaps its old box.
- **Checked:** Reproduced through session commands. Script dir for all: scratch:verify0/. t1.ts: pull the right prong top of a U block, go back, turn on insert, cut the right prong away. The step replays on the LEFT prong top (y=23 at x 0..10), vol 3800, no error or skipped. A fillet on the right prong's top edge moves to the left prong the same way. Order dependent: cutting the left prong correctly says 'face not found'. The two claims the finding marked read-only also reproduce. Cylinder branch (t5.ts, first case): removing the right arc wall of a split hole makes the surviving LEFT arc take 'k#1' and lose its own name 'k'. Body cut away whole (t16.ts): the other block's top takes x_s_002:end and the pull raises the second block. No later guard and no decision allows it. Line numbers in the finding are wrong: plane match is facenames.mjs:283-297 (score at :291), cylinder :270-281 (:277), order loop :301-308. Fix caveat: transformed cylinder names and turned plane names carry no lo/hi (:170-172), so the overlap test needs a rule for a missing box.

### 2. Rotating a body can swap the names of two coplanar faces

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:53-58 (a flat face's point is the middle of its world box), :207-209 (a turn drops lo/hi and rotates the old point), :372-380 (nearest point wins)

- **Case:** A top face is divided into an L-shaped part and a square in its notch. Add a 45 degree Rotate. The L's name is now on the square and the square's on the L, so a later pull moves the other face.
- **Fix suggested:** For a rigid transform (value.tf) do not re-match by position. Rotate, move and scale keep a solid's face order, so carry names by face index or by a shape correspondence from the transform builder, per solid. This also fixes the lost cone and freeform names below.
- **Checked:** t2.ts: square groove on a block top (L face area 19, inner square 72.25). Add the Rotate step, pull a face, then change only the angle. At 5 and 90 deg x_s_002:end is the L and x_s_005 the square. At 44 and 45 deg they are swapped. Changing 5 to 45 moves the pull to the other face (added 144.5 becomes 20.88), with no error. Inserting a rotate before an existing pull does the same (added 2 becomes 144.5). Reachable by editing the step's angle field. Correct lines: face point is the box middle at facenames.mjs:90-92, box dropped on a turn :172, nearest point wins :289-294. The nameCopies part (now :504-524) was not tested. The face-order fix is plausible but check it per solid, since a one-body transform rebuilds the compound.

### 3. Two different edges can get the same edge name

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:586-594 (edge rank suffix `#k`) against face names that already end in `#k` (:461-462, :648)

- **Case:** Faces `A`|`B` share three or more edges while face `B#2` also exists. The third edge of the first pair and the single edge of the second are both `A|B#2`. Clicking one edge and rounding it can round the other.
- **Fix suggested:** Short term, when several entries carry the asked name, take the one nearest the reference's stored mid (small). Longer term, use a different separator for the edge rank, still reading old files.
- **Checked:** Own model (t4.ts + t6.ts): block, through window, hole across it (walls 'k' and 'k#1'), small notch on the left arc's rim. Two different lines carry enames 'x_s_002:end|x_s_007:side:d/e_006.k#1'. Clicking the upper LEFT piece and filleting rounds the RIGHT arc (round face at x=19.5), with no error. Correction: it needs only TWO edges between A and B (ranks #0/#1) plus face B#1, not three or more with B#2, so it is more reachable than stated. The click on the piece listed first works, the other is wrong. I did not re-check the wheel-notch fixture through the kernel edgeNames (no duplicates among its line parts' stable names). The nearest-mid short-term fix needs the step to keep the picked mid; namedEdgeRefs overwrites a/b/mid, but the incoming ref has them from the part ref.

### 4. A lost edge of a `#k` face silently falls back to another face's edge

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:609-613 (`base()` strips a trailing `#n`, which may belong to a face name rather than the edge rank)

- **Case:** A fillet names the edge between face a and face side#1 (the second half or piece). That face or edge disappears. The fillet is applied to the edge between a and side, a different face, with no error.
- **Fix suggested:** Do the rank fallback only when the edge list really holds `<name>#k` siblings of one face pair, and keep edge rank and face suffix syntactically distinct.
- **Checked:** Now reproduced from a modelled part (t6.ts, second case): split hole, fillet the left arc's rim (end|...k), then insert a cut that removes the left arc. The fillet lands on the right arc's rim (end|...k#1), with no error or skipped. It happens in the direction where the lost name has no suffix and base() (facenames.mjs:610) strips the survivor's face suffix. The reach is narrow: the wrong edge is another piece of the same hole wall, and on an uncut circle tangent propagation would hide it. The first direction I tried was masked by finding 1 (the face name itself jumped). The comment at :608-609 intends 'same two faces' only.

### 5. Turning a body loses the names of its cone or freeform faces and the edges on them, even at 90 degrees

loud-fail; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:200-203 (box set to NaN on a turn), :337-341 (matched only if it is the one face of its type left)

- **Case:** Chamfer two hole rims, then add a Rotate. A later step that names an edge of either chamfer fails with 'line not found'.
- **Fix suggested:** Same as the rotation finding: carry by face correspondence for rigid transforms.
- **Checked:** t7.ts: chamfer two hole rims, fillet the edge between the top and one chamfer cone, then insert Rotate 90 or 30 before the fillet. The cones 'x_s_00N:corner:...' become x_s_010:0/1. The fillet is left out with outcome.skipped 'line not found (...corner... is not an edge of the body any more)' and the History row shows it; outcome.errors stays empty. Lines are facenames.mjs:165-169 (NaN box) and :253-256 (one-of-type only), not 200-203/337-341. It affects steps that existed before the turn was added, changed or removed. The unchecked one-candidate rule is harmless for a pure turn, which removes no face. See 10: the same root cause can also be silent-wrong.

### 6. When a face is cut in two, which piece keeps the name flips with a small size change

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:376-380 and :404-417 (the piece nearest the old box middle takes the name)

- **Case:** A block's top is split by a slot and a later step pulls 'the top'. Moving the slot by 0.2 mm across the middle makes the pull land on the other half.
- **Fix suggested:** Decide the piece by something stable, such as the side of the cutting feature it lies on, or keep both pieces answering to the old name and report the ambiguity to the user. This is a design question for the owner.
- **Checked:** t9.ts: pull the block top, then insert a slot before the pull. With the slot at x=13.9 the left half is raised; at 14.1 the right half is. No message. dec_stable_reference_mechanism option B (line 22) accepts that matching can be wrong when a face splits, but says the step is then shown as 'matched by place'; no such indication exists anywhere in app/src. So it is a known limitation whose promised warning was never built. The choice of piece is a design question for the owner. Current lines are :289-295 and :309-328.

### 7. Incremental rebuild loses a whole body: the cached extrude solid itself is given to the boolean on first build

silent-wrong; fix small; confirmed-reproduced. Where: interpreter.mjs:1416-1419 (prisms.set stores sld and returns the same sld); only the cache hit at :1409 returns deepCopy(kept.solid). Same pattern to check in ownSolid at :4134-4152 (loft, revolve, sweep), where both hit (:4143) and miss return the kept solid uncopied.

- **Case:** Open test/fixtures/ring-through.cad.json (two added extrudes and then cuts), then change the depth of the first extrude from 5 to 6. One of the two bodies disappears with no error. It stays gone at 7 and 8, and the survivor carries the first body's id. A fresh open of the same edited file shows both bodies.
- **Fix suggested:** Return deepCopy(sld) on the miss path whenever it was cached. Do the same for the solid handed out by ownSolid (both paths). Add an incremental-versus-fresh test on ring-through with a depth edit.
- **Checked:** t10.ts, through openSession + setStepParams on ring-through.cad.json: s_002 depth 5 to 6, 7 or 8 gives one body of 2703.36 every time. Reopening the file saved at depth 6 with caches cleared gives two bodies (5034.84 + 2703.36). Going back to 5 looks right again. The only message was about a lost edge constraint (r_108), once, and nothing about the body. Code confirmed: interpreter.mjs:1416-1418 caches sld and returns the same object, while the hit at :1409 returns a deepCopy. The ownSolid half (:4143 and :4148-4152 return the kept value uncopied, used at :1273, :1327, :1486) is by reading only. The most serious of the list: a whole body vanishes on an ordinary depth edit.

### 8. Face-fact cache ignores face orientation: after Subtract the pocket floor is named with an inward normal, and pushing it moves the opposite face

loud-fail; fix small; confirmed-reproduced. Where: facenames.mjs:79 and :116-131 (faceFactCache keyed by `quick|hashCode` and confirmed with IsSame, which ignores orientation); the cached normal n is returned for the reversed face.

- **Case:** Make a 40x30x10 block and a second body that pokes into its top from z=6, then Combine > Subtract. The pocket floor is listed as x_b:2 with normal (0,0,-1) although the face points up. Pushing that floor by 2 mm instead extrudes the BOTTOM of the block down to z=-2, with no error. A later whole-body Move drops the name x_b:2 (the floor becomes m:0), so steps that named it are lost. With 'keep tool' on, the floor c:2 also carries the wrong normal.
- **Fix suggested:** Put the face's orientation in the cache key (or store n relative to orientation and flip it on reuse). Names saved in existing files with the inward normal (x_b:2 style) need an alias or a check when changed. Add a test that every flat faceNames n agrees with normalAt().
- **Checked:** The inward normal is real, but the headline consequence is refuted for the app. t11.ts (block, second body moved up 6, Combine Subtract): the floor name x_s_004:start has n=(0,0,-1). compiler/body.ts stableOf requires q.n dot n of about 1, so the floor part gets NO stable name. Pull therefore stores only geometry (no fname), and pushing -2 or +2 moves the floor correctly, not the block's bottom. The bottom-moves case needs a hand-built ref with the inward n plus the name, which the pull tool never writes. What a user does get: the pocket floor has no lasting name, and a fillet on a floor edge (enames x_s_004:start|x_s_006:0) is left out with 'line not found' once a Move is inserted before it. Only untouched reversed tool faces are affected; the walls get new, correct names. The orientation-key fix is right. The note about saved files with inward names matters only for edge names.

### 9. Any cut on a lofted or revolved curved face merges its halves and drops both names

loud-fail; fix small; confirmed-reproduced. Where: facenames.mjs:318 (record used only when parents.length === 1); merged() at :238 handles only planes and cylinders; surf faces otherwise match only by an unchanged box.

- **Case:** Loft two circles (two half-cone faces a:2 and a:3), then subtract any notch. SimplifyResult makes the cone one face named k:4, with neither old name and no `also`. Inserting or editing such a cut earlier in history makes later steps that named an edge of the cone report 'line not found' or be left out.
- **Fix suggested:** When the record gives a face several named parents, give it one name and put the others in `also`, as merged() does for planes and cylinders, including for surf faces.
- **Checked:** t12.ts, app loft of two circles: fillet the top rim (x_s_004:1|x_s_004:3), then insert a new body plus Combine Subtract notch before it. The two cone halves x_s_004:2 and :3 become one face x_s_008:3 with no also, and the fillet is skipped with 'line not found'. It also happens on a chamfered-rim cone (t13.ts). Revolve was not tested. The fix is sound (facenames.mjs:318 parents.length === 1).

### 10. Turning a body drops names of cone, torus, sphere and spline faces, and the replacement names depend on the angle

silent-wrong; fix medium; confirmed-reproduced. Where: facenames.mjs:166 (a turn gives a surf name a NaN box) and :253-255 (matched only if it is the one face of its type). The transform's own kernel record is not read.

- **Case:** Rotate two lofted bodies, then fillet a rim edge (its name includes a rank name r:2 of the turned cone face). Change the angle from 30 to 120 or 210: the round is left out with 'line not found (a:1|r:2 is not an edge of the body any more)'. Even one loft (two half faces) loses both names on any turn (a:2, a:3 become r:0, r:1).
- **Fix suggested:** For rigid motions carry names by the builder's ModifiedShape or face order (a transform keeps face order) instead of by boxes.
- **Checked:** UPGRADE: the wrong-face match the auditor did not observe does happen. t8.ts: plate with two chamfered holes (radius 3 and radius 2), Rotate 30, fillet the top rim of the small hole's chamfer (enames x_s_002:end|x_s_009:1). Then change only the angle to 120 or 210. The fillet moves to the LARGE hole (rounded cone width 8.33 at the large hole's position, removed 0.08 instead of 0.06), with no error, skipped or message. Back at 30 it is right again. The rank names x_s_009:0/1 are handed out by position (key at facenames.mjs:330, :383-385), so a lost name is reused for another face. Same root cause as 5, but it should be rated silent-wrong. The fix must carry names through turns; merely dropping them is not enough while rank ids can be reused.

### 11. The boolean record is one hop only, so steps made of two or more booleans silently fall back to place matching

loud-fail; fix medium; confirmed-reproduced. Where: booleans.mjs:17-33 and :53 (only the first argument, keyed to the immediate input); facenames.mjs:318 (no chain walk); multi-boolean steps at interpreter.mjs:2356 (cutAll with several cutters), :2366 (combine), :1897 (faceTilt). fuseMany (booleans.mjs:63) records nothing.

- **Case:** Subtract two tools in one Combine from a face that only the record could follow (a trimmed cone or spline face): its parent is an intermediate face that no name knows, so it gets a new name.
- **Fix suggested:** Compose the records across the booleans of one step (resolve parents transitively until a face in prev.byHash), and record the tool argument too.
- **Checked:** A user-visible loss is now demonstrated. t15.ts, twisted ruled loft between two squares (four spline side faces), two notch bodies: subtracting both in ONE Combine loses x_s_004:side:d/e_002.s2 (replaced by new x_s_009 rank names). Doing the same in TWO Combine steps keeps it. One tool keeps every name. No error at the combine; a later step naming that face or its edges would fail. booleans.mjs:17-33 and :53 confirmed. fuseMany records nothing (by reading).

### 12. keptBoolean, lineage and apartKept are keyed by address-based hash codes of shapes they do not keep alive

cosmetic; fix small; confirmed-by-reading. Where: interpreter.mjs keptBoolean (about :2650-2660, key = solidKey of inputs = hashCode + quick box); booleans.mjs:13 lineage is keyed by hashCode, appends to old entries and is not cleared by clearKernelCaches.

- **Case:** Theoretical: a freed tool solid's address is reused by a new tool with the same quick box, and the old boolean result would be returned.
- **Fix suggested:** Store the input shapes in the cache entry and confirm with IsSame on a hit, as solidInfos does.
- **Checked:** Confirmed structure only: bodies.mjs solidKey is hashCode plus quick box, keptBoolean stores only the result, lineage is keyed by hashCode and appends, and clearKernelCaches (interpreter.mjs:4158) does not clear lineage. No wrong result observed and I did not try to provoke hash reuse. If reuse did happen it would be silent, but treat it as hardening, not a finding for the owner's list.

### 13. Extrude with several figures: ':end' (and ':start', sides) goes to whichever coplanar cap has the lowest coordinates, not to the main figure

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:336-380 (greedy loop over faces sorted by centre; a flat role tests only the plane, line 366, no containment); interpreter.mjs:1395 (only the main figure gets caps)

- **Case:** Cut two blind holes A (x=20) and B (x=35) in one step, then push the floor of A (name x_h:end). Later add a third hole C at x=8 to the same cut (moving a figure left of A has the same ordering effect by the code). C's floor takes x_h:end, A becomes x_h:0 and B x_h:1. The unchanged push step now deepens C. A sketch placed on that floor would follow the same way.
- **Fix suggested:** Name each sibling figure's caps by its own identity (start/end plus that figure's sketch id or a side id), require a plane role's face to hold the role's point or lie within the figure's box, and assign best role-face pairs globally instead of face by face.
- **Checked:** Ran verify1/p13b.mjs (app commands). A legacy-shaped two-figure cut (params.also), Linked; pushed floor A (x_s_200:end). Dragging circle B to x=8 gives x_s_200:0 to (8,10) as if it were the other floor and x_s_200:end stays on A in that run (A had already been pushed). Before the drag B was x_s_200:0. The lowest-coordinate rule itself is at facenames.mjs:337 and :366, with no containment test; steal.mjs shows 'end' going to the figure with the lowest x. REACHABILITY IS MUCH LOWER THAN CLAIMED. The Extrude gesture never makes a multi-figure step: separate figures become separate steps (operations.ts:1408-1412, in_353), confirmed in p14.mjs. No command adds a figure to an existing step, so 'later add hole C' cannot be done. It only applies to files from before in_353 and model-generator steps (modelparts `also`). The fix is fine but low priority.

### 14. A pushed face's name jumps to another face on the plane it left

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:291 (a face not containing the name's point is still accepted, at +1e6) and :302 (names placed one by one in old order); the pulled rescue at :414 then never applies because the name is already taken

- **Case:** Two pocket floors at one depth, A named x_h:end and B x_h:0. Push A deeper. x_h:end moves to B's untouched floor and A is renamed x_h:0, so every later step or sketch that meant A now acts on B.
- **Fix suggested:** Run the pulled rename before plane matching, or match in two passes (point-in-box first, for all names) so a fallback match never takes a face another name or the pull has a better claim on.
- **Checked:** The most serious of the set, reached with ordinary gestures. verify1/p14.mjs: block, two circles cut (two steps, s_103 and s_104), push floor B (x=35) by 3. The names SWAP: x_s_103:end (A's) moves to B's floor at (35,10,7) and x_s_104:end to A's untouched floor (20,10,4). Pushing A instead keeps them, so it depends on the order of the names. p14b.mjs: push B, then push A (stored fname x_s_104:end), then suppress the first push. The second step now pushes B instead of A, errors {}. p17.mjs shows the same swap between pieces of a split face. Cause: facenames.mjs:291 accepts a face that does not hold the point, names are placed in old order (:302), then the pulled rescue (:414-418) hands the leftover name to the pushed face. It affects any two level coplanar faces of one body (boss tops, pocket floors). No later guard: the name overrides point/plane. Not deliberate. A two-pass match (point-in-box for all names first) or holding back the names on the pulled face fixes it. Note that c is the box middle, so a concave face or ring can still contain another face's point.

### 15. Revolve cone and other curved faces are rank-named; an added profile edge moves a fillet to a different edge

silent-wrong; fix medium; confirmed-reproduced. Where: facenames.mjs:727-800 (revolveRoles names only edges parallel or square to the axis; twist or advance names nothing); rank at :330 and :385

- **Case:** Revolve a profile with a wall and a chamfer-like cone above it, and fillet the edge between the cone (v:0) and the wall (v:side:b). Edit the sketch to add a second slant at the bottom. v:0 is now the bottom cone, and the fillet is made on the bottom edge.
- **Fix suggested:** Give revolve roles to slanted and arc profile edges (side:<id> for cone, sphere and torus faces, matched by their box as loftRoles does).
- **Checked:** verify1/p15.mjs: revolve with two cones, fillet the edge x_s_100:0|side:s2 (z=4). Drag ONE profile corner so the lower slant is upright. The fillet moves to z=8 (round faces z 7.88..8.11), errors {}. Correction to the scenario: a user cannot add an edge to an existing step's profile (no command changes step parts), so 'add a slant' as written is not reachable. A corner drag that turns a cone into a cylinder is enough. Rank at facenames.mjs:383-385; revolveRoles :742-754 names only parallel and square edges.

### 16. Sweep sides on a curved path are all rank names, which swap when the profile gains a corner

silent-wrong; fix medium; confirmed-reproduced. Where: facenames.mjs:840-851 (sweepRoles gives side names only for a single straight path)

- **Case:** Sweep a square along an arc, then add one corner to the square. The rank name that meant one curved wall now means another. A wall push or an edge fillet that named it would follow the wrong one (inferred from the name move; I did not run such a step).
- **Fix suggested:** Name sweep sides by profile side id, using the kernel's generated-from record of the sweep or sampling each profile edge carried to the path's end.
- **Checked:** verify1/p16.mjs: rectangle swept along an arc, fillet the edge x_s_100:1|x_s_100:end (top wall at the end cap). Drag one profile corner so the top is slanted. Name w:1 now means the inner cylinder r=18, and the fillet moves from (0.15,20,1.85) to (0.14,18.14,0.06), errors {}. Correction: 'gains a corner' is not reachable for an existing step; a corner drag is. sweepRoles facenames.mjs:847-848 names sides only for a single straight path.

### 17. Split faces and extra pocket floors are ranked or take a role greedily, so adding a slot reshuffles them

silent-wrong; fix medium; confirmed-reproduced. Where: facenames.mjs:366 (one face per flat role), :321-327 (the lineage record gives the old name to one piece only), :385

- **Case:** Cut two slots across a block top in one step (x=20 and x=40). The top pieces and floors are named x_c:start, x_c:0, x_c:1 and x_c:end. Add a third slot at x=8. x_c:1 moves from the right-hand top piece to a slot floor, and x_c:end moves to the new slot's floor. A push that named x_c:1 would now push a floor.
- **Fix suggested:** Name pieces from the lineage record as <parent>#k ordered along the parent, keep cap roles off faces that have a lineage parent, and name sibling floors per figure.
- **Checked:** hol.mjs re-run shows the claimed reshuffle, but 'add a third slot to one step' is not reachable (see 13). With separate slot steps, inserting a slot did not rename the others (p17.mjs). It IS reachable with a single comb-shaped figure, Linked (p17b.mjs): moving a prong in the sketch makes x_s_500:1 and x_s_100:start swap between the middle and right top pieces, errors {}. The cap role 'start' also lands on a split top piece (facenames.mjs:366). Same root as 15/16/18 (rank) plus greedy role claim.

### 18. Round inner faces of a hollow are rank names and shift when another edge is rounded

silent-wrong; fix small; confirmed-reproduced. Where: facenames.mjs:630-633 (shellRoles keeps only flat faces)

- **Case:** Round two upright edges, then hollow; the inner rounds are h:5 and h:6. Go back and round a third edge. h:6 now means the new corner and the old h:6 face is h:7, so a step naming h:6 or an edge of it moves to another corner.
- **Fix suggested:** Add twin roles for cylinder faces in shellRoles (same axis, radius plus or minus the wall thickness), named in:<outer name>.
- **Checked:** PARTLY REFUTED as worded. In the app, an inward hollow made after rounds goes in front of them (graph.ts:767, early) and the remade inner rounds are named by their neighbours (x_s_102_in0:corner:...), which stayed stable when a third edge was rounded (p18.mjs). hr.mjs is kernel-only for that case. The rank-name defect is reachable elsewhere: (a) p18c.mjs: two through holes then an inward hollow, inner cylinders x_s_502:7/:8; inserting a third hole before the hollow makes :8 move from x=25 to x=10 and :7 disappear. (b) p18b.mjs: outward hollow of a rounded block, x_s_102:6 moves to another corner after a third edge is rounded before it. No errors in either. The proposed cylinder twin roles in shellRoles would cover both.

### 19. Two faces can be given the same role name

silent-wrong; fix small; confirmed-reproduced. Where: facenames.mjs:336 and :377 (the used counter is keyed by role index, not by role name)

- **Case:** Two figures of one extrusion whose sketches carry the same side id produce two faces both named x:side:L, and refOfName takes the first. I did not find an app gesture that makes such sketches (region pieces appear to get distinct derived line refs), so this is latent.
- **Fix suggested:** Count #k by the final name string, and add a uniqueness assertion at the end of nameFaces.
- **Checked:** NOT latent. verify1/p19.mjs and p19b.mjs: app Loft with 'Split to match' between a 40x5 rectangle and an 8-corner outline gives TWO faces named x_s_103:side:d/e_101.s0+ (one flat at x=15, one surf at x=30), errors {}. Root is loftmatch.ts:53: splitting the same side twice reuses the '<id>+' suffix, so two side ids are identical; nameFaces counts #k by role index (facenames.mjs:336,376-377), so it does not disambiguate. refOfName takes the first. Fix both (unique split suffix, and count by name string). Changing the suffix needs a legacy alias. In the same run most other sides were surf, and some fell to rank names without Ruled.

### 20. Text side names are by glyph position, so editing the words can move a wall name to another letter

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/operation/text.ts:42 (sideRef = <text id>.g<glyph index>c<contour>s<side>); floors of letters other than the main figure are rank or greedy names

- **Case:** Cut a text, sketch on or push a wall of the second letter, then insert a letter at the front. g1 is now the previous first letter, so the same name would resolve to another letter's wall.
- **Fix suggested:** Give glyphs persistent ids that survive insertion and deletion.
- **Checked:** verify1/p20b.mjs: text 'IL' cut into a plate, fillet the corner of I (x_s_101:side:d/t_001.g0c0s0|s1 at x=1.43), type H in front. The fillet is now on H's corner (x=-10.57), errors {}. Caveats: the extrude step following letters by reading order is DELIBERATE and accepted (dec_feature_text, text.ts textFollowed), so the step itself moves too; the names just follow. A wall PUSH on a linked letter is refused by the app ('This side follows the sketch...'), so only rounds, chamfers, sketches and constraints apply. The claim that other letters' floors are rank names is wrong for new extrusions (one step per letter, each gets :end). Persistent glyph ids would change a decided behaviour: ask the owner.

### 21. `#k` in an edge name is position order, so a fillet or chamfer moves to another edge when the pieces between two faces change

silent-wrong; fix large; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:590-595 (sort by midpoint rounded to 0.001, then `#k`); namedEdgeRefs facenames.mjs:601-607 takes the exact name

- **Case:** A notch splits the top front edge of a block into two pieces, and you fillet the right one. You then edit or add an earlier cut that makes a second notch to the left. The fillet is now on the middle piece. Changing an earlier rotate step from about 0 to 180 degrees likewise rounds the other piece.
- **Fix suggested:** Tell the pieces apart by what does not depend on position, for example the faces that meet each piece's end vertices, or kernel edge lineage. Keep `#k` only as a legacy alias in `also`. When a `#k` name is ambiguous, say so instead of picking.
- **Checked:** verify1/p21.mjs (helpers e.mjs): notch at 10..12, fillet the right piece (#1, x=21), add a notch at 3..5 and drag it before the fillet in History. The round moves to x=7.5, errors {}. facenames.mjs:591-595; exact name match at :605.

### 22. Losing a `#k` piece silently rounds every other edge between the same two faces

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:609-615 (base-name fallback, flatMap over all matches)

- **Case:** A top front edge is in three pieces and you fillet the right one (`#2`). An earlier cut is widened so that the right piece no longer exists. Both remaining pieces get filleted instead of the step saying the line is gone.
- **Fix suggested:** Allow the fallback to all pieces only when the pieces were merged into one, or when the step named all of them (the rim halves case). Otherwise raise `line not found`.
- **Checked:** verify1/p22.mjs: three pieces, fillet #2. Widening the second notch to the end (Linked) puts rounds at x=1.5 and x=7.5, neither picked, errors {}. Suppressing that notch step also rounds 0..3 as well as the merged 5..30. facenames.mjs:610-613. The fallback was added on purpose for merged and halved rims (comment :608-609), so the narrower rule in the proposed fix is the right shape.

### 23. A half of a round wall takes the other half's name after a cut, and its rim fillet follows

cosmetic; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:376 (`#n` given in the order faces are met for one role), used by edge names at facenames.mjs:580-595

- **Case:** Extrude a circle. The wall is two faces, `side:c` and `side:c#1`. Fillet the top rim half on `side:c#1`, then put an earlier cut that removes that half. The surviving half is now called `side:c#1`, `side:c` is gone, and the fillet rounds the surviving half.
- **Fix suggested:** Assign `#n` to two-half faces by their side relative to the seam or by kernel lineage, so a surviving half keeps its own name.
- **Checked:** The name swap is real (#n is given in face order, facenames.mjs:376), but the claimed harm is REFUTED. Picking one rim half and filleting rounds the whole tangent rim (p23.mjs: 13.2 mm3 removed, which is the full circle). After either half is cut away, rounding the survivor is what the user had (vol 1564.2 both ways, p23b.mjs). The app treats the two halves as one wall elsewhere (body.ts, isWallNamed). It matters only as an enabler of 24 or for non-tangent arc pieces.

### 24. The base-name fallback also strips a face's own `#n`, so a lost edge can resolve to the other face's edge

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:611 (`base = n.replace(/#\d+$/, "")`)

- **Case:** A step names `end|side:c#1`, where the trailing `#1` belongs to the face and not to the edge piece. Once that edge is gone, the lookup returns `end|side:c`, the edge of the other face, although the comment says a lost name is never another edge.
- **Fix suggested:** Keep the edge rank syntactically distinct from face ranks (or parse the two face names first) and strip only the edge rank.
- **Checked:** Now reproduced through the app (verify1/p24.mjs, p24b.mjs): cylinder, slot across the middle, fillet the top arc of the +y piece (end|side:k#1, where #1 is the FACE's rank). Cut 3 mm off the top of that piece and drag the cut before the fillet. The only remaining edge is end|side:k on the other, disconnected piece; the fallback strips '#1' and rounds it at y=-6, errors {}. facenames.mjs:610-611. Needs #n on the last face of the sorted pair.

### 25. A sketch constraint leaves an edge that did not change and moves to whichever edge now holds its old `#k` name

silent-wrong; fix small; confirmed-reproduced. Where: app/src/operation/anchors.ts:327-330

- **Case:** A sketch is constrained to the right piece of a split edge (`A|B#1`). A new notch further left renumbers the pieces. The right piece is unchanged but is now `#2`, so the constraint jumps to the new `#1`, the middle piece, and the sketch is solved against it.
- **Fix suggested:** Fix the piece naming (first finding). Until then, when the part at the old ref is still there with the same base name, keep it instead of following `#k`.
- **Checked:** Full model, not a hand-built scene (verify1/p25.mjs): a Midpoint constraint from a drawn corner to the right piece (#1). A second notch added earlier renumbers, and the corner jumps from x=21 to x=7.5 although that edge did not change. lost [] and errors {}. anchors.ts:325-330. The proposed short-term fix (keep the old ref) collides with the deliberate rule at :325 (in_3037 item 23), so limit it to names that differ only by #k. For on-line, parallel or distance on collinear pieces the drawing would not move; midpoint does.

### 26. A constraint whose named edge is gone moves to a lookalike edge without saying so

silent-wrong; fix small; confirmed-reproduced. Where: app/src/operation/anchors.ts:329-367 (similarity fallback runs even when `kept.name` is set)

- **Case:** A sketch is held to a body edge. A change removes that edge and another parallel edge lies nearby. The constraint is re-attached to it and is not listed as lost. Fillets (facenames.mjs:612) and Project (projection.mjs:271) refuse in the same situation.
- **Fix suggested:** When `kept.name` is set and the model has edge names, report the constraint as lost (or at least tell the user it moved) rather than guessing.
- **Checked:** verify1/p26.mjs: a midpoint constraint on the bottom front edge; a strip cut removes that edge and the relation re-attaches to x_s_100:side:s0|x_s_500:end, 2 mm higher, with lost [] and no message. In this run the drawn corner did not move, since the lookalike projects to the same spot. The geometric fallback is deliberate (comment on rebindAnchors), but accepted dec_stable_references says a fallback match is shown as such and never silently attached. So reporting it is what was decided, not a new owner decision.

### 27. When a slot splits a face, the original name can jump to the other side, and edge fillets on it go along

silent-wrong; fix medium; confirmed-reproduced. Where: face naming in app/src/compiler/kernel/occt/facenames.mjs (split faces); the edge name built from it at facenames.mjs:595

- **Case:** A slot splits the front face of a block and you fillet the top edge of the left piece. You move the slot from x=20..22 to x=8..10. The fillet is now on the right side of the slot.
- **Fix suggested:** Decide which piece keeps the name by a rule that does not flip with size (for example the side of the cutting tool's faces). Cross-check with the face-naming audit.
- **Checked:** verify1/p27.mjs: Linked slot at 20..22, fillet the top edge of the left piece (round at x=10). Move the slot to 8..10 and the round is at x=20, errors {}. The rule is that the piece holding the old face's middle point keeps the name (facenames.mjs:289-294). Which piece should keep it is a judgement call. Needs Linked (new extrusions start unlinked) or an edit to an earlier step.

### 28. Project on a `#k` edge follows the renumbering too

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/projection.mjs:269-272; app/src/interaction/project.ts:71-75

- **Case:** You project the right piece of a split edge into a sketch, then add a notch to the left. The reference line is redrawn from the middle piece.
- **Fix suggested:** Same as the first finding.
- **Checked:** Now run (verify1/p28.mjs): a reference projection of the right piece (#1, drawn 12..30). After a second notch is added earlier, the projected line is redrawn 5..10, record.lost empty, errors {}. projection.mjs:269.

### 29. Steps with no edge names still take the nearest edge within 35% of the body diagonal

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/interpreter.mjs:736-771 (rank, slid, signature, then nearest)

- **Case:** A file saved before edge names existed, or a step whose `enames` entry is empty: after an edit removes its edge, another edge up to 0.35 x diagonal away can be rounded if it is 1.5 times closer than the next one. Newly picked edges did carry names in every fixture checked, so this is mainly old files.
- **Fix suggested:** On opening an old file, write the names into the steps that resolve exactly, and attach a note whenever the nearest-edge fallback is used.
- **Checked:** verify1/p29.mjs: a fillet step with no enames (the shape of an old file). Cutting away a 1 mm strip along the front moves the round to the edge at y=1 (round near y=1.29), errors {}. The same step with enames says 'line not found'. When two candidates tie (2 mm each) it refuses, so the 1.5x rule does guard some cases. Old files, or lines the app has no stable name for, only; I did not find a current pick that yields an unnamed edge. It is deliberate fallback (in_173), but silent, against dec_stable_references. interpreter.mjs:752-771.

### 30. Pulling one face edits another face's earlier pull when both are level on the same body (item 11 only partly fixed)

silent-wrong; fix small; confirmed-reproduced. Where: app/src/interaction/faceedit.ts:228-241 (endOfPrism), reached from :432

- **Case:** A U-shaped body from an unlinked extrusion, with the left arm top at z=10 and the right at z=20. Pull the left top up 10, so both are at 20. Then select the right top and pull up 5: the left arm goes to 25 and the right arm stays at 20.
- **Fix suggested:** In endOfPrism, when the step has an fname and the face has a stable name, require them to match (including fothers and stableOthers).
- **Checked:** Script scratch:verify2/p30.ts, U-shaped body, linked:0 (the UI default), both pulls through startOp/opCommand. The first pull of the left top (+10) made pushPull s_003 with fname ...s6. Picking the right top (name ...s2) gave edit {stepDepth s_003} and command setStepParams s_003 depth 15. The left arm went to z=25, the right stayed at 20, with no error. endOfPrism (faceedit.ts:228-241) compares the body but never fname. The proposed fix looks sound: the pulled face keeps its name after the pull. Also match fothers and stableOthers.

### 31. Sketch on a face follows the face only along its normal: a hole silently vanishes when the base moves sideways (item 6a open)

silent-wrong; fix large; confirmed-reproduced. Where: app/src/compiler/kernel/occt/interpreter.mjs:1246-1260; app/src/compiler/graph.ts:287

- **Case:** 40x40x10 block with a 5 mm radius, 4 deep hole sketched on top at x=10. Edit the base sketch to move the rectangle 30 mm in x. The hole is gone, with no error, note or 'adrift' message.
- **Fix suggested:** Large: keep the figure in the face's own frame (its edges or corners). Small interim: raise a note when a cut removes nothing, or when the figure no longer lies on the named face.
- **Checked:** p31.ts: disc with a hole sketched on top, disc centre moved 40. Volume went 12365.31 -> 12566.37 (hole gone), no errors, no adrift, no kernel note. Narrower than stated. UI extrusions of lines and circles are unlinked (operations.ts link0 gives linked:0), so this needs Link turned on; p31 omits linked, which means linked. Known open item (review 6a; roadmap lists it as a large decision of its own). dec_sketch_on_face_follows_body promises follow only for whole-body move, turn and scale. Keeping an undimensioned sketch in place is normal CAD; the real defect is the cut that removes nothing with no word. Not a face-naming loss.

### 32. Fastener holes keep no face name: thickening the plate leaves the hole at the old height (item 5 open; the nut pocket behaves alike)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/operation/fasteners.ts:333-355 (receiverSteps: bare drawn plane at spot.centre; revolve with numeric ax..dz)

- **Case:** Cut an M4 clearance hole in the top of an 8 mm plate, then change the thickness to 20. The hole now opens only from the bottom face, 8.5 deep. The top face it was cut on is closed again.
- **Fix suggested:** Draw the hole on a plane tied to the face (planeForDrawing plus face name) and derive the revolve axis from that plane; on a round wall record the wall name, angle and distance.
- **Checked:** p32.ts via cutReceiver, then the extrusion depth changed 8 -> 20. Clearance hole: volume 47864.81 (a through hole is 47681.9), a new face facing down at z=8.5, mouth closed, no error. The nut pocket likewise ends buried (faces at z=4.8 to 8.5 under a 20 mm top). Correction: pulling the top face up 12 in the UI does work (hole stays through, 47681.91; nut pocket keeps its floor, per in_3017). The failure needs the step's number changed (History/reopen extrude, or anything else that moves the face outside a face pull).

### 33. Mirror planes (and, by the same storage, turn, scale and circular-repeat pivots) are world numbers (item 20 open)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/interaction/mirror.ts:88-91 (px..nz); app/src/interaction/operations.ts:1475-1476; app/src/interaction/pattern.ts

- **Case:** Mirror a 40 mm block across its end face, then lengthen it to 60 in the sketch. The plane stays at x=40, so the two halves overlap instead of giving a 120 mm part.
- **Fix suggested:** Save the name of the face or edge the plane or pivot was put on and resolve it in the kernel; lost name is an error.
- **Checked:** p33.ts: startOp 'mirror' with body + top face gives a pattern step with px..nz (pz=10). Extrusion depth edited 10 -> 20: volume stays 16000 (mirroring in the top face would give 32000), no error. No decision says the plane is meant to be fixed (dec_mirror_copy is provisional). Rotate, scale and circular pivots: not run.

### 34. Revolve axis is stored as point and direction only (item 19 open)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/interaction/revolve.ts:80-94 (ax,ay,az,dx,dy,dz)

- **Case:** Revolve a profile about a centre line of the sketch or a face edge, then move that line: the profile moves and the axis does not.
- **Fix suggested:** Store the line's ref or the wall or edge name and read the axis from it in graph.ts.
- **Checked:** p34.ts: revolve a rectangle about a separately drawn line (startOp 'revolve'), then move the line 4 mm. Volume unchanged at 1809.56 (about the moved line it would be 1206.4), no error. The step keeps only ax..dz; the chosen line's ref is not stored at all. A revolve is always linked (scene.ts:138), so the profile does follow its sketch. Correction to the scenario wording: here the line moved and the profile stayed. The orb can be placed freely, so keep numbers as the fallback when adding a line ref.

### 35. Mates find faces by likeness and never by name (item 24 open)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/operation/mates.ts:126-153 (findFace), 104-112 (the relation keeps point, direction, radius)

- **Case:** A lid flush on the lower of two parallel steps a few mm apart. An edit moves the upper step past the remembered position: the mate takes the other face. Flat-face findFace has no clear-winner rule, unlike findFeature at :189, and accepts anything within 10 mm.
- **Fix suggested:** Record each face's lasting name on the relation, try it first, and report 'lost' when it is gone.
- **Checked:** p35.ts: stepped block (tops at z=10 and 13), standing flush mate of a lid on the lower step, then push the LOWER step down 5 with the app's pull. The lid jumped to the upper step (z=13) instead of following to z=5, and the message said 'the standing mates were put back with the change'. With -1.4 it followed correctly (8.6). Easier to hit than described: no need for the upper step to move. mates.ts findFace (126-153) scores by distance only and has no clear-winner rule.

### 36. Drawing dimensions re-attach to the nearest like line in the view (item 25 open)

silent-wrong; fix large; confirmed-reproduced. Where: app/src/operation/drawingdim.ts:83-101

- **Case:** A slot moves by about its own width. The dimension attaches to another line pair within 10% of the view size and shows a plausible number.
- **Fix suggested:** Carry edge names into the view's lines and match by name before position.
- **Checked:** p36.ts: real kernel views (askViews) and withDimension/dimensionItems, slot sketch linked and moved. A 6 mm width dimension after moving the slot by its own width (6) reads '0 mm', not lost. With a second slot nearby, moving by -10 reads '16 mm', not lost. Also contradicts dec_drawings, where 'tie dimensions by lasting names' is marked decided (in_2710); operation/drawing.ts:54 says view lines have no names. The '0 mm' case shows both ends can resolve to one line; rejecting that is a cheap interim guard.

### 37. Two-distance chamfer and variable fillet can swap ends after an upstream edit (16 mostly fixed, 17 open)

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/interpreter.mjs:1964-1968; app/src/compiler/graph.ts:1037 (stationsOf), interpreter.mjs:1943

- **Case:** Chamfer: if the recorded dface name is lost, the kernel silently falls back to the recorded direction (dot >= 0.2), which after an earlier turn picks the other face. Variable fillet: nothing records which end is the start, so redrawing the edge the other way swaps the sizes.
- **Fix suggested:** Chamfer: a lost dface name is an error. Fillet: record the face name at the start end.
- **Checked:** Variable fillet half REPRODUCED (p37.ts): fillet of a vertical edge, size 1 at one end and 3 at the other, then push/pull the BOTTOM face down 7 in the UI. On edges (0,0) and (0,20) the ends swapped (low end 1 -> 3, high end 3 -> 1), no error. Edges (40,0) and (40,20) kept theirs; top pull and depth edit kept all four. So it depends on the kernel's edge direction after the rebuild; no redrawing is needed. Chamfer half: by reading, practically unreachable. The dface face is part of every selected edge's lasting name, so a lost dface name normally makes namedEdgeRefs (facenames.mjs:600-613) error first; the fallback is deliberate (in_3071). Edge names that end in a face rank could slip through (not tried).

### 38. A named round-wall pull still chooses its body by the stored centre (item 14 remainder)

loud-fail; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/interpreter.mjs:4209 (LOCAL.cylRadius), placesNow and runOn

- **Case:** Pin inside a sleeve, or a body moved upstream: a plain (not floated) named wall pull is run on whichever body's box holds the old centre.
- **Fix suggested:** Use the named wall's point (wallFit) for every named cylRadius and cylMove.
- **Checked:** Severity corrected from silent-wrong. p38b.ts: pin moved by a Move step into a sleeve's middle, pin wall pulled (named), then the Move edited 40 -> 80: the step errors 'round face not found' though the wall exists, and the pin loses the pull. With the pin alone it works. namedCyl puts in the named wall's numbers, so the wrong body cannot silently take it unless the walls coincide. The proposed fix (use wallOfStep for every named cylRadius/cylMove) was tried with an in-memory loader patch (h38.mjs): the error goes and volume is right (1539.38).

### 39. Constructions made from a face or corner keep nothing and do not follow (items 21, 26, 28, 31, 6d open)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/interaction/operations.ts:1369-1377 (offset plane); app/src/interaction/curveplane.ts:79-95; app/src/interaction/loft.ts (loftShift index); app/src/interaction/actions.ts:327-333 (region skip index); app/src/operation/pivot.ts; app/src/operation/commands.ts:432

- **Case:** An offset or tangent plane from a body face stays put after the body changes. A loft start corner shifts when a corner is added. Deleting a regions-combine piece is stored as an index. A joint pivot is a fixed axis. Moving one figure off a face-tied plane drops the face tie.
- **Fix suggested:** Store the face name or corner ref and resolve it first.
- **Checked:** Only the offset plane was run (p39.ts): offset 5 from the top face, block made 30 tall, the plane stays at z=15 inside the body, keeps no face, no word. This matches what was built (dec_normal_cad_sketches: 'a drawn plane of its own'; a face offset has no parent), so it is a missing feature more than a regression. Loft start index, region skip index, joint pivot and transformFigure dropping 'face' were only read or not rechecked. The region skip index (actions.ts:327-345, x_<combine>.<k>) deserves its own test, since it can drop a different piece.

### 40. Project matches curves by likeness, and a sweep along a body edge uses a positional ref (items 22 second half, 33 open)

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/operation/projection.ts (carried/unlike); app/src/compiler/graph.ts:236-246 and 716-718

- **Case:** Two equal holes in a reference projection swap identity, so dimensions move to the other one. A sweep path picked from a body edge is decoded from coordinates in the ref and does not follow the body.
- **Fix suggested:** Send each projected curve's source edge name; store the edge name on a sweep path.
- **Checked:** Projection half REPRODUCED (p40c.ts): two equal holes at x=15 and 25, Reference projection of the top face via projectCommand, both holes moved +7. Curve k0 went to x=32 and k1 to 22: identities swapped, no error. It happens when features move more than half their spacing. Sweep half REFUTED (p40.ts): a sweep along a body edge cannot be made. The command is refused with 'a line of the path is gone' (graph.ts:716 uses the plain lookup, not namedEdge), and the waiting sweep only picks drawn lines (operations.ts:308). startOp accepting a body edge and then refusing is only a minor message bug.

### 41. A clicked flat face can get another face's name (matched by the average of its triangle vertices), so push/pull changes the wrong face

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/body.ts:116-139 (stableOf); app/src/compiler/kernel/occt/evaluate.mjs:457 (flat faces serialised without lo/hi); consumers app/src/interaction/operations.ts:1021 and :1421, app/src/compiler/compile.ts:377

- **Case:** Open the fixture hole-pin-coaxial and pull the large top face (238 mm2, body x_s_084). The step records fname x_s_007:end, which is a 9 mm2 face of another feature, and that small face moves instead. No message appears.
- **Fix suggested:** Do not re-match by position. Have evaluate give each result face its name by face identity, since nameFaces already has them in face order. As a smaller step, send lo/hi for flat faces from evaluate.mjs:457 and have stableOf pick by box difference first, with the middle only as a tie-break. Fix adapter.ts and merge.ts types to match. The smaller step is read-only reasoning, not tried.
- **Checked:** Own app-only reproduction, p41c.ts: a 40x40x10 plate with a hole at x=35 and a SEPARATE 3x6x10 block beside it at x 40.5..43.5. Clicking the plate top shows the block's name (x_s_029:end). Pulling +2 grew the small block (180 -> 216) and left the plate, although the step says fbody = the plate. No message. No later layer guards it, and this is very reachable (two parts of equal thickness). Correction to the fix: sending lo/hi alone does NOT fix this case (tried with in-memory patch hooks.mjs: still wrong). Box-first selection in stableOf plus lo/hi does fix it (BOXFIRST=1: plate pulled, 18596.81). Carrying the name by face identity is better still; boxes are NaN or absent after a turn. stableOf also ignores which body a name is on.

### 42. Ring and island in one plane (annular groove) both get the outer face's name; the fix for this (in_3041) never runs

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/body.ts:123-132 (box tie-break needs q.lo/q.hi); app/src/compiler/kernel/occt/evaluate.mjs:457 (drops them for flat faces)

- **Case:** Make a 40x40x10 block and cut an annular groove (radius 5 to 10, depth 3) into its top. Click the centre island and pull it. The outer ring face changes and the island stays.
- **Fix suggested:** Same fix as above. Passing lo/hi at evaluate.mjs:457 revives the existing tie-break. Add a test through bodyParts, not only nameFaces.
- **Checked:** p42.ts: ring groove r5..10 cut into a block via planeForDrawing + extrude cut. Both top faces show x_s_013:end, and clicking the island pulls the outer ring (+1285.84; the island is 78.5). Kernel names x_s_013:end and x_s_017:start share c=(20,20,10) and reach body.ts without lo/hi (evaluate.mjs:457). With lo/hi passed (in-memory patch hooks.mjs) the island gets x_s_017:start and pulls +78.54, so the proposed fix works for this case. Same root as 41.

### 43. Inserting a step before a gear renumbers the gear's steps, so later steps lose the gear's faces

loud-fail; fix medium; confirmed-reproduced. Where: app/src/operation/gearscene.ts:202 and :270 (nextId inside apply); app/src/operation/planetary.ts:232 (same pattern, read only); app/src/operation/history.ts:121-125 and :165-187

- **Case:** Make a block, then a gear, then pull the gear's top face. Go back to before the gear, turn Insert on, add a second box and return to the end.
- **Fix suggested:** Store the allocated step ids in the gear and planetary command when it is first made, and use them on every replay. Commands in old files without them keep today's allocation.
- **Checked:** p43.ts and p43b.ts. Worse than stated. Gear, then the ordinary UI pull of its top (which edits the gear step depth: setStepParams s_101), then insert any step before the gear: the gear step becomes s_103, the depth edit fails (volume back from 8562 to 6227), and the saved project will NOT OPEN ('does not replay: step s_101 does not exist'). The History list shows a failed row, but outcome errors are empty. p43b: a hole on the gear, then a pull, then an insert gives 'face not found (x_s_101:end ...)' as described; that file reopens with the error. The audit's gearins.ts forced edit:undefined, but natural paths hit it. Planetary: not run.

### 44. A project saved with a step marked 'failed' cannot be opened again

loud-fail; fix small; confirmed-reproduced. Where: app/src/operation/history.ts replayEachSteps (returns the first apply error, about lines 420-430) against insertExec :165-187, which keeps failed commands; app/src/operation/file.ts toFile and fromTextSteps

- **Case:** Draw two boxes and move a corner of the second. Go back before the move, turn Insert on, delete that sketch and save. The move is kept as failed in the session, but opening the file is refused.
- **Fix suggested:** On open, keep a command that does not apply as failed, as the in-session remake does. Or record the failed indices in the file and tolerate only those, so damaged files are still refused.
- **Checked:** p44.ts, two cases via Insert mode: move a corner, insert a delete of that sketch before it; or edit an extrusion depth, insert removal of that step before it. The session keeps the later command as failed, and openSession then refuses the file ('this project file does not replay: d/e_001.p0 does not exist' / 'step s_013 does not exist'). This loses the whole project, so it should rank near the top. replayEachSteps returns on the first error. dec_insert_step keeps failed commands on purpose and says nothing about files. Autosave/recovery not checked.

### 45. A name whose face is gone or changed is given to another face on the same plane or cylinder, however far away

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:277 (cylinder) and :291 (plane): score = near(...) ? gap : gap + 1e6, then accepted at :280 and :296; lineage fill at :310 never overrides it

- **Case:** A plate has two bosses of equal height. A step pulls the top of boss 1. An earlier step is then added that cuts boss 1 lower. The pull silently raises boss 2 instead of reporting that the face is gone. Boss 2's own name survives only as an alias. On gears, one lost tooth face makes the following names slide one tooth along.
- **Fix suggested:** Do not accept a candidate whose box does not hold the name's point unless the kernel lineage says it came from that face (run lineage matching before the far fallback), or unless a known operation explains it. Otherwise leave the name lost so the step errors.
- **Checked:** Reproduced through app commands, and it is worse than stated. Scripts are in scratch:verify3/.

(a) r45f.mjs: plate and two equal bosses, pull boss 1 by 3, add a slot cut across boss 1, drag it before the pull (moveSteps). The pull silently raises boss 2 (top at x=33, z=13) with no error or note.

(b) r45b.mjs: NO history edit is needed. Pulling the first-made of two equal bosses swaps their names: x_s_101:end moves to boss 2 and x_s_102:end lands on the pulled boss 1. A later +2 pull of boss 2 is recorded as x_s_101:end. Then changing boss 1's depth from 10 to 12 moves that pull onto boss 1 (z=17) and boss 2 drops back to 10, with no error.

Cause of (b): facenames.mjs:291 far fallback runs before the pulled-name block at :402-425. The pulled face's name is taken by the sibling, so :417 hands the sibling's name to the pulled face. The in_2997 'foreign' guard only covers several bodies. r51.mjs and r52.mjs show the same swap after an ordinary push.

The code comment intends the fallback only for split or grown faces, and dec says a lost name must be an error. probe-fixtures/wheel2.mjs rerun confirms the gear faces slide one tooth along.

Fix correction: gating far candidates on lineage is not enough on its own. The pulled face's name must also be reassigned (or excluded) before general matching.

### 46. Two different edges get the same edge name, and a reference takes the first

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:585-595: the edge rank suffix #k uses the same syntax as the face-name suffix #n

- **Case:** Face B and face B#1 (the second face of one sketch side) both border face A. If A and B share two edges, those are named A|B#0 and A|B#1. The single edge between A and B#1 is also named A|B#1. A round or chamfer saved on one of them can be applied to the other with no message.
- **Fix suggested:** Give the edge rank a separator that no face name can contain (for example A|B~1), and keep reading the old #k form for saved files. Note that old files are ambiguous for colliding names.
- **Checked:** Reproduced on a fresh app model (r46e.mjs): a pocket slot, a shallow 0.5 mm hole notching one side, then a radius-4 cut hole whose wall the slot splits into k and k#1. Two different pickable lines both carry x_s_100:end|x_s_103:side:d/e_103.k#1. Picking the back arc and chamfering it chamfers the front segment instead (the picked edge is still there, the other is gone), with no error.

Reachability needs a face with a #n suffix (split round wall, round or corner patch, reshape piece) plus two edges between the plain pair. Flat sketch sides do not get #1. The wheel fixture's duplicate edges are not pickable in the app because the gear body hides its lines, so use this repro instead.

Source is facenames.mjs:595. The proposed separator change is right.

### 47. A face of one body is labelled with another body's face name

silent-wrong; fix medium; confirmed-reproduced. Where: app/src/compiler/body.ts:116-133 (stableOf picks the nearest name on the same plane, with no body check and no distance limit); app/src/compiler/compile.ts:377 finds a sketch's face by that name with .find

- **Case:** Two bodies have flat faces level with each other. Clicking the large face of body x_s_084 gives it the name of the pin's end, x_s_007:end. A pull or sketch made there stores another body's name. The kernel's swappedName/namedOnBody may then fall back to stored position, and later changes can follow the other body or fail (that downstream part is read, not run).
- **Fix suggested:** Pass the face's body through faceNames and only match names of that body. Better, have the kernel attach the name to each described face by face identity, so body.ts does not match by position at all.
- **Checked:** Much worse than stated, and the downstream part now runs. r47.mjs/r47b.mjs: a plate with a hole and a separate pin in it, both 10 tall (an ordinary design). The plate's top face part is labelled with the pin's x_s_101:end. Clicking the plate top and pulling 2 mm makes the PIN grow to z=12 and leaves the plate unchanged, on the first evaluation, with no message.

Control: the same step with fname x_s_100:end raises the plate.

namedOnBody (interpreter.mjs:4332-4335) does not guard it. has() accepts the pin's name because the pin's face box lies within the plate top's box, even though the step says fbody=x_s_100. The mislabel is body.ts:116-133 (no body check, no distance limit). This should rank at the top.

### 48. Rotating a body renames its cone, sphere and torus faces

loud-fail; fix medium; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:253-257 (a turned surface has a NaN box and is matched only if it is the one face of its type left)

- **Case:** Fillet a box on all edges, then rotate it. The 8 corner spheres get new names from the rotate step, and again on every further rotate. Edge names built from those faces change with them.
- **Fix suggested:** Carry surf names through a turn by face identity (the transform builder's record of old face to new face) instead of by box.
- **Checked:** r48.mjs, through the app: cylinder with both rims chamfered. (a) Fillet a cone edge, then drag a Rotate before the fillet: the fillet is left out with 'line not found'. (b) Rotate first, fillet, then edit the angle to 150 or 210: 'line not found', because the cones hold rank names x_s_150:n.

The loss is deliberate per the in_3037 item 4c comment (facenames.mjs:250-256), made to avoid wrong matches, so it is a known limitation.

Practical reach is narrower than 'all corner faces'. body.ts gives no stable name to sphere or torus parts, and their edges are tangent so they cannot be rounded. The realistic case is cone (chamfer) edges.

### 49. Lost-edge fallback strips a face's #n suffix and returns the sibling face's edges

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:610-614 (base = name.replace(/#\d+$/, ''))

- **Case:** A round names the edge top|R#1, where R#1 is a second face or piece distinct from R. That face disappears. Instead of 'line not found', the round goes onto the edge between top and R. This happens only when the face with the suffix sorts last in the pair.
- **Fix suggested:** Same separator change as for the edge-name collision, so that only the edge rank is stripped.
- **Checked:** Reproduced on a real model, not only the synthetic list (r49.mjs). A round hole wall split by a slot gives k (front) and k#1 (back). Chamfer the back arc edge, then add a cut that removes the back arc and drag it before the chamfer. The chamfer is silently applied to the front arc edge: corner faces at y of about 6, errors and notes empty.

Source is facenames.mjs:610-614. Stripping an edge rank is deliberate per the comment; stripping a face's #n is not.

### 50. Many faces are covered only by positional rank names

silent-wrong; fix large; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:350-353 (<op>:<rank>, ordered by normal and place)

- **Case:** A step refers to a face or edge made by a step with no role names. A parameter change that alters the number or order of that step's new faces renumbers them, so the reference fails or means a different face.
- **Fix suggested:** Add role or lineage-based names (kernel Generated record) for loft sides and round faces.
- **Checked:** Reran probe-fixtures/an.mjs: the counts match (loft 724, edgeMod 125, transform 112, and so on). These are counts of exposure, not failures in themselves.

The renumbering effect the finding had only read now has app runs: #53 (r53b.mjs, a rank name moves to another hole, silently) and #48 (r48.mjs, a rotation rank is lost, loudly). So it can be silent, not only loud. I did not test loft or edgeMod renumbering specifically, and I did not check how many of the counted faces the app ever records a name for. Partial round faces get no stable name in body.ts unless they are :round: names or about a tilted axis.

### 51. Cut face pieces swap names when the cut moves, so a later push lands on the other piece

silent-wrong; fix large; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:287-296 (nearest the old name's point on the plane) and :326 (lineage pick, also nearest)

- **Case:** A block 40x20x10 has a slot cut across its top, leaving two top pieces. The user pushes one piece, then edits the slot's position past the middle. The push moves to the piece on the other side of the slot, with no error.
- **Fix suggested:** Identify the pieces of a split face by what bounds them: the neighbouring named faces (for example a:end between a:side:sa/l4 and c:side:ss/l4), using the kernel record to group the pieces of one parent. Keep nearest-point only as a fallback, and say so when it is used to choose between several pieces.
- **Checked:** r51.mjs, through the app: block, slot through the top, push the right-hand piece, then move the slot's corners with movePart from x=10 to x=19 or 26. The push silently moves to the left-hand piece, and likewise in reverse for the left piece. No errors.

Nearest-piece is a deliberate rule (facenames.mjs:291 and :326, q_kernel_history_names), but it is an unreviewed AI choice and the outcome is silent. The push also swaps the two pieces' names at once (same root as #45b).

### 52. 2D grid repeat: copy index k renumbers when the count in the first direction changes

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/interpreter.mjs:2191 (k = i + n0*(j + n1*kk)); consumed by nameCopies in facenames.mjs

- **Case:** A plate with a post is repeated 3x2 with touching plates (one body). The user pushes the top of the post in the second row, then changes the count across from 3 to 4. The push jumps to a post in the first row. With 2 it jumps to another post in the second row.
- **Fix suggested:** Name copies by grid indices (@i.j.k) instead of the flattened k. Keep the old @k as an alias for saved files, resolved with the counts the file has.
- **Checked:** r52.mjs, through the app: 3x2 linear repeat with touching plates. Push the post top at (5,15), recorded as x_s_102:x_s_101:end@3. Editing nx to 4 raises (35,5) instead; editing it to 2 raises (15,15). No errors.

Source is interpreter.mjs:2191. This contradicts the stated intent in facenames.mjs that copy names do not change with the repeat count. The fix (grid indices with an alias for old files) is right.

### 53. Inner round faces of a hollow are named by rank, so adding a fillet edge earlier moves a later radius change to another corner

silent-wrong; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:383-385 (rank names); shellRoles gives roles to flat faces only

- **Case:** Fillet two vertical edges of a block, hollow it, then change the radius of one inner round wall. Later the user adds a third (or fourth) edge to the fillet step. The radius change silently applies to a different inner corner.
- **Fix suggested:** Give shellRoles a role for round faces too (in:<name of the outer round face>, matched by the same axis and radius minus the wall thickness), keeping the rank name as an alias. The same rank mechanism applies to any other operation's unnamed faces.
- **Checked:** The finding's own scenario is NOT reachable through the app, but the defect is.

Not reachable: a hollow right after a fillet is 'early', so inner rounds get corner: names. When it is not early, the partial inner rounds are named by rank, but body.ts:194 drops any non-:round: name on a world-axis partial round, so no step records h:6.

Reachable (r53b.mjs): full round inner walls. Block with holes at x=16 and x=30, hollow 1 mm, pull the inner wall at x=30 (recorded fname x_s_112:8). Add a third hole at x=8 and drag it before the hollow: the radius change silently moves to the x=8 wall.

Fix correction: the roles for round faces must cover full cylinder walls (hole and post twins). Tilted-axis walls are also exposed by the same path (read only).

### 54. Rotating a rounded body drops the names of its corner and other non-planar, non-cylindrical faces

loud-fail; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs:166 (box set to NaN on a turn) and :250-258 (matched only if the only face of its type is left)

- **Case:** A cylinder with both rims filleted is rotated (37 or 180 degrees, any axis). Its round rim faces get new names (t:0 to t:3), so anything that named them or their edges no longer finds them.
- **Fix suggested:** Carry the face's point c (already moved) and match surfaces of the same type nearest to it within tolerance, or match by the order of faces through the transform, which preserves topology.
- **Checked:** Same code and cause as #48 (facenames.mjs:166 and :250-258). The later-step failure the finding had not run is shown in r48.mjs, via chamfer cone edges. Filleted-rim torus faces are renamed too, but their edges are tangent and body.ts stores no stable name for torus parts, so that exact case has little downstream reach. The 'nearest point' fix needs care, since wrong matches are what in_3037 was avoiding.

### 55. A boss end that is flush with the base top when built never gets its own name, so a step that named it fails

loud-fail; fix small; confirmed-reproduced. Where: app/src/compiler/kernel/occt/facenames.mjs: the merged() aliasing only covers names in prev; role names of the same step's merged faces are not added as aliases

- **Case:** A boss added beside a block is 12 tall and its end is pushed. The boss depth is then edited to 10, level with the block top. The push step errors instead of acting on the merged face.
- **Fix suggested:** When a role of the current step lies on a face already named by a carried name, add opId:role to that face's aliases. Decide whether a push through such an alias should then move the whole merged face.
- **Checked:** r55.mjs: block 10 tall, adjacent boss 12 tall, pull the boss end by 4, then set the boss depth to 10. Result: 'face not found (x_s_101:end is not a face of the body any more)'. Depths 11 and 8 work.

Precondition missing from the finding: some other step must lie between the boss and the pull. Otherwise the app just edits the boss depth and stores no name. The error is shown to the user and undo is offered.

## The gap reader's two (reproduced by it, not checked by a skeptic)

### Move face on a side with rounded corners renames the round walls; later rounds, chamfers and radius changes on them are dropped or fail

loud-fail; fix medium. Where: app/src/compiler/kernel/occt/interpreter.mjs faceExtend (flat case sets `pulled` for the moved flat face only; the tangent walls move with it, about lines 1745-1798); app/src/compiler/kernel/occt/facenames.mjs:402-426 (only the pulled face is carried). Move face emits extend:1 at app/src/interaction/operations.ts:1416,1421

- **Case:** Extrude a 40x20x10 block, fillet the two vertical edges of one side (r4), then Move face on that side by 5, placed before a later step that uses a round wall (a chamfer on its top rim, or a radius change), or edit an existing Move face from 0 to a non-zero distance. The two round walls move with the face but get the names p:1 and p:2. The chamfer is skipped and the radius change errors. Editing the distance back to 0 restores the old names, so anything picked on p:1 or p:2 is lost in turn.
- **Fix suggested:** Have faceExtend report every face it carries (old cylinder axis and radius to new), for example through `carries` or a list in `pulled`, and let nameFaces give the old names to those walls before ranking the new faces.

### Passing 64 freeform faces anywhere in the model drops the names of spline faces on bodies the step did not change

loud-fail; fix small. Where: app/src/compiler/kernel/occt/facenames.mjs:46 (`quick` is decided from the freeform total of ALL solids), :106 (exact box or quick box), :258-268 (a surf name is matched only if its box agrees within 2*tol)

- **Case:** A smooth loft through three circles (two spline faces l:2 and l:3). Add a second body (a box), round its vertical edges, then repeat the model 7 times. The untouched original loft faces are renamed p:168 and p:169, so any step or edge reference on them is lost. With 6 copies they are kept. Any step that pushes the model's freeform count over 64 (a gear, a wheel, many rounded corners, since a sphere or torus counts) can do this, and dropping back under 64 flips them again.
- **Fix suggested:** Never compare boxes made two ways: decide quick per solid (cached with the solid) and keep it for that solid's names, or store with each surf name which box it carries, or match by the face identity and the lineage record before the box.
