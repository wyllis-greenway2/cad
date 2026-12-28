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
  recurs, places every copy and bends it patch by patch onto the others. The shape is **not an average** (`in_3849`): it is the clearest
  whole copy, mended from the others where it is unlike them, mirrored only where its halves agree, and set out evenly.
- **A carved border** (`compiler/ornament.ts`, `in_3849`): where a unit is its own mirror image both ways, the carving is read from the
  photo (bright raised, dark cut), from the clearest quarter of any copy, mended from the others and mirrored. It stands on a clean block
  made from the band's cross-section, with a cut between units, and runs softly into the frames beside it. Up to six likely carvings are
  shown as small pictures and the person picks.
- **Round rim**: a true circle about its own centre, with one cross-section.
- **Mirror**: only where the two sides already agree. Listed and left unticked: the guess most likely to be wrong.
- **Rebuild**: how far from the depth as read (0) to the shapes (100, the start).

**Said by the owner after the first build (`in_3848`):** the flowers were washed out to nothing and obvious repeats, a frieze of
palmettes, were not found. The one finder above is the answer.

**Said after that (`in_3849`):** a bead was added along the blocks, and averaging lost the flower. Both are answered above. The first
choice offered is not always the clearest.

**Tried in Node on five of the owner's pictures** (not in the app's page): the frieze is found as four units; the deity panel's flowers,
nine a side, keep their petals. The shell, floral and rosette panels change as before (frames only, or not at all).

**Limits and not built:** the outlines cannot be dragged, and no shape can be added by hand. A rim loses carving on it (untick it).
A border needs two sides that repeat. A repeat needs three copies or more, running straight across or down; a repeat round a circle, or in
rows and columns at once, is not found. A faint line can show where one copy meets the next. Frames and rims as true CAD solids (sweeps, revolves). A panel cut to its outline.

## Rationale

The model sees roughly how high things stand but not that a frame is straight or that flowers are one flower; the person can tell at a
glance which of those is true, so each is a tick.
