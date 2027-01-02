# Findings: device (phone, tablet, touch, small windows, settings, languages)

Build 8f64cfc3 01-01_03:46. Headless Chromium, software GL, Playwright device emulation (no real phone). Folder for scripts and screenshots: /tmp/claude-0/s/782312896254/scratchpad/t/device/ (helpers h.mjs, flow.mjs).

### device-01  Inches: typing a mixed fraction or feet without clicking into the number box gives a silently wrong size ("1 1/2" becomes 5.5 in, "2'" becomes 2 in)
- Severity: wrong-result
- Steps: 1280x800, http://localhost:5173/?demo=box. "..." > Settings > Number system: Inches, Length format: Fractional inches (or Feet and inches), Done. Click the top face of the box (about 640,160). Without clicking anything else type `1 1/2` and press Enter (the documented way: "type a number and press Enter").
- Expected: the box becomes 1.5 in (38.1 mm) tall, or the entry is refused.
- Actual: the space is swallowed, the box shows `11/2` and the body becomes 5.5 in tall (bbox zmax 139.7 mm). Same route in Feet and inches: `1' 6"` shows `16"` and gives 16 in (406.4 mm, expected 18 in); `2'` shows `2` and gives 2 in (50.8 mm, expected 24 in); `1'6` gives 16 in. If the person first clicks inside the number box and then types, all of these parse correctly (1.5 in, 18 in, 24 in), so the parser is fine and the keys are lost on the way in. `1ft` gives 1 in on both routes (ft is not a unit; the box keeps `1ft` and still applies 1 in). `1-1/2` gives 0.5 in (it is read as a subtraction).
- Reproduced: 2 of 2 (u2.mjs, u3.mjs; u4.mjs is the focused-box route that works). Screenshot: u3-frac-typing.png
- User impact: an inch user who types the way shop drawings are written gets a part 12x or 3.7x the wrong size with no warning. Blocks launch for inch users in my view (the formats are offered in Settings).

### device-02  A comma is always read as a decimal point, also with Decimal mark "Point": "1,000" makes 1 mm and "1,234.5" makes 1.2345 mm
- Severity: wrong-result
- Steps: 1280x800, ?demo=box, English. Settings > Decimal mark: Point (12.5), Done. Click the top face, type `1,000`, Enter.
- Expected: 1000 mm, or a refusal ("use a point").
- Actual: the box shows `1.000` and the body becomes 1 mm tall (zmax 1). `1,234.5` shows `1.2345` and gives 1.2345 mm. With Decimal mark "Comma" a typed `17,5` is shown as `17.5` in the box while typing (the comma setting is not used for what is typed), the value is right (17.5).
- Reproduced: 2 of 2 (u1.mjs, u2.mjs)
- User impact: English-language users who type a thousands comma get a part 1000x too small; small but silent. Not a blocker; the box should refuse a second separator at least.

### device-03  Keyboard settings: giving an action a key that another action has silently takes it away, even from Undo, Delete and Circle
- Severity: confusing
- Steps: 1280x800, ?demo=box. Settings, scroll to Keyboard > Sketch. Click `+` on the Line row, press Ctrl+Z. (Or `+` on Rectangle, press C.)
- Expected: a sentence such as "Ctrl+Z is Undo: move it?" or at least a notice naming what lost its key.
- Actual: Line now shows `L`, `Ctrl+Z`; the Undo row (far up the page, off screen) reads "Set a key": Undo has no key at all (snapshot settings.input.keys.undo = []). Same with Delete (Delete loses it) and C (Circle goes to "Set a key" with only a faint tint for a moment, no words). It survives a reload (pressing C after reload starts Rectangle). "Put every key back" exists and asks to save first, which is good.
- Reproduced: 2 of 2 (k2.mjs, k3.mjs). Screenshot: k2-conflict.png
- User impact: one stray key while a row waits for a key leaves Undo dead and the person does not know why. Should be fixed before launch (a one-line notice is enough).

