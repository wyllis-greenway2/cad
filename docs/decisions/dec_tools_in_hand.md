---
id: dec_tools_in_hand
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3839, in_4018
date: 2026-12-27
---
# The tools in hand are wired once

Sculpt, a smooth cage, Deform cage, Mesh detail, Slash and Traced trim keep their own work from being chosen until Done. `app/src/interaction/inhand.ts` says once what the bar's apply and cancel, Esc, Enter, Undo,
a right click, the ring and the ⋯ list do with the tool in hand; each tool gives only what is its own (`Hand`, `main.ts`). A new such tool is one `Hand` and a line of `inHand`.

Not among them: the connector tool, the fastener panel, Scan 3 and the file doctor, which keep their own windows.

**A mode that stays, with tools of its own** (the owner, on Sculpt and Spray paint): the mode is left by its own button. A right click, a long press, Esc, Enter or a click beside what is worked on makes what is still being placed and empties the hand; the mode goes on. The tool's icon goes with the pointer. A mode says only `holding`, `icon`, `over` and `putDown` (`Held` in `inhand.ts`), so a later mode gets all of this.

## Rationale
Wired by hand for each tool, they drifted: Deform cage's apply button did nothing and an Undo from the ring applied and closed it.
