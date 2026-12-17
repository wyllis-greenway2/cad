---
id: dec_history_navigation
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2006, in_2005, in_1992, in_1989, in_612, in_613, in_621, in_2022, in_2023, in_2704, in_2705
date: 2026-11-16
depends_on:
  - prin_history_additive: the history is a list of commands with a cursor; moving to an earlier point only moves the cursor, nothing is removed
  - dec_modifications_are_steps: a change of a step's numbers is a command (`setStepParams`) added at the end; it does not rewrite the list
  - dec_hidden_bodies: the first item of the order of `in_612`, built before this one; it is the same panel and the same kind of row
---
# The History panel: go to any step, and change the numbers of a step

**Changed (`in_1992`):** at a step gone to from the list, the numbers of that step and of the steps before it can be changed (their pencils are there): the change goes in at that point and the later steps are made again. Before, numbers could be changed at the last step only.

**Changed (`in_1989`):** a step gone to from the list (its row, or the bar) is a place to work at: what is made there goes in at that point and the later steps are made again (`dec_insert_step`, now always on there). Rule 3 below holds only for steps that were undone (Ctrl+Z), as after any undo.

**What the human asked (`in_612`, `in_621`):** the history is not usable; it should be possible to move to different spots in the history and to click an operation in it and modify it. The second item of the agreed order (`in_612`, `in_613`).

**What is built, and the choices that were mine**
1. **The list shows every step, the ones after the cursor too.** The History panel lists the steps of the model as it is at the cursor and then the steps that come after it (the ones that undo has put away and redo would bring back), those after the cursor faded. The step where the cursor is is marked.
2. **Go to a step.** Choosing a step's row moves the cursor to the point just after the step was made: the model is shown as it was then (its bodies, its sketches, what was selectable). This is the cursor of undo and redo, jumped: nothing is removed, the later steps stay faded in the list and can be gone back to (any row, or redo). It is **not** a rollback bar that shows the model with later steps suppressed and the later numbers kept: it shows the model as it was made, with the numbers as they were at that point.
3. **Doing something at an earlier point drops what comes after it, as after an undo** (`prin_history_additive`, the rule that was there before): the faded steps go. The panel says so while the cursor is not at the end. Making a new step in the middle of the history (inserting) is the switch Insert here (`dec_insert_step`), once stable names for faces and edges exist (`dec_stable_reference_mechanism`).
4. **Change a step's numbers.** The row of a step that has numbers (an extrusion's depth, the size of a fillet or chamfer, a hollow's wall, a push or pull's distance, the amount of a move, a turn or a scale, a revolve's angle and advance) has a pencil: it opens the numbers in the panel; typing a number and Enter (or leaving the field) makes the command `setStepParams`, the model is made again from there, one undo takes it back. A step whose number the kernel cannot take is shown red, as before. A repeat keeps its own way of editing (its pencil opens the repeat, `in_257`).
5. **Only at the last step.** The numbers can be changed only while the cursor is at the end of the history; at an earlier point the pencils are not shown (a change then would drop the later steps). The panel says "go to the last step to change numbers".

## A step's pencil, a step's cross, and later steps that fail (`in_2005` asked, `in_2006` approved)
- **The pencil of a step** takes the model to that step, in the view and in the list, and opens the step again as it was made: its arrow on the face it moves and its number in the bubble, to be pulled or typed (the end of an extrusion or of a push / pull, the face of a round or a chamfer). When that is closed, kept or given up, the model goes back to the end. A step with no such face has its numbers opened in the list.
- **A change that later steps cannot follow is kept.** Each later step that cannot be made again stays in the list, red, with why, and does nothing; it is tried again whenever the history is made again from before it, so it comes back by itself when what it needs is there again. It is said when it happens, with Undo as the way back. (Before, such a change was refused.)
- **A step can be taken out** with its cross, at the end or at an earlier step gone to. Only that step goes; later steps that worked on what it made fail as above. When there are such steps the cross says how many and has to be pressed again.

**A step changed again later is opened at the end (`in_2021` asked, `in_2022` approved; built, not yet run):** a step whose numbers, parts or formulas were changed after later steps were made (a number set at the end, a formula tied to it, a face of its body pulled) is not gone back to by its pencil: it is opened as it is now, at the end, and the change goes after the others. Gone back to, it stood without those changes and a change made there was undone by them when the later steps were made again. A step not changed since is gone back to as before.

**Undo takes the step off the list (`in_2023`; built):** Ctrl+Z at the end of the history takes the last command off the list, so the History shows it gone, not faded; Ctrl+Y puts it back; anything else that is done forgets what was undone, as everywhere. This changes rule 1 above: the faded rows after the cursor are only the steps after a step gone to from the list (its row, the bar), never what undo took off. At an earlier step gone to, Ctrl+Z and Ctrl+Y move the cursor as before. What was undone is not saved with the file.

