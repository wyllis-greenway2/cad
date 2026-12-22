---
id: dec_learn_guide
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2579, in_2623, in_2626, in_2629, in_2631, in_2636, in_2638, in_2648, in_2658, in_2663, in_2667, in_2674, in_2675, in_2678, in_2681, in_2691, in_2705, in_2707, in_2847, in_2871, in_2872, in_2874, in_2875, in_2876, in_2878, in_3130
date: 2026-12-11
depends_on:
  - dec_three_surfaces: the guide's tag is a notice-style pill (the dark pill of the page's notices) and the real ring it teaches is the ring of that entry
alternative_to:
---
# A guide that teaches a new person the app, by what they do

**In `app/`, the real app (`in_2580`).** Asked for in `in_2579`. The data and the pure rules are `app/src/interaction/guide/` (`facts.ts`, `lessons.ts`, `progress.ts`, and `read.ts`, which reads the app's state into the facts); the look is `app/src/ui/guide.ts` (tag, pulse, bar, card) and `app/src/ui/guidedemo.ts` (the little stage); the wiring and the finding of real parts on the screen are `app/src/learn.ts`, called from `main.ts` (the `dispatch` tap, the frame, the ⋯ list's Learn mode row). The first version in `next/` (a frozen reference) is left as it was. Provisional: the human has asked for it and not yet seen it; every number and sentence is open to change. Only the mouse on a desktop is written (`in_2579`: "Lets start first with a mouse desktop flow").

## What the human asked for (`in_2579`)

- It asks first how the person works (mouse, trackpad, touch, pen), and teaches the gestures of that.
- Tags: small text with a small animation of the gesture (a mouse, later a trackpad and a finger), dark pills like the notices, **always dismissable (x), draggable**, and never in the way.
- A tag asks the person to try one thing; **when they have done it, it goes, and it is remembered**. A thing done before its tag came is never asked: it is known.
- The real part to use **pulses blue**, slowly in and out. What is in the right-click ring is not opened for the person: the tag shows a small ring opening, with the item flashing.
- Learn mode is a toggle in the "..." menu. With it on there is a bar at the top: a **mark that can be dragged** left (forget, start over) or right (skip ahead to the more advanced), and a **Pause learning / Start learning** button, the main way to quiet it.
- The order, mouse on a desktop: rotate, pan, zoom, choose a sketch plane, open the ring, open Sketch, pick Circle, draw a circle, pick the circle's inside, extrude, change the diameter, round or chamfer the top edge, sketch on the side, draw another circle, extrude it through, open the history, rename the sketch, edit its number, undo and redo (and the buttons), move the body (one arrow, several), rotate the body.

## How it holds together (the rules)

