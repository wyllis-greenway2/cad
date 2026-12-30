# Fit brush (`in_3987`)

A brush that fits a flat, cylinder, ball or curved sheet (a cubic) to what is under it and pulls the points onto it, so bumps go without the
shrinking of averaging. Run from the repository's top folder, then open http://127.0.0.1:8123/prototypes/fit-brush/ and open a scan's
`model.stl` (`prototypes/scan-fresh/capture/captures/<scan>/work/model.stl`):

    python3 -m http.server --bind 127.0.0.1 8123

**Meant to learn:** whether such a brush cleans a scan better than Smooth does; which surfaces and settings are wanted.

**Learned so far (Node only, the page not yet opened):** on 400 noisy points (about 0.3 mm) Auto names a flat, cylinder, ball and saddle
rightly; radii of the short arcs come out low (30 as 28.3, 25 as 22.9). On the second mug scan (24,628 points) 10 mm dabs at strength 0.5
take about 6 ms each and move points at most 1.2 mm; `sheet` was picked most. Whether it looks better is for the person to say.

## Ridge mode (`in_4006`)

Shape **Ridge**: one drag along a ridge or groove, worked on release (`ridge.js`). Each side is fitted as its own sheet, leaving out the crest, and
the spine is where the two cross; **Roundness** makes the meeting a soft one of about that height.

**Meant to learn:** whether a crest of bumps becomes one clean edge; whether the same thing serves smooth joins.

**Learned so far (Node only, the page not opened):** a made-up ridge with a row of spikes: crest height 8.23 ± 0.71 to 8.07 ± 0.05 (true 8).
A quarter of the mug's rim, a sawtooth of triangles, became one crisp edge (887 points, at most 1.3 mm), with a few folded slivers on it.
Roundness above 0, grooves and the handle's join: not tried.
