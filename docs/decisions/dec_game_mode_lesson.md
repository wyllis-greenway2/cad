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
- **The steps, each passed by doing it:** (1) "Game mode: fly through the model": hold the Space bar down; (2) "Look around": move the mouse, or the arrow keys (a trackpad is told the arrow keys first, since many laptops switch the trackpad off while a key is down, `in_2696`); (3) "Fly with the keys": W forward, S back, A left, D right; (4) "End game mode": let Space go. Where the rest is said was changed after review, see below.
- **Read from the page, as the other lessons are:** game mode is the page's (as the ring is), so the page tells the guide when it is on; turning the view and flying are the intents the hands make there (`swivel`, `turn` with the eye, `walk`), counted in `app/src/interaction/guide/flight.ts` until they are more than a twitch (turning: `settings.learn.scrollPx` of the pointer, the arrow keys on the same scale; flying: `settings.learn.flySec`, 0.4 s). (When each is counted was changed after review, see below.) They are three facts (`game.on`, `looked`, `flew`), and four actions come from a change of them (`game.on`, `game.look`, `game.fly`, `game.flown`). The step on show is the one the facts call for, so Space let go half way begins again at Space.
- **The words and the pictures follow the person's settings:** Space set to Toggle says "Press the Space bar once" and "Press Space again"; the flying keys are named as they are set in Settings (a flying with no key is said to have none); the sentence about D is made from the keys, and is left out when no flying key is another action's. The pictures are key caps, in the colours of `app/src/shared/style.ts` like the other key pictures: the Space bar a long key held down under the others, which are pressed one after another. Over the model they stand under the middle of the view, clear of the crosshair.

**Changed after review (2026-12-13, same pass; checked by reading and by the compile only, not seen in a page, no test run).** A reviewer found two defects by reading; both were real and both are fixed.
- **The last step was the one least likely to be read, and it carried the most.** It could only show while Space was still held after flying, about a second after flying counted, and letting Space go (what its first words ask) replaces it with "Got it" and passes the section. So how game mode ends, what D is outside it, the Hold or Toggle setting and the touch screen sentence were often never seen. Now what must be told stands on the steps that wait for the person: **step 1** (it stands until Space goes down) says how game mode begins and how it ends ("It ends when Space is let go"), that Settings, Keyboard, "Space (game mode)" can be set to Toggle (or to Hold, when it is set to Toggle), and "Game mode needs a keyboard: on a touch screen the view is moved with the fingers only."; **step 3** (it stands until the keys have flown the view) names the flying keys and adds "D is Fly right while game mode is on and Dimension while it is off."; **step 4** is only "Let Space go. Game mode ends, and the letter keys are the tools' again.", so nothing is lost when it goes at once or is never shown.
- **"Look around" was usually passed before it was shown.** Turning was counted from the moment Space went down, and a tag cannot come for about a second after that; a hand on the mouse turns the view in that second. Now **turning is counted only while "Look around" is on show, and flying only while "Fly with the keys" is** (the step says so in the lesson data, `counts`; `app/src/interaction/guide/flight.ts` counts nothing otherwise, and keeps no travel or time from before). So each of the two is read before it can be passed.
- **Taken back: "a person who already flies never sees it"** (choice 1 as first built). Since nothing is counted unless its step is on show, a flight made before the section comes, or with the guide off or paused, no longer passes it. Someone who already flies is shown the section once and goes through it in a few seconds (or puts it away with the x); in return nobody misses what D is outside game mode or where Hold and Toggle are set.

**The AI's own choices, for the owner to see (not asked for in so many words):**
1. **What passes the section:** a flight in which the view was flown while "Fly with the keys" was on show, ended (Space let go, or pressed again). Space tapped by accident does not pass it. Since the Fly step comes only after the Look step, looking around is now needed on the way. A person who already flies is shown the section too (after review, above); the other lessons of the guide are passed by doing the thing whether shown or not, so this section differs from them in that, on purpose.
2. **Looking and flying are counted afresh in each flight**: let Space go before the last step and the section begins again at "hold Space".
3. **A touch screen and a pen get no game mode steps.** Their guide is not written at all yet (`dec_learn_guide`), and game mode has no way in without a keyboard: the app offers nothing for it on a touch screen. The last step says so plainly: "Game mode needs a keyboard: on a touch screen the view is moved with the fingers only." Whether a touch screen should get a way to fly is the owner's to say; nothing was built for it.
4. **The first step is now the long one** (after review): how game mode begins and ends, the Hold or Toggle setting and the touch screen sentence, five sentences in one tag. It is the step a person has all the time they want to read. If it reads as too much, the setting and the touch screen sentence are the ones to drop or to move to a step of their own; that is the owner's to say.
5. **A key held down no longer counts as the hands being busy** (`app/src/learn.ts`): a tag waits for the hands to be still, and a held key repeats, so without this no tag could come while Space is held. This holds for every lesson, not only these.
6. **The undo and redo icon under a key picture is drawn only for Ctrl + Z and Ctrl + Y** (`app/src/ui/guidedemo.ts`): it used to be drawn under any key, so the "Press Esc" picture had an undo arrow under it, and Space would have had one.
7. The tests are written, not run: `app/test/guidegame.test.ts` (where the section stands, the steps the facts call for, what passes it, the words for hold and toggle and for keys set otherwise, the trackpad's arrows, the touch sentence; after review: nothing counted while no step asks for it, which step counts what, and that what must be told is on steps 1 and 3 and not on the last). They check the rules, not the timing of the tags in a page: that needs a page check, which only the owner can ask for.

**Not built:** a way to fly on a touch screen or with a pen (choice 3); a blue pulse on a real part (the steps point at keys, not at the page); the pictures of the keys do not show the mouse being moved in the "Look around" step, only Space and the arrow keys; `docs/hardware-checklist.md` still describes the old keys (as `dec_game_mode_hold_space` says).

## Rationale

The owner's own request. Game mode is a way of moving the view, so it belongs with the lessons that teach the others, and a person who meets Space by accident before being told what it does is thrown (the walkthrough of 2026-12-12 found exactly that with the old keys).

**Update (`in_2766`, the AI's choices for the owner):** the first step, Game mode, now waits for a hold, not the first touch of Space: it passes when Space has been down `settings.learn.holdMs` (700 ms) (`game.held`), or at once when Space is set to Toggle. A tap starts game mode and ends it at once, which used to pass the step. A Space let go before that, while the step is on show, makes the tag say "Hold Down: keep the Space bar pressed" and draws its Space bar red for 1.8 s. The words of the first step say "Press and HOLD the Space bar, and keep it held down (a tap is not enough)". The picture of the Look around step is a crosshair with a pointer sweeping across it (the mouse, or a finger on the trackpad), with Space held under it; the words say so for a mouse and for a trackpad, and keep the arrow keys as the other way.

**Update (`in_3119`, the AI's choice for the owner):** a flight made while a step of this section is on show ends back at the view it took off from, so the lessons after it are not left looking away from the model. Game mode outside the section keeps the view where the flight ends.
