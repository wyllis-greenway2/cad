---
id: dec_game_mode_hold_space
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2691, in_2696, in_2697, in_2698
date: 2026-12-12
depends_on:
  - dec_flying_camera_and_touch_aids: the game mode itself (walking by keys, the pointer held at the middle turning the view) is that entry's; this one changes only how it is begun and ended and which keys do what
  - dec_camera_firstrun_2026_12_12: the arrow keys turning the view outside game mode (`in_2672`) are what is eased here and what looks around while flying
alternative_to:
---
# Game mode is on while Space is held; the arrow keys are eased

**Where it came from.** The walkthrough of 2026-12-12 found that one tap of S, D or Space threw the camera off (`f360-game-keys-s-d`, `sw-space-throws-model-out-of-view`), that a parameter's name could not be typed because W and A began game mode (`f360-param-name-in-new-operation`), and that nothing fixed to the window (the History, the "..." menu, the bottom bar, the Reset camera offer) can be clicked while the pointer is held at the middle. Questions 12, 22 and 23 of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md` were left open by the owner's first answer (`in_2691`: "Perhaps we should have Space enter and exit game mode, dont we have a conflict with WASD keys being needed for other things normal cad users want?"; "we should have key bindings for things that will need to be clicked in game mode ... we need to think about this further"). The form below is the owner's own proposal (`in_2696`: "space bar down enters game mode, holding it down stays in game mode, space bar up ends game mode"), put back by the AI as points to confirm and approved (`in_2698`: "1 yes, 2 yes ...").

**Decided.**
1. **Hold Space to fly; let it go for normal.** Game mode is on while Space is down. With Space up the pointer is free, the window's buttons can be clicked and the letter keys are free for the tools and for typing. That is the answer to question 23: no key bindings for the History, the "..." menu or the bottom bar were decided, letting Space go reaches them.
2. **W A S D move the view while flying, and can be rebound** (in Settings, Keyboard, as the other keys are). They no longer begin game mode (this changes `in_300`, `in_469` and `in_2639`; `dec_flying_camera_and_touch_aids` item 1, `dec_game_menu_in_space`, `dec_sketch_keys_and_fields`).
3. **The arrow keys look around while flying.** The owner's worry was a trackpad, where the system cuts the trackpad off while keys are typed, so the view cannot be turned as with a mouse while walking with W A S D (`in_2696`); the arrows turn it.
4. **A Settings choice of hold or toggle** (toggle: Space switches flying on, Space again switches it off). Hold is the form the owner described; the record does not say in so many words which of the two the choice starts on.
5. **No Alt rule.** An earlier proposal (Space only to enter and leave, Alt held for normal behaviour; point 3 of the list answered by `in_2694`) was not approved and is dropped.
6. **Space does nothing while a number or name box is open, and flying ends when the window loses focus** (as the approved point is written in the "Settled afterwards" table of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`). **Typing always goes to an open box**: that is what lets a parameter's name and a unit's letters be typed (`dec_named_parameters`, `dec_typed_numbers_are_read`).
7. **The arrow keys are eased and smooth** (`in_2697`: "the pan is really not smooth with arrow keys already"; approved `in_2698`, point 2): orbiting outside game mode, looking around inside it.

**Not decided (do not build on a guess):**
- Whether D, now free outside game mode, becomes the key of the dimension tool (asked in `in_2693`, not answered), and what else the freed letters do.
- Whether another group of four keys replaces W A S D by default (raised in `in_2691` and `in_2692`; what was approved is W A S D, rebindable).
- Whether the arrow keys orbiting the view stays at all: with the yes to point 2 the owner asked "what is the deal with the arrow key orbit at all? is that something to make people feel familiar with other cad programs?" (`in_2698`). It is as it was (`in_2672`) until the owner says otherwise.
- How the menu in game mode (`dec_game_menu_in_space`, provisional) is to work while Space is held; it was not spoken of.
- Option a of question 22 (Esc puts the camera back, Reset camera offered on an empty model) was not taken; whether Esc ends a toggled flight was not said.

**Built (2026-12-13, `app/`; checked by reading and by the compile only, not yet tried in a browser):**
- Points 1 and 4: `settings.input.spaceFly`, "hold" by default (the AI's choice of default, the record does not say which), "toggle" as it was; the choice is in Settings, Keyboard ("Space (game mode)"), kept as `cad.spaceFly`. Game mode is begun and ended in one place, `platform/dom-input.ts`, which holds the pointer and tells the recogniser by a `game` record (`shared/input.ts`), so the two cannot disagree.
- Point 2: no letter begins game mode. The four flying keys are actions of the keymap (`flyForward`, `flyBack`, `flyLeft`, `flyRight`: W, S, A, D), listed under "Game mode" in Settings, Keyboard and set like the others; outside game mode they do nothing. A key that an action has is one action's only, as for every key: W set on a tool is taken from the flying.
- Points 3 and 7: the arrow keys are read as held keys at each tick and eased over `settings.input.flyEaseSec` at `settings.input.arrowTurnRadPerSec` (1 radian a second, the AI's number: a tap of about 80 ms turns the 0.08 rad that one press did). In game mode they turn the eye in place (`Intent turn`, `doTurn` in `control/viewing.ts`) and step nothing; outside it they orbit as before, only when nothing has the arrows for itself (an operation, a tool, a list, the ring).
- Point 6: Space begins no game mode while a number or a formula is being typed by the keys (the predicates the letters already used, `typingNumber`, `typingFormula`) or while a box of the page has the focus; it always ends one that is on. Flying ends when the window loses focus and when the hold on the pointer is lost. A key let go is seen wherever it is let go (in a box, under the Settings page or a question), so Space let go always ends a held flight.

**Mended after review (2026-12-13, by reading and the compile only):** the window losing focus tells Space let go as well as the arrows (a drag panned ever after); a lost hold on the pointer tells Esc on again, so an open ring ends with it (`in_542`); a run of `turn`, `walk`, `swivel` is kept in the last-things-done record as the last of each. **For the owner to see (the AI's own, not asked for):** a held flight that ends with the view not moved at all (a tap of Space) puts back the straight view it put away, so a tap changes nothing; with "toggle" it is as it was. Space and a drag in a straight view still turns the view (below).

**Follows from holding, and is for the owner to see:** with "hold", Space and a drag no longer pans (`dec_interaction_spec`, "Space + drag pan"): Space down is game mode, and a press then is a click at the crosshair. The other ways to pan are as they were, and with "toggle" Space and a drag pans as before.

**Not built:**
- Nothing in the Learn guide: no lesson of it teaches W A S D, Space or the arrow keys, so there were no words to bring up to date; a lesson for flying was not asked for.
- `docs/hardware-checklist.md` items 8 and 12 still describe the old keys (Space or W A S D beginning it; W A S D refused as bindings).
- The tests of the old form (`app/test/fly.test.ts`, `gamemenu.test.ts`, one line of `preferences.test.ts`) are out of date and were not touched; no test of the new form was written.
- Whether a letter typed while flying with a number already typed goes to the number or flies: as before, it flies (the letters go to the number only outside game mode).

## Rationale

A mode that begins on a letter takes that letter from everything else: a CAD user's S and D, a parameter's name, a unit. A mode that is on only while one key is held has no way to be entered by accident and none to be stuck in, and letting the key go gives back the pointer, so the things fixed to the window need no keys of their own. Hold or toggle is a setting because a long flight with a thumb held down tires, and the arrows stand in for the mouse where a trackpad cannot be used while keys are down.
