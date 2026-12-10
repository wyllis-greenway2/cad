---
id: dec_work_limits_hold
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2467, in_2468, in_2469
date: 2026-12-10
depends_on:
  - dec_arrow_ghost: the working notice is the one it describes; this adds a Cancel button to it
  - dec_drag_preview_without_kernel: the picture of a held value is the kernel's own answer for it, as while dragging
  - dec_tool_preview: a fast operation's drag is drawn by the tool preview; only its release makes the step
---
# Nothing waits for ever; the working notice can be cancelled; heavy operations apply when the tool is dropped

**Asked (`in_2467`):** no process may go on for ever (long is fine); a cancel button on the working notice; and operations that start too soon (hollow, the moment the arrow is let go) should keep showing their preview until the tool is dropped. **Approved to build in that order (`in_2468`); provisional until the human has tried it.**

## 1. Nothing can be left waiting for ever, and there are no new time limits (`in_2469`)
The human does not want an arbitrary clock; the guard is that a wait always has a way to end, and the person can end it.
- **A dead thread is not waited for:** when the kernel's thread reports an error, the job it had is answered as an error ("the kernel's thread failed: ...") and a new thread is started.
- **A start that hangs** (a thread that never says it is ready) has no timer; **Cancel replaces the thread** and drops what waits.
- The limits that were already there stay as they were (a kernel job 60 s, a project made again 10 min, a wheel's sections 60 s; `in_255`): they are not new and not raised or added to. Whether they too should go is the human's to say.
- The work ahead of a played motion is bounded by its own distance and stops with the play; the loops end when their pairs or chain are used up.

## 2. Cancel on the working notice
The working notice has a **Cancel** button once it has been up for 3 seconds (a quick operation never shows it; this only decides when the button appears, nothing is stopped by it). It does what Esc does (the open operation takes back what it made, a model made in parts stops) and also **stops the kernel's job and what waits for it** (the thread is replaced). What was drawn before stays drawn. A cancelled question is not asked again for a few seconds (so the picture does not start the same work again while the operation is being taken back).

## 3. When a drag applies
One table, `isHeld` in `interaction/operations.ts`:
- **Held** (the heavy ones: **hollow, a fillet or chamfer (edge), a revolve**): letting go of the arrow only sets the value. The picture of that value stays (the kernel's answer for it, as when typed), and the step is made when the operation is applied: Enter, the check on the tool chip, a press outside it, or another tool (`commitOp`, as for a typed number). Esc gives it up with nothing made.
- **Applied on release** (the fast ones: a push or pull of a face, an extrude, a move, turn and scale, an offset plane, an offset): as before, the step is made when the arrow is let go and the operation stays open for another pull.
- An operation is moved between the two groups by editing the table; the answer's time on the human's models is what decides (`in_2467`).

## Rationale
A person looks at the result of a heavy operation before accepting it, and letting go of the arrow to look is not accepting. Applying at once started the slow step (hollow took seconds, the fillet of `model_88` did not come back) while the person was still adjusting, and a refusal then undid what they were looking at. Held operations spend kernel time only on the picture of a value, and the step once. Nothing is held for ever: a wait that cannot end is the one thing the person cannot do anything about, so it has a way to end, and a Cancel. (`in_2469`: no arbitrary time limit is added for it.)
