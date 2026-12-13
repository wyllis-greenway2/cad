---
id: dec_named_parameters
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_612, in_613, in_623, in_2691, in_2696, in_2698
date: 2026-11-16
depends_on:
  - dec_model_panel: the parameters are a tab of that panel
  - dec_history_navigation: a step's numbers are changed in its pencil; a number can now be a formula there
  - dec_modifications_are_steps: a change of a parameter is a command added at the end, undone like the rest; the steps are not rewritten except by their tied numbers
  - prin_variable_over_hardcoded: this is the user-facing form of the same idea (a number with a name)
---
# Named parameters and formulas

**What the human asked (`in_612`, `in_613`, `in_623`):** named dimensions and formulas, in the unified model view, fourth of the agreed order.

**What is built, and the choices that were mine**
1. **A parameter** is a name and a formula text (`wall`, `4`, `wall * 2 + 1`). Names are words of letters, digits and `_` (not starting with a digit; not a function or `pi`). Formulas: numbers, `+ - * / ^`, brackets, a minus, the names of other parameters, `pi`, and `sqrt abs min max round floor ceil sin cos tan` (angles in degrees). Millimetres only; no units in formulas.
2. **Saved in the scene** (`Scene.parameters`, in the file). The commands `setParameter`, `removeParameter` and `linkParam` (`operation/paramscene.ts`; the formulas are in `operation/parameters.ts`, a small parser of mine with no library).
3. **A step's number can be tied to a formula** (`Step.links`: key → formula; `params[key]` holds the value now, so everything that reads steps is unchanged). Changing a parameter makes every tied number again; the model is made again from there. One undo takes the change of the parameter and its effects back.
4. **Where it is done:** the **Parameters** tab of the Model panel (a row for each parameter: its value, its formula to edit, a cross, how many numbers are tied to it; a line to add one), and the **pencil of a step** in Steps: a field takes a number or a formula; a formula ties it, a plain number lets it go.
5. **Refusals, nothing changes:** a bad name, a mistake in a formula, a name nobody gave, a circle of formulas; taking away a parameter that another formula or a step uses (the message names who).
6. **A number typed over a tied one lets it go** (`setStepParams`, so a pull of a face that changes the same number does too).
7. Like step numbers, parameters are changed only at the last step of the history (`dec_history_navigation`).

