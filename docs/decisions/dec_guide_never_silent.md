---
id: dec_guide_never_silent
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3020, in_3028, in_3029, in_3033, in_3045, in_3488
date: 2026-12-17
depends_on:
  - dec_learn_guide: the notice is taken by the guide's `learn.ts` when `pick` finds no step; a change to how steps are picked changes when it is needed
alternative_to:
---
# While the tutorial runs it always says something

The owner's aim (`in_3020`): while the tutorial is running, lessons are left and it is not paused, it always shows a prompt, never goes silent, always recovers. The adversarial session (`docs/reviews/tutorial_adversarial_2026-12-17.md`) found nearly every silence came from one gap: `pick` finds no step that fits the page, or the step that fits points at a part that is not on the screen.

Built (`in_3028`): `interaction/guide/notice.ts` says what is wrong and the way back, from the facts only, when no step has fitted for `settings.learn.noticeMs` (1.2 s, so the gap between two steps and a model still being made do not flash it): a tool or menu in the way (Esc), the part the next step points at is out of sight (turn, move or zoom the view), the solid the next lessons stand on is gone (Redo brings it back, or make one), Redo with nothing to redo (undo first), a list open that the lesson does not use, a solid already there when the lesson makes one, and last, take back a step or drag the bar's mark. The x on a notice puts it away for a while only and never marks a lesson put away. Also: `op.applied` only when the open pull became a step (an undo or Esc of it is not an apply), Undo and Redo are learned only when they took a step back or brought one back, the Redo step needs something to redo, the Sketches step also stands on the Bodies tab. The ⋯ button on a narrow page with the History list open froze the page (`slot.closeTop` asked again and again while a window left only at the next picture); `slot.closeAll` closes each window once.

Also (`in_3029`): a cylinder's wall pulled sets its circle's radius and adds no Push / pull step, so the diameter lesson never saw `face.pulled`; the facts now count the size commands of the history (`sizes`) and a rise outside a sketch, on a body, is `face.pulled`. The "turn the view into 3D" step (`view3d`) is no longer asked in an open sketch (the view stays flat there; Exit sketch is offered).

Also (`in_3033`): the face lessons tell a flat face from a round wall and from a cone or a fillet (`pick.flat`, `pick.side`, `read.ts`): "Pick the top" is done by a flat face (`face.flat`), the ring and the pencil steps need one, so a picked chamfer cone or the whole body no longer ends in "Put this away first" and back; "Pick the side" is asked while no round wall is picked, and "Change the diameter" only for a wall (a flat face's arrow says "That pulls the top", `notice.ts`). On a phone the lesson's line is never folded away (`lesson` on the notice), a refusing message ("Nothing more to undo") holds it for 4 s only, the touch Undo and Redo steps stand when the keypad is folded behind the +, and Undo and Redo are really learned only when they took a step back or brought one back (the tap in `learn.ts`; the earlier edit of `in_3028` had not applied).

Also (`in_3045`): the trackpad's later lessons say two-finger click and press and drag; the eye's steps draw the eye (not the pencil); the pen's pan is Alt + Shift and drag (Space held is game mode); a ring on the page counts as open for the guide even if the page's own flag says shut (`learn.ts`, seen after fast right clicks with a pen); "Draw a circle" needs an open sketch, else a notice says there is no plane to draw on; a flat tap on a flying key says to hold it (`tapUntil`); an off-screen origin with nothing drawn says to press the Z key or button; the notice for a part out of sight names the fit key; the solid lesson is known when a solid stands (`satisfied`), so it no longer holds back the rest; the "turn the view into 3D" step of the face sketch is removed (the view is locked flat in a new face sketch, a seen fact: elevation does not change), "Leave the sketch" stands on its own.

Not done: nothing known is left from the review; the diameter pull after a storm of undo and redo was not seen again (its cause, the missing `face.pulled`, is mended); only a fresh adversarial run can say what else there is.

**The person can put a line away (`in_3488`).** The lesson's line has the ✕ every message has. It then stands behind the message button, and the next step's words show by themselves (`dec_bar_overflow`). This is the person's act, not a silence of the tutorial.

## Rationale

A tutorial that goes quiet leaves a newcomer with nothing to go on, and the lessons that follow it never come. One last word for every state is less work to keep right than a step for each way a person can leave the course.
