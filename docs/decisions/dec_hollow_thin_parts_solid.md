---
id: dec_hollow_thin_parts_solid
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4255, in_4256, in_4259
date: 2027-01-02
depends_on:
  - dec_hollow: the wall is the one that decision makes; this says what happens when it cannot be made on the whole body
alternative_to:
---
# Hollow: an added part that cannot take the wall is left solid

The owner's mug (`in_4255`): a revolved body with a swept handle about 4 to 5 mm thick. Without the handle it hollows at 2, 3.3 and 5.5 mm; with it the kernel made a wall of 1 mm and refused 2 mm and more, for the whole mug.

**Rule (approved, `in_4256`):** when a wall cannot be made on the body, and parts were added to it, the added part is left solid and the rest is hollowed, and this is said (*an added part could not take this wall and was left solid*).

**How (the AI's):** `graph.ts` tells each hollow the body before each addition (`bases`, nearest first). The kernel (`thinPartsSolid`) hollows the nearest of those that gives a wall, and takes only its cavity out of the body as it is now. So the added part and the rounds where it joins stay as they are, and an end of the part that would reach into the cavity is cut off with it.

**Limits:** only a part made by its own step (extrude, revolve, loft, sweep, a pull out) can be left solid, not a thin region of one imported mesh. A body cut after the addition is not used (its wall would not go round the cut). Not for a hollow that keeps chosen faces as walls (`keep`), nor an outward wall. Where the wall fits the part, it is hollowed as before.

**Speed (`in_4259`; the AI's).** On the owner's mug the compile of the hollow went from about 17 s to 10 s (node), same volumes: no boolean to check that a base stands inside the body (the volumes tell it); no inside twin is looked for on a round whose edges all belong to a part left solid; and an inward wall that none of the ways made is no longer tried a fifth time, which repeated the first (this last for every hollow).

## Rationale

One thin part should not refuse the whole body. The exact surfaces are kept, which an approximate (mesh) offset would not do.
