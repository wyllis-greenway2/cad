---
id: dec_bar_overflow
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_3326, in_3318, in_3250, in_3249, in_3247, in_3243, in_3190, in_2970, in_2969, in_2968, in_2967, in_2949, in_2950, in_2952, in_3146, in_3355, in_3488
date: 2026-12-16
depends_on:
  - dec_touch_targets: the buttons keep their 44 px on a finger; what does not fit goes behind a button, it is not made smaller
alternative_to:
---
# The bottom bar never spills: what does not fit goes behind the + button

The bar at the bottom of the page (`ui/toolchip.ts`) never runs off the page and never squeezes a control to nothing. When its controls do not fit the width, the least wanted ones leave it, one by one, and stand in a row above the bar that a "…" button at the bar's end opens and shuts. The sketch's name is a control of the bar like the others (it used to stand over it). A guide step that points at a control that is behind the button points at the button first.

**The + (`in_2950`).** On a small screen (a finger, or 600 px wide or less) the button is always there, in the middle of the bar: a + shut, a − open. Behind it stands the row every operation uses: Shift, Undo, X, Y, Z, Redo and the trash (Delete). That row is outside the ranking (it is pressed for every operation, so counts would always put it above the operation's own controls), and it no longer floats above the bar on such a screen. The operation's controls stand left and right of the + (split so the two sides are as near in width as may be, the + in the middle when both fit); those that do not fit join the row behind it, lowest rank first. A latched Shift shows on the + (its edge and fill) while the row is shut. A large screen with a mouse keeps its floating row; the button there shows only when something has no room.

**Priority.** Each control has a starting priority (higher stays): Exit sketch 100, the operation's options 80, the cross section 60, Normal to 55, Offset plane 50, the check 30, the cross 30, the sketch's name 20 (the owner: "the sketch name, the check mark and cancel icons as lower priority", because a person has other ways to apply, cancel and rename). A press of a control is counted (`ui/baruse.ts`) and lifts its priority by up to 40 by its share of all the presses, once there are 30 presses; the counts are read when the page opens, so the bar does not shuffle under a finger.

**Where the counts live.** On this device. The owner's wish is counts of all users, so that a new person meets what most people expect; there is no server to gather them, and nothing is sent from the page. `SHARED` in `baruse.ts` is where such counts would go, put in at build time. Whether a gathering service is wanted (and what the people who use the app are told about it) is for the owner to say.

**Other changes of `in_2949`** (the keypad and the phone's keys): with the keypad up, the bottom bar and the row of X Y Z, Undo, Redo and the keys are hidden; the keypad of a box that takes sums has two pages (numbers; units, "/", brackets, plus, minus, times, `abc`), the 0 is a regular key with the minus to its left, Backspace is under the swap key at the upper right; the right-hand key of the phone's row is a trash (Delete) where Ctrl was (Ctrl's "take out" rectangle has no key on a phone now); a value bubble has no ± of its own, the keypad's ± is the one.

**Every message folds (`in_3146`).** Errors, messages with a button and tutorial lines fold as the others do. The AI's reading: after one of those is folded, or when one arrives, other words open the bar again, so a fold never silences the guide or an error.

**Messages fold by themselves (`in_3190`, replaces the rules of `in_2952` and `in_3146` for when a message is open).** The newest message of the bottom line stands open for a while (6 s, longer for long words), then folds into the message button, which opens every message that holds for the state the app is in; the ✕ dismisses (next paragraph). The AI's reading, not yet the owner's: a tutorial line never folds by itself (`in_3020`); the pointer on a message keeps it open; the same refusal said again opens again; the bar's own buttons (Link, pencil, eye) stay in the row, a message's other buttons (Save) fold with it and the message button breathes yellow for unsaved work. `interaction/noticestack.ts`.

**Every message has an ✕ that dismisses it (`in_3488`, question 26; the owner: "all explanations are suppposed to already be dismissible with a tap on the ? icon in settings or the x if a message in the world view").** The messages of the bottom line (each of them when several are open), the refused change's pill, the pill of what the app did by itself, and a title block field's message on a sheet. How it is built is the AI's choice: a message that only informs is gone until it is said again; one the person still needs (a tutorial line, a message with a button after its words such as Save or Return to model, a `keep` message) is put away behind the message button, which brings it back, and a tutorial line shows again by itself when its words change. The buttons of the bar's row (Link, pencil, eye, Update) stay whatever happens to the words. The hover help on an arrow and the wait sign are not messages and have no ✕. The message button appears as soon as a message folds.

**Full screen's way out is pointed at (`in_3355`; built 2026-12-24, compiled, not seen in a page).** On entering full screen the lower-left button flashes, from 2.5 s to about 9 s, so it is still flashing when the browser's own notice has gone. A page cannot hide or move that notice.

## Rationale

The bar held a name, a tool's controls, the operation's options and Exit sketch in one row on a 390 px screen: the name was clipped to a letter, the tool's controls were drawn over it and Exit sketch ran off the page. Hiding a control behind one button, least wanted first, keeps the page whole at any width, and press counts settle the order by use rather than by the AI's guess.

**The + in the corner, the bar only with content, folded messages (`in_2952`).** The + is not in the bar: it stands in the lower right corner of the page, as far from the edges as the History and ⋯ icons are from theirs. On a small screen the white bar is there only while it holds something (words, the operation's controls, a folded message's button, the row behind the +); with nothing to hold it is gone and the + stands alone on the model. The bar keeps clear of the + (it is padded at the right) and its row stands level with it. The + opens the row of Shift, Undo, X, Y, Z, Redo, Delete and what has no room, above the bar, and the bar is made for it.

A message of the bottom line that only informs (no button, not a refusal, not worded as something that did not happen, which includes the tutorial's line) has a ✕ at its end: it folds the message into a round button in the bar's row (high rank, `note`), which brings it back. Folded, it stays folded while other such messages come (a dot on the button says words came) and is shown again when there is none. Refusals, messages with a button, "done" notices (Show, Undo), the wait sign and error-worded messages are never folded. This holds at every screen size. The arrow of a "done" notice is drawn 4 px under the notice's body so no seam can show.

**One keypad (`in_2953`).** The value bubble of a figure being drawn or an operation (`ui/chip.ts`) used the `number` kind (digits, a ± key, no units) while the dimension bubble of a finished sketch used `text` (units and signs on a second page): two keypads for the same number. The bubble is now the `text` kind too, and every kind but a count has the one layout (7 8 9 / 4 5 6 / 1 2 3 / − 0 ., Backspace and the check at the right, the swap to units and signs at the upper right where the box takes them). A count keeps the whole-number pad (no minus, no point). The ± key is gone; the minus key is the one.

**Letters, and the name box above the keys (`in_2955`).** The keypad has a third page, the letters (qwerty, Shift for one capital, underscore, space, point, 123 back), and the boxes of the `name` kind (a sketch's or body's name, a rename, a file name, the settings' name) use it, beginning on it; the page of units and signs reaches it with `abc` and the numbers page of a name has an `abc` key at the upper right. The phone's own keyboard is no longer used for them (the title block's words on a sheet, `keypad: false`, still use it). The name of a sketch or body, edited from the bar on a finger or a small screen, is a box that floats above the keypad (the bar is out of sight while the keypad is up). The old cancel at once came from the bar's refit moving the box that had the focus; the bar is left alone while a name is typed.

**The + above the bar; the operation's button (`in_2956`).** The + stands above the white bar at the right, as far from the right edge as the History and ⋯ icons are from theirs, and rises as the bar grows (bottom = the bar's height + that distance; in the corner when there is no bar). The bar no longer pads for it. The operation's icon is a round icon like the others; once there is something to apply (an operation open, a figure made, a figure half drawn) it replaces the check as the button: it breathes blue as Exit sketch does, a press applies and puts the tool away as a right click does, and a green check flashes where it was (a copy of the button stays a moment, as the button goes with the operation). The cross still cancels. This is for every screen size. The words that named the check ("Enter or the check") say "the pulsing button".

## Fixed ranks (`in_2967`)

The press counts (`ui/baruse.ts`) are gone: the controls that do not fit go behind the + in the fixed order of the ranks above. The same message made the check of the operation's pulsing button a small blue check breathing in its middle (Exit sketch has none), made the green flash stand in the button's place in the row until it has faded, and gave the bar's row room at its sides for the breathing ring and the shadows.

## The + is gone (`in_2968`)

The + and the row behind it are removed, and so is the ranking that moved controls behind it. The white bar is a row of the operation's controls that wraps at the full width, in the order of the items, with the words of the operation as a message of its own above it, under the notices. Shift, Undo, Redo, X Y Z and Delete are back in the view above the bar as on a desktop; with a finger Shift and Delete show only while something is selected, and a swipe up or down on the row (or a tap on the grip that stays) shows or puts away the row. No name box in an open sketch: a sketch is renamed by choosing it after Exit sketch. Blue is for what is on or chosen; a plain button is white.

## One layout for every mode (`in_2969`)

The bar's row of controls is the chamfer's layout for everything: a cross that stays at the left, the pulsing apply button that stays at the right, and between them what the mode offers (its icon, options, the sketch's cut, Normal to and Offset plane), scrolling. A sketch tool has the same ends. Exit sketch is its own full-width button above that row (under the words), reads "Exit [name]", and has a pencil at its right that renames the sketch where it stands without leaving it.

## A small + for the view's buttons, and the icons all in one row (`in_2970`)

The swipe up and the grip are gone. With a finger the row of Shift, Redo, X Y Z, Undo and Delete is put away to begin with and a small + stands in the middle; pressing it opens the row (always centred) and it goes; a drag down on a button of the row puts the row away and brings the + back. The round buttons of the bottom line's status (a selected sketch's pencil and eye) stand in the bar's row after the name, not in the words' line.

## One layout for every device; the window decides (`in_2982`)

The bar and the X Y Z row are the same on a desktop and on a phone. Only the size of the window changes them (`smallWindow()` in `ui/look.ts`: 600 px wide or 480 px high or less): then the bar is there only while it holds something, the row of Shift, Redo, X, Y, Z, Undo and Delete folds behind the + (a drag down on a button puts it away), and a name is typed in a box over the keypad. A big window shows the row whole, with Shift and Delete when something is selected, whatever the device. The finger still makes buttons 44 px (`BAR_BTN`) and picks the words (tap or click) and the keypad: those follow the input, not the window. Exit sketch is the last child of the bar (`order: 2`) in every window. The tutorial's lessons stay special by input type.

## One pulsing button at a time (`in_2985`)

Exit sketch breathes only while no apply button (the check of a tool or an operation) is on the bar; while one is there, Exit sketch stands still, so the one thing that pulses is the one to press (`ui/toolchip.ts`, `fit`).

## The apply button breathes only with something to apply (`in_2987`)

A tool's apply button still shows from the moment the tool is chosen (`in_2971`), but it breathes only once there is something to apply: an operation open, a figure half drawn, or a figure made. Until then Exit sketch is the one that breathes (`in_2985`: one pulsing button at a time). `ui/toolchip.ts`, `tickLive`.

## One scrolling row (`in_3243`, `in_3247`, `in_3250`; replaces what is above where it differs)

Which buttons show under which tool, operation or selection is as before (`in_3249`); this is where they stand.

- **Every window** (`in_3318`: big and small alike; a big one seldom overflows). The bar's one row is: full screen, what the mode offers, the cross, the message button, the apply button, Exit, XYZ. It scrolls sideways when it does not fit and starts at its right end when the tool or the selection changes. The message button and the apply button (or Exit) stick to the row's edges. The + and the swipe down are gone, and nothing opens the buttons by itself.
- **XYZ** opens Undo, Redo, Z, Y, X, Shift and Delete (the last two as before: a finger and something selected) in a column upward, two columns on a short window. Shut to begin with; stays open until pressed again or the row is scrolled. A dot on it says Shift is latched.
- **Exit** is short ("Exit", with the pencil); while an operation or a half drawn figure waits to be applied, the apply button stands in its place.
- **Every window.** An operation's instruction is a message of the bottom line and folds as the others do (an operation that is a window keeps it at its top).

The AI's readings, not the owner's: the order of the row; no new kinds of message (the app's messages already fold, stay while true, and breathe yellow for unsaved work).

**No strip (`in_3326`).** The bar has no face: the buttons stand on the view. Full screen is in the lower left corner and XYZ in the lower right, 12 px in and the size of History and ⋯, with the rest centred between them; only when it does not all fit do the two scroll with the row. Each message is a box of its own above the row, one over another.