### device-04  Keyboard settings: browser keys (Ctrl+W, F5) can be bound with no warning; Tab, Enter, Space, digits, arrows and Shift alone are refused with no word
- Severity: confusing
- Steps: Settings > Keyboard, `+` on Line, press Ctrl+W: it is taken ("Ctrl+W" chip). F5 too. Press Tab, Enter, Space, 5, ArrowLeft or Shift instead: the row stays on "Press a key…" with nothing said.
- Expected: keys the browser keeps (Ctrl+W closes the tab, Ctrl+T, Ctrl+N cannot be caught by a page) are refused or warned about; a refused key says why ("digits type numbers").
- Actual: as above. The Standard views note does say that Ctrl+1..7 belong to the browser, so the knowledge is there, but not for Ctrl+W.
- Reproduced: 2 of 2 (k2.mjs, k3.mjs)
- User impact: a person who binds Ctrl+W to a tool closes the tab with unsaved thought when using it. Minor; not a blocker.

### device-05  SolidWorks preset: Ctrl + middle drag (SolidWorks' pan) does nothing visible; only Shift + middle pans, and the preset's notes do not say so
- Severity: confusing
- Steps: 1280x800, ?demo=box. Settings > Saved presets > SolidWorks > Apply 14 changes > Done. Hold Ctrl, drag the middle button from (950,250) to (1050,330) on empty space.
- Expected: the view pans (SolidWorks: middle drag rotates, Ctrl + middle drag pans). The preset's list of differences names Shift + middle (zoom there, pan here) but not Ctrl + middle.
- Actual: camera unchanged (azimuth, elevation, distance, target all the same). Measured table for the three presets (n1.mjs): SolidWorks: middle = rotate, Shift+middle = pan, Ctrl+middle = nothing, wheel forward = zoom out. Fusion 360: middle = pan, Shift+middle = pan (Fusion rotates; this one is said in the notes), wheel forward = zoom out. Onshape: right drag = rotate, middle = pan, Ctrl+right = nothing (Onshape pans), wheel forward = zoom in. In all presets a left drag on empty space rotates (all three programs box-select there).
- Reproduced: 1 run of the whole table, Ctrl+middle seen as "nothing" in all 4 preset states. Cause: app/src/interaction/bindings.ts:17 (Ctrl with the middle button is the round select brush).
- User impact: the presets change keys, wheel and middle button honestly and show a tick list of the 14 changes first (very good), but a SolidWorks user's pan and a Fusion user's orbit are still the other program's. Not a blocker; add the Ctrl+middle line to the notes or make it pan in that preset.

### device-06  Keyboard-only and screen-reader use: the main screen has no focusable controls at all (History, "...", the bottom bar, the menu items and the ring are plain DIVs with a title)
- Severity: broken (for keyboard-only and screen-reader users); idea for everyone else
- Steps: 1280x800, ?demo=box. Press Tab 14 times: document.activeElement stays BODY every time. Click "..." and press Tab or the arrow keys: nothing is focused, the nine menu items (Open…, Save…, Settings…) are DIVs with cursor:pointer, no role, tabindex -1, no aria-label. Right click for the ring: the nine ring items are the same (title only); arrows and Enter do nothing. Counted on the main screen: 0 `button` elements, 0 landmarks, 13 canvases with no label or role.
- Expected: Tab reaches History, the menu, the bar; menu and ring items are buttons / menuitems that arrows move through; the 3D canvas has a label.
- Actual: as above. The Settings page is different and fine for Tab (real `button`s with a visible focus outline, Space presses them, Esc closes), so the two halves of the app behave differently. What does work without a mouse: the tool keys (R, C, L, E, F, M, D), Ctrl+S, Ctrl+O, Ctrl+Z, typing sizes, Esc, O opens the ring (but it cannot be walked). Settings, History, Open tutorial, Support and every ring tool without a key cannot be reached (a key can be given to "Settings page" in Settings, which needs the mouse to get there).
- Reproduced: 1 run (a1.mjs), the same result in three places of it (main screen, open menu, open ring). Cause: the controls are built as DIVs (e.g. ui/ring.ts, ui/menu.ts) with `title` only.
- User impact: a person who cannot use a pointer cannot open the menu or Settings; a screen reader announces nothing on the main screen. Not a blocker for a first launch of a 3D modeller in my view, but it should be known, and role=button + tabindex on the bar, the menu and the ring is cheap.

