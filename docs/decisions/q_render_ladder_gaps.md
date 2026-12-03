---
id: q_render_ladder_gaps
kind: question
status: open
origin: ai-unreviewed
human_input: in_1782
date: 2026-12-03
depends_on:
  - dec_render_ladder: these are the gaps found in its review
alternative_to:
---
# Render ladder: open gaps

To settle before or during the phases of `dec_render_ladder`:
1. **Lazy kernel building (Phase B).** Which bodies are independent enough to be built later or never? The old rule missed 13 of 65 steps. A body a later boolean or measure uses must be exact at any rung.
2. **The first open of a huge file** (a new STEP of a million parts): can the kernel's reader stream, and what does it hold in memory? Cached proxies only help later opens.
3. **Merged proxies and picking:** a pick on a merged group must resolve to the right body (upgrade that region?); box select and select-similar across rungs; cheap rebuild of a merged proxy when one member changes.
4. **Cost model:** triangles are not frame cost (fill, lines, transparency); the adaptive ceiling covers the error, to be checked on real hardware, a phone's memory included.
5. **A second kernel worker** doubles the kernel's memory; measure first.
6. **Other things that scale:** sketch marks, bubbles and the pick structure with thousands of constraints must sit inside the same budget.
7. **Popping** when a rung swaps: hysteresis, perhaps a short cross-fade.
8. **Testing:** the governor as a pure function with a fake clock and fake costs; the invariant that the view never waits on the engine.

## Rationale
Listed so the design is not taken for proven: only the old app's numbers are measured; the new design's are not (Phase A step 1 measures).
