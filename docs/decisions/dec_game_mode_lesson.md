---
id: dec_game_mode_lesson
kind: decision
status: accepted
origin: human
human_input: in_2707
date: 2026-12-13
depends_on:
  - dec_game_mode_hold_space: the section teaches that entry's game mode (Space held, the keys that move the view, the arrows that look around); a change to how game mode is begun or which keys it has changes what the section says
alternative_to:
---
# The tutorial has a section on game mode, early, after the lessons on moving the view

**The owner's words (`in_2707`).** "Also we need to include a section in the beginning of the tutorial about how to use game mode. That section should be early after the world view manipulation lessons of drag, pan, zoom etc."

**Decided.**
- The tutorial (the Learn guide, `dec_learn_guide`) gets **a section on how to use game mode**.
- **It comes early: after the lessons on moving the view** (drag, pan, zoom and the like) and before the rest.

**Not said (the build's to choose and mark as the AI's):** the steps of the section and their words; what a person on a touch screen, a pen or a trackpad is shown, where game mode is begun differently or the keys are not there; whether the section is passed by doing each thing, as the other lessons are.

This answers `dec_game_mode_hold_space`, which had "a lesson for flying was not asked for". The Learn guide's own entry is still provisional and not reviewed as a whole; this section is the owner's and does not wait on that.

**Built (2026-12-13, third pass, `app/`; checked by reading and by the compile only, not seen in a page, no test run).**
- **Where:** a section of four steps, "Game mode" on the bar, fourth in the order: after Rotate the view, Pan the view and Zoom the view, before Choose a sketch plane (`app/src/interaction/guide/lessons.ts`, the sequence `game`). It is there for a mouse and for a trackpad. Like the view lessons before it, it stands on an empty model when the bar is dragged to it.
- **The steps, each passed by doing it:** (1) "Game mode: fly through the model": hold the Space bar down; (2) "Look around": move the mouse, or the arrow keys (a trackpad is told the arrow keys first, since many laptops switch the trackpad off while a key is down, `in_2696`); (3) "Fly with the keys": W forward, S back, A left, D right; (4) "End game mode": let Space go, with what the keys are outside game mode ("D is Fly right while game mode is on and Dimension while it is off", the Settings page's own sentence), the setting that changes hold to toggle (Settings, Keyboard, "Space (game mode)") and the sentence for a touch screen.
- **Read from the page, as the other lessons are:** game mode is the page's (as the ring is), so the page tells the guide when it is on; turning the view and flying are the intents the hands make there (`swivel`, `turn` with the eye, `walk`), counted in `app/src/interaction/guide/flight.ts` until they are more than a twitch (turning: `settings.learn.scrollPx` of the pointer, the arrow keys on the same scale; flying: `settings.learn.flySec`, 0.4 s). They are three facts (`game.on`, `looked`, `flew`), and four actions come from a change of them (`game.on`, `game.look`, `game.fly`, `game.flown`). The step on show is the one the facts call for, so Space let go half way begins again at Space.
- **The words and the pictures follow the person's settings:** Space set to Toggle says "Press the Space bar once" and "Press Space again"; the flying keys are named as they are set in Settings (a flying with no key is said to have none); the sentence about D is made from the keys, and is left out when no flying key is another action's. The pictures are key caps, in the colours of `app/src/shared/style.ts` like the other key pictures: the Space bar a long key held down under the others, which are pressed one after another. Over the model they stand under the middle of the view, clear of the crosshair.

**The AI's own choices, for the owner to see (not asked for in so many words):**
1. **What passes the section:** a flight in which the view was flown, ended (Space let go, or pressed again). Space tapped by accident does not pass it; a person who already flies with the keys and lets go never sees it. Looking around is asked for on the way but is not needed to pass.
2. **Looking and flying are counted afresh in each flight**: let Space go before the last step and the section begins again at "hold Space".
3. **A touch screen and a pen get no game mode steps.** Their guide is not written at all yet (`dec_learn_guide`), and game mode has no way in without a keyboard: the app offers nothing for it on a touch screen. The last step says so plainly: "Game mode needs a keyboard: on a touch screen the view is moved with the fingers only." Whether a touch screen should get a way to fly is the owner's to say; nothing was built for it.
4. **The last step carries four things in one tag** (how it ends, D, the Toggle setting, the touch screen), so it is the longest sentence of the guide. It can be split into more steps if it reads as too much.
5. **A key held down no longer counts as the hands being busy** (`app/src/learn.ts`): a tag waits for the hands to be still, and a held key repeats, so without this no tag could come while Space is held. This holds for every lesson, not only these.
6. **The undo and redo icon under a key picture is drawn only for Ctrl + Z and Ctrl + Y** (`app/src/ui/guidedemo.ts`): it used to be drawn under any key, so the "Press Esc" picture had an undo arrow under it, and Space would have had one.
7. The tests are written, not run: `app/test/guidegame.test.ts` (where the section stands, the steps the facts call for, what passes it, the words for hold and toggle and for keys set otherwise, the trackpad's arrows, the touch sentence).

**Not built:** a way to fly on a touch screen or with a pen (choice 3); a blue pulse on a real part (the steps point at keys, not at the page); the pictures of the keys do not show the mouse being moved in the "Look around" step, only Space and the arrow keys; `docs/hardware-checklist.md` still describes the old keys (as `dec_game_mode_hold_space` says).

## Rationale

The owner's own request. Game mode is a way of moving the view, so it belongs with the lessons that teach the others, and a person who meets Space by accident before being told what it does is thrown (the walkthrough of 2026-12-12 found exactly that with the old keys).
