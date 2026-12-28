---
id: dec_scan_rebuild
kind: decision
status: accepted
origin: human
human_input: in_3857
date: 2026-12-27
depends_on:
  - dec_scan3d: it works on that tool's depth, before the panel is made
alternative_to:
---
# Scan to Impression finds the shapes of a panel and rebuilds the depth on them

Asked (`in_3856`): put edges, lines and pattern matching to work on the depth model's answer, to get straight frames, right sizes, clean
repeats and symmetry. The offer to build it into Scan to Impression was accepted (`in_3857`).

**Built: Find shapes** (`scan3d/compiler/shapes.ts`), after the depth is read, on a panel that is a whole rectangle. The choices are the
AI's, **not reviewed**:
- The depth is taken as measurements. Each shape found is listed with a tick and drawn over a small copy of the photo.
**The rule (`in_3860`): nudge what is there, do not replace it.** Every part keeps its own carving.
- **Straight frame**: the sides are drawn to one cross-section, their detail kept, and the photo's carving laid on. Ticked when the band
  is plain by its depth; a carved band that does not repeat is listed unticked.
- **Even border** and **Repeated pattern** (`compiler/repeat.ts`): the shape is made from the few clearest copies, and each copy is drawn
  toward it where it is like it. Where it is quite unlike it (a band over another, a frame) it stays as read. Nothing is stamped or
  re-spaced.
- **A carved border** (`compiler/ornament.ts`): where a unit is its own mirror image both ways, its carving is read from the photo (bright
  raised, dark cut). The ideal unit is made from four to eight copies, those most like each other, each moved, sized, turned and bent to
  fit before they are combined. Each block keeps its own carving and is drawn toward the ideal as it lies on that block. The blocks and
  cuts stay as read. The ideals are shown as small pictures and the person picks.
- **Round rim**: the ring's broad height is made the same all round about its own centre, its detail kept, and the photo's carving laid on.
- **Mirror**: single raised shapes that are all but their own mirror image are drawn toward it, each about its own middle; never a whole
  block. Listed and left unticked.
- **Feature lines** (`compiler/lines.ts`, `in_3861`): the lines the photo shows (dark a cut, bright a ridge, only those that run some
  way) are pressed into the depth, with the light and shade close along them. Not on steep steps, nor on a border whose carving is built.
  A slider, half to start with (kept at half by the owner, `in_3862`), shown once shapes have been looked for.
- **Rebuild**: how far from the depth as read (0) to the shapes (100, the start).

**Said by the owner while trying it:** copies averaged washed the flower out and obvious repeats were missed (`in_3858`); a bead was added
along the blocks (`in_3859`); many copies mixed made a more tangled flower than the carved one, the carving on the square frame and the
rings was lost, and whole blocks were mirrored where one band crosses over another (`in_3860`). The rule above answers these.

**Tried in Node on five of the owner's pictures** (not in the app's page): deity panel flowers, frame scrollwork and ring rope come
through; the frieze keeps its arches woven. Shape-by-shape mirroring catches only a few small shapes, not the frieze's palmettes.

**Limits and not built:** the outlines cannot be dragged, and no shape can be added by hand. The carving from the photo can be fooled by
paint and shadow. A rope or scroll on a ring or frame is laid on as the photo shows it; its repeat is not found. A border needs two sides
that repeat; a repeat needs three copies or more, running straight across or down. Frames and rims as true CAD solids (sweeps,
revolves). A panel cut to its outline.

## Rationale

The model sees roughly how high things stand but not that a frame is straight or that flowers are one flower; the person can tell at a
glance which of those is true, so each is a tick.
