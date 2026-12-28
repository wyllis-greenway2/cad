---
id: dec_scan_rebuild
kind: decision
status: accepted
origin: human
human_input: in_3847
date: 2026-12-27
depends_on:
  - dec_scan3d: it works on that tool's depth, before the panel is made
alternative_to:
---
# Scan to Impression finds the shapes of a panel and rebuilds the depth on them

Asked (`in_3846`): put edges, lines and pattern matching to work on the depth model's answer, to get straight frames, right sizes, clean
repeats and symmetry. The offer to build it into Scan to Impression was accepted (`in_3847`).

**Built: Find shapes** (`scan3d/compiler/shapes.ts`), after the depth is read, on a panel that is a whole rectangle. The choices are the
AI's, **not reviewed**:
- The depth is taken as measurements. Each shape found is listed with a tick and drawn over a small copy of the photo.
- **Straight frame**: one cross-section for all four sides; each side keeps only its broad unevenness. Ticked when the band is plain;
  a carved band that does not repeat is listed unticked.
- **Even border**: the grooves are found one by one, the copies lined up and their middle shape taken, mirrored onto itself where it all
  but is already, and set out evenly. The photo's small marks, the same in every copy, give the fine carving.
- **Round rim**: a true circle about its own centre, with one cross-section.
- **Mirror**: only where the two sides already agree. Listed and left unticked: the guess most likely to be wrong.
- **Rebuild**: how far from the depth as read (0) to the shapes (100, the start).

**Tried in Node on four of the owner's pictures** (not in the app's page): on the deity panel the two frames, nine flowers a side and both
rims were found and came out clean. The shell panel was left as it was. The floral panel changed only at its frame. The square rosette's
moulding was first taken for a border (mended: a plain band is never one); its top corners still show a faint double line.

**Limits and not built:** the outlines cannot be dragged, and no shape can be added by hand. A rim loses carving on it (untick it).
A border needs two sides that repeat. Frames and rims as true CAD solids (sweeps, revolves). A panel cut to its outline.

## Rationale

The model sees roughly how high things stand but not that a frame is straight or that flowers are one flower; the person can tell at a
glance which of those is true, so each is a tick.
