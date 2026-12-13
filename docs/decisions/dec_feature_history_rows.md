---
id: dec_feature_history_rows
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704, in_2705
date: 2026-12-13
depends_on:
  - dec_history_navigation: suppress and reorder act on that entry's rows and its list of commands, and its rationale gave a reason a suppressed view was not built; a change there changes both parts of this
  - dec_insert_step: reorder remakes the tail of the history the way an inserted step does and keeps failures the same way
alternative_to:
---
# History rows: suppress by an icon, reorder by dragging the row

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 3 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner (`in_2703`): "F3 sure is this a feature you think many cad users would want? maybe we should make extra icons to handle suppress and reorder?" and (`in_2704`): "F3 okay we can do reposition rows, and supression, why dont we add a suppression icon, and reposition is done with dragging instead of an icon, probably specifically a right click and drag?"

**Decided.**
- **Suppress.** A step can be switched off without being deleted, and on again. It is done by a **suppress icon on the step's row**. A suppressed step stays in the list and is left out when the model is made; later steps that need what it made fail in words, as failed steps do now, and come back when it is switched on again.
- **Reorder.** A step can be moved to another place in the list by **dragging its row with an ordinary drag** (`in_2705`: "ordinary drag for reorder", and to the AI's point 2, "2 yes ordinary drag"), not a drag with the right button, which `in_2704` had only thought of ("probably"). There is no icon for it. The later steps are made again, and a step that can no longer be made stays in the list, red, with why (`dec_insert_step`).

**Not settled.**
- What a finger does on a touch screen was not said in so many words (which button drags a row is settled, above). Built as press and hold, then drag (the AI's choice, below).
- **The right-click menu on a row** (Edit, Edit sketch, Rename, Roll to here, Delete) of the AI's proposal. `in_2703` said "F3 sure" to the item as a whole; `in_2704` speaks only of suppress and reorder and thought of the right button on a row for the drag; `in_2705` made the drag an ordinary one and did not speak of the menu. The menu is not built until the owner says it is wanted beside the row's icons.
- What a move that puts a step before something it needs does: refused in words, or kept and shown failed. Built as refused in words while the row is still held, where the model's own names say what the step needs; kept and shown failed where they do not (the AI's choice, below; the owner has not said).
- The section's other questions (a double click on a row; where a typed number goes while a row is lit) were not answered.

`dec_history_navigation` is edited so the two agree.

**Built (2026-12-13, third pass): suppress.** Typecheck clean; tests written by reading in `app/test/suppress.test.ts`, **not run, and nothing seen in a page**. It changes the graph the kernel is given, which undo, redo, insert and open all go through: a testing session was asked for, and the owner put it off (`in_2705`: "10 no, we will test later").
- **The icon.** Every step's row of the History list has a suppress icon (a circle with a bar across it) between the pencil and the bin, shown as they are: on the row under the pointer or chosen. On a suppressed step it stays in view and lit, as a closed eye does. The four icons stand side by side with no gap and are 23 px wide each, so they take the room the three took (98 px against 96) and the name keeps its length; on a touch screen they keep 26 px and the name gives up 14 px (`ROW_ICONS` in `ui/look.ts`).
- **The row.** A suppressed step stays in its place with its numbers, its name struck through and dimmed, and the pointer says "Suppressed: the model is made without this step". Choosing it says the same in the message line.
- **The model.** The step carries a mark (`Step.suppressed`) and the graph for the kernel leaves a marked step out (`compiler/graph.ts`): the body goes on as it was before it, the way it does past a step that could not be made. A later step that needs what it made is not deleted: it fails in the way a failed step always has (kept, red, why on the pointer), with one sentence added to its reason, that a step before it is suppressed and that it is made again when that step is unsuppressed. Unsuppressing makes them all again by themselves. A later step that works on one body by its name (a Move, a turn, a scale, a Repeat or a reshape of one body of several) whose body was made by the suppressed step is given its error where the graph is built ("the body it works on is not there: the step that made it is suppressed"): the kernel looks a named body up only when several are left, and with one left would have done the step to that other body (after review, below).
- **One command.** `suppressStep` (`operation/commands.ts`): one Ctrl+Z takes it back, Ctrl+Y does it again. It is saved with the file as every command is. The file version stays 1: a file from before has no such command and no mark and reads as it did, and a model with nothing suppressed is written exactly as before (the mark is taken away, never set to false).
- **The keyboard.** "Suppress / unsuppress step" is on the Keyboard list under Edit with no key at first; a key given to it acts on the step chosen in the History list, and leaves it chosen so the key pressed again puts it back.
- What is said: "<step> is suppressed: the model is made without it", with how many later steps could not be made without it, and "<step> is unsuppressed: the model is made with it again". In the page the kernel answers after the change is shown: the plain sentence is said at once and the count when the answer comes. What the change left hanging (a mate no longer true, a constraint that lost its edge, a sketch whose face is gone) is said after it ("... Also: ...") and flashes as after any change.

**The AI's own choices, for the owner to confirm or change (none was asked):**
1. The icon is a circle with a bar across it ("switched off"). The standard term "Suppress" is used in every word on screen (`dec_standard_terms`).
2. Nothing is asked before a step is suppressed, even when later steps need it (the bin asks twice): nothing is lost and the same icon puts it back. How many later steps failed is said.
3. A suppressed step has no pencil until it is unsuppressed: the pencil opens a step on the model as it was made, and this one is not made. Its bin stays.
4. A step of a gear, a cam or a planetary set has no suppress icon: the mechanism is made of all its steps together and makes them again when its numbers change. The key says so in words.
5. The sketch of a suppressed extrusion stays put away as it was (its eye in the list shows it); it is not shown again by the suppressing.
6. A step is not suppressed while a tool, an operation, a repeat or a step's numbers are open ("finish or close what is open first"). A press on the row's icon closes an open operation first, keeping what it made, as every press in the list does.
7. A sketch's row has no suppress icon: a sketch is not a step. Suppressing only the steps made from it does the same.
8. At an earlier step gone to from the list, the steps to come (faded) have no icons, as now; a suppressed one among them is struck through.

**Known limits of what is built (read from the code, not seen running).**
- A move, turn or scale that carried a sketch on a face of its body: suppressed, the body stays where it was and the sketch stays where the move put it.
- The parts of the program that read the list of steps for something other than making the model (the status of a sketch in the Sketches list, counts in the guide) still count a suppressed step. The model itself, picking and the view come from the kernel's answer, which has no part of a suppressed step.
- The words a later step fails with are the kernel's own for what it missed (an edge, a face, a body), made plain where the app has plain words for them; only the added sentence names the suppressed step.
- A later step that reaches a suppressed step's body by a face or an edge it names (a round, a pull of a face), not by the body's name, is still left to the kernel: it fails there when the face or edge is not found. Only steps that name the body are caught where the graph is built.
- A suppress undone and then redone while the kernel's answer is awaited says the plain sentence only, not the count.

**After review (2026-12-13), three defects of the first build put right.** Typecheck clean; tests added by reading to `app/test/suppress.test.ts`, **not run, nothing seen in a page**.
1. With one body left, a Move, Repeat or reshape that named the suppressed step's body was quietly done to the body that was left (no error, no red row). Now it cannot be made and says why (`compiler/graph.ts`, `BODY_SUPPRESSED`).
2. In the page the count of later steps that could not be made was never said (the answer comes later, and nothing said it then). The session now remembers a suppress whose answer is awaited and says the count when it comes (`suppressTold`, `refresh` in `interaction/session.ts`). This touches `refresh`, which every late answer goes through: a testing session is to be asked for.
3. The suppress's sentence replaced whatever the change itself had said and put out what flashed, so a mate, a constraint or a sketch left hanging was not told. They are now said after the suppress's sentence and the flash is kept.
The AI's own choices here, for the owner: the words "the body it works on is not there: the step that made it is suppressed"; the joining word "Also:" between the suppress's sentence and a warning; when the answer comes late and there is nothing to add, the message on screen is left as it is.

**Built (2026-12-13, third pass): reorder by dragging a row** (`in_2705`: "ordinary drag for reorder", "2 yes ordinary drag"). Typecheck clean for `app/src` and `app/test`; tests written by reading in `app/test/reorder.test.ts`, **not run, and nothing seen in a page**: the drag itself (the pointer, the line, a finger) is code no test reaches, and was never seen working. It changes the order of the list every recompute goes through, and `refresh`'s late telling takes one more command (`EDITS` in `interaction/session.ts`): a testing session is to be asked for.
- **The drag.** A step's row of the History list is pressed and dragged. With a mouse or a pen the press must move 5 px first, so a click still chooses the row and a double click still renames it; a finger presses and holds still (the app's long press, 450 ms) and then drags, so a swipe still scrolls the list. A press that begins on an icon of the row, or in a box being typed in, drags nothing. While the row is held the rows that will move are dimmed where they stand, and a line across the list shows where they will land (teal). Held near the top or the bottom of a long list, the list scrolls on. Escape, or the list being built again under the drag, gives it up. There is no key, no icon and no menu for it; the pointer's words on a row end with "Drag to move this step to another place in the list" (on a touch screen "Press and hold, then drag, ...").
- **Where a row can be let go.** Between two steps, before the first, or after the last. A step's sketches (above it), its figures, the bodies it made and its open numbers (under it) are its rows and go with it; a sketch's own row is not dragged (a sketch is not a step: its row stands before the first step made from it, wherever that step goes).
- **Refused before the drop, with the reason at the line.** Where the row may not land, the line is red and why is written in a small note under it while the row is still held; let go there, nothing is moved and the same words are said on the message line. What is refused (`interaction/reorder.ts`, read from the names the model itself keeps):
  1. a step before the step that made **the body it works on** (a Move, a turn, a scale, a Repeat, a reshape, a Combine that name a body): "... cannot go before ...: it works on the body that step makes";
  2. a step before the step that made **the face its sketch is on** (the face's lasting name, or the body's): "...: its sketch is on a face that step makes";
  3. a step before **the step it edits**: a pull of a face before the step that made the face, a fillet or a chamfer before the steps that made the faces its edges lie between (the lasting names of `dec_stable_reference_mechanism`): "...: it works on a face or an edge that step makes";
  4. the same three the other way round: a step moved down past a step that needs it ("... cannot go after ...: that step works on ... this one makes");
  5. a step that only works on what is there (a cut, a fillet, a pull, a hollow, a move, a repeat...) left with **no step before it that makes a body**: "... needs a body before it: there would be none for it to work on".
