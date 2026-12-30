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

## Four views: a lion (`lion_cut.py <folder>`, then `lion.py <folder>`, with `sheet.jpg` there)
- A walking animal is too much for outlines crossed with outlines: it is built of parts (body, four legs, tail), each given a round thickness from the
  side view, the widths read off the back and front, the fur and muscle from both sides' depth and dark lines.
- The four pictures did not agree (each side showed a different front paw raised; the tail curled two ways). One view had to be chosen to set the pose.
- By hand: the outlines of the legs and tail, the widths, the face's matching rows. A tool would have to find or ask for all of these.
- Good from the sides and at angles. Weak head-on and from behind: the face stays soft, the legs' spacing and the back of the mane are guessed. The back
  view added almost nothing but widths.

## Solving the four views together (`solve.py <folder>`, after `lion.py`)
- Finds a camera for each picture by laying outlines over each other, then moves the surface by one smooth amount towards all pictures' outlines and depth.
- Pushing points one by one destroyed the surface; it must be solved as a whole, stiffly, with a limit on the distance (3.5 mm on a 300 mm lion).
- Gain is small. Outline overlap, before and after: left .970 to .981, right .851 to .854, front .824 to .847, back .747 to .753. By eye: hardly different.
  Looser settings matched better (front .873) but made lumps and dents.
- Why (`fit.png`): the pictures are not of one shape. The left fits closely; the front has both front paws down, and the tail is elsewhere in three.
  No surface can satisfy them. Not tried on pictures that do agree (photos of a real object), where the method should have far more to work with.
