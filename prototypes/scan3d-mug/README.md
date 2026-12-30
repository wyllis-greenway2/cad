# Seven real photos of a mug into one solid

`cut.py`, `fit.py`, `unwrap.py`, `build.py <folder>`, in that order, with the photos in the folder as `v1.png` .. `v7.png` (924 x 2000).
Needs numpy, scipy, opencv, pillow, onnxruntime, fast-simplification, manifold3d. The photos are the person's and are not kept here.

**To learn:** how far views of one real object, solved together, can go. The mug was turned on the floor and the phone held about still.

**Learned:**
- One round body and seven cameras solve together from outlines alone, to about a pixel; the cameras agree on height and tilt without being told to.
- With the body known, each photo unwraps flat, and the raised pattern lines up across photos. This is far better evidence than a single view.
- The pattern repeats every 39 degrees, so matching alone slots photos a repeat out. The handle's position, read off each photo, settled it.
- Relief: shape from the depth model, sharpness from the shading (light from above).
- Specific to a turned body: it knows the mug is round with one handle. It is not a general scanner.

**By hand:** `marks.py` (a box and the rim in each photo, where the handle joins, the handle's line in the side view).
**Guessed:** the size (rim 85 mm), the inside and wall thickness, the underside, the wall hidden behind the handle (copied from the repeats), and the
lowest 20 mm of pattern, seen only at a slant and left smooth.
