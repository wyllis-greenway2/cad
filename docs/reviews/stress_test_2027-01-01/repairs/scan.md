# Fix record: group `scan` (scan-04, scan-10, scan-18, scan-23)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (nothing committed). Go-ahead: `in_4148`. Scripts, logs and screenshots:
/tmp/claude-0/s/782312896254/scratchpad/t/fixes/scan/ . Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK),
`python3 tools/check_words.py` (OK), and looks in the real page at port 5174 (mouse and keyboard only). No test was run.
No test in `app/test` imports `scan2d`, `ui/toolchip`, `interaction/inhand` or `paint/start`, so no assertion had to change; no unit
test was added (all four places are page code built on the DOM, with no test file beside them to extend).

## scan-04: fixed
- Wrong: the length that a sheet of paper measured for one picture stayed in the "Longest length" box when another picture, with no
  sheet, was put in, and the new part was made at that size.
- Changed: `app/src/scan2d/start.ts` (`scanAwait`, `sized`, `shut`; two new variables `sheetLength`, `handLength`) and
  `app/src/scan2d/ui/scanpanel.ts` (`show`, the length box's `onInput`; new `byHand`). When a trace comes back with no sheet measure
  and the box still holds the last measure untouched, the box and the sketch go back to what stood there before the measure
  (100 by default, or what the person had typed). A length typed over a measure is the person's and stays.
- Checked (`f23.mjs 04`, `f04.png`, log in this record's folder): sheet.jpg + A4 -> box 168.7, sketch 125.4 x 112.85. Change image ->
  noisy.jpg: box 100 ("No sheet was found"). Sheet = No sheet: box 100, sketch 80.01 x 59.99 (before: 168.7 and 134.98 x 101.19).
  Neighbours: sheet.jpg + A4 again -> 168.7 again; 50 typed over the measure -> 37.17 x 33.45; No sheet -> box stays 50; A4 -> 168.7;
  No sheet -> back to 50.
- For the owner: the choice made is "back to what stood there before the sheet"; an empty box would be the other reading.

## scan-10: fixed (the words only)
- Wrong: in Sculpt and Spray paint the bar's tips said "Enter or a right click applies" although, as decided (`dec_tools_in_hand`),
  neither leaves those modes.
- Changed: `app/src/main.ts` (the `toolChip.update` call: a tool in hand that `stays` passes `stays: true`), `app/src/ui/toolchip.ts`
  (`update`: `stays?: true` on `confirm`; the chip reads "{name}: stays on until the check" and the tick "Apply" for such a mode). Both
  texts were already registered in every language. The keys themselves are untouched. "Cancel (Esc)" on the cross is left: in Sculpt
  Esc with an empty hand does cancel, in Spray paint it does not (that difference is the owner's to settle).
- Checked (`f10.mjs`, `f10.log`): Detail mesh shows "Detail mesh: stays on until the check" and "Apply"; Enter, Enter, right click ->
  still in Sculpt, volume 16000; the tick -> out, History gets `sculpt`, volume 16020.08. Spray paint shows "Spray paint: stays on
  until the check" and "Apply" (`f18.log`). Neighbours (`f10b.mjs`): Move, Push / pull and Fillet still read "Enter or a right click
  applies, Esc cancels" and "Apply (Enter or right click)".

## scan-18: fixed
- Wrong: deleting a pinned picture that was never set down asked "This picture is on the model. Delete it? Its paint stays.", though
  it had painted nothing.
- Changed: `app/src/paint/start.ts` (`discardPicture`): a picture set down keeps the old question; one with pins only is asked "This
  picture has pins. Delete it?". One new sentence, on a line that was already exempt from translation (`// i18n:ok experimental paint
  tool`), so it is English only, as its neighbour is.
- Checked (`f18.mjs 2 4`, `f18.log`): four pairs, Delete picture -> confirm "This picture has pins. Delete it?", History unchanged.
  Neighbour (`f18.mjs 2 1`, `f18-1.log`): one pin -> no question, as before. The set-down case was not driven in the page (its branch
  is the old sentence, unchanged).

## scan-23: fixed
- Wrong: a length that cannot be read (`abc`, `0`, `-5`, `=40+40`) was silently taken as 100 mm, also by Done; and "The sketch could
  not be made." stayed up after a later sketch was made.
- Changed: `app/src/scan2d/start.ts` (new `lengthBad`, `BAD_LENGTH`, `NOT_MADE`; `sized`, `scanMake`, `draw`). An unreadable length
  shows "Type a size above 0." (already in every language; the sentence Impression and Views use) and the sketch stays at the last
  readable length; Done with such a length makes nothing and the window stays; an empty box says nothing while typing but Done
  refuses it; the next sketch made takes "The sketch could not be made." away. `typedLength` and the 100 default for a fresh window
  are untouched.
- Checked (`f23.mjs 23`, `f23.log`, `f23-abc.png`): 80 -> 64.01 x 47.99; abc, 0, -5, =40+40 -> note "Type a size above 0.", sketch
  stays 64.01 x 47.99 (before: jumped to 80.01 x 59.99); 50 -> 40.01 x 29.99, note gone; abc + Done -> window stays, note shown, no
  `sketchScan` step; 0.0001 -> "The sketch could not be made."; 999999 -> made, note gone; 1in -> 20.32 x 15.24; 60 + Done -> "Sketch
  made from the photo", 48.01 x 35.99, History gets `sketchScan`.
- Left as is: after a bad length, emptying the box keeps the note until a readable length is typed; a dial moved while the box is bad
  takes the note away (Done still refuses).

## Harness note
`lib.mjs`'s `see()` threw on an element with an empty `title` (the bar's chip now gets `title = ""` from another repair, `view-16`);
the copy in the scripts folder guards it. Two runs failed once when the page reloaded under them (other fixers saving); rerun passed.

## Diff (my lines only; `main.ts` and `toolchip.ts` also hold other fixers' edits)
```diff
diff --git a/app/src/paint/start.ts b/app/src/paint/start.ts
index 6fd79fab..80964cba 100644
--- a/app/src/paint/start.ts
+++ b/app/src/paint/start.ts
@@ -349,7 +349,7 @@ export function createPaint(host: PaintHost) {
   function discardPicture(k: number): void {
     const one = pictures[k];
     if (!one) return;
-    if ((one.used || one.pairs.length > 1) && !confirm("This picture is on the model. Delete it? Its paint stays.")) return; // i18n:ok experimental paint tool
+    if (one.used ? !confirm("This picture is on the model. Delete it? Its paint stays.") : one.pairs.length > 1 && !confirm("This picture has pins. Delete it?")) return; // i18n:ok experimental paint tool (one pinned but never set down has no paint to stay, `in_4148`)
     const inHand = !!matching && k === current;
     if (inHand) {
       host.decal(null);
diff --git a/app/src/scan2d/start.ts b/app/src/scan2d/start.ts
index 4be65b1a..32942cf9 100644
--- a/app/src/scan2d/start.ts
+++ b/app/src/scan2d/start.ts
@@ -117,6 +117,11 @@ export function createScan2d(host: Scan2dHost): { open(): void; /** the screen i
   const markOf = (s: Session): Mark => ({ cursor: s.history.cursor, count: s.history.commands.length, last: s.history.commands[s.history.commands.length - 1] });
   const edited = (): boolean => { if (!live) return false; const now = markOf(host.session()); return !mark || now.cursor !== mark.cursor || now.count !== mark.count || now.last !== mark.last; };
   const lengthNow = (): number => { const mm = typedLength(typed); return mm !== null && mm > 0 ? mm : 100; };
+  /** what stands in the length box cannot be read as a size above 0 (`in_4148`: it is said, not taken as 100) */
+  const lengthBad = (text: string): boolean => { const mm = typedLength(text); return mm === null || !(mm > 0); };
+  const BAD_LENGTH = "Type a size above 0.", NOT_MADE = "The sketch could not be made.";
+  /** the length a sheet measured, while it stands in the box, and what stood there before it (`in_4148`) */
+  let sheetLength = "", handLength = "";
   const traced = (): ScanResult | LineResult | RepeatResult | null => (scan.busy || !scan.result || ("noSheet" in scan.result && scan.result.noSheet) ? null : scan.result);
   /** Pairs of a place in the picture and the place on the plane it belongs to, from the traced lines. */
   function pairs(before: Session): { plane: Plane; free: boolean; from: V[]; to: V[] } | null {
@@ -175,7 +180,8 @@ export function createScan2d(host: Scan2dHost): { open(): void; /** the screen i
     const keep = { replace: force ? live : from }, on = force ? host.session() : base;
     const done = "curves" in result ? makeLineSketch(on, result, lengthNow(), keep) : makeScanSketch(on, result, lengthNow(), keep);
     asks = false;
-    if (!done.made || !done.sketch) { scan.note = "The sketch could not be made."; return; }
+    if (!done.made || !done.sketch) { scan.note = NOT_MADE; return; }
+    if (scan.note === NOT_MADE) scan.note = scanHelp(); // (the next sketch that is made takes the words away, `in_4148`)
     built = key;
     live = done.sketch;
     host.made(done.session);
@@ -191,7 +197,14 @@ export function createScan2d(host: Scan2dHost): { open(): void; /** the screen i
     world: (canvas) => stand(canvas),
     spot: (x, y) => { const at = standing && host.onPlane(x, y, standing.at, standing.u, standing.v); return at ? standing!.back(at) : null; },
     inView: (target) => host.inView(target),
-    sized: (width) => { typed = width; scan.ownLength = true; refresh(); },
+    sized: (width) => {
+      scan.ownLength = true; sheetLength = "";
+      // (a length that cannot be read is said, and the sketch stays at the last one that could; an empty box is still being typed, `in_4148`)
+      if (lengthBad(width)) { if (width.trim()) scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); }
+      typed = width;
+      if (scan.note === BAD_LENGTH) scan.note = scan.busy ? "Tracing the photo…" : scanHelp();
+      refresh();
+    },
     keep: () => { built = keyNow(); asks = false; scanPanel.show(scanShown()); },
     replace: () => { draw(true); scanPanel.show(scanShown()); },
     take: (file) => void scanTake(file),
@@ -228,7 +241,7 @@ export function createScan2d(host: Scan2dHost): { open(): void; /** the screen i
     scanPanel.close();
     stand(null);
     showing = false;
-    base = live = mark = null; built = ""; asks = false; typed = "";
+    base = live = mark = null; built = ""; asks = false; typed = ""; sheetLength = handLength = "";
     scanId = null;
     from = null;
     if (parked) { Object.assign(scan, parked, { busy: false }); parked = null; }
@@ -277,12 +290,15 @@ export function createScan2d(host: Scan2dHost): { open(): void; /** the screen i
     Object.assign(scan, { busy: false, result });
     scan.note = result ? scanHelp() : scan.as === "part" ? "No part was found. Try a plainer background." : scan.as === "filled" ? "No shapes were found. Try another darkness." : "No lines were found. Try another picture.";
     // (the length the sheet under the part measured is the one the sketch is made with)
-    if (scan.as === "part" && !scan.ownLength && result && "length" in result && result.length) typed = lengthTypedText(Math.round(result.length * 10) / 10);
+    const measured = scan.as === "part" && !scan.ownLength && result && "length" in result && result.length ? lengthTypedText(Math.round(result.length * 10) / 10) : "";
+    if (measured) { if (!sheetLength) handLength = typed; typed = sheetLength = measured; }
+    else { if (sheetLength && !scan.ownLength && typed === sheetLength) typed = handLength; sheetLength = ""; } // (no sheet in this picture: the other one's measure does not size it, `in_4148`)
     refresh();
   }
   /** Done: the sketch stays as it stands, and keeps its scan so that it can be opened again. */
   function scanMake(width: string): void {
     if (scan.busy) return;
+    if (lengthBad(width)) { scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); } // (Done makes nothing at a length that cannot be read: the window stays, `in_4148`)
     typed = width;
     draw();
     const s = host.session(), part = live && Object.values(sceneOf(s).parts).find((p) => p.kind === "corner" && p.sketch === live);
diff --git a/app/src/scan2d/ui/scanpanel.ts b/app/src/scan2d/ui/scanpanel.ts
index 4bca1f7a..7027969b 100644
--- a/app/src/scan2d/ui/scanpanel.ts
+++ b/app/src/scan2d/ui/scanpanel.ts
@@ -40,7 +40,7 @@ export function createScanPanel(host: HTMLElement, steps: readonly string[], say
   const kindRow = panelRow(t("Scan as"), kind);
   const paper = choiceSelect(() => say.sheet(paper.value === "none" ? null : (paper.value as "a4" | "letter")));
   const paperRow = panelRow(t("Sheet under the part"), paper);
-  let measured: string | null = null; // (put in the length box once, so what is typed over it stays)
+  let measured: string | null = null, byHand = ""; // (put in the length box once, so what is typed over it stays; `byHand`: what stood there before it, `in_4148`)
   const detail = document.createElement("input");
   detail.type = "range"; detail.min = "0"; detail.max = "100"; detail.step = "5";
   const detailRow = panelRow(t("Detail"), detail);
@@ -159,7 +159,7 @@ export function createScanPanel(host: HTMLElement, steps: readonly string[], say
   let eraser = false;
   const erase = textButton("Erase", { click: () => { eraser = !eraser; if (shownNow) show(shownNow); } });
   const pointers: [string, (e: PointerEvent) => void][] = [["pointerdown", onDown], ["pointermove", onMove], ["pointerup", onUp], ["pointercancel", onUp]];
-  const width = numberInput({ onInput: () => say.sized(width.value), onEnter: () => width.blur(), onEscape: () => width.blur() });
+  const width = numberInput({ onInput: () => { measured = null; say.sized(width.value); }, onEnter: () => width.blur(), onEscape: () => width.blur() });
   const widthRow = panelRow(t("Width"), width, unitName("mm"));
   const setUnit = (): void => { widthRow.unit.textContent = unitName("mm"); }; // (the setting may have changed since the panel was built)
   const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Done", click: () => say.make(width.value) });
@@ -182,7 +182,8 @@ export function createScanPanel(host: HTMLElement, steps: readonly string[], say
     dialRow.el.style.display = ready && !art ? "block" : "none";
     paperRow.el.style.display = art ? "none" : "block";
     paper.value = v.sheet ?? "none";
-    if (v.measured !== null && v.measured !== measured) width.value = v.measured;
+    if (v.measured !== null && v.measured !== measured) { if (measured === null) byHand = width.value; width.value = v.measured; }
+    else if (v.measured === null && measured !== null && width.value === measured) width.value = byHand; // (the measure is gone: so is its number, `in_4148`)
     measured = v.measured;
     const repeat = v.as === "repeat";
     slant.style.display = v.tilt !== null ? "flex" : "none";
diff --git a/app/src/main.ts b/app/src/main.ts
--
--- a/app/src/main.ts
+++ b/app/src/main.ts
--
+      toolChip.update(dctx.open ? drawingToolFrame() : tool ? null : f.tool, dctx.open ? null : tool ? { ...tool.bar(), ...(tool.stays ? { stays: true as const } : {}) } /* (a mode that stays says so in the bar's tips, `in_4148`) */ : pendingInsert && !f.confirm && !f.tool && !f.sketching ? { kind: "insertfile", label: "Insert file", cancelOnly: true, leaveAction: INSERT_LEAVE_ID } /* (a file that waits for its click has the cross in the bar: nothing to apply, the click places it, `in_2755`) */ : f.confirm, lastDevice === "touch", dctx.open || covered ? [] : f.options, dctx.open ? sheetCanStep() : tool?.canStep?.() ?? f.undoRedo, !dctx.open && f.sketching, !dctx.open && f.sketchCut, dctx.open ? "" : f.sketchName, dctx.open ? null : f.sketchState /* (the detailed display: the sketch's state beside its name, all the time it is open, `dec_detailed_display`; apart from the name, which is typed in, `in_2756`) */, dctx.open ? null : f.openCut?.name ?? null); if (!dctx.open) toolChip.offerTeach(); toolChip.publish(); // (a sheet is a world of its own: none of the model's sketch, options or steps show in the bar, `in_2747`)
diff --git a/app/src/ui/toolchip.ts b/app/src/ui/toolchip.ts
--
--- a/app/src/ui/toolchip.ts
+++ b/app/src/ui/toolchip.ts
--
+    update(tool: { kind: string; label: string; made?: number; drawing?: boolean; done?: boolean; /** the tool of rest (a sheet's Measure): shown, with nothing to put away */ rest?: boolean; /** what the guide and Teach me call it, when not `kind` */ teach?: string } | null, confirm: { kind: string; label: string; text?: string; done?: true; /** a mode that stays (Sculpt, Spray paint): Enter and a right click do not apply it */ stays?: true; cancelOnly?: true; leaveAction?: string; teach?: string } | null = null, touch = false, opts: readonly Option[] = [], can: { undo: boolean; redo: boolean } = { undo: false, redo: false }, sketching = false, cutOn = true, sketchName: string | null = null, sketchStateText: string | null = null, cutName: string | null = null): boolean {
--
+        chip.title = confirm.stays ? `${confirm.label}: stays on until the check` : `${confirm.label}: ${touch ? "Enter or a right click (or a tap away from it) applies, Esc cancels" : "Enter or a right click applies, Esc cancels"}${opts.length ? ", Tab steps through its options, Shift+Enter flips a switch" : ""}`;
+        tick.title = COARSE || confirm.stays ? "Apply" : "Apply (Enter or right click)"; // (a finger has no Enter or right click, `touch-desktop-wording-on-phone`; nor do they apply a mode that stays, `dec_tools_in_hand`, `in_4148`)
```

## Review
Reviewer's scripts and logs: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/scan/review/ (`r04.mjs`, `r23.mjs`, `r10.mjs`, `r18.mjs`, a log per run).
Read: the diff of the five files, `scan2d/start.ts` and `scanpanel.ts` whole round the change, `inhand.ts`, the chip's `update`.
Checks after the review: `npm run typecheck` clean, `check_i18n` OK, `check_words` OK. No test was run; no test file was changed.
All looks were at port 5174, mouse and keyboard only. Two runs were repeated because the page reloaded under them (other fixers saving).

### scan-04: kept
- Diagnosis right (the measure went into `typed` and the box and nothing took it out). The two halves (`start.ts` state, panel's box) stay
  in step in every path read: picture changed, sheet changed, "Scan as" changed, typed over, a scan opened again (`ownLength` true: untouched).
- Seen (`r04a.log`, `r04b.log`): sheet.jpg + A4 -> 168.7, 125.4 x 112.85; Change image noisy.jpg -> box 100; No sheet -> 100, 80.01 x 59.99.
  Neighbours: A4 again -> 168.7; Letter -> 165.4 (117.92 x 115.98); Done with a measure -> `sketchScan` at the measured size; 70 typed
  first, A4 -> 168.7, No sheet -> back to 70 (68.44 x 37.21); one digit of the measure deleted and typed again, No sheet -> stays 168.7
  (the person's now); Cancel, window again -> 100.
- For the owner, one side effect that is new: with a measured part on the screen, "Scan as" turned to line art now starts its Width
  at what stood before the measure (100) and not at the part's measured length (seen: 165.4 -> 100 -> back to 165.4 as a part again).
  The measure is the part's longest length, not a picture's width, so this is left.

### scan-10: kept
- Words only; `inhand.ts` keys untouched; only `sculptHand` and the paint hand have `stays`. The chip's redraw key holds the tool's kind,
  so the tips change with the tool.
- Seen (`r10a.log`, `r10b.log`, `r10c.log`): Detail mesh "stays on until the check" / "Apply"; Enter and a right click stay in Sculpt
  (volume 16000); the tick -> `sculpt` step, 16020.08; Undo -> 16000. Neighbours: Smooth cage reads the same and its cross leaves with
  no step; Spray paint reads the same, Enter, right click and Esc stay in it, the tick leaves; Push / pull after Sculpt and Move after
  paint read "Enter or a right click applies, Esc cancels" / "Apply (Enter or right click)" again.

### scan-18: kept
- Same truth table as before except which sentence is asked. English only on a line already marked `i18n:ok`, as its neighbour.
- Seen (`r18u4.log`, `r18u1.log`, `r18s4.log`): four pins, never set down -> "This picture has pins. Delete it?"; answered No -> the
  picture and its four pins stay; answered OK -> gone, History unchanged. One pin -> no question. Four pins, Done (set down), Pin
  picture again, Delete picture -> the old "This picture is on the model. Delete it? Its paint stays." (the case the fixer had not driven).

### scan-23: corrected
- Fault found in review: Done was refused for an unreadable text even when the length box was not shown. "abc" typed, then a picture in
  which nothing is found ("No part was found", the box hidden): Done answered "Type a size above 0." about a box the person cannot
  see, where before the repair it closed the window.
- Changed by the reviewer, `app/src/scan2d/start.ts` `scanMake` (one line and its comment): the refusal is made only while the box is
  shown (`scan.photo && scanLines().length`, the panel's own rule for the row); otherwise Done goes on with the last readable length,
  as before the repair.
- Seen (`r23a.log`, `r23b.log`, `r23c.log`): 80 -> 64.01 x 47.99; abc, 0, -5, =40+40 -> "Type a size above 0.", sketch stays;
  "2 cm" -> 16 x 12; empty -> no note, sketch stays; 50 -> 40.01 x 29.99; 1e2 -> 80.01 x 59.99; "12,5" -> 10 x 7.5; Done with an
  empty box and with abc -> window stays, note, no step; Cancel after a refusal -> project empty as before. abc then blank.png then
  Done -> window closes (the correction). 0 then 60 then Done -> made at 48.01 x 35.99, Undo and Redo of it work; the window again
  starts at 60; x + Done refused; 40 + Done makes the second sketch.
- Not changed, seen on the way (older than these repairs): after a picture in which nothing is found, Done keeps the sketch of the
  picture before it and says "Sketch made from the photo".
