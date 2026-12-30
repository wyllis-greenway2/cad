# Two views into one solid (throwaway)

**Meant to learn:** whether a front and a side picture of one carving can make a mostly round model, not a flat panel (`dec_scan3d`).

**Run:** put `front.jpg` and `side.jpg` in a folder, `python read.py <folder>`, then `python build.py <folder>` (numpy, scipy, opencv, scikit-image,
onnxruntime, fast-simplification; none of them goes into the app). The marks in `build.py` (the base, the places seen in both) were read off the two
sphinx pictures by hand.

**Learned** (two shaded renders of a wooden sphinx):
- It works well: face, headdress, ribs, haunches, paws and the hieroglyphs on three sides of the base all come through.
- The depth model's numbers are not distances and do not agree between the two pictures: they had to be tied at places seen in both (seven here). A
  fitted straight line lost the head.
- The model's depth is good for shape and useless for shallow engraving: the hieroglyphs come from the picture's dark lines.
- Guessed, and visibly so: the back (flat-topped, streaked), the far flank (the near one mirrored), the gap between the forelegs, the paws' toes
  from above.
- A tool made of this would need the person to set the scale of the two pictures and click the matching places; all of that is by hand here.
