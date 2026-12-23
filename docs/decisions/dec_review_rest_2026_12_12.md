---
id: dec_review_rest_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2653, in_3176
date: 2026-12-12
depends_on:
  - dec_bodies_minors_2026_12_12: the same walkthrough, the next areas
---
# Inspect, history, camera and first run: what was built and what was left

The human asked for the next area (`in_2653`); the AI took these four together and had each read against the code first (a read-only workflow: one reader per area, one checker of the patches). Built (read and compiled, not run in a page):

- **A cut-away part of an edge cannot be pointed at (`inspect-section-picks-hidden-half`):** a segment or an outline whose nearest point to the pointer is in the cut half is skipped (a circle is not, its rim can still show).
- **Clearance says what it is (`inspect-clearance-no-feedback`, `firstrun-12`):** each press says the new value and what it is for.
- **The History list's delete (`history-delete-warnings-inconsistent`, the wording only):** "press delete again", not "the cross".
- **A waiting pick says it once (`firstrun-05`):** the bubble says what it needs, the bar "Click it now". Since `in_3176` it is one line in the bar, what is needed and "(Esc to leave)".
- **No browser menu over the page's own chrome (`firstrun-13`):** text boxes keep theirs.
- **A dropdown keeps focus when its dialog is drawn again (`firstrun-16`):** only a select, so Tab in a typed box is not stolen.

**Found already fixed:** `inspect-material-click-it-cannot-select-body`, `camera-04`, `camera-06` (only with nothing under the pointer: with something there the target still ran away; fixed 2026-12-23, `view-02` of `docs/reviews/user_testing_2026-12-23.md`), `touch-history-bar-not-draggable`, `firstrun-09`.

**Left to the human (design or standing decisions):** `inspect-section-plane-undiscoverable`, `inspect-circle-edge-two-halves`, `inspect-fastener-holes-anonymous-history`, `inspect-silent-invalid-numbers`, `inspect-gear-made-of-counts` (the "Made of" line is pinned by a test), `history-invisible-undo-steps`, `history-undo-in-tool-removes-body-under-it`, `history-ctrlz-during-step-edit-leaves-rollback`, `history-row-order-and-names`, `history-keys-on-list`, `camera-03`, `camera-11`, `camera-14`, `camera-17`, `firstrun-02` (a tap of W A S D starts game mode on purpose), `firstrun-07`, `firstrun-11`, `firstrun-14`, `firstrun-15`, `firstrun-17`.

**Needs a look in a page:** `inspect-panel-white-strip-and-header-overlap`, `history-edit-shows-no-current-value`, `history-sketch-edit-not-rolled-back`, `camera-12`, `camera-13`, `camera-16`.

## Rationale
What can be mended by reading was mended; what changes a rule the human set, or is only a look, is listed so it can be answered or seen.
