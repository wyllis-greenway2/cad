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

## Depth (`depth.py photo model.onnx outdir cx cy half [one]`, onnxruntime; `one`: a single reading at the app's size)

**Meant to learn:** does the depth model's answer stop the cells being cut through a flower, and match copies better?

**Learned** (same photo, one run each way):
- A mirror test cannot tell a flower from a gap: a flower border mirrors about both.
- Cutting along the depth's grooves: a whole, centred flower on 4 of 4 sides, from one reading (15 s in Python) as from five (230 s).
- "Most height in the middle": 3 of 4. Without depth: symmetry alone 2, "least detail at the cut" 1, "most detail in the middle" 1.
- A left-out copy predicted, one reading: depth 0.56, 0.54, 0.62, 0.46; edges 0.41, 0.33, 0.38, 0.46 (top, right, bottom, left).

## Rebuild (`rebuild.py photo depth.npy outdir`): the depth as measurements, not as the surface

**Meant to learn:** can the zones and repeats correct the depth into straight frames, true circles and one clean flower?

**Learned** (same photo; the zones' places are written into the script, not found by it):
- A frame as one cross-section for four sides, and a rim as one cross-section all round its own centre, come out clean. What was carved
  on the rim (rope) is lost.
- Each side of the border must be measured for itself (its grooves' start differed by 12 px between sides); placed from one centre the 36
  copies made noise. Measured, then stamped on an even grid, they made a flower with petals, knob and grooves.
- The petals' inner detail leans on the photo's marks, which hold paint and light as well as shape.
- The mirror of the carved field leaves faint doubled edges by the rims.
