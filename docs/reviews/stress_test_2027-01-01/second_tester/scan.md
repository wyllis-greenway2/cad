# Second tester: scan / sculpt / paint / pictures

Fresh pages at 1280x800, headless Chromium, software GL, http://localhost:5173/. Scripts, logs and screenshots:
/tmp/claude-0/s/782312896254/scratchpad/t/scan/verify/ . Nothing in the repository was changed; no test or repo check was run.
Two pure compiler functions were also run outside the page, read-only, on the first tester's pictures
(`lt.mjs`: `traceLines`/`chooseLines`; `so.mjs`: `solidOf`) to pin causes by numbers.

Summary: 8 findings re-run. 7 confirmed (one with a correction), 1 not reproduced as written but a worse variant found.
Classes: 5 fix-obvious (scan-04, 10, 15, 18, 23), 3 larger-work among the re-run (scan-01, 20, 22).

---

## Re-run

### scan-01 Line art from a drawing loses most of a clean drawing — CONFIRMED (with a correction) — larger-work — wrong-result
- Mine (`v01.mjs`, `v01-max.png`): default Detail 30 -> corner 4, line 3. Detail 0 -> the same. Detail 100 -> corner 8, line 5 plus the
  circle, and on the screenshot the whole L and the hole are there. So the first tester's "at 100 two sides are still missing" is NOT
  reproduced; at the default most of the drawing is missing, as reported.
- Cause: `app/src/scan2d/compiler/linetrace.ts:222-223` (`chooseLines`). The tracer itself finds everything: run outside the page on
  clean.png it gives 8 strokes (7 real, scores 20777..10645, and one speck, 761). The Detail dial then keeps a *share of the list by
  rank* (`share = (0.03 + 0.97*detail/100)^1.6`, 0.16 at 30), so of 8 strokes only 2 are kept. A rank share suits a photo with
  hundreds of strokes and is wrong for a drawing with a handful of equally strong ones.
- Intent: `dec_scan_line_art` (accepted) says "Detail starts at 30" under "The AI's choices while building, not asked". No entry asks
  for a rank share.
- Why not fix-obvious: the code change is two lines (candidate: also keep every stroke whose score is at least about 0.4 of the
  strongest: `const least = Math.min(rankLeast, 0.4 * (all[0]?.score ?? 0))`; on clean.png that keeps the 7 real strokes and drops the
  speck), but it changes what every line-art scan shows at low Detail and needs a look at the owner's own pictures. No unit test in
  `app/test` covers `linetrace.ts`.

### scan-04 A new picture keeps the length the last picture's sheet measured — CONFIRMED — fix-obvious — confusing (silent wrong size)
- Mine (`v23.mjs 04`, `v04.png`): sheet.jpg + A4 -> box 168.7, sketch 125.4 x 112.85. Change image -> noisy.jpg ("No sheet was found";
  the old sketch still stands). Sheet = No sheet -> box still 168.7, sketch 134.98 x 101.19 (the part is 80 x 60 at the default 100).
- Cause: `app/src/scan2d/start.ts:280` puts the sheet's measure into `typed`; nothing takes it out again. `scanTake` (:264) and the
  `sheet` handler (:205) only clear `ownLength`; the panel writes the box only when a measure arrives (`scan2d/ui/scanpanel.ts:185`).
- Intent: `dec_scan_part` line 41 "the longest length is measured instead of typed" (with a sheet). Nothing asks that it outlive the
  sheet or the picture.
