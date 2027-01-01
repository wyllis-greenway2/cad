# Fixes, group `solids` (first-16, solid-07, solid-08)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Go-ahead: `in_4148`.
Scripts and pictures: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/solids/ (f1.mjs, f2.mjs, f3.mjs, lib.mjs and h.mjs pointed at port 5174).

## solid-07: FIXED
- What was wrong: a ready-made solid (Models > Solids) was never drawn while it was being placed and sized; only the numbers in its box moved.
- Cause: `app/src/interaction/frame.ts` `frameBase` asked for the solid's picture only when an operation's result was on show (`shown`), and a solid being placed is a tool with no operation, so `solidShown` was never called. Against `dec_solids` (accepted): "the solid is seen as it will be".
- Changed: one line in `frameBase` (the `shown &&` taken away; `solidShown` already gives null unless a solid tool has been placed). Only caller of `solidShown`.
- Checked (port 5174, fresh pages): `?demo=box`, Box, a click at (300,600), pointer to (380,540): a 7.57 x 5.68 rectangle is drawn from the click in the top view (f1-placed.png); after turning the view it is a box 15.06 x 6.91 x 20 standing beside the demo box (f1-orbit.png). Empty page: a hexagon prism and a cylinder are drawn while placed (f2-prism.png, f2-cyl.png); Cancel takes the picture away (f2-cancel.png). The ordinary extrude still previews and makes 40 x 30 x 20 = 24000 (f3.mjs). No page errors.
- Tests: none reach this line (it needs a page); none added.
- Left for the owner: the view turning to the top when a solid is chosen, and a solid dropped in the top view onto a body landing on the ground inside it (both are how the tool was designed, not slips).

## solid-08 and first-16 (one fault, one repair): FIXED for text that cannot be read; the rest left for the owner
- What was wrong: text in a solid's size box that is no number ("abc", "10/") was put aside without a word and the solid was made at whatever size the pointer or the start gave (20 mm, or 7.57); 3.5 sides silently became 4.
- Cause: `app/src/interaction/control/solids.ts` `sizesOf` `typed` gives null for unread text and the pointer's / starting size takes its place; counts were `Math.round`ed. Against `dec_typed_numbers_are_read` (accepted): "read, or refused in view; never changed without saying".
- Changed: `solids.ts`: new `unreadField(st)` (pure, 10 lines) and two lines in `makeSolid` (the one place every way of making a solid goes through: Create, Enter, the click) that refuse with the reason and leave the tool and its boxes as they are. The three sentences already exist and are translated in every language file: "not a number: use digits, a point or comma, + - * / and brackets, and mm cm m in" (the one a dimension's bubble uses, `ui/bubbles.ts:324`), "the sides are a whole number from 3 to 64", "the detail is a whole number from 1 to 8". No new text. An empty box still means "not typed" (the pointer's size), as before.
- Checked (port 5174): Box with Width "abc", Create: message shown in the bottom line ("Not a number: use digits, ..."), no step added (2 commands before and after, volume 16000 unchanged), the box still reads "abc" (f1-abc.png). "10/": same refusal. Then 10 | 1in | 2 cm, Create: made, volume 21080 = 16000 + 10 x 25.4 x 20. Prism Sides 3.5: "the sides are a whole number from 3 to 64", nothing made; Sides 6, 20, 10: 2598.076 (exact). Sphere, 10, Enter: +523.599. `check_i18n` OK (7557 texts, 21 languages), `check_words` OK, `typecheck` clean.
- Tests added (NOT run): `app/test/solidtyped.test.ts`, two tests of `unreadField` (lengths; counts). No existing assertion covered the old behaviour (grep of app/test for solids.ts / solidshapes.ts: none).
- Left for the owner (each is wording or a product choice, not a slip):
  - "every size must be above 0" is said for 0.01 mm though the real floor is 0.05 mm (`operation/solidshapes.ts:32`): a true sentence is a new text in 21 language files, for the wording pass.
  - A minus is taken as its size (-5 makes 5; cone top -5 is 5): refuse, or mean "the other way"?
  - Boxes empty with no default shown until the solid is placed; 1e9 mm accepted without a question; a second solid landing on the first; "Diameter" of a prism / pyramid being across corners; the ruler icon on the solids' button; Solids living under Models, not Shape (`in_3705`, decided).