## Suppress and reorder (`in_2704`, `in_2705`; both built 2026-12-13 and not yet run)
The owner approved two things this entry did not have and partly argued against (`in_2704`): "F3 okay we can do reposition rows, and supression, why dont we add a suppression icon, and reposition is done with dragging instead of an icon, probably specifically a right click and drag?" They are recorded in `dec_feature_history_rows`:
- **A step can be suppressed** (switched off and on again without being deleted) by an icon on its row, beside the pencil and the cross.
- **A step can be moved** to another place in the list by dragging its row with an ordinary drag (`in_2705`: "ordinary drag for reorder"; `in_2704` had thought of the right button).

**Suppress as built** (the detail is in `dec_feature_history_rows`): the step keeps its place and its numbers and carries a mark; the graph for the kernel leaves a marked step out, as it leaves out a step that could not be made. It is the command `suppressStep`, added at the end like `setStepParams`, so one undo takes it back and it is in the file. A row has four icons now (eye, pencil, suppress, bin) in the room of three. A suppressed step has no pencil until it is unsuppressed (the AI's choice).

**Reorder as built** (the detail is in `dec_feature_history_rows`): the order of the steps is the order of the scene's list of steps, which the graph for the kernel is built from; a row dragged to another place is one command, `moveSteps`, added at the end like `suppressStep`, so one undo takes it back and it is in the file. The list of commands is not put in another order. A step is moved only at the last step of the history (at an earlier step gone to, no row is dragged). A move that would put a step before what the model's own names say it needs is refused before it is made; anything else that then cannot be made stays in the list, red, with why, by the rule above.

What this changes here: rule 2's "It is **not** a rollback bar that shows the model with later steps suppressed" still holds for going to a step, which stays the cursor; but a single step can now be left out of the model while the steps after it are kept with their numbers. Later steps that cannot be made without it stay in the list, red, with why, and come back by themselves, by the rule above for a change that later steps cannot follow. A moved step is the first change to the order of the list other than an insert. **After review (2026-12-13, `dec_feature_history_rows`):** in a history that holds a move, rule 2's cursor is put only at a point at which the model was made of the rows down to the chosen one, in the list's order; where the model never stood so, it is said and the model stays as shown, and the pencil opens such a step at the last step. A change at an earlier step that a later move cannot follow, or that would come to stand before a step it was made after, is refused with why. A history with no move in it is as rule 2 says, unchanged. This is the AI's choice, not yet seen by the owner.

## A step's numbers typed in the list: the keyboard stays, Enter closes, the bar says where the model stands (`in_3017`; the AI's proposal, built on the owner's "I will take your recommendations"; not yet stated to the owner, not reviewed, no test run, not seen in a page)

Rows 9, 16 and 21 of `docs/reviews/modelling_session_2026-12-17.md`. The owner's rule (`in_3017`): Enter applies and puts the keyboard away; it does not go to the next input. Read through every number box: none goes on to the next input (Tab does).

- **The box keeps the keyboard when the list is built again** (`ui/panel.ts`): the box that has it is remembered (step, number, text, caret) and the rebuilt box gets them back. Before, the row flash rebuilt the list after 900 ms and the digits typed next made a new step (a "Move 45 mm X" for an angle).
- **Enter in the list's box applies once, closes the step's numbers and brings the model back to the end**, on a changed number, on the same number and on the same number written another way ("40.0"). Leaving the box by a click still applies and keeps the numbers open, so a second number of the step can be typed; Enter on the page then closes them (a new use of Enter in the controller, only with a step's numbers open and nothing else under way).
- **The rule above is kept:** a step's pencil shows the model as it was at that step. The bar now says so: "Shown as it was at this step. Enter or Esc brings the later steps back", also for an operation opened at an earlier step.
- **Open, for the owner:** for a step that has only a number box in the list (a Move followed by a sketch), the later bodies could stay in view while the number is typed. Not built: it would change the rule above (`docs/roadmap.md`, "Questions for the owner (`in_3017`)").
- Tests written, not run: `app/test/pencilnumber.test.ts`. The box and the keyboard can only be seen in a page.

## Rationale

The history is a list of commands with a cursor, and the scene at each point is kept, so moving to a step costs nothing and loses nothing; that is the kind of "move to different spots" that is safe to give now. A rollback that shows the model with later steps suppressed while keeping their numbers would need the later steps to be left out of the drawing, the picking and the sketches they used up, in every part of the program that reads the list of steps; the cursor gives the same look at an earlier state without that. **Suppress (`in_2704`):** the owner has since approved suppressing a single step, knowing it is large. The cost named above is real and is now to be paid for that one case: every part of the program that reads the list of steps has to leave a suppressed step out. It does not reopen the choice of the cursor for going to a step. Changing a step's numbers is what `setStepParams` already does (a push of a face makes it), so the pencil only gives it a place; keeping it to the last step avoids dropping steps by a change of a number.