- Fix (not applied), `app/src/scan2d/start.ts`:
```diff
   let base: Session | null = null, live: string | null = null, mark: Mark | null = null, built = "", asks = false, typed = "", picture = 0;
+  /** the length a sheet measured, while it stands in the box, and what stood there before it */
+  let sheetLength = "", handLength = "";
 ...
-    if (scan.as === "part" && !scan.ownLength && result && "length" in result && result.length) typed = lengthTypedText(Math.round(result.length * 10) / 10);
+    const measured = scan.as === "part" && !scan.ownLength && result && "length" in result && result.length ? lengthTypedText(Math.round(result.length * 10) / 10) : "";
+    if (measured) { if (!sheetLength) handLength = typed; typed = sheetLength = measured; }
+    else { if (sheetLength && !scan.ownLength && typed === sheetLength) typed = handLength; sheetLength = ""; } // (no sheet in this picture: the other one's measure does not size it)
 ...  (in shut())
-    base = live = mark = null; built = ""; asks = false; typed = "";
+    base = live = mark = null; built = ""; asks = false; typed = ""; sheetLength = handLength = "";
```
  and `app/src/scan2d/ui/scanpanel.ts`:
```diff
-  let measured: string | null = null; // (put in the length box once, so what is typed over it stays)
+  let measured: string | null = null, byHand = ""; // (put in the length box once, so what is typed over it stays; `byHand`: what stood there before)
 ...
-    if (v.measured !== null && v.measured !== measured) width.value = v.measured;
+    if (v.measured !== null && v.measured !== measured) { if (measured === null) byHand = width.value; width.value = v.measured; }
+    else if (v.measured === null && measured !== null && width.value === measured) width.value = byHand; // (the measure is gone: so is its number)
```
- Tests: none in `app/test` import `scan2d`; no assertion changes. No new string. Confidence: moderate (the owner may prefer an empty
  box to "back to what was typed").

### scan-10 Sculpt: "Enter or a right click applies" is false — CONFIRMED — fix-obvious (the words) — broken
- Mine (`v10.mjs`, ?demo=box): titles read "Detail mesh: Enter or a right click applies, Esc cancels" and "Apply (Enter or right
  click)". After a stroke: Enter, Enter, right click on empty canvas -> still in Sculpt, History unchanged (volume 16000). The tick
  -> out of Sculpt, History gets `sculpt`, volume 16020.08. Spray paint shows the same two titles (`v18.mjs` dump) and is also a
  staying mode.
- Cause: `app/src/interaction/inhand.ts:73` and `:85` (`if (!emptied(hand) && !hand.stays) hand.done()`), with `stays: true` on
  `sculptHand` (`main.ts:2786`) and on paint's hand (`paint/start.ts:1011`). `main.ts:4560` hands the tool's `bar()` to the chip as
  an ordinary `confirm`, and `ui/toolchip.ts:362-365` always writes the "Enter or a right click applies" words for one.
- Intent: the keys are as decided: `dec_tools_in_hand` (accepted, `in_3839`, `in_4018`): "the mode is left by its own button. A right
  click, a long press, Esc, Enter ... empties the hand; the mode goes on." Owner, `in_4018`: "right click or click in free space also
  drops the tool and applies the operation ... except not exit sculpt or paint mode". So only the tooltips are wrong.
- Fix (not applied). `app/src/main.ts:4560`:
```diff
-      ... tool ? tool.bar() : pendingInsert && ...
+      ... tool ? { ...tool.bar(), ...(tool.stays ? { stays: true as const } : {}) } : pendingInsert && ...
```
  `app/src/ui/toolchip.ts` (`update`): add `stays?: true` to the `confirm` parameter's type (:293), then at :362-364:
```diff
       } else if (confirm) {
-        chip.title = `${confirm.label}: ${touch ? "Enter or a right click (or a tap away from it) applies, Esc cancels" : "Enter or a right click applies, Esc cancels"}${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
-        tick.title = COARSE ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, ...)
+        chip.title = confirm.stays ? `${confirm.label}: stays on until the check` : `${confirm.label}: ${touch ? "Enter or a right click (or a tap away from it) applies, Esc cancels" : "Enter or a right click applies, Esc cancels"}${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
+        tick.title = COARSE || confirm.stays ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, ...; a mode that stays is not applied by them, `dec_tools_in_hand`)
```
  Both texts exist already ("{0}: stays on until the check" `shared/i18n.ts:203`, "Apply" `locales/en.ts:4937`): no new string.
