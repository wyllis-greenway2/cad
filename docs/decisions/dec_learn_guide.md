---
id: dec_learn_guide
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2579
date: 2026-12-11
depends_on:
  - dec_three_surfaces: the guide's tag is a notice-style pill (the dark pill of the page's notices) and the real ring it teaches is the ring of that entry
alternative_to:
---
# A guide that teaches a new person the app, by what they do

**Built in `next/` by mistake (a frozen reference, see `CLAUDE.md`); it still has to be ported to `app/`, the real app (`in_2580`).** Asked for in `in_2579`; built in `next/src/learn/` (the data and the pure rules), `next/src/ui/guidedraw.ts` and `next/src/ui/demodraw.ts` (the look) and `next/src/app/learnwire.ts` and `next/src/app/learntargets.ts` (the wiring). Provisional: the human has asked for it and not yet seen it; every number and sentence is open to change. Only the mouse on a desktop is written (`in_2579`: "Lets start first with a mouse desktop flow").

## What the human asked for (`in_2579`)

- It asks first how the person works (mouse, trackpad, touch, pen), and teaches the gestures of that.
- Tags: small text with a small animation of the gesture (a mouse, later a trackpad and a finger), dark pills like the notices, **always dismissable (x), draggable**, and never in the way.
- A tag asks the person to try one thing; **when they have done it, it goes, and it is remembered**. A thing done before its tag came is never asked: it is known.
- The real part to use **pulses blue**, slowly in and out. What is in the right-click ring is not opened for the person: the tag shows a small ring opening, with the item flashing.
- Learn mode is a toggle in the "..." menu. With it on there is a bar at the top: a **mark that can be dragged** left (forget, start over) or right (skip ahead to the more advanced), and a **Pause learning / Start learning** button, the main way to quiet it.
- The order, mouse on a desktop: rotate, pan, zoom, choose a sketch plane, open the ring, open Sketch, pick Circle, draw a circle, pick the circle's inside, extrude, change the diameter, round or chamfer the top edge, sketch on the side, draw another circle, extrude it through, open the history, rename the sketch, edit its number, undo and redo (and the buttons), move the body (one arrow, several), rotate the body.

## How it holds together (the rules)

1. **A lesson is data** (`learn/lessons.ts`): what to try (`say`), when it makes sense (`when`, a function of the facts), what finishes it (`done`: any of some actions, so one that shows the person already knows more also counts), which real part to pulse (`target`), the gesture to show (`demo`), and what it needs first (`after`). A new lesson is one entry in the order of teaching.
2. **The page is read into facts each picture** (`learn/facts.ts`, made in `main.ts` from the controllers) and **`observe(prev, cur)` says which actions happened** (a ring opened, a circle added, an Extrude step added). The few things that are not a change of facts (a drag of the view, the wheel, a click on a pane, Ctrl+Z) are said at the one place that knows them (`learnwire.ts` `tap`, `keys.ts` `onUndo`, the step list's edit). `ACTIONS` lists every action and which of the two ways it is found, so a lesson cannot wait for something nothing says.
3. **Learned is remembered by what was done** (`learn/progress.ts`, kept in the browser's storage): an action marks every lesson it finishes, shown or not. The first picture of a model that is opened says nothing, so opening a file is not doing something. What the page already shows (the history open) is known too (`satisfied`).
4. **One tag at a time, never in the hands' way.** The first lesson in the order that is not learned or put away, whose earlier lessons are done and whose `when` holds. It appears only after the hands have been still (`settings.learn.quietMs`), not while a number is typed, not for a basic lesson while a tool, the ring, an arrow or a picked figure is in use. When it is done it says "Got it" for a moment and the next waits a little.
5. **The bar** is the same record seen as a line: its length the lessons that can be taught, its fill the ones learned. Dragged to a mark, the lessons before it are learned and the rest are not (and nothing put away stays put away from there on). The x on a tag puts that lesson away until the bar is dragged back over it. Pause keeps the bar and stops the tags; Learn mode off takes the whole guide off the page (what was learned is still remembered).
6. **Pointing at real parts** (`app/learntargets.ts`): the ring's own buttons (`data-menu-item`), the "..." button and its History item, the world's panes (or the X, Y, Z buttons when the panes are gone), the closed part of a drawing, the pull arrow that stands, the side and the top face of the body (read from its triangles), the rim, the mover orb's arrows, a number of the step list. A target that is not there gives nothing. The demonstration of the ring is drawn from the **real items** of the ring (`menuItems`), so a tool that moves moves in the lesson too.
7. **Kept in step with the app by `dev/learn-check.ts`** (a dev check, not a test): every lesson waits for a known action; every observed action has a witness that `observe` sees; every ring item a lesson names is in the real ring; every selector it points at is in the code; every demonstration draws with no broken number; the order hands out lessons as written; the bar's reset and skip; the record's storage.
8. **A page driven by a script has the guide off** unless it asks (`?learn=on`); `?learn=reset` starts again and `?learn=off` turns it off, so the page checks are not in front of a card.

## Not built yet

- Guides for a **trackpad, a touch screen and a pen** (the question is asked; the others say their tips are coming and pause the guide). `ui/demodraw.ts` draws the mouse; a hand for each of the others is the next piece.
- **Rename the sketch** (`rename`, in the list but not taught, `missing`): the step list has no field to rename a step (`labelStep` is in the document only).
- **The undo and redo buttons** the human mentioned: the app has none (`in_1600`: Ctrl+Z and Ctrl+Y only), so the lessons say the keys.
- Seen in a page: **nothing yet** (typecheck only). Positions of the tag, the stage's pictures and the pulse over faces are unseen.

## Rationale

A new person needs the main moves in the order they will need them, and an expert must never be nagged. Reading what the person does (rather than asking them to press "Next") makes the guide quiet by default and lets it skip what is known. Putting every lesson in one table, with the actions it waits for and the parts it points at named in the code, is what lets a dev check say when the app has moved from under it. The gesture is shown beside the real part (and the ring is shown, not opened) so the guide never takes the person's controls.
