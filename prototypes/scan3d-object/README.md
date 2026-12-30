# Six loose photos of any object on the floor into one solid

`poses.py`, `cut.py`, `world.py`, `adjust.py`, `depths.py`, `build.py <folder>`, in that order, with the photos upright in the folder as `f1.jpg` ..
Needs numpy, scipy, opencv, pillow, onnxruntime, scikit-image, fast-simplification, pycolmap (BSD). The photos are the person's and are not kept here.

**To learn:** what is left of the mug's result on an object nothing is assumed about, the camera moved round it while it stays put. Tried on a guitar case.

**Learned:**
- Matching spots (COLMAP, mostly on the wooden floor) placed 4 of 6 photos by itself. The other two needed about a dozen spots picked by hand.
- Carving from the cut-outs gets the footprint well (width 416 mm with only the length given) but cannot see how flat a top is.
  The lowest photo's top edge gave the height along the length.
- The depth model, put into millimetres by the floor, was right for the low photo only; from higher ones it had the object floating 10 to 30 cm up.
  It is good for surface detail, not for size.
- Pressing detail on from the best photo of each part gives the lid's grooves, the side stripes, latches and sticker.
- Outline overlap with the photos: 0.91 to 0.94.

**By hand:** `marks.py` (a rough line round the object in each photo; shared spots). **Guessed:** the length (1070 mm), the underside.
**Weak:** the handle and paper tags are a lump; the long side not photographed square on is bare; edges are softer than the real ones.