- Tests: `app/test/i18n-compose.test.ts:8` and `app/test/words.test.ts:30` use the old sentences as plain text for other tools; neither
  reads the chip for Sculpt or Paint. No assertion changes. Nothing in `app/test` imports `inhand` or `toolchip`.

### scan-15 Impression: an unreadable width and Done — NOT REPRODUCED as written; a worse variant CONFIRMED — fix-obvious — confusing (really wrong-result)
- Mine (`v15.mjs bad`, `v15.mjs multi`; two fresh pages): Width `=50*2` (and `abc`, `0`, `-5`) -> "Type a size above 0." Thickness 12,
  Enter -> the note stays. Done -> NOT "The panel could not be added to the model." in either run: the panel IS added ("Panel added
  to the model"), bbox 300 x 28 x 300, volume 1,420,194: made at the old Width 300 and the old Thickness 8 (28 = 8 + 20 depth; 12
  would give 32), while the boxes showed `-5` and `12`. So a good number typed after a bad one is dropped without a word, and Done
  makes a panel at sizes the window does not show.
- Cause: `app/src/scan3d/start.ts:195-196`: `change` takes all three boxes at once and returns before keeping any of them if one is
  bad; `add()` (:755) then builds from `kept`, never looking at the boxes.
- Intent: none found for this; the message "Type a size above 0." shows a refusal is what is meant.
- Fix (not applied), `app/src/scan3d/start.ts`:
```diff
+  /** a size box holds what cannot be read: Done waits for it */
+  let badSize = false;
 ...  (change)
-      if (mm.some((v) => v === null || !(v > 0))) return show("Type a size above 0.");
+      badSize = mm.some((v) => v === null || !(v > 0));
+      if (badSize) return show("Type a size above 0.");
 ...  (add)
   async function add(): Promise<void> {
+    if (badSize) return show("Type a size above 0."); // (not made at sizes other than the boxes show)
 ...  (both places the window opens, :781 and :817)
-    active = true; framed = null;
+    active = true; framed = null; badSize = false;
```
- Tests: none in `app/test` import `scan3d`. No new string. Marking which box is bad is a further, separate improvement.

### scan-18 Pin picture: deleting a never-applied picture says it "is on the model ... Its paint stays" — CONFIRMED — fix-obvious — confusing
- Mine (`v18.mjs 2 4`, ?demo=box): Sculpt > Spray paint > tool > Pin picture > Add pictures red.png, four pairs, Delete picture ->
  native confirm "This picture is on the model. Delete it? Its paint stays." History unchanged (no paint step), and after OK the box is
  bare (`v18-deleted4.png`).
- Cause: `app/src/paint/start.ts:352`: the one sentence is asked for `one.used || one.pairs.length > 1`; with pins but never set down
  (`used` false) it is false.
- Intent: none found; the line is marked `// i18n:ok experimental paint tool`.
- Fix (not applied), `app/src/paint/start.ts:352`:
```diff
-    if ((one.used || one.pairs.length > 1) && !confirm("This picture is on the model. Delete it? Its paint stays.")) return; // i18n:ok experimental paint tool
+    if (one.used ? !confirm("This picture is on the model. Delete it? Its paint stays.") : one.pairs.length > 1 && !confirm("This picture has pins. Delete it?")) return; // i18n:ok experimental paint tool
```
- Tests: none in `app/test` import `paint/start`. One new sentence, on a line already exempt from the translation check; it should be
  read by `tools/check_words.py`. The silent Undo afterwards was not re-run.

### scan-20 Views to 3D model: Height 200 gives a body 187.1 tall, 6.4 above the ground — CONFIRMED — larger-work — wrong-result
- Mine (`v20.mjs`): bbox min [-133.26, -0.01, 6.44] max [133.27, 133.55, 193.56], volume 5,334,940.7: the first tester's numbers to
  the last digit. Make 3D took 150 s.
