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
- **Even border** and **Repeated pattern** (`compiler/repeat.ts`): one finder for both, at any size. It finds how far along a strip
  recurs, places every copy, bends each patch by patch onto the others, takes their middle shape, gives it back the depth of cut a single
  copy has, mirrors it only where its halves agree, and sets it out evenly. The photo's small marks, the same in every copy, give the fine
  carving. A repeated pattern is looked for over everything inside a frame (not on a panel with rims), and stops at a frame's edge.
- **Round rim**: a true circle about its own centre, with one cross-section.
- **Mirror**: only where the two sides already agree. Listed and left unticked: the guess most likely to be wrong.
- **Rebuild**: how far from the depth as read (0) to the shapes (100, the start).

**Said by the owner after the first build (`in_3848`):** the flowers were washed out to nothing and obvious repeats, a frieze of
palmettes, were not found. The one finder above is the answer.

**Tried in Node on five of the owner's pictures** (not in the app's page): the frieze is found as four units; the deity panel's flowers,
nine a side, keep their petals. The shell, floral and rosette panels change as before (frames only, or not at all).

**Limits and not built:** the outlines cannot be dragged, and no shape can be added by hand. A rim loses carving on it (untick it).
A border needs two sides that repeat. A repeat needs three copies or more, running straight across or down; a repeat round a circle, or in
rows and columns at once, is not found. A faint line can show where one copy meets the next. Frames and rims as true CAD solids (sweeps, revolves). A panel cut to its outline.

## Rationale

The model sees roughly how high things stand but not that a frame is straight or that flowers are one flower; the person can tell at a
glance which of those is true, so each is a tick.
