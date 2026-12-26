# Enhance repeats (throwaway, `dec_scan_repeat`)

Open `index.html`, choose a picture. It takes minutes; the slider and the presses are instant afterwards.

**Meant to learn:** can a whole-picture filter find repeated shapes by itself, rebuild each from its copies and put it in place of them?

**Learned**, on one picture (a carved square panel):
- Yes for the small square flowers: found with no boxing, 10 along top and bottom came out clean from their shared shape.
- The side flowers (11) came out softer and lost their centre knob: worse than the photo.
- The top frame's carving (11 places) is washed flat: a wrong result that the checks let through.
- Needed, each found by a failure: detail all over the box (straight edges "repeat" everywhere); close matches only; the shared shape must
  keep over 0.75 of its copies' detail; every starting point tried (stopping early never reached the flowers). The bad groups score 0.75 and
  the good flower about 0.79, so that limit does not separate them safely.
- About 5 minutes for 860 x 1290 in headless Chromium: far too slow for the app.
- Only two box sizes; no rotation or mirrored copies; the result is a picture, not yet outlines.
