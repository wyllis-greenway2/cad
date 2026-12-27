# Scan to Sketch: large shapes first, then the order inside each (throwaway, `dec_scan_compose`)

`python try.py photo outdir cx cy` (numpy, pillow; the centre of the panel is given by hand). Pictures are not kept here.

**Meant to learn:** can small patterns (the flower squares of a border) be found with no knowledge of what they are, by first cutting the
picture into zones by its large circles and squares?

**Learned**, on one photo (a square carved panel with two rings), run once per change, judged by the AI:
- The four circle rims and the square frames are found by how much of a whole circle or square is edge.
- The flower band: period 57 to 58 px on all four sides, 8 of 8 places each. The shape combined from 8 is cleaner than one on the top side.
- The outer vine band: period 117 px on the right and bottom (4 of 4), top and left give short periods that are refused.
- A band must be compared with its straight rails taken off, and its shared shape must keep the detail of its copies (0.62 or more), or
  mush passes.
- **The rings fail.** Rope rims score weakly; the scroll ring scores near nothing with fine edges. With its own centre (4 to 10 px off the
  panel's) and a coarse comparison its left-right mirror reaches 0.35: real, too loose to lay down exact copies. Each copy needs bending
  onto the others, and each circle its own centre.
- The cut between cells is still wrong on some sides (the motif is split). No lines or sketch come out of this yet.