- Cause: `app/src/scanviews/compiler/solid.ts:212-215`. The ridge blend `sm(fd, sd)` is a smooth minimum of the front picture's and
  the side picture's distances to their outlines, with reach `k_ = BLEND * round * (half thickness)`; where the two distances are
  equal it takes `k_/4` off. At the top and the bottom both pictures measure the same edge, so the distances are always equal there
  and the whole end face is moved in by `k_/4`. Shown outside the page with `solidOf` on the same two outlines (`so.mjs`): Rounding
  60% (the default) -> z 6.43..193.57; Rounding 0 -> z 0.00..200.00; Rounding 100% -> z 11.59..188.42. Width and depth stay right.
- Intent: `dec_scan_views` (accepted, human) has the blend as the owner's idea (`in_4094`: "blend the ridge where views meet"); nothing
  asks for the height to change with Rounding, and Height is the one size the person types.
- Why larger-work: the blend has to tell a ridge between two views' side edges from an end both views share (or the ends must be put
  back after it); either is a change to how every Views solid is shaped and needs looking at. No unit test in `app/test` covers
  `scanviews`.

### scan-22 Video to 3D model shows a raw program error — CONFIRMED — larger-work — broken here / confusing words
- Mine (`v22.mjs`): a fresh browser opening Video to 3D model already lists "Jan 1, 05:05 AM | The scan failed:
  ModuleNotFoundError: No module named 'cv2' | Try again" (the first tester's scan: the list is the server's, shared by everyone who
  opens the page). Try again -> "Making the model: step 0 of 8", then the same sentence in the window and as a toast. `python3 -c
  "import cv2"` on this machine fails the same way, so the missing module is this server's set-up, not the app's code.
- Cause: `app/scanserver.ts:119` takes the last `...Error` line of the Python program as `why`; `app/src/scanvideo/start.ts:102`,
  `:239` and `:418` put it into "The scan failed: {0}" unchanged. No action removes a failed scan.
