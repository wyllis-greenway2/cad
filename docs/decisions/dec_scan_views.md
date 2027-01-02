---
id: dec_scan_views
kind: decision
status: accepted
origin: human
human_input: in_4035, in_4195, in_4212, in_4216, in_4247, in_4270, in_4271
date: 2026-12-30
---
# Views to 3D model: its own path from straight-on pictures to a solid

**⋯ → Scan Part → Views to 3D model**, in its own folder `app/src/scanviews/`. It is a path of its own beside the picture and video scans, not
one door that guesses from what it is given, so that each can set expectations and guide its own way.

The AI's choices, not reviewed: the name (the pattern of the other rows); front and side asked for, the rest optional (all six since the person asked); the cut-out by
background colour with a slider under each picture; views matched by height, with no matching points; the cross-section rounded by a dial;
surface detail from Scan to Impression's depth model; 200 mm high to start; "Done" adds a mesh body of up to 80,000 triangles.

Changed since, the AI's choices, not reviewed: the depth reading also cuts the object out where colour fails, and shapes the surface in depth, tied to the other views' outlines.
Also the AI's, from the approved overnight plan: a setup stage with each picture standing on its plane (crop, straighten, quarter turn) before "Make 3D".

## Built on Impression (`in_4082`, the person)

The person's direction: this is an extension of Impression. Impression's methods and knobs make the detail on the surface (Depth, Detail depth, Fine
detail, Smooth all, Carved lines, its sharpened reading); this tool adds the cutting out, laying the faces on, mirroring and rounding. No model is
made until "Make 3D". The AI's choices: the outlines are hard limits and a depth reading only shapes so far into them; Sharp detail is always on;
Impression's brush, line editing, filters and Mesh detail are not here yet.

## Brush, lines, turned parts, drawings (`in_4092`: brush lines, then an overnight run to make the models look like the drawings)

Impression's brush and line editing work on the made solid (the person's ask). The AI's own, unreviewed choices: two alike, mirror-alike outlines
(or line drawings with one stretch a row) are built as rings, round with sharp shoulders, with square blocks at the ends; a drawing all in
straight uprights is square throughout; a line drawing is cut by its outline and has no depth read; "Depth" 0 leaves the readings out.

## Blending (`in_4094`)

