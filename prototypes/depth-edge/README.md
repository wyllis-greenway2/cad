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