- Intent: `dec_scan_menu` (accepted): "Video to 3D model is dimmed where the video trial is not in the build" (the dimming is listed as
  the AI's choice). Here the trial is in the build but its Python side is not, which that rule does not catch. Already pinned in the
  handoff of `in_4126`.
- Why larger-work: plain words for the server's reasons (new sentences in every locale), a check that the Python side can run before
  the card is offered, a way to remove a failed scan, and whether scans should be listed per person.

### scan-23 Sketch scan: an unreadable length is silently 100 mm — CONFIRMED — fix-obvious — wrong-result
- Mine (`v23.mjs 23`): noisy.jpg, box 100 -> sketch 80.01 x 59.99. `80` -> 64.01 x 47.99. `abc`, `0`, `-5`, `=40+40` and an empty box
  -> each 80.01 x 59.99 (that is 100 mm), the box keeps the text, no note. `50` -> 40.01 x 29.99. `abc` then Done -> "Sketch made from
  the photo", 80.01 x 59.99.
- Cause: `app/src/scan2d/start.ts:119` `lengthNow()` answers 100 for anything `typedLength` cannot read or that is not above 0, and
  `sized` (:194) and `scanMake` (:284) use it without a word. Separately `draw()` (:178) sets "The sketch could not be made." and
  nothing takes it away when a later sketch is made.
- Intent: none asks for the fallback; Impression and Views refuse with "Type a size above 0." (`scan3d/start.ts:196`,
  `scanviews/start.ts:125`).
- Fix (not applied), `app/src/scan2d/start.ts`:
```diff
   const lengthNow = (): number => { const mm = typedLength(typed); return mm !== null && mm > 0 ? mm : 100; };
+  /** what stands in the length box cannot be read as a size above 0 */
+  const lengthBad = (text: string): boolean => { const mm = typedLength(text); return mm === null || !(mm > 0); };
+  const BAD_LENGTH = "Type a size above 0.", NOT_MADE = "The sketch could not be made.";
 ...  (draw)
-    if (!done.made || !done.sketch) { scan.note = "The sketch could not be made."; return; }
+    if (!done.made || !done.sketch) { scan.note = NOT_MADE; return; }
+    if (scan.note === NOT_MADE) scan.note = scanHelp(); // (the next sketch that is made takes the words away)
 ...
-    sized: (width) => { typed = width; scan.ownLength = true; refresh(); },
+    sized: (width) => {
+      scan.ownLength = true;
+      // (a length that cannot be read is said, and the sketch stays at the last one that could; an empty box is still being typed)
+      if (lengthBad(width)) { if (width.trim()) scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); }
+      typed = width;
+      if (scan.note === BAD_LENGTH) scan.note = scan.busy ? "Tracing the photo…" : scanHelp();
+      refresh();
+    },
 ...  (scanMake)
     if (scan.busy) return;
+    if (lengthBad(width)) { scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); } // (Done makes nothing at a length that cannot be read: the window stays)
     typed = width;
```
  "Type a size above 0." is already in every locale (`locales/en.ts:7273`). `typedLength` itself is not changed.
- Tests: `app/test/units.test.ts`, `unitsboxes.test.ts`, `unitssaid.test.ts`, `lengthformats.test.ts` cover `typedLength` (untouched);
  none import `scan2d/start.ts`. No assertion changes.

---

## Not re-run (class only)

| id | severity | class | note |
|---|---|---|---|
| scan-02 | confusing | owner-decision | `dec_scan_part` lists "the longest length of the part is typed" under the AI's choices "not asked (to be said to the owner)": a product choice still to be put to the owner. |
| scan-03 | cosmetic | owner-decision | wording/layout of the count under Detail (`scan2d/ui/scanpanel.ts:191`). |
| scan-05 | confusing | larger-work | the live sketch is a real sketch (`dec_scan_live_sketch`), so Undo reaches it; bounding Undo at the window's start needs design. |
| scan-06 | confusing | owner-decision | `dec_scan_sketch_reopen` (accepted, human): "Opened again ... a change of setting asks before replacing it". `start.ts:118` counts a reopened sketch as edited (`!mark`). Only the sentence is inexact. |
| scan-07 | cosmetic | larger-work | `scanMake` adds `sketchScan` as a second History entry (`start.ts:295`); `interaction/undoghost.ts:105` has no name for it. |
| scan-08 | cosmetic | larger-work | layout of the Scan Part screen. |
| scan-09 | cosmetic | owner-decision | `dec_scan_menu`: the card titles are the owner's (`in_4062`); "the scans' own windows keep their titles" is listed as the AI's choice. |
| scan-11 | confusing | owner-decision | which brushes there are and what is said of each is a product choice. |
| scan-12 | cosmetic | larger-work | `main.ts` `sculptCancel` uses `window.confirm`; the app's own question box would replace it. |
| scan-13 | confusing | owner-decision | cannot be judged under software drawing; needs the owner's eyes on a real graphics card. |
| scan-14 | confusing | owner-decision | wording; the handoff of `in_4135` already lists it as unsettled. Seen again in my runs ("Read by the local server in 17/20 seconds"). |
| scan-16 | idea | owner-decision | a new choice ("brightness is height"). |
| scan-17 | cosmetic | larger-work | layout; small, not looked into. |
| scan-19 | cosmetic | larger-work | same cause as scan-07 (`undoghost.ts:105`). |
| scan-21 | confusing | larger-work | 150 s in my run too; progress would have to come from the worker. |
| scan-24 | confusing | owner-decision | `interaction/carving.ts:1,37`: "a picture as depths", the button is "Choose a picture…"; stretch against fit and a preview are product choices. Seen once by the first tester, not re-run. |
| scan-25 | confusing | owner-decision | `scan3d/README.md:36,103`: "lower left corner at the origin"; the sketch scan's placing is `dec_scan_placing`. Seen once, not re-run. |
| scan-26 | cosmetic | larger-work | a list of small things; the stray brush icon under the bar is on my `v18-d.png` too (489,795). |

## Notes for whoever repairs
- None of the five proposed repairs was applied or run. Each is to be read against the file as it stands.
- The load on this machine was 10 to 15 throughout; one page load timed out at 30 s and was repeated. No finding rests on a timing.
