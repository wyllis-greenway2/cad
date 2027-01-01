# Second tester: device (verification of FINDINGS.md)

Build 8f64cfc3 (served), repo head 5c4030f8. Headless Chromium, 1280x800, fresh page per script. Scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/device/verify/ (v01.mjs, v03.mjs, v04.mjs, v06.mjs). Nothing in the repository was changed; no test or check was run. Machine load was 8 to 14 during the runs; all waits were generous and every number below was read from snapshot() after settle.

Re-run: device-01, -02, -03, -04, -06, -07, -12 (label only), -22. Read in source only (no run): -05, -09, -10, -11, -13, -14. Not looked at beyond classing: the rest.

## Confirmed and plainly fixable (fix-obvious)

### device-01 Inches: "1 1/2", "2'", "1' 6"" typed without clicking into the box give a wrong size. CONFIRMED (v01.mjs, v01-frac-typing.png)
- Numbers (top face of the demo box, typed, Enter): `1 1/2` -> box `11/2`, zmax 139.7 mm (5.5 in); `1' 6"` -> box `16"`, 406.4 mm (16 in, should be 18); `2'` -> box `2`, 50.8 mm (2 in, should be 24); `1'6` -> 16 in. `3/4` -> 19.05 mm (right). `1-1/2` -> 12.7 mm is arithmetic (1 minus 1/2) and is not a defect. `1ft` -> box `1`, 25.4 mm: "ft" is not a unit the app reads (mm, cm, m, in, "); the letters are refused.
- Cause: the keys never reach the number. `app/src/interaction/recognizer.ts:61` passes only `[A-Za-z"]` to a number being typed, so `'` falls through to `keyIntents`, whose `TYPED` set (`app/src/interaction/input/keys.ts:15`) has no `'` and drops it. Space is swallowed at `recognizer.ts:63` (`space = e.down; return []`) and `appendLength` (`app/src/shared/units.ts:158`) has no case for a space, while the reader `typedLength` / `feetInches` (units.ts:127-150) already reads all of these, which is why the focused-box route works.
- Intent: contradicts accepted `dec_length_formats` ("Typing a length reads `1 3/8`, `1 3/8"`, `1+3/8`, `3/8"`, `5'`, `5'3`, `5'-3 1/2"`, `-2'`"). `dom-input.ts:171-175` already keeps Space from starting game mode while a number is typed, so Space is free there.
- Fix (2 files, 3 lines):
  - `app/src/interaction/recognizer.ts:61`: `/^[A-Za-z"]$/` -> `/^[A-Za-z"']$/`
  - `app/src/interaction/recognizer.ts:63`: `if (e.key === " ") { space = e.down; return []; }` -> `if (e.key === " ") { space = e.down; return e.down && !game && !e.mods.ctrl && !e.mods.alt && opts.typing?.() ? [{ type: "typed", key: " ", shift: false }] : []; }` (Space + drag still pans: `space` is still set)
  - `app/src/shared/units.ts` in `appendLength`, after the `'` line (161): `if (key === " ") return unit === "" && /[0-9']$/.test(cur) ? cur + key : null; // (a mixed number, or feet then inches: 1 1/2, 5' 3)`
- Tests that cover this code: `app/test/lengthformats.test.ts` (appendLength, lines 81-86), `app/test/units.test.ts`, `app/test/unitsboxes.test.ts` (typedLength), `app/test/recognizer.test.ts` (line 85: Space then a drag pans, made with no `typing` option, so unchanged). No assertion there needs to change; none asserts that a space or a foot mark is refused after a digit.
- Not covered by the fix: the refusal of `1ft` says nothing useful; Firefox opens quick find on `'` (not tried).

### device-03 Keyboard settings: a key taken from another action. CONFIRMED, but not silent: the notice is drawn off screen (v03.mjs, v03-conflict.png)
- Numbers: `+` on Line, Ctrl+Z: `keys.undo` `["mod+z"]` -> `[]`, `keys.toolLine` -> `["l","mod+z"]`. After Done, a pull to 30 then Ctrl+Z leaves zmax 30 and starts the Line tool. The page does write "Ctrl+Z was Undo's: it is now Line's." but at y = -1404 px (top of the Keyboard card), 1800 px above the row in view.
- Cause: `app/src/ui/settings.ts:314` appends the note once, under the "Space (game mode)" row at the top of the Keyboard section, while the row that was changed is one of about 150 further down. The same place holds the refusal words of device-04.
- Intent: the section's own words say "A key that another action has moves to the one you set it on", so the move is intended; the notice being out of view is not.
- Fix (`app/src/ui/settings.ts`, about 5 lines):
  - line 61: add `let noteAt: string | null = null;`
  - line 314: `if (note) k.append(warnNote(note));` -> `if (note && noteAt === null) k.append(warnNote(note));`
  - line 315, end of the group loop: `k.append(keyRow(a, p.keys));` -> `{ k.append(keyRow(a, p.keys)); if (note && noteAt === a.id) k.append(warnNote(note)); }`
  - line 484: `if (!c.ok) { note = c.why; draw(); return; }` -> `if (!c.ok) { note = c.why; noteAt = capturing.action; draw(); return; }`
  - before line 491: `noteAt = capturing.action;`
- Tests: `app/test/preferences.test.ts` covers `rebind` / `chordOf` / `takenBy` (unchanged); nothing tests the page's DOM. No assertion changes.

### device-04 Keyboard settings: refused keys say nothing; Ctrl+W can be bound. CONFIRMED in part (v03.mjs)
- Tab, 5, Shift: the row stays on "Press a key…", keys unchanged. Ctrl+W: taken (`toolLine` gets `mod+w`). The refusals do have words (`chordOf`, `app/src/interaction/preferences.ts:134-137`: "a number alone is typed into the number boxes: hold Ctrl, Shift or Alt with it", "press a key with it", "that key is kept for typing and moving the view") but they are drawn in the same off-screen place as device-03.
- Fix: the device-03 repair shows them under the row. Refusing Ctrl+W / Ctrl+T / Ctrl+N is a small product choice for the owner (one more case in `chordOf`), not included.

### device-07 `html lang` stays "en"; chosen options have no aria state. CONFIRMED for lang (v06.mjs)
- Deutsch chosen: `localStorage cad.language = de`, page in German, `document.documentElement.lang === "en"`, also after a reload. aria-pressed was read in source only.
- Cause: `app/index.html:2` has `lang="en"` and nothing sets it: `app/src/main.ts:372` (start) and `chooseLanguage` (main.ts:375) only set `language.code`. `toggle` (`app/src/ui/settings.ts:105`) marks the chosen button by look only.
- Intent: nothing in `docs/decisions/dec_languages.md` asks for it.
- Fix:
  - `app/src/main.ts` before line 372: `const htmlLang = (c: string): string => (c === "zhtw" ? "zh-Hant" : c === "zh" ? "zh-Hans" : c === "pt" ? "pt-BR" : c);`; after line 372: `document.documentElement.lang = htmlLang(language.code);`; first line of `chooseLanguage`: `document.documentElement.lang = htmlLang(code);`
  - `app/src/ui/settings.ts:107` in `toggle`: add `b.setAttribute("aria-pressed", String(on));`
- Tests: none cover these lines (`families.test.ts` and `profiles.test.ts` import from the settings page's helpers only). Labels for the `select`s are left (larger).

### device-22 (second half) Grid spacing lists "0.1 mm (default)" while "Automatic" is the default. CONFIRMED (v04.mjs)
- Fresh profile: Grid spacing value `usual`, shown "Automatic", options `Automatic, 0.1 mm (default), 0.5 mm, 1 mm, 5 mm, 10 mm`.
- Cause: `stepChoices` (`app/src/ui/settings.ts:251`) tags whichever value equals `STEP_DEFAULT_MM`, and the grid list (line 253) shares it with the arrow step list.
- Intent: contradicts accepted `dec_settings_more` ("The grid spacing has no one value (it fits the view), so it keeps "Automatic"").
- Fix (`app/src/ui/settings.ts`): line 251 add a last parameter `tagged = true` and use `t: tagged && m === STEP_DEFAULT_MM ? tag(texts[i]!) : texts[i]!`; line 253 mm branch: `stepChoices(t("Automatic"), [0.1, 0.5, 1, 5, 10], [0.1, 0.5, 1, 5, 10].map(mmText), false)`.
- Tests: none reference `stepChoices` or the grid list.
- First half (Axes and planes: Hide acts on a new or opened project): as decided, `dec_model_panel` ("the axes one is how a new or opened project starts; the dot at the origin still switches them"). Owner-decision; renaming the row is a wording choice.

### device-10 zh-TW "草圖（複數）". Read in the file, not re-run. fix-obvious
- `app/src/locales/zhtw.ts:949` `"Show the sketches": "顯示草圖（複數）"` -> `"顯示草圖"`; `:962` `"Sketches": "草圖（複數）"` -> `"草圖"` (zh.ts has 显示各草图 / 草图).

### device-11 "Search settings" stays English after a language change. Read, not re-run. fix-obvious for the placeholder
- Cause: `app/src/ui/settings.ts:174` sets the placeholder once, when the page object is made, with `translate="no"`, so the page translator never touches it again; every locale has the key (de.ts:47 "Einstellungen durchsuchen"). Fix: move `search.placeholder = t("Search settings"); search.setAttribute("aria-label", t("Search settings"));` into `draw()` (or repeat it there). "Undid:" (`app/src/main.ts:4096`, built as `Undid: ${changeWords(...)}`) was not traced.

## Confirmed, as decided or a product choice (owner-decision)

### device-02 A comma is read as a decimal point with Decimal mark "Point". CONFIRMED numbers; not a defect by the record (v01.mjs, v04.mjs, v02-second-mark.png)
- `1,000` -> box `1.000`, zmax 1 mm. `1,234.5` -> box `1.2345`, 1.2345 mm. The first tester's "no warning" is not right for the second case: at the second mark the bar says "That key is not allowed in a number box (digits, + - * /, brackets, a unit)" and keeps saying it.
- Mechanism: `appendTyped` (`app/src/shared/numbers.ts:46`) writes a typed `,` as `.` and refuses a second mark in one number.
- Intent: accepted `dec_number_marks`: "Only what is shown changes ... Typing reads both (`typedNumber`, as before) ... No thousands grouping is shown", and `in_3176` point 13 ("a mistyped number shows a message and applies what is visible", the owner took the recommendation). What could still be better is the wording of the message (it does not say "a second decimal mark") and that `1,000` alone gets no message: for the owner.

### device-12 Inches: the default step is 0.1 mm. CONFIRMED for the label; drags not re-run (v04.mjs)
- Inches: Arrow key step shows "0.0039 in (default)", options `0.001", 0.01", 1/32", 1/16", 1/8"`. (`settings.op.stepMm` null, `app/src/shared/settings.ts:119`; list at `app/src/ui/settings.ts:254`.)
- Intent: accepted `dec_settings_more`: "the arrow key step is 0.1 mm ... In inches the arrow key step offers "0.1 mm (default)" first, as none of its inch values is it." Changing the inch default (0.01" or 1/16") is the owner's choice. Small side effect worth knowing: the tag written as "0.1 mm (default)" is turned to "0.0039 in (default)" by the page's unit pass.

### device-05 SolidWorks preset: Ctrl + middle drag does not pan. Not re-run
- `app/src/interaction/bindings.ts:17` and `input/mouse.ts:34`: Ctrl + the middle button is the round select brush, by accepted `dec_selection_tools` ("Area select (`in_3878`, the human's design): Ctrl + the wheel's button draws with a round brush"). It conflicts with a sentence of accepted `dec_first_setup_presets` (line 43: with the middle button rotating, Pan is "Hold the Ctrl key and the middle button"), which is older. Which wins, and a line in the preset's notes, is the owner's.

### device-13 Phone keypad has no `'` and no space; device-14 the letter keyboard is a-z only. Read, not re-run
- `app/src/ui/keypad.ts:157` (the units page: mm cm m in " ( ) / + − ×, all 11 slots used) and `:150-152` (q..p, a..l, z..m, _, space, "."). The app's own keyboard replacing the phone's is the owner's directive (`in_2817`: "can we just do our own keyboard instead of it prompting the device keyboard?"; names too, `in_2961`). A foot key needs a slot; names in other scripts need the phone's keyboard back for name boxes. Both are layout / product choices.

### device-15 Phone sketching: the second tap accepts the floating cursor. Not re-run
- As written in `dec_touch_sketching` (`in_288`) and `dec_learn_guide` (`doTapAim`). Note `dec_touch_sketching` is `provisional`, `ai-unreviewed`, so it is a product choice still open to the owner.

### device-24 Usage statistics on by default. Not re-run. Owner / legal.

## Confirmed, needs real work (larger-work)

### device-06 Keyboard-only and screen-reader use. CONFIRMED in part, one claim REFUTED (v04.mjs, v06.mjs, v06-menu-arrows.png)
- Confirmed: 14 Tabs leave `document.activeElement` on BODY; 0 `button` elements and 0 tabbable elements on the main screen (12 elements do carry role=button); a menu row is a SPAN with no role, tabIndex -1.
- Refuted: "arrows and Enter do nothing" in the menu and the ring. With "..." open, ArrowDown twice lights Save… (screenshot); `O` opens the ring, ArrowRight twice says "Constraints" in the bar, Enter opens that group ("Back" shown). `app/src/main.ts:4005-4012` (`in_2672`, `in_2689`). So the app can be walked by keys once a menu is open; what is missing is DOM focus, roles and labels (and a key for the "..." list unless one is set in Settings).
- No decision asks for or against it. Repair is wide (bar, menu, ring, canvases): larger-work.

### device-09 "Teach me" stays in the earlier language. Read, not re-run
- Likely cause (read, not proven by a run): `app/src/ui/translate.ts:19` takes a node whose text equals what it last wrote as "our own write" and skips it; `restore` (line 46) only walks what is attached to the page, so a bar button that was out of the page when the language changed keeps the old language for good. A small repair in one file, but it touches the one translator of every text, so it wants a run before it is called obvious.

## Not re-tested (cosmetic / idea)
- device-08 reduced motion not honoured: idea, larger-work (no decision).
- device-16 bottom bar scrolls with no sign: cosmetic, owner-decision (`dec_bar_overflow` governs the bar).
- device-17 the notice's close cross under "..." on a phone: cosmetic, larger-work (layout).
- device-18 first tap on "..." only closes History: cosmetic, owner-decision.
- device-19 landscape Save window overlap: cosmetic, larger-work (layout).
- device-20 small touch targets: cosmetic, larger-work.
- device-21 "..." menu cut at 400x300 with no scroll sign: cosmetic, larger-work.
- device-23 Keyboard list naming: idea, owner-decision.

## Summary
- fix-obvious: device-01 (wrong size, contradicts `dec_length_formats`), device-03 and -04 (notice off screen), device-07 (lang), device-22 second half (contradicts `dec_settings_more`), device-10, device-11 (placeholder).
- The first tester's device-02 and device-12 are real observations but are what accepted decisions say; device-06 overstated (menu and ring do take arrows and Enter).
- No console or page error in any of my four runs.
