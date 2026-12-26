# Enhance repeats (throwaway, `dec_scan_repeat`)

Open `index.html` and choose a picture (about 20 s on 4 cores). Three steps: keep the real patterns, tick the best copies, then correct
where it is applied.

**Meant to learn:** can a whole-picture filter find repeated shapes by itself, rebuild each from its copies and put it in place of them?

**Learned**, on one picture (a carved square panel):
- Yes for the small square flowers: found with no boxing, 10 along top and bottom came out clean from their shared shape.
- The side flowers (11) came out softer and lost their centre knob: worse than the photo.
- The top frame's carving (11 places) is washed flat: a wrong result that the checks let through.
- Needed, each found by a failure: detail all over the box (straight edges "repeat" everywhere); close matches only; the shared shape must
  keep over 0.75 of its copies' detail; every starting point tried (stopping early never reached the flowers). The bad groups score 0.75 and
  the good flower about 0.79, so that limit does not separate them safely.
- Speed, same picture, headless Chromium, 4 cores: 320 s at first; 95 s after writing the contrast step as plain loops (it was a third of
  the time) and searching a smaller picture first; 42 s with one thread per core. 31 places instead of 32, the same three shapes.
- Only two box sizes; no rotation or mirrored copies; the result is a picture, not yet outlines.

**Refined** (same picture):
- Each copy is bent gently onto the most typical one before combining: the side flowers keep their centre knob.
- Every ninth of the shape where the copies have detail must agree (0.55 or better): the washed-out frame carving is refused. Scores: the two
  flower groups 0.71 and 0.61, a refused frame group 0.48. A thin margin, from one picture.
- Now 2 shapes, 25 places, 35 s. The shared flowers are still softer than the sharpest single copy.

**Rebuilt as learn, then apply** (the owner's idea, circles for any shape): a shape is learned from the best 8 copies and then looked for
once over the whole picture; what it covers is not searched again. Same picture:
- 21 s (was 35), 36 places, the two flowers in 15 and 16 places, the frame carving left alone.
- A third "shape" of 5 places is half flower, half frame edge: wrong, and only a press on it switches it off.
- The shared flowers, mostly the top row, look hazier than the best single copy.
- Press a flower instead of searching: learned and applied to 11 places in 0.4 s (tried on one spot).

**Guided flow** (the owner's idea): choose patterns (press the picture for a missed one), then copies (the best 8 ticked already; or use the
clearest copy alone), then places (press to leave one, or to add a missed one). Walked through once by script on the same panel: the
half-flower shape was dropped in step 1, 31 places, one missed place added by a press. No person has tried it; whether choosing copies
lessens the haze has not been judged.

**Any way up, and a sketch** (the owner's ask): each place is matched in all four turns and their mirrors, and the pattern is put in as it
lies there (a turned match has to score 0.02 better; eight tries give more false matches, some on the scrollwork and frame). Step 4 draws
closed outlines of one pattern (darkness, detail, smoothing, width in mm, optional forced symmetry) and saves SVG or DXF. **The outlines
are not a finished cutting drawing:** as carved they are ragged and follow light and shade more than petal edges; forced four-way symmetry
gives clean loops but runs the petals together. Neither file has been opened in a CAM or laser program.

