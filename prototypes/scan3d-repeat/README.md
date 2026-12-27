# Scan 3: repeats, mirrors and reading in pieces (throwaway, `dec_scan3d`)

`python try.py photo model.onnx outdir x0 y0 x1 y1` (numpy, pillow, onnxruntime). The photos and pictures made are not kept here.

**Meant to learn:** does folding a repeating, mirrored frieze onto itself clean up the depth model's answer?

**Learned**, on one photo (an 860 by 341 carved frieze, four palm leaves), judged by the AI from shaded renders, not in the app:
- Reading the depth in overlapping pieces (each at the model's full input size, its broad shape taken from the whole) is clearly better:
  cleaner flutes and scrolls, less of the watermark, less dark one-sided edges.
- Combining repeats was worse, with mirrors and without: smeared scrolls, wobbly arches, seams at the joins. The period and axes were found
  and the copies matched 0.8 on edges (one end copy 0.5), but the bend that lines them up is not good enough. The idea is not disproved;
  this way of lining the copies up is not enough. A next try would fit one smooth warp per copy, or trace the curves and fit them.

**Does reading in pieces hold generally? No.** `pieces.py` on 11 of the owner's photos (judged by the AI from shaded renders), pieces at half
and at 0.7 of the long side:
- Clearly better: only the frieze above.
- About the same or slightly crisper: 4 (deities, flower, dark scroll, pierced panel).
- Worse: 6 (dark corner, small square, dark medallion, white mandala badly, tall narrow scroll, small scroll panel): detail washed flat in places.
- Larger pieces did not fix it. Likely (not shown): a piece of dense carving loses the context that lets the model see relief in it, and
  small photos have no more to give.
So not to be switched on for every picture.
