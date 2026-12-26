# Cup scan by CAD fitting (throwaway prototype)

**To learn:** can phone video of a coffee cup on a printed marker mat be turned into a short list of
CAD operations (revolve the body, cut the hollow, add the handle) that matches the outlines in the video
and calipers measurements?

**Learned (first cup, filmed off a screen):**
- A revolve plus a swept handle matches the outlines well: median overlap 95% over 48 views.
- Camera positions solve to about 1.5 px. OpenCV's default marker reading rejected most frames with the cup;
  `validBitIdThreshold` 0.95 fixed that.
- The pretrained cutout (U-2-Net) sometimes took the tablet too; a GrabCut pass guided by the first fit helped a lot.
- Outlines say nothing about the inside: wall and floor in `export.py` are guesses.
- Not yet known: real accuracy. It needs the measured 100 mm line and caliper measurements.

**Mesh by silhouette carving (`carve.py`):** rough on the cup. Cameras that only look down leave a false cap
above the rim (trimmed with `HEIGHT=`), the inside is filled, and the thin handle is mostly lost.
Run it as `HEIGHT=mm python3 carve.py D/poses.npz D/masks.npz D $V`.

## Running
`V="empty.mp4 cup1.mp4 cup2.mp4"`, with `u2net.onnx` from the rembg releases and a work folder `D`:

    python3 poses.py D/poses.npz $V
    python3 cutouts.py u2net.onnx D/poses.npz D/masks.npz $V
    python3 fit.py D/poses.npz D/masks.npz D
    python3 refine.py D/poses.npz D/masks.npz D D/masks2.npz $V
    python3 fit.py D/poses.npz D/masks2.npz D
    python3 export.py D MEASURED_LINE_MM

`overlay.py` draws the fit over the frames. `cup_operations.json` is the first cup's result (not yet to scale).

## Filming
1. `python3 make_mat.py`, print `marker_mat.pdf` at 100%, check the 100 mm line with a ruler. Tape it flat.
2. Stand the empty cup upright in the middle, handle pointing anywhere. Do not move cup or mat while filming.
3. Even, soft light; no flash. Lock focus and exposure if the phone allows it. Use 1x zoom.
4. Film slowly, keeping the whole cup and much of the mat in view:
   one full circle at about table-rim height plus 20 degrees, one at about 45 degrees,
   one high enough to see the bottom inside the cup.
5. Measure with calipers or a ruler, for comparison later: height, outer diameter at rim and base,
   inside depth.
