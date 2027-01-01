# Repairs, group `device` (stress test 2027-01-01, `in_4148`)

Working copy: /tmp/claude-0/s/782312896254/scratchpad/fix (not committed). Scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/device/ (f01.mjs, f01b.mjs, f03.mjs; the whole diff of my files except main.ts: device.diff).
Checks run: `npm run typecheck` (clean), `python3 tools/check_i18n.py` (OK, 7557 texts), `python3 tools/check_words.py` (OK). No test was run.

## device-01 fixed
- Wrong: in a size typed by the keys (without clicking into the box) the space and the foot mark were dropped, so `1 1/2` became 11/2 (5.5 in), `1' 6"` 16 in and `2'` 2 in; accepted `dec_length_formats` says these are read.
- Changed: `app/src/interaction/recognizer.ts` `feed` (the foot mark goes to a number being typed; Space too, and still counts as held so Space + drag pans), `app/src/shared/units.ts` `appendLength` (a space after a digit or the foot mark is taken; a unit may follow the space, `10 mm`).
```diff
diff --git a/app/src/interaction/recognizer.ts b/app/src/interaction/recognizer.ts
index 7454ed2a..7e049df5 100644
--- a/app/src/interaction/recognizer.ts
+++ b/app/src/interaction/recognizer.ts
@@ -61 +61 @@ export function createRecognizer(opts: { input?: typeof settings.input; /** the
-        if (e.down && !game && !e.mods.ctrl && !e.mods.alt && /^[A-Za-z"]$/.test(e.key) && opts.typing?.()) return [{ type: "typed", key: e.key, shift: e.mods.shift }]; // (`1e1` and `10mm` typed for a size fired E, M and C: the figure was dropped and another extruded, `in_2689`, `precise-hotkeys-fire-inside-typed-number`)
+        if (e.down && !game && !e.mods.ctrl && !e.mods.alt && /^[A-Za-z"']$/.test(e.key) && opts.typing?.()) return [{ type: "typed", key: e.key, shift: e.mods.shift }]; // (`1e1` and `10mm` typed for a size fired E, M and C: the figure was dropped and another extruded, `in_2689`, `precise-hotkeys-fire-inside-typed-number`; the foot mark too, `5'`, `dec_length_formats`, `in_4148`)
@@ -63 +63 @@ export function createRecognizer(opts: { input?: typeof settings.input; /** the
-        if (e.key === " ") { space = e.down; return []; } // (held, a drag pans, outside game mode; whether it begins or ends game mode is the platform's to say, below)
+        if (e.key === " ") { space = e.down; return e.down && !game && !e.mods.ctrl && !e.mods.alt && opts.typing?.() ? [{ type: "typed", key: " ", shift: false }] : []; } // (held, a drag pans, outside game mode; whether it begins or ends game mode is the platform's to say, below. In a number being typed it is the space of `1 1/2` and `5' 3` as well, `dec_length_formats`, `in_4148`)
diff --git a/app/src/shared/units.ts b/app/src/shared/units.ts
index 6c67dbad..df0cf0bc 100644
--- a/app/src/shared/units.ts
+++ b/app/src/shared/units.ts
@@ -162 +162,2 @@ export function appendLength(cur: string, key: string): string | null {
-  if (/^[A-Za-z"]$/.test(key)) return /[0-9.)]$/.test(num) && ["m", "mm", "c", "cm", "i", "in", '"'].includes(unit + key.toLowerCase()) ? cur + key.toLowerCase() : null;
+  if (key === " ") return unit === "" && /[0-9']$/.test(cur) ? cur + key : null; // (a mixed number, or feet then inches: `1 1/2`, `5' 3`; typed by the keys it made 11/2 and 16 inches, `in_4148`)
+  if (/^[A-Za-z"]$/.test(key)) return /[0-9.)] ?$/.test(num) && ["m", "mm", "c", "cm", "i", "in", '"'].includes(unit + key.toLowerCase()) ? cur + key.toLowerCase() : null;
```
- Seen at port 5174 (f01.mjs, f01b.mjs; top face of the demo box, typed, Enter; zmax from snapshot): mm system: `30` -> 30, `1 1/2` -> 38.1, `2'` -> 609.6, `10 mm` -> 10, `1 in` -> 25.4. Inches: `1 1/2` -> 38.1 (1.5 in, was 139.7), `1 1/2"` -> 38.1, `1-1/2` -> 12.7 (a subtraction, as before), `3/4` -> 19.05, `2` -> 50.8, `10 mm` -> 10, `10mm` -> 10. Feet: `1' 6"` -> 457.2 (18 in, was 16), `2'` -> 609.6 (24 in, was 2), `1'6` -> 18 in, `1' 6 1/2"` -> 469.9 (18.5 in). `12  5` -> refused in words ("12 5" is not a number yet), box unchanged at 20. A rectangle with `1 1/2` Tab `2` typed in inches: 38.1 x 50.8 mm. Space + drag with a push open still pans (camera target moved). No console error. Screenshots f01-frac-typing.png, f01-feet-typing.png, f01-rect.png.
- Tests (not run): added `[in_3023] a space can be typed after a number or the foot mark...` in `app/test/lengthformats.test.ts`; added `keys: while a number is typed, Space and the foot mark are typed into it...` in `app/test/recognizer.test.ts`. No existing assertion needed changing.
- Left for the owner / side effect to know: Space held for a pan drag while a number is half typed now also puts a space in that number (`3` Space-drag `5` gives `3 5`, which Enter refuses in words; before it gave `35`). `1ft` is still refused with the general "that key is not allowed" words ("ft" is not a unit the app reads). Firefox's quick find on `'` was not tried.

## device-03 fixed
- Wrong: when a key set on one action was taken from another (Ctrl+Z from Undo), the page did say so, but at the top of the Keyboard list, far out of view (y = -1404 px).
- Changed: `app/src/ui/settings.ts`: the note is remembered with the action it is about (`noteAt`, set in `onKey`) and drawn inside that action's row (`keyRow`), on a line of its own; the one place at the top of the list is gone. Being part of the row, it also stays when the list is searched.
- Seen (f03.mjs, f03-conflict.png): `+` on Line, Ctrl+Z: keys.undo `[]`, keys.toolLine `["l","mod+z"]` (the move itself is as the section's words say), and "Ctrl+Z was Undo's: it is now Line's." at y = 431, in view, under the Line row. A normal rebind (Ctrl+Shift+F9 on Rectangle) sets the key and shows no note; Esc clears the note.
- Tests: none cover the page's DOM; `preferences.test.ts` (rebind, chordOf) unchanged.

## device-04 fixed (the silent part)
- Wrong: a key that cannot be set (Tab, a digit alone, Shift alone) seemed to do nothing, because the reason was written in the same out-of-view place.
- Changed: the same repair as device-03.
- Seen (f03.mjs, f04-refused.png, f04-search.png): Tab -> "that key is kept for typing and moving the view"; 5 -> "a number alone is typed into the number boxes: hold Ctrl, Shift or Alt with it"; Shift -> "press a key with it"; each under the Line row at y = 431, keys unchanged. With "rectangle" typed in the search, 5 on Rectangle shows its reason under that row (y = 197).
- Left for the owner: Ctrl+W / Ctrl+T / Ctrl+N can still be set although the browser takes them first (a product choice: one more case in `chordOf`).

## device-07 fixed (lang and the chosen state of the choice buttons)
- Wrong: the page told browsers and screen readers it was in English whatever language was chosen, and which button of a choice was the chosen one was shown by colour only.
- Changed: `app/src/main.ts`: new `sayLanguage` sets `document.documentElement.lang` at the start and in `chooseLanguage` (zh -> zh-Hans, zhtw -> zh-Hant, pt -> pt-BR, else the code). `app/src/ui/settings.ts` `toggle`: `aria-pressed` true / false (as the saved presets' buttons already had); taken off the "New preset" plus, which is made with `toggle` but is no choice.
```diff
@@ -373,0 +378,3 @@ await loadLanguage(language.code).catch(() => {}); // (before anything is writte
+/** The page says which language it is in (`lang` of the document, as a browser and a screen reader name it): it said "en" whatever was chosen (`in_4148`). */
+const sayLanguage = (c: LanguageCode): void => { document.documentElement.lang = c === "zhtw" ? "zh-Hant" : c === "zh" ? "zh-Hans" : c === "pt" ? "pt-BR" : c; };
+sayLanguage(language.code);
@@ -376,0 +384 @@ function chooseLanguage(code: LanguageCode): Promise<void> {
+  sayLanguage(code);
```
- Seen (f03.mjs): lang `en` at the start; Deutsch -> `de`; 繁體中文 -> `zh-Hant`, and still `zh-Hant` after a reload. 102 buttons carry aria-pressed, the chosen ones "true" (English, Millimetres, ...), "New preset" has none.
- Tests: none cover these lines; none added (DOM only).
- Left for the owner: labels for the `select` boxes, and the wider keyboard / screen-reader work of device-06.

## device-22 fixed (second half)
- Wrong: Grid spacing listed "0.1 mm (default)" although its default is "Automatic" (accepted `dec_settings_more`).
- Changed: `app/src/ui/settings.ts` `stepChoices` takes `tagged = true`; the millimetre grid list passes `false`. The arrow key step list is as it was.
- Seen (f03.mjs): grid options `Automatic, 0.1 mm, 0.5 mm, 1 mm, 5 mm, 10 mm`; arrow step `0.01 mm, 0.1 mm (default), 0.5 mm, 1 mm, 5 mm`.
- Tests: none reference it; none added.
- Left for the owner: first half (Axes and planes "Hide" acts on a new or opened project) is as `dec_model_panel` decided; a wording choice.

## device-10 fixed
- Wrong: Traditional Chinese showed "草圖（複數）" ("Sketches (plural)") as a label.
- Changed: `app/src/locales/zhtw.ts`: "Show the sketches" -> "顯示各草圖", "Sketches" -> "草圖" (as zh.ts has 显示各草图 / 草图).
- Seen: with 繁體中文 chosen no "複數" on the Settings page (f03.mjs); the two lines read in the file. check_i18n and check_words OK.

## device-11 fixed (the placeholder)
- Wrong: "Search settings" stayed in the language the app started in after another was chosen.
- Changed: `app/src/ui/settings.ts`: the search box's placeholder and aria-label are written in English and no longer marked `translate="no"`, so the page's translator (`ui/translate.ts`, which already does placeholders and never touches what is typed in a box) puts them into the language like every other text. (The second tester's proposal, saying it again in `draw()`, was tried and did not work: the drawing runs before the language's table has loaded.)
- Seen (f03.mjs, f11-de.png): English "Search settings"; Deutsch -> "Einstellungen durchsuchen"; 繁體中文 -> "搜尋設定" (placeholder and aria-label both).
- Left for the owner: "Undid:" staying English (`main.ts`, not traced by the second tester) was not touched.

## All of `app/src/ui/settings.ts` (device-03, -04, -07, -22, -11)
```diff
diff --git a/app/src/ui/settings.ts b/app/src/ui/settings.ts
index 92943f81..2aa45bfe 100644
--- a/app/src/ui/settings.ts
+++ b/app/src/ui/settings.ts
@@ -61,0 +62 @@ export function createSettings(host: HTMLElement, read: () => Prefs, change: (c:
+  let noteAt = ""; // (the action whose key the note is about: it is said in that action's row, `in_4148`)
@@ -108,0 +110 @@ export function createSettings(host: HTMLElement, read: () => Prefs, change: (c:
+    b.setAttribute("aria-pressed", String(on)); // (which one is chosen is said, not only shown, `in_4148`)
@@ -168,0 +171 @@ export function createSettings(host: HTMLElement, read: () => Prefs, change: (c:
+    if (note && noteAt === a.id) { const w = warnNote(note); w.style.flex = "1 0 100%"; w.style.boxSizing = "border-box"; r.append(w); } // (under the key it is about: at the top of the list it was out of view, and a refused key seemed to do nothing, `in_4148`)
@@ -174 +177 @@ export function createSettings(host: HTMLElement, read: () => Prefs, change: (c:
-  search.type = "search"; search.placeholder = t("Search settings"); search.setAttribute("aria-label", t("Search settings")); search.setAttribute("translate", "no");
+  search.type = "search"; search.placeholder = "Search settings"; search.setAttribute("aria-label", "Search settings"); // (in English, for the page to put into the language as it does every text: said once in the language of the start, it stayed in it, `in_4148`)
@@ -251 +254 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
-    const stepChoices = (first: string | null, mms: number[], texts: string[]): { v: string; t: string }[] => [...(first === null ? [] : [{ v: "usual", t: first }]), ...mms.map((m, i) => ({ v: String(m), t: m === STEP_DEFAULT_MM ? tag(texts[i]!) : texts[i]! }))];
+    const stepChoices = (first: string | null, mms: number[], texts: string[], tagged = true): { v: string; t: string }[] => [...(first === null ? [] : [{ v: "usual", t: first }]), ...mms.map((m, i) => ({ v: String(m), t: tagged && m === STEP_DEFAULT_MM ? tag(texts[i]!) : texts[i]! }))]; // (`tagged` off for the grid: its default is "Automatic", not 0.1 mm, `dec_settings_more`, `in_4148`)
@@ -253 +256 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
-    const gridList = inch ? stepChoices(t("Automatic"), [1.5875, 3.175, 6.35, 12.7, 25.4], ['1/16"', '1/8"', '1/4"', '1/2"', '1"']) : stepChoices(t("Automatic"), [0.1, 0.5, 1, 5, 10], [0.1, 0.5, 1, 5, 10].map(mmText));
+    const gridList = inch ? stepChoices(t("Automatic"), [1.5875, 3.175, 6.35, 12.7, 25.4], ['1/16"', '1/8"', '1/4"', '1/2"', '1"']) : stepChoices(t("Automatic"), [0.1, 0.5, 1, 5, 10], [0.1, 0.5, 1, 5, 10].map(mmText), false);
@@ -314 +316,0 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
-    if (note) k.append(warnNote(note));
@@ -395 +397 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
-    add.innerHTML = iconSvg("plus"); add.title = "New preset"; add.setAttribute("aria-label", "New preset"); add.style.padding = "0"; add.style.minWidth = `${BAR_BTN}px`;
+    add.innerHTML = iconSvg("plus"); add.title = "New preset"; add.setAttribute("aria-label", "New preset"); add.removeAttribute("aria-pressed"); add.style.padding = "0"; add.style.minWidth = `${BAR_BTN}px`;
@@ -484 +486 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
-      if (!c.ok) { note = c.why; draw(); return; }
+      if (!c.ok) { note = c.why; noteAt = capturing.action; draw(); return; }
@@ -490,0 +493 @@ choice("Edge lines", [{ v: "on", t: "Show" }, { v: "off", t: "Hide" }], p.outlin
+      noteAt = capturing.action;
```
## `app/src/locales/zhtw.ts`, tests
```diff
diff --git a/app/src/locales/zhtw.ts b/app/src/locales/zhtw.ts
index 6b98bc33..499a1eda 100644
--- a/app/src/locales/zhtw.ts
+++ b/app/src/locales/zhtw.ts
@@ -949 +949 @@ export const ZHTW: Record<string, string> = {
-  "Show the sketches": "顯示草圖（複數）",
+  "Show the sketches": "顯示各草圖",
@@ -962 +962 @@ export const ZHTW: Record<string, string> = {
-  "Sketches": "草圖（複數）",
+  "Sketches": "草圖",
diff --git a/app/test/lengthformats.test.ts b/app/test/lengthformats.test.ts
index ea82e0a0..b2233b2f 100644
--- a/app/test/lengthformats.test.ts
+++ b/app/test/lengthformats.test.ts
@@ -7 +7 @@ import { panelChange, drawingPanel } from "../src/interaction/drawingtools.ts";
-import { styleOf, type Drawing } from "../src/operation/drawing.ts";
+import { styleOf, textPoints, type Drawing } from "../src/operation/drawing.ts";
@@ -88,0 +89,12 @@ test("[in_3023] the foot mark can be typed after a number, once, and the inch ma
+test("[in_3023] a space can be typed after a number or the foot mark: a mixed number, feet then inches (`in_4148`)", () => {
+  let t = ""; for (const k of "1 1/2") t = appendLength(t, k) ?? t;
+  assert.equal(t, "1 1/2"); assert.ok(Math.abs(typedLength(t)! - 1.5 * IN) < 1e-9, "one and a half inches, not 11/2");
+  t = ""; for (const k of `1' 6"`) t = appendLength(t, k) ?? t;
+  assert.equal(t, `1' 6"`); assert.ok(Math.abs(typedLength(t)! - 18 * IN) < 1e-9, "a foot and six inches, not 16");
+  assert.equal(appendLength("", " "), null, "a space needs a number before it");
+  assert.equal(appendLength("1 ", " "), null, "one space");
+  assert.equal(appendLength("5mm", " "), null, "none after a unit");
+  t = ""; for (const k of "10 mm") t = appendLength(t, k) ?? t;
+  assert.equal(t, "10 mm", "the unit may follow the space"); assert.equal(typedLength(t), 10);
+});
+
@@ -134,0 +147,8 @@ test("[in_3023] a sheet has a Dimension format of its own, kept in the drawing;
+test("[in_4148] a sheet's text size in points is read with a decimal comma, as every number box; what is no size is refused", () => {
+  const made = panelChange(scene, sheet(), null, "inkText", "14,4", {});
+  assert.ok(made.ok && textPoints(made.value.drawing) === 14.4);
+  const unit = panelChange(scene, sheet(), null, "inkText", "12 pt", {});
+  assert.ok(unit.ok && textPoints(unit.value.drawing) === 12);
+  for (const bad of ["", "abc", "0", "-5", "9999"]) assert.ok(!panelChange(scene, sheet(), null, "inkText", bad, {}).ok, bad);
+});
+
diff --git a/app/test/recognizer.test.ts b/app/test/recognizer.test.ts
index 114eca0e..5213e350 100644
--- a/app/test/recognizer.test.ts
+++ b/app/test/recognizer.test.ts
@@ -88,0 +89,8 @@ test("mouse: right click is the menu; middle-drag, Shift + right-drag, Alt + Shi
+test("keys: while a number is typed, Space and the foot mark are typed into it, and Space with a drag still pans (`dec_length_formats`, `in_4148`)", () => {
+  const r = createRecognizer({ typing: () => true });
+  assert.deepEqual(run(r, [{ kind: "key", key: "'", down: true, mods: none, t: 1 }]), [{ type: "typed", key: "'", shift: false }]);
+  assert.deepEqual(run(r, [{ kind: "key", key: " ", down: true, mods: none, t: 2 }]), [{ type: "typed", key: " ", shift: false }]);
+  assert.deepEqual(types(run(r, [ev("down", 0, 0), ev("move", 20, 0)])), ["pan"]);
+  assert.deepEqual(run(createRecognizer(), [{ kind: "key", key: " ", down: true, mods: none, t: 1 }]), [], "with no number typed Space is not typed");
+});
+
```
## Files changed
app/src/interaction/recognizer.ts, app/src/shared/units.ts, app/src/ui/settings.ts, app/src/main.ts (three lines by `LANG_KEY` / `chooseLanguage`), app/src/locales/zhtw.ts, app/test/lengthformats.test.ts, app/test/recognizer.test.ts

## Review
Reviewer's scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/fixes/device/review/ (r01.mjs, r01b.mjs, r03.mjs, r03b.mjs; r03-conflict-390.png, r03-conflict-1280.png, r01-line.png, r01-feet.png, r03-zhtw-390.png). All runs at port 5174, mouse and keys only, no console or page error. Checks: `npm run typecheck` clean, `check_i18n` OK (7557 texts), `check_words` OK. No test was run.

- **device-01: corrected (kept, one line added by the reviewer).**
  - Read: the only reader of a typed Space is `doTyped` -> `typedOrRefused`, which already leaves a refused space without words (`!/^[0-9 \-]$/`), so Space + drag with a box open and nothing typed says nothing and types nothing. Every number box that is not a length (`appendTyped`: angle, count, repeat, rotate) refuses the space in silence. The ring and the "..." list take the key without closing. Game mode by Space is untouched (`dom-input.ts` already holds it back while a number is typed).
  - Found: `1 1/2 in` typed by the keys (now possible) showed "1 1/2 in" and made 139.7 mm (5.5 in): `typedLength` read the number before a unit with `arithmetic`, which drops spaces. The same wrong size was there before in a clicked box. Corrected in `app/src/shared/units.ts` `typedLength`: `const n = typedNumber(m[1]!)` -> `const n = MIXED.test(m[1]!) ? feetInches(m[1]!) : typedNumber(m[1]!)` with a comment citing `in_4148`; two assertion lines added to the fixer's new test in `app/test/lengthformats.test.ts` (`1 1/2 in` is 1.5 in). Nothing else of the repair changed.
  - Seen after the correction: inches fractional `1 1/2` 38.1, `1' 6"` 457.2, `2'` 609.6, `3/4` 19.05, `1 1/2"` 38.1, `2` 50.8, `10 mm` 10, `1 1/2 in` 38.1 (was 139.7), `5'-3 1/2"` 1612.9. Millimetres: `25` 25, `3 ` (trailing space) 3, `5mm ` (space refused after the unit) 5, `1 2` refused in words and the body unchanged, `12,5` 12.5, `10+5` 15, `1 1/2` 38.1, `2 cm` 20, `1'6 1/2` 469.9, `1 1/2 mm` 1.5, `1/2 in` 12.7, `1.5 in` 38.1. Space alone and Space + drag with a face picked and nothing typed: nothing typed, no message, the view pans, and `7` Enter after it gives 7. Space + drag with nothing open pans. A line: length `1 1/2`, Tab, angle `4 5` gives 45 with no message (the angle box refuses the space).
  - For the owner: Space + drag while a number is half typed puts a space in it (the fixer's note, confirmed: `3 5` is refused in words). A space inside a sum is still dropped by the reader (`1 2+3` reads as 12+3, as it did in a clicked box before). `1 1/2 mm` is read as 1.5 mm (the unit written wins over "a space-separated fraction is always inches" of `dec_length_formats`; before it was 5.5 mm).
- **device-03: kept.** `note` is only ever set in `onKey`, where `noteAt` is set with it; every other place clears it. Seen: "Ctrl+Z was Undo's: it is now Line's." inside the Line row at y = 431 (1280 wide) and y = 456 at 390 wide, within the row, no sideways scroll (r03-conflict-390.png looked at); searching "rectangle" hides it with its row and clearing the search brings it back; pressing another row's key, Esc, and Done then Settings again all clear it; W added to Circle shows "W is Fly forward while game mode is on and Circle while it is off." in the Circle row.
- **device-04: kept.** Tab, 5 and Shift on Circle: each reason shown in the Circle row, in view, keys unchanged (`["c"]`); gone after Esc.
- **device-07: kept.** `lang`: en at the start, de, zh-Hans, pt-BR, zh-Hant, en again, zh-Hant after a reload. `aria-pressed` follows the choice (Millimetres true / Inches false, swapped after Inches is pressed), 102 buttons, none on "New preset".
- **device-22 (second half): kept.** Grid: "*Automatic, 0.1 mm, 0.5 mm, 1 mm, 5 mm, 10 mm"; in inches "*Automatic, 1/16", ..."; arrow step keeps "0.1 mm (default)" (and "0.0039 in (default)" in inches, as before); choosing 0.1 mm for the grid selects it.
- **device-10: kept.** zh-TW: no "複數" on the Settings page or in History; History reads "草圖" and "草圖 1".
- **device-11: kept.** The translator (`ui/translate.ts`) does `placeholder` and `aria-label` and never the value. Seen: "Search settings" -> "Einstellungen durchsuchen" -> "搜索设置" -> "Pesquisar configurações" -> "搜尋設定" -> back to "Search settings" in English; "Raster" typed in German stays as typed and filters the page.
- Tests: the two added tests match the code as read (helpers `run`, `types`, `none` exist; no existing assertion was changed). The `[in_4148] a sheet's text size in points...` test in the same file's diff is another group's.

Files changed by this group after review: app/src/interaction/recognizer.ts, app/src/shared/units.ts, app/src/ui/settings.ts, app/src/main.ts (`sayLanguage`, three lines), app/src/locales/zhtw.ts, app/test/lengthformats.test.ts, app/test/recognizer.test.ts