### device-07  Settings: which choice is on is shown by colour only (no aria-pressed / aria-checked), selects have no label, and `html lang` stays "en" in every language
- Severity: confusing (accessibility)
- Steps: Settings. Inspect any two-way choice (Millimetres / Inches, On / Off, Light / Dark): the chosen button differs only by `data-look="chosen"` and its teal background; no aria-pressed, aria-checked or role=radio. 9 of the 10 `select`s and the 55 "?" buttons: the selects have no aria-label / label element (the row label is a sibling DIV). Switch to Deutsch, 日本語 or any other language and reload: `document.documentElement.lang` is still "en" (lang.mjs, all 22 languages; l2.mjs after a reload).
- Expected: state exposed to assistive tech; `lang` follows the chosen language (screen readers pick the voice from it, and browsers their hyphenation and translate offer: Chrome will offer to "translate this page" from English on a Japanese UI).
- Reproduced: 2 of 2 (s3.mjs, a2.mjs, lang.mjs)
- User impact: screen-reader users cannot tell which option is on; small for sighted users. Not a blocker.

### device-08  prefers-reduced-motion is not honoured: view changes still animate
- Severity: idea
- Steps: emulate reduced motion (Playwright `reducedMotion: 'reduce'`), ?demo=box, press Z. The view still turns over about 450 ms (snapshot().animating true for 513 ms against 522 ms without the preference). The preference is only read for the usage statistics (platform/environment.ts:36). Dark colour scheme emulation does work ("Same as the computer" gives the dark theme at once), and forced colours keeps the ring and the buttons visible with borders.
- Reproduced: 1 of 1 measured run each (a3.mjs)
- User impact: people with motion sensitivity get the camera fly-overs anyway. Not a blocker.

### device-09  After a second language change the "Teach me" button and its tooltip stay in the earlier language until a reload
- Severity: cosmetic
- Steps: 1280x800, ?demo=box, English. Press R (the bar shows "Teach me"), Esc, Esc. Settings > Deutsch > Done; R: "Zeig es mir" (right). Settings > Français > Done; R: the bar reads "Zeig es mir" with tooltip "Die Lektion zu diesem Vorgang starten" while everything around it is French. Back to English: still the earlier language. A reload puts it right.
- Reproduced: 2 of 2 (lang.mjs run over 11 languages showed the Spanish "Enséñame" in French, German, Portuguese, Italian, Chinese, Japanese, Korean, Turkish; l2.mjs from a fresh page)
- User impact: only people who try several languages see it. Not a blocker.

### device-10  Traditional Chinese: the History tab reads "草圖（複數）" ("Sketches (plural)"): a translator's note is in the label, and it overflows its tab
- Severity: cosmetic
- Steps: Settings > 繁體中文 > Done, open History (top left). The second tab reads 草圖（複數）and is 89 px of text in an 86 px tab. "Show the sketches" is "顯示草圖（複數）" too.
- Cause: app/src/locales/zhtw.ts:949 and :962.
- Reproduced: lang.mjs (1 run) and read in the locale file.
- User impact: looks unfinished to a Traditional Chinese reader. Not a blocker.

### device-11  Small untranslated pieces in every language: "Search settings" placeholder, and "Undid:" before a translated list
- Severity: cosmetic
- Steps: any language but English. Settings: the search box placeholder is "Search settings" in all 21. Draw a rectangle (R, two clicks), Esc, Esc, Ctrl+Z: the message reads "Undid: 4 Punkte, 4 Linien" (de), "Undid: 4 個の点, 4 本の線" (ja), "Undid: 4 puntos, 4 líneas" (es).
- Reproduced: lang.mjs over all languages of the first batch (1 run each).
- User impact: small. The rest of the journey I compared string by string with English (main screen, menu, History, ring tips, rectangle, push/pull, fillet bar, Save window, the whole Settings page with the Keyboard list) was translated in all 22 languages; the earlier German "Exit Sketch 1", "Set a key", "Low / Medium / High" and the history step name are translated now.

