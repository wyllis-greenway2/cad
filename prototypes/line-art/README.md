# line-art (THROWAWAY prototype)

A picture to free curves, for drawing, engraving a line or scoring: no lines-and-arcs, no guessing of circles or symmetry. It decides
nothing by itself. Never import this code from production code (CLAUDE.md rule 9). Open `index.html` in a browser.

**Meant to learn:** is line art a separate path from Scan part, what controls does it need, and how far does plain edge finding get?

## Learned (2026-12-25; the owner's five pictures, not kept here)
- A separate path: it keeps lines inside the shape, not just the outline, and fits nothing to them.
- One **Detail** dial (it only chooses among lines found once, so it moves at once) and an erase brush go a long way.
- Plain edge finding gives a recognisable kitten. Fur and stripes become many short strokes; it does not choose lines as a person would.
- A blurred background mostly drops out; sharp background (a cushion, a woven cloth, a garden) stays and must be brushed away. Cutting
  the subject out automatically is the next thing needed (it needs a trained model: size and licence to be looked at).
- A drawing needs its own way (the middle of each stroke, or edges give every line twice). The person says which: colour and paleness
  did not tell a pencil drawing from a kitten on white. Shading and solid dark areas (an eye) are largely lost.
- Carved panels come out as readable patterns; that is a line drawing, not the carving's depth.
- **The app cannot take these curves as curves:** its SVG import turns them into short straight lines. Bringing line art into the app
  means splines from import, or a different home (the laser route).

Not tried: engraving the picture itself, real use on a machine, how the SVG cuts.