## Diff
```diff
diff --git a/app/src/interaction/control/solids.ts b/app/src/interaction/control/solids.ts
index aaa606ec..6257cfdd 100644
--- a/app/src/interaction/control/solids.ts
+++ b/app/src/interaction/control/solids.ts
@@ -67,10 +67,23 @@ export function solidPicture(s: AppState): { positions: Float32Array; lines: Flo
   return { positions: Float32Array.from(tris), lines: Float32Array.from(lines) };
 }
 
+/** What is said of the first field whose text cannot be read (a length that is no number, a count that is no whole number), or null (`in_4148`). An empty field is not typed. */
+export function unreadField(st: SolidState): string | null {
+  for (const [i, f] of SOLIDS[st.shape].fields.entries()) {
+    const text = (st.typed[i] ?? "").trim();
+    if (text === "") continue;
+    if (f.role === "sides" && !/^\d+$/.test(text)) return "the sides are a whole number from 3 to 64";
+    if (f.role === "detail" && !/^\d+$/.test(text)) return "the detail is a whole number from 1 to 8";
+    if (f.role !== "sides" && f.role !== "detail" && typedLength(text) === null) return "not a number: use digits, a point or comma, + - * / and brackets, and mm cm m in";
+  }
+  return null;
+}
 /** The solid made, and the tool put away; refused with the reason while its numbers make none. */
 export function makeSolid(s: AppState): AppState {
   const t = s.tool!, pl = planeOf(s, t);
   if (!pl) return s;
+  const unread = unreadField(t.solid!); // (text that is no number is said, not made at the size the pointer or the start gives, `dec_typed_numbers_are_read`, `in_4148`)
+  if (unread) return { ...s, session: { ...s.session, message: unread } };
   const sizes = sizesOf(pl, t), why = solidProblem(t.solid!.shape, sizes);
   if (why) return { ...s, session: { ...s.session, message: why } };
   const { o, u, n } = frameOfSolid(pl, t, sizes), r = (x: number): number => Math.round(x * 1e9) / 1e9 + 0;
diff --git a/app/src/interaction/frame.ts b/app/src/interaction/frame.ts
index b569e18c..5d2a079a 100644
--- a/app/src/interaction/frame.ts
+++ b/app/src/interaction/frame.ts
@@ -837,7 +837,7 @@ function frameBase(s: AppState, size: { w: number; h: number }, now = 0, touch =
   const listOpen = s.panel === "history" || s.panel === "sketches" || s.panel === "bodies"; // (the list the notice points at is open: the sketch's row is there to see, `in_2003`)
   askRegionEarly(s, shownOp);
   const drawnNow = carried(s, outcome.kernel?.mesh ?? null); // (with the kernel's answers alone: the last answer, its pulled face carried to the arrow)
-  const solidNow = shown && !s.op ? solidShown(s, outcome.kernel?.mesh ?? null) : null;
+  const solidNow = !s.op ? solidShown(s, outcome.kernel?.mesh ?? null) : null; // (a solid being placed is a tool, not an operation: `shown` is null for it and its picture was never drawn, `dec_solids`, `in_4148`)
   const toolNow = solidNow ?? (shown ? toolOf(s, outcome.kernel?.mesh ?? null, outcome.kernel && !outcome.kernel.stale && outcome.kernel.mesh && outcome.kernel.mesh.triangles.length ? outcome.kernel.mesh : null) : null);
   // a body that is dragged and holds a snap: a dashed line in the model from what it lines up with to the part of it that does (`dec_body_alignment` section 3; the sketch's guide and its colour, `in_1889`)
   const snapGuides = s.drag ? s.bodySnap.flatMap((b): [Vec3, Vec3][] => (b.guide && Math.hypot(b.guide[1][0] - b.guide[0][0], b.guide[1][1] - b.guide[0][1], b.guide[1][2] - b.guide[0][2]) > 1e-6 ? [b.guide] : [])) : [];
```
New file: app/test/solidtyped.test.ts (see it in the working copy).

## Files changed
- app/src/interaction/frame.ts (1 line)
- app/src/interaction/control/solids.ts (+13 lines)
- app/test/solidtyped.test.ts (new)

## Review
Reviewer's scripts and pictures: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/solids/review/ (r1.mjs to r5.mjs, port 5174). `npm run typecheck` clean, `check_i18n` OK, `check_words` OK after the correction below. No test suite run.

### solid-07: KEPT
- Diagnosis right: `shown` (`operationResult`) is null while a solid is placed, so `solidShown` was dead code. `solidShown` is called only here; `solidPicture` gives null unless the tool is a solid that has been placed, so no other tool's frame changes. While a solid is placed `whole` is the kernel's mesh instead of `drawnNow`; with no operation open they are the same picture. `dec_solids` (accepted) asks for exactly this.
- Seen (r1, r2): box on `?demo=box` drawn as a rectangle from the click in the top view (r1-placed.png), as a box beside the demo box after the second click and a turn, its height following the pointer (r1-height.png); Esc takes it away (r1-esc.png); made by Enter the step is added and Ctrl+Z takes it back (2 -> 3 -> 2 commands). Polygon sphere at detail 8, torus and sphere are drawn; 40 pointer moves take about 2 s in software GL (no freeze). Neighbours: the rectangle tool's rubber band and the typed extrude still work (30 x 20 x 10: 16000 -> 22000). No page errors.

### solid-08 / first-16: CORRECTED (one small change), otherwise kept
- Diagnosis right; `makeSolid` is the one door (Enter `modal.ts:702`, Create, the click via `solidClick`), all three seen refusing. The three sentences exist in every locale; no new text. Matches `dec_typed_numbers_are_read` (accepted).
- Changed by the reviewer: the count test was `/^\d+$/`, which also refused "6.0" sides, a text that was read rightly as 6 before. Now `Number.isInteger(Number(text))` (the same reading `sizesOf` uses), so only what was changed without a word (3.5) or not read (abc) is refused. One assertion added to `app/test/solidtyped.test.ts` ("6.0" lets through); none weakened. Tests not run.
- Seen (r3, r4, r5): Box "abc": refused by Create, by Enter and by the click, 2 commands before and after, box still reads "abc"; "10 c" and "(2+3" refused; "0" still says "every size must be above 0"; 1,5 | (2+3)*2 | 1 cm makes +150 exactly; nothing typed still makes the box at the pointer's size; cone with "x" in Top diameter refused, 20 | 0 | 30 makes +3141.593; prism sides 3.5, abc refused, 2 refused as before, 6.0 makes the hexagon (+5196.152); polygon sphere detail 2.5 and 9 refused, 3 made; sphere "abc" refused by Enter and by click, 10 makes +523.599. No page errors.
- Note for the owner: while a box holds unread text the picture and the other boxes still show the pointer's size (the refusal comes at Create / Enter / the click, not while typing).

### Final files
- app/src/interaction/frame.ts (1 line)
- app/src/interaction/control/solids.ts (+13 lines; reviewer changed 2 of them)
- app/test/solidtyped.test.ts (new; reviewer added 1 assertion)
