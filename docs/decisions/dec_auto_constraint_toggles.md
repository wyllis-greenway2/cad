---
id: dec_auto_constraint_toggles
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2693, in_2694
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

**Not decided:** the list of kinds (the record does not hold one; the hints `dec_hints_place_only` names are level, upright, parallel, square, on a line, on a circle, tangent, concentric, as long as, and the tie to the origin of question 2); whether a tie to another body's edge is among them.

**The AI's reading, not reviewed:** the one switch that exists, `settings.sketch.hintConstraints` (all kinds at once, default false, no row in the page), is what these toggles divide by kind.

**Built (2026-12-13, by reading and the compiler only; no test or page check was run):**
- `settings.sketch.autoConstraints` (`app/src/shared/settings.ts`): one switch for each of twelve kinds, all off. The kinds are the AI's list, not reviewed: Fix to origin, Join corners (a corner dragged onto another), On line, Coincident with circle, At the middle, Concentric, Horizontal, Vertical, Parallel, Perpendicular, Tangent, Equal length. The one switch `hintConstraints` is no longer read by the app; it is kept as a way to set every kind at once (the tests use it).
- A section of the Settings page, "Constraints made automatically", with an On / Off row for each kind (`app/src/ui/settings.ts`); the choice is kept in the stored preferences under `cad.autoConstraints`, as the list of kinds that are on (`app/src/interaction/preferences.ts`; a stored plain yes is read as every kind on).
- With a kind on, its constraint is made at once in place of the offer: for a figure finished by a click (`clickWithTool`, `pointer.ts`), for one finished by a typed number (`commitFigure`, `modal.ts`: before, the old switch made only Concentric there), for a dragged corner and for a circle's rim dragged to touch another circle (`handles.ts`). A kind that is off stays the amber offer, also when others are on. A constraint made for a typed figure, and Fix to origin, that is refused stays an offer.
- Fix to origin is a kind of its own: with it on, a figure started exactly on the origin is fixed to it as its bubble would fix it (the old switch never made this one).

- After review (2026-12-13, by reading and the compiler only): a circle's rim dragged to where it touches another circle, touches a straight line or goes through a corner (`moveRim`, `handles.ts`) records that snap as every other drag does. With its kind on (Tangent; Coincident with circle for a corner) the constraint is made with the size, in the one step; with it off it is the amber offer when the drag ends. Before, only the touch of another circle was made, nothing was offered with the switch off, and the mark by the pointer showed for a line or a corner where nothing was made.

**Not built:**
- The level and upright guides to another point (Same height, Same position across) have no switch (whether they belong in the list is a question for the owner, not asked yet): they are found after the click or the drag (`controller.ts`, `guideSnaps`), and making them there would be a second step of the history; they stay offers.
- A tie between bodies (the mates a pulled face or a dragged body is offered) has no switch: whether it is among the kinds is not decided (above).
- The first-setup presets (`dec_first_setup_presets`) are their own piece; nothing here turns a switch on.
- No test covers the switches, the stored text or the page's section; none was written (tests are written when asked for).

## Rationale

The owner's rule is that the person knows best ("we don't know best, the user knows best", `in_2691`): the app does not make a constraint nobody chose, and it does not refuse one to a person who wants them made. A toggle per kind lets a person have the horizontal and vertical of their old program without the ties to other bodies that blocked a mate (`in_1328`).
