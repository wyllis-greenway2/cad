---
id: dec_speed_audit_fixes
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3171, in_3177, in_3245, in_3329, in_3356, in_3357, in_3465
date: 2026-12-23
depends_on:
  - dec_speed_rules: the speed work follows its rules (checks are not dropped); a change to them changes what may be changed without asking
alternative_to:
---
# The speed work after the audit of 2026-12-23

The work of `docs/reviews/speed_audit_2026-12-23.md`, done without asking step by step (`in_3177`).

1. **A change that leaves every result as it was is made.** Results are volumes, faces, edges, their names, and section cuts. A change that would alter one is not made; it is written up.
2. **Approved changes of behaviour:** the shape may be shown before its section cut is made (the exact cut follows), and which hollow wall method worked is remembered across reloads (it must still pass the same check).
3. **Not approved:** trying one order of rounds instead of two, and a looser self-crossing check for complex bodies. (Keeping built shapes between sessions: see 6.)
4. **Tests are targeted**, never the full suite.
5. **Shapes come first (`in_3245`):** speed is taken only where it is known that part integrity is not given up. The looser self-crossing check is rejected.
6. **Keeping built shapes between sessions, in the browser, is approved to be built (`in_3245`).** Keeping them in files or on a server was asked about and is not decided.
7. **Delivery (`in_3245`):** the AI's own branch, merged into `claude/exciting-ptolemy-rdfums` when the targeted checks pass.
8. **Showing the winning order of rounds first, before the other is checked, is not done (`in_3329`).** Approved instead: mend the diameter change that can silently do nothing, and look for other slow cuts like the one of the disc.
9. **The draft and move faults on round faces are to be mended with the same check as the diameter change (`in_3356`):** an answer that did not do its work is not passed on.
10. **That mend goes to parts square to the axes only (`in_3357`).** Tilted parts keep the old behaviour, old faults included.
11. **The second build after a drag is removed, the final shape staying identical (`in_3465`).** For rounds, chamfers and a round wall's radius, the release takes the solid the preview built and runs only the checks the preview left out (`checkedDraft`, `interpreter.mjs`); in any doubt the step is built as before. It is not tied to section views, as first thought.

## Rationale

The owner wants the speed work done unattended (`in_3177`); these are the limits they approved for it.