- **Gears, cams and planetary sets.** Dragging the row of any step of a gear or a cam takes all its steps; of a planetary set, the steps of all its gears and of its carrier and housing. Nothing can be put between them ("the steps of a gear, a cam or a planetary set stay together: put it before or after them"). A set whose steps do not stand together in the list is not moved at all, and says so at its row.
- **One command.** `moveSteps` (`operation/commands.ts`: the ids, and the step they are put before, or the end): one Ctrl+Z takes it back, Ctrl+Y does it again, and it is saved with the file as every command is. The file version stays 1: a file from before has no such command and reads as it did. **Where the order lives:** in the scene's list of steps, which is what the graph for the kernel is built from, top to bottom, and what the History list shows. The list of commands is not reordered: it is the record of what was done, and a move is one thing that was done.
- **After a legal move** the steps are made again in the new order. A later step that cannot be made in it is kept in the list, red, with why, and that is said, as after any change (`dec_history_navigation`); undo puts the order back. What is said: "<step> moved before <step>: the steps after it are made again" (or "to the end of the list"; for a set, "N steps that are made together moved ..."), and after it whatever the change itself said ("... Also: ...").
- The moved step stays chosen in the list.

**The AI's own choices in the reorder, for the owner to confirm or change (none was asked):**
1. **A move that breaks what a step needs is refused, not kept and shown failed**, wherever the model's names tell it; this was listed above as not settled, and the owner has not answered it. The other way would be to allow every move and mark what fails.
2. A finger **presses and holds, then drags**; a plain swipe on the list stays scrolling.
3. A step is moved **only at the last step of the history**: at an earlier step gone to from the list the rows are not dragged ("go to the last step first" if it is tried another way).
4. A step is not moved while a tool, a repeat or a step's numbers are open ("finish or close what is open first, then move the step"; said at the row). An open operation is closed first, keeping what it made, as every press in the list does.
5. The mouse must move 5 px before a press is a drag; the line is 3 px, the dragged rows are dimmed to 40 % (`settings.input.rowDrag*`, `ROW_DRAG` in `ui/look.ts`).
6. The words of the refusals and of what is said (above).
7. Escape gives a drag up. It is the only key the drag has.
8. The moved rows stay where they are, dimmed, while the line moves; the row itself does not follow the pointer.

