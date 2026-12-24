---
id: dec_frozen_page_recovery
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2491, in_2492
date: 2026-12-10
depends_on:
  - dec_open_and_survive: the copy kept in the browser (item on the autosave) is what this restores from; it adds the busy mark and the question
  - dec_work_limits_hold: the kernel in the page cannot be cancelled (section 2); this is what is done instead so that no work is lost
---
# A page that froze or was killed is restored, without the step it stopped on

**Asked (`in_2491`):** a kernel call on the page's own thread cannot be cancelled, so a freeze must never cost the person work: save the state, and on reload give it back. **Approved to build, with the provisional entry (`in_2492`); provisional until the human has tried it.**

## What is done
1. **Before each step the page works out on its own thread** (only the kernel in the page: the one on its own thread is stopped from outside, `dec_work_limits_hold`), what waits to be kept is written at once, and a **busy mark** (the id of the last operation of the graph) is set in the browser's storage; the mark is taken away when the call returns. A page that never returns leaves the mark.
2. **At the next start**, the mark is put on the kept copy of the session before (`stoppedOn`, `platform/autosave.ts`), and the page asks **"Restore your last session?"** (`offerKept` in `main.ts`; it was a line saying "⋯ then Restore session", for a menu row that no longer exists in `app/`, so the copy could not be reached at all). Restore opens it; Cancel leaves it for the next start. *(`in_2730`: it is now asked only when the page stopped on a step, or the copy has no project of its own; every other copy is already in the project store and is let go, `dec_backup`.)*
3. **When the page stopped on a step**, the restored project is **without that step** (`withoutStep`: its `addStep` and the commands that name it are taken out of the list and the cursor moved back), the dialog says which, and a status line says it after. Everything before it is kept.

## Not covered
- The kernel on its own thread that is killed by the browser for memory leaves no mark (it is not marked: a mark per answer would write storage at every drag); its copy has the step, as before.
- Steps the page works out later than the one it stopped on are not known: only the last operation of the graph is named.
- A freeze that is closed by "Exit page" in the browser's own prompt before the browser flushes storage may lose the write of the last second.

## Rationale
A person should never lose work to a kernel call that does not come back. The page cannot be rescued from inside (nothing runs while the call does), so the work is made safe before the call, and what is restored leaves out the one step that cannot be worked out, or the page would freeze again at once. The ask also found that the kept copy had no way back in: the note named a menu row that did not exist.
