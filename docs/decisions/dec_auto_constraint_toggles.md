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

**Not built yet (2026-12-12): all of it.**

## Rationale

The owner's rule is that the person knows best ("we don't know best, the user knows best", `in_2691`): the app does not make a constraint nobody chose, and it does not refuse one to a person who wants them made. A toggle per kind lets a person have the horizontal and vertical of their old program without the ties to other bodies that blocked a mate (`in_1328`).
