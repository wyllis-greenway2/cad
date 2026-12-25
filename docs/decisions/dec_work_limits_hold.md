---
id: dec_work_limits_hold
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2467, in_2468, in_2471, in_2473, in_2474, in_3488
date: 2026-12-10
depends_on:
  - dec_arrow_ghost: the working notice is the one it describes; this adds a Cancel button to it
  - dec_drag_preview_without_kernel: the picture of a held value is the kernel's own answer for it, as while dragging
  - dec_tool_preview: a fast operation's drag is drawn by the tool preview; only its release makes the step
---
# Nothing waits for ever; the working notice can be cancelled; heavy operations apply when the tool is dropped

**Asked (`in_2467`):** no process may go on for ever (long is fine); a cancel button on the working notice; and operations that start too soon (hollow, the moment the arrow is let go) should keep showing their preview until the tool is dropped. **Approved to build in that order (`in_2468`); provisional until the human has tried it.**

## 1. Every wait has a ceiling
- A kernel job: **no short limit (`in_2471`): 15 min as a backstop only** (a project made again step by step has no limit of its own now, `in_2474`); the person stops a job sooner with Cancel (section 2). After the backstop its thread is stopped and a new one started, and the step that asked is refused with the reason (`kernel-async.ts`, as before).
- A wheel's sections in their own thread: no limit (`in_2474`); Esc or Cancel stops them and what waited for them is dropped. A thread that errors is worked out in place, as before.
- **No timer for a start that hangs (`in_2473`; the human does not want an arbitrary time limit).** A thread whose `error` event fires answers the job it had as an error ("the kernel's thread failed: ...") and a new thread is started; Cancel also replaces a thread that never became ready.
- The work ahead of a played motion is bounded by its own distance and is stopped when the play stops; its loops end when the pairs or the chain are used up. No change.

## 2. Cancel on the working notice
The working notice has a **Cancel** button once it has been up for 3 seconds (a quick operation never shows it; this only decides when the button appears, nothing is stopped by it). It does what Esc does (the open operation takes back what it made, a model made in parts stops) and also **stops the kernel's job and what waits for it** (the thread is replaced). What was drawn before stays drawn. When the kernel could not start in its own thread and runs in the page, nothing can be cancelled (the page itself is what is busy, even the button cannot be pressed): the page says so once at the start (`in_2484`). A cancelled question is not asked again for a few seconds (so the picture does not start the same work again while the operation is being taken back).

## 3. When a drag applies
One table, `isHeld` in `interaction/operations.ts`:
- **Held** (the heavy ones: **hollow, a fillet or chamfer (edge), a revolve**): letting go of the arrow only sets the value. The picture of that value stays (the kernel's answer for it, as when typed), and the step is made when the operation is applied: Enter, the check on the tool chip, a press outside it, or another tool (`commitOp`, as for a typed number). Esc gives it up with nothing made.
- **Applied on release** (the fast ones: a push or pull of a face, an extrude, a move, turn and scale, an offset plane, an offset): as before, the step is made when the arrow is let go and the operation stays open for another pull.
- An operation is moved between the two groups by editing the table; the answer's time on the human's models is what decides (`in_2467`).

## 4. Too big to work out: the last good picture stays (`in_3488` answer 9)
**Decided (`in_3488`, answer 9: yes).** When a model is too big, a step takes too long or memory runs out, the last good picture stays, it is said plainly, and there is a way back. Warnings before the limit come later.

How it is built (the AI's details, not yet reviewed):
- A step refused for memory, or a kernel thread that runs out, is tried once more on a new thread. Refused again, the last whole picture stays. With no earlier picture (a project just opened) what could be made is shown.
- The kernel's thread is replaced after it runs out or stops, so the next edit works.
- A step just added is taken back and its message gives the reason. Where nothing is taken back (opening, Redo, a changed earlier step) the bottom bar says it is too big, with Undo.
- A job past the 15 minute backstop keeps the picture and says the same.
- A memory error on the page itself is said and drawing goes on. A tab the browser closes cannot be caught (`dec_frozen_page_recovery`).
- How results are worked out and cached is unchanged, except that a refused answer is not kept between visits.

## Rationale
A person looks at the result of a heavy operation before accepting it, and letting go of the arrow to look is not accepting. Applying at once started the slow step (hollow took seconds, the fillet of `model_88` did not come back) while the person was still adjusting, and a refusal then undid what they were looking at. Held operations spend kernel time only on the picture of a value, and the step once. Nothing is held for ever: a wait that cannot end is the one thing the person cannot do anything about, so it has a way to end, and a Cancel. (`in_2469`: no arbitrary time limit is added for it.)