**Not done (later, each needing its own approval):** units in formulas (inches, degrees as a unit: a formula is millimetres and degrees; a unit after a plain number is read, `dec_typed_numbers_are_read`); parameters for the bubbles while drawing (a figure's sizes as it is drawn); tying numbers of a repeat, a hollow's wall by drawing or the face push handles (a push / pull, also by a typed number); importing parameters; a parameter used before it exists in an earlier step (all steps see the current values); the other filters of the Model panel (Constraints).

**The pencil of a step that is an operation (`in_2634`, `history-parameters-cannot-drive-steps`).** For a step opened again as an operation (an extrusion's depth, a fillet or chamfer's size, a hollow's wall, a move's amount) a letter or `=` typed begins a name or a formula, shown as text in the number's place; Enter ties the step's number to it (`linkParam`) after making it as a typed number is made. A name nobody gave says so and the box stays open. The keys go to the box, not to the keymap or game mode, while such an operation is open.

**Names and formulas in a new operation's number and in a sketch's dimensions (`in_2691`; question 12 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`, "12 a"; `in_2696`, `in_2698`).** A parameter's name typed into a new Extrude was dropped with no word, and W or A typed into a new Hollow began game mode and lost the operation (`f360-param-name-in-new-operation`). The owner chose a: a name or a formula is taken in a new operation's number and in a sketch's dimensions, the letters going to the open box. This moved "parameters for sketch dimensions" out of the Not done list above (the bubbles while drawing were not spoken of and stay there). The owner held it until game mode was talked through ("12 a but we need to talk about how to work with game mode etc, lets talk about this one"); that talk ended in `dec_game_mode_hold_space`: game mode is on only while Space is held, Space does nothing while a number or name box is open, and typing always goes to an open box.

**Built (2026-12-13, `app/`; checked by reading and by the compile only, not yet tried in a browser):**
1. **A new operation's number.** In a new Extrude, Fillet or Chamfer, Hollow or Move of a body (opened by its key, the ring or a typed digit; not the arrow that only shows for a selection), a letter or `=` in the empty box begins a name or a formula, by the keys or typed straight into the box. Enter makes the step as the number would, then ties it (`linkParam`, a second command: Ctrl+Z takes the tie back first, then the step). Figures extruded together, or several bodies moved together, are each tied. A name nobody gave or a mistake in the formula is said and the operation stays open with the name in its box.
2. **Where a new step cannot follow a formula it is refused before anything is made**, in words, and the operation stays open: a fillet or chamfer above the most its edges can take (the step would be held at the limit), a size of 0 or less for a fillet or chamfer (a minus is no chamfer here: the button on the bubble chooses it), a move along a turned mover or with numbers for several arrows (the step is a vector), and any number that is measured from elsewhere and is not the step's own. A name typed for a move is the step's own amount along the arrow.
3. **A sketch dimension.** `Relation.link` (a formula; `value` holds its value now) and the command `linkRelation` (`operation/paramscene.ts`). In the box of a dimension's bubble a name or a formula in place of the number ties the dimension and locks it at the formula's value; typed for the measure of what is selected, the dimension is made and tied in one command. A length is millimetres and an angle degrees, as the parameters are. Changing a parameter makes every tied dimension again with the steps' numbers, in the same command; the sketch is solved again, and a change the sketch's other constraints or a step cannot take is refused as any other is. A parameter change that would make a tied dimension 0 or less (an angle 360 or more) is refused in words; a parameter a dimension uses is not taken away. A number typed over a tied dimension, its lock clicked, a pull that sets it or a scale that changes it lets it go (`setRelationValue`), as point 6 says of a step. The bubble's title says what it follows, its box opens with the formula, and the Parameters list counts the dimensions with the steps' numbers.
4. **The file.** A relation may carry `"link": "<formula>"` beside its `value`; nothing else changed and the version is the same. A file made before has none and reads as before; an older build that reads a newer file keeps the number and does not follow the parameter.
5. **Letters go to an open operation's box.** While an operation with a number box is open (not the arrow that shows by itself, a mirror, a loft or a sweep, a repeat), a letter is typed into the box whether or not a number has begun: a name where point 1 takes one, a unit after a length, and otherwise it is refused in words and the operation stays. The tools' letters and X Y Z do nothing until the operation is applied or put away (Esc), and Space begins no game mode meanwhile.

**Not built, and what each needs:**
- A name in a sketch dimension typed by the keys with the part selected (the number typed after selecting a line, or after Dimension): that number begins on a digit, and a letter there is still a tool's key. It needs the owner's word on which key begins a name with no box open (`=`, or any letter while Dimension waits).
- A name for the sizes of a figure while it is drawn, a push / pull, a turn, a scale, a revolve, an offset: not asked (the Not done list).
- A parameter's name on a phone: the number boxes ask for the number keyboard, which has no letters. It needs a decision on the keyboard a number box asks for.
- Units inside a formula (`wall + 1in`), and `^` or a space typed by the keys into an operation's formula (they can be typed in the box itself).
- A tied step or dimension is not marked in the History row or on the bubble beyond its title (`dec_detailed_display` has the History rows).
- No test was written and nothing was run; a page check of each of the five points is the owner's to ask for.

## Rationale

The kernel graph already took `$name` parameters, but nothing above it did; the least change that gives the human named numbers is to keep every step's `params` as the value in use and add the formula beside it, so no drawing, picking or compile code had to learn about formulas. The formula parser is small enough to read and test in full, and avoids running arbitrary code (no `eval`). Tied numbers are made again inside the command, so replay, undo, save and the snapshots of the history give the same model with no extra rules.
