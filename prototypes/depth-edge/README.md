# depth-edge

**Meant to learn** (the person's request is in `docs/human-input.md`, 2027-01-02): how to get a part's true edge from the depth model.

## How to run it
`python frames.py OUT GSO_CACHE` renders 54 views of 9 parts with their true outlines (needs numba; test use only). `python run.py OUT VIEWS`
scores every method on them; `python run.py OUT DIR real` on pictures with hand-traced outlines (`NAME.png`, `NAME_truth.png`,
`NAME_page.png`, the bare sheet). The real pictures used show the person's papers and are not in the repository.

## Learned
Overlap with the true outline (1 is exact), and the edge's mean distance from it in pixels. Depth at 518 px unless said.

| method | rendered: overlap, px | real jar: overlap, px, worst view |
|---|---|---|
| depth cut at half its height | 0.69, 32 | not kept |
| where depth falls fastest | 0.815, 25 | 0.81, 8.6, 0.51 |
| picture edge, depth says roughly where | 0.80, 26 | 0.75, 14 |
| sheet gives the table, then depth falls | 0.85, 9.0 | 0.86, 6.3, 0.65 |
| sheet gives the table, then colour fit (GrabCut) | 0.87, 7.4 (tilt flattened) | 0.87, 5.5, 0.71 |
| what the scan does now | its depth rule alone: 0.84, 9.2 | its final outlines, before the lid fix: 0.88, 4.9, 0.83 |

- **Depth finds the top and sides well**, a shiny lid included. **It cannot find the bottom:** where a part meets the table there is no step in
  depth, so "falls fastest" wanders up the part. The table's plane (from the sheet) is what closes the edge there.
- In millimetres, the depth calibration is weak in views looking steeply down (the sheet spans little distance), and dark faces read as table.
  Flattening what leans across the sheet helps a little (rendered overlap 0.837 to 0.846 for the present rule).
- The depth model at 1036 px takes about 10 times as long (4.2 s against 0.4 s a view here) and gains almost nothing.
- **No clear win over the present scan on the real jar:** equal on average (at 1036 px) or a little behind, and worse on its worst view
  (phone sideways, sheet mostly out of sight). The real pictures were 360 px cuts from a report picture, which handicaps the new methods; the
  hand tracing is good to a few pixels; one object. The sheet was traced by hand where the scan would use the camera's position.
- Not tried: the sheet's plane from the camera's position on full-size frames, several frames agreeing, a trained cut-out network.

## The cross-check (`../scan-fresh/fit/combine.py`, `crosscheck.py`)
The scan's outline is kept and only **added to** where depth clearly finds more at an edge it can see; nothing is cut. First try, untuned:

- Outlines, real jar (12 views, against the scan's own before the lid fix): overlap 0.879 to 0.948, edge 4.9 to 2.1 px, all 12 better.
- Outlines, rendered views (on the depth step's own rule): 0.847 to 0.859, 12 better, none worse.
- **Models: not shown yet.** On a rendered jar scanned whole (which had lost little to begin with) the lid's missing pieces came back in
  some views but the model got no nearer the truth: mean 1.83 to 1.92 mm on shape alone. Not part of the scan until real scans show a gain.

## Outlines from depth alone, as a model (`EDGES=depth crosscheck.py`)
No colour step: the depth edge for each view, closed at the bottom from the ground the rough shape stands on.

Rendered jar (true size 68 x 68 x 124), scanned whole through a phone's lens, error on shape alone:

| outlines | mean error | within 2 mm | size |
|---|---|---|---|
| the scan's own | 0.69 mm | 99% | 70 x 70 x 126 |
| with depth's additions (added in no view) | 0.69 mm | 99% | the same |
| from depth alone | 0.80 mm | 97% | 67 x 68 x 124 |
| perfect, drawn from the true shape | 0.85 mm | 99% | |

So it works, and this part is too easy to tell the methods apart. Depth alone leaves a slight waist and flare at the base. Real scans decide.

**A first rendered jar was invalid** (the "1.83 to 1.92 mm" above, and an EDGES=depth 2.39): it was filmed through a long lens (1200 px where a
phone is about 700). The scan read the sheet as 1.29 long to wide instead of 1.41 and placed the camera wrongly. That is also a real
limit: **a phone with a very different lens would scan badly today.**

**The cross-check on real scans (2027-01-02, pictures seen, not measured).** Made on the first scorecard's scans (before the lid fix): the jar got
its lid and the groove under it back; one mug lost a ragged nick in its rim; the other mug was as before. The webs inside the mug handles and
the lumpy surface are unchanged. `EDGES=depth` on the same three: awaited.

**`EDGES=depth` on the three real scans (2027-01-02, pictures seen, not measured).** Top and sides better: the jar's lid and neck are defined,
rims lose their nicks, handle holes are traced. Bottoms wrong: filling the base from the ground under the part turned the mugs' rounded
bottoms into straight, flared ones and flared the jar. Changed: the base (first 35 mm) now adds the scan's own outline instead of filled
ground, so this version does use the colour outline there. Rendered jar: mean 0.77 mm, within 2 mm 100%, worst(98%) 1.5-1.6 (the scan's
own: 0.69, 99%, 1.6-1.9). Real scans with the change: awaited.

**With the scan's outline at the base, on the three real scans (2027-01-02, pictures seen, not measured): better than the scan's own on all
three.** Rounded mug bottoms kept, jar lid and neck defined without the flare, rim nicks gone, handle holes traced. Left: a small dent in the
top of the jar's lid, and in one top-down frame the handle is traced a little short.

**Now part of the scan** (`fit/depthedges.py`, step "outlines from depth", after the colour edges; the model is carved from the colour
outlines if it fails). It adds about 2 minutes (135 views, this session's machine).

Correction: the rendered-jar figures called "the scan's own" above came from the later, second-choice processing, not the main path, which
could not do that video (a frame with no sheet stopped it; mended, and its page finder still locates no frame of it).
