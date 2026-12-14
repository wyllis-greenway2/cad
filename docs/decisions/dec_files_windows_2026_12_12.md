---
id: dec_files_windows_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2673, in_2677, in_2698, in_2804
date: 2026-12-12
depends_on:
  - dec_camera_firstrun_2026_12_12: the same walkthrough, the next eight items put to the human
---
# Selection look, opened view, dialog text and folding windows

The human answered eight items (`in_2673`). Built, compiled only:
- **camera-12:** a picked edge of a body is drawn heavier than a face's outline, and the Group bubble's title names what is selected ("Group (1 face, 1 edge)").
- **files-03:** a project opens with the view it was saved with (`state.camera` of the file); a file without one, and imports, are framed whole as before.
- **files-12:** a choice in an Import or Export dialog says in full, under its box, what the box cuts off, and why each choice that cannot be used cannot, in a text area that scrolls when long.
- **Folding windows (the human's design for inspect-panel overlap):** windows of one side that are open at once stand as bars under the open one (title, plus to open, cross to close); only the newest is open, and opening a bar folds the rest (`ui/slot.ts`). The fastener tool's red line now stands under its header.

No change: camera-13 (the origin has an eye icon to hide it; **added by `in_2698`, question 30a of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`, not built yet:** a right click on the origin's eye opens the right-click menu, where it showed only the eye button, `sw-first-right-click-on-origin`; a left click still hides the axes) and the History list showing step values (a click on a step shows the value in the world view).

Three page checks (`in_2677`): the white strip under a tall left panel is not there now, and the fastener error line stands under the header (nothing to fix); history-sketch-edit-not-rolled-back reproduced and fixed (an old sketch on a world plane opened from History draws every body faint, `frame.ts` `hiddenItemsOf`), then seen fixed; camera-16 (the fillet chip over the length chip) did not reproduce with F on a single click of the front edge (a second click cycles to the side face), so nothing was changed.

## Rationale

Each is the human's answer to a proposal; the folding bars replace a rule of "the newest covers the others", so a window under another can be reached.

Taken back (`in_2804`): the bodies drawn faint while an old world-plane sketch is open. The owner: opening a sketch is to do nothing to the bodies; an open sketch shows through them and is picked through them, and the cut along the plane clears a body that is in the way. `hiddenItemsOf` in `frame.ts` draws faint only the bodies whose eye is off, as before `in_2677`.
