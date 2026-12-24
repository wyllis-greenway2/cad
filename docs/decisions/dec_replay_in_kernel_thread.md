---
id: dec_replay_in_kernel_thread
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2093, in_2097, in_2098, in_2099, in_2100
date: 2026-12-07
depends_on:
  - dec_open_and_survive: opening derives the scene and keeps the last picture; this changes what the replay is made against, not that it is quick to show
  - dec_progressive_open: the final model is still made in pieces by the normal job; this job is only the steps' scenes
  - prin_history_additive: the file is the commands and the cursor; opening makes the model again from them, so what the replay reads must be what was there when they were made
---
# A project whose steps read the body is made again by the kernel's own thread

**The fault (`in_2093`, model_48).** The same file opened as another model in the page than in a test: 4788.139 against 3900.954. Opening replays the commands and derives the scene after each; the page's kernel is on a thread
of its own and answers a moment later, so a cold open derived every step with no body at all. A relation to an edge of the body (`r_013`: a circle's centre 15 from the top edge) found no edge and was left unsolved, and the
moves after it (`transformFigure`, relative) carried the unsolved place on. Not old models only: any file saved today and opened in a new page, whose steps read the body.

**The rule.** A replay is made against the answers of the kernel for each step, never against the last answer the page happened to have. Where the kernel answers at once (a test, the page without a thread) `openSession` does
that as it always did. In the page the **kernel's thread makes it** (`kernel.replay(text)`, `kernel-replay.ts`, a message of `kernel-worker.ts`, a queue of `kernel-async.ts` that drops none for a newer question, as the exports):
it replays the file with the kernel at hand and sends back the scene after each command without its body parts (`lean`, as the old ones of any history are); the page builds the history from them (`fromSettled`,
`openReplayed`) and makes the scene at the cursor whole with the answer it has, as for any lean scene (`sceneAt`). The page's undo, redo and going to a step do not replay (`sceneAt` derives the one scene), so they stand on scenes that are right.

**Which files.** Those whose commands name the body (`body/` in the text: a relation to its edge, a sketch on its face, a line made of its edges): `readsBody`. A file that never does is made as before, since every step is then the
kernel's work (a model of hundreds of parts is long on the thread: the first draw of a heavy model would wait for all of its steps).

**The other places a history is made again on the page's thread (`in_2102`).** Steps made again over a change in the middle (`insertExec`, `takeBack`: `remake`) and the history rewritten in `refresh` (a step that never said its mode is
made to say it) are made at once here, as before, and when what comes after the change names the body the history says `unsettled`. The page then asks the kernel's thread to make the same history again (`settleHistory`
in `main.ts`, one at a time, on a frame) and takes its scenes in (`settled` in `history.ts`, `settleSession`) if the commands are still the ones that were sent; a change made meanwhile is left alone and a new `unsettled` is
asked for. A history that the thread cannot make again (a command that failed and stays in the list) is left as it was made here. What is shown first is what was shown before: the same idiom as an answer that comes late
(`refresh`). Going to a step (`sceneAt`) made a scene whole and copied it, and the copy had no outcome for the session to read (a step older than the last thirty stopped the page in a session whose kernel lags): it now
derives the scene made whole, as `fromSettled` does.

## Rationale

The replay was written for a kernel that answers at once. The thread came later (`in_132`) and the replay was never made to wait for it, so what a step read of the body depended on timing. The thread has a kernel that answers
at once, so making it there is one change in one place, and the result is the same as the test's by construction.