The person's ideas: blend the ridge where views meet; let depth at an outline run on to its neighbour, balanced by the depth reading; check a depth
against the width another view shows. Done as a blend over a reach that goes with the local thickness, a volume-keeping smoothing before the detail
is pressed, a cap on how deep a front reading cuts (the part's width), and loose flakes dropped. The reaches are the AI's, set by eye, unreviewed.

## Two steps (`in_4095`)

The person's idea: a rough cut, then the Impression laid onto the surface that results. Done so (`compiler/project.ts`). The reaches and
thresholds were set by eye on a few models and are the AI's, unreviewed. The mesh is 100,000 triangles (was 80,000).

## Fitted Impressions (`in_4112`)

The person's design: each picture's Impression is made whole on its own, given depth from the other picture, and the two are fitted; each
sheet stays dominant where it faces, they seam at about 45 degrees, and the seam is filled, smoothed and blended. Built as `compiler/fitted.ts`,
used when the front and the side both have their Impression (not a turned part, a line drawing or "Depth" 0, which keep the carving). The AI's,
unreviewed: the solid is made as one field, so there are no holes to fill; the front and back sheets are dominant over the flanks (a flank never
overrules them); the depth per unit of reading is a share of the object's width, and all reaches, set by eye on one sphinx and one seated
statue. "Depth" now scales how deep the sheets run.

## Line-up lines (`in_4115`)

The front and side pictures were matched by total height alone, which is wrong when one shows less of the object. **Line up pictures** (setup
stage) shows the two side by side with level lines dragged to the same feature in each; the side view is stretched to match before the model
is made (`linedUp`, `compiler/setup.ts`), and the step keeps the lines. The AI's, unreviewed: three lines; they start level and are not placed
by the app (an automatic match tried on the sphinx was too weak); another picture, turn or crop starts them again; the other views still match
by total height.

## Scored against fifty known shapes (`in_4118`)

Fifty models of known shape were rendered as front and side pictures and put through the app. The largest fault found was the cut-out: on a flat
background the depth reading overruled colour and took floor and backdrop for object (31 of 98 pictures badly cut). A flat background is now cut
by colour (`flatGround`, `compiler/cut.ts`; the AI's, unreviewed: nearly all the border within 8 levels of one colour). Mean surface error went
from 12.1 to 9.7 mm on a part 200 mm tall. The pictures were renderings; photos with shaded backgrounds are cut as before. Second fix: where the sheets
emptied a patch of the front outline (a horse's neck), the thickest place along each line of sight is given back (`giveBack`,
`compiler/solid.ts`; 9.7 to 9.4 mm). Tried and not kept: thickness taken from each outline's own width (much worse: it assumes parts sit
centred), more rounding, other sheet depth scales. A true top picture brought the mean to 8.0 mm; three outlines alone allow about 7, two
about 12, so what two pictures cannot see is now the larger part of the error.

## Rationale

The person chose separate paths to set expectations properly and to guide each method properly.

## With a top picture, the outlines shape it (`in_4195`)

Front and side required. A top picture switches to the three outlines shaping the solid, with depth readings as surface detail only (no fitted
sheets, no carving by depth, rounding about 0 unless set); the back, other side and bottom add detail. Without a top, as before. Measured on 50
known shapes with perfectly aligned renderings (mean error, mm on 200 tall): three pictures 8.1 to 7.4, six 8.2 to 7.2; two would be worse
(9.7 to 11.9), hence the condition. Extra pictures from random angles were tried and not built (the angle cannot yet be found well).

## The lines set themselves (`in_4212`)

Front and side lines that nobody has set are set from the pictures (`compiler/autolines.ts`): five lines, by matching level edges, upright
edges and width steps row by row. The person corrects them in "Line up pictures"; Reset there makes them level. Steps saved without lines stay
level. In the Python prototype of it: 50 aligned pairs moved 0.4 % of the height on average (1.3 % worst); with the side picture deliberately
shifted, the error fell only from 1.27 to 1.04 % (better 36, worse 14). On the human's sphinx it found the block and groove, not the chin.

## A stray piece under the object is taken off (`in_4216`)

On a background that is not plain, a small low piece under an upright view's object (no taller than 10 % of it, under a quarter as wide as what
stands on it) is removed when the other view stays wide at those heights (`withoutStub`, `compiler/setup.ts`). Plain backgrounds are left
alone, and so are pieces elsewhere than underneath.

## A fitted solid is rounded only at the seams (`in_4271`)

With fitted sheets and no rounding set by the person, the overall rounding is off and one corner is rounded: where what the front and back
sheets leave meets what the side sheets leave, over 3 % of the height (`compiler/solid.ts`, `SEAM_REACH`). The slider reads 0 then; once
moved it rounds the whole cross-section as before, without the seam join. This replaces rounding picked height by height (`in_4247`), which the
person found still did odd things. Measured offline on 50 known shapes, two pictures, with the flank change below (mean error, mm on 200
tall): 9.22 to 9.10, median 6.80 to 7.01, 10 better, 6 worse. Reaches of 6 and 14 mm scored alike, so the reach is not a tuned value.

## A side surface curves on instead of stopping flat (`in_4270`)

A flank sheet was cut off at 60 % of the half width from the middle, which left a flat shelf wherever the object curves away further (a
sphinx's back). It is now slowed from 75 % and never passes 8 % (`compiler/fitted.ts`, `KNEE`, `END`). Measured offline on 50 known shapes,
two pictures: mean error 9.22 mm before and after, median 6.80 to 6.96, 3 better, 1 worse. It is a change for the look.
