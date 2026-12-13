---
id: dec_auto_constraint_toggles
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2693, in_2694, in_2705, in_2706
date: 2026-12-12
depends_on:
  - dec_hints_place_only: a snap only places and a constraint is offered, never made unasked; that is the default these toggles leave, and each toggle brings back for one kind what that entry took away
  - dec_settings_page: the toggles are rows of that page
alternative_to:
---
# Auto-constraint toggles in Settings, one per kind, all off by default

**Where it came from.** The owner's answers to questions 1 and 2 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md` kept every constraint an offer (`in_2691`, `dec_hints_place_only`). People who come from a program that makes them by itself expect that, so the owner asked (`in_2693`): "what if we put auto constraint toggles in settings for different constraining parameters? users could toggle them to behave like they expect? ... Otherwise the default can be the simple non auto locking system." The AI put it back as point 1 of five and the owner approved it (`in_2694`: "yes to all except 3 and 5").

**Decided.**
- Settings has a toggle for each kind of constraint. With a kind's toggle on, a snap or hint of that kind taken while drawing makes its constraint by itself.
- **All are off by default.** The default stays what `dec_hints_place_only` says: offered, never automatic.
- A first-setup answer may turn some on as a preset (`dec_first_setup_presets`); each stays an ordinary setting the person can change.
- **Two more toggles, Same height and Same position across, off by default (`in_2705`, `in_2706`).** These are the level and upright guides to another point, which the twelve built switches left out ("Not built", below). The AI asked whether they get switches (point 5 of the ten after `in_2704`); the owner asked back (`in_2705`: "5 isn't this actually a dimension type? dimension in x in y or absolute dimension?"), the AI explained, and he approved (`in_2706`: "yes add the two toggles"). Each is a kind of its own with its own row, off like the others; with it on, the guide taken while drawing or dragging makes its constraint by itself. With the twelve that is fourteen. Built on 2026-12-13 ("The two guides, built", below).

**The list of kinds** was not decided when this was written (the record held none; the hints `dec_hints_place_only` names are level, upright, parallel, square, on a line, on a circle, tangent, concentric, as long as, and the tie to the origin of question 2). It is now the twelve the AI built, below, which stand (`in_2705`, the note under Built), and the two the owner added (`in_2706`, above). **Not decided:** whether a tie to another body's edge is among them.

**The AI's reading, not reviewed:** the one switch that exists, `settings.sketch.hintConstraints` (all kinds at once, default false, no row in the page), is what these toggles divide by kind.

**Built (2026-12-13, by reading and the compiler only; no test or page check was run):**
- `settings.sketch.autoConstraints` (`app/src/shared/settings.ts`): one switch for each of twelve kinds, all off. The kinds are the AI's list, not reviewed: Fix to origin, Join corners (a corner dragged onto another), On line, Coincident with circle, At the middle, Concentric, Horizontal, Vertical, Parallel, Perpendicular, Tangent, Equal length. The one switch `hintConstraints` is no longer read by the app; it is kept as a way to set every kind at once (the tests use it).
- A section of the Settings page, "Constraints made automatically", with an On / Off row for each kind (`app/src/ui/settings.ts`); the choice is kept in the stored preferences under `cad.autoConstraints`, as the list of kinds that are on (`app/src/interaction/preferences.ts`; a stored plain yes is read as every kind on).
- With a kind on, its constraint is made at once in place of the offer: for a figure finished by a click (`clickWithTool`, `pointer.ts`), for one finished by a typed number (`commitFigure`, `modal.ts`: before, the old switch made only Concentric there), for a dragged corner and for a circle's rim dragged to touch another circle (`handles.ts`). A kind that is off stays the amber offer, also when others are on. A constraint made for a typed figure, and Fix to origin, that is refused stays an offer.
- Fix to origin is a kind of its own: with it on, a figure started exactly on the origin is fixed to it as its bubble would fix it (the old switch never made this one).

- **The AI's choices of the second pass stand (`in_2705`: "9 all fine").** The choices the AI made in the second pass where the owner's words left something open (`docs/reviews/migrant_walkthrough_2026-12-12_second_pass.md`, "Choices made by the AI") were put to the owner as a numbered list, C1 to C16, and point 9 of the ten points after `in_2704` asked about them. He took them as a whole. The numbered list was in the conversation and is not kept in the record, and the report lists more choices than sixteen, so the record cannot say line by line which of this entry's choices were among them. They are read here as standing, his to change: what this entry marks as the AI's own from that pass, "for the owner to review", is no longer waiting on a review, and any one of them can be put to him again where it matters. Not covered: anything chosen after that message, which stays the AI's, unreviewed. In this entry that is the list of twelve kinds and their names, the section's name and place, how the choice is kept, and Fix to origin as a kind of its own.