**Known limits of the reorder (read from the code, not seen running).**
- What a step needs is told only where the model writes a name down. A fillet or a pull made before faces had lasting names, an edge beside a curved face that has no name, a step that works on "the body" of a model with one body through a part of it: these are held only by rule 5 and by the body's own step; such a step moved before what it needs is not refused, and is then kept, red, with why.
- In a model of one body, a step that names a part of the body (not a lasting name) is taken to need the step the body is named after, which is the first that made it, not the later step that made that very face.
- A worm's steps were put before its wheel's on purpose when it was made (its threads would join a wheel that stands before them). Nothing stops the worm's set being dragged after the wheel; what comes out is then the kernel's.
- A cut that stays through (`dec_feature_through_cut`) keeps the answer it had about coming out of the far side: as far as the code was read, a move does not ask it again.
- Going to an earlier step from the list shows the list as it was when that step was made, before a later move, as it shows the numbers a step had then.
- In the page the kernel answers after the change is shown: a later step that cannot be made turns red when the answer comes; the sentence about it is said only where the app already says such things late.
- On a touch screen the list must not scroll once the hold has begun the drag; that is asked of the browser (`touchmove` refused while dragging) and was not tried on a device.
- `usersOfStep` (the question a step's bin asks, `control/modal.ts`) reads the same names by its own code; the two were not made one.

**Not built.** The right-click menu on a row (not approved).

## Rationale

Switching a step off to see the model without it, and moving a step, are what a person who has used another CAD program's history looks for first. An icon on the row is seen without a menu and works by touch; a drag needs no control at all (the owner: rely on the screen, avoid clutter).
