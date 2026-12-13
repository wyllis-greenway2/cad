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
- **Two more toggles, Same height and Same position across, off by default (`in_2705`, `in_2706`).** These are the level and upright guides to another point, which the twelve built switches left out ("Not built", below). The AI asked whether they get switches (point 5 of the ten after `in_2704`); the owner asked back (`in_2705`: "5 isn't this actually a dimension type? dimension in x in y or absolute dimension?"), the AI explained, and he approved (`in_2706`: "yes add the two toggles"). Each is a kind of its own with its own row, off like the others; with it on, the guide taken while drawing or dragging makes its constraint by itself. With the twelve that is fourteen. Not built when this was recorded.

**The list of kinds** was not decided when this was written (the record held none; the hints `dec_hints_place_only` names are level, upright, parallel, square, on a line, on a circle, tangent, concentric, as long as, and the tie to the origin of question 2). It is now the twelve the AI built, below, which stand (`in_2705`, the note under Built), and the two the owner added (`in_2706`, above). **Not decided:** whether a tie to another body's edge is among them.

**The AI's reading, not reviewed:** the one switch that exists, `settings.sketch.hintConstraints` (all kinds at once, default false, no row in the page), is what these toggles divide by kind.

**Built (2026-12-13, by reading and the compiler only; no test or page check was run):**
- `settings.sketch.autoConstraints` (`app/src/shared/settings.ts`): one switch for each of twelve kinds, all off. The kinds are the AI's list, not reviewed: Fix to origin, Join corners (a corner dragged onto another), On line, Coincident with circle, At the middle, Concentric, Horizontal, Vertical, Parallel, Perpendicular, Tangent, Equal length. The one switch `hintConstraints` is no longer read by the app; it is kept as a way to set every kind at once (the tests use it).
- A section of the Settings page, "Constraints made automatically", with an On / Off row for each kind (`app/src/ui/settings.ts`); the choice is kept in the stored preferences under `cad.autoConstraints`, as the list of kinds that are on (`app/src/interaction/preferences.ts`; a stored plain yes is read as every kind on).
- With a kind on, its constraint is made at once in place of the offer: for a figure finished by a click (`clickWithTool`, `pointer.ts`), for one finished by a typed number (`commitFigure`, `modal.ts`: before, the old switch made only Concentric there), for a dragged corner and for a circle's rim dragged to touch another circle (`handles.ts`). A kind that is off stays the amber offer, also when others are on. A constraint made for a typed figure, and Fix to origin, that is refused stays an offer.
- Fix to origin is a kind of its own: with it on, a figure started exactly on the origin is fixed to it as its bubble would fix it (the old switch never made this one).

- **The AI's choices of the second pass stand (`in_2705`: "9 all fine").** The choices the AI made in the second pass where the owner's words left something open (`docs/reviews/migrant_walkthrough_2026-12-12_second_pass.md`, "Choices made by the AI") were put to the owner as a numbered list, C1 to C16, and point 9 of the ten points after `in_2704` asked about them. He took them as a whole. The numbered list was in the conversation and is not kept in the record, and the report lists more choices than sixteen, so the record cannot say line by line which of this entry's choices were among them. They are read here as standing, his to change: what this entry marks as the AI's own from that pass, "for the owner to review", is no longer waiting on a review, and any one of them can be put to him again where it matters. Not covered: anything chosen after that message, which stays the AI's, unreviewed. In this entry that is the list of twelve kinds and their names, the section's name and place, how the choice is kept, and Fix to origin as a kind of its own.

- After review (2026-12-13, by reading and the compiler only): a circle's rim dragged to where it touches another circle, touches a straight line or goes through a corner (`moveRim`, `handles.ts`) records that snap as every other drag does. With its kind on (Tangent; Coincident with circle for a corner) the constraint is made with the size, in the one step; with it off it is the amber offer when the drag ends. Before, only the touch of another circle was made, nothing was offered with the switch off, and the mark by the pointer showed for a line or a corner where nothing was made.

**Not built:**
- The level and upright guides to another point (Same height, Same position across) had no switch when the twelve were built: they are found after the click or the drag (`controller.ts`, `guideSnaps`), and making them there would be a second step of the history. **The owner has since approved a switch for each (`in_2706`, in Decided above); the two were not built when this was recorded**, and how the second step is avoided is the build's to solve.
- A tie between bodies (the mates a pulled face or a dragged body is offered) has no switch: whether it is among the kinds is not decided (above).
- The first-setup presets (`dec_first_setup_presets`) are their own piece, built the same day: a preset taken turns switches on; nothing in this build does.
- No test covers the switches, the stored text or the page's section; none was written (tests are written when asked for).

## Rationale

The owner's rule is that the person knows best ("we don't know best, the user knows best", `in_2691`): the app does not make a constraint nobody chose, and it does not refuse one to a person who wants them made. A toggle per kind lets a person have the horizontal and vertical of their old program without the ties to other bodies that blocked a mate (`in_1328`).