- After review (2026-12-13, by reading and the compiler only): a circle's rim dragged to where it touches another circle, touches a straight line or goes through a corner (`moveRim`, `handles.ts`) records that snap as every other drag does. With its kind on (Tangent; Coincident with circle for a corner) the constraint is made with the size, in the one step; with it off it is the amber offer when the drag ends. Before, only the touch of another circle was made, nothing was offered with the switch off, and the mark by the pointer showed for a line or a corner where nothing was made.

**The two guides, built (2026-12-13, `in_2706`; by reading and the compiler only, no test or page check was run):**
- `settings.sketch.autoConstraints` has `sameHeight` and `sameAcross`, both off. The Settings section "Constraints made automatically" has a row for each, "Same height" and "Same position across" (the names their bubbles and the constraints table have), after the twelve; the choice is kept in `cad.autoConstraints` with the others (`AUTO_KINDS`, `app/src/interaction/preferences.ts`).
- **Made in the step that placed the point, never as a step after it** (`guidesMade`, `app/src/interaction/control/guides.ts`; nothing is made in `controller.ts`, which still only finds the offer):
  - *A click* (`commitFigure`, `modal.ts`): when the click that finishes a figure leaves a corner of it exactly level or upright with a corner that was there before (the dashed guide put it there), the constraint goes into the figure's own command. The History has one step for the figure and its constraint, and one undo takes both back.
  - *A drag of a corner* (`settledWith`, `handles.ts`): the constraint goes into the drag's one batch with the move. Each move is made again from where the drag began, so a corner taken off the guide again leaves nothing behind. While the drag holds it, the constraint's icon is shown by the pointer, as for the other kinds set to make themselves.
- **Never over-constraining:** each constraint is first tried as its bubble would make it (`run`, every rule of a constraint). One that is already there, that the other constraints already make true, or that cannot be made without breaking others is left out without a word, and stays the amber offer it was. A kind that is off is the offer, also when the other is on.
- Tests written, not run: `app/test/guideconstraints.test.ts` (`[in_2706]`).
- **The AI's own choices here, for the owner (not reviewed):**
  - The one older switch `hintConstraints` and a stored plain yes (what that switch kept) do not turn the two on: they stood for the kinds before these. Without this, a browser that kept the old yes would have had both on without anyone choosing it.
  - No first-setup preset turns either on (`dec_first_setup_presets` lists what its sources say; none was looked up for these).
  - A figure finished by a typed number and Enter makes neither: no click put its far corners on a guide, and nothing is offered there either. Only the click that finishes a figure, and a dragged corner, make them (a dragged whole line or a circle's rim does not, as it is offered nothing there).
  - A guide's constraint that is refused says nothing (the other kinds say the first refusal): the guide is found by the app, not picked by the person, so a message would be about something they did not ask for; the offer stays.
  - The hints under the two rows: "A point put level with another point, on the dashed guide, stays level with it." and "A point put straight above or below another point, on the dashed guide, stays in line with it."
  - A figure made with its guide constraint is one command, while the twelve kinds made after a click are still commands of their own after the figure (as they were built); bringing those into the figure's command too was not asked for and is not done.

**Not built:**
- The level and upright guides to another point (Same height, Same position across) had no switch when the twelve were built. The owner has since approved a switch for each (`in_2706`) and they are built ("The two guides, built", above). What is left of them: a figure finished by a typed number makes neither (and is offered neither, as before); while a figure is being drawn no mark by the pointer says the guide's constraint will be made (the dashed guide shows as it always did, and the constraint's own mark shows once the click has made it); no first-setup preset turns either on.
- A tie between bodies (the mates a pulled face or a dragged body is offered) has no switch: whether it is among the kinds is not decided (above).
- The first-setup presets (`dec_first_setup_presets`) are their own piece, built the same day: a preset taken turns switches on; nothing in this build does.
- No test covers the twelve switches' effect kind by kind or the page's section; `app/test/guideconstraints.test.ts` covers the two guides and the stored text (written, not run).

## Rationale

The owner's rule is that the person knows best ("we don't know best, the user knows best", `in_2691`): the app does not make a constraint nobody chose, and it does not refuse one to a person who wants them made. A toggle per kind lets a person have the horizontal and vertical of their old program without the ties to other bodies that blocked a mate (`in_1328`).