1. **A lesson is data** (`interaction/guide/lessons.ts`): what to try (`say`), when it makes sense (`when`, a function of the facts), what finishes it (`done`: any of some actions, so one that shows the person already knows more also counts), which real part to pulse (`target`), the gesture to show (`demo`), and what it needs first (`after`). A new lesson is one entry in the order of teaching.
2. **The page is read into facts each picture** (`interaction/guide/facts.ts`, made by `read.ts` from the app's state) and **`observe(prev, cur)` says which actions happened** (a ring opened, a circle added, an Extrude step added). The few things that are not a change of facts (a drag of the view, the wheel, a click on a pane, Ctrl+Z) are said at the one place that knows them (`learn.ts` `tap`: the orbit, pan, zoom, undo, redo, rename and stepSet intents of `dispatch`). `ACTIONS` lists every action and which of the two ways it is found, so a lesson cannot wait for something nothing says.
3. **Learned is remembered by what was done** (`interaction/guide/progress.ts`, kept in the browser's storage): an action marks every lesson it finishes, shown or not. The first picture of a model that is opened says nothing, so opening a file is not doing something. What the page already shows (the history open) is known too (`satisfied`).
4. **One tag at a time, never in the hands' way.** The first lesson in the order that is not learned or put away, whose earlier lessons are done and whose `when` holds. It appears only after the hands have been still (`settings.learn.quietMs`), not while a number is typed, not for a basic lesson while a tool, the ring, an arrow or a picked figure is in use. When it is done it says "Got it" for a moment and the next waits a little.
5. **The bar** is the same record seen as a line: its length the lessons that can be taught, its fill the ones learned. Dragged to a mark, the lessons before it are learned and the rest are not (and nothing put away stays put away from there on). The x on a tag puts that lesson away until the bar is dragged back over it. Pause keeps the bar and stops the tags; Learn mode off takes the whole guide off the page (what was learned is still remembered).
6. **Pointing at real parts** (`learn.ts` `resolve`): the ring's own buttons (`data-menu-item`), the History icon, the pencil of a step's numbers, Undo and Redo, the world's panes (or the X, Y, Z buttons when the panes are gone), the closed part of a drawing, the pull arrow that stands, the side and the top face of the body (read from its triangles), the rim, the mover orb's arrows, a number of the step list. A target that is not there gives nothing. The demonstration of the ring is drawn from the **real items** of the ring (`menuItems`), so a tool that moves moves in the lesson too.
7. **Kept in step with the app by its two named places** (`read.ts` and `learn.ts` `tap`; `ACTIONS` lists every action and which one finds it). `next/dev/learn-check.ts` was the check for the first version; the same check is not written for `app/` yet (a dev check or a test is written when the human asks).
8. **A page driven by a script has the guide off** unless it asks (`?learn=on`); `?learn=reset` starts again and `?learn=off` turns it off, so the page checks are not in front of a card.

## Not built yet

- (Touch and pen guides were here: built, see "Touch and pen" below.) The trackpad has its own set (`TRACKPAD` in `lessons.ts`). The gesture is drawn in the world (`ui/guideworld.ts`) by default and in a box on the tag as the other way (the bar's ◎ / ▣).
- The pulse over the side and the rim reads the body as **one round column** (`learn.ts` `column`); another body gets a tag with no pulse.
- **Not seen in a page yet** (`in_2579` asked; no page check has been asked for).
- **A section on game mode** (`in_2707`), early, after the lessons on moving the view: asked for by the owner and recorded in `dec_game_mode_lesson`. **Built 2026-12-13** (four steps after Zoom, for a mouse and a trackpad; by reading and the compile only): what it says, how it is passed and the AI's choices in it are in that entry. With it, game mode is a thing the page tells the guide (as the ring is: `LearnParts.game`), the facts have `game`, and a key held down is one press to the guide, not the hands busy.

## The practice part and setting up a step (`in_2623`)

The guide no longer goes quiet when the model it stands on is gone (a solid deleted, a file opened) or when the bar is dragged to a step the model is not at. `interaction/guide/fixtures.ts` says what each sequence of the course stands on (`NEEDS`: an empty model, a circle, the solid, the solid with a smaller concentric circle, and whether the sketch is opened again), `met` (it is there) and `exact` (the model is at the start of the sequence). When the first unlearned sequence of the course lacks what it stands on, or a dragged-to sequence is not at its start, the model is set up for it, by the bar (`in_2626`: no button on the tag; pressing or dragging the bar to a lesson, and letting go, sets that lesson up; the tag for a missing model says undo, or click the lesson on the bar): in the practice project the history is walked (undo, then redo; in the person's own project only a redo) to the state, and if that does not reach it, or the open project is the person's own, the **practice part** is made from fixed numbers (a 40 mm circle at the middle of the XY plane, a solid 20 mm high, a 20 mm circle on the same centre held concentric) in a project of its own, "Learning practice" (`adopt`; the project that was open is written first and stays under ⋯ Projects). The person's own project is never changed by the guide. Nothing is locked or tagged: a practice part can be deleted like any other, and the guide then offers the button. Not built: a tag on the parts (not needed so far); the fixtures for the face sequences go no further than the plain solid.

## Close, play and pause (`in_2628`)

The bar has **Close Tutorial**, then an icon-only **play / pause** button, the dragger and the way of working. Close (and the ⋯ list's **Close tutorial / Open tutorial**, one row) turns the guide off and on. Paused: the bar stays, the tag, the pulse and the animations are hidden (no sticker by the ⋯ button any more). Play, and Open: the tag and the animations are there at once for the stage the bar is at, the model first put where that stage begins (`play` and `doSetup` in `learn.ts`: redo or undo in the practice project, otherwise the practice part). The "Pick the lesson up again" tag is gone.

## Start lesson / Pause lesson, opened paused, the notice on closing (`in_2629`)

The play button has its icon and a word: **Pause lesson** while it plays, **Start lesson** while paused. The page opens with the tutorial paused (the bar is there; the tags and animations wait for Start lesson). Closing the tutorial (the bar's button or the ⋯ row) brings back the notice that flies from the Close button to the ⋯ button and says **Tutorial closed** with **Open tutorial**. The pause icon of the whole app has its two bars further apart.

### The step on show is held through the view (`in_2636`)
The page opens paused whatever turned the guide on. A step on show is kept while the view is turned, moved or zoomed and for `viewHoldMs` after, whatever the picture does meanwhile (the app hides its offer bubbles while the view is dragged); it is left only for what the person does.

### Targets, setting up, reset (`in_2648`)
A target is a screen target (a selector) or a model target (worked out from the camera, always with an exact place to go to). A lesson with no need of its own stands where the next that has one begins, so the bar dragged anywhere sets the model up (to the beginning: empty). The bar has Reset step, which builds the practice part again for the stage. The progress record is tidied (a sequence in one list only) on load and save. The join steps read the model (two circles picked), not which bubble stands.

### The offer steps read the model (`in_2658`)
`applyOffer`, `dropTool2` and `reoffer` are chosen by the tool and the two circles (armed or not, sharing a centre or not, held or not), never by whether the amber bubble stands; the bubble only says where the pointer goes. A concentric with the body's rim counts as joined when one part is a drawn circle (the centre snap offers that one).

### A first visit enters the tutorial; Open tutorial over a project (`in_2691`; questions 30c and 30d of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`; not built yet)
- **"c yes, first visit enters tutorial outright":** on a first visit the tutorial is entered outright. The walkthrough of 2026-12-12 found an empty start with nothing to go on and the tutorial only under "..." (`print-empty-start-nothing-to-go-on`). This changes "the page opens with the tutorial paused" (`in_2629`) for a first visit; what a later visit opens with was not spoken of.
- **"d yes":** Open tutorial pressed over a project of the person's own moves to the practice project (it jumped to a Redo step with Redo greyed).
- Not decided by the owner in so many words: which comes first on a first visit, this or the first-setup question of `dec_first_setup_presets`. As built the question stands first on the guide's card and the tutorial follows it (the AI's choice of the second pass), and the owner has since switched that card on (`in_2705`: "6 yes switch it on"; the code still had it off when this was recorded).

These two answers are the owner's, as are the card going on and the section on game mode; the rest of the guide is still not reviewed and the entry stays provisional.

## Touch and pen (`in_2847`; the AI's wording, not seen in a page)
Asked for as "the two remaining tutorials ... for mobile and stylo ... reuse a lot of the tutorial code". Built the way the trackpad's set was: `TOUCH` and `PEN` in `lessons.ts` are the mouse lessons again (`forHand`), so the order, the sequences, the `when`, the `done`, the targets and the practice-part set-up are the same (the app's intents are the same whatever made them); only the words and the picture of the hand differ. The words of a finger start from the app's own rewrite (`touchWords` in `shared/words.ts`: tap for click, the check for Enter), then `TOUCH` says what the hands do differently; a pen keeps the mouse words, as the rest of the app does (`shared/words.ts`), and `PEN` changes the gestures. What each hand really does was read from `input/touch.ts` and `input/mouse.ts`:
- **Finger:** one finger drags to turn the view; two fingers slide to pan and pinch to zoom; a press and hold is the ring; a sketch tool's first tap sets the point and the next point has a drag handle (`doTapAim`); an arrow is pulled by its handle; a tap on an empty spot applies an open operation, a tool in hand is put away with the cross of the bar; the phone's Shift key beside Undo picks two circles; Undo and Redo are the buttons (the lesson points at them).
- **Pen:** the tip turns the view like the left button; the side button is the right click (the ring, putting a tool away, applying); no wheel and no middle button, so two fingers (a screen that takes touch) or Space + the tip pan and two fingers pinch.
- **No game mode section for either** (it needs the keyboard and a held mouse); the section is left out of both lists, and the first step of the mouse's still says it needs a keyboard.
- **The picture:** `ui/guideworld.ts` draws a fingertip (a second for a pan, two for a pinch, a ring that fills for a press and hold) or a pen (its side button lit for the right click) where the mouse and trackpad lessons draw an arrow; the little stage shows the same as the trackpad's (the track and the picture, no mouse).
- **Open (AI's guesses, to check in a page):** the cross of the bar to put a tool away, the handle of an arrow for a pull, the pen's side button as a button 2 on the owner's device, and whether a pen with a hover wants a lesson of its own.

### On a phone the tag is a bar at the foot, the gesture is in the world (`in_2871`, `in_2872`)
The box with the gesture took too much of a phone's screen. On a screen up to 600 px wide (`phoneWide`, `ui/guide.ts`, measured by the page, not by the way-of-working setting, which is not the test: a mouse on a narrow window gets the bar too) the tag is a bar across the whole foot of the page, above the keypad and the status line: step, title, words and the x, no box, not draggable, at most a third of the screen high. The gesture is drawn over the model (the world version) whatever the bar's view choice says (`learn.ts`). A step with no world version shows its words only; no corner thumbnail (the owner chose the bar and the world demo over the thumbnail). Built by reading and the compile only: not seen in a page.

### A finger or a pen seen is offered, not asked (`in_2874`, `in_2875`, `in_2876`)
The guide already found out how the person works by `pointerType` and the wheel (`noticed` in `learn.ts`) and, on a different one, put the whole question card up again once per kind. For a **finger and a pen** this is now a small notice instead: the app's own `done` notice (`ui/notices.ts`, `side: "env"`) under the bar's way-of-working button, an arrow up at it, "Switch to touch screen?" and a **Switch** button, held while the pointer is on it, gone after the usual time (`hiddenStayMs`). It comes after three real presses of that kind, once the hands are still, only while the tutorial is on and a way of working is already chosen; the kind counts as offered when the notice is shown (kept in `cad.learn.asked`), and a way picked by hand is never offered. The flow is not changed unless Switch is pressed. A trackpad and a mouse are left as they were (the card, as before): their signals are weak (a trackpad's press is a mouse's to the browser). Built by reading and the compile only; not seen in a page.

### The dragger's tip shows on hover (`in_2878`)
The words at the bar's line ("Next: <lesson>", "Start over", "All learned") show while the pointer passes over the line, under the pointer, and still while the dragger is dragged (under it); not for a finger, which has no hover. The look is the app's short dark tip, the one of the help on an arrow (`C.noticeDark`). A native `title` could not name the lesson under a moving pointer, so it is the page's own tip in that look. Built by reading and the compile only.

## Rationale

A newcomer cannot be asked to know what to do in a new program, so the guide reads what the person did and teaches the next thing, in the person's own model, with the real parts pulsing. Everything above follows from that: lessons are data read from the page, never a script that the person must follow in order, and the guide never changes the person's own project.

## The person's work and the tutorial's (`in_3130`)

- Playing shows the practice project; pausing puts the person's own project back, and Start lesson opens the practice project again as it was left.
- A file imported or opened, or another project chosen or started, pauses a running tutorial first, so nothing of the person's lands in the practice project.
- More than one body in the practice project does not pause: the guide offers Reset step, or keeping what is there as the person's own project.
- Start lesson pulses a few times when the tutorial pauses itself, not when the person pauses it.

## The history lesson's order, and the dragged bar starting clean (`in_3154`; built, not seen in a page)

**The order after the extrude is the person's:** History, Bodies, hide the body, Sketches, show the sketch, hide it, Bodies, show the body, Sketches, edit the sketch, turn into 3D, Cross section, set the offset plane, Cross section off, then on as before. The history list is closed and, where the view is flat again, turned and put back with Normal to, as before (kept by the AI). The two visits to the lists look alike to the page, so how far the lesson has come is remembered (`guide/pass.ts`); a reload forgets it and the two visits are asked again. A body left hidden when the lesson ends is shown again.

**Dragging the bar always makes the practice part again** (this replaces walking the history by undo and redo for a drag), and everything remembered of the run is let go, so the steps are asked for again. The "Already done here, so this is only a demonstration" playback is gone. A press on the bar where it already stands starts that lesson over (the AI's choice).