### device-12  Inches: the default step is still 0.1 mm ("0.0039 in (default)"), so every drag lands on numbers such as 0.8543 in and 0.8858 in
- Severity: confusing
- Steps: 1280x800, ?demo=box. Settings > Number system: Inches (Length format Decimal), Done. Click the top face, drag its arrow up by 20, 29, 37 and 55 px in four tries.
- Expected: round inch values (0.85, 0.9, 1.0 or sixteenths), as the Fractional format gives (7/8").
- Actual: 0.8543 in (21.7 mm), 0.8858 in (22.5 mm), 0.9094 in (23.1 mm), 0.9685 in (24.6 mm). Settings > Arrow key step then lists "0.0039 in (default) / 0.001" / 0.01" / 1/32" / 1/16" / 1/8"": the default is the millimetre step written in inches. An arrow key moves by 0.0039 in too.
- Reproduced: 2 of 2 (s6.mjs, v1.mjs)
- User impact: an inch user never gets a round number from a drag until they find the step setting. Should be fixed with device-01 before inches are advertised (make 0.01" or 1/16" the default when the number system is Inches, as the drawing projection already follows it: Third angle becomes "(default)").

### device-13  Phone keypad: no ' (feet) key and no space, and the decimal key is always "." (also in German, where the chip shows 25,2)
- Severity: confusing
- Steps: iPhone 13 (390x664), ?demo=box, Settings > Inches. Tap the top face, drag the hand knob up, tap the number chip, tap "mm /". The page has mm, cm, m, in, ", ( ) / + − ×: no ' and no space, so "1' 6"" or "1 1/2" cannot be typed on a phone though Feet and inches and Fractional inches are offered (1+1/2 works). In Deutsch the chip shows "25,2" but the keypad key is "." and typing 12.5 shows "12.5" (the value is right: zmax 12.5).
- Reproduced: 2 of 2 (o2.mjs, l4.mjs). Screenshots: o2-symbols.png, l4-keypad.png
- User impact: feet cannot be entered on a phone at all; comma countries see two marks. Not a blocker for mm users.

### device-14  Phone: the app's own letter keyboard has only a-z, so a project, sketch or file name cannot be typed in the language the app is set to
- Severity: confusing
- Steps: iPhone 13, ?demo=box. "..." > Save… The File name box opens the app's keyboard: q..p, a..l, z..m, shift, 123, _, space, ".". There is no ä ö ü ß é ñ ç, no Japanese, Chinese, Korean, Thai, Hindi or Bengali input, and the phone's own keyboard is suppressed (inputmode none, ui/keypad.ts:1). The same keyboard serves the project name and sketch names.
- Expected: for names, the phone's keyboard (or a key that calls it), since 22 languages are offered, 9 of them not in Latin script.
- Reproduced: 2 of 2 (p16.mjs, p17.mjs). Screenshot: p16-save.png
- User impact: a Japanese or Hindi phone user can read the whole app in their language but cannot name anything in it; a German cannot type "Gehäuse". Worth fixing before a launch that advertises the languages.

### device-15  Phone sketching: the second tap does not put the corner where you tap, it accepts the floating cursor wherever that is
- Severity: confusing (intended by dec_touch_sketching / dec_learn_guide "doTapAim", but surprising)
- Steps: Pixel 7 (412x839) or iPhone 13, http://localhost:5173/. Press and hold an empty spot, tap the pencil (Sketch), tap the rectangle. Tap at (120,300): first corner. A cursor icon appears about 90 px up and to the right with a 17 x 14 mm rectangle already drawn. Now tap at (300,520), where you want the opposite corner.
- Expected (by habit from every touch drawing app): the corner goes to (300,520).
- Actual: the rectangle is finished at the cursor's place (up and right of the first corner, snapped to the Y axis), nowhere near the tap. The message does say "Drag the icon to move the point, or tap to set it where the icon is", and typing sizes on the keypad works well (40 x 20 typed, then extruded 10: volume 8000.000 mm3; fillet 2 on a 40 mm edge: 7965.66 = 8000 - (4 - pi) * 40, correct).
- Reproduced: 2 of 2 (p4.mjs on iPhone 13, p30.mjs on Pixel 7). Screenshots: p4-a.png, p30-rect.png
- User impact: a first rectangle on a phone comes out the wrong size for anyone who does not read the line of text. Not a blocker (it is a decision), but "tap elsewhere = move the cursor there" would match habit.

### device-16  Phone: the bottom bar scrolls sideways with nothing to show it; labels are cut at the left edge and Cancel and XYZ can be swiped away
- Severity: cosmetic
- Steps: iPhone 13, a box with an edge selected (or any operation open). The bar holds Full screen, Fillet, Chamfer, Constant, Variable, Two distances, Normal to, Teach me, Colour, Cancel, Apply, XYZ (959 px in a 390 px screen). Only the right end shows; at the left a cut word ("etch" of "Link to sketch", half a pill) is the only clue. Swipe the bar right by 180 px: the other buttons come in, and Cancel and the XYZ button (where Undo lives) slide off the right edge; only Apply stays.
- Reproduced: 2 of 2 (p8.mjs, p12.mjs). Screenshots: p8-pulled.png, p12-bar.png
- User impact: Fillet / Chamfer / Variable switches are easy to miss on a phone. Not a blocker; a fade at the cut edge would do.

### device-17  Phone: the "Sketch hidden after extrude / Show" notice runs under the "..." button, and its close cross is covered by it
- Severity: cosmetic
- Steps: iPhone 13, draw a rectangle and extrude it (flow.mjs box()). The notice at the top spans from x=65 to the right edge; its "Dismiss this message" cross is at (361,34), exactly under the "..." button at (356,34). A tap there opens the menu. The notice stays through the next operations (it was still there after selecting an edge).
- Reproduced: 4 runs (p9, p10, p11, p12). Screenshot: p9-a.png
- User impact: small; the notice cannot be closed on a phone.

### device-18  With History open, the first tap on "..." only closes History; a second tap is needed for the menu
- Severity: cosmetic
- Steps: iPhone 13, ?demo=box. Tap History (34,34). Tap "..." (356,34): the History panel closes and no menu opens. Tap again: the menu opens.
- Reproduced: 2 of 2 (p15.mjs, both versions)
- User impact: a small stumble.

### device-19  Phone landscape: in the Save window the File name box is drawn over the Cancel and Save buttons, and Format is pushed out of sight
- Severity: cosmetic
- Steps: iPhone 13 landscape (750x342), ?demo=box. "..." > Save…. The keyboard takes the lower 200 px; the Save window shrinks to about 110 px and the lifted name box (y 94..125) sits on top of Cancel / Save (y 74..118). Enter on the keyboard still saves, and the angle key puts the keyboard away, after which the window is whole again.
- Reproduced: 2 of 2 (p31.mjs twice). Screenshot: p31-save.png
- User impact: looks broken, still usable.

### device-20  Small touch targets on a phone: constraint badges and the chip's lock are 16 to 26 px
- Severity: cosmetic
- Steps: iPhone 13, select an edge of a body made from a dimensioned sketch. Measured (smallTargets in h.mjs): "Delete this constraint" 16x16, "Type a new number" 17x16, "Locked: click to unlock" 19x19, "Hide the constraints" 26x40, History's link button 26x26, History tabs 83x32, the project name 242x21, Settings "?" 20x20. Everything else (bar, ring, keypad keys 44 px high, menu rows) is 40 px or more.
- Reproduced: 2 of 2 (p12.mjs, p15.mjs)
- User impact: deleting or unlocking a dimension with a finger is fiddly. Not a blocker.

### device-21  Tiny window (400x300): the "..." menu shows 5 of its 9 rows with no sign that it scrolls (Settings is below the fold)
- Severity: cosmetic
- Steps: desktop 400x300, ?demo=box, click "...": Open…, Save…, Scan Part, Drawings, Fabricate are visible; Mouldings, Open tutorial, Support, Settings are below (Settings at y=419 of 300). A wheel scroll reaches them; there is no scrollbar or fade. Same on a phone in landscape (342 px high: Settings at y=429). Everything else at 400x300 works: the ring fits, push/pull by typing works, Settings opens.
- Reproduced: 2 of 2 (w1.mjs, w2.mjs, p31.mjs). Screenshot: w1-menu.png
- User impact: on a phone held sideways a person may not find Settings.

### device-22  Settings wording: "Axes and planes: Hide" changes nothing on screen until a new project or a reload; Grid spacing marks "0.1 mm (default)" while the real default is "Automatic"
- Severity: confusing
- Steps: ?demo=box, Settings > View > Axes and planes: Hide, Done: the axes and the planes are still drawn (s5-axes-hidden.png). Reload: gone. The "?" says "How a new or opened project starts", so it is meant (ui/settings.ts:243), but every other View row acts at once, so it reads as broken. Settings > Sketching > Grid spacing on a fresh profile: "Automatic" is chosen and another option is labelled "0.1 mm (default)" (the step list is shared with Arrow key step, ui/settings.ts:283).
- Reproduced: 2 of 2 (s4.mjs, s5.mjs)
- User impact: small confusion. Rename the row ("Axes and planes in a new project") or apply it at once.

### device-23  Keyboard list: two rows called "Sketch" and "Construction" / "Construction tool", and most of about 150 actions have no key and no search by key
- Severity: idea
- Steps: Settings > Keyboard > Sketch group: the group heading is "Sketch" and a row in it is "Sketch"; "Construction" and "Construction tool" are both rows. The Settings search box helps find a row by name.
- User impact: none for launch.

### device-24  Usage statistics are on by default (opt-out), said once in a banner
- Severity: idea
- Steps: fresh profile: "Usage statistics are on: tools, keys and computer type only, no names or models. Switch off in Settings". Nothing is sent in this build (no address set; no request left the page in any run). Off empties the kept events at once (localStorage cad.usageOutbox goes from 979 bytes / 8 events to 21 bytes / 0), nothing is recorded afterwards, and it stays off after a reload. "Show what would be sent" lists the kept events in plain words.
- User impact: works exactly as said. Before an address is set for a launch in the EU, opt-out collection needs a legal look (my note, not a bug).

## Worked well
- A whole part on a phone by touch only: hold for the ring, Sketch, Rectangle, sizes on the app's keypad (40 x 20), orbit with one finger, pull the knob, type 10, fillet 2 by knob and keypad. Volumes exact (8000.000, then 7965.664). Same on Pixel 7, iPhone 13 portrait and landscape, iPad Mini.
- Pinch zooms about the fingers (distance 204 -> 70.7 for a 3x spread), two fingers pan and come back to the same target, one finger orbits; no accidental selections.
- The keypad: 44 px keys, the view lifts so the number box is never under it (also in landscape, where it takes 60 % of the height), Enter applies and closes. iPad layout is tidy.
- The tutorial on a phone: asks language, program and "Touch screen", then words every step for fingers ("Drag one finger on the view", "Press and hold an empty spot", "Tap the pencil"), full-width progress bar, and it copes with a wrong tool ("Put this away first").
- Settings: every one of the ~45 rows I changed took effect at once (except Axes and planes, device-22) and all survived a reload; the page is searchable; presets show a tick list of exactly what would change before applying; "Put every key back" asks to save first.
- Units: mm/inch, "10mm" typed in inch mode, fractions ("3/4" = 19.05 mm), 1' 6" and 2 3/8" when typed in the focused box, comma decimals accepted in every setting.
- Languages: 22 offered, switch at once without reload, and the screens I walked (menu, History, ring, sketch, push/pull, fillet bar, Save, all of Settings and the Keyboard list) are translated in all of them; nothing overflowed on a 390 px phone in German, Finnish, Vietnamese, Hindi or Japanese. No right-to-left language is offered, so nothing to test there.
- Resizing the window in the middle of a push/pull or a half-drawn rectangle keeps the operation and the typed number; 400x300, 3840x2160, 50 % and 200 % zoom all lay out correctly. Dark scheme from the computer is followed; forced colours keeps the controls visible.
- No console error or page error in any of about 60 runs.

## Earlier findings re-tried
- narrow-1 (ja/ko/zh Vertical = Perpendicular): fixed (鉛直 / 수직 / 竖直 now differ from 垂直 / 직각).
- narrow-2 (dark theme edge lines invisible): fixed (grey body, visible edges; o3-dark.png).
- narrow-3 / narrow-4 (German "Exit Sketch 1", "Set a key", Low/Medium/High, step name): fixed as far as walked; "Undid:" and "Search settings" remain (device-11).
- narrow-5 (typed 0 shown as applied after a refusal): changed: 0 now applies and says "The whole body was cut away. Undo brings it back".
- narrow-6 (""" message): fixed ("Type a number before the unit "").
- narrow-7 (stray 0 chip over the bar at 800x500): fixed.
- narrow-8 (Redo brings a cancelled pull back): fixed for Redo; Undo goes back into the cancelled operation, which dec_cancel_undo asks for.
- narrow-9 (-1 badge over History): not seen (no badge appears now).
- narrow-10 (empty Cache card): still there on this dev server (known test artefact).
- guide-13 (60 px tutorial slider on a phone): fixed (full width now).

## Launch view
- Phone, tablet and touch: I would ship it. The core loop works by finger with exact geometry; the problems are cosmetic (device-16 to -21) plus the Latin-only name keyboard (device-14).
- Inches are not ready: fix device-01 (typed "1 1/2" and feet give silently wrong sizes) and device-12 (mm step in inch mode) first, or launch as millimetres-first and say so.
- Settings: solid. Fix the silent key stealing (device-03) before launch; the rest are wording.
- Languages: ready as machine translations go; fix the stale "Teach me", the zh-TW note in a label, `html lang`, and read the German once (e.g. "Spiele" for Clearances, "Dieses Horizontal behalten").
- Accessibility (keyboard-only, screen reader, reduced motion) is the weak spot (device-06 to -08): not a blocker for a 3D modeller's first launch, but do not claim it.
