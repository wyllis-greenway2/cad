# touch-trackpad-layout-keyboard (10: 7 minor, 3 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## laptop-keyboard-only-stops-at-first-point

**Keyboard only: Tab moves nothing, the '...' menu takes no keys, and a tool gives no way to place the first point or type sizes before it**

- **Is:** minor, ux, mend; known, still open (`firstrun-14 (partly-fixed)`); second tester: confirmed-with-correction
- **After the retry:** By keyboard alone Tab never leaves the page body, the '...' menu takes no keys, and with a tool armed the bar asks for a click that no key can give, so typed sizes are dropped.
- **Steps:** 1400x900, / . Press Tab six times and Shift+Tab: document.activeElement stays BODY. Press O, ArrowRight, Enter (Sketch), ArrowRight, ArrowRight, Enter (Circle). Type 60 Tab 40 Enter, then Enter again. Separately: click '...' then Tab x5, ArrowDown, Enter.
- **Expected:** Tab walks the buttons (History, '...', Undo, X Y Z, bar buttons); a menu takes arrows and Enter; with a tool on, a typed size or Enter places the figure at the pointer or the origin, or the app says a click is needed.
- **What happened:** O plus arrows plus Enter does drive the ring with a clear focus circle, and the tool arms. After that the typed 60 Tab 40 Enter is dropped with no field and no message (0 history steps), and no key places a point. Tab never leaves BODY on the main page; the open '...' menu ignores Tab, and ArrowDown plus Enter closes it without choosing. Also seen: after Esc Esc in a sketch (tool off, then selection off) and Exit sketch, typing -5 Enter does nothing and says nothing.
- **Evidence:** f12.mjs, f13.mjs (s13.png), f28.mjs ('menu tab' all BODY), f21.mjs ('typed -5' with nothing selected).
- **Second tester:** v6.mjs at 1400x900: six Tabs and Shift+Tab leave activeElement on BODY; O, ArrowRight, Enter, ArrowRight x2, Enter arms the circle tool; 60 Tab 40 Enter Enter leaves 0 steps and no field. With '...' open, five Tabs stay on BODY and ArrowDown + Enter closes the menu with nothing chosen. Correction: it is not silent. With the tool armed the bar says 'Select a plane or a face, or right-click on one, to sketch on', so the page does ask for a click; what is missing is any key that gives one. The '-5 Enter with nothing selected' part was not replayed. Record: firstrun-14 partly fixed, Tab focus walk known as not done.
- **Where (sure, size L):** app/src/platform/dom-input.ts:153 (key: preventDefault on Tab); app/src/ui/controls.ts:11-58, app/src/ui/menu.ts:19-27 (buttons and rows are divs with no tabindex and no key handler); app/src/main.ts:791 (dispatch: any intent but hover closes the open menu); app/src/main.ts:731-735 (the arrows and Enter exist for the ring only); app/src/interaction/control/modal.ts:375 (doTyped: digits are taken only with no tool) and :645 (the 'select a plane or a face' message)
- **Cause:** Tab is preventDefault-ed for the whole page outside inputs (it steps an operation's options), and the page's buttons are divs without tabindex, so focus never leaves BODY. With the '...' list open, ArrowDown or Enter becomes a 'typed' intent and main.ts:791 closes the menu on any intent that is not hover; menu.ts has no lit row or key handling. With a tool armed and no figure begun, doTyped has no branch that takes digits or Enter, and no intent stands for 'place the point here', so a click is the only way.
- **Mend:** Three separate pieces. (a) Menu keys: mirror main.ts:731 for menu.open (the arrows move a lit row, Enter chooses it), with step()/pickLit() added to ui/menu.ts. (b) Tab walk: tabindex=0 and Enter/Space on the controls, and let Tab through in dom-input.ts:153 when nothing is open that uses it. (c) A key for the first point: Enter with a tool armed places it at the pointer or the origin. (b) and (c) change what Tab and Enter mean, and firstrun-14 is listed as left to the human in dec_review_rest_2026_12_12, so ask the owner: should Tab walk the page's buttons when no operation is open, and should Enter place a tool's first point (at the pointer, or at the origin)?
- **Touches:** dec_camera_firstrun_2026_12_12 (firstrun-14, in_2672: O, arrows and Enter on the ring); dec_review_rest_2026_12_12 (firstrun-14 left to the human); in_664 (Tab steps options)
- **Existing test:** app/test/menupick.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## laptop-no-dark-theme

**A dark-mode operating system gets a full white page**

- **Is:** minor, missing-feature, missing feature; known, still open (`firstrun-18 (partly-fixed: 'dark theme' listed as not found)`); second tester: confirmed
- **After the retry:** A dark-mode operating system gets a full white page: no prefers-color-scheme handling and no theme in Settings.
- **Steps:** Context with colorScheme 'dark' (prefers-color-scheme: dark matches), 1280x720, /?demo=box.
- **Expected:** Fusion and Onshape both have a dark or neutral grey canvas; a page should at least follow prefers-color-scheme or offer a theme in Settings.
- **What happened:** Body background rgb(255,255,255), no color-scheme meta, nothing in Settings (Numbers, View, Sketching, Saved files, Mouse and trackpad, Keyboard). At night on a laptop the canvas is a white lamp.
- **Evidence:** f10.mjs output {dark:true, bg:'rgb(255, 255, 255)', cs:'normal'}; f10a.png.
- **Second tester:** v4.mjs with colorScheme 'dark': prefers-color-scheme matches, body background rgb(255,255,255), no color-scheme meta; grep for prefers-color-scheme / color-scheme in app/src and index.html finds nothing; the '...' menu has Import, Export, Projects, Fabricate, Open tutorial, Settings and no theme. Record: firstrun-18 lists dark theme as not found, with no decision either way.
- **Where (sure, size L):** app/index.html:7 (background:#fff, no color-scheme); app/src/shared/settings.ts:65-80 (theme: background 0xffffff, bodyColor, axis...); app/src/ui/look.ts:8-76 (WINDOW, bubbleCss, PILL colours as literals); app/src/ui/settings.ts:65-74 (the Settings sections, none for a theme)
- **Cause:** There is one light look. The page and canvas backgrounds are literal white, the windows, bubbles and buttons carry literal #fff / #2b2b2d / #cfd0d4 in their style strings across ui/*.ts (about 86 '#fff' literals in app/src), and nothing reads prefers-color-scheme.
- **Pieces:** Feature, with no decision behind it (firstrun-18 only lists dark theme as not found), so it needs an owner decision first: follow the OS, a Settings choice, or both? It needs: (1) the chrome colours moved from literals in look.ts, index.html, panelkit.ts, controls.ts, bubbles.ts, menu.ts, settings.ts and toolchip.ts to CSS variables or a palette; (2) a second set for settings.theme (background, axis, grid, bodyEdge, sketch inks) and the view re-reading it; (3) a 'Theme' choice in ui/settings.ts stored with the other prefs (there is a test/preferences.test.ts), plus matchMedia('(prefers-color-scheme: dark)') and a color-scheme meta. What exists already: settings.theme is the single source for the scene's colours, and the prefs store and the choice() row of the Settings page.
- **Touches:** none found (dec_settings_page for where the choice would live; dec_view_looks for the body looks)
- **Existing test:** app/test/preferences.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## laptop-phone-bottom-bar-wraps-and-overlaps

**390 px wide: the bar message wraps into a six-line column, 'Saved' sits on 'Exit sketch', and the move field is cut at the left edge**

- **Is:** minor, ux, mend; new (`related: touch-number-bubble-covers-drag-icon (needs-page-look)`); second tester: confirmed-with-correction
- **After the retry:** At 390 px wide the bar message wraps into a six-line column and 'Saved' is drawn over 'Exit sketch'; the move field cut at the left edge was not reproduced.
- **Steps:** Viewport 390x844, / . Build the part as above (cond.mjs). Look at: (a) the bar while a sketch tool is on; (b) the bar after Exit sketch; (c) double click the body, M, type 15.
- **Expected:** The message uses the bar's width, the save word has its own place, and a number field stays fully inside the window.
- **What happened:** (a) and resized to 420 wide: the grey 'Saved' word is drawn over the right end of the 'Exit sketch' button. (b) 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid' is set in a column about 90 px wide, six lines, with 'Edit sketch' wrapped onto two lines; the bar grows to about 170 px. (c) the 'X 15' field starts at x = 0 with its left side cut. In the sketch the Ø field for the circle also ends at the right edge.
- **Evidence:** s390.png (panels 2, 3, 4 and 6) from v390-1rect.png, v390-2circle.png, v390-2exit.png, v390-5moving.png; s10b.png panel 3 (resize to 420).
- **Second tester:** 390x844, my own smaller part (20 x 15 rectangle), v7.mjs / v7b.mjs. (a) confirmed: with a sketch tool on, 'Exit sketch' is at x 276..370, y 806..834 and the grey 'Saved' at x 342..374, y 802..816, drawn over the button's top right (v7a.png). (b) confirmed: after Exit sketch the sentence stands in a narrow centred column of six lines with 'Edit sketch' on two lines, bar about 170 px tall (v7d.png). (c) not reproduced as stated: my 'X 15' field sat fully inside the window at x 22..105 (v7e.png); it follows the arrow, so the cut at x=0 depends on where the body is, and I did not see it. The circle's diameter field at the right edge was not replayed.
- **Where (sure, size S):** app/index.html:11 (#status { padding: 0 130px }) and :10 (#bottombar padding 6px 16px); app/src/main.ts:262 (saveSign: position:absolute; right:16px; top:6px); app/src/ui/toolchip.ts:10 (chip: justify-content:center; flex-wrap:wrap) and :28 (Exit sketch)
- **Cause:** The status words have a fixed 130 px of padding each side to keep clear of the save word. At 390 px that leaves 390 - 32 - 260 = 98 px, which is the six-line column. The save word is absolutely placed at the bar's top right with no room reserved in the tool row, so when the status is empty or the row wraps to the right end, 'Exit sketch' runs under 'Saved'. The move field cut at the left edge comes from somewhere else (the number chip follows its arrow, chip.ts:145 clamps it to 4 px) and was not reproduced.
- **Mend:** In index.html make the status padding give way on a narrow page (e.g. padding: 0 min(130px, 8vw), or a max-width:600px media query with padding 0 8px). On the same narrow width put the save word in the flow (position:static, its own short line, right-aligned) or add padding-top to #bottombar so the tool row starts under it.
- **Touches:** in_2166, in_2664 (the one strip: the words above the tool bar; the save word at its right end)
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## laptop-touch-bar-says-type-a-number-with-no-field

**iPad: 'Pull its arrow or type a number' with no field to type in; the field only appears after tapping the arrow**

- **Is:** minor, ux, mend; known, still open (`touch-desktop-wording-on-phone; dec_touch_hints_labels_2026_12_12`); second tester: confirmed
- **After the retry:** On an iPad the bar says 'Pull its arrow or type a number' with no field a keypad could open on, and a bar button is still titled 'Stop sketching (or right click)'.
- **Steps:** iPad Pro 11, build the sketch by touch (f19.mjs), tap 'Exit sketch', tap the outer region.
- **Expected:** On a touch screen the bar offers a number field or says 'tap the arrow to type a size'.
- **What happened:** The bar shows the desktop sentence and no input exists, so no on-screen keypad can open. Tapping the arrow head (339,575) brings a '± 0' field at (342,525); tapping it, typing 10 and Enter makes the plate (volume 23214.6). The sketch bar's first button is still titled 'Stop sketching (or right click)'.
- **Evidence:** f19.mjs ('plate tapped': inputs []), f20.mjs ('arrow tapped': INPUT '0'), f19f.png, s20.png.
- **Second tester:** iPad Pro 11, v8.mjs: rectangle made by touch (tap, then 30 and 20 in the fields, Enter), tap 'Exit sketch': selection d/loop@e_001.s0, bar 'Sketch 1, on the XY plane. Pull its arrow or type a number to make a solid', visible inputs []: nothing a keypad could open on. The first bar button is still titled 'Stop sketching (or right click)' on the touch device, although dec_touch_minors_2026_12_12 records the phone wording as mended (Delete no longer says right click; this title was missed). I did not replay the tap on the arrow head that brings the field.
- **Where (sure, size S):** app/src/interaction/frame.ts:525 (the `solid` words in the status of a chosen sketch region, in the function that starts at :504); app/src/ui/toolchip.ts:136 (x.title = 'Stop sketching (or right click)'), also :132-133
- **Cause:** The status sentence '. Pull its arrow or type a number to make a solid' is one fixed string with no touch variant, and the number field exists only once the arrow has been tapped (an operation is open). The cross's title on toolchip.ts:136 has no COARSE branch, though the lines beside it (:129, :130, :135) do. The 'done' titles at :132-133 also say right click.
- **Mend:** Pass frameBase's `touch` flag into the function at frame.ts:504 and on touch say '. Pull its arrow, or tap the arrow to type a number, to make a solid'. In toolchip.ts:136 use COARSE ? 'Stop sketching' : 'Stop sketching (or right click)', and the same for :132-133.
- **Touches:** dec_touch_minors_2026_12_12 (touch-desktop-wording-on-phone, records the wording as mended); dec_touch_hints_labels_2026_12_12; firstrun-04 (the sentence itself)
- **Existing test:** app/test/bar.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## laptop-touch-small-targets-remain

**iPad: Undo/Redo, Exit sketch, the ± key, the lock and the number fields are still below 44 px; number fields use 13 px type**

- **Is:** minor, ux, mend; known, still open (`touch-hit-targets-too-small (partly-fixed), dec_touch_targets`); second tester: confirmed
- **After the retry:** On an iPad Undo and Redo measure 34 px although the decision says 44, and Exit sketch, the sign key, the lock and the 13 px number fields are still under size.
- **Steps:** devices['iPad Pro 11'] (834x1194, coarse pointer), / . Long press (517,747) > Sketch > Rectangle, tap the centre. Measure getBoundingClientRect of every titled element, input and button.
- **Expected:** 44 px minimum for everything a finger must hit; 16 px text in inputs so iOS Safari does not zoom the page when a field takes focus.
- **What happened:** Ring bubbles, History, '...', X Y Z are 44x44. Still small: Undo 34x34, Redo 34x34, 'Exit sketch' 94x28, sign key '±' 26x22, lock toggle 17x17. The focused width field has inputmode=decimal (good) and font-size 13px.
- **Evidence:** f17.mjs and f18.mjs output ('small targets, rect in hand'), f18a.png.
- **Second tester:** iPad Pro 11 (834x1194, pointer: coarse true), v8.mjs after a long press > Sketch > Rectangle > tap: Undo 34x34, Redo 34x34, 'Exit sketch' 94x28, sign key 26x22, lock 17x17, Width / Height fields 46x40 with font 13px and inputmode=decimal. Note for the record: dec_touch_targets says Undo and Redo are 44 px on a coarse pointer; they measure 34 px, so that part is not-fixed rather than merely still open. The lock and sign key are listed there as 'Not built'. 'Exit sketch' and the 13 px field type are not covered by the decision.
- **Where (sure, size S):** app/src/ui/controls.ts:110 (update: steps get width = height = the `button` argument) called from app/src/main.ts:1159 with settings.buttons.sizePx (34, app/src/shared/settings.ts:111); app/src/ui/toolchip.ts:28 (Exit sketch: padding 5px 12px); app/src/ui/chip.ts:102 (sign key 26x22), :76 and :110-112 (lock, padding 1px), :88 (field font 600 13px)
- **Cause:** Undo and Redo are created at B34 (44 px on a coarse pointer, controls.ts:3 and :55), but every frame controls.update() writes their width and height back to the passed 34 px. X, Y and Z are not resized there, so they stay 44. Exit sketch, the sign key and the lock have fixed small sizes with no COARSE branch, and the number field's type is 13 px on every device.
- **Mend:** In controls.ts update(), use Math.max(button, B34) for the steps' size and for `step` (so the 44 px buttons do not overlap at a 40 px pitch). Add COARSE branches: Exit sketch min-height 44px (toolchip.ts:28), the sign key 44x40 (chip.ts:102), the lock padded to a 44 px hit area (chip.ts:76), and font-size 16px on the field when COARSE (chip.ts:88) so iOS does not zoom the page.
- **Touches:** dec_touch_targets (says Undo and Redo are 44 px; lists the lock and sign key as not built); in_2632
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## laptop-trackpad-pan-under-a-third-of-finger-travel

**Trackpad two-finger pan moves the view 0.29 px per px of scroll at the default 'Medium'**

- **Is:** minor, ux, owner decides first; new (`related: touch-pans-mode-wheel-step (polish)`); second tester: by-design
- **After the retry:** A two-finger trackpad pan moves the view 0.29 px per px of scroll at the default Medium; the slow pan is a set value the human asked for (in_300), changeable in Settings.
- **Steps:** 1280x720, /?demo=box, press Z (straight view, 9.25 px/mm). Pointer at (900,500). Send wheel events deltaX 2 x 20, then 10 x 20, then 60 x 10 (16 ms apart).
- **Expected:** The view follows the fingers about 1:1, as in Onshape, Fusion and every map or drawing page.
- **What happened:** 40 px of scroll moves the view 11.7 px, 200 px moves 58.3 px, 600 px moves 175 px: ratio 0.29 at every speed. Crossing a 1280 window takes about four full swipes. 'Trackpad pan speed' in Settings has Low / Medium / High (High not measured); Medium is the default.
- **Evidence:** f28.mjs output (slow / medium / fast lines); f5.mjs in the perspective view.
- **Second tester:** Numbers reproduced (v6.mjs, 1280x720, Z view, 9.25 px/mm): 40 px of horizontal wheel moves the target 1.261 mm (11.7 px), 200 px 6.306 mm, 600 px 18.918 mm: ratio 0.29. It is a set value: app/src/shared/settings.ts:34 trackpadPanScale 0.3 'less sensitive (in_300)', applied in interaction/input/scroll.ts:38, with Low / Medium / High in Settings (dec_settings_page). So the human asked for a slow pan. An Onshape or Fusion user will still feel the view lag the fingers by a factor of three and has to find Settings > Mouse and trackpad to change it.
- **Where (sure, size S):** app/src/shared/settings.ts:34 (input.trackpadPanScale: 0.3); app/src/interaction/input/scroll.ts:38 (wheel: k = isNotch ? 1 : I.trackpadPanScale); app/src/ui/settings.ts:12 (PAN: Low 0.15, Medium 0.3, High 0.5) and :71 (the 'Trackpad pan speed' choice)
- **Cause:** A trackpad scroll is multiplied by trackpadPanScale = 0.3 before it pans, which is the measured 0.29. It is a set value ('less sensitive', in_300; dec_flying_camera_and_touch_aids item 3). Even the highest choice in Settings is 0.5, so no setting gives the 1:1 that Onshape and Fusion users expect.
- **Question:** Question for the owner: the two-finger pan moves the view 0.3 of the fingers' travel at Medium, as you asked in in_300, and High is 0.5. Keep that, or make the default follow the fingers 1:1 as Onshape, Fusion and maps do, with slower choices kept in Settings? If it changes, it is the default at settings.ts:34 and the PAN list at ui/settings.ts:12 (add a 1.0 choice), and the recognizer test's numbers.
- **Touches:** dec_flying_camera_and_touch_aids (item 3); dec_settings_page; in_300
- **Existing test:** app/test/recognizer.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## print-chips-overlap-view-bar

**Amber suggestion chips are drawn on top of the Undo / X / Y / Z buttons**

- **Is:** minor, bug, mend; new; second tester: confirmed-with-correction
- **After the retry:** Amber suggestion bubbles are placed from the scene and not kept clear of the bottom bar, so a 'Touching' bubble can cover Undo and half of X; the first tester's exact overlap did not repeat.
- **Steps:** 1400x900. (a) Align flow above: after clicking the second face, look at the bottom centre. (b) Click a face of the x2-scaled cube three times at 760,450.
- **Expected:** Chips stay clear of the fixed bottom bar.
- **What happened:** (a) Three chips ('Mate: perpendicular faces', 'Select similar (8 more)', 'Group') sit at y about 798, overlapping the top of the Undo, X and Y buttons at y 817. (b) A single amber '|' chip overlaps the Z / Redo buttons at about 760,802.
- **Evidence:** p26b.png (three chips over the bar), p18a.png ('|' chip over Z)
- **Second tester:** In my replay of the tester's case (a) the three chips landed at x 528..588, y 814, in line just left of Undo and not on it (b10_al2.png), so that exact overlap did not repeat; their own p26b.png does show it. But I hit the same defect another way: with two faces selected (cube's +X face and the copy's +Y face) an amber 'Touching' bubble was drawn at 579..660 x 813..835, covering the Undo button and half of X (b12_600_650.png). The bubbles are placed from the scene and are not kept clear of the fixed bottom bar. Case (b) was not replayed.
- **Where (sure, size S):** app/src/main.ts:1060 (inFront, the boxes the bubbles give way to); app/src/main.ts:1087 (onScreen, the clamp of the row of action icons); app/src/ui/controls.ts:100-113 (update, where Undo X Y Z Redo are placed; no rect accessor)
- **Cause:** The bubbles give way only to the rects in inFront: arrows, the ring, #bottombar, number chips, the help line, hint icons and touch icons. The Undo/X/Y/Z/Redo row, which stands above the bar, is not among them, so an offer bubble 30 px above a spot near the bottom lands on the buttons (the verifier's 'Touching'). The first tester's row of three icons is clamped by onScreen to innerHeight - h - 10, which ignores both the bar and the button row.
- **Mend:** Give controls a rects() that returns the five buttons' boxes and add them to inFront at main.ts:1060. In onScreen (main.ts:1087) take the floor as the top of the button row (innerHeight - --status-h - margin - button - h - 6) instead of innerHeight - h - 10.
- **Touches:** in_259 / in_2084 (bubble placement: gives way to what comes first)
- **Existing test:** app/test/bubbleplace.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## onshape-panel-white-strip

**A tall left panel still blanks the viewport below it**

- **Is:** polish, bug, mend; recorded as fixed, still seen (`inspect-panel-white-strip-and-header-overlap`); second tester: confirmed
- **After the retry:** A tall left panel still blanks the view in a white block from its bottom edge to the status bar, although the record marks this fixed.
- **Steps:** Recipe R, top view (Z), click the disc face (1104,450), right click (200,300) > Shape > Fabricate > Fastener tool. Look at x 20..325, y 640..850.
- **Expected:** The model and grid are drawn under and below the panel (record: fixed, page check in_2677).
- **What happened:** A white rectangle as wide as the panel runs from its bottom edge (y 640) to the status bar; the flange is cut off along x = 325 and the grid is erased there. The panel shows 640 px of about 1000 px of content.
- **Evidence:** f27-a.png.
- **Second tester:** Own screenshot prototypes/walkthrough-2026-12-12/onshape-verify/v7-fast.png (Fastener tool open, top view): a white block as wide as the panel (x 20..325) from the panel's bottom edge (about y 640) to the status bar; the teal face and grid are cut off along x=325. Software graphics would not produce a rectangle exactly matching the panel's column, so not a headless artifact. Recorded as fixed (dec_files_windows_2026_12_12, in_2677), so regressed-or-not-fixed stands.
- **Where (plausible, size M):** app/src/ui/slot.ts:9 (slotCss) with app/src/ui/panelkit.ts:13 (panelShell); the content is app/src/ui/holepanel.ts:14-63 (createHolePanel); compare app/src/ui/look.ts:113-121 (windowFrame)
- **Cause:** No app element draws the block: I found no fixed white element at that place, and both testers' screenshots show it at exactly x 19..324 from the panel's bottom edge down, whatever the camera does. The fastener panel is the one window whose rounded box (border-radius 20px, max-height 70vh, opaque white) is itself the scroller of about 1000 px of rows. The block is that overflowing content's column inset about 7 px each side, which fits the browser treating the clipped-off scroll content as opaque and not drawing the canvas under it. This is an inference from the pixels and the CSS, not something read in a line of code. The History list (windowFrame: outer overflow hidden, inner body scrolls) is built differently, which may be why the in_2677 page check saw nothing.
- **Mend:** Build panelShell's window as windowFrame does: the outer rounded box a flex column with overflow hidden, and the rows in an inner div that scrolls (flex 1 1 auto, min-height 0, overflow-y auto), so the rounded element is no longer the scroller. panelButtons' sticky bottom:-12px needs adjusting with it. Then look at it in a page with the Fastener tool open in the top view, since the cause is inferred.
- **Touches:** dec_files_windows_2026_12_12 (records it as not there, in_2677); in_2074 (the one window of the left)
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## laptop-export-dialog-tab-leaves-dialog

**Export dialog: Tab steps out to the page once per round and stops on a plain text block**

- **Is:** polish, ux, mend; new (`related: firstrun-16`); second tester: confirmed-with-correction
- **After the retry:** In the Export dialog Tab falls out to the page body once per round, where typed letters would be shortcuts; the reported stop on the description block was not seen.
- **Steps:** 1280x720, /?demo=box. Ctrl+S. Press Tab six times, reading document.activeElement each time.
- **Expected:** Focus cycles File name > Cancel > Export > Format and stays inside the dialog.
- **What happened:** Order seen: INPUT 'model' > Cancel > Export > BODY (focus outside the dialog; letters typed here would be shortcuts) > SELECT > a DIV holding the format description > INPUT. Esc closes the dialog correctly.
- **Evidence:** f28.mjs 'export tab order'.
- **Second tester:** v6.mjs, 1280x720 demo box, Ctrl+S then seven Tabs: INPUT 'model' > Cancel > Export > BODY > SELECT (format) > INPUT > Cancel > Export. Focus does fall out to BODY once per round, where letters would be shortcuts. Correction: I saw no stop on a DIV with the format description; after the SELECT focus went straight back to the file name.
- **Where (sure, size S):** app/src/ui/dialog.ts:21-26 (onKey) and :36 (controls())
- **Cause:** The dialog takes every key at the window in the capture phase and stops it, so the page's Tab handling does not run and the browser's own Tab order applies. Nothing wraps it, so after the last button focus goes to the document (BODY) once per round before coming back to the first control. Letters typed while on BODY do not reach the shortcuts, because onKey stops them; the only fault is the lost focus.
- **Mend:** In onKey handle Tab: list the card's enabled select/input/button elements; if focus is on the last (or the first with Shift), or outside the card, preventDefault and focus the first (or the last). About five lines in dialog.ts.
- **Touches:** dec_import_export_menu; dec_review_rest_2026_12_12 (firstrun-16: a dropdown keeps focus when the dialog is redrawn)
- **Replay:** `prototypes/walkthrough-2026-12-12/laptop/` and `laptop-verify/`

## onshape-shift-click-selects-page-text

**Shift+click in the view selects the status text (blue highlight on the prompt and on 'Saved')**

- **Is:** polish, bug, mend; new; second tester: confirmed-with-correction
- **After the retry:** A Shift+click that lands on an HTML control over the view (the origin's eye button) selects the status text with the browser's blue highlight; a Shift+click on the canvas does not.
- **Steps:** Draw the six profile lines of recipe R, Esc, click 'Edit sketch'. Click the corner (819,450), then Shift+click another corner (1235,331).
- **Expected:** Shift+click only adds to the CAD selection.
- **What happened:** The browser's text selection becomes 'Free: 7 ways left to move' plus 'Saved' (getSelection() returns that string), and both are drawn with the blue selection highlight until the next plain click.
- **Evidence:** f65.mjs output, f65-a.png; also f10-c.png.
- **Second tester:** Own replay (v4.mjs): in Edit sketch, Shift+click from one corner to another corner (819,450 then 1235,331) gave getSelection() == '' in my run. The text selection 'Free: 7 ways left to move\nSaved' with the blue highlight appeared when the Shift+click landed on the origin's eye button at (700,450) (screenshot v4-origin.png), i.e. when the Shift+click hits an HTML control over the view rather than the canvas. Real, but the trigger is narrower than described.
- **Where (plausible, size S):** app/src/ui/worldorb.ts:20-21 (createWorldOrb, pointerdown/click handlers); app/index.html:11 (#status has no user-select) and app/src/main.ts:262 (saveSign style)
- **Cause:** The origin's dot stops propagation on pointerdown but never prevents the browser's default, and the status words and the 'Saved' word are the only page text without user-select:none. A Shift+click on the dot is therefore the browser's own 'extend the text selection to here', which sweeps the selectable text of the page. The canvas does not do this. I did not find the line that prevents it there.
- **Mend:** Add user-select:none and -webkit-user-select:none to #bottombar/#status in index.html and to the saveSign style in main.ts:262 (if error words should stay copyable, instead call preventDefault on a Shift mousedown in worldorb.ts). Other HTML buttons over the view (hardmarks.ts, controls.ts) take the same path, so the CSS mend covers them all.
- **Touches:** in_1950 (the comment at dom-input.ts:151: the words on the page are not things to select)
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

